/**
 * Issue #78 补充回归：AudioContext 被挂起时的**兜底恢复**。
 *
 * 机制（真 Chromium 实测）：每次帧到达都会 `warm()` → `ctx.resume()`，因此正常路径下
 * 挂起会被后续帧立即救回；唯独**最后一句**后面没有帧——若挂起恰好发生在
 * 「已调度、尚未走动」的窗口，该句会静默停在原地，直到下一轮第一个帧才补响，
 * 真机表现为「最后一句不播，下一轮开头才响」。
 *
 * 本测试用「resume() 需要第二次调用才生效」的假上下文模拟被挂起的设备/浏览器：
 *  ① 调度尾句后，看门狗应在无新帧的情况下把上下文拉回 running（修复前恒 suspended）；
 *  ② skipAudio() 后看门狗必须停止（不得对已结束的回合继续 resume）。
 *
 * 说明：不触碰 <audio> 降级路径（该路径由浏览器媒体元素自行处理）。
 */
import assert from 'node:assert/strict'
import { voiceClient } from './helpers/voice-client.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class FakeGain {
  constructor() {
    this.gain = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }
  }
  connect() {}
}
class FakeSrc {
  constructor(ctx) {
    this.context = ctx
    this.buffer = null
    this.onended = null
  }
  connect() {}
  start() {}
  stop() {}
}
class FakeAnalyser {
  constructor() {
    this.fftSize = 8
  }
  connect() {}
  getFloatTimeDomainData(a) {
    a.fill(0)
  }
}
class FakeCtx {
  constructor() {
    this.currentTime = 0
    this.sampleRate = 48000
    this.outputLatency = 0
    this.destination = {}
    this.state = 'suspended' // 关键：起始挂起（模拟设备休眠/策略挂起）
    this.resumeCalls = 0
    FakeCtx.last = this
  }
  resume() {
    this.resumeCalls += 1
    // 第二次调用才生效：模拟「挂起不会一次抢救活」，逼出看门狗重试
    if (this.resumeCalls >= 2) this.state = 'running'
    return Promise.resolve()
  }
  suspend() {
    this.state = 'suspended'
    return Promise.resolve()
  }
  createGain() {
    return new FakeGain()
  }
  createAnalyser() {
    return new FakeAnalyser()
  }
  createOscillator() {
    return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {} } }
  }
  createBufferSource() {
    return new FakeSrc(this)
  }
  decodeAudioData() {
    return Promise.resolve({ duration: 1, sampleRate: 48000, getChannelData: () => new Float32Array(10) })
  }
}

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
  // 播放引擎惰性读取 window.AudioContext，故在推帧前注入假上下文
  globalThis.window.AudioContext = FakeCtx
  globalThis.AudioContext = FakeCtx

  c.bus.setUi({ boot: { ...c.bus.ui.boot, readAloud: 'always' } })
  c.bus.setFocusedSession('A', 'tab')
  c.emit('focus', { sessionId: 'A', tabId: 'tab' })
  c.emit('turn', { sessionId: 'A', state: 'agent-speaking', turn: 1 })

  const wav = wavBase64()
  c.emit('audio', { sessionId: 'A', sentenceId: 0, chunkId: 0, final: false, audio: wav, mime: 'audio/wav' })
  c.emit('audio', { sessionId: 'A', sentenceId: 0, chunkId: 1, final: true, audio: '', text: 'S0', mime: 'audio/wav' })

  // 等解码 + 调度 + 看门狗重试（200ms 周期）
  await sleep(900)
  const ctx = FakeCtx.last
  assert.ok(ctx, '未创建 AudioContext（假上下文未生效）')
  assert.equal(ctx.state, 'running', '上下文仍 suspended：看门狗没有把「已调度但静默」的句子救回来')
  assert.ok(ctx.resumeCalls >= 2, `resume 调用 ${ctx.resumeCalls} 次，看门狗未重试`)
  console.log(`✓ 挂起上下文被看门狗恢复（resume 调用 ${ctx.resumeCalls} 次，state=${ctx.state}）`)

  // skip 之后看门狗必须停：再等两个周期，resume 调用数不得增长
  const beforeSkip = ctx.resumeCalls
  c.bus.skipAudio()
  await sleep(500)
  assert.equal(ctx.resumeCalls, beforeSkip, 'skipAudio 后看门狗仍在 resume（定时器未清理）')
  console.log('✓ skipAudio 后看门狗停止（不再对已结束回合 resume）')
} finally {
  c.close()
}
