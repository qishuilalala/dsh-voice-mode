/**
 * Issue #48「重播上一句」回归：最近已朗读句的本地字节缓存 + 显式重播管线。
 * 覆盖：① 无历史时不误报；② 正常句可重播且走到真实起播；③ 「停止朗读」拒绝线
 * 之后重播仍然有效（显式动作不受本回合静音线拦截）；④ 历史按会话隔离、双上限淘汰。
 * 运行：node --test test/replay.test.mjs
 * （15 项：①-⑫ 见 v0.7.51；⑬ 字节上限淘汰；⑭ 重播不重复入史；⑮ 老宿主无 turn 号退回全会话缓存）
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { voiceClient } from './helpers/voice-client.mjs'
import { tick } from './helpers/voice-host.mjs'
import { asrStub } from './helpers/mic-renderer.mjs'

/** 最小合法容器头（B7 只校验魔数；解码由假 AudioContext 接管）。 */
const WAV = Buffer.from('RIFF0000WAVEfmt ', 'latin1').toString('base64')
const WAV2 = Buffer.from('RIFF0001WAVEfmt ', 'latin1').toString('base64')

function makeFakeAudioContext() {
  const srcs = []
  class FakeAudioContext {
    currentTime = 0
    destination = {}
    outputLatency = 0
    createGain() { return { gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} } }
    createAnalyser() { return { fftSize: 256, connect() {}, getFloatTimeDomainData() {} } }
    createBufferSource() {
      const s = { buffer: null, onended: null, stopped: false, connect() {}, start() {}, stop() { this.stopped = true } }
      srcs.push(s)
      return s
    }
    async decodeAudioData() { return { duration: 0.5, sampleRate: 16000, getChannelData: () => new Float32Array(16) } }
    resume() { return Promise.resolve() }
  }
  return { FakeAudioContext, srcs }
}

async function setup() {
  const { FakeAudioContext, srcs } = makeFakeAudioContext()
  const c = await voiceClient({ 'asr.ts': asrStub })
  globalThis.window.AudioContext = FakeAudioContext
  await c.bus.enter('s1')
  await tick()
  return { c, srcs }
}

const speak = async (c, sessionId, sentenceId, text, b64 = WAV) => {
  c.emit('audio', { sessionId, sentenceId, chunkId: 0, final: false, audio: b64, mime: 'audio/wav' })
  c.emit('audio', { sessionId, sentenceId, chunkId: 1, final: true, audio: '', text, mime: 'audio/wav' })
  await tick()
}

test('① 无历史：canReplay=false、replayLast=false（不误报可用）', async () => {
  const { c } = await setup()
  try {
    assert.equal(c.bus.canReplay(), false)
    assert.equal(c.bus.replayLast(), false)
  } finally { c.close() }
})

test('② 朗读一句后可重播：走本地播放管线真实起播，字幕同步', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '第一句。')
    assert.equal(srcs.length, 1, '正常句应已起播一次')
    assert.equal(c.bus.canReplay(), true)
    assert.equal(c.bus.ui.playingCaption, '第一句。')
    assert.equal(c.bus.replayLast(), true)
    await tick()
    assert.equal(srcs.length, 2, '重播必须重新起播一次')
    assert.equal(c.bus.ui.playingCaption, '第一句。', '重播应恢复字幕')
  } finally { c.close() }
})

test('③ 「停止朗读」拒绝线之后重播仍有效（显式动作不受本回合静音线拦截）', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '被静音前的句子。')
    c.bus.skipAudio() // 置 STOP_READING_LINE 拒绝线；本回合余句全不播
    await tick()
    const before = srcs.length
    assert.equal(c.bus.canReplay(), true, '停止朗读不应清掉重播历史')
    assert.equal(c.bus.replayLast(), true)
    await tick()
    assert.equal(srcs.length, before + 1, '拒绝线不应拦截显式重播')
  } finally { c.close() }
})

test('④ 历史按会话隔离：切到无历史的会话后不可重播，也不串用别的会话历史', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '会话一。')
    const before = srcs.length
    assert.equal(c.bus.replayLast(), true) // s1 自己可重播
    await tick()
    assert.equal(srcs.length, before + 1)
    assert.equal(c.bus.replayLast(), true, '历史保留，可重复重播同一句')
    // 切到另一个会话：它没有历史 → 不可重播，且不得复用 s1 的句子。
    await c.bus.enter('s2')
    await tick()
    assert.equal(c.bus.canReplay(), false, '别的会话不应看到 s1 的历史')
    assert.equal(c.bus.replayLast(), false)
  } finally { c.close() }
})

test('⑤ 缓存双上限：超过句数上限后淘汰最旧句（不无界增长）', async () => {
  const { c } = await setup()
  try {
    for (let i = 1; i <= 14; i++) await speak(c, 's1', i, `第${i}句。`)
    assert.equal(c.bus.canReplay(), true)
    // 上限 12：最旧两句被淘汰，最新一句仍在（重播取最后一句 → 第14句）。
    assert.equal(c.bus.replayLast(), true)
    await tick()
    assert.equal(c.bus.ui.playingCaption, '第14句。')
  } finally { c.close() }
})


test('⑥ 接线体检：菜单项与总线调用确实接上（产物级，防「实现了但没入口」）', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../src/client.tsx', import.meta.url), 'utf8')
  assert.match(src, /onReplayLast/, 'MicMenu 缺少重播入口 prop')
  assert.match(src, /bus\.replayLast\(\)/, '菜单未调用总线重播')
  assert.match(src, /t\('replayLastLabel'\)/, '菜单缺少 i18n 文案')
  assert.match(src, /t\('replayTurnLabel'\)/, '菜单缺少「重播上一轮」文案')
  assert.match(src, /bus\.replayLastTurn\(\)/, '菜单未调用回合重播')
  const strings = readFileSync(new URL('../src/strings.ts', import.meta.url), 'utf8')
  assert.equal((strings.match(/replayLastLabel:/g) || []).length, 2, '中英文案必须成对')
  assert.equal((strings.match(/replayTurnLabel:/g) || []).length, 2, '中英文案必须成对')
})


test('⑦ 重播不污染在途拼帧：句内已收 1 个 data 帧时重播，原句 final 仍能正常播放', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '先前的句子。') // 先有一句历史可重播
    // 宿主正在传第 5 句：data 帧已到，final 未到。
    c.emit('audio', { sessionId: 's1', sentenceId: 5, chunkId: 0, final: false, audio: WAV, mime: 'audio/wav' })
    const before = srcs.length
    assert.equal(c.bus.replayLast(), true)
    await tick()
    assert.equal(srcs.length, before + 1, '重播应真实起播')
    // 第 5 句的 final 到达：拼帧计数未被重播破坏 → 应正常起播。
    c.emit('audio', { sessionId: 's1', sentenceId: 5, chunkId: 1, final: true, audio: '', text: '在途句。', mime: 'audio/wav' })
    await tick()
    assert.equal(srcs.length, before + 2, '在途句 final 不得因重播被丢弃')
  } finally { c.close() }
})

test('⑧ 缓存是全局 FIFO：另一会话朗读 12 句后，旧会话的历史被淘汰（不按会话各留一份）', async () => {
  const { c } = await setup()
  try {
    for (let i = 1; i <= 12; i++) await speak(c, 's1', i, `旧会话第${i}句。`, WAV2)
    assert.equal(c.bus.canReplay(), true)
    await c.bus.enter('s2')
    await tick()
    for (let i = 1; i <= 12; i++) await speak(c, 's2', i, `新会话第${i}句。`, WAV2)
    assert.equal(c.bus.canReplay(), true)
    await c.bus.enter('s1')
    await tick()
    assert.equal(c.bus.canReplay(), false, '全局 FIFO 上限应淘汰旧会话历史，而不是每会话各留 12 句')
  } finally { c.close() }
})


test('⑨ 重播上一轮：按 host 回合号分组，只重播最近一轮的句子', async () => {
  const { c, srcs } = await setup()
  try {
    // 回合 1：两句
    c.emit('turn', { sessionId: 's1', state: 'agent-speaking', turn: 1 })
    await speak(c, 's1', 1, '第一轮甲。')
    await speak(c, 's1', 2, '第一轮乙。')
    // 回合 2：一句
    c.emit('turn', { sessionId: 's1', state: 'agent-speaking', turn: 2 })
    await speak(c, 's1', 3, '第二轮丙。')
    assert.equal(c.bus.canReplayTurn(), true)
    const before = srcs.length
    assert.equal(c.bus.replayLastTurn(), true)
    await tick()
    assert.equal(srcs.length, before + 1, '只应重播最近一轮的 1 句，不夹带上一轮')
  } finally { c.close() }
})

test('⑩ 朗读开关关闭后不可重播（display 广播即时生效），切回后恢复', async () => {
  const { c } = await setup()
  try {
    await speak(c, 's1', 1, '一句。')
    assert.equal(c.bus.canReplay(), true)
    c.emit('display', { readAloud: 'off' })
    await tick()
    assert.equal(c.bus.canReplay(), false, '朗读关闭后菜单应禁用')
    assert.equal(c.bus.replayLast(), false, '朗读关闭后不得重播')
    c.emit('display', { readAloud: 'voice' })
    await tick()
    assert.equal(c.bus.canReplay(), true, '重新开启朗读后应恢复可重播')
  } finally { c.close() }
})

test('⑪ 无历史时回合重播同样不可用（不误报）', async () => {
  const { c } = await setup()
  try {
    assert.equal(c.bus.canReplayTurn(), false)
    assert.equal(c.bus.replayLastTurn(), false)
  } finally { c.close() }
})


test('⑫ hold 缓冲不丢：hold 期到达的 host 句与重播句都要播（先补投缓冲再重播）', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '先前的句子。')
    const before = srcs.length
    // 进入 hold 窗口：host 新句进入缓冲，不立即播放。
    c.bus.setBackchannelHold(Date.now() + 1500)
    c.emit('audio', { sessionId: 's1', sentenceId: 2, chunkId: 0, final: false, audio: WAV, mime: 'audio/wav' })
    c.emit('audio', { sessionId: 's1', sentenceId: 2, chunkId: 1, final: true, audio: '', text: '缓冲句。', mime: 'audio/wav' })
    await tick()
    assert.equal(srcs.length, before, 'hold 期不得立即播放')
    assert.equal(c.bus.replayLast(), true)
    await tick()
    assert.equal(srcs.length, before + 2, '缓冲句与重播句都必须起播（内容不丢）')
  } finally { c.bus.setBackchannelHold(0); c.close() }
})

/** 构造指定字节数的合法 WAV（仅验 RIFF 魔数，后面补零即可撑大字节记账）。 */
const wavOf = (bytes) => {
  const buf = Buffer.alloc(bytes)
  buf.write('RIFF', 0, 'latin1')
  return buf.toString('base64')
}

test('⑬ 字节上限淘汰最旧句（可注入上限，不改用户面默认值）', async () => {
  const { c } = await setup()
  // 默认上限必须保持用户面口径（12 句 / 4MB），注入只作用于本实例。
  assert.deepEqual(
    [c.bus.replayStats().maxCount, c.bus.replayStats().maxBytes],
    [12, 4 * 1024 * 1024],
  )
  c.close()
  // 注入小字节上限：每句 1000B，连说 3 句（3000B）→ 最旧一句被淘汰，只剩后 2 句。
  const small = await voiceClient({ 'asr.ts': asrStub }, { replayBytesMax: 2000 })
  try {
    globalThis.window.AudioContext = makeFakeAudioContext().FakeAudioContext
    await small.bus.enter('s1')
    await tick()
    for (let i = 1; i <= 3; i++) {
      small.emit('audio', { sessionId: 's1', sentenceId: i, chunkId: 0, final: false, audio: wavOf(1000), mime: 'audio/wav' })
      small.emit('audio', { sessionId: 's1', sentenceId: i, chunkId: 1, final: true, audio: '', text: `第${i}句。`, mime: 'audio/wav' })
      await tick()
    }
    const st = small.bus.replayStats()
    assert.equal(st.maxBytes, 2000, '注入上限应生效')
    assert.equal(st.count, 2, '超过字节上限应淘汰最旧句')
    assert.ok(st.bytes <= 2000, `字节记账不得超上限（实际 ${st.bytes}）`)
    assert.equal(small.bus.replayLast(), true)
    await tick()
    assert.equal(small.bus.ui.playingCaption, '第3句。', '淘汰后重播应命中最新一句')
  } finally { small.close() }
})

test('⑭ 重播不重复入史（显式回放不得污染历史记账）', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, '第一句。')
    const before = c.bus.replayStats()
    assert.equal(before.count, 1)
    assert.equal(c.bus.replayLast(), true)
    await tick()
    const after = c.bus.replayStats()
    assert.equal(srcs.length, 2, '重播必须真实起播')
    assert.deepEqual(
      [after.count, after.bytes],
      [before.count, before.bytes],
      '重播不得把回放句再次记入历史',
    )
    // 回合重播同样不得入史。
    c.emit('turn', { sessionId: 's1', state: 'agent-speaking', turn: 7 })
    await speak(c, 's1', 2, '第二句。')
    const mid = c.bus.replayStats()
    assert.equal(c.bus.replayLastTurn(), true)
    await tick()
    const end = c.bus.replayStats()
    assert.deepEqual([end.count, end.bytes], [mid.count, mid.bytes], '回合重播同样不得入史')
  } finally { c.close() }
})

test('⑮ 老宿主无 turn 号时退回该会话全部缓存（不崩、不串会话）', async () => {
  const { c, srcs } = await setup()
  try {
    // 全程不发 turn 事件（模拟 0.7.46 宿主）：两句都在同一会话。
    await speak(c, 's1', 1, '甲。')
    await speak(c, 's1', 2, '乙。')
    assert.equal(c.bus.canReplayTurn(), true, '无 turn 号时仍应可用（退回全会话缓存）')
    const before = srcs.length
    assert.equal(c.bus.replayLastTurn(), true)
    await tick()
    assert.equal(srcs.length, before + 2, '退回语义应按序重播该会话全部 2 句')
    // 不串会话：切到无历史会话后回合重播不可用。
    await c.bus.enter('s9')
    await tick()
    assert.equal(c.bus.canReplayTurn(), false)
    assert.equal(c.bus.replayLastTurn(), false)
  } finally { c.close() }
})
