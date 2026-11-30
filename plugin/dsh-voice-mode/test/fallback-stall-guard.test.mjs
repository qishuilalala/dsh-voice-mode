/**
 * Issue #78 审计补强回归：`<audio>` 降级链的**永久卡死**兜底。
 *
 * 场景：`decodeAudioData` 连续失败后整段落降级到 `<audio>` 元素。若媒体元素在某些环境
 * （解码器挂死 / 系统音频服务卡住）既不派发 `ended` 也不派发 `error`，`fallbackBusy`
 * 就永久为真、`pending` 从此不再推进——真机表现为「某一轮之后朗读再也不响」，
 * 与「最后一句不播、后面全静默」的投诉症状同族。
 *
 * 本测试注入「永远不触发 ended/error」的媒体元素：
 *  ① 兜底定时器必须按「音频时长 + 宽限」推进（修复前 playing 永久为真）；
 *  ② 推进后 UI 回落为未播放（不会假装一直在播）。
 */
import assert from 'node:assert/strict'
import { voiceClient } from './helpers/voice-client.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function wavBase64() {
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
}

const c = await voiceClient()
try {
  // 无 AudioContext → 引擎走 <audio> 降级路径（helper 的 Audio 桩：play() 只置 paused=false）。
  c.bus.setUi({ boot: { ...c.bus.ui.boot, readAloud: 'always' } })
  c.bus.setFocusedSession('A', 'tab')
  c.emit('focus', { sessionId: 'A', tabId: 'tab' })

  // 引擎在创建时已预建降级 <audio> 元素；必须在推帧前把有效时长压小，
  // 否则兜底会按生产默认（8s + 3s 宽限）武装，测试等不到。
  const el = c.audios.at(-1)
  assert.ok(el, '未创建降级 <audio> 元素')
  el.duration = 0.05

  const wav = wavBase64()
  c.emit('audio', { sessionId: 'A', sentenceId: 0, chunkId: 0, final: false, audio: wav, mime: 'audio/wav' })
  c.emit('audio', { sessionId: 'A', sentenceId: 0, chunkId: 1, final: true, audio: '', text: 'S0', mime: 'audio/wav' })

  await sleep(120)
  assert.equal(c.bus.ui.playing, true, '前提不成立：降级路径未起播')

  el.paused = false

  // 等兜底触发（0.05s + 3s 宽限 + 余量）
  await sleep(3600)
  assert.equal(c.bus.ui.playing, false, '<audio> 完全不派发 ended/error 时未推进——尾句及后续句会永久静默')
  console.log('✓ <audio> 卡死时按期推进（不再永久静默）')
} finally {
  c.close()
}
