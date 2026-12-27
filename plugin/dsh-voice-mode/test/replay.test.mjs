/**
 * Issue #48「重播上一句」回归：最近已朗读句的本地字节缓存 + 显式重播管线。
 * 覆盖：① 无历史时不误报；② 正常句可重播且走到真实起播；③ 「停止朗读」拒绝线
 * 之后重播仍然有效（显式动作不受本回合静音线拦截）；④ 历史按会话隔离、双上限淘汰。
 * 运行：node --test test/replay.test.mjs
 * （15 项：①-⑫ 见 v0.7.51；⑬ 字节上限淘汰；⑭ 重播不重复入史；⑮ 老宿主无 turn 号退回全会话缓存）
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeFakeAudioContext, voiceClient } from './helpers/voice-client.mjs'
import { tick, voiceHost, deferred } from './helpers/voice-host.mjs'
import { asrStub, micRenderer, reactStub } from './helpers/mic-renderer.mjs'

/** 最小合法容器头（B7 只校验魔数；解码由假 AudioContext 接管）。 */
const WAV = Buffer.from('RIFF0000WAVEfmt ', 'latin1').toString('base64')
const WAV2 = Buffer.from('RIFF0001WAVEfmt ', 'latin1').toString('base64')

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
    c.bus.stopReading(true)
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

test('慢合成跨回合返回时，重播上一轮只回放该轮的句子', async () => {
  const h = await voiceHost()
  const { c, srcs } = await setup()
  try {
    await h.post('toggle', {sessionId: 's1', on: true, tabId: 'tab'})
    for (const turn of [1, 2]) {
      h.pre('s1', turn)
      await h.speak('s1', turn === 1 ? '正在合成的第一轮。' : '最新的第二轮。')
      h.hooks.get('agent/turn-stopping')({agent: {id: 's1'}})
    }
    assert.equal(h.jobs.length, 1)
    h.jobs[0].resolve()
    await tick()
    h.jobs[1].resolve()
    await tick()
    for (const ev of h.events()) if (ev.type === 'turn' || ev.type === 'audio') c.emit(ev.type, ev)
    await tick()
    assert.equal(srcs.length, 2)
    assert.equal(c.bus.replayLastTurn(), true)
    await tick()
    assert.equal(srcs.length, 3, '回放混入前一轮晚到的音频')
    assert.equal(c.bus.ui.playingCaption, '最新的第二轮。')
  } finally { c.close(); await h.close() }
})

test('即时关闭朗读会停掉已调度的声音和字幕，重开后可显式重播和继续收新句', async () => {
  const { c, srcs } = await setup()
  try {
    await speak(c, 's1', 1, 'A')
    await speak(c, 's1', 2, 'B')
    const lateEnd = srcs[0].onended
    c.emit('display', {readAloud: 'off'})
    assert.equal(c.bus.ui.playing, false)
    assert.equal(c.bus.ui.playingCaption, null)
    assert.equal(c.bus.ui.captionLinger, false)
    assert.ok(srcs.every(s => s.stopped))
    await speak(c, 's1', 3, '静音时到达')
    assert.equal(c.bus.replayLast(), false)
    c.emit('display', {readAloud: 'voice'})
    assert.equal(c.bus.replayLast(), true)
    await tick()
    lateEnd()
    assert.equal(c.bus.ui.playingCaption, 'B')
    srcs.at(-1).onended()
    await speak(c, 's1', 4, '新句')
    assert.equal(c.bus.ui.playingCaption, '新句')
  } finally { c.close() }
})

test('关闭朗读会让在途结果失效，并阻止积压句及同一流后续文本继续合成', async () => {
  const h = await voiceHost()
  const tail = deferred()
  try {
    await h.post('toggle', {sessionId: 's1', on: true, tabId: 'tab'})
    h.pre('s1', 1)
    const stream = h.tap('s1', (async function* () {
      yield {type: 'text-delta', text: '来不及播的第一句。积压待播的第二句。'}
      await tail.promise
      yield {type: 'text-delta', text: '已经关闭后的第三句。结尾'}
    })())
    const run = (async () => { for await (const _ of stream) {} })()
    await tick()
    assert.equal(h.jobs.length, 1)
    h.setSettings({readAloud: 'off'})
    tail.resolve()
    await run
    h.jobs[0].resolve()
    await tick()
    assert.equal(h.jobs.length, 1)
    assert.equal(h.events().some(ev => ev.type === 'audio'), false)
    assert.equal(h.events().some(ev => ev.type === 'tts-idle'), false)
    h.hooks.get('agent/turn-stopping')({agent: {id: 's1'}})
    assert.equal(h.events().filter(ev => ev.type === 'tts-idle').length, 1)
    h.setSettings({readAloud: 'voice'})
    h.pre('s1', 2)
    await h.speak('s1', '重新开朗读。')
    assert.equal(h.jobs.length, 2)
    assert.equal(h.jobs.at(-1).text, '重新开朗读。')
  } finally { tail.resolve(); await h.close() }
})

for (const fallback of [false, true]) {
  test('字幕按钮仅跳过本句，B/C 保序续播，旧回调不改字幕 ' + (fallback ? '<audio>' : 'Web Audio'), async () => {
    const r = micRenderer()
    const c = await voiceClient({react: reactStub, 'asr.ts': asrStub})
    const {FakeAudioContext, srcs} = makeFakeAudioContext()
    if (!fallback) globalThis.window.AudioContext = FakeAudioContext
    try {
      await c.bus.enter('s1')
      await r.mount(() => c.VoiceOverlay({bus: c.bus}))
      for (const [id, text] of ['A', 'B', 'C'].entries()) await speak(c, 's1', id, text)
      await r.flush()
      assert.equal(c.bus.ui.playingCaption, 'A')
      const lateEnd = (fallback ? c.audios[0] : srcs[0]).onended
      const skip = r.tree.props.children.at(-1).props.children.find(el => el?.props?.['aria-label'])
      skip.props.onClick()
      await r.flush()
      assert.equal(c.bus.ui.playingCaption, 'B')
      lateEnd()
      assert.equal(c.bus.ui.playingCaption, 'B')
      if (fallback) c.finishAudio()
      else {
        const active = srcs.filter(s => !s.stopped)
        assert.equal(active.length, 2)
        active[0].onended()
      }
      assert.equal(c.bus.ui.playingCaption, 'C')
      if (fallback) c.finishAudio()
      else srcs.at(-1).onended()
      assert.equal(c.bus.ui.playing, false)
      assert.deepEqual(c.bus.ui.captionHistory, ['A', 'B', 'C'])
      assert.equal(c.bus.replayStats().count, 3)
    } finally { r.close(); c.close() }
  })
}

async function withMic(run, {fallback = false} = {}) {
  const r = micRenderer()
  const c = await voiceClient({react: reactStub, 'asr.ts': asrStub.replace('const e={', 'const e={options,')})
  const {FakeAudioContext, srcs} = makeFakeAudioContext()
  if (!fallback) globalThis.window.AudioContext = FakeAudioContext
  const baseFetch = globalThis.fetch
  const config = {...c.bus.ui.boot, mode: 'toggle', yieldMs: 1500}
  globalThis.fetch = async (url, init) => String(url).endsWith('/config')
    ? {ok: true, json: async () => config}
    : baseFetch(url, init)
  let running = false
  const setRunning = async value => { running = value; await r.render() }
  try {
    await r.mount(() => c.MicButton({
      bus: c.bus, sessionId: 's1', useSession: fn => fn({running}),
      useInput: fn => fn({draft: '', phase: 'idle'}), inputActions: {setDraft(){}, submit(){}},
    }))
    r.button().props.onClick({detail: 1})
    await r.flush()
    await setRunning(true)
    c.emit('turn', {sessionId: 's1', state: 'agent-speaking', turn: 1})
    await run({c, r, srcs, setRunning, onBackchannel: globalThis.__micEngine.options.onBackchannel})
  } finally { globalThis.fetch = baseFetch; r.close(); c.close(); delete globalThis.__micEngine }
}

test('单按 Esc 立即停本轮，通知宿主取消，在途帧与工具续答静音，下一轮恢复', () =>
  withMic(async ({c, r, setRunning, srcs}) => {
    await speak(c, 's1', 1, '第一轮')
    c.key('keydown', {key: 'Escape', code: 'Escape', target: null, preventDefault(){}})
    await r.flush()
    assert.equal(c.bus.activeSessionId, 's1')
    assert.equal(c.bus.ui.playing, false)
    c.emit('turn', {sessionId: 's1', state: 'agent-speaking', turn: 1})
    await speak(c, 's1', 2, '本轮后续句')
    assert.equal(c.bus.ui.playing, false)
    assert.equal(srcs.length, 1)
    assert.deepEqual(c.requests.filter(req => req.url.endsWith('/cancel')).map(req => req.body),
      [{sessionId: 's1', keepAsr: true, reason: 'stop-reading', turn: 1}])
    await setRunning(false)
    await setRunning(true)
    c.emit('turn', {sessionId: 's1', state: 'agent-speaking', turn: 2})
    await speak(c, 's1', 3, '下一轮')
    assert.equal(c.bus.ui.playingCaption, '下一轮')
  }))

test('短应答跳过 A，预调度的 B/C 在窗口后先于新到的 D 恢复，硬停则全部丢弃', () =>
  withMic(async ({c, r, srcs, onBackchannel}) => {
    for (const [id, text] of ['A', 'B', 'C'].entries()) await speak(c, 's1', id, text)
    onBackchannel()
    assert.equal(c.bus.ui.playing, false)
    assert.equal(c.bus.ui.playingCaption, null)
    assert.ok(srcs.every(s => s.stopped))
    assert.equal(c.bus.hasHeldAudio(), true, '没有新帧时预调度的 B/C 也要保留')
    await speak(c, 's1', 3, 'D')
    c.emit('tts-idle', {sessionId: 's1', turn: 1})
    await r.advance(1499)
    assert.equal(c.bus.ui.playing, false)
    await r.advance(20)
    assert.equal(c.bus.ui.ttsDrained, true)
    const resumed = srcs.filter(s => !s.stopped)
    assert.equal(resumed.length, 3)
    for (const [i, text] of ['B', 'C', 'D'].entries()) {
      assert.equal(c.bus.ui.playingCaption, text)
      resumed[i].onended()
    }
    assert.equal(c.bus.replayStats().count, 4)
    await speak(c, 's1', 4, 'E')
    await speak(c, 's1', 5, 'F')
    onBackchannel()
    c.bus.skipAudio()
    await r.advance(1600)
    assert.equal(c.bus.ui.playing, false)
    assert.equal(c.bus.ui.playingCaption, null)
    assert.equal(c.bus.hasHeldAudio(), false)
  }))

for (const fallback of [true, false]) {
  test('短应答时重播整轮，只播 A/B/C 各一次 ' + (fallback ? '<audio>' : 'Web Audio'), () =>
    withMic(async ({c, r, srcs, onBackchannel}) => {
      for (const [id, text] of ['A', 'B', 'C'].entries()) await speak(c, 's1', id, text)
      assert.equal(c.bus.ui.playingCaption, 'A')
      onBackchannel()
      assert.equal(c.bus.hasHeldAudio(), true)
      assert.equal(c.bus.replayLastTurn(), true)
      await tick()
      const heard = []
      while (c.bus.ui.playing && heard.length < 8) {
        heard.push(c.bus.ui.playingCaption)
        if (fallback) c.finishAudio()
        else srcs.filter(s => !s.stopped)[heard.length - 1].onended()
        await tick()
      }
      assert.deepEqual(heard, ['A', 'B', 'C'])
      await r.advance(1600)
      assert.equal(c.bus.ui.playing, false, '让位计时到期不可补播重复句')
      assert.equal(c.bus.replayStats().count, 3)
    }, {fallback}))
}
