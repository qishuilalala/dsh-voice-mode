/**
 * I-18 行为锁：抢救种子跨句存活导致 AI 声并入用户消息。
 * 运行：node test/salvage-seed-cross-sentence.test.mjs
 *
 * 根因：预录环/种子按含 400ms+ 尾窗的 isPlaying 维护，尾窗内下句续播使其恒真 → 无句边界；
 * 尾窗内 detect 判真锁的陈旧种子跨句存活。修复：AsrConfig.isPlayingRaw（裸播放态），
 * 上升/下降沿清环+种子，环只在裸播放时累积，种子锁定加「响应时裸播放 && 请求体在本次
 * 裸播放起点之后」双守卫。
 * 不变量：本测试只读 src/，不改任何源码。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { liveInputCtx, makeFakeAudioContext, voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub } from './helpers/mic-renderer.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-p1asr-'))

// ---------------------------------------------------------------- 可控时钟
let NOW = 1_000_000
Date.now = () => NOW
globalThis.performance = { now: () => NOW }

// ---------------------------------------------------------------- 浏览器 API mock
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = { origin: 'http://127.0.0.1:3018' }

const SR = 16000
const FRAME = 1024 // 64ms
const SIL_AMP = 0.0005 // 静音（低于门限，不产字）
const AMP_A = 0.06 // 频段甲
const AMP_B = 0.12 // 频段乙
const CHAR_A = '甲'
const CHAR_B = '乙'

let capturedNode = null
class FakeAudioWorkletNode {
  constructor(ctx) {
    if (!ctx) throw new TypeError('AudioWorkletNode: null AudioContext')
    this.port = { onmessage: null }
    capturedNode = this
  }
  connect() {}
  disconnect() {}
}
const rig = { acThrows: false, srcThrows: false, trackStops: 0, ctxCloses: 0 }
class FakeAudioContext extends makeFakeAudioContext().FakeAudioContext {
  constructor() {
    super()
    if (rig.acThrows) throw new Error('AudioContext ctor boom')
    this.sampleRate = SR
    this.destination = {}
    this.audioWorklet = { addModule: async () => {} }
  }
  createMediaStreamSource() {
    if (rig.srcThrows) throw new Error('createMediaStreamSource boom')
    return { connect() {} }
  }
  createScriptProcessor() {
    return { connect() {}, disconnect() {}, onaudioprocess: null }
  }
  async resume() {}
  async close() { rig.ctxCloses++ }
}
const fakeTrack = { getSettings: () => ({ echoCancellation: true }), stop() { rig.trackStops++ } }
const fakeStream = { getAudioTracks: () => [fakeTrack], getTracks: () => [fakeTrack] }
globalThis.AudioContext = FakeAudioContext
globalThis.window = { AudioContext: FakeAudioContext }
Object.defineProperty(globalThis, 'navigator', {
  value: { mediaDevices: { getUserMedia: async () => fakeStream } },
  configurable: true,
  writable: true,
})
globalThis.AudioWorkletNode = FakeAudioWorkletNode

// ---------------------------------------------------------------- 假 host（按 epoch 累积）
const BLOCK = Math.round((SR * 200) / 1000) // 200ms 一块，一块产一个字
const streams = new Map() // epoch -> { fed, blocks }
const hostLog = { partials: 0, finals: 0, resets: 0, details: 0 }
const hostCtl = { p202: false, speech: false, reqs: [] }
// 5s 重试间隔压成 0（测试不真等）
const realSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (fn, ms, ...a) => realSetTimeout(fn, ms >= 5000 ? 0 : ms, ...a)

/** 把样本并入 epoch 流的块统计（绝对位置 → 块号；缺口补静音保块边界稳定）。 */
const appendBlock = (st, absStart, samples) => {
  for (let i = 0; i < samples.length; i++) {
    const bi = Math.floor((absStart + i) / BLOCK)
    let b = st.blocks.get(bi)
    if (!b) {
      b = { sum: 0, n: 0 }
      st.blocks.set(bi, b)
    }
    b.sum += Math.abs(samples[i])
    b.n++
  }
}

const feed = (epoch, offset, samples) => {
  let st = streams.get(epoch)
  if (!st) {
    st = { fed: 0, blocks: new Map() }
    streams.set(epoch, st)
  }
  if (samples.length === 0) return st
  const end = offset + samples.length
  if (end > st.fed) {
    const gap = Math.max(0, offset - st.fed)
    if (gap > 0) appendBlock(st, st.fed, new Float32Array(gap)) // 缺口补静音
    const skip = Math.max(0, st.fed - offset)
    if (skip < samples.length) appendBlock(st, offset + skip, samples.subarray(skip))
    st.fed = end
  }
  return st
}

/** 整条 epoch 流的转写：逐块按均值定频段（静音块不产字）。 */
const streamText = (st) => {
  if (!st) return ''
  const idx = [...st.blocks.keys()].sort((a, b) => a - b)
  let out = ''
  for (const bi of idx) {
    const b = st.blocks.get(bi)
    const mean = b.sum / Math.max(1, b.n)
    if (mean < 0.015) continue
    out += mean >= 0.09 ? CHAR_B : CHAR_A
  }
  return out
}

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url))
  const p = u.searchParams
  const epoch = Number(p.get('epoch') ?? 0)
  const offset = Number(p.get('offset') ?? 0)
  const final = p.get('final') === '1'
  if (p.get('reset') === '1') {
    hostLog.resets++
    streams.clear()
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  if (p.get('vadOnly') === '1') {
    hostLog.details++
    return new Response(JSON.stringify({ isSpeech: hostCtl.speech }), { status: 200 })
  }
  const raw = init.body ? new Float32Array(init.body) : new Float32Array(0)
  if (final) {
    hostLog.finals++
    const st = feed(epoch, offset, raw)
    return new Response(JSON.stringify({ text: streamText(st) }), { status: 200 })
  }
  hostLog.partials++
  if (hostCtl.p202) {
    hostCtl.reqs.push({ offset, status: 202 })
    return new Response('{}', { status: 202 })
  }
  hostCtl.reqs.push({ offset, status: 200 })
  const st = feed(epoch, offset, raw)
  return new Response(JSON.stringify({ text: streamText(st), endpoint: false }), { status: 200 })
}

// ---------------------------------------------------------------- bundle 真引擎
const sherpaStub = join(tmp, 'sherpa-stub.mjs')
writeFileSync(sherpaStub, `export function createOnlineRecognizer(){return {}}\nexport function createVad(){return {}}\nexport default {}\n`)
const modelsStub = join(tmp, 'models-stub.mjs')
writeFileSync(
  modelsStub,
  `export const HOST_PRIMARY='https://huggingface.co'\nexport function validateModelHost(h){return h||HOST_PRIMARY}\nexport async function ensureModelFile(){return true}\nexport async function ensureModelTree(){return true}\n`,
)
const bundle = join(tmp, 'asr.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr.ts')],
  outfile: bundle,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  external: ['sherpa-onnx'],
  define: { __AUDIO_WORKLET__: JSON.stringify('/* noop worklet */') },
  plugins: [
    { name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } },
  ],
  logLevel: 'silent',
})
const { createAsrEngine } = await import(pathToFileURL(bundle).href)

// ---------------------------------------------------------------- 驱动辅助
const tick = () => new Promise((r) => setImmediate(r))
/** 让引擎异步链（fetch → 校验 → 发射）跑完。 */
const settle = async (n = 20) => {
  for (let i = 0; i < n; i++) await tick()
}
const msToFrames = (ms) => Math.max(1, Math.round(ms / ((FRAME / SR) * 1000)))

async function frame(amp) {
  NOW += (FRAME / SR) * 1000
  capturedNode.port.onmessage({ data: new Float32Array(FRAME).fill(amp) })
  await tick()
}
async function say(amp, ms) {
  for (let i = 0; i < msToFrames(ms); i++) await frame(amp)
}

function makeEngine(extra = {}) {
  streams.clear()
  hostLog.partials = 0
  hostLog.finals = 0
  hostLog.resets = 0
  hostLog.details = 0
  hostCtl.p202 = false
  hostCtl.speech = false
  hostCtl.reqs = []
  const ctl = { playing: false, raw: false }
  const segments = []
  const engine = createAsrEngine(
    {
      silenceMs: 1500,
      basePath: '/voice-mode',
      mode: 'toggle',
      bargeInMode: 'auto',
      wakeWord: '',
      isPlaying: () => ctl.playing,
      ...(extra)(ctl),
    },
    'sess-p1asr',
  )
  engine.onSegment((t) => segments.push(t))
  return { engine, segments, ctl }
}

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}

const mk = () => makeEngine((ctl) => ({ isPlayingRaw: () => ctl.raw }))
const aiChars = (s) => [...s].filter((c) => c === CHAR_B).length

console.log('① 尾窗内陈旧检测判真 + 下句续播：抢救段不得并入 AI 声')

await t('尾窗(playing 真 raw 假)内 VAD 判真被拒；下句续播后用户开口 → 抢救段 AI 字 ≤2', async () => {
  const h = mk()
  await h.engine.start()
  h.ctl.playing = true
  h.ctl.raw = true
  await say(AMP_B, 1000) // 第一句 AI 声（频段乙）
  h.ctl.raw = false // 句播完：裸播放结束，进入尾窗
  await say(AMP_B, 400) // 尾窗内 AI 残响
  hostCtl.speech = true // 尾窗内 detect 判真（回声/残响）——客户端未采纳
  await say(AMP_B, 200)
  hostCtl.speech = false
  h.ctl.raw = true // 下句续播（尾窗尚未结束，isPlaying 恒真）
  await say(AMP_B, 600)
  hostCtl.speech = true // 用户此刻开口（频段甲，双讲）
  await say(AMP_A, 800)
  await settle(30)
  await h.engine.discardSegment() // 客户端 hardBreak 路径：抢救种子并入新段
  h.ctl.playing = false
  h.ctl.raw = false
  hostCtl.speech = false
  await say(AMP_A, 400)
  await say(SIL_AMP, 1700)
  await settle(40)
  assert.equal(h.segments.length, 1, `应产出 1 条定稿（实际 ${JSON.stringify(h.segments)}）`)
  assert.ok(h.segments[0].includes(CHAR_A), `应含用户字（实际 "${h.segments[0]}"）`)
  assert.ok(aiChars(h.segments[0]) <= 2, `抢救段不得并入 AI 声（实际 AI 字 ${aiChars(h.segments[0])}："${h.segments[0]}"）`)
  await h.engine.stop()
})

await t('带底噪抢话：真实 MicButton 打断一次，预录句首和最后一帧完整，只提交一次', async () => {
  // 仓内 WAV 是测试音。按幅度标记三个音节，混入本测试自行生成的固定种子白噪声。
  // 仅模拟宿主 VAD 和识别，字来自实际上传的 PCM，不按请求时序返回预设整句。
  const wav = readFileSync(join(here, '../../../test/fixtures/zh-60s.wav'))
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.deepEqual([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)], [1, 1, SR, 16])
  const start = wav.indexOf('data')
  assert.ok(start > 0)
  let pos = start + 8, seed = 93
  const rms = samples => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
  const r = micRenderer()
  let draft = ''
  const live = { get draft() { return draft }, attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain' }
  const { ctx } = liveInputCtx(() => live)
  const c = await voiceClient({ react: reactStub }, { ctx })
  window.AudioContext = FakeAudioContext
  capturedNode = null
  let finals = 0, vadChecks = 0
  const submitted = [], interrupts = [], syllables = []
  const inputActions = { setDraft(v) { draft = v }, submit() { submitted.push(draft); draft = '' } }
  const baseFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const { pathname, searchParams: p } = new URL(url)
    if (pathname.endsWith('/config')) return Response.json({ mode: 'toggle', readAloud: 'voice',
      autoSend: true, llmCorrect: false, silenceMs: 1500, bargeInMode: 'auto', interruptLevel: 1 })
    if (pathname.endsWith('/cancel')) interrupts.push(JSON.parse(init.body).reason)
    if (!pathname.endsWith('/asr')) return baseFetch(url, init)
    if (p.has('reset')) return Response.json({ ok: true })
    const data = new Float32Array(init.body)
    if (p.get('vadOnly') === '1') {
      vadChecks++
      return Response.json({ isSpeech: rms(data) > 0.025 })
    }
    // 增量上传可能重试，按 offset 重组，并保留帧数以捕捉只缺最后一帧的回归。
    for (let i = 0; i < data.length; i += FRAME) {
      const level = rms(data.subarray(i, i + FRAME))
      syllables[(Number(p.get('offset')) + i) / FRAME] =
        level < 0.025 ? '' : level < 0.065 ? '等' : level < 0.11 ? '一' : '下'
    }
    const final = p.get('final') === '1'
    if (final) finals++
    const text = syllables.join('').replace(/(.)\1+/gu, '$1')
    return Response.json({ text: final ? text : text.replace(/下$/, ''), endpoint: false })
  }
  const pump = async (gain, frames) => {
    for (let n = 0; n < frames; n++) {
      const data = Float32Array.from({ length: FRAME }, () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        const sample = wav.readInt16LE(pos) / 32768
        pos += 2
        return gain * sample + (seed / 2 ** 32 - 0.5) * 0.032
      })
      await r.advance(FRAME * 1000 / SR)
      capturedNode.port.onmessage({ data })
      await r.flush()
    }
  }
  try {
    await r.mount(() => c.MicButton({ bus: c.bus, sessionId: 'A', inputActions,
      useSession: fn => fn({ running: false }), useInput: fn => fn({ draft, phase: 'idle' }) }))
    r.button().props.onClick({ detail: 1 })
    await r.flush()
    assert.ok(capturedNode?.port.onmessage, '真实 ASR 未开始采集')
    c.emit('turn', { sessionId: 'A', state: 'agent-speaking', turn: 1 })
    c.audio('A', 1)
    await r.flush()
    await pump(0, 12)
    assert.ok(vadChecks >= 3 && c.bus.ui.playing, '仅底噪不能打断播放')
    assert.deepEqual(interrupts, [])
    await pump(0.16, 8)
    assert.equal(c.bus.ui.playing, false)
    assert.deepEqual(interrupts, ['interrupt'])
    await pump(0.30, 6)
    await pump(0.50, 3)
    await pump(0, 24) // 1536ms，刚过断句窗
    assert.equal(finals, 1)
    assert.equal(syllables.join(''), '等'.repeat(8) + '一'.repeat(6) + '下'.repeat(3))
    assert.equal(draft, '等一下')
    assert.deepEqual(submitted, [])
    await r.advance(1200)
    assert.deepEqual(submitted, ['等一下'])
    assert.equal(draft, '')
    await r.render() // 宿主确认发送后清草稿，useInput 应将空值同步回客户端
    await pump(0, 50)
    assert.equal(finals, 1)
    assert.deepEqual(interrupts, ['interrupt'])
    assert.deepEqual(submitted, ['等一下'])
  } finally {
    r.close()
    c.close()
  }
})

rmSync(tmp, { recursive: true, force: true })
console.log(`\nsalvage-seed-cross-sentence：${passed} 项通过，0 项失败`)
