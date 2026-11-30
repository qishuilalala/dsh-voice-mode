/**
 * backchannel hold 期间到达的 TTS 帧**不得整句丢失**（Issue #78 根因候选的回归锁）。
 *
 * 背景（批 7O M8 的登记债务）：hold 期帧被静默丢弃，每句恰 2 帧（data+final），
 * 若 hold 恰好覆盖**一轮的最后一句话**，该句被整句吞掉且后面没有任何帧能触发恢复——
 * 真机表现为「每轮最后一个句子从不朗读」（外放扬声器时 AI 自身声音被采到、被判成
 * 用户附和，正是 hold 的触发源）。原评审把「缓冲重放」登记为后续优化，本测试就是
 * 该优化的验收：hold 结束后必须把缓冲的帧补投给播放引擎。
 *
 * 断言口径（用户可观察）：hold 窗口内到达的一整句，在 hold 结束后**确实起播**。
 * 现状（修复前）为红：帧被丢弃 → 播放引擎从未收到该句。
 */
import assert from 'node:assert/strict'
import { voiceClient } from './helpers/voice-client.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 合法最小 WAV（RIFF 头），避免客户端 B7 容器校验把测试帧当坏句丢掉。 */
function wavBase64() {
  const sr = 24000
  const n = sr // 1s
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sr, 24)
  buf.writeUInt32LE(sr * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  return buf.toString('base64')
}

const WAV = wavBase64()
function sentence(c, sid, seq) {
  c.emit('audio', { sessionId: sid, sentenceId: seq, chunkId: 0, final: false, audio: WAV, mime: 'audio/wav' })
  c.emit('audio', { sessionId: sid, sentenceId: seq, chunkId: 1, final: true, audio: '', text: 'S' + seq, mime: 'audio/wav' })
}

const c = await voiceClient()
try {
  c.bus.setUi({ boot: { ...c.bus.ui.boot, readAloud: 'always' } })
  c.bus.setFocusedSession('A', 'tab')
  c.emit('focus', { sessionId: 'A', tabId: 'tab' })
  c.emit('turn', { sessionId: 'A', state: 'agent-speaking', turn: 1 })

  // 让位窗口 120ms：模拟「用户附和」把整句压在 hold 里
  c.bus.setBackchannelHold(Date.now() + 120)
  sentence(c, 'A', 0)
  await sleep(60)
  assert.equal(c.bus.ui.playing, false, 'hold 窗口内不应起播（让位语义保留）')

  // hold 结束后必须补投该句——修复前这里永远是 false（帧已被丢弃）
  await sleep(260)
  assert.ok(c.audios.length > 0, 'hold 结束后缓冲的句子必须补投给播放引擎，不得整句丢失')
  assert.equal(c.audios.some((a) => a.paused === false), true, '补投的句子必须真实起播')
  assert.equal(c.bus.ui.playing, true, 'UI 播放态应与补投一致')
  console.log('✓ hold 期间到达的整句在 hold 结束后补投起播（无整句丢失）')
} finally {
  c.close()
}
