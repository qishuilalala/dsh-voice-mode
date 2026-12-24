/**
 * Issue #93：采集端噪声抑制默认开启（可显式关闭）。
 * 行为级：真 asr.ts + 假浏览器 getUserMedia 约束捕获；不依赖真实麦克风。
 * 注：手工补丁曾把自适应噪声门限当作主修复；真机/对抗复核表明它会把持续语音
 * 学成底噪并提前定稿，因此本版撤销自适应门限，改用 issue 实测有效的浏览器 NS
 * （默认 true；false 保留给外放/自研 AEC 环境）。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-issue93-ns-'))

let NOW = 1_000_000
Date.now = () => NOW
globalThis.performance = { now: () => NOW }
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = { origin: 'http://127.0.0.1:3018' }

const SR = 16000
const FRAME = 1024
let capturedNode = null
let gumCalls = []

class FakeAudioWorkletNode {
  constructor(ctx) {
    if (!ctx) throw new TypeError('AudioWorkletNode: null AudioContext')
    this.port = { onmessage: null }
    capturedNode = this
  }
  connect() {}
  disconnect() {}
}
class FakeAudioContext {
  constructor() {
    this.sampleRate = SR
    this.destination = {}
    this.audioWorklet = { addModule: async () => {} }
  }
  createMediaStreamSource() {
    return { connect() {} }
  }
  createScriptProcessor() {
    return { connect() {}, disconnect() {}, onaudioprocess: null }
  }
  async resume() {}
  async close() {}
}
const fakeTrack = { getSettings: () => ({ echoCancellation: true }), stop() {} }
const fakeStream = { getAudioTracks: () => [fakeTrack], getTracks: () => [fakeTrack] }
globalThis.AudioContext = FakeAudioContext
globalThis.AudioWorkletNode = FakeAudioWorkletNode
globalThis.window = { AudioContext: FakeAudioContext, addEventListener() {}, removeEventListener() {} }
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    mediaDevices: {
      getUserMedia: async (constraints) => {
        gumCalls.push(constraints)
        return fakeStream
      },
    },
  },
})
globalThis.fetch = async () => new Response(JSON.stringify({ text: '', endpoint: false }), { status: 200 })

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
  plugins: [{ name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } }],
  logLevel: 'silent',
})
const { createAsrEngine } = await import(pathToFileURL(bundle).href)

function makeEngine(extra = {}) {
  return createAsrEngine(
    {
      silenceMs: 1500,
      basePath: '/voice-mode',
      mode: 'toggle',
      bargeInMode: 'auto',
      wakeWord: '',
      isPlaying: () => false,
      ...extra,
    },
    'sess-issue93-ns',
  )
}

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}

await t('getUserMedia：noiseSuppression 缺省（未传）也必须请求 true；AGC 仍 false', async () => {
  gumCalls = []
  const engine = makeEngine()
  await engine.start()
  const a = gumCalls.at(-1)?.audio
  assert.equal(a?.noiseSuppression, true, '默认未开启浏览器噪声抑制——Issue #93 高底噪默认场景未修复')
  assert.equal(a?.autoGainControl, false, 'AGC 必须保持禁用（线性回声路径/增益前置风险）')
  assert.equal(a?.echoCancellation, true, '原生 AEC 约束不得丢失')
  await engine.stop()
})

await t('getUserMedia：显式 noiseSuppression:false → 恢复旧 L0 线性路径（外放/自研 AEC 逃生口）', async () => {
  gumCalls = []
  const engine = makeEngine({ noiseSuppression: false })
  await engine.start()
  assert.equal(gumCalls.at(-1)?.audio?.noiseSuppression, false, '显式 false 未生效')
  await engine.stop()
})

rmSync(tmp, { recursive: true, force: true })
console.log(`\nissue93-noise-suppression：${passed} 项通过`)
