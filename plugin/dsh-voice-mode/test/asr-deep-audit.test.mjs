/**
 * 2026-11-20 深挖审计 Batch 1（ASR 客户端 + AEC + 唤醒词 + 录制器）行为级回归测试：
 *  - B1：hold 3MB 按 byteLength 裁剪（含已发 partial 后重置 host 流）+ 定稿发 holdTrimmedNotice；
 *  - B2：并发定稿 A(慢)+B(快) 后 discardSegment/stop → A 落定不得把已作废的 B 发射；
 *  - I1：finalize 202 5s 等待期 stop 零重试 + 413 明确停试并提示 utteranceTooLong + 403 重发遇 202 不当成功；
 *  - I2：onIsSpeech 同步重入 discardSegment 后不回写旧 detectSent 水位；
 *  - I3：discardSegment 延迟 reset 期间 beginHeld 状态保持 speech 不被踩回；
 *  - I4/Minor：track.onended 报警落 idle、空帧不毒化回声地板、detect 3×500 弹 detectFail、
 *    NlmsAec delay=0 零延迟收敛、normalizeWake 英文词首不误切、fixtureRecorder resTrack 对齐补帧。
 */
import assert from 'node:assert/strict'
import { test, after } from 'node:test'
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { NlmsAec } from '../src/aec.ts'
import { normalizeWake } from '../src/wakeword.ts'
import { fixtureRecorder } from '../src/fixture-recorder.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-asr-audit-'))

await build({
  entryPoints: [join(here, '..', 'src', 'asr.ts')],
  outfile: join(tmp, 'asr.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  define: { __AUDIO_WORKLET__: JSON.stringify('// mock worklet') },
  logLevel: 'silent',
})
const { createAsrEngine } = await import(pathToFileURL(join(tmp, 'asr.mjs')).href)

let NOW = 5_000_000
Date.now = () => NOW
globalThis.performance = { now: () => NOW }

let activePort = null
let activeTrack = null

class FakeWorkletNode {
  constructor() {
    this.port = { onmessage: null }
    activePort = this.port
  }
  connect() {}
  disconnect() {}
}
class FakeAudioContext {
  constructor() {
    this.sampleRate = 16000
    this.destination = {}
    this.audioWorklet = { addModule: async () => {} }
  }
  createMediaStreamSource() { return { connect() {} } }
  async resume() {}
  async close() {}
}

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = { origin: 'http://127.0.0.1:3018' }
globalThis.AudioContext = FakeAudioContext
globalThis.AudioWorkletNode = FakeWorkletNode
globalThis.window = { AudioContext: FakeAudioContext, addEventListener() {}, removeEventListener() {} }
globalThis.URL.createObjectURL = () => 'blob:mock'
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    mediaDevices: {
      getUserMedia: async () => {
        const track = {
          onended: null,
          getSettings: () => ({ echoCancellation: true }),
          stop() {},
        }
        activeTrack = track
        return { getAudioTracks: () => [track], getTracks: () => [track] }
      },
    },
  },
})

const pushFrame = (n = 1024, amp = 0.2) => {
  const f = new Float32Array(n)
  f.fill(amp)
  activePort.onmessage({ data: f })
}
const flush = () => new Promise((r) => setImmediate(r))

after(() => {
  rmSync(tmp, { recursive: true, force: true })
})

const audio = async (ms, amp = 0.2) => {
  NOW += ms
  pushFrame(ms * 16, amp)
  await flush()
}

for (const [path, lang, partial, final, drop, actualModel] of [
  ['yield', 'en', 'Okay', 'Okay.', true],
  ['yield', 'en', 'Right', 'Right!', true],
  ['salvage', 'en', '', 'Okay.', true],
  ['salvage', 'en', '', 'Right!', true],
  ['salvage', 'zh', '', 'Okay.', false],
  ['salvage', 'zh', '', 'Right!', false],
  ['salvage', 'zh', '', '嗯。', true],
  ['yield', 'en', 'Okay', 'Okay, keep going.', false],
  ['normal', 'en', 'Right', 'Right!', false],
  ['yield', 'zh', 'Okay', 'Okay.', true, 'en'],
  ['salvage', 'en', '', '嗯。', true, 'zh'],
]) {
  test(`附和词定稿 ${path}/${lang}/${actualModel ?? 'fallback'} ${final} → ${drop ? '忽略' : '保留'}`, async () => {
    let model = lang
    let playing = path === 'salvage'
    let yields = 0
    let finals = 0
    globalThis.fetch = async (url) => {
      const p = new URL(url).searchParams
      if (p.has('reset') || p.has('vadOnly')) return Response.json({})
      if (p.get('final') === '1') {
        finals++
        model = lang === 'en' ? 'zh' : 'en' // 等待定稿时修改设置不能改变本句语义
        return Response.json({ text: final, model: actualModel })
      }
      if (path === 'yield') playing = true // partial 回来前刚好开始朗读
      return Response.json({ text: partial, model: actualModel })
    }
    const eng = createAsrEngine({
      basePath: '/voice-mode', silenceMs: 1500, isPlaying: () => playing,
      streamingAsrModel: () => model, onBackchannel: () => { yields++ },
    }, 's-backchannel')
    const texts = []
    const notices = []
    eng.onSegment((t) => texts.push(t))
    eng.onNotice((n) => notices.push(n))
    await eng.start()
    try {
      await audio(500)
      if (path === 'salvage') await audio(500)
      playing = false
      if (path === 'salvage') await eng.discardSegment()
      if (path === 'yield') model = 'zh' // 英文让位后改设置，不能让同一段的英文附和词漏网
      await audio(1600, 0)
      assert.equal(yields, path === 'yield' ? 1 : 0)
      assert.equal(finals, 1)
      assert.deepEqual(texts, drop ? [] : [final])
      assert.deepEqual(notices, drop ? ['backchannelDropped'] : [])
    } finally {
      await eng.stop()
    }
  })
}

for (const path of ['normal', 'wake', 'salvage']) {
  test(`静音阈值在下一段生效，当前段保留原值（${path}）`, async () => {
    let pause = 1500
    let playing = false
    let ends = 0
    globalThis.fetch = async (url) => {
      const p = new URL(url).searchParams
      if (path === 'wake' ? p.has('reset') : p.get('final') === '1') ends++
      return Response.json({ text: '口述' })
    }
    const eng = createAsrEngine({
      basePath: '/voice-mode', wakeWord: path === 'wake' ? '你好小李' : '',
      get silenceMs() { return pause }, isPlaying: () => playing,
    }, 's-silence')
    await eng.start()
    try {
      for (const round of [0, 1]) {
        playing = path === 'salvage'
        await audio(500)
        if (playing) {
          await audio(500)
          playing = false
          await eng.discardSegment()
          assert.equal(eng.state, 'speech')
        }
        pause = 500
        await audio(800, 0)
        assert.equal(ends, round === 0 ? 0 : 2, '第一段保留 1500ms，第二段改用 500ms')
        await audio(800, 0)
        assert.equal(ends, round + 1)
      }
    } finally {
      await eng.stop()
    }
  })
}

test('交互模式热切换时结束按压、清半段、恢复唤醒门，重复模式不清段', async () => {
  let finals = 0
  let partials = 0
  globalThis.fetch = async (url) => {
    const p = new URL(url).searchParams
    if (p.get('final') === '1') finals++
    else if (!p.has('reset')) partials++
    return Response.json({ text: '你好小李开门' })
  }
  const eng = createAsrEngine({ basePath: '/voice-mode', mode: 'hold', wakeWord: '你好小李', silenceMs: 1500 }, 's-mode')
  await eng.start()
  try {
    eng.beginHeld()
    await audio(500)
    eng.setMode('hold')
    assert.equal(eng.holding, true)
    eng.endHeld()
    await flush()
    assert.equal(finals, 1)
    eng.beginHeld()
    await audio(500)
    eng.setMode('toggle')
    assert.equal(eng.holding, false)
    assert.equal(eng.state, 'wake')
    eng.endHeld()
    await audio(500)
    assert.equal(eng.state, 'listening', '切换回来仍可唤醒')
    eng.setMode('hold')
    const before = partials
    await audio(500)
    await audio(1600, 0)
    eng.forceSend()
    await flush()
    assert.equal(partials, before, '未按住不得继续上传')
    assert.equal(finals, 1, '切换时的半段不应发出')
    assert.equal(eng.state, 'listening')
  } finally {
    await eng.stop()
  }
})

test('交互模式切到 hold 时不得把播放中预录的音频当成打断抢救', async () => {
  let playing = true
  let finals = 0
  globalThis.fetch = async (url) => {
    if (new URL(url).searchParams.get('final') === '1') finals++
    return Response.json({ text: '朗读回声' })
  }
  const eng = createAsrEngine({ basePath: '/voice-mode', silenceMs: 1500, isPlaying: () => playing }, 's-mode-playing')
  await eng.start()
  try {
    await audio(500)
    await audio(500)
    eng.setMode('hold')
    playing = false
    await audio(500)
    eng.forceSend()
    await flush()
    assert.equal(finals, 0)
  } finally {
    await eng.stop()
  }
})

test('交互模式切换后立即按住松手，新句定稿须等旧模式清场，旧句不得发出', async () => {
  const reset = Promise.withResolvers()
  const old = Promise.withResolvers()
  let finals = 0
  globalThis.fetch = async (url) => {
    const p = new URL(url).searchParams
    if (p.has('reset')) return reset.promise
    if (p.get('final') !== '1') return Response.json({ text: '预览' })
    return ++finals === 1 ? old.promise : Response.json({ text: '新句' })
  }
  const eng = createAsrEngine({ basePath: '/voice-mode', silenceMs: 1500 }, 's-mode-immediate')
  const texts = []
  eng.onSegment((t) => texts.push(t))
  await eng.start()
  try {
    await audio(500)
    eng.forceSend()
    eng.setMode('hold')
    eng.beginHeld()
    await audio(500)
    eng.endHeld()
    old.resolve(Response.json({ text: '旧句' }))
    await flush()
    assert.equal(finals, 1, '旧模式的 reset 尚未落地')
    assert.deepEqual(texts, [])
    reset.resolve(Response.json({ ok: true }))
    await flush()
    assert.equal(finals, 2)
    assert.deepEqual(texts, ['新句'])
  } finally {
    reset.resolve(Response.json({ ok: true }))
    await eng.stop()
  }
})

test('B1: 朗读中 hold 超 3MB 按 byteLength 裁剪，重置 host 流并在定稿发 holdTrimmedNotice', async () => {
  const reqs = []
  globalThis.fetch = async (url, init) => {
    const u = new URL(url)
    const bodyLen = init?.body ? init.body.byteLength : 0
    reqs.push({
      final: u.searchParams.get('final'),
      reset: u.searchParams.get('reset'),
      scope: u.searchParams.get('scope'),
      epoch: Number(u.searchParams.get('epoch') ?? 0),
      offset: Number(u.searchParams.get('offset') ?? 0),
      bodyLen,
    })
    return new Response(JSON.stringify({ text: '长按测试' }), { status: 200 })
  }
  const notices = []
  const transcripts = []
  const eng = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'hold', isPlaying: () => true }, 's-b1')
  eng.onNotice((k) => notices.push(k))
  eng.onSegment((t) => transcripts.push(t))
  await eng.start()
  eng.beginHeld()

  // 先推进一小段并触发一次 partial（让 uploadedSamples > 0）
  for (let i = 0; i < 8; i++) {
    NOW += 64
    pushFrame(1024, 0.2)
  }
  await flush()
  assert.ok(reqs.some((r) => r.final === '0' && r.bodyLen > 0), '前置条件：朗读中 hold 已发出 partial')

  // 继续灌入 ~70s 音频（70 * 16000 * 4 = 4.48MB > 3MB 上限 & > host 4MB 线）
  for (let i = 0; i < 70; i++) {
    NOW += 1000
    pushFrame(16000, 0.2)
  }
  await flush()

  // 松手定稿
  eng.endHeld(false)
  await flush()
  await flush()

  const finals = reqs.filter((r) => r.final === '1')
  assert.equal(finals.length, 1, '应发出 1 次定稿')
  assert.ok(finals[0].bodyLen <= 3 * 1024 * 1024, `定稿载荷必须 <=3MB，实得 ${finals[0].bodyLen}`)
  // B1 深挖（2026-11-20 复核）：裁头后 uploadedSamples 必须归零，final 才能以 offset=0 全量重发；
  // 只断言「reset 存在 + 长度 ≤3MB」锁不住坏实现（只发尾巴 → host 静默截断）。
  assert.equal(finals[0].offset, 0, `裁头后 final 必须以 offset=0 全量重发，实得 ${finals[0].offset}`)
  assert.ok(finals[0].bodyLen >= 2.9 * 1024 * 1024, `裁头后 final 应携带裁后全量段（≈3MB），实得 ${finals[0].bodyLen}`)
  const resetIdx = reqs.findIndex((r) => r.reset === '1')
  const finalIdx = reqs.findIndex((r) => r.final === '1')
  assert.ok(resetIdx >= 0 && resetIdx < finalIdx, 'reset 必须先于 final 上行（否则 host 用旧 fed 跳过整段头部）')
  assert.equal(reqs[resetIdx].scope, 'segment', '裁头只能清理当前段；整场 reset 会作废前一句在途定稿')
  assert.ok(reqs[resetIdx].epoch < finals[0].epoch, '裁头 reset 必须指向被裁掉的旧 epoch')
  assert.ok(notices.includes('holdTrimmedNotice'), '定稿应发出 holdTrimmedNotice')
  assert.deepEqual(transcripts, ['长按测试'])
  await eng.stop()
})

test('B2: 并发定稿 A(慢)+B(快) 后 discardSegment/stop → A 落定不得发射已作废的 B', async () => {
  const resolvers = []
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    if (u.searchParams.get('final') === '1') {
      return await new Promise((resolve) => resolvers.push(resolve))
    }
    return new Response(JSON.stringify({ text: 'ok' }), { status: 200 })
  }
  const transcripts = []
  const eng = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'toggle' }, 's-b2')
  eng.onSegment((t) => transcripts.push(t))
  await eng.start()

  // 段 A 说话并强制发送（seq=1，慢）
  for (let i = 0; i < 6; i++) { NOW += 64; pushFrame(1024, 0.2) }
  eng.forceSend()
  await flush()

  // 段 B 说话并强制发送（seq=2，先完成入 pendingFinals）
  for (let i = 0; i < 6; i++) { NOW += 64; pushFrame(1024, 0.2) }
  eng.forceSend()
  await flush()

  assert.equal(resolvers.length, 2)
  // B 先落定，排在 pendingFinals 等 A
  resolvers[1](new Response(JSON.stringify({ text: 'B句已作废' }), { status: 200 }))
  await flush()
  assert.deepEqual(transcripts, [], 'A 未落定前 B 不得先发')

  // 用户触发弃段/退出，推进 discardGen
  await eng.discardSegment()

  // A 晚到落定 → A 因 discardGen 失配 settle(null)，也不得顺手放出 B！
  resolvers[0](new Response(JSON.stringify({ text: 'A句已作废' }), { status: 200 }))
  await flush()
  await flush()
  assert.deepEqual(transcripts, [], '弃段后已入队的旧 B 不得幽灵发射')
  await eng.stop()
})

test('I1: finalize 413 立刻停止重试并提示 utteranceTooLong；202 期间 stop 零重试', async () => {
  // 1) 413 分支
  let calls = 0
  globalThis.fetch = async (url) => {
    if (new URL(url).searchParams.get('final') === '1') {
      calls++
      return new Response(JSON.stringify({ code: 'payload_too_large' }), { status: 413 })
    }
    return new Response(JSON.stringify({ text: '' }), { status: 200 })
  }
  const notices = []
  const errors = []
  const eng = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'toggle' }, 's-i1a')
  eng.onNotice((k) => notices.push(k))
  eng.onError((k) => errors.push(k))
  await eng.start()
  for (let i = 0; i < 6; i++) { NOW += 64; pushFrame(1024, 0.2) }
  eng.forceSend()
  await flush()
  await flush()
  assert.equal(calls, 1, '413 必须立刻停试，不再发第 2/3 次')
  assert.ok(notices.includes('utteranceTooLong'))
  assert.deepEqual(errors, [], '413 不应再落入通用 recognitionFail')
  await eng.stop()

  // 2) 202 等待期 stop 零重试（缩短 setTimeout 模拟 5s）
  const origSetTimeout = globalThis.setTimeout
  const timers = []
  globalThis.setTimeout = (fn, ms, ...args) => {
    const id = origSetTimeout(() => {}, 60000)
    timers.push({ fn, ms, args, id })
    return id
  }
  try {
    let finalCalls = 0
    globalThis.fetch = async (url) => {
      if (new URL(url).searchParams.get('final') === '1') {
        finalCalls++
        return new Response(JSON.stringify({ loading: true }), { status: 202 })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }
    const eng2 = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'toggle' }, 's-i1b')
    await eng2.start()
    for (let i = 0; i < 6; i++) { NOW += 64; pushFrame(1024, 0.2) }
    eng2.forceSend()
    await flush()
    assert.equal(finalCalls, 1)
    await eng2.stop()
    // 触发 5000ms 定时器
    for (const item of timers) {
      if (item.ms === 5000) item.fn(...item.args)
    }
    await flush()
    await flush()
    assert.equal(finalCalls, 1, 'stop() 后 202 5s 定时器不得再发 final=1')
  } finally {
    for (const item of timers) clearTimeout(item.id)
    globalThis.setTimeout = origSetTimeout
  }
})

test('I2: onIsSpeech 同步调 discardSegment 后下轮 detect offset 仍从 0 起算', async () => {
  const detectOffsets = []
  let playing = true
  let eng
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    if (u.searchParams.get('vadOnly') === '1') {
      detectOffsets.push(Number(u.searchParams.get('offset') ?? -1))
      return new Response(JSON.stringify({ isSpeech: true }), { status: 200 })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  let fired = false
  eng = createAsrEngine(
    {
      silenceMs: 1500,
      basePath: '/voice-mode',
      mode: 'toggle',
      isPlaying: () => playing,
      onIsSpeech: (s) => {
        if (s && !fired) {
          fired = true
          void eng.discardSegment()
        }
      },
    },
    's-i2',
  )
  await eng.start()
  NOW += 200
  pushFrame(1024, 0.2)
  await flush()
  await flush()
  NOW += 200
  pushFrame(1024, 0.2)
  await flush()
  assert.deepEqual(detectOffsets, [0, 0], 'discardSegment 后下一轮 detect 必须从 offset=0 开始，不得残留旧 detectSent')
  await eng.stop()
})

test('I3: discardSegment 延迟 reset 期间 beginHeld → reset 完成后状态保持 speech', async () => {
  let resolveReset
  globalThis.fetch = async (url) => {
    if (new URL(url).searchParams.get('reset') === '1') {
      return await new Promise((r) => { resolveReset = r })
    }
    return new Response(JSON.stringify({ text: '' }), { status: 200 })
  }
  const eng = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'toggle', wakeWord: '你好小D' }, 's-i3')
  await eng.start()
  const p = eng.discardSegment()
  await flush()
  eng.beginHeld()
  assert.equal(eng.state, 'speech')
  assert.equal(typeof resolveReset, 'function', 'reset=1 请求应已发出')
  resolveReset(new Response(JSON.stringify({ ok: true }), { status: 200 }))
  await p
  assert.equal(eng.state, 'speech', '延迟 reset 落地不得把已按住的 speech 踩回 wake')
  await eng.stop()
})

test('I4/Minor: track.onended 报警落 idle、空帧不污回声地板、detect 3×500 弹 detectFail', async () => {
  globalThis.fetch = async (url) => {
    if (new URL(url).searchParams.get('vadOnly') === '1') {
      return new Response('err', { status: 500 })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  const notices = []
  const errors = []
  const eng = createAsrEngine({ silenceMs: 1500, basePath: '/voice-mode', mode: 'toggle', isPlaying: () => true }, 's-i4')
  eng.onNotice((k) => notices.push(k))
  eng.onError((k) => errors.push(k))
  await eng.start()

  // 空帧不得毒化 echoFloorRms 为 NaN
  activePort.onmessage({ data: new Float32Array(0) })
  assert.ok(Number.isFinite(eng.echoLevels().floorRms))

  // detect 连续 3 次 500 必须弹 detectFail
  for (let i = 0; i < 3; i++) {
    NOW += 200
    pushFrame(1024, 0.2)
    await flush()
  }
  assert.ok(notices.includes('detectFail'), 'detect 3×500 必须发出 detectFail')

  // 音轨意外中断
  activeTrack.onended()
  await flush()
  await flush()
  assert.ok(errors.includes('micUnavailable'))
  assert.equal(eng.state, 'idle')
})

test('Minor: NlmsAec delay=0 也能收敛 + normalizeWake 词边界 + fixtureRecorder resTrack 对齐', () => {
  // 1) NlmsAec delay=0：mic[n] = 0.5 * ref[n] 应收敛 ≥20dB。
  // 复核更正（2026-11-20）：原注释称「修复前完全不收敛」不成立——旧实现 delay=0 时
  // 环形窗等长，同样能收敛；本断言是当前行为的冒烟锁，不是历史回归鉴别器。
  const N = 8000
  const ref = new Float32Array(N)
  const mic = new Float32Array(N)
  let seed = 12345
  for (let i = 0; i < N; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    ref[i] = (seed / 4294967296) * 2 - 1
    mic[i] = 0.5 * ref[i]
  }
  const aec = new NlmsAec({ filterLength: 64, delay: 0, mu: 0.4 })
  const out = aec.process(mic, ref)
  let tailE = 0
  let micE = 0
  for (let i = 6000; i < N; i++) { tailE += out[i] * out[i]; micE += mic[i] * mic[i] }
  assert.ok(Math.sqrt(tailE / 2000) < Math.sqrt(micE / 2000) * 0.1, 'delay=0 零延迟回声应收敛 ≥20dB')

  // 2) normalizeWake 英文词首不误切
  assert.equal(normalizeWake('Sora'), 'sora')
  assert.equal(normalizeWake('welcome home'), 'welcomehome')
  assert.equal(normalizeWake('so hey dsh'), 'heydsh')
  assert.equal(normalizeWake('well, hey dsh'), 'heydsh')

  // 3) fixtureRecorder 中段 res!==micPre 回填前置帧
  const rec = fixtureRecorder
  globalThis.localStorage = { getItem: (k) => (k === 'dsh-voice-mode.record' ? 'full' : null), setItem() {}, removeItem() {} }
  let saved = null
  const origDoc = globalThis.document
  globalThis.document = {
    createElement: () => ({ style: {}, setAttribute() {}, click() {}, remove() {} }),
    body: { appendChild() {} },
  }
  globalThis.URL.revokeObjectURL = () => {}
  const origBlob = globalThis.Blob
  globalThis.Blob = class { constructor(parts) { saved = parts } }
  try {
    rec.begin({ build: 'test', mode: 'toggle', bargeInMode: 'auto', echoGateDb: 6, interruptLevel: 0 })
    const f1 = new Float32Array(64).fill(0.1)
    const f2 = new Float32Array(64).fill(0.2)
    const f3 = new Float32Array(64).fill(0.3)
    const f3Res = new Float32Array(64).fill(0.05)
    const st = { rms: 0.1, floorRms: 0.05, peakRms: 0.1, doubleTalk: false, playingTail: false }
    rec.frame(f1, null, f1, st)
    rec.frame(f2, null, f2, st)
    rec.frame(f3, null, f3Res, st)
    rec.save('test')
    assert.ok(saved, '应触发导出')
    // 导出的是 JSON，校验含 res 字段（说明 3 帧完整对齐，未缺前 2 帧）
    const meta = JSON.parse(saved[0])
    assert.ok(meta.audio?.res, 'res 轨应已导出')
    // base64 长度应与 mic 一致（同为 3 帧 × 64 样本）
    assert.equal(meta.audio.res.length, meta.audio.mic.length, 'resTrack 长度必须与 micTrack 严格等长')
  } finally {
    globalThis.document = origDoc
    globalThis.Blob = origBlob
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  }
})

for (const cancel of [false, true]) {
  test('连续按住，后一次' + (cancel ? '取消' : '先完成') + '不丢前一次已松手的定稿', async () => {
    const old = Promise.withResolvers()
    let calls = 0
    globalThis.fetch = async url => {
      if (new URL(url).searchParams.get('final') !== '1') return Response.json({})
      return ++calls === 1 ? old.promise : Response.json({ text: 'B' })
    }
    const eng = createAsrEngine({ basePath: '/voice-mode', silenceMs: 1500, mode: 'hold' }, 'holds')
    const out = []
    eng.onSegment((text, meta) => out.push([text, meta.force]))
    await eng.start()
    try {
      eng.beginHeld()
      await audio(500)
      eng.endHeld()
      await flush()
      eng.beginHeld()
      await audio(500)
      eng.endHeld(cancel)
      await flush()
      assert.deepEqual(out, [])
      assert.equal(eng.hasPendingFinals(), true)
      old.resolve(Response.json({ text: 'A' }))
      await flush()
      assert.deepEqual(out, cancel ? [['A', true]] : [['A', true], ['B', true]])
    } finally {
      await eng.stop()
    }
  })
}
