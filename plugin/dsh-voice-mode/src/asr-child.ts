/**
 * B1 独立 ASR 子进程入口（ESM，被 fork；打包后 lib/asr-child.mjs，sherpa-onnx 外置）。
 *
 * 只做「给定本地模型 + 增量 PCM → 文本」，不接触宿主状态：
 *  - init：路径/归属校验 → 三个 ONNX 外部数据扫描 → encoder model_type 校验 → 加载 → 短静音解码探针；
 *  - feed：按 streamId 惰性建流、增量 accept、isReady 排空 decode、final 补尾/inputFinished/free；
 *  - reset：释放指定流（无 streamId 释放全部），幂等；
 *  - shutdown：释放全部并回执后退出；init 失败也回执后退出，便于父端处理死亡。
 * 协议固定 JSON IPC + base64；所有错误只回稳定码，不回传路径/原始异常。
 * 父进程被强杀且主线程同步阻塞时，独立 worker 用 net.Socket 侦听固定 fd 4 的 EOF 并只终止本进程。
 * Linux 若设置 DSHVM_ASR_CGROUP，须在导入 sherpa 前迁入该专用 cgroup；失败即退出，不改上限、不回显路径。
 * Windows x64/arm64 在导入 sherpa 前由本进程创建 Job Object，固定 2 GiB 提交内存；失败即退出。
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { Worker } from 'node:worker_threads'
import {
  LocalModelError,
  validateLocalModelForLoad,
  type LocalModelDirConfig,
} from './asr-local-model.ts'
import { applyWindowsAsrCommitLimit } from './asr-win-job.ts'

if (process.send && process.argv[2] === '--dsh-asr-parent-watch') {
  // 用独立事件循环监听管道。阻塞式文件读取会拖住正常 shutdown。
  const watch = new Worker(`
    const { Socket } = require('node:net')
    const exit = () => process.kill(process.pid, 'SIGKILL')
    try {
      const pipe = new Socket({ fd: 4, readable: true, writable: false })
      pipe.on('end', exit).on('error', exit).resume()
    } catch {
      exit()
    }
  `, { eval: true })
  watch.on('error', () => process.exit(1))
  watch.unref()
}

// 管理员预设上限。这里只迁移当前进程，不能把宿主纳入同一额度。
const group = process.env.DSHVM_ASR_CGROUP
if (group !== undefined) {
  try {
    const root = '/sys/fs/cgroup'
    if (process.platform !== 'linux' || !group.startsWith(root + '/') || group.split('/').includes('..')) process.exit(1)
    if (realpathSync(group) !== group || !/^[1-9]\d*$/.test(readFileSync(`${group}/memory.max`, 'utf8').trim())) process.exit(1)
    const membership = (pid: number) =>
      readFileSync(`/proc/${pid}/cgroup`, 'utf8').match(/^0::(\/.*)$/m)?.[1]
    const target = group.slice(root.length)
    const host = membership(process.ppid)
    if (!host || host === target || host.startsWith(target + '/')) process.exit(1)
    writeFileSync(`${group}/cgroup.procs`, '0')
    if (membership(process.pid) !== target) process.exit(1)
  } catch {
    process.exit(1)
  }
}

// 仅 Windows 自定义识别子进程加载 Job 限制；须在 sherpa 导入前完成。
if (process.platform === 'win32' && process.send) applyWindowsAsrCommitLimit()

interface OnlineStream {
  acceptWaveform(sampleRate: number, samples: Float32Array): void
  inputFinished(): void
  free(): void
}

interface OnlineRecognizer {
  createStream(): OnlineStream
  isReady(stream: OnlineStream): boolean
  decode(stream: OnlineStream): void
  getResult(stream: OnlineStream): { text: string }
  free(): void
}

// sherpa 在导入时同步初始化 WASM，必须先启动管道监听线程。
const { createOnlineRecognizer } = (await import('sherpa-onnx')).default as unknown as {
  createOnlineRecognizer(config: Record<string, unknown>): OnlineRecognizer
}

const SAMPLE_RATE = 16000
const DEFAULT_PAD_SEC = 0.5
const PROBE_SEC = 0.5
/** 单个 feed 增量上限（与父端 8MiB 原始 PCM 队列上限一致，作为子进程侧兜底）。 */
const MAX_FEED_BYTES = 8 * 1024 * 1024
/** 子进程响应编码后上限（与父端 maxMessageBytes 默认值一致）；超限只回小错误，不发送大消息。 */
const MAX_RESPONSE_BYTES = 12 * 1024 * 1024

class ChildRequestError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'ChildRequestError'
    this.code = code
  }
}

let recognizer: OnlineRecognizer | null = null
let initialized = false
let padSec = DEFAULT_PAD_SEC
const streams = new Map<string, OnlineStream>()
/** 失败流标记：直到 reset 清除前，同 streamId 不得重建半段。 */
const failedStreams = new Set<string>()

const safeFreeStream = (stream: OnlineStream): void => {
  try {
    stream.free()
  } catch {
    // 释放失败不影响进程继续服务
  }
}

const safeFreeRecognizer = (): void => {
  if (!recognizer) return
  const rec = recognizer
  recognizer = null
  try {
    rec.free()
  } catch {
    // ignore
  }
}

const releaseStream = (streamId: string): void => {
  const stream = streams.get(streamId)
  if (!stream) return
  streams.delete(streamId)
  safeFreeStream(stream)
}

const releaseAllStreams = (): void => {
  for (const id of [...streams.keys()]) releaseStream(id)
}

const failStream = (streamId: string): void => {
  releaseStream(streamId)
  failedStreams.add(streamId)
}

/** 回执后执行回调；回调失败时有界退出，避免父端长时间等死。 */
const sendMessage = (msg: Record<string, unknown>, after?: () => void): boolean => {
  let payload = msg
  let downgraded = false
  try {
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > MAX_RESPONSE_BYTES) {
      const id = typeof payload.id === 'number' ? payload.id : 0
      payload = { id, ok: false, error: 'local_model_response_too_large' }
      downgraded = true
    }
  } catch {
    const id = typeof payload.id === 'number' ? payload.id : 0
    payload = { id, ok: false, error: 'local_model_response_too_large' }
    downgraded = true
  }
  if (typeof process.send !== 'function') {
    after?.()
    return !downgraded
  }
  let done = false
  const finish = (): void => {
    if (done) return
    done = true
    after?.()
  }
  try {
    process.send(payload, () => finish())
  } catch {
    finish()
    return !downgraded
  }
  if (after) {
    const timer = setTimeout(finish, 500)
    if (typeof timer.unref === 'function') timer.unref()
  }
  return !downgraded
}

const reply = (id: number, payload: Record<string, unknown>, after?: () => void): boolean => {
  return sendMessage({ id, ...payload }, after)
}

const failInit = (id: number, code: string): void => {
  releaseAllStreams()
  failedStreams.clear()
  safeFreeRecognizer()
  initialized = false
  reply(id, { ok: false, error: code }, () => process.exit(1))
}

const drain = (rec: OnlineRecognizer, stream: OnlineStream): void => {
  while (rec.isReady(stream)) rec.decode(stream)
}

const readText = (rec: OnlineRecognizer, stream: OnlineStream): string => {
  const result = rec.getResult(stream) as { text?: unknown } | undefined
  if (!result || typeof result.text !== 'string') throw new Error('bad result')
  return result.text
}

/** 短静音探针：至少建流、喂 0.5s 静音、inputFinished、decode 至少一次、getResult、free。 */
const runProbe = (rec: OnlineRecognizer): void => {
  const stream = rec.createStream()
  try {
    stream.acceptWaveform(SAMPLE_RATE, new Float32Array(Math.round(SAMPLE_RATE * PROBE_SEC)))
    stream.inputFinished()
    let decodes = 0
    while (rec.isReady(stream)) {
      rec.decode(stream)
      decodes++
    }
    readText(rec, stream)
    if (decodes < 1) throw new Error('probe decode did not run')
  } finally {
    safeFreeStream(stream)
  }
}

interface ParsedInit {
  model: LocalModelDirConfig
  cacheDir?: string
  managedPaths?: string[]
  padSec: number
}

const parseInit = (msg: Record<string, unknown>): ParsedInit => {
  let parsedPad = DEFAULT_PAD_SEC
  if (msg.padSec !== undefined) {
    if (typeof msg.padSec !== 'number' || !Number.isFinite(msg.padSec) || msg.padSec < 0 || msg.padSec > 5) {
      throw new ChildRequestError('local_model_config_invalid')
    }
    parsedPad = msg.padSec
  }
  let cacheDir: string | undefined
  if (msg.cacheDir !== undefined) {
    if (typeof msg.cacheDir !== 'string') throw new ChildRequestError('local_model_config_invalid')
    cacheDir = msg.cacheDir
  }
  let managedPaths: string[] | undefined
  if (msg.managedPaths !== undefined) {
    if (!Array.isArray(msg.managedPaths) || msg.managedPaths.some((p) => typeof p !== 'string')) {
      throw new ChildRequestError('local_model_config_invalid')
    }
    managedPaths = msg.managedPaths
  }
  const model: LocalModelDirConfig = {
    dir: msg.dir as string,
    encoder: msg.encoder as string,
    decoder: msg.decoder as string,
    joiner: msg.joiner as string,
    tokens: msg.tokens as string,
  }
  return { model, cacheDir, managedPaths, padSec: parsedPad }
}

const handleInit = async (msg: Record<string, unknown>, id: number): Promise<void> => {
  if (initialized || recognizer) {
    failInit(id, 'local_model_already_initialized')
    return
  }
  try {
    const cfg = parseInit(msg)
    const validation = await validateLocalModelForLoad(
      cfg.model,
      {
        ...(cfg.cacheDir !== undefined ? { cacheDir: cfg.cacheDir } : {}),
        ...(cfg.managedPaths !== undefined ? { managedPaths: cfg.managedPaths } : {}),
      },
    )
    const files = validation.files
    const rec = createOnlineRecognizer({
      modelConfig: {
        transducer: {
          encoder: files.encoder,
          decoder: files.decoder,
          joiner: files.joiner,
        },
        tokens: files.tokens,
        numThreads: 1,
        provider: 'cpu',
        debug: 0,
        modelType: 'zipformer2',
      },
      featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
      decodingMethod: 'greedy_search',
    })
    try {
      runProbe(rec)
    } catch (e) {
      try {
        rec.free()
      } catch {
        // ignore
      }
      throw e
    }
    recognizer = rec
    padSec = cfg.padSec
    initialized = true
    reply(id, { ok: true })
  } catch (e) {
    const code =
      e instanceof LocalModelError
        ? e.code
        : e instanceof ChildRequestError
          ? e.code
          : 'local_model_init_failed'
    failInit(id, code)
  }
}

const decodeSamples = (raw: unknown): Float32Array => {
  if (typeof raw !== 'string') throw new ChildRequestError('local_model_invalid_request')
  if (raw.length === 0) return new Float32Array(0)
  if (raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) {
    throw new ChildRequestError('local_model_decode_failed')
  }
  const buf = Buffer.from(raw, 'base64')
  if (buf.length === 0 || buf.length % 4 !== 0) throw new ChildRequestError('local_model_decode_failed')
  if (buf.length > MAX_FEED_BYTES) throw new ChildRequestError('local_model_payload_too_large')
  // 拷贝到独立 ArrayBuffer：Buffer 池可能未按 4 字节对齐。
  const copy = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  return new Float32Array(copy)
}

const handleFeed = (msg: Record<string, unknown>, id: number): void => {
  if (!initialized || !recognizer) {
    reply(id, { ok: false, error: 'local_model_not_initialized' })
    return
  }
  const rec = recognizer
  const streamId = msg.streamId
  if (typeof streamId !== 'string' || streamId.length === 0) {
    reply(id, { ok: false, error: 'local_model_invalid_request' })
    return
  }
  if (failedStreams.has(streamId)) {
    reply(id, { ok: false, error: 'local_model_stream_failed' })
    return
  }
  const final = msg.final === true
  let samples: Float32Array
  try {
    samples = decodeSamples(msg.samples)
  } catch (e) {
    const code = e instanceof ChildRequestError ? e.code : 'local_model_decode_failed'
    failStream(streamId)
    reply(id, { ok: false, error: code })
    return
  }
  try {
    let stream = streams.get(streamId)
    if (!stream && samples.length === 0) {
      // 空样本 final 且不存在流：按契约回空文本；非 final 的空样本同理，不为空包建流。
      reply(id, { ok: true, text: '' })
      return
    }
    if (!stream) {
      stream = rec.createStream()
      streams.set(streamId, stream)
    }
    if (!final) {
      if (samples.length > 0) stream.acceptWaveform(SAMPLE_RATE, samples)
      drain(rec, stream)
      const sent = reply(id, { ok: true, text: readText(rec, stream) })
      if (!sent) failStream(streamId)
      return
    }
    let sent = true
    try {
      if (samples.length > 0) stream.acceptWaveform(SAMPLE_RATE, samples)
      const padSamples = Math.round(SAMPLE_RATE * padSec)
      if (padSamples > 0) stream.acceptWaveform(SAMPLE_RATE, new Float32Array(padSamples))
      stream.inputFinished()
      drain(rec, stream)
      sent = reply(id, { ok: true, text: readText(rec, stream) })
    } finally {
      streams.delete(streamId)
      safeFreeStream(stream)
    }
    if (!sent) failedStreams.add(streamId)
  } catch {
    failStream(streamId)
    reply(id, { ok: false, error: 'local_model_decode_failed' })
  }
}

const handleReset = (msg: Record<string, unknown>, id: number): void => {
  try {
    if (typeof msg.streamId === 'string') {
      releaseStream(msg.streamId)
      failedStreams.delete(msg.streamId)
    } else {
      releaseAllStreams()
      failedStreams.clear()
    }
  } catch {
    // 幂等：释放失败也回 ok
  }
  reply(id, { ok: true })
}

const handleShutdown = (id: number): void => {
  releaseAllStreams()
  failedStreams.clear()
  safeFreeRecognizer()
  initialized = false
  reply(id, { ok: true }, () => process.exit(0))
}

const handleMessage = async (raw: unknown): Promise<void> => {
  if (!raw || typeof raw !== 'object') return
  const msg = raw as Record<string, unknown>
  const id = msg.id
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) return
  const op = msg.op
  try {
    if (op === 'init') {
      await handleInit(msg, id)
      return
    }
    if (op === 'feed') {
      handleFeed(msg, id)
      return
    }
    if (op === 'reset') {
      handleReset(msg, id)
      return
    }
    if (op === 'shutdown') {
      handleShutdown(id)
      return
    }
    reply(id, { ok: false, error: 'local_model_invalid_request' })
  } catch {
    // 兜底：不把原始异常/路径回传给父进程
    if (op === 'init') failInit(id, 'local_model_init_failed')
    else if (op === 'feed') reply(id, { ok: false, error: 'local_model_decode_failed' })
    else reply(id, { ok: false, error: 'local_model_invalid_request' })
  }
}

// 父端死亡/断开 IPC 时自行退出，避免留下无人管理的孤儿进程。
process.on('disconnect', () => {
  releaseAllStreams()
  safeFreeRecognizer()
  process.exit(0)
})

let messageChain: Promise<void> = Promise.resolve()
process.on('message', (raw: unknown) => {
  // 串行处理：init 的异步文件读取期间到达的 feed 不会抢跑。
  messageChain = messageChain.then(() => handleMessage(raw)).catch(() => undefined)
})
