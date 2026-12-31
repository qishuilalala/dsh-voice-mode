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
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Readable } from 'node:stream'

const here = fileURLToPath(new URL('.', import.meta.url))
const pluginRoot = join(here, '..')
// 放插件目录下：真子进程/测试脚本的裸导入（如 sherpa-onnx）可沿父目录解析。
const tmp = mkdtempSync(join(pluginRoot, '.tmp-asr-custom-host-'))
const cacheDir = join(tmp, 'cache')
mkdirSync(cacheDir, { recursive: true })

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
    if (!streams.has(msg.streamId)) streams.set(msg.streamId, String(c.partialText ?? 'custom'))
    let text = streams.get(msg.streamId)
    if (msg.final === true) {
      text = c.finalText !== undefined ? String(c.finalText) : text + String(c.finalTail ?? '。')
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
export function createOnlineRecognizer() {
  globalThis.__builtinCreateCalls = (globalThis.__builtinCreateCalls || 0) + 1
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
export async function ensureModelFile() { globalThis.__modelEnsureCalls = (globalThis.__modelEnsureCalls || 0) + 1; return true }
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

const resetGlobals = () => {
  globalThis.__builtinCreateCalls = 0
  globalThis.__vadCreateCalls = 0
  globalThis.__modelEnsureCalls = 0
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
    // 切回 zh：有旧可用实例（内置 en）→ 继续旧实例并显示失败，不得启用内置 zh
    h.setLang('zh')
    const pz = await h.rt.feed('s2', sample(), false, 0, 2, true)
    assert.equal(pz.model, 'en', '有旧实例时继续旧实例服务')
    assert.equal(pz.text, 'builtin-text')
    assert.equal(globalThis.__builtinCreateCalls, 1, '自定义 zh 失败不得启用内置 zh（不得再建 recognizer）')
    const st = h.rt.modelStatus().asr
    assert.equal(st.source, 'custom')
    assert.equal(st.custom.state, 'failed')
    assert.equal(st.custom.reason, 'custom_config_invalid')
    assert.equal(st.custom.active, 'builtin', '实际来源如实显示旧内置实例')
    assert.ok(!JSON.stringify(st).includes(CUSTOM_DIR), '状态不得泄露自定义目录路径')
    assert.equal(childLog().length, 0, '非法配置不启动子进程')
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
    const feeds = logs.filter((l) => l.op === 'feed')
    assert.ok(feeds.some((f) => f.final === false && f.samples === 1600), 'partial 应经 child feed')
    assert.ok(feeds.some((f) => f.final === true && f.samples === 0), '空包 final 应经 child 补尾')
    const st = h.rt.modelStatus().asr
    assert.equal(st.source, 'custom')
    assert.equal(st.custom.state, 'ready')
    assert.equal(st.custom.active, 'custom')
    assert.equal(st.custom.reason, null)
    // 整场 reset 经 child
    h.rt.reset('s3')
    await waitFor(() => childLog().some((l) => l.op === 'reset' && l.streamId === null), 1000, 'whole reset')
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
  console.log('⑥ zh custom ↔ en：旧段/在途 final 完成后才切换')
  resetGlobals()
  {
    materializeEn()
    setControl({ partialText: '中文', finalText: '中文。' })
    const h = makeRuntime()
    await feedUntilReady(h.rt, 's6', 1)
    // 切换到 en：旧自定义段仍在（segments.size>0）→ 继续自定义来源
    h.setLang('en')
    const pe = await h.rt.feed('s6', sample(), false, 0, 2, true)
    assert.equal(pe.model, 'zh', '旧段存在时新段继续使用旧来源')
    assert.equal(globalThis.__builtinCreateCalls, 0, '旧段完成前不得切到内置 en')
    // 旧段在途 final 期间切 en：仍保留自定义（引用计数）
    setControl({ partialText: '中文2', finalText: '中文2。' })
    const oldSeg = await h.rt.feed('s6', new Float32Array(0), true, 1600, 1, true)
    assert.equal(oldSeg.text, '中文2。')
    const newSeg = await h.rt.feed('s6', new Float32Array(0), true, 1600, 2, true)
    assert.equal(newSeg.model, 'zh')
    // 两段都已结束 → 下一次 en 切到内置 en
    const enRes = await h.rt.feed('s6', sample(), false, 0, 3, true)
    assert.equal(enRes.model, 'en')
    assert.equal(enRes.text, 'builtin-text')
    assert.equal(globalThis.__builtinCreateCalls, 1, '段边界后应切到内置 en')
    const enFin = await h.rt.feed('s6', new Float32Array(0), true, 1600, 3, true)
    assert.equal(enFin.model, 'en')
    // 再切回 zh：自定义实例仍 ready，无需重建 child；且不创建内置 zh
    h.setLang('zh')
    setControl({ partialText: '回中', finalText: '回中。' })
    const zhRes = await h.rt.feed('s6', sample(), false, 0, 4, true)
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
  console.log('⑪ init 模型错误：503 unavailable；同 epoch 不重建；手动 retry 只读校验；失败保留旧实例')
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

  console.log('⑪b 已就绪实例上重试失败：保留旧实例继续服务并显示失败')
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
    assert.equal(st.active, 'custom', '旧可用实例应继续作为实际来源')
    // 旧实例继续服务 zh 段
    setControl({ partialText: '仍可用', finalText: '仍可用。' })
    const res = await feedUntilReady(h.rt, 's11b', 2)
    assert.equal(res.text, '仍可用')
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
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log('\nasr-custom-host：全部用例通过')
