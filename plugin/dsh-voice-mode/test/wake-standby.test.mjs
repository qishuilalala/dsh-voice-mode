/**
 * wake 待机态行为补测（issue #10：唤醒词三项体验修复）。
 * 运行：node test/wake-standby.test.mjs
 *
 * 目的：验证 src/asr.ts 唤醒待机链路的三个修复实际落地：
 *   ① 待机态实时转写（emit partialListeners 在 wake 分支内，不再被 return 吞掉）；
 *   ② 待机段静音弃段（wakeSilenceMs ≥ silenceMs 清段，防段首毒化 + 自愈丢头）+
 *      30s 滚窗补 segmentEpoch++（防在途 partial 回写旧水位）；
 *   ③ reset 门（resetHostStream 串行 + requestPartial 上行前等门开，防清场晚到抹样本）。
 *
 * 实现策略（沿 matchBackchannel.test.mjs 模式）：
 *   1) esbuild 真编译 src/asr.ts（externalize sherpa-onnx + mock './models.ts'）；
 *   2) bundle 源码层守卫存在性（防误删/改条件）；
 *   3) 静音弃段阈值重建纯逻辑测试（与源码同形）。
 *
 * 不变量：本测试仅读取 + mock，不修改 src/。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-wake-standby-'))

let passed = 0
const t = (name, fn) => {
  fn()
  passed++
  console.log('  ✓ ' + name)
}

// Stub: sherpa-onnx（asr.ts 不直接 import，但 asr-host.ts 会）
const sherpaStub = join(tmp, 'sherpa-stub.mjs')
writeFileSync(
  sherpaStub,
  `
export function createOnlineRecognizer() { return {} }
export function createVad() { return {} }
export default { createOnlineRecognizer, createVad }
`,
)
// Stub: ./models.ts
const modelsStub = join(tmp, 'models-stub.mjs')
writeFileSync(
  modelsStub,
  `
export const HOST_PRIMARY = 'https://huggingface.co'
export function validateModelHost(h, _allow) { return h || HOST_PRIMARY }
export async function ensureModelFile() { return true }
export async function ensureModelTree() { return true }
`,
)
// Bundle src/asr.ts
const asrBundle = join(tmp, 'asr.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr.ts')],
  outfile: asrBundle,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  external: ['sherpa-onnx'],
  plugins: [
    {
      name: 'stub-models',
      setup(b) {
        b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub }))
      },
    },
  ],
  logLevel: 'silent',
})
const asrSrc = readFileSync(asrBundle, 'utf8')
await import(pathToFileURL(asrBundle).href) // 触发模块级执行（无顶层异常）

// --------------------------------------------------------------------------
// 1) bundle 源码层守卫存在性
// --------------------------------------------------------------------------
console.log('源码守卫存在性（防回归）')

t('① wake 分支内 emit(partialListeners, …)（待机实时转写）', () => {
  // wake 分支特征：水位推进 → emit → matchWakeWord 三段在 wake 块内顺序出现
  const wakeBranch = asrSrc.indexOf('state === "wake" && wakeEnabled')
  assert.ok(wakeBranch >= 0, 'bundle 缺 wake 分支')
  const after = asrSrc.slice(wakeBranch, wakeBranch + 900)
  const watermark = after.indexOf('uploadedSamples = Math.max(uploadedSamples, from + samples.length)')
  const emitIdx = after.indexOf('emit(partialListeners, out.text ?? "")')
  const matchIdx = after.indexOf('matchWakeWord(out.text ?? "", wakeWord)')
  assert.ok(watermark >= 0, 'wake 分支缺水位推进')
  assert.ok(emitIdx > watermark, 'wake 分支缺 emit(partialListeners)——待机转写被吞（issue #10 问题 2）')
  assert.ok(matchIdx > emitIdx, 'wake 分支缺 matchWakeWord 调用')
})

t('② wakeSilenceMs 静音弃段逻辑存在（含阈值 config.silenceMs）', () => {
  assert.ok(asrSrc.includes('wakeSilenceMs'), 'bundle 缺 wakeSilenceMs——待机段静音弃段被删')
  assert.ok(/wakeSilenceMs >= config\.silenceMs/.test(asrSrc), 'bundle 缺静音弃段阈值判断')
})

t('② 待机段清空共用 clearWakeSegment（含 segmentEpoch++ / 水位归零 / host 清流）', () => {
  const helperIdx = asrSrc.indexOf('const clearWakeSegment = ')
  assert.ok(helperIdx >= 0, 'bundle 缺 clearWakeSegment 辅助——待机段清空逻辑被拆散')
  const helper = asrSrc.slice(helperIdx, helperIdx + 600)
  assert.ok(helper.includes('segmentEpoch++'), 'clearWakeSegment 缺 segmentEpoch++——在途 partial 会回写旧水位')
  assert.ok(helper.includes('uploadedSamples = 0'), 'clearWakeSegment 缺水位置零')
  assert.ok(helper.includes('const wakeEpoch = segmentEpoch++') && helper.includes('resetHostStream(wakeEpoch)'), '待机清场必须只丢弃此前记录的 wake 段')
  const handleAudioIdx = asrSrc.indexOf('runtimeBargeInMode === "manual" && !holdActive')
  const wakeBranch = asrSrc.indexOf('else if (state === "wake")', handleAudioIdx)
  assert.ok(wakeBranch > 0, 'handleAudio 缺 wake 分支')
  const block = asrSrc.slice(wakeBranch, wakeBranch + 2800)
  const calls = (block.match(/clearWakeSegment\(\)/g) || []).length
  assert.ok(calls >= 3, `wake 分支应有 ≥3 处 clearWakeSegment()（朗读清残留 / 滚窗 / 静音弃段），实际 ${calls}`)
})

t('② wake 分支三条真机不变量（自聊守卫 / prePad 起始音 / 尾随静音入段）', () => {
  const handleAudioIdx = asrSrc.indexOf('runtimeBargeInMode === "manual" && !holdActive')
  const wakeBranch = asrSrc.indexOf('else if (state === "wake")', handleAudioIdx)
  const block = asrSrc.slice(wakeBranch, wakeBranch + 2800)
  assert.ok(
    /config\.isPlaying\?\.\(\)/.test(block),
    'wake 分支缺 isPlaying 自聊守卫——TTS 回声进待机段，朗读后首次 partial 上传「AI 的话+唤醒词」，头部锚定必失配',
  )
  assert.ok(
    /for \(const (\w+) of prePad\) segment\.push\(\1\)/.test(block),
    'wake 分支缺 prePad 起始音补齐——唤醒词弱起音会被门限切掉',
  )
  assert.ok(
    /wakeSilenceMs \+= durationMs/.test(block),
    'wake 分支缺「已开口 → 尾随静音入段」路径——用户停口后无新帧，解码器 flush 不出尾字',
  )
})

t('③ reset 门存在（resetGate 串行 + requestPartial 等待）', () => {
  assert.ok(asrSrc.includes('resetGate'), 'bundle 缺 resetGate——清场/上行顺序约束被删')
  assert.ok(/await resetGate/.test(asrSrc), 'requestPartial 缺 await resetGate——上行不等清场落地')
  // 门开信号：reset 落地后 release
  assert.ok(/release\(\)/.test(asrSrc), 'resetHostStream 缺 release()——门永不打开会锁死 partial')
})

t('③ discardSegment 清 wakeSilenceMs（打断后回待机不残留计时）', () => {
  const discardIdx = asrSrc.indexOf('discardSegment() {')
  assert.ok(discardIdx >= 0, 'bundle 缺 discardSegment')
  const block = asrSrc.slice(discardIdx, discardIdx + 800)
  assert.ok(block.includes('wakeSilenceMs = 0'), 'discardSegment 缺 wakeSilenceMs = 0')
})

// --------------------------------------------------------------------------
// 2) 静音弃段阈值重建纯逻辑（与源码同形：说话清零，静音累计，达阈值弃段）
// --------------------------------------------------------------------------
console.log('静音弃段纯逻辑（与源码同形重建）')

/** 与 asr.ts wake 分支同形的待机段组装器（纯函数重建，含 prePad 与尾随静音）。 */
function createWakeStandbySim(silenceMs) {
  let frames = []
  let wakeSilenceMs = 0
  let resets = 0
  let prePad = []
  return {
    frame(rms, durationMs) {
      if (rms > 0.015) {
        if (frames.length === 0) frames = frames.concat(prePad) // 起始音补齐
        prePad = []
        frames.push(1)
        wakeSilenceMs = 0
      } else if (frames.length > 0) {
        frames.push(1) // 尾随静音也入段（保连续 + 让解码器 flush 尾字）
        wakeSilenceMs += durationMs
        if (wakeSilenceMs >= silenceMs) {
          resets++
          frames = []
          wakeSilenceMs = 0
          prePad = []
        }
      } else {
        prePad.push(1) // 未开口：prePad 环（≈最近 250ms）
        if (prePad.length > 4) prePad.shift()
      }
    },
    get segmentFrames() {
      return frames.length
    },
    get resetCount() {
      return resets
    },
  }
}

// M3 常量锁：sim 硬编码的 rms>0.015（:161）与 prePad≤4 帧（:177，≈PRE_PAD_MS=250ms）必须与
// asr.ts 常量同源。asr.ts 禁触——用源码 grep 断言常量值；src 改常量本测试即红（提示同步镜像）。
t('镜像常量锁：asr.ts SPEECH_RMS=0.015 / PRE_PAD_MS=250（sim 硬编码值的源头）', () => {
  const asrRaw = readFileSync(join(here, '..', 'src', 'asr.ts'), 'utf8')
  const rms = /const\s+SPEECH_RMS\s*=\s*([\d.]+)/.exec(asrRaw)
  assert.ok(rms, 'asr.ts 缺 SPEECH_RMS 常量定义')
  assert.equal(Number(rms[1]), 0.015, `SPEECH_RMS=${rms[1]} 与 sim 的 0.015 镜像不一致——需同步 createWakeStandbySim`)
  const pad = /const\s+PRE_PAD_MS\s*=\s*(\d+)/.exec(asrRaw)
  assert.ok(pad, 'asr.ts 缺 PRE_PAD_MS 常量定义')
  assert.equal(Number(pad[1]), 250, `PRE_PAD_MS=${pad[1]} 与 sim 的 prePad≤4 帧（≈250ms）语义不一致——需复核镜像`)
})

t('说话期间不弃段（毒化保留是旧行为，弃段只发生在停顿后）', () => {
  const sim = createWakeStandbySim(1500)
  for (let i = 0; i < 50; i++) sim.frame(0.05, 64) // 3.2s 连续说话（含非唤醒词）
  assert.equal(sim.segmentFrames, 50)
  assert.equal(sim.resetCount, 0)
})

t('停满 silenceMs 即弃段——待机段首毒化被清（issue #10「喊 2-3 次」根因）', () => {
  const sim = createWakeStandbySim(1500)
  for (let i = 0; i < 20; i++) sim.frame(0.05, 64) // 1.28s 说了非唤醒词
  for (let i = 0; i < 24; i++) sim.frame(0.001, 64) // 1.54s 静音 > 1500ms
  assert.equal(sim.segmentFrames, 0, '停顿后段应被清空')
  assert.equal(sim.resetCount, 1)
})

t('静音不足 silenceMs 不弃段（短停顿保留，静音帧照常入段）', () => {
  const sim = createWakeStandbySim(1500)
  for (let i = 0; i < 20; i++) sim.frame(0.05, 64)
  for (let i = 0; i < 10; i++) sim.frame(0.001, 64) // 0.64s 短停顿
  assert.equal(sim.resetCount, 0, '短停顿不应弃段')
  assert.equal(sim.segmentFrames, 30, '静音帧也应入段（音频连续，解码器才能 flush 尾字）')
})

t('弃段后再说唤醒词从段首起算（头部锚定可达）', () => {
  const sim = createWakeStandbySim(1500)
  for (let i = 0; i < 20; i++) sim.frame(0.05, 64) // 毒化语音
  for (let i = 0; i < 24; i++) sim.frame(0.001, 64) // 停满 1500ms
  for (let i = 0; i < 5; i++) sim.frame(0.05, 64) // 重新说唤醒词
  assert.equal(sim.segmentFrames, 5, '弃段后新语音从 0 起算（唤醒词在段首）')
})

t('静默待机（无语音）不触发任何 reset（无谓清场）', () => {
  const sim = createWakeStandbySim(1500)
  for (let i = 0; i < 100; i++) sim.frame(0.001, 64) // 6.4s 纯静音
  assert.equal(sim.resetCount, 0, 'segment 为空时静音不应触发 reset')
})

rmSync(tmp, { recursive: true, force: true })
console.log('\nwake-standby：' + passed + ' 项通过')
