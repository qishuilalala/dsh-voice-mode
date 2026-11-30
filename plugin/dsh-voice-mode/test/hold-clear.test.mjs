/**
 * backchannel 让位窗口（hold）的**不丢句**语义验收（Issue #78 根治后的行为锁）。
 *
 * 历史：批 7O M8 的旧行为是 hold 期直接丢帧（累计 2 帧清 hold），当时把「整句被吞」
 * 作为让位代价、缓冲重放登记为后续优化（见 Issue #78：外放时 AI 自身声音被采到、
 * 被判成用户附和 → hold 恰好覆盖「一轮最后一句话」→ 整句永远不播）。
 * 现行为：hold 期只缓冲，到期补投；显式清 hold（打断/退出/让步传 0）丢弃缓冲，
 * 确保「用户打断后不会再冒出一句旧话」。
 *
 * 本文件锁三件事：
 *  ① 缓冲机制真实存在于客户端产物（缓冲字段 / 补投函数 / 显式清丢弃），防止被误删后失明；
 *  ② 行为：hold 期到达的整句在窗口结束后补投并起播（与 hold-no-loss.test.mjs 互补，
 *     那边锁用户可观察结果，这里锁实现存在性）；
 *  ③ 行为：显式硬打断（setBackchannelHold(0) + skipAudio）后缓冲被丢弃，不补播旧句。
 *  ④ 行为：skipAudio / dispose 也必须丢弃缓冲（Issue #78 修复自审发现的回归：定时器到期会补播旧句）。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-hold-clear-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// ① 产物字符串体检：缓冲方案的关键实现必须在产物里
// ---------------------------------------------------------------------------
const bundle = join(tmp, 'client.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'client.tsx')],
  outfile: bundle,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  define: {
    __BUILD_TAG__: JSON.stringify('test-hold-clear'),
    __AUDIO_WORKLET__: JSON.stringify('// stub worklet source for test'),
  },
  logLevel: 'silent',
})
const src = readFileSync(bundle, 'utf8').replace(/\s+/g, ' ')

let passed = 0
const t = (name) => {
  passed++
  console.log('  ✓ ' + name)
}

console.log('① 产物体检：hold 缓冲 + 到期补投实现存在')
assert.ok(src.includes('heldFrames'), 'bundle 缺 heldFrames（hold 缓冲被删/改名）')
assert.ok(src.includes('flushHeldFrames'), 'bundle 缺 flushHeldFrames（补投函数被删/改名）')
t('含 hold 缓冲与补投函数')
assert.ok(
  /backchannelHoldUntil && Date\.now\(\) < backchannelHoldUntil\) \{ heldFrames\.push/.test(src),
  'hold 分支未把帧放入缓冲（可能回退成直接丢弃）',
)
t('hold 分支把帧放入缓冲而非丢弃')
assert.ok(src.includes('flushHeldFrames(false)'), 'bundle 缺「显式清 hold 丢弃缓冲」调用')
t('显式清 hold（传 0）会丢弃缓冲')

// ---------------------------------------------------------------------------
// ②③ 行为测试：真实客户端 + 假 SSE + <audio> 降级路径（无 AudioContext 时天然走它）
// ---------------------------------------------------------------------------
const { voiceClient } = await import('./helpers/voice-client.mjs')

async function newClient() {
  globalThis.sessionStorage = { getItem: () => 'tab', setItem() {}, removeItem() {} }
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  globalThis.location = { origin: 'http://localhost' }
  const c = await voiceClient()
  c.bus.setUi({ boot: { ...c.bus.ui.boot, readAloud: 'always' } })
  c.bus.setFocusedSession('A', 'tab')
  c.emit('focus', { sessionId: 'A', tabId: 'tab' })
  c.emit('turn', { sessionId: 'A', state: 'agent-speaking', turn: 1 })
  return c
}

/** 合法最小 WAV（避免 B7 容器校验把测试帧当坏句丢弃）。 */
const WAV = (() => {
  const sr = 24000
  const n = sr
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(sr, 24)
  b.writeUInt32LE(sr * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  return b.toString('base64')
})()
const sentence = (c, seq) => {
  c.emit('audio', { sessionId: 'A', sentenceId: seq, chunkId: 0, final: false, audio: WAV, mime: 'audio/wav' })
  c.emit('audio', { sessionId: 'A', sentenceId: seq, chunkId: 1, final: true, audio: '', text: 'S' + seq, mime: 'audio/wav' })
}

console.log('② 行为：hold 期整句缓冲，窗口结束补投起播')
{
  const c = await newClient()
  try {
    c.bus.setBackchannelHold(Date.now() + 120)
    sentence(c, 0)
    // hold 期间 host 可能已发 tts-idle（队列空但音频还压在缓冲里）
    c.emit('tts-idle', { sessionId: 'A' })
    await sleep(60)
    assert.equal(c.bus.ui.playing, false, 'hold 窗口内不应起播（让位语义保留）')
    assert.equal(c.bus.hasHeldAudio(), true, 'hold 期间应报告「缓冲中有未播音频」')
    await sleep(240)
    assert.ok(c.audios.some((a) => a.paused === false), 'hold 结束后必须补投并起播，不得整句丢失')
    assert.equal(c.bus.hasHeldAudio(), false, '补投后缓冲应清空')
    t('hold 期整句在窗口结束后补投起播（含 hasHeldAudio 语义）')
  } finally {
    c.close()
  }
}

console.log('③ 行为：显式硬打断后缓冲被丢弃（不补播旧句）')
{
  const c = await newClient()
  try {
    c.bus.setBackchannelHold(Date.now() + 5000)
    sentence(c, 0)
    await sleep(40)
    // 硬打断：清 hold（0）+ 停播（MicButton hardBreak 的调用顺序）
    c.bus.setBackchannelHold(0)
    c.bus.skipAudio()
    await sleep(200)
    // audios 里恒有一个引擎预建的 <audio> 元素，不能按数量断言；按「是否有真实起播」断言。
    assert.equal(c.audios.some((a) => a.paused === false), false, '打断后补投了旧句——缓冲未被丢弃')
    assert.equal(c.bus.ui.playing, false, '打断后 UI 不应处于播放态')
    t('显式清 hold 丢弃缓冲，打断后不冒旧句')
  } finally {
    c.close()
  }
}

console.log('④ 行为：打断（skipAudio）与卸载（dispose）都会丢弃缓冲，不补播旧句')
{
  const c = await newClient()
  try {
    c.bus.setBackchannelHold(Date.now() + 5000)
    sentence(c, 0)
    await sleep(40)
    c.bus.skipAudio()
    await sleep(250)
    assert.equal(c.audios.some((a) => a.paused === false), false, 'skipAudio 后仍补播了 hold 缓冲——打断语义被破坏')
    t('skipAudio 丢弃 hold 缓冲')
  } finally {
    c.close()
  }
}
{
  const c = await newClient()
  try {
    c.bus.setBackchannelHold(Date.now() + 5000)
    sentence(c, 0)
    await sleep(40)
    c.bus.dispose()
    await sleep(250)
    assert.equal(c.audios.some((a) => a.paused === false), false, 'dispose 后仍补播了 hold 缓冲——卸载清理缺失')
    t('dispose 丢弃 hold 缓冲（定时器不泄漏、卸载后不补播）')
  } finally {
    try { c.close() } catch {}
  }
}

console.log('⑤ 行为：定时器被节流（后台标签页）时，后续帧到达也要能推进补投')
{
  const c = await newClient()
  const realSetTimeout = globalThis.setTimeout
  try {
    // 模拟 Chrome 隐藏页策略：≥30ms 的定时器一律不执行（分钟级节流）。
    // hold 补投的定时器正是这个量级——此时只能靠「下一帧到达」的同步补投路径。
    globalThis.setTimeout = (fn, ms, ...a) => (ms >= 30 ? -1 : realSetTimeout(fn, ms, ...a))
    c.bus.setBackchannelHold(Date.now() + 40)
    sentence(c, 0) // 缓冲（定时器被节流，不会自动补投）
    c.bus.hasHeldAudio() === true || assert.fail('前提不成立：帧未进入缓冲')
    await new Promise((r) => realSetTimeout(r, 90)) // 越过 hold 到期点，但定时器不执行
    assert.equal(c.audios.some((a) => a.paused === false), false, '定时器节流期间本不该起播（前提校验）')
    sentence(c, 1) // 下一句帧到达：应先把缓冲的句 0 同步补投，再处理句 1
    await new Promise((r) => realSetTimeout(r, 120))
    assert.equal(c.audios.some((a) => a.paused === false), true, '定时器被节流时完全没有声音——补投被饿死')
    // 关键区分：现在播的必须是**先缓冲的句 0**（而不是后来的句 1）——否则句 0 仍被饿死。
    assert.equal(c.bus.ui.playingCaption, 'S0', '先缓冲的句子没有补投起播（后台标签页会表现成「上一句到下一轮才响」）')
    t('定时器节流时由后续帧同步补投（不依赖 setTimeout，且保持句序）')
  } finally {
    globalThis.setTimeout = realSetTimeout
    c.close()
  }
}

rmSync(tmp, { recursive: true, force: true })
console.log(`\nhold-clear：${passed} 项断言通过`)
