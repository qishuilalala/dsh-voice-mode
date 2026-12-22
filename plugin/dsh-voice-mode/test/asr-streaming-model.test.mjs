/**
 * Issue #88：流式识别模型（zh 默认 / en Kroko）行为级单测。
 * 运行：node test/asr-streaming-model.test.mjs
 *
 * 覆盖：
 *  1) 缺省（不传 streamingAsrModel）仍是 zh：模型路径 + 0.5s 定稿尾垫不变（I10 零回归）；
 *  2) en：使用 Kroko 四文件路径，定稿尾垫 1.5s；
 *  3) 已有段/在途定稿存在时不切模型（不 free 旧 recognizer，I1）；
 *  4) 旧段全部定稿后，下一段才切换并释放旧 recognizer；
 *  5) modelStatus 的 asr.lang/repo 跟随设置。
 *
 * 实现：esbuild 编译 asr-host.ts，stub 掉 sherpa-onnx 与 models.ts，避免真实模型/网络。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-asr-model-'))

const sherpaStub = join(tmp, 'sherpa-stub.mjs')
writeFileSync(
  sherpaStub,
  `
export function createOnlineRecognizer(config) {
  const rec = {
    freeCalls: 0,
    freed: false,
    postFreeCalls: 0,
    config: { featConfig: { sampleRate: 16000 } },
    createStream() {
      const s = {
        accepts: [],
        freed: false,
        acceptWaveform(sr, samples) { this.accepts.push({ sr, len: samples.length }) },
        clear() {},
        free() { this.freed = true },
      }
      globalThis.__recStreams.push(s)
      return s
    },
    isReady(stream) {
      if (rec.freed) { rec.postFreeCalls++; return false }
      if (stream === globalThis.__recStreams[0] && globalThis.__readyCalls > 0) {
        globalThis.__readyCalls--
        globalThis.__finalStarted = true
        return true
      }
      return false
    },
    decode() { if (rec.freed) rec.postFreeCalls++ },
    getResult() { if (rec.freed) rec.postFreeCalls++; return { text: 'stub' } },
    free() { rec.freeCalls++; rec.freed = true },
  }
  globalThis.__recs.push({ config, rec })
  return rec
}
export function createVad() {
  return {
    acceptWaveform() {},
    isDetected() { return false },
    isEmpty() { return true },
    front() { return { samples: new Float32Array(0), start: 0 } },
    pop() {},
    clear() {},
    free() {},
  }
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
export async function ensureModelFile(opts) { return globalThis.__failRepo !== opts.repo }
`,
)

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
    {
      name: 'stub-models',
      setup(build) {
        build.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub }))
      },
    },
  ],
  logLevel: 'silent',
})

const { createAsrRuntime, MODEL_REPO, EN_MODEL_REPO } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const resetGlobals = () => {
  globalThis.__recs = []
  globalThis.__recStreams = []
  globalThis.__readyCalls = 0
  globalThis.__failRepo = null
  globalThis.__finalStarted = false
}
const makeRuntime = (getModel) => {
  const options = {
    cacheDir: tmp,
    modelHost: () => 'https://huggingface.co',
    senseVoice: () => false,
    silenceMs: () => 1500,
    senseITN: () => true,
    allowCustomHost: false,
    broadcast: () => {},
    bargeInMode: () => 'auto',
  }
  if (getModel) options.streamingAsrModel = getModel
  return createAsrRuntime(options)
}
const feed = (rt, sid, final, epoch, samples = new Float32Array(1600)) =>
  rt.feed(sid, samples, final, final ? 1600 : 0, epoch)

// 需要 Node worker 的 SenseVoice 关闭；只验证流式模型路径。
console.log('asr-streaming-model')

await t('缺省不传 streamingAsrModel：仍用 zh 中文模型 + 0.5s 尾垫', async () => {
  resetGlobals()
  const rt = makeRuntime()
  await feed(rt, 's', false, 0)
  assert.equal(globalThis.__recs.length, 1)
  const cfg = globalThis.__recs[0].config.modelConfig
  assert.ok(cfg.transducer.encoder.endsWith(`${MODEL_REPO}/encoder.int8.onnx`), cfg.transducer.encoder)
  assert.ok(cfg.transducer.joiner.endsWith('/joiner.int8.onnx'), cfg.transducer.joiner)
  assert.ok(cfg.tokens.endsWith('/tokens.txt'), cfg.tokens)
  await feed(rt, 's', true, 0, new Float32Array(0))
  const stream = globalThis.__recStreams[0]
  assert.deepEqual(stream.accepts.map((a) => a.len), [1600, 8000], 'zh 尾垫应为 0.5s=8000 样本')
  rt.dispose()
})

await t('en：使用 Kroko 路径 + 1.5s 尾垫', async () => {
  resetGlobals()
  const rt = makeRuntime(() => 'en')
  await feed(rt, 's', false, 0)
  assert.equal(globalThis.__recs.length, 1)
  const cfg = globalThis.__recs[0].config.modelConfig
  assert.ok(cfg.transducer.encoder.endsWith(`${EN_MODEL_REPO}/encoder.onnx`), cfg.transducer.encoder)
  assert.ok(cfg.transducer.decoder.endsWith('/decoder.onnx'), cfg.transducer.decoder)
  assert.ok(cfg.transducer.joiner.endsWith('/joiner.onnx'), cfg.transducer.joiner)
  assert.ok(cfg.tokens.endsWith('/tokens.txt'), cfg.tokens)
  await feed(rt, 's', true, 0, new Float32Array(0))
  const stream = globalThis.__recStreams[0]
  assert.deepEqual(stream.accepts.map((a) => a.len), [1600, 24000], 'en 尾垫应为 1.5s=24000 样本')
  rt.dispose()
})

await t('旧段/在途定稿存在时不切模型；旧段完成后下一段才切并释放旧 recognizer', async () => {
  resetGlobals()
  let lang = 'zh'
  const rt = makeRuntime(() => lang)
  await feed(rt, 's', false, 0)
  assert.equal(globalThis.__recs.length, 1)
  lang = 'en'
  await feed(rt, 's', false, 1)
  assert.equal(globalThis.__recs.length, 1, '存在旧段时不能切模型/free 旧 recognizer')
  await feed(rt, 's', true, 0, new Float32Array(0))
  assert.equal(globalThis.__recs.length, 1, '旧段定稿完成但另一段仍在时不能切模型')
  await feed(rt, 's', true, 1, new Float32Array(0))
  assert.equal(globalThis.__recs[0].rec.freeCalls, 0, '旧 recognizer 在所有段定稿前不得 free')
  // 无对应段、无样本的 final：不得留下空会话 map 阻塞模型切换。
  lang = 'zh'
  await rt.feed('s', new Float32Array(0), true, 0, 99)
  lang = 'en'
  await feed(rt, 's', false, 2)
  assert.equal(globalThis.__recs.length, 2, '空闲后的下一段应切到 en')
  assert.equal(globalThis.__recs[0].rec.freeCalls, 1, '旧 recognizer 切换时应恰好释放一次')
  assert.equal(globalThis.__recs[0].rec.postFreeCalls, 0, '旧 recognizer 释放后不得再被调用')
  const cfg2 = globalThis.__recs[1].config.modelConfig
  assert.ok(cfg2.transducer.encoder.endsWith(`${EN_MODEL_REPO}/encoder.onnx`), cfg2.transducer.encoder)
  rt.dispose()
})

await t('新模型就绪失败时保留旧 recognizer（不先 free，继续用旧模型）', async () => {
  resetGlobals()
  let lang = 'zh'
  const rt = makeRuntime(() => lang)
  await feed(rt, 's', false, 0)
  lang = 'en'
  globalThis.__failRepo = EN_MODEL_REPO
  await feed(rt, 's', false, 1)
  assert.equal(globalThis.__recs.length, 1, '新模型下载失败不得重建 recognizer')
  assert.equal(globalThis.__recs[0].rec.freeCalls, 0, '旧 recognizer 在新模型就绪前不得 free')
  assert.ok(
    globalThis.__recs[0].config.modelConfig.transducer.encoder.endsWith(`${MODEL_REPO}/encoder.int8.onnx`),
    '失败后仍应使用旧模型服务',
  )
  rt.dispose()
})

await t('在途 finalize 期间 reset + 切语言仍不 free 旧 recognizer（引用计数守卫）', async () => {
  resetGlobals()
  let lang = 'zh'
  const rt = makeRuntime(() => lang)
  await feed(rt, 's', false, 0)
  lang = 'en'
  globalThis.__readyCalls = 1000
  const finalP = rt.feed('s', new Float32Array(0), true, 1600, 0)
  // 等 finalize 真正进入 decode/让出循环（见到 slow final 的第一次 isReady）。
  for (let i = 0; i < 100 && !globalThis.__finalStarted; i++) await new Promise((r) => setImmediate(r))
  assert.ok(globalThis.__finalStarted, 'slow finalize 未启动')
  rt.reset('s') // reset 会清空 finalizing map；只有引用计数仍能阻止 free
  await feed(rt, 's', false, 1)
  assert.equal(globalThis.__recs.length, 1, 'finalize 在途时 getRecognizer 不得切模型/新建 recognizer')
  assert.equal(globalThis.__recs[0].rec.freeCalls, 0, 'finalize 在途时不得 free 旧 recognizer')
  await finalP
  assert.equal(globalThis.__recs[0].rec.postFreeCalls, 0, 'finalize 使用的旧 recognizer 不得被提前释放')
  globalThis.__readyCalls = 0
  await feed(rt, 's', true, 1, new Float32Array(0))
  await feed(rt, 's', false, 2)
  assert.equal(globalThis.__recs.length, 2, 'finalize 结束且段清空后应切换')
  assert.equal(globalThis.__recs[0].rec.freeCalls, 1, 'finalize 结束后旧 recognizer 只释放一次')
  assert.equal(globalThis.__recs[0].rec.postFreeCalls, 0, '不得出现 free 后调用')
  rt.dispose()
})

await t('modelStatus.asr.lang/repo 跟随当前流式模型', async () => {
  resetGlobals()
  let lang = 'zh'
  const rt = makeRuntime(() => lang)
  const zh = rt.modelStatus().asr
  assert.equal(zh.lang, 'zh')
  assert.equal(zh.repo, MODEL_REPO)
  lang = 'en'
  const en = rt.modelStatus().asr
  assert.equal(en.lang, 'en')
  assert.equal(en.repo, EN_MODEL_REPO)
  assert.deepEqual(en.files.map((f) => f.name), ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'])
  rt.dispose()
})

console.log(`\n${passed} passed`)
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }))
