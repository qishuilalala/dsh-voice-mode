import assert from 'node:assert/strict'
import test from 'node:test'
import { liveInputCtx, makeFakeAudioContext, voiceClient } from './helpers/voice-client.mjs'
import { deferred, voiceHost, tick } from './helpers/voice-host.mjs'
import { micRenderer, reactStub, asrStub } from './helpers/mic-renderer.mjs'

function relayFromHere(h, c) {
  let cursor = h.events().length
  return () => {
    const events = h.events()
    for (const ev of events.slice(cursor)) c.emit(ev.type, ev)
    cursor = events.length
  }
}

async function withOnce(run, {beforeDecode, beforeCancel} = {}) {
  const h = await voiceHost()
  await h.post('toggle', {sessionId: 'A', on: true, tabId: 'tab'})
  const r = micRenderer()
  let running = false, draft = '', submitted = 0
  const live = { get draft() { return draft }, attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain' }
  const { ctx } = liveInputCtx(() => live)
  const c = await voiceClient({react: reactStub, 'asr.ts': asrStub}, { ctx })
  const {FakeAudioContext, srcs} = makeFakeAudioContext(beforeDecode)
  if (beforeDecode) globalThis.window.AudioContext = FakeAudioContext
  const setRunning = async value => { running = value; await r.render() }
  const config = {...c.bus.ui.boot, mode: 'once', readAloud: 'voice', autoResume: false, autoSend: true,
    llmCorrect: false, bargeInMode: 'manual', idleTimeoutMinutes: 10}
  const baseFetch = globalThis.fetch
  const cancels = []
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/config')) return {ok: true, json: async () => config}
    if (String(url).endsWith('/cancel')) {
      const body = JSON.parse(init.body)
      cancels.push(body)
      if (beforeCancel) await beforeCancel()
      await h.post('cancel', body)
      return {ok: true, json: async () => ({ok: true})}
    }
    return baseFetch(url, init)
  }
  const props = {bus: c.bus, sessionId: 'A', useSession: fn => fn({running}), useInput: fn => fn({draft, phase: 'idle'}),
    inputActions: {setDraft(v) {draft = v}, submit() {submitted++; draft = ''}}}
  const relay = relayFromHere(h, c)
  const firstReply = async text => {
    h.pre('A', 1)
    await h.speak('A', text)
    h.hooks.get('agent/turn-stopping')({agent: {id: 'A'}})
    relay()
    h.jobs[0].resolve()
    await tick()
    relay()
    await r.flush()
  }
  try {
    await r.mount(() => c.MicButton(props))
    r.button().props.onClick({detail: 1})
    await r.flush()
    assert.equal(c.bus.activeSessionId, 'A', JSON.stringify({error: c.bus.ui.error, requests: c.requests}))
    const e = globalThis.__micEngine
    assert.equal(e.active, true)
    e.segmentFn('第一回合', {force: true})
    await r.flush()
    assert.equal(submitted, 1)
    await setRunning(true)
    await run({h, c, r, e, cancels, srcs, relay, firstReply, setRunning})
  } finally { globalThis.fetch = baseFetch; r.close(); c.close(); await h.close(); delete globalThis.__micEngine }
}

test('once 打断恢复收音，后续回合等待真实合成队列排空再退出', () => withOnce(async ({h, c, r, e, setRunning}) => {
  c.emit('turn',{sessionId:'A',state:'agent-speaking',turn:1});c.audio('A',1);await r.flush()
  assert.equal(e.active,false,'once 等待回复时应关麦')
  h.pre('A',1);await h.speak('A','仍然在合成的句子。后面排队的句子。')
  assert.equal(h.jobs.length,1)
  const p={button:0,ctrlKey:false,clientY:0,pointerId:1,currentTarget:{setPointerCapture(){}}}
  r.button().props.onPointerDown(p);await r.advance(250)
  assert.equal(c.bus.ui.playing,false,'once 等待中长按必须能打断朗读')
  h.jobs[0].resolve();await tick()
  assert.equal(h.jobs.length,1,'打断后积压句子不得合成')
  assert.equal(h.events().filter(e=>e.type==='audio').length,0,'迟到合成结果不得下发')
  assert.equal(h.events().find(e=>e.type==='tts-idle').turn,1,'host idle 应携带回合身份')
  for(const ev of h.events().filter(e=>e.type==='tts-idle')) c.emit('tts-idle',ev)
  await setRunning(false)
  c.emit('tts-idle',{sessionId:'A'});c.emit('tts-idle',{sessionId:'A'});await r.advance(11000)
  assert.equal(c.bus.activeSessionId,'A','被打断的回合不得经 idle 或 10 秒兜底退出')
  assert.equal(e.active,true,'打断后应恢复收音，允许继续说话')
  r.button().props.onPointerUp(p);await r.flush()
  e.segmentFn('下一回合',{force:true});await r.flush()
  await setRunning(true);c.emit('turn',{sessionId:'A',state:'agent-speaking',turn:2})
  c.emit('tts-idle',{sessionId:'A',turn:1})
  assert.equal(c.bus.ui.ttsDrained,false,'上一回合的迟到 idle 不得把新回合标成已排空')
  c.audio('A',2)
  c.emit('tool',{sessionId:'A',name:'lookup'});c.finishAudio();await r.advance(12000)
  assert.equal(c.bus.activeSessionId,'A','工具调用空档不得退出')
  c.emit('turn',{sessionId:'A',state:'agent-speaking',turn:2});c.audio('A',3);await r.flush()
  assert.equal(c.bus.ui.playing,true,'新回合工具后续 step 正常朗读')
  await setRunning(false);c.emit('tts-idle',{sessionId:'A'});c.finishAudio();await r.advance(1300)
  assert.equal(c.bus.activeSessionId,null,'下一回合自然读完仍须退出')
  // 队列已空、自然收尾计时已启动时，Ctrl 打断也撤销 settle/stall/noStart。
  await r.advance(2500);r.button().props.onClick({detail:1});await r.flush()
  const e2=globalThis.__micEngine
  e2.segmentFn('空队列回合',{force:true});await r.flush()
  await setRunning(true);c.emit('turn',{sessionId:'A',state:'agent-speaking',turn:3})
  await setRunning(false);c.emit('tts-idle',{sessionId:'A'});await r.advance(500)
  c.key('keydown',{key:'Control',code:'ControlLeft',repeat:false,shiftKey:false,ctrlKey:true,altKey:false,metaKey:false,target:null})
  await r.flush()
  c.key('keyup',{key:'Control'})
  c.emit('tts-idle',{sessionId:'A'});await r.advance(31000)
  assert.equal(c.bus.activeSessionId,'A','空队列打断须撤销所有已武装的收尾/未启动计时器')
  assert.equal(e2.active,true)
  e2.segmentFn('无 idle 的自然收尾',{force:true});await r.flush()
  await setRunning(true);c.emit('turn',{sessionId:'A',state:'agent-speaking',turn:4})
  await setRunning(false);await r.advance(10001)
  assert.equal(c.bus.activeSessionId,null,'正常回合仍保留 10 秒丢失 idle 兜底')
  console.log('  ✓ once 长按打断后保留语音模式并恢复收音；重复 idle/兜底不误退；下一回合多 step 自然收尾')
  // 切换到真实宿主的 SSE 序列（从 0 开始），不沿用前面手工送入的 1..3 句号。
  c.emit('open',{})
  // 真实队列仍在合成时，running 降沿和宿主结束事件的两种顺序均不应截断朗读。
  const relay = relayFromHere(h, c)
  for (const [turn,hook] of [[5,'agent/turn-stopping'],[6,'agent/error']]) {
    await r.advance(2500);r.button().props.onClick({detail:1});await r.flush()
    globalThis.__micEngine.segmentFn('慢合成',{force:true});await r.flush()
    await setRunning(true)
    h.pre('A',turn);await h.speak('A','等待合成的首句。随后合成的末句。');relay()
    if(turn===5){await setRunning(false);await r.advance(100)}
    h.hooks.get(hook)({agent:{id:'A'}});relay()
    await setRunning(false)
    c.emit('tts-idle',{sessionId:'A',turn:turn-1})
    await r.advance(11000)
    assert.equal(c.bus.activeSessionId,'A',hook+'：队列仍在合成，超过 10 秒不得退出')
    h.jobs.at(-1).resolve();await tick();relay()
    assert.equal(c.bus.ui.playingCaption,'等待合成的首句。')
    c.finishAudio();await r.advance(11000)
    assert.equal(c.bus.activeSessionId,'A','句间慢合成仍要等')
    h.jobs.at(-1).resolve();await tick();relay()
    assert.equal(c.bus.ui.playingCaption,'随后合成的末句。')
    assert.equal(c.bus.ui.ttsDrained,true)
    c.finishAudio();await r.advance(1300)
    assert.equal(c.bus.activeSessionId,null,'末句确实播完才正常退出')
  }
  console.log('  ✓ once 等待真实的合成队列排空，含慢首句、慢末句、旧 idle、失败收尾')
}))

test('长按打断后迟到的同轮第二句不再起播，下一轮恢复', () =>
  withOnce(async ({h, c, r, e, setRunning, firstReply, relay, cancels}) => {
    await firstReply('当前第一句。较晚第二句。再晚第三句。')
    await setRunning(false)
    assert.equal(c.bus.ui.playingCaption, '当前第一句。')
    h.jobs[1].resolve()
    await tick()
    assert.equal(h.events().filter(ev => ev.type === 'audio' && ev.final).at(-1).text, '较晚第二句。')
    const p = {button: 0, ctrlKey: false, clientY: 0, pointerId: 1, currentTarget: {setPointerCapture(){}}}
    r.button().props.onPointerDown(p)
    await r.advance(250)
    assert.equal(e.active, true)
    relay()
    await r.flush()
    assert.equal(c.bus.ui.playingCaption, null)
    assert.equal(c.audios[0].paused, true)
    assert.deepEqual(cancels.map(({turn, reason}) => ({turn, reason})), [{turn: 1, reason: 'interrupt'}])
    r.button().props.onPointerUp(p)
    await r.flush()
    e.segmentFn('继续问', {force: true})
    await r.flush()
    await setRunning(true)
    h.pre('A', 2)
    await h.speak('A', '新回合第一句。')
    // running 上升沿已清整轮拒绝线，此时上一轮在途帧仍不能复活。
    for (const ev of h.events().filter(ev => ev.type === 'audio' && ev.turn === 1)) c.emit('audio', ev)
    assert.equal(c.bus.ui.playing, false)
    for (const job of h.jobs) { job.resolve(); await tick() }
    relay()
    assert.equal(h.events().filter(ev => ev.type === 'audio' && ev.final).at(-1).text, '新回合第一句。')
    assert.equal(c.bus.ui.playingCaption, '新回合第一句。')
  }))

const esc = c => c.key('keydown', {key: 'Escape', code: 'Escape', target: null, preventDefault(){}})

for (const backlog of [true, false]) test('第一轮 Esc 迟达，保留第二轮合成和后续 step，' +
    (backlog ? '仅撤销第一轮积压' : '第二轮已起合成'), async () => {
  const gate = deferred()
  await withOnce(async ({h, c, r, setRunning, firstReply, relay, cancels}) => {
    await firstReply(backlog ? '当前第一句。较晚第二句。再晚第三句。' : '当前第一句。')
    esc(c)
    await setRunning(false)
    await setRunning(true)
    h.pre('A', 2)
    await h.speak('A', '第二轮第一句。')
    assert.equal(h.jobs.at(-1).text, backlog ? '较晚第二句。' : '第二轮第一句。')
    gate.resolve()
    await r.flush()
    h.pre('A', 2, 2)
    await h.speak('A', '第二轮第二句。')
    h.hooks.get('agent/turn-stopping')({agent: {id: 'A'}})
    for (const job of h.jobs) { job.resolve(); await tick() }
    relay()
    assert.deepEqual(h.events().filter(ev => ev.type === 'audio' && ev.final).map(ev => [ev.turn, ev.text]),
      [[1, '当前第一句。'], [2, '第二轮第一句。'], [2, '第二轮第二句。']])
    assert.ok(!h.jobs.some(job => job.text === '再晚第三句。'), '旧轮积压句不应继续合成')
    assert.deepEqual(cancels, [{sessionId: 'A', keepAsr: true, reason: 'stop-reading', turn: 1}])
    assert.equal(c.bus.ui.playingCaption, '第二轮第一句。')
    c.finishAudio()
    assert.equal(c.bus.ui.playingCaption, '第二轮第二句。')
  }, {beforeCancel: () => gate.promise})
})

test('旧客户端未携带 turn 时仍能停掉本轮，下一轮恢复合成', async () => {
  const h = await voiceHost()
  try {
    await h.post('toggle', {sessionId: 'A', on: true, tabId: 'tab'})
    h.pre('A', 1)
    await h.speak('A', '正在合成。积压待播。')
    await h.post('cancel', {sessionId: 'A', keepAsr: true, reason: 'stop-reading'})
    h.pre('A', 1, 2)
    await h.speak('A', '同轮后续。')
    h.pre('A', 2)
    await h.speak('A', '应当朗读。')
    for (const job of h.jobs) { job.resolve(); await tick() }
    assert.deepEqual(h.jobs.map(job => job.text), ['正在合成。', '应当朗读。'])
    assert.deepEqual(h.events().filter(ev => ev.type === 'audio' && ev.final).map(ev => ev.text), ['应当朗读。'])
  } finally { await h.close() }
})

for (const result of ['解码成功', '解码失败后降级', '解码中停止']) {
  test('once 等待慢首句解码，' + result, async () => {
    const gate = deferred()
    let decodes = 0
    await withOnce(async ({c, r, firstReply, setRunning, srcs}) => {
      await firstReply('慢解码首句。')
      await setRunning(false)
      assert.equal(decodes, 1)
      assert.equal(c.bus.ui.ttsDrained, true)
      assert.equal(c.bus.ui.playing, false)
      await r.advance(1300)
      assert.equal(c.bus.activeSessionId, 'A', '合成已完成但首句仍在解码')
      if (result === '解码中停止') esc(c)
      gate.resolve()
      await r.flush()
      if (result === '解码中停止') {
        assert.equal(srcs.length, 0)
        assert.equal(c.audios[0].paused, true)
      } else {
        assert.equal(c.bus.ui.playingCaption, '慢解码首句。')
        await r.advance(1300)
        assert.equal(c.bus.activeSessionId, 'A', '句子播放中不得退出')
        if (result === '解码成功') {
          assert.equal(srcs.length, 1)
          srcs[0].onended()
        } else {
          assert.equal(c.audios[0].paused, false)
          c.finishAudio()
        }
      }
      await r.advance(1300)
      assert.equal(c.bus.activeSessionId, null, '自然播完或停止后正常退出')
    }, {beforeDecode: async () => {
      decodes++
      await gate.promise
      if (result === '解码失败后降级') throw new Error('decode failed')
    }})
  })
}
