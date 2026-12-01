/**
 * Issue #48「重播上一句」回归：最近已朗读句的本地字节缓存 + 显式重播管线。
 * 覆盖：① 无历史时不误报；② 正常句可重播且走到真实起播；③ 「停止朗读」拒绝线
 * 之后重播仍然有效（显式动作不受本回合静音线拦截）；④ 历史按会话隔离、双上限淘汰。
 * 运行：node --test test/replay.test.mjs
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
  const strings = readFileSync(new URL('../src/strings.ts', import.meta.url), 'utf8')
  assert.equal((strings.match(/replayLastLabel:/g) || []).length, 2, '中英文案必须成对')
})
