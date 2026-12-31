/**
 * B2：自定义 zh 流式 ASR 产品接入行为测试。
 * 运行：node test/asr-custom-host.test.mjs
 *
 * 真编译 asr-host.ts（stub sherpa-onnx / models / sense-worker），自定义来源用可编程假子进程
 * （实现 B1 四 op 协议）驱动：不依赖真实模型/网络。
 *
 * 覆盖：
 *  - 无配置内置 zh/en 行为不变；
 *  - 坏自定义配置下 en 仍用内置 Kroko 可用；自定义错误不静默回退内置 zh；
 *  - 自定义 init/feed/final/reset/shutdown 全经 child（宿主主线程零 createOnlineRecognizer）；
 *  - 空包 final 补尾、并发 final 复用、SenseVoice 优先/空白回退/失败终态；
 *  - zh custom ↔ en 切换在旧段/在途 final 完成后才切换；
 *  - 子进程死亡/超时/解码错误：同 epoch 失败终态且不重建，下一新段受控重建；
 *  - warmup 自定义目标不触发内置 zh/en/VAD/SenseVoice 下载循环；
 *  - dispose 正在 init、retryModel 只读校验/并发 pending/旧实例保留；
 *  - modelStatus 来源/状态/原因码且不泄露路径；
 *  - /asr HTTP 终态码 503/504 与 loading 202。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Readable } from 'node:stream'

const here = fileURLToPath(new URL('.', import.meta.url))
const pluginRoot = join(here, '..')
// 放插件目录下：真子进程/测试脚本的裸导入（如 sherpa-onnx）可沿父目录解析。
const tmp = mkdtempSync(join(pluginRoot, '.tmp-asr-custom-host-'))
const cacheDir = join(tmp, 'cache')
mkdirSync(cacheDir, { recursive: true })
// apply() 会额外传入的 TTS 受管目录（VITS + Kokoro int8/fp32）。
const TTS_MANAGED = [
  join(cacheDir, 'csukuangfj', 'sherpa-onnx-vits-zh-ll'),
  join(cacheDir, 'csukuangfj', 'kokoro-int8-multi-lang-v1_1'),
  join(cacheDir, 'csukuangfj', 'kokoro-multi-lang-v1_1'),
]

const waitFor = async (pred, ms = 4000, label = 'condition') => {
  const end = Date.now() + ms
  while (!pred()) {
    if (Date.now() > end) throw new Error(`timeout waiting for ${label}`)
    await new Promise((r) => setTimeout(r, 10))
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- 可编程假子进程
const controlPath = join(tmp, 'control.json')
const childLogPath = join(tmp, 'child.log')
writeFileSync(controlPath, '{}')
const setControl = (obj) => writeFileSync(controlPath, JSON.stringify(obj ?? {}))
const childLog = () => {
  try {
    return readFileSync(childLogPath, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
  } catch {
    return []
  }
}
const clearChildLog = () => writeFileSync(childLogPath, '')
const fakeChild = join(tmp, 'fake-child.mjs')
writeFileSync(
  fakeChild,
  `
import fs from 'node:fs'
const CONTROL = ${JSON.stringify(controlPath)}
const LOG = ${JSON.stringify(childLogPath)}
const ctl = () => { try { return JSON.parse(fs.readFileSync(CONTROL, 'utf8')) } catch { return {} } }
const log = (o) => fs.appendFileSync(LOG, JSON.stringify(o) + '\\n')
const send = (m) => { try { process.send(m) } catch {} }
const streams = new Map()
log({ op: 'boot', pid: process.pid })
let chain = Promise.resolve()
process.on('message', (msg) => { chain = chain.then(() => handle(msg)).catch(() => {}) })
process.on('disconnect', () => process.exit(0))
async function handle(msg) {
  const c = ctl()
  const id = msg.id
  if (msg.op === 'init') {
    log({ op: 'init', padSec: msg.padSec, cacheDir: msg.cacheDir, managedPaths: msg.managedPaths })
    const delay = Number(c.initDelayMs ?? 0)
    if (delay > 0) await new Promise((r) => setTimeout(r, delay))
    if (c.initError) { send({ id, ok: false, error: c.initError }); return }
    if (c.initExit !== undefined) { process.exit(Number(c.initExit)) }
    send({ id, ok: true })
    return
  }
  if (msg.op === 'feed') {
    const raw = msg.samples ? Buffer.from(msg.samples, 'base64') : Buffer.alloc(0)
    log({ op: 'feed', streamId: msg.streamId, final: msg.final === true, samples: raw.length / 4 })
    const delay = Number(c.feedDelayMs ?? 0)
    if (delay > 0) await new Promise((r) => setTimeout(r, delay))
    if (c.feedError) { send({ id, ok: false, error: c.feedError }); return }
    if (c.feedExit !== undefined) { process.exit(Number(c.feedExit)) }
    if (!streams.has(msg.streamId)) streams.set(msg.streamId, { text: String(c.partialText ?? 'custom'), samples: 0 })
    const state = streams.get(msg.streamId)
    state.samples += raw.length / 4
    let text = state.text
    if (msg.final === true) {
      // echoSamples：回归夹具用，final 返回本流累计样本数（验证别的会话 reset 未清掉本流）。
      text = c.echoSamples ? 'samples:' + state.samples : c.finalText !== undefined ? String(c.finalText) : text + String(c.finalTail ?? '。')
      streams.delete(msg.streamId)
    }
    send({ id, ok: true, text })
    return
  }
  if (msg.op === 'reset') {
    log({ op: 'reset', streamId: msg.streamId ?? null })
    if (typeof msg.streamId === 'string') streams.delete(msg.streamId)
    else streams.clear()
    send({ id, ok: true })
    return
  }
  if (msg.op === 'shutdown') {
    log({ op: 'shutdown' })
    send({ id, ok: true })
    setTimeout(() => process.exit(0), 20)
    return
  }
}
`,
)

// ---------------------------------------------------------------- stub 边界
const sherpaStub = join(tmp, 'sherpa-stub.mjs')
writeFileSync(
  sherpaStub,
  `
export function createOnlineRecognizer(config) {
  globalThis.__builtinCreateCalls = (globalThis.__builtinCreateCalls || 0) + 1
  ;(globalThis.__recCreates ||= []).push(config?.modelConfig?.transducer?.encoder ?? '')
  return {
    config: { featConfig: { sampleRate: 16000 } },
    createStream: () => ({ acceptWaveform() {}, clear() {}, free() {} }),
    isReady: () => false,
    decode() {},
    getResult: () => ({ text: 'builtin-text' }),
    free() {},
  }
}
export function createVad() {
  globalThis.__vadCreateCalls = (globalThis.__vadCreateCalls || 0) + 1
  return { acceptWaveform() {}, isDetected: () => false, isEmpty: () => true, front: () => ({ samples: new Float32Array(0), start: 0 }), pop() {}, clear() {}, free() {} }
}
export default { createOnlineRecognizer, createVad }
`,
)
const modelsStub = join(tmp, 'models-stub.mjs')
writeFileSync(
  modelsStub,
  `
export const HOST_PRIMARY = 'https://huggingface.co'
export function validateModelHost(h) { return h || HOST_PRIMARY }
export async function ensureModelFile(opts) {
  globalThis.__modelEnsureCalls = (globalThis.__modelEnsureCalls || 0) + 1
  if (globalThis.__ensureGate) await globalThis.__ensureGate
  if (globalThis.__failFirstEn && opts?.repo === 'csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06') {
    globalThis.__enEnsureCalls = (globalThis.__enEnsureCalls || 0) + 1
    if (globalThis.__enEnsureCalls === 1) return false
  }
  return true
}
export async function ensureModelTree() { return true }
`,
)
const senseStub = join(tmp, 'sense-stub.mjs')
writeFileSync(
  senseStub,
  `
export function createSenseWorkerClient() {
  globalThis.__senseCreated = (globalThis.__senseCreated || 0) + 1
  return {
    onDeath() {},
    async request(op) { if (op === 'create') return true; return globalThis.__senseText ?? null },
    async terminate() {},
  }
}
`,
)
writeFileSync(join(tmp, 'sense-worker.mjs'), '// stub placeholder\n')

const out = join(tmp, 'asr-host.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr-host.ts')],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  alias: { 'sherpa-onnx': sherpaStub },
  plugins: [
    { name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } },
    { name: 'stub-sense', setup(b) { b.onResolve({ filter: /\.\.?\/sense-worker\.ts$/ }, () => ({ path: senseStub })) } },
  ],
  logLevel: 'silent',
})
const { createAsrRuntime, handleAsrRequest } = await import(pathToFileURL(out).href)
// B1 模型归属校验（真实源码）：用于验证 TTS 受管目录重定向到自定义目录时被拒绝。
const localModelOut = join(tmp, 'asr-local-model.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr-local-model.ts')],
  outfile: localModelOut,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
})
const { resolveLocalModelFiles } = await import(pathToFileURL(localModelOut).href)

const resetGlobals = () => {
  globalThis.__builtinCreateCalls = 0
  globalThis.__recCreates = []
  globalThis.__vadCreateCalls = 0
  globalThis.__modelEnsureCalls = 0
  globalThis.__failFirstEn = false
  globalThis.__enEnsureCalls = 0
  globalThis.__ensureGate = null
  globalThis.__senseCreated = 0
  globalThis.__senseText = null
  clearChildLog()
  setControl({})
}
const CUSTOM_DIR = '/secret/custom/model/dir'
const customSnapshot = (extra = {}) => ({
  kind: 'configured',
  config: {
    dir: CUSTOM_DIR,
    encoder: 'enc.onnx',
    decoder: 'dec.onnx',
    joiner: 'joi.onnx',
    tokens: 'tok.txt',
  },
  ...extra,
})
const makeRuntime = (opts = {}) => {
  let lang = opts.lang ?? 'zh'
  let senseOn = opts.senseOn ?? false
  let custom = opts.custom ?? customSnapshot()
  const rt = createAsrRuntime({
    cacheDir,
    modelHost: () => 'https://huggingface.co',
    streamingAsrModel: () => lang,
    senseVoice: () => senseOn,
    silenceMs: () => 1500,
    senseITN: () => true,
    allowCustomHost: false,
    broadcast: () => {},
    bargeInMode: () => 'auto',
    customStreamingAsr: custom,
    extraManagedPaths: TTS_MANAGED,
    customAsrChildOptions: {
      childPath: fakeChild,
      timeouts: opts.timeouts ?? { initMs: 2500, partialMs: 1500, finalMs: 1500, resetMs: 400, shutdownMs: 300 },
    },
  })
  return {
    rt,
    setLang: (v) => { lang = v },
    setSense: (v) => { senseOn = v },
    setCustom: (v) => { custom = v },
  }
}
const sample = (n = 1600) => new Float32Array(n).fill(0.01)
const EN_REPO = 'csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06'
const materializeEn = () => {
  const dir = join(cacheDir, EN_REPO)
  mkdirSync(dir, { recursive: true })
  for (const f of ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt']) writeFileSync(join(dir, f), 'stub')
}
const feedUntilReady = async (rt, sessionId, epoch, opts = {}) => {
  for (let i = 0; i < 60; i++) {
    const res = await rt.feed(sessionId, sample(1600), false, 0, epoch, true)
    if (!res.loading) return res
    await sleep(25)
  }
  throw new Error('runtime never became ready')
}
// 最小 HTTP 请求/响应桩（模仿 detect-route / asr-host-deep-audit 的手法）。
const fakeReq = (url, body) => {
  const r = new Readable({ read() {} })
  r.url = url
  r.method = 'POST'
  if (body) r.push(body)
  r.push(null)
  return r
}
const callAsrHttp = (rt, sessionId, url, body) =>
  new Promise((resolve) => {
    const res = {
      writableEnded: false,
      destroyed: false,
      writeHead(status) { this.status = status },
      end(raw) { this.raw = raw; resolve({ status: this.status, body: raw ? JSON.parse(raw) : null }) },
    }
    handleAsrRequest(rt, sessionId, fakeReq(url, body), res)
  })

try {
  // ============================================================ 1. 无配置内置不变
  console.log('① 无配置：内置 zh/en 行为不变')
  resetGlobals()
  {
    materializeEn()
    const h = makeRuntime({ custom: { kind: 'unconfigured' } })
    const st0 = h.rt.modelStatus().asr
    assert.equal(st0.source, 'builtin')
    assert.equal(st0.custom.state, 'off')
    const p = await h.rt.feed('s1', sample(), false, 0, 1, true)
    assert.equal(p.text, 'builtin-text')
    assert.equal(globalThis.__builtinCreateCalls, 1, '未配置应走内置 recognizer')
    assert.equal(childLog().length, 0, '未配置不得启动自定义子进程')
    // 收尾旧段（段边界后才切 en，与既有内置切换语义一致）
    const pe0 = await h.rt.feed('s1', new Float32Array(0), true, 1600, 1, true)
    assert.equal(pe0.model, 'zh')
    h.setLang('en')
    const pe = await h.rt.feed('s1', sample(), false, 0, 2, true)
    assert.equal(pe.model, 'en')
    assert.equal(h.rt.modelStatus().asr.source, 'builtin')
    h.rt.dispose()
  }

  // ============================================================ 2. 坏配置 + en 可用
  console.log('② 坏自定义配置：en 可用；zh 明确失败且不回退内置 zh')
  resetGlobals()
  {
    const h = makeRuntime({ lang: 'en', custom: { kind: 'invalid' } })
    const pe = await h.rt.feed('s2', sample(), false, 0, 1, true)
    assert.equal(pe.text, 'builtin-text')
    assert.equal(globalThis.__builtinCreateCalls, 1, 'en 应使用内置 Kroko')
    assert.equal(childLog().length, 0, 'en 下不启动自定义子进程')
    // 切回 zh：新段按当前目标选源 → 自定义配置非法，明确 503 失败；不得复用旧内置 en/zh
    h.setLang('zh')
    const pz = await h.rt.feed('s2', sample(), false, 0, 2, true)
    assert.equal(pz.failure?.errorCode, 'asr_custom_unavailable')
    assert.equal(pz.failure?.status, 503)
    assert.equal(globalThis.__builtinCreateCalls, 1, '自定义 zh 失败不得启用/新建内置 zh')
    const st = h.rt.modelStatus().asr
    assert.equal(st.source, 'custom')
    assert.equal(st.custom.state, 'failed')
    assert.equal(st.custom.reason, 'custom_config_invalid')
    assert.equal(st.custom.active, 'none', '新 zh 段无可用自定义来源')
    assert.ok(!JSON.stringify(st).includes(CUSTOM_DIR), '状态不得泄露自定义目录路径')
    assert.equal(childLog().length, 0, '非法配置不启动子进程')
    // 旧 en 段按段固定来源继续服务，不被新目标失败吞掉
    const enFin = await h.rt.feed('s2', new Float32Array(0), true, 1600, 1, true)
    assert.equal(enFin.model, 'en')
    assert.equal(enFin.text, 'builtin-text')
    h.rt.dispose()
  }
  resetGlobals()
  {
    // 冷启动（无旧实例）：配置非法 → 503/unavailable，明确失败
    const h = makeRuntime({ lang: 'zh', custom: { kind: 'invalid' } })
    const pz = await h.rt.feed('s2cold', sample(), false, 0, 1, true)
    assert.equal(pz.failure?.errorCode, 'asr_custom_unavailable')
    assert.equal(pz.failure?.status, 503)
    assert.equal(globalThis.__builtinCreateCalls, 0, '冷启动失败不得创建内置 zh')
    const st = h.rt.modelStatus().asr
    assert.equal(st.source, 'custom')
    assert.equal(st.custom.state, 'failed')
    assert.equal(st.custom.reason, 'custom_config_invalid')
    assert.equal(st.custom.active, 'none')
    assert.equal(childLog().length, 0)
    // 同 epoch 与下一新段都保持失败（非法配置不自动重试）
    const retry = await h.rt.feed('s2cold', new Float32Array(0), true, 1600, 1, true)
    assert.equal(retry.failure?.errorCode, 'asr_custom_unavailable')
    const next = await h.rt.feed('s2cold', sample(), false, 0, 2, true)
    assert.equal(next.failure?.errorCode, 'asr_custom_unavailable')
    h.rt.dispose()
  }

  // ============================================================ 3. 自定义 happy path
  console.log('③ 自定义 zh：init/partial/final/reset 全部经 child')
  resetGlobals()
  {
    setControl({ partialText: '你好', finalText: '你好。' })
    const h = makeRuntime()
    const p = await feedUntilReady(h.rt, 's3', 1)
    assert.equal(p.text, '你好')
    assert.equal(p.model, 'zh')
    assert.equal(globalThis.__builtinCreateCalls, 0, '宿主主线程不得为自定义目标创建内置 recognizer')
    const fin = await h.rt.feed('s3', new Float32Array(0), true, 1600, 1, true)
    assert.equal(fin.text, '你好。')
    const logs = childLog()
    const init = logs.find((l) => l.op === 'init')
    assert.equal(init.padSec, 0.5, '自定义 child init padSec 必须与内置 zh 0.5s 一致')
    assert.equal(init.cacheDir, cacheDir, '应传 cacheDir 做归属校验')
    for (const repo of [
      'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30',
      'csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06',
      'csukuangfj/vad',
      'csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17',
    ]) {
      assert.ok(init.managedPaths.some((p) => p.endsWith(repo)), `managedPaths 缺 ${repo}`)
    }
    // TTS 受管目录（VITS + Kokoro int8/fp32）也必须进入归属校验
    for (const p of TTS_MANAGED) {
      assert.ok(init.managedPaths.includes(p), `managedPaths 缺 TTS 受管目录 ${p}`)
    }
    const feeds = logs.filter((l) => l.op === 'feed')
    assert.ok(feeds.some((f) => f.final === false && f.samples === 1600), 'partial 应经 child feed')
    assert.ok(feeds.some((f) => f.final === true && f.samples === 0), '空包 final 应经 child 补尾')
    const st = h.rt.modelStatus().asr
    assert.equal(st.source, 'custom')
    assert.equal(st.custom.state, 'ready')
    assert.equal(st.custom.active, 'custom')
    assert.equal(st.custom.reason, null)
    // 整场 reset：只按本会话拥有的 streamId 清理，绝不下发无 streamId 的全量 reset
    await feedUntilReady(h.rt, 's3', 2)
    h.rt.reset('s3')
    await waitFor(() => childLog().some((l) => l.op === 'reset' && typeof l.streamId === 'string'), 1000, 'per-stream reset')
    assert.ok(!childLog().some((l) => l.op === 'reset' && l.streamId === null), '不得下发无 streamId 的全量 reset')
    h.rt.dispose()
  }

  // ============================================================ 4. 并发 final / 幂等
  console.log('④ 并发 final 复用同一子进程结果；同 final 重试幂等')
  resetGlobals()
  {
    setControl({ partialText: '并发', finalText: '并发。', feedDelayMs: 120 })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 3000, finalMs: 3000, resetMs: 400, shutdownMs: 300 } })
    await feedUntilReady(h.rt, 's4', 1)
    const [a, b] = await Promise.all([
      h.rt.feed('s4', new Float32Array(0), true, 1600, 1, true),
      h.rt.feed('s4', new Float32Array(0), true, 1600, 1, true),
    ])
    assert.equal(a.text, '并发。')
    assert.equal(b.text, '并发。')
    const finals = childLog().filter((l) => l.op === 'feed' && l.final === true)
    assert.equal(finals.length, 1, `并发 final 只应调一次 child final（实际 ${finals.length}）`)
    // 重试 final 命中缓存，不再调 child
    const c = await h.rt.feed('s4', new Float32Array(0), true, 1600, 1, true)
    assert.equal(c.text, '并发。')
    assert.equal(childLog().filter((l) => l.op === 'feed' && l.final === true).length, 1)
    h.rt.dispose()
  }

  // ============================================================ 5. SenseVoice 语义
  console.log('⑤ SenseVoice：非空重译优先；空白回退流式 final；流式失败不被重译掩盖')
  resetGlobals()
  {
    setControl({ partialText: '流式', finalText: '流式-final' })
    const h = makeRuntime({ senseOn: true })
    await feedUntilReady(h.rt, 's5', 1)
    globalThis.__senseText = '重译-text'
    let fin = await h.rt.feed('s5', new Float32Array(0), true, 1600, 1, true)
    assert.equal(fin.text, '重译-text', 'SenseVoice 非空应优先')
    // 空白重译 → 回退已成功的流式 final
    setControl({ partialText: '流式', finalText: '流式-final' })
    await feedUntilReady(h.rt, 's5', 2)
    globalThis.__senseText = '   '
    fin = await h.rt.feed('s5', new Float32Array(0), true, 1600, 2, true)
    assert.equal(fin.text, '流式-final', 'SenseVoice 空白应回退流式定稿')
    // 关闭 SenseVoice → 直接用流式 final
    h.setSense(false)
    setControl({ partialText: '关', finalText: '关-final' })
    await feedUntilReady(h.rt, 's5', 3)
    globalThis.__senseText = '不应使用'
    fin = await h.rt.feed('s5', new Float32Array(0), true, 1600, 3, true)
    assert.equal(fin.text, '关-final')
    // 流式 final 失败 + SenseVoice 非空 → 段失败终态（不被重译掩盖）
    h.setSense(true)
    setControl({ partialText: '坏', feedDelayMs: 0 })
    await feedUntilReady(h.rt, 's5', 4)
    setControl({ feedError: 'local_model_decode_failed' })
    globalThis.__senseText = '重译-不应出现'
    fin = await h.rt.feed('s5', new Float32Array(0), true, 1600, 4, true)
    assert.equal(fin.text, '')
    assert.equal(fin.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(fin.failure?.status, 503)
    h.rt.dispose()
  }

  // ============================================================ 6. zh↔en 切换
  console.log('⑥ zh custom ↔ en：旧段固定来源继续；新段按当前目标选源（en 永远内置）')
  resetGlobals()
  {
    materializeEn()
    setControl({ partialText: '中文', finalText: '中文。' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's6', 1)
    // 切到 en：旧自定义段仍持有引用，但新 epoch 必须按当前目标选内置 en（不得返回 model zh）
    h.setLang('en')
    const pe = await h.rt.feed('s6', sample(), false, 0, 2, true)
    assert.equal(pe.model, 'en', 'en 新段必须内置 Kroko')
    assert.equal(pe.text, 'builtin-text')
    assert.equal(globalThis.__builtinCreateCalls, 1, '新 en 段应创建/使用内置 en')
    // 旧自定义段（epoch 1）按段固定来源继续服务，不受新目标影响
    const oldSeg = await h.rt.feed('s6', new Float32Array(0), true, 1600, 1, true)
    assert.equal(oldSeg.text, '中文。', '旧段仍用原自定义来源完成定稿')
    assert.equal(oldSeg.model, 'zh')
    // en 段收尾
    const enFin = await h.rt.feed('s6', new Float32Array(0), true, 1600, 2, true)
    assert.equal(enFin.model, 'en')
    assert.equal(enFin.text, 'builtin-text')
    // 再切回 zh：自定义实例仍 ready，新 zh 段复用、不新建内置 zh
    h.setLang('zh')
    setControl({ partialText: '回中', finalText: '回中。' })
    const zhRes = await h.rt.feed('s6', sample(), false, 0, 3, true)
    assert.equal(zhRes.model, 'zh')
    assert.equal(zhRes.text, '回中')
    assert.equal(globalThis.__builtinCreateCalls, 1, '回 zh 不得新建内置 recognizer')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 1, '回 zh 复用已就绪自定义实例')
    h.rt.dispose()
  }

  // ============================================================ 7. 子进程死亡
  console.log('⑦ 子进程死亡：同 epoch 失败终态；下一新段受控重建')
  resetGlobals()
  {
    setControl({ partialText: '活', finalText: '活。' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's7', 1)
    setControl({ feedExit: 9 })
    const dead = await h.rt.feed('s7', sample(), false, 1600, 1, true)
    assert.equal(dead.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(dead.failure?.status, 503)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'failed')
    assert.equal(h.rt.modelStatus().asr.custom.reason, 'custom_child_exited')
    const bootsBefore = childLog().filter((l) => l.op === 'boot').length
    // 同 epoch 重试/补喂：直接终态，不重喂半段、不自动重建
    const retry = await h.rt.feed('s7', new Float32Array(0), true, 1600, 1, true)
    assert.equal(retry.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, bootsBefore, '同 epoch 不得重建子进程')
    // 下一新段：受控重建并恢复
    setControl({ partialText: '新', finalText: '新。' })
    const next = await feedUntilReady(h.rt, 's7', 2)
    assert.equal(next.text, '新')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, bootsBefore + 1, '下一新段应启动一次新子进程')
    assert.equal(h.rt.modelStatus().asr.custom.state, 'ready')
    assert.equal(globalThis.__builtinCreateCalls, 0, '死亡恢复不得回退内置 zh')
    h.rt.dispose()
  }

  // ============================================================ 8. 超时
  console.log('⑧ 子进程超时：504 segment_lost；同 epoch 不重建；下一新段恢复')
  resetGlobals()
  {
    setControl({ partialText: '慢', finalText: '慢。' })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 120, finalMs: 120, resetMs: 300, shutdownMs: 200 } })
    await feedUntilReady(h.rt, 's8', 1)
    setControl({ feedDelayMs: 400 })
    const slow = await h.rt.feed('s8', sample(), false, 1600, 1, true)
    assert.equal(slow.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(slow.failure?.status, 504)
    const boots = childLog().filter((l) => l.op === 'boot').length
    const retry = await h.rt.feed('s8', new Float32Array(0), true, 1600, 1, true)
    assert.equal(retry.failure?.status, 504)
    assert.equal(childLog().filter((l) => l.op === 'boot').length, boots, '同 epoch 超时不得重建')
    setControl({ partialText: '恢复', finalText: '恢复。' })
    const next = await feedUntilReady(h.rt, 's8', 2)
    assert.equal(next.text, '恢复')
    h.rt.dispose()
  }

  // ============================================================ 9. 解码错误（非致命）
  console.log('⑨ 解码错误：段失败终态、子进程仍存活、下一新段复用')
  resetGlobals()
  {
    setControl({ partialText: '好', finalText: '好。' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's9', 1)
    setControl({ feedError: 'local_model_decode_failed' })
    const bad = await h.rt.feed('s9', sample(), false, 1600, 1, true)
    assert.equal(bad.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(bad.failure?.status, 503)
    const retry = await h.rt.feed('s9', new Float32Array(0), true, 1600, 1, true)
    assert.equal(retry.failure?.errorCode, 'asr_custom_segment_lost')
    assert.equal(h.rt.modelStatus().asr.custom.state, 'ready', '非致命解码错误不应把存活子进程标为 failed')
    const boots = childLog().filter((l) => l.op === 'boot').length
    setControl({ partialText: '复', finalText: '复。' })
    const next = await feedUntilReady(h.rt, 's9', 2)
    assert.equal(next.text, '复')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, boots, '下一新段复用同一存活 child')
    h.rt.dispose()
  }

  // ============================================================ 10. warmup
  console.log('⑩ warmup 自定义目标只启动 child，不触发内置模型/VAD/SenseVoice 下载')
  resetGlobals()
  {
    setControl({ initDelayMs: 30 })
    const h = makeRuntime({ senseOn: true })
    h.rt.warmup()
    await waitFor(() => childLog().some((l) => l.op === 'init'), 1000, 'custom init')
    await sleep(80)
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 1)
    assert.equal(globalThis.__modelEnsureCalls, 0, 'warmup 自定义目标不得触发任何内置模型下载/校验')
    assert.equal(globalThis.__senseCreated, 0, 'warmup 自定义目标不得创建 SenseVoice worker')
    assert.equal(globalThis.__builtinCreateCalls, 0, 'warmup 自定义目标不得创建内置 recognizer')
    await waitFor(() => h.rt.modelStatus().asr.custom.state === 'ready', 1000, 'ready')
    h.rt.dispose()
  }

  // ============================================================ 11. 坏模型路径 init 失败 + retry
  console.log('⑪ init 模型错误：503 unavailable；同 epoch 不重建；手动 retry 只读校验')
  resetGlobals()
  {
    setControl({ initError: 'local_model_file_missing' })
    const h = makeRuntime()
    const bad = await h.rt.feed('s11', sample(), true, 0, 1, true)
    assert.equal(bad.failure?.errorCode, 'asr_custom_unavailable')
    assert.equal(bad.failure?.status, 503)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'failed')
    assert.equal(h.rt.modelStatus().asr.custom.reason, 'custom_model_missing')
    const boots = childLog().filter((l) => l.op === 'boot').length
    // 模型错误属于非瞬时失败：同 epoch 重试与下一新段都不得自动重建
    const sameEpoch = await h.rt.feed('s11', new Float32Array(0), true, 1600, 1, true)
    assert.equal(sameEpoch.failure?.errorCode, 'asr_custom_unavailable')
    const nextEpoch = await h.rt.feed('s11', sample(), false, 0, 2, true)
    assert.equal(nextEpoch.failure?.errorCode, 'asr_custom_unavailable')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, boots, '模型错误不得自动重建')
    // 手动 retry（仍坏）→ false，状态 failed
    assert.equal(await h.rt.retryModel('asr'), false)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'failed')
    // 修好后 retry → 探针通过，ready；只读校验不触发内置下载
    setControl({ partialText: '修好', finalText: '修好。' })
    assert.equal(await h.rt.retryModel('asr'), true)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'ready')
    assert.equal(globalThis.__modelEnsureCalls, 0, '自定义 retry 不得触发内置下载循环')
    const ok = await feedUntilReady(h.rt, 's11', 3)
    assert.equal(ok.text, '修好')
    h.rt.dispose()
  }

  console.log('⑪b 已就绪实例上重试失败：旧实例只服务已有旧段；新段失败可见；重试成功后恢复')
  resetGlobals()
  {
    setControl({ partialText: '旧', finalText: '旧。' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's11b', 1)
    setControl({ initError: 'local_model_path_invalid' })
    assert.equal(await h.rt.retryModel('asr'), false, '候选探针失败应返回 false')
    const st = h.rt.modelStatus().asr.custom
    assert.equal(st.state, 'failed')
    assert.equal(st.reason, 'custom_model_path_invalid')
    assert.equal(st.active, 'none', '新 zh 段无可用自定义来源（旧实例不接新段）')
    // 新段按当前目标选源 → 自定义失败明确可见（不静默用旧实例/内置）
    const failedNew = await h.rt.feed('s11b', sample(), false, 0, 2, true)
    assert.equal(failedNew.failure?.errorCode, 'asr_custom_unavailable')
    assert.equal(failedNew.failure?.status, 503)
    // 已在途的旧段按固定来源继续完成（旧实例仍保留到旧段结束）
    setControl({ partialText: '旧', finalText: '旧。' })
    const oldFin = await h.rt.feed('s11b', new Float32Array(0), true, 1600, 1, true)
    assert.equal(oldFin.text, '旧。')
    // 修复后手动 retry 通过探针 → 新段恢复
    setControl({ partialText: '新', finalText: '新。' })
    assert.equal(await h.rt.retryModel('asr'), true)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'ready')
    const res = await feedUntilReady(h.rt, 's11b', 3)
    assert.equal(res.text, '新')
    assert.equal(globalThis.__builtinCreateCalls, 0)
    h.rt.dispose()
  }

  console.log('⑪c 并发 retry 合并：进行中返回 pending')
  resetGlobals()
  {
    setControl({ initDelayMs: 250 })
    const h = makeRuntime()
    const p1 = h.rt.retryModel('asr')
    await sleep(30)
    const second = await h.rt.retryModel('asr')
    assert.equal(second, 'pending')
    assert.equal(await p1, true)
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 1, '并发 retry 不得重复启动 child')
    h.rt.dispose()
  }

  // ============================================================ 12. dispose 时正在 init
  console.log('⑫ dispose 撞在途 init：不复活、不残留 pending')
  resetGlobals()
  {
    setControl({ initDelayMs: 400 })
    const h = makeRuntime({ timeouts: { initMs: 1200, partialMs: 300, finalMs: 300, resetMs: 200, shutdownMs: 150 } })
    h.rt.warmup()
    await waitFor(() => childLog().some((l) => l.op === 'init'), 1000, 'init started')
    h.rt.dispose()
    await sleep(500)
    assert.notEqual(h.rt.modelStatus().asr.custom.state, 'ready', 'dispose 后不得把在途 init 判为 ready')
    assert.equal(globalThis.__builtinCreateCalls, 0)
  }

  // ============================================================ 13. vadOnly 独立
  console.log('⑬ vadOnly 检测通道不触碰自定义 ASR 子进程')
  resetGlobals()
  {
    const h = makeRuntime()
    const d = await h.rt.detect('s13', sample(512))
    assert.equal(d.isSpeech, false)
    assert.ok(globalThis.__vadCreateCalls >= 1, 'detect 应走独立 VAD')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 0, 'vadOnly 不得启动自定义 ASR child')
    h.rt.dispose()
  }

  // ============================================================ 14. HTTP 终态码
  console.log('⑭ /asr HTTP：loading 202；自定义不可用 503；段超时 504')
  resetGlobals()
  {
    // 不可用（配置非法）
    const h = makeRuntime({ custom: { kind: 'invalid' } })
    const r503 = await callAsrHttp(h.rt, 's14', '/asr?sessionId=s14&epoch=1', Buffer.from(sample().buffer))
    assert.equal(r503.status, 503)
    assert.equal(r503.body.code, 'asr_custom_unavailable')
    assert.ok(!JSON.stringify(r503.body).includes(CUSTOM_DIR))
    h.rt.dispose()
  }
  resetGlobals()
  {
    // loading（init 延迟期间 partial → 202）
    setControl({ initDelayMs: 250 })
    const h = makeRuntime()
    const r202 = await callAsrHttp(h.rt, 's14b', '/asr?sessionId=s14b&epoch=1', Buffer.from(sample().buffer))
    assert.equal(r202.status, 202)
    assert.equal(r202.body.loading, true)
    h.rt.dispose()
  }
  resetGlobals()
  {
    // 段失败（child 退出）
    setControl({ partialText: 'x', finalText: 'x' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's14c', 1)
    setControl({ feedExit: 5 })
    const r503 = await callAsrHttp(h.rt, 's14c', '/asr?sessionId=s14c&epoch=1&final=1', Buffer.alloc(0))
    assert.equal(r503.status, 503)
    assert.equal(r503.body.code, 'asr_custom_segment_lost')
    h.rt.dispose()
  }
  resetGlobals()
  {
    // 段超时 → 504
    setControl({ partialText: 'x', feedDelayMs: 300 })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 120, finalMs: 120, resetMs: 200, shutdownMs: 150 } })
    await feedUntilReady(h.rt, 's14d', 1)
    const r504 = await callAsrHttp(h.rt, 's14d', '/asr?sessionId=s14d&epoch=1&final=1', Buffer.alloc(0))
    assert.equal(r504.status, 504)
    assert.equal(r504.body.code, 'asr_custom_segment_lost')
    h.rt.dispose()
  }

  // ============================================================ 15. 状态/路径不泄露
  console.log('⑮ modelStatus：稳定原因码、无路径/原始异常')
  resetGlobals()
  {
    setControl({ initError: 'local_model_external_data' })
    const h = makeRuntime()
    await h.rt.feed('s15', sample(), true, 0, 1, true)
    const st = h.rt.modelStatus()
    const json = JSON.stringify(st)
    assert.ok(!json.includes(CUSTOM_DIR), '状态不得包含自定义目录')
    assert.ok(!json.includes('enc.onnx'), '状态不得包含自定义文件名')
    assert.equal(st.asr.custom.reason, 'custom_model_external_data')
    assert.equal(st.asr.custom.state, 'failed')
    h.rt.dispose()
  }

  // ============================================================ 16. reset 在途 final
  console.log('⑯ reset 指定段：作废旧段结果并清理指定流')
  resetGlobals()
  {
    setControl({ partialText: '中途', finalText: '中途-final', feedDelayMs: 120 })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 2000, finalMs: 2000, resetMs: 400, shutdownMs: 300 } })
    await feedUntilReady(h.rt, 's16', 1)
    const fp = h.rt.feed('s16', new Float32Array(0), true, 1600, 1, true)
    await sleep(20)
    h.rt.reset('s16', 1)
    const out = await fp
    assert.notEqual(out.text, '中途-final', '段 reset 后旧定稿不得照常返回文本')
    await waitFor(() => childLog().some((l) => l.op === 'reset'), 1000, 'segment reset')
    h.rt.dispose()
  }

  // ============================================================ 17. reset 隔离（B2 Blocker 1）
  console.log('⑰ reset 只清本会话流；空会话 reset 不触达 child；init 期间空 reset 不杀 child')
  resetGlobals()
  {
    setControl({ partialText: 'A', echoSamples: true })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 'sA', 1)
    // 空会话 B 整场 reset：不得向 child 发任何清场
    h.rt.reset('emptyB')
    await sleep(50)
    assert.equal(childLog().filter((l) => l.op === 'reset').length, 0, '空会话 reset 不得向 child 发 reset')
    // B 有段时：整场 reset 只清 B 拥有的 streamId，A 的流不受影响
    await feedUntilReady(h.rt, 'sB', 1)
    const partialStreams = childLog().filter((l) => l.op === 'feed' && !l.final).map((l) => l.streamId)
    assert.equal(partialStreams.length, 2)
    h.rt.reset('sB')
    await waitFor(() => childLog().some((l) => l.op === 'reset' && l.streamId === partialStreams[1]), 1000, 'B per-stream reset')
    assert.ok(!childLog().some((l) => l.op === 'reset' && l.streamId === null), '不得全量清场')
    assert.ok(!childLog().some((l) => l.op === 'reset' && l.streamId === partialStreams[0]), '不得清 A 的流')
    // A 的样本必须完整保留：空包 final 经 child 读到 1600 样本
    const fin = await h.rt.feed('sA', new Float32Array(0), true, 1600, 1, true)
    assert.equal(fin.text, 'samples:1600', '清理会话 B 后 A 的 final 仍应完整')
    h.rt.dispose()
  }
  resetGlobals()
  {
    setControl({ initDelayMs: 300 })
    const h = makeRuntime()
    h.rt.warmup()
    await waitFor(() => childLog().some((l) => l.op === 'init'), 1000, 'init started')
    h.rt.reset('emptyB')
    await waitFor(() => h.rt.modelStatus().asr.custom.state === 'ready', 1500, 'ready after empty reset')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 1, 'init 后空会话 reset 不得杀/重建 child')
    assert.equal(childLog().filter((l) => l.op === 'reset').length, 0, '空会话 reset 不得发 reset')
    const p = await h.rt.feed('s17', sample(), false, 0, 1, true)
    assert.equal(p.text, 'custom')
    h.rt.dispose()
  }

  // ============================================================ 18. 终态优先（B2 Blocker 2）
  console.log('⑱ 已成功/已作废 final 优先于来源获取；候选失败不得覆盖')
  resetGlobals()
  {
    setControl({ partialText: '缓存', finalText: '缓存成功' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's18', 1)
    const ok = await h.rt.feed('s18', new Float32Array(0), true, 1600, 1, true)
    assert.equal(ok.text, '缓存成功')
    // child 退出后候选 init 失败；同 epoch 重放必须仍返回成功 final
    setControl({ feedExit: 2 })
    const died = await h.rt.feed('s18', sample(), false, 0, 2, true)
    assert.equal(died.failure?.errorCode, 'asr_custom_segment_lost')
    setControl({ initError: 'local_model_file_missing' })
    const boots = childLog().filter((l) => l.op === 'boot').length
    const replay = await h.rt.feed('s18', new Float32Array(0), true, 1600, 1, true)
    assert.equal(replay.text, '缓存成功', '已成功 final 不得被候选失败覆盖成 503')
    assert.equal(replay.failure, undefined)
    assert.equal(childLog().filter((l) => l.op === 'boot').length, boots, '已成功 final 重放不得再触发候选 init')
    h.rt.dispose()
  }
  resetGlobals()
  {
    // 冷启动先按段 reset（写入 dropped）再让候选失败：dropped 必须保留
    setControl({ initDelayMs: 200, initError: 'local_model_file_missing' })
    const h = makeRuntime()
    const p = await h.rt.feed('s18b', sample(), false, 0, 1, true)
    assert.equal(p.loading, true)
    await sleep(20)
    h.rt.reset('s18b', 1)
    await sleep(300)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'failed')
    const out = await h.rt.feed('s18b', new Float32Array(0), true, 1600, 1, true)
    assert.equal(out.dropped, true, '已作废段不得被候选失败覆盖成 503')
    assert.equal(out.failure, undefined)
    h.rt.dispose()
  }

  // ============================================================ 19. final 队满清理（Important）
  console.log('⑲ 并发 final 被 B1 pending 上限拒绝：该流按 streamId reset，不遗留半流')
  resetGlobals()
  {
    setControl({ partialText: 'p', finalText: 'f', feedDelayMs: 0 })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 2000, finalMs: 2000, resetMs: 400, shutdownMs: 300 } })
    await feedUntilReady(h.rt, 's19', 1)
    await feedUntilReady(h.rt, 's19', 2)
    await feedUntilReady(h.rt, 's19', 3)
    const partialStreams = childLog().filter((l) => l.op === 'feed' && !l.final).map((l) => l.streamId)
    const thirdStream = partialStreams[2]
    setControl({ partialText: 'p', finalText: 'f', feedDelayMs: 250 })
    const finals = await Promise.all([
      h.rt.feed('s19', new Float32Array(0), true, 1600, 1, true),
      h.rt.feed('s19', new Float32Array(0), true, 1600, 2, true),
      h.rt.feed('s19', new Float32Array(0), true, 1600, 3, true),
    ])
    assert.ok(finals.some((x) => x.failure?.errorCode === 'asr_custom_segment_lost'), '被队列拒绝的 final 应明确失败')
    await waitFor(() => childLog().some((l) => l.op === 'reset' && l.streamId === thirdStream), 1500, 'reset for rejected stream')
    assert.ok(!childLog().some((l) => l.op === 'reset' && l.streamId === null), '不得用全量 reset 清理')
    h.rt.dispose()
  }

  // ============================================================ 20. TTS 受管目录归属（Important）
  console.log('⑳ TTS 受管目录重定向到自定义目录时被归属校验拒绝')
  {
    const { config } = customSnapshot()
    for (const ttsName of ['sherpa-onnx-vits-zh-ll', 'kokoro-int8-multi-lang-v1_1', 'kokoro-multi-lang-v1_1']) {
      const root = join(tmp, `tts-managed-${ttsName}`)
      const customDir = join(root, 'custom')
      mkdirSync(customDir, { recursive: true })
      for (const f of [config.encoder, config.decoder, config.joiner, config.tokens]) writeFileSync(join(customDir, f), 'x')
      const repoRoot = join(root, 'cache', 'csukuangfj')
      mkdirSync(repoRoot, { recursive: true })
      const managed = join(repoRoot, ttsName)
      symlinkSync(customDir, managed)
      await assert.rejects(
        resolveLocalModelFiles(
          { dir: customDir, encoder: config.encoder, decoder: config.decoder, joiner: config.joiner, tokens: config.tokens },
          { cacheDir: join(root, 'cache'), managedPaths: [managed] },
        ),
        (e) => e?.code === 'local_model_overlap',
      )
    }
  }

  // ============================================================ 21. 语言切换绕过选源（B2 Blocker 4）
  console.log('㉑ 队列内切到自定义 zh：第二请求仍按入队时捕获的 en 目标，不创建内置 zh')
  resetGlobals()
  {
    const gate = Promise.withResolvers()
    globalThis.__ensureGate = gate.promise
    globalThis.__failFirstEn = true
    let lang = 'en'
    const h = makeRuntime({ lang: 'en' })
    // 两个 en 请求同时进入 getRecognizer 队列；首个 en ensure 失败
    const p1 = h.rt.feed('s21a', sample(), false, 0, 1, true)
    const p2 = h.rt.feed('s21b', sample(), false, 0, 1, true)
    await sleep(20)
    // 队列尚未执行时切到自定义 zh
    lang = 'zh'
    h.setLang('zh')
    gate.resolve()
    await p1.catch(() => undefined)
    const r2 = await p2
    // 第二请求必须按入队时捕获的 en 目标（首个 en 失败已触发 60s 退避），
    // 不得因队列内重读语言而创建内置中文 recognizer（旧缺陷：创建内置 zh 四件套）。
    const created = globalThis.__recCreates ?? []
    assert.ok(
      !created.some((p) => String(p).includes('sherpa-onnx-streaming-zipformer-zh-int8')),
      `不得创建内置 zh recognizer（actual=${JSON.stringify(created)}）`,
    )
    assert.equal(created.length, 0, `en 加载失败后不应创建任何 recognizer（actual=${JSON.stringify(created)}）`)
    assert.equal(r2.loading, true, '第二请求应保持加载中/失败语义，返回内置 zh 转写即为绕过自定义选源')
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 0, '入队 en 请求不得启动自定义 child')
    // 此时新请求目标 zh 自定义 → 走 child（如 en 文件已交付的模型不缓存时等待；这里仅验证不回退内置 zh）
    globalThis.__ensureGate = null
    h.rt.dispose()
  }


  // ============================================================ 23-25. 来源等待边界（B2 复审 Blocker 2）
  console.log('㉓ 旧 zh final 等 init 期间整场 reset 并由 en 同 epoch 先定稿：旧请求不得返回 en-new')
  resetGlobals()
  {
    materializeEn()
    setControl({ initDelayMs: 300, initError: 'local_model_file_missing' })
    const h = makeRuntime({ lang: 'zh' })
    const oldP = h.rt.feed('s23', sample(), true, 0, 1, true)
    await sleep(20)
    h.rt.reset('s23')
    h.setLang('en')
    const enP = await h.rt.feed('s23', sample(), true, 0, 1, true)
    assert.equal(enP.model, 'en')
    assert.equal(enP.text, 'builtin-text')
    const old = await oldP
    assert.equal(old.dropped, true, '旧代请求应明确取消（dropped）')
    assert.equal(old.text ?? '', '', '旧代请求不得串取新代 en-new 文本')
    assert.equal(old.failure, undefined)
    assert.equal(childLog().filter((l) => l.op === 'boot').length, 1)
    h.rt.dispose()
  }

  console.log('㉔ zh partial 202 后切 en 同 epoch 正常定稿；旧候选失败不得把该段 final 改成 503')
  resetGlobals()
  {
    materializeEn()
    setControl({ initDelayMs: 300, initError: 'local_model_file_missing' })
    const h = makeRuntime({ lang: 'zh' })
    const zhP = await h.rt.feed('s24', sample(), false, 0, 1, true)
    assert.equal(zhP.loading, true, 'zh 冷启动 partial 应 202 loading')
    h.setLang('en')
    const enPartial = await h.rt.feed('s24', sample(800), false, 0, 1, true)
    assert.equal(enPartial.model, 'en')
    assert.equal(enPartial.failure, undefined)
    // 等旧 zh 候选失败（300ms）落地
    await sleep(450)
    assert.equal(h.rt.modelStatus().asr.custom.state, 'failed')
    // 同段 en final 不得被旧候选失败覆盖成 503
    const fin = await h.rt.feed('s24', new Float32Array(0), true, 800, 1, true)
    assert.equal(fin.model, 'en')
    assert.equal(fin.failure, undefined, '旧候选失败不得覆盖活跃 en 段终态')
    assert.equal(fin.text, 'builtin-text')
    h.rt.dispose()
  }

  console.log('㉕ 等待中的 en 请求：同代 503 已缓存后返回 503，不得先回 202')
  resetGlobals()
  {
    const gate = Promise.withResolvers()
    globalThis.__ensureGate = gate.promise
    globalThis.__failFirstEn = true
    let lang = 'en'
    const h = makeRuntime({ lang: 'en' })
    const enP = h.rt.feed('s25', sample(), false, 0, 1, true)
    await sleep(20)
    // 同一 session/epoch 由 zh 自定义失败写入 503 终态缓存
    lang = 'zh'
    h.setLang('zh')
    setControl({ initError: 'local_model_file_missing' })
    const zh = await h.rt.feed('s25', sample(), true, 0, 1, true)
    assert.equal(zh.failure?.errorCode, 'asr_custom_unavailable')
    gate.resolve()
    const en = await enP
    assert.equal(en.failure?.errorCode, 'asr_custom_unavailable', '等待中的 en 请求应回已有 503 终态')
    assert.equal(en.failure?.status, 503)
    assert.notEqual(en.loading, true, '不得先回 202 loading')
    h.rt.dispose()
  }

  // ============================================================ 22. 长队满后按流清理（B2 复审 Blocker 1）
  console.log('㉒ 队列占满超过 6 秒（模拟时钟）后，reset 的流仍等待队列释放并完成按流清理')
  resetGlobals()
  {
    setControl({ partialText: 'p', finalText: 'f' })
    const h = makeRuntime({ timeouts: { initMs: 1500, partialMs: 5000, finalMs: 5000, resetMs: 2000, shutdownMs: 300 } })
    await feedUntilReady(h.rt, 'sA', 1)
    await feedUntilReady(h.rt, 'sB', 1)
    await feedUntilReady(h.rt, 'sC', 1)
    const partialStreams = childLog().filter((l) => l.op === 'feed' && !l.final).map((l) => l.streamId)
    assert.equal(partialStreams.length, 3)
    const streamA = partialStreams[0]
    // B/C final 占满 1 在途 + 1 等待队列
    setControl({ partialText: 'p', finalText: 'f', feedDelayMs: 400 })
    const pB = h.rt.feed('sB', new Float32Array(0), true, 1600, 1, true)
    const pC = h.rt.feed('sC', new Float32Array(0), true, 1600, 1, true)
    await sleep(20)
    h.rt.reset('sA')
    const realNow = Date.now
    let offset = 0
    Date.now = () => realNow() + offset
    try {
      // 关键：把“墙钟”推进 7 秒，模拟队满持续 >6s（旧实现固定 6s 截止会永久放弃）
      offset = 7000
      await Promise.all([pB, pC])
      await waitFor(() => childLog().some((l) => l.op === 'reset' && l.streamId === streamA), 3000, 'A reset after long queue')
      assert.ok(!childLog().some((l) => l.op === 'reset' && l.streamId === null), '不得用全量 reset')
      assert.equal(h.rt.modelStatus().asr.custom.state, 'ready', 'child 仍 ready，reset 不得杀 child')
    } finally {
      Date.now = realNow
    }
    h.rt.dispose()
  }
} finally {
  // dispose 触发的子进程退出是异步的；全量并发运行时给清理留出重试窗口，避免 ENOTEMPTY。
  rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
}

console.log('\nasr-custom-host：全部用例通过')
