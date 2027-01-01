// 真实 MicButton + 宿主公开的 InputState/InputActions 形状。draft 是剪贴板文本，
// captureInsertion 使用编辑器坐标（引用芯片只占 1 位）；submit 读取编辑器而不接受文本参数。
import assert from 'node:assert/strict'
import test from 'node:test'
import { voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub, asrStub } from './helpers/mic-renderer.mjs'

async function mount(t, state = {}, options = {}) {
  const r = micRenderer()
  const asr = asrStub.replace('const e={', 'const e={options,mode:options.mode,setMode(v){this.mode=v},')
  const input = { draft: '', attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain', ...state }
  const liveListeners = new Set()
  const makeFacade = (target) => ({
    state: {
      getSnapshot: () => target,
      subscribe: (fn) => {
        liveListeners.add(fn)
        return () => liveListeners.delete(fn)
      },
    },
    setDraft(text) {
      target.draft = text
      target.draftRev++
    },
  })
  let liveFacade = makeFacade(input)
  const extraSessions = options.extraSessions ?? {}
  const sessionInputs = { A: input, ...extraSessions }
  const extraFacades = new Map()
  const facadeFor = (target) => {
    if (target === input) return liveFacade
    let facade = extraFacades.get(target)
    if (!facade) {
      facade = makeFacade(target)
      extraFacades.set(target, facade)
    }
    return facade
  }
  const liveCtx = {
    sessions: { scope: (sid) => sessionInputs[sid] ? { __dshvmInput: sessionInputs[sid] } : undefined },
    get: (name) => name === 'conversation'
      ? { input: { for: (scoped) => facadeFor(scoped?.__dshvmInput ?? input) } }
      : undefined,
  }
  const c = await voiceClient({ react: reactStub, 'asr.ts': asr }, options.noLive ? {} : { ctx: liveCtx })
  const config = { mode: 'toggle', autoSend: true, llmCorrect: false, ...options.config }
  const submitted = [], inserted = [], replaced = [], steered = [], corrections = []
  const baseFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/config')) return { ok: true, json: async () => config }
    if (String(url).endsWith('/correct')) {
      corrections.push(JSON.parse(init.body).text)
      return { ok: true, json: async () => ({ text: await options.correct }) }
    }
    return baseFetch(url, init)
  }
  c.bus.steerSubmit = async (_, text) => { steered.push(text); return true }
  let caret = options.caret ?? input.draft.length
  const actions = {
    setDraft(text) { replaced.push(text); input.draft = text; input.draftRev++ },
    captureInsertion() { return { start: options.start ?? caret, end: caret, draftRev: input.draftRev } },
    insertText(text, span) {
      inserted.push({ text, span })
      if (options.reject || span.draftRev !== input.draftRev || input.phase === 'sending') return false
      const offset = options.chipExtra ?? 0
      input.draft = input.draft.slice(0, span.start + offset) + text + input.draft.slice(span.end + offset)
      caret = span.start + text.length
      input.draftRev++
      return true
    },
    submit() {
      submitted.push(input.draft)
      input.draft = ''
      input.draftRev++
    },
  }
  if (options.legacy) delete actions.insertText
  const props = { bus: c.bus, sessionId: 'A', useSession: f => f({ running: !!options.running }),
    useInput: f => f(input), inputActions: actions }
  t.after(() => { r.close(); c.close(); delete globalThis.__micEngine })
  await r.mount(() => c.MicButton(props))
  r.button().props.onClick({ detail: 1 })
  await r.flush()
  const mic = globalThis.__micEngine
  assert.ok(mic)
  return { c, r, input, actions, mic, props, submitted, inserted, replaced, steered, corrections, extraSessions,
    notifyLive() { for (const fn of [...liveListeners]) fn() },
    swapLiveFacade() {
      liveFacade = makeFacade(input)
      return liveFacade
    },
    async configure(patch) {
      Object.assign(config, patch)
      c.key('dshvm-settings-changed', {})
      await r.flush()
      await r.render()
    },
    async finish(text, meta = {}) { mic.segmentFn(text, meta); await r.render() },
  }
}

test('附件和已有文字：只插入定稿，不动选区、前后文或附件；提交真实编辑器内容', async t => {
  const x = await mount(t, { draft: 'ABC', attachmentIds: ['photo'] }, { start: 0, caret: 2, running: true, config: { llmCorrect: true } })
  x.mic.partialFn('par')
  assert.equal(x.input.draft, 'ABC')
  await x.finish('word')
  await x.r.advance(1200)
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.submitted, ['ABwordC'])
  assert.deepEqual(x.steered, [])
  assert.deepEqual(x.corrections, [])
  assert.deepEqual(x.input.attachmentIds, ['photo'])
})

test('公开 InputState 不含 quotes，行内引用投影也须保留；芯片坐标与文本下标不同', async t => {
  const x = await mount(t, { draft: 'A> ABC ' }, { caret: 3, chipExtra: 4 })
  x.mic.partialFn('par')
  await x.r.render()
  await x.finish('word', { force: true })
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.submitted, ['A> ABC word'])
  assert.equal(x.inserted.length, 1)
})

test('引用及文件引用都用宿主插入，第二段重新取版本，禁用自动发送时留在草稿', async t => {
  const x = await mount(t, { quotes: [{}], occurrences: [{}] }, { config: { autoSend: false } })
  await x.finish('甲')
  await x.finish('乙')
  assert.deepEqual(x.inserted.map(v => v.span.draftRev), [1, 2])
  assert.deepEqual(x.inserted.map(v => v.text.trim()), ['甲', '乙'])
  assert.deepEqual(x.replaced, [])
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
})

test('仅文件引用芯片（没有 quotes）也必须走 insertText，不能用 setDraft 洗掉', async t => {
  const x = await mount(t, { draft: 'file ', occurrences: [{ offset: 0, length: 4, clipboardText: 'file' }] })
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'file ')
  await x.finish('word')
  await x.r.advance(1200)
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.inserted.map(v => v.text.trim()), ['word'])
  assert.deepEqual(x.submitted, ['file word'])
})

test('仅命令 claim 也必须走 insertText，不能整稿 setDraft', async t => {
  const x = await mount(t, { draft: '/cmd ', claim: { name: 'cmd', token: '/cmd' } })
  x.mic.partialFn('par')
  await x.r.render()
  await x.finish('word')
  await x.r.advance(1200)
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.inserted.map(v => v.text.trim()), ['word'])
  assert.deepEqual(x.submitted, ['/cmd word'])
})

for (const kind of ['reject', 'legacy']) {
  test(kind + '：无法写回时不误发旧草稿，定稿可找回', async t => {
    const x = await mount(t, { draft: 'old', attachmentIds: ['photo'] }, { [kind]: true })
    await x.finish('recover')
    await x.r.advance(1800)
    assert.deepEqual(x.submitted, [])
    assert.deepEqual(x.replaced, [])
    assert.equal(x.input.draft, 'old')
    assert.match(x.r.text(), /recover/)
  })
}

test('连续两次定稿发射之间没有重渲染：合并且只发一次', async t => {
  const x = await mount(t)
  x.mic.segmentFn('first', {})
  x.mic.segmentFn('second', {})
  await x.r.render()
  await x.r.advance(1200)
  assert.deepEqual(x.submitted, ['first second'])
})

test('自动发送倒计时中用户替换了草稿，不发送用户改写内容', async t => {
  const x = await mount(t)
  await x.finish('first')
  x.input.draft = 'new'
  x.input.draftRev++
  await x.r.render()
  await x.r.advance(1200)
  assert.deepEqual(x.submitted, [])
})

test('等纠错时用户关闭自动发送，响应不能代发', async t => {
  let resolve
  const correct = new Promise(res => { resolve = res })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  await x.finish('original')
  await x.r.advance(1200)
  assert.deepEqual(x.corrections, ['original'])
  await x.configure({ autoSend: false })
  resolve('corrected')
  await x.r.flush()
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'original')
})

test('切到按住说话同步更新采音模式，作废旧定时器，静音时长与语言随配置生效', async t => {
  const x = await mount(t)
  await x.finish('first')
  await x.configure({ mode: 'hold', silenceMs: 2200, streamingAsrModel: 'en' })
  assert.equal(x.c.bus.ui.mode, 'hold')
  assert.equal(x.mic.mode, 'hold')
  assert.equal(x.mic.options.silenceMs, 2200)
  assert.equal(x.mic.options.streamingAsrModel(), 'en')
  await x.r.advance(1500)
  assert.deepEqual(x.submitted, [])
})

test('运行中直发在途改稿或添加附件，失败回退也不能发送新内容', async t => {
  let resolve
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = () => new Promise(res => { resolve = res })
  await x.finish('original')
  await x.r.advance(1200)
  x.input.draft = 'edited'
  x.input.attachmentIds = ['photo']
  x.input.draftRev++
  await x.r.render()
  resolve(false)
  await x.r.flush()
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'edited')
})

test('临时转写已上屏时再加入引用：revision 变化后保留草稿并交找回', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  x.input.draft += '> 引用 '
  x.input.draftRev++
  await x.r.render()
  await x.finish('final')
  await x.r.advance(1200)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'before par> 引用 ')
  assert.match(x.r.text(), /final/)
})

test('临时转写已上屏后新增附件：原位替换临时尾，保留附件但不自动发送', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  x.input.attachmentIds = ['photo']
  await x.r.render()
  await x.finish('final')
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'before final')
  assert.deepEqual(x.input.attachmentIds, ['photo'])
  assert.deepEqual(x.inserted.map(v => v.text), ['final'])
})

test('临时转写已上屏后加入引用，空定稿保留用户引用的原稿', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  x.input.draft += '> 引用 '
  x.input.draftRev++
  await x.r.render()
  await x.finish('', { force: true })
  assert.equal(x.input.draft, 'before par> 引用 ')
  assert.deepEqual(x.submitted, [])
})

test('切走会话再切回：若临时尾仍停在原处则移除，下一段不再带上半句', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'before par')
  const bInput = { draft: 'other', attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain' }
  const bActions = {
    setDraft(text) { bInput.draft = text; bInput.draftRev++ },
    captureInsertion() { return { start: bInput.draft.length, end: bInput.draft.length, draftRev: bInput.draftRev } },
    insertText(text, span) {
      if (span.draftRev !== bInput.draftRev) return false
      bInput.draft = bInput.draft.slice(0, span.start) + text + bInput.draft.slice(span.end)
      bInput.draftRev++
      return true
    },
    submit() {},
  }
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'B', useSession: f => f({ running: false }),
    useInput: f => f(bInput), inputActions: bActions,
  }))
  await x.r.render()
  await x.r.flush()
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'A', useSession: f => f({ running: false }),
    useInput: f => f(x.input), inputActions: x.actions,
  }))
  await x.r.render()
  await x.r.flush()
  assert.equal(x.input.draft, 'before', '切回后只应移除临时尾，保留原草稿')
})

test('插入成功后用户换成相同数量的其他附件，取消原提交', async t => {
  const x = await mount(t, { attachmentIds: ['first'] })
  await x.finish('draft')
  x.input.attachmentIds = ['second']
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
})

test('宿主解除发送锁后，用户可手动找回连续两段文字，重试只写草稿', async t => {
  const x = await mount(t, { draft: 'abc', attachmentIds: ['photo'], phase: 'sending' })
  await x.finish('first')
  await x.finish('second')
  x.input.phase = 'plain'
  await x.r.render()
  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'abcfirst second')
  assert.deepEqual(x.submitted, [])
  assert.doesNotMatch(x.r.text(), /first second/)
})

test('快速连续松手，前句迟到不能关掉第二次录音或抢先发送半条消息', async t => {
  const x = await mount(t)
  await x.configure({ mode: 'hold' })
  const p = { button: 0, ctrlKey: false, clientY: 0, pointerId: 1, currentTarget: { setPointerCapture() {} } }
  for (let i = 0; i < 2; i++) {
    x.r.button().props.onPointerDown(p)
    await x.r.advance(350)
    x.r.button().props.onPointerUp(p)
    await x.r.flush()
  }
  let more = true
  x.mic.hasPendingFinals = () => more
  x.mic.segmentFn('A', { force: true })
  assert.equal(x.mic.active, true)
  assert.deepEqual(x.submitted, [])
  more = false
  x.mic.segmentFn('B', { force: true })
  await x.r.render()
  assert.deepEqual(x.submitted, ['A B'])
  assert.equal(x.mic.active, false)
})

for (const action of ['blur', 'release', 'combo', 'change-mode']) {
  test('按住 Ctrl 说话只有主动松手才提交 · ' + action, async t => {
    const x = await mount(t)
    await x.configure({ mode: 'hold' })
    const sends = []
    x.mic.endHeld = cancel => {
      if (x.mic.holding && !cancel) sends.push('send')
      x.mic.holding = false
    }
    const ctrl = { key: 'Control', code: 'ControlLeft', ctrlKey: true, preventDefault() {} }
    x.c.key('keydown', ctrl)
    if (action === 'change-mode') await x.configure({ mode: 'toggle' })
    await x.r.advance(250)
    assert.equal(x.mic.holding, action !== 'change-mode')
    if (action === 'blur') x.c.key('blur', {})
    if (action === 'combo') x.c.key('keydown', { ...ctrl, key: 'a', code: 'KeyA' })
    x.c.key('keyup', ctrl)
    await x.r.flush()
    assert.equal(x.mic.holding, false)
    assert.deepEqual(sends, action === 'release' ? ['send'] : [])
  })
}

test('单次模式等发送期间关闭自动发送，保留定稿并收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  await x.finish('先不要发')
  await x.configure({ autoSend: false })
  await x.r.advance(1300)
  assert.equal(x.input.draft, '先不要发')
  assert.deepEqual(x.submitted, [])
  assert.equal(x.mic.active, false)
})

test('按住说话关掉自动发送，按钮和操作提示跟随实际的松手结果', async t => {
  const x = await mount(t)
  await x.configure({ mode: 'hold', autoSend: false })
  const ctrl = { key: 'Control', code: 'ControlLeft', ctrlKey: true, preventDefault() {} }
  x.c.key('keydown', ctrl)
  await x.r.advance(250)
  await x.r.render()
  assert.equal(x.mic.holding, true)
  assert.match(x.r.button().props.title, /draft/i)
  assert.match(x.r.button().props['aria-label'], /release to keep draft/i)
  x.c.key('keyup', ctrl)
  await x.finish('这条我自己发', { force: true })
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '这条我自己发')
})

for (const [edited, partial] of [[false, false], [true, false], [false, true], [true, true]]) {
  test(`连续松手末句空，前句仅在没有改稿时发送 · edited=${edited}, partial=${partial}`, async t => {
    const x = await mount(t)
    await x.configure({ mode: 'hold' })
    x.mic.hasPendingFinals = () => true
    await x.finish('上一句', { force: true })
    assert.deepEqual(x.submitted, [])
    if (partial) {
      x.mic.partialFn('临时字')
      await x.r.render()
      assert.equal(x.input.draft, '上一句 临时字')
    }
    if (edited) { x.input.draft = '改稿 临时字'; await x.r.render() }
    x.mic.hasPendingFinals = () => false
    await x.finish('', { force: true })
    assert.deepEqual(x.submitted, edited ? [] : ['上一句'])
    if (edited) assert.equal(x.input.draft, '改稿 临时字')
    await x.finish('', { force: true })
    assert.deepEqual(x.submitted, edited ? [] : ['上一句'])
  })
}

test('识别期间换图：旧语音写入草稿但不自动发出', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.stateFn('speech')
  x.mic.partialFn('上一张')
  x.input.attachmentIds = ['B']
  await x.r.render()
  await x.finish('上一张图的问题')
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '上一张图的问题')
  assert.deepEqual(x.input.attachmentIds, ['B'])
  assert.deepEqual(x.inserted.map(v => v.text), ['上一张图的问题'])
})

test('识别期间附件 A→B→A，最终集合与开口时一致，不误判为换图', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.stateFn('speech')
  x.mic.partialFn('临时')
  await x.r.render()
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.input.attachmentIds = ['A']
  await x.r.render()
  await x.finish('最终')
  await x.r.advance(1300)
  assert.deepEqual(x.inserted.map(v => v.text.trim()), ['最终'])
  assert.deepEqual(x.submitted, ['最终'])
  assert.deepEqual(x.input.attachmentIds, ['A'])
})

test('后台聆听收尾清理附件基线：回到前台换图后新开口仍正常发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.stateFn('speech')
  await x.r.render()
  x.mic.stateFn('listening')
  const hidden = globalThis.document.hidden
  globalThis.document.hidden = true
  try {
    await x.r.advance(0)
  } finally {
    globalThis.document.hidden = hidden
  }
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.mic.stateFn('speech')
  x.mic.partialFn('第二段')
  await x.r.render()
  await x.finish('最终文本')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, ['最终文本'])
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('idle 收尾清理附件基线：换图后新开口不沿用旧开口快照', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.stateFn('speech')
  x.mic.stateFn('idle')
  await x.r.render()
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.mic.stateFn('speech')
  x.mic.partialFn('第二段')
  await x.r.render()
  await x.finish('最终文本')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, ['最终文本'])
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('唤醒命中：listening 收尾不得清掉正在说话的附件基线', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  let activeSpeech = false
  x.mic.hasActiveSpeech = () => activeSpeech
  x.mic.state = 'wake'
  x.mic.stateFn('wake')
  x.mic.partialFn('你好') // 待机态 partial 只作诊断，不能提前取快照
  activeSpeech = true
  x.mic.state = 'listening'
  x.mic.stateFn('listening')
  await x.r.advance(0)
  x.input.attachmentIds = ['B']
  await x.r.render()
  await x.finish('第一句')
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '第一句')
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('真实开段事件后，state=speech 重复发射不得重置本轮附件基线', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  x.input.attachmentIds = ['B']
  await x.r.render()
  // 引擎在段中可能再次发布 speech（如模型就绪）；此时不能把基线改成新附件。
  x.mic.state = 'speech'
  x.mic.stateFn('speech')
  await x.finish('第一句')
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '第一句')
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('唤醒命中开段事件立即暂停上一稿的自动发送计时', async t => {
  const x = await mount(t)
  x.mic.speechStartFn?.()
  await x.finish('第一句')
  await x.r.advance(1000)
  assert.deepEqual(x.submitted, [])
  x.mic.speechStartFn?.()
  await x.r.advance(300)
  assert.deepEqual(x.submitted, [])
})

test('宿主实时 phase 已进入 sending（未重渲染）：不走 setDraft，定稿进找回', async t => {
  const x = await mount(t, { draft: 'abc' })
  x.mic.speechStartFn?.()
  x.input.phase = 'sending'
  await x.finish('final')
  assert.deepEqual(x.replaced, [])
  assert.equal(x.input.draft, 'abc')
  assert.match(x.r.text(), /final/)
  assert.deepEqual(x.submitted, [])

  x.input.phase = 'plain'
  await x.r.render()
  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  assert.equal(x.input.draft, 'abc final')
  assert.deepEqual(x.submitted, [])
})

test('宿主在渲染前加引用：partial 不得整稿覆盖，引用保留', async t => {
  const x = await mount(t, { draft: 'AB' })
  x.mic.speechStartFn?.()
  x.input.draft = 'AB> quoted '
  x.input.attachmentIds = ['photo']
  x.input.draftRev++
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'AB> quoted ')
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.input.attachmentIds, ['photo'])
})

test('旧宿主实时快照的 imageIds 同样计入附件保护', async t => {
  const x = await mount(t, {}, { config: { autoSend: false } })
  delete x.input.attachmentIds
  x.input.imageIds = ['photo']
  x.mic.speechStartFn?.()
  await x.finish('word')
  assert.deepEqual(x.replaced, [])
  assert.equal(x.inserted.length, 1)
  assert.equal(x.input.draft, 'word')
  assert.deepEqual(x.input.imageIds, ['photo'])
})

test('引用插入后连续两段定稿（无重渲染）：第二段不得用旧草稿覆盖第一段和引用', async t => {
  const x = await mount(t, { draft: 'AB' })
  x.mic.speechStartFn?.()
  x.input.draft = 'AB> quoted '
  x.input.attachmentIds = ['photo']
  x.input.draftRev++
  x.mic.segmentFn('第一段')
  x.mic.segmentFn('第二段')
  await x.r.render()
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /第一段/)
  assert.match(x.input.draft, /第二段/)
  assert.match(x.input.draft, /> quoted/)
  assert.deepEqual(x.input.attachmentIds, ['photo'])
})

test('临时半句被用户改写：定稿与找回都不追加，避免重复半句', async t => {
  const x = await mount(t, { draft: 'AB' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'AB par')
  x.input.draft = 'AB parx'
  x.input.draftRev++
  await x.r.render()
  await x.finish('final')
  assert.equal(x.input.draft, 'AB parx')
  assert.match(x.r.text(), /final/)

  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  assert.equal(x.input.draft, 'AB parx')
  assert.doesNotMatch(x.input.draft, /final/)
  assert.match(x.r.text(), /final/)
})

test('留稿后用户手动清空（无重渲染）：下一次口述恢复自动发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  x.input.attachmentIds = ['B']
  await x.finish('第一句')
  assert.equal(x.input.draft, '第一句')
  assert.deepEqual(x.submitted, [])

  // 模拟宿主手动发送/清空：只推进 live 状态，不触发 React 重渲染
  x.input.draft = ''
  x.input.draftRev++
  x.mic.speechStartFn?.()
  await x.finish('第二句')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, ['第二句'])
})

test('守卫跨 MicButton 卸载重挂载保留：下一次强制定稿仍不自动发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  x.input.attachmentIds = ['B']
  await x.finish('第一句')
  assert.equal(x.input.draft, '第一句')
  assert.deepEqual(x.submitted, [])

  x.r.unmount()
  await x.r.mount(() => x.c.MicButton(x.props))
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const mic2 = globalThis.__micEngine
  assert.ok(mic2)
  mic2.speechStartFn?.()
  mic2.segmentFn('第二句', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /第一句/)
  assert.match(x.input.draft, /第二句/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('附件变化留稿后，后续定稿也不能把整份草稿连同新图自动发出', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.state = 'speech'
  x.mic.stateFn('speech')
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.mic.hasPendingFinals = () => true
  await x.finish('第一句')
  assert.equal(x.input.draft, '第一句')
  x.mic.hasPendingFinals = () => false
  await x.finish('第二句')
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '第一句第二句')
  assert.deepEqual(x.input.attachmentIds, ['B'])
  assert.equal(x.mic.active, true)

  // 用户手动发送/清空草稿后，守卫解除；下一次正常口述可恢复自动发送。
  x.input.draft = ''
  x.input.draftRev++
  await x.r.render()
  x.mic.state = 'speech'
  x.mic.stateFn('speech')
  await x.finish('第三句')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, ['第三句'])
})

test('单次模式换图留稿后，在途/空尾排空仍会收麦且不自动发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] }, { config: { mode: 'once' } })
  let activeSpeech = true
  x.mic.hasActiveSpeech = () => activeSpeech
  x.mic.state = 'speech'
  x.mic.stateFn('speech')
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.mic.hasPendingFinals = () => true
  await x.finish('第一句')
  assert.equal(x.input.draft, '第一句')
  assert.equal(x.mic.active, true, '在途定稿未排空，不能提前收麦')

  x.mic.state = 'listening'
  x.mic.stateFn('listening')
  activeSpeech = false
  x.mic.hasPendingFinals = () => false
  await x.finish('', { force: true })
  await x.r.advance(300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '第一句')
  assert.equal(x.mic.active, false)
})

test('按住说话换图留稿：松手不自动发送但正常收麦', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  await x.configure({ mode: 'hold' })
  const p = { button: 0, ctrlKey: false, clientY: 0, pointerId: 1, currentTarget: { setPointerCapture() {} } }
  x.r.button().props.onPointerDown(p)
  await x.r.advance(350)
  x.mic.state = 'speech'
  x.mic.stateFn('speech')
  x.input.attachmentIds = ['B']
  await x.r.render()
  x.r.button().props.onPointerUp(p)
  await x.r.flush()
  await x.finish('第一句', { force: true })
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, '第一句')
  assert.deepEqual(x.input.attachmentIds, ['B'])
  assert.equal(x.mic.active, false)
})

test('替尾坐标不可证明：定稿进找回且重试不追加到临时半句后', async t => {
  const x = await mount(t, { draft: 'AB' })
  x.mic.partialFn('par')
  await x.r.render()
  // 剪贴板文本仍为 AB par，但前缀 AB 已是芯片（宿主坐标少一位）并新增图片附件
  x.input.occurrences = [{ offset: 0, length: 2, clipboardText: 'AB' }]
  x.input.attachmentIds = ['photo']
  await x.r.render()
  await x.finish('final')
  assert.equal(x.input.draft, 'AB par')
  assert.deepEqual(x.inserted, [])
  assert.match(x.r.text(), /final/)

  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  assert.equal(x.input.draft, 'AB par')
  assert.doesNotMatch(x.input.draft, /final/)
  assert.match(x.r.text(), /final/)
})

test('两次松手定稿排队，首段拒写也必须收齐后续文字', async t => {
  const x = await mount(t, { attachmentIds: ['A'] }, { reject: true })
  await x.configure({ mode: 'hold' })
  const p = { button: 0, ctrlKey: false, clientY: 0, pointerId: 1, currentTarget: { setPointerCapture() {} } }
  for (let i = 0; i < 2; i++) {
    x.r.button().props.onPointerDown(p)
    await x.r.advance(350)
    x.r.button().props.onPointerUp(p)
    await x.r.flush()
  }
  x.mic.hasPendingFinals = () => true
  await x.finish('第一句', { force: true })
  assert.equal(x.mic.active, true, '后句还在排队，拒写不能停机丢弃')
  x.mic.hasPendingFinals = () => false
  await x.finish('第二句', { force: true })
  assert.match(x.r.text(), /第一句 第二句/)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.mic.active, false)
})

test('单次模式须等所有在途定稿，慢第二句跟首句一起发出', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.hasPendingFinals = () => true
  await x.finish('一')
  await x.r.advance(1400)
  assert.deepEqual(x.submitted, [])
  x.mic.hasPendingFinals = () => false
  await x.finish('二')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, ['一 二'])
})

test('1200ms 窗口换图：当次取消发送并把整份草稿记入守卫，下一段也不能带走', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'first')

  x.mic.speechStartFn?.()
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('1200ms 窗口换图后直接开新段：旧候选先记守卫，新段不能带走旧稿', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  x.mic.speechStartFn?.()
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('once 模式倒计时窗口换图：留稿、不发送且排空后收麦', async t => {
  const x = await mount(t, { attachmentIds: ['A'] }, { config: { mode: 'once' } })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  await x.r.advance(1600)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'first')
  assert.deepEqual(x.input.attachmentIds, ['B'])
  assert.equal(x.mic.active, false)
})

test('守卫订阅宿主空稿事件：手动清空后立即键入，下一段恢复自动发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  x.input.attachmentIds = ['B']
  await x.finish('first')
  assert.deepEqual(x.submitted, [])

  // 宿主手动发送清空（rev2）并发出 store 更新；随后在下次守卫查询前键入 rev3。
  x.input.draft = ''
  x.input.draftRev++
  x.notifyLive()
  x.input.draft = 'typed'
  x.input.draftRev++

  x.mic.speechStartFn?.()
  x.mic.segmentFn('second', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
  assert.match(x.submitted[0], /typed/)
  assert.match(x.submitted[0], /second/)
})

test('用户改写临时半句后，下一拍 partial 不得覆盖旧证据，定稿进找回', async t => {
  const x = await mount(t, { draft: 'base' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'base par')
  x.input.draft = 'base parx'
  x.input.draftRev++
  await x.r.render()
  x.mic.partialFn('partial')
  await x.r.render()
  assert.equal(x.input.draft, 'base parx')

  await x.finish('final', { force: true })
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'base parx')
  assert.deepEqual(x.submitted, [])
  assert.match(x.r.text(), /final/)
  assert.doesNotMatch(x.input.draft, /final/)
})

test('纠错 RPC 在真实开段后返回：不代发旧稿', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  assert.deepEqual(x.corrections, ['same'])

  x.mic.speechStartFn?.()
  resolveCorrect('corrected')
  await x.r.flush()
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('steer 失败在真实开段后返回：不回退队列代发旧稿', async t => {
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = () => new Promise((resolve) => { resolveSteer = resolve })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  assert.equal(typeof resolveSteer, 'function')

  x.mic.speechStartFn?.()
  resolveSteer(false)
  await x.r.flush()
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('纠错 RPC 返回时用户已清空并重建同字新稿：不覆盖、不代发', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  assert.deepEqual(x.corrections, ['same'])

  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  resolveCorrect('corrected')
  await x.r.flush()
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('steer 成功时用户已清空并重建同字新稿：不清掉新稿', async t => {
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = () => new Promise((resolve) => { resolveSteer = resolve })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  assert.equal(typeof resolveSteer, 'function')

  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  assert.equal(x.input.draft, 'same')
  assert.deepEqual(x.submitted, [])
})

test('1200ms 窗口内清空并重建同字草稿：定时器不提交新稿', async t => {
  const x = await mount(t)
  x.mic.speechStartFn?.()
  await x.finish('same')
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
})

test('实时快照缺失：sending 中的迟到定稿停用整稿写入，保留找回', async t => {
  const x = await mount(t, { draft: 'old' }, { noLive: true })
  x.mic.speechStartFn?.()
  // 宿主进入 sending；无实时入口时插件只看到旧渲染状态。
  x.input.phase = 'sending'
  await x.finish('late', { force: true })
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'old')
  assert.deepEqual(x.submitted, [])
  assert.deepEqual(x.replaced, [])
  assert.match(x.r.text(), /late/)
})

test('实时快照缺失：纯文本定稿只走 insertText，不整稿写也不自动提交', async t => {
  const x = await mount(t, {}, { noLive: true })
  x.mic.speechStartFn?.()
  await x.finish('word')
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'word')
  assert.equal(x.inserted.length, 1)
  assert.deepEqual(x.replaced, [])
  assert.deepEqual(x.submitted, [])
})

test('实时快照缺失：partial 不整稿回填，只保留状态条预览', async t => {
  const x = await mount(t, { draft: 'base' }, { noLive: true })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'base')
  assert.deepEqual(x.replaced, [])
})

test('找回按钮不覆盖未渲染的新正文：按实时草稿合并后写入', async t => {
  const x = await mount(t, { draft: 'old', phase: 'sending' })
  await x.finish('recover', { force: true })
  assert.equal(x.input.draft, 'old')
  assert.match(x.r.text(), /recover/)

  // 宿主发送完成并写入新正文；React 未重渲染，草稿仍是旧视图。
  x.input.phase = 'plain'
  x.input.draft = 'typed'
  x.input.draftRev++
  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  assert.match(x.input.draft, /typed/)
  assert.match(x.input.draft, /recover/)
  assert.deepEqual(x.submitted, [])
})

test('空段恢复不提交同字新稿：用户重建后的 revision 不属于旧候选', async t => {
  const x = await mount(t)
  x.mic.speechStartFn?.()
  await x.finish('same')
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('纠错 RPC 返回前已重建同字草稿：空段结束不恢复旧候选', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.speechStartFn?.()
  resolveCorrect('corrected')
  await x.r.flush()
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('纠错 RPC 期间重建同字并写入新临时尾：空段结束不恢复新稿', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.speechStartFn?.()
  x.mic.partialFn('tail')
  await x.r.render()
  assert.equal(x.input.draft, 'same tail')
  resolveCorrect('corrected')
  await x.r.flush()
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('steer 失败返回前已重建同字草稿：空段结束不恢复旧候选', async t => {
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = () => new Promise((resolve) => { resolveSteer = resolve })
  x.mic.speechStartFn?.()
  await x.finish('same')
  await x.r.advance(1200)
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.speechStartFn?.()
  resolveSteer(false)
  await x.r.flush()
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('hold 暂存后清空重建同字草稿：末段为空不发送新稿', async t => {
  const x = await mount(t)
  await x.configure({ mode: 'hold' })
  x.mic.hasPendingFinals = () => true
  await x.finish('same', { force: true })
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.hasPendingFinals = () => false
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('1200ms 窗口换图后组件重挂：候选追踪仍在，强制定稿不发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  const oldMic = x.mic
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  x.notifyLive()
  x.r.unmount()
  await x.r.mount(() => x.c.MicButton(x.props))
  await x.r.render()
  await x.r.flush()
  const mic = globalThis.__micEngine
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const mic2 = globalThis.__micEngine
  assert.notEqual(mic2, null)
  assert.notEqual(mic2, oldMic, '重挂必须换新引擎')
  mic2.speechStartFn?.()
  mic2.segmentFn('second', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('纯文本候选进入纠错后换图再开段：不自动发送旧稿与新图', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.attachmentIds = ['B']
  x.notifyLive()
  x.mic.speechStartFn?.()
  resolveCorrect('fixed')
  await x.r.flush()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('hold 前一段留存后换图并出现下一句：不自动发送旧稿与新图', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  await x.configure({ mode: 'hold' })
  x.mic.hasPendingFinals = () => true
  await x.finish('first', { force: true })
  x.input.attachmentIds = ['B']
  x.notifyLive()
  x.mic.hasPendingFinals = () => false
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

for (const withAttachment of [false, true]) {
  for (const delivered of [true, false]) {
  test('实时快照残缺' + (withAttachment ? '且换图' : '') + '时 steer 返回：不清空、不回退队列发送', async t => {
    let resolveSteer
    const x = await mount(t, {}, { running: true })
    x.c.bus.steerSubmit = () => new Promise((resolve) => { resolveSteer = resolve })
    x.mic.speechStartFn?.()
    await x.finish('old')
    await x.r.advance(1200)
    const occurrences = x.input.occurrences
    if (withAttachment) x.input.attachmentIds = ['B']
    delete x.input.occurrences
    resolveSteer(delivered)
    await x.r.flush()
    assert.deepEqual(x.submitted, [])
    assert.equal(x.input.draft, 'old')
    x.input.occurrences = occurrences
  })
  }
}

test('守卫查询遇到实时快照缺 draft：不把缺失当空稿解除', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  await x.r.advance(1300)
  assert.equal(x.c.bus.draftAutoSendBlocked?.('A'), true)
  x.input.draft = 'edited'
  x.input.draftRev++
  assert.equal(x.c.bus.draftAutoSendBlocked?.('A'), true)
  delete x.input.draft
  x.input.draftRev++
  assert.equal(x.c.bus.draftAutoSendBlocked?.('A'), true)
})

test('窗口内手动发送旧稿并键入新稿：旧候选不误禁下一稿', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.draft = ''
  x.input.draftRev++
  x.notifyLive()
  x.input.draft = 'typed'
  x.input.draftRev++
  x.input.attachmentIds = ['B']
  x.notifyLive()
  x.mic.speechStartFn?.()
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
  assert.match(x.submitted[0], /typed/)
  assert.match(x.submitted[0], /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('once 窗口内用户改正文：到点不发送并按排空收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.draft = 'edited'
  x.input.draftRev++
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'edited')
  assert.equal(x.mic.active, false)
})

test('空段撤尾不删除用户替换后的文字', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('tail')
  await x.r.render()
  x.input.draft = 'replacement tail'
  x.input.draftRev++
  await x.r.render()
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'replacement tail')
})

test('清空重建同字草稿后定稿不替换用户重建的临时尾', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('tail')
  await x.r.render()
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'before tail'
  x.input.draftRev++
  await x.finish('final', { force: true })
  await x.r.advance(1300)
  assert.equal(x.input.draft, 'before tail')
  assert.deepEqual(x.submitted, [])
  assert.match(x.r.text(), /final/)
})

test('纯文本临时尾替尾后仍走纠错流程', async t => {
  const x = await mount(t, {}, { correct: 'fixed', config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  await x.finish('final', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.corrections, ['final'])
  assert.deepEqual(x.submitted, ['fixed'])
})

test('纯文本临时尾替尾后仍走 steer 直达', async t => {
  const x = await mount(t, {}, { running: true })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  await x.finish('final', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.steered, ['final'])
  assert.deepEqual(x.submitted, [])
})

test('纯文本临时尾替尾后首次提交失败仍走重试', async t => {
  const x = await mount(t)
  let attempts = 0
  const realSubmit = x.actions.submit
  x.actions.submit = () => {
    attempts++
    if (attempts === 1) return
    realSubmit()
  }
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  await x.finish('final', { force: true })
  await x.r.advance(1600)
  assert.equal(attempts, 2)
  assert.deepEqual(x.submitted, ['final'])
})

test('无 insertText 老宿主：冻结期间定稿进找回，解除后可手动替换旧尾', async t => {
  const x = await mount(t, { draft: 'before' }, { legacy: true })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  x.input.phase = 'sending'
  await x.finish('final', { force: true })
  assert.equal(x.input.draft, 'before par')
  assert.match(x.r.text(), /final/)
  x.input.phase = 'plain'
  await x.r.render()
  const recovery = x.r.tree.props.children.flat()[0].props.children.flat()[0]
  recovery.props.children.find(n => n?.type === 'button').props.onClick()
  await x.r.render()
  assert.equal(x.input.draft, 'before final')
  assert.deepEqual(x.submitted, [])
})

test('hold 暂存后写临时尾又清空重建同字：撤尾失败丢弃旧候选', async t => {
  const x = await mount(t)
  await x.configure({ mode: 'hold' })
  x.mic.hasPendingFinals = () => true
  await x.finish('same', { force: true })
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'same par')
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'same'
  x.input.draftRev++
  x.mic.hasPendingFinals = () => false
  await x.finish('', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'same')
})

test('换图后在旧稿前插入文字：守卫保持，下一段不自动发送', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.attachmentIds = ['B']
  x.notifyLive()
  x.input.draft = 'user ' + x.input.draft
  x.input.draftRev++
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  x.mic.speechStartFn?.()
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /user/)
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /second/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('纯文本 > 后缀不能冒充引用：空段不删用户文字', async t => {
  const x = await mount(t, { draft: 'base' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'base par> typed'
  x.input.draftRev++
  await x.finish('', { force: true })
  assert.equal(x.input.draft, 'base par> typed')
})

test('steer 未回包时强制定稿：不发起第二次 steer', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  assert.deepEqual(calls, ['old'])
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  resolveSteer(true)
  await x.r.flush()
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
})

test('steer 同周期内改写草稿后交付：留稿并暂停下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'old typed'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  assert.equal(x.input.draft, 'old typed')
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old typed/)
  assert.match(x.input.draft, /next/)
})

test('steer 交付后清草稿无效：暂停下一段而非重发', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  const realSetDraft = x.actions.setDraft
  let failClear = true
  const facade = x.c.bus.readLiveInputToken('A')
  const realFacadeSetDraft = facade.setDraft
  x.actions.setDraft = (text) => {
    if (failClear && text === '') return
    realSetDraft(text)
  }
  facade.setDraft = (text) => {
    if (failClear && text === '') return
    realFacadeSetDraft(text)
  }
  resolveSteer(true)
  await x.r.flush()
  assert.equal(x.input.draft, 'old')
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
})

test('实时快照残缺且交付后：下一段仍被守卫拦住', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  const occurrences = x.input.occurrences
  delete x.input.occurrences
  resolveSteer(true)
  await x.r.flush()
  x.input.occurrences = occurrences
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
})

test('纠错写回 fixed 后新段 steer 失败：留稿并禁发，不代发旧候选', async t => {
  const steerCalls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true, correct: Promise.resolve('fixed'), config: { llmCorrect: true } })
  x.c.bus.steerSubmit = (_sid, text) => {
    steerCalls.push(text)
    if (steerCalls.length === 1) return new Promise((resolve) => { resolveSteer = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  await x.r.flush()
  assert.deepEqual(steerCalls, ['fixed'])
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  resolveSteer(false)
  await x.r.flush()
  await x.r.advance(1400)
  await x.r.flush()
  assert.deepEqual(steerCalls, ['fixed'])
  assert.equal(x.input.draft, 'fixed')
  assert.deepEqual(x.submitted, [])
})

test('空段收尾后才返回的纠错：恢复候选并重新排程', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  assert.deepEqual(x.corrections, ['old'])
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  resolveCorrect('fixed')
  await x.r.flush()
  await x.r.advance(1400)
  await x.r.flush()
  assert.deepEqual(x.corrections, ['old', 'old'])
  assert.deepEqual(x.submitted, ['fixed'])
})

test('once 窗口内改正文后再次开口空段：收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.speechStartFn?.()
  await x.finish('first')
  x.input.draft = 'edited'
  x.input.draftRev++
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'edited')
  assert.equal(x.mic.active, false)
})

test('once 纠错 RPC 期间改正文：回包放弃提交后收麦', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { mode: 'once', llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'edited'
  x.input.draftRev++
  resolveCorrect('fixed')
  await x.r.flush()
  await x.r.advance(50)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'edited')
  assert.equal(x.mic.active, false)
})

test('清空重建同字后再插入真实引用：临时尾证据失效，空段不删用户文字', async t => {
  const x = await mount(t, { draft: 'base' })
  x.mic.speechStartFn?.()
  x.mic.partialFn('par')
  await x.r.render()
  assert.equal(x.input.draft, 'base par')
  x.input.draft = ''
  x.input.draftRev++
  x.input.draft = 'base par'
  x.input.draftRev++
  const quoteStart = x.input.draft.length
  x.input.draft += '> reference '
  x.input.draftRev++
  x.input.draftSnapshot = {
    text: x.input.draft,
    quotes: [{ offset: quoteStart, length: '> reference '.length, text: 'reference ' }],
  }
  await x.finish('', { force: true })
  assert.equal(x.input.draft, 'base par> reference ')
})

test('steer 交付时旧稿位于用户前置编辑之后：留稿并暂停下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'typed old'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /typed old/)
  assert.match(x.input.draft, /next/)
})

test('steer 未回包时组件重挂：新组件仍不发起第二次 steer', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  const oldMic = x.mic
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  assert.deepEqual(calls, ['old'])
  x.r.unmount()
  await x.r.mount(() => x.c.MicButton(x.props))
  await x.r.render()
  await x.r.flush()
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const mic2 = globalThis.__micEngine
  assert.notEqual(mic2, oldMic)
  mic2.speechStartFn?.()
  mic2.segmentFn('next', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  resolveSteer(true)
  await x.r.flush()
  assert.deepEqual(calls, ['old'])
})

test('once 纠错期间改稿再撤回：revision 变化仍按放弃处理并收麦', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { mode: 'once', llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'edited'
  x.input.draftRev++
  x.input.draft = 'old'
  x.input.draftRev++
  resolveCorrect('fixed')
  await x.r.flush()
  await x.r.advance(30)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'old')
  assert.equal(x.mic.active, false)
})

test('once 纠错期间关闭自动发送：放弃提交并收麦', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { mode: 'once', llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  await x.configure({ autoSend: false })
  resolveCorrect('fixed')
  await x.r.flush()
  await x.r.advance(30)
  assert.deepEqual(x.submitted, [])
  assert.equal(x.input.draft, 'old')
  assert.equal(x.mic.active, false)
})

test('once 纠错放弃发生在新段说话期间：不留下退出标记，新稿可发送', async t => {
  let resolveCorrect
  const correct = new Promise((resolve) => { resolveCorrect = resolve })
  const x = await mount(t, {}, { correct, config: { mode: 'once', llmCorrect: true } })
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'edited'
  x.input.draftRev++
  x.mic.state = 'speech'
  x.mic.speechStartFn?.()
  resolveCorrect('fixed')
  await x.r.flush()
  x.mic.segmentFn('next')
  await x.r.render()
  x.mic.state = 'listening'
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  await x.r.advance(1400)
  await x.r.flush()
  assert.equal(x.submitted.length, 1)
})

test('once 开启时已有会话守卫：初始聆听不提前收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.input.draft = 'old'
  x.input.draftRev++
  x.c.bus.setDraftAutoSendGuard('A', x.input.draftRev)
  x.mic.state = 'listening'
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  assert.equal(x.mic.active, true)
})

test('once 只说唤醒词后回到空 listening：保持等待不提前收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.state = 'speech'
  x.mic.speechStartFn?.()
  x.mic.state = 'listening'
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  assert.equal(x.mic.active, true)
})

test('残缺快照交付后宿主空稿订阅：本地守卫同解除，下一段可发送', async t => {
  const steerCalls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    steerCalls.push(text)
    if (steerCalls.length === 1) return new Promise((resolve) => { resolveSteer = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  const occurrences = x.input.occurrences
  delete x.input.occurrences
  resolveSteer(true)
  await x.r.flush()
  x.input.occurrences = occurrences
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true, '残缺快照交付应先建立会话守卫')
  x.input.draft = ''
  x.input.draftRev++
  x.notifyLive()
  x.input.draft = 'fresh'
  x.input.draftRev++
  // 此时主动查询不能再当“空稿清理”用：守卫必须已被订阅的空稿事件解除。
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false, '宿主空稿订阅应解除会话守卫')
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1400)
  await x.r.flush()
  assert.equal(steerCalls.length, 2)
  assert.match(steerCalls[1], /fresh next/)
})

test('整稿替换成单词内部包含旧串：不误归为旧候选', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('cat')
  x.input.attachmentIds = ['B']
  x.input.draft = 'educational'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
  assert.match(x.submitted[0], /next/)
})

test('换图后旧稿末尾紧接键入：仍识别旧候选并保持禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('切换会话')
  x.input.attachmentIds = ['B']
  x.input.draft = '切换会话设置'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /切换会话/)
  assert.match(x.input.draft, /设置/)
  assert.match(x.input.draft, /next/)
  assert.deepEqual(x.input.attachmentIds, ['B'])
})

test('steer 交付时旧稿末尾紧接用户续写：留稿并暂停下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old!')
  await x.r.advance(1200)
  x.input.draft = 'old!typed'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old!'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old!typed/)
  assert.match(x.input.draft, /next/)
})

test('steer 失败回包遇到输入实例更换：不把旧候选迁移到新实例', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.swapLiveFacade()
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  resolveSteer(false)
  await x.r.flush()
  await x.r.advance(1400)
  await x.r.flush()
  assert.deepEqual(calls, ['old'])
  assert.equal(x.input.draft, 'old')
})

test('steer 成功回包遇到输入实例更换：新实例旧稿被守卫不重发', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    if (calls.length === 1) return new Promise((resolve) => { resolveSteer = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.swapLiveFacade()
  resolveSteer(true)
  await x.r.flush()
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
})

test('once 首个合法空定稿：收麦', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.speechStartFn?.()
  x.mic.emptyFinalFn?.(false)
  x.mic.state = 'listening'
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  assert.equal(x.mic.active, false)
})

test('once 仅命中唤醒词的空定稿：保留命令窗口等待下一句', async t => {
  const x = await mount(t, {}, { config: { mode: 'once' } })
  x.mic.speechStartFn?.()
  x.mic.emptyFinalFn?.(true)
  x.mic.state = 'listening'
  x.mic.stateFn?.('listening')
  await x.r.advance(20)
  assert.equal(x.mic.active, true)
})

test('前置插入与相邻续写组合：换图后旧候选仍保持禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('old!')
  x.input.attachmentIds = ['B']
  x.input.draft = 'prefix old!typed'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /pref/)
  assert.match(x.input.draft, /old!typed/)
  assert.match(x.input.draft, /next/)
})

test('前置插入与相邻续写组合：steer 交付后仍暂停下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old!')
  await x.r.advance(1200)
  x.input.draft = 'prefix old!typed'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old!'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /prefix old!typed/)
})

test('café 中的 caf 不算旧候选：“cafe” 整稿替换后不误禁', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('caf')
  x.input.attachmentIds = ['B']
  x.input.draft = 'café'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
})

test('旧 steer 未回包时更换输入实例并立即强制定稿：第二次提交仍被拦住', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('first')
  await x.r.advance(1200)
  x.swapLiveFacade()
  x.mic.speechStartFn?.()
  await x.finish('before', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['first'])
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /first/)
  assert.match(x.input.draft, /before/)
  resolveSteer(true)
  await x.r.flush()
})

test('dispose 后迟到的 steer 回包不清草稿也不重建守卫', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.c.bus.dispose()
  resolveSteer(true)
  await x.r.flush()
  assert.equal(x.input.draft, 'old')
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false)
  assert.deepEqual(calls, ['old'])
})

test('VoiceBus 只缺 beginSteer 时，在途保护退回组件登记仍阻止重叠提交', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  delete x.c.bus.beginSteer
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  assert.deepEqual(calls, ['old'])
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  resolveSteer(true)
  await x.r.flush()
})

test('部分总线成功回包后本地在途登记被清理，后续提交可继续', async t => {
  const calls = []
  let resolveFirst
  const x = await mount(t, {}, { running: true })
  delete x.c.bus.beginSteer
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    if (calls.length === 1) return new Promise((resolve) => { resolveFirst = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  resolveFirst(true)
  await x.r.flush()
  await x.r.advance(20)
  x.mic.speechStartFn?.()
  await x.finish('after', { force: true })
  await x.r.advance(1300)
  await x.r.flush()
  assert.deepEqual(calls, ['old', 'after'])
})

test('回包拍草稿字段缺失：快照恢复后仍按已交付基线阻止旧稿重发', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.swapLiveFacade()
  delete x.input.draft
  resolveSteer(true)
  await x.r.flush()
  x.input.draft = 'old'
  x.input.draftRev++
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
})

test('混合中英文相邻续写（请用API设置）：换图后仍保持旧候选禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('API')
  x.input.attachmentIds = ['B']
  x.input.draft = '请用API设置'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /next/)
  assert.match(x.input.draft, /设置/)
})

test('片假名相邻续写（前カタカナ）：换图后仍保持旧候选禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('カタ')
  x.input.attachmentIds = ['B']
  x.input.draft = '前カタカナ'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /next/)
  assert.match(x.input.draft, /タカナ/)
})

test('组合重音与补充平面字母不算旧候选：“café”/“𐐷cat”替换后不误禁', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('cafe')
  x.input.attachmentIds = ['B']
  x.input.draft = 'cafe\u0301'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
})

test('补充平面字母前缀不算旧候选（𐐷cat）：整稿替换后不误禁', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('cat')
  x.input.attachmentIds = ['B']
  x.input.draft = '𐐷cat'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
})

test('steer 交付时旧稿只多一个空格：仍记住已交付基线并阻止下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'old '
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  x.mic.speechStartFn?.()
  await x.finish('again', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /again/)
})

test('混合补充平面汉字相邻续写（𠮷API設定）：换图后仍保持旧候选禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('API')
  x.input.attachmentIds = ['B']
  x.input.draft = '𠮷API設定'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /next/)
})

test('片假名加组合浊点不算旧稿续写（カ→ガ）：换图后不误禁', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('カ')
  x.input.attachmentIds = ['B']
  x.input.draft = 'カ\u3099'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.equal(x.submitted.length, 1)
})

test('steer 旧稿先加空格再删掉（从未清空）：结算后仍禁发下一段', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'old '
  x.input.draftRev++
  x.input.draft = 'old'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
})

test('组合浊点后接旧候选（ガAPI設定）：换图后仍保持禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('API')
  x.input.attachmentIds = ['B']
  x.input.draft = 'カ\u3099API設定'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /next/)
})

test('规范等价的分解片假名（ガ→ガ）不算同字新稿：结算后仍禁发', async t => {
  const calls = []
  let resolveSteer
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    return new Promise((resolve) => { resolveSteer = resolve })
  }
  x.mic.speechStartFn?.()
  await x.finish('カ\u3099')
  await x.r.advance(1200)
  x.input.draft = 'ガ'
  x.input.draftRev++
  resolveSteer(true)
  await x.r.flush()
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['カ\u3099'])
  assert.match(x.input.draft, /next/)
})

for (const [oldText, newText] of [['👩', '👩‍💻'], ['👍', '👍🏽']]) {
  test(`扩展字素内的旧候选不误归（${oldText}→${newText}）：不误禁`, async t => {
    const x = await mount(t, { attachmentIds: ['A'] })
    x.mic.speechStartFn?.()
    await x.finish(oldText)
    x.input.attachmentIds = ['B']
    x.input.draft = newText
    x.input.draftRev++
    x.notifyLive()
    await x.r.advance(1300)
    x.mic.speechStartFn?.()
    await x.finish('next', { force: true })
    await x.r.advance(1300)
    assert.equal(x.submitted.length, 1, `${oldText}->${newText}`)
  })
}

test('旧 steer 回包不清除附件变化建立的守卫，避免正文和新图误发', async t => {
  const calls = []
  let resolveFirst
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    if (calls.length === 1) return new Promise((resolve) => { resolveFirst = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = ''
  x.input.draftRev++
  x.notifyLive()
  x.input.draft = 'typed'
  x.input.draftRev++
  x.input.attachmentIds = ['A']
  x.mic.speechStartFn?.()
  x.input.attachmentIds = []
  await x.finish('second', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  resolveFirst(true)
  await x.r.flush()
  x.input.attachmentIds = ['C']
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.input.attachmentIds, ['C'])
  assert.match(x.input.draft, /typed/)
  assert.match(x.input.draft, /next/)
})

test('VoiceBus 单飞尾程：同会话第二笔 steer 被拒，错误请求身份不能结算', async t => {
  const x = await mount(t)
  const facade = x.c.bus.readLiveInputToken('A')
  const id = x.c.bus.beginSteer('A', facade)
  assert.notEqual(id, undefined)
  assert.equal(x.c.bus.beginSteer('A', facade), undefined)
  assert.equal(x.c.bus.steerPending('A'), true)
  assert.equal(x.c.bus.endSteer('A', id + 1), false)
  assert.equal(x.c.bus.endSteer('A', id), true)
  assert.equal(x.c.bus.steerPending('A'), false)
})

test('dispose 清空在途 steer 登记，迟到回包无副作用', async t => {
  const x = await mount(t)
  const facade = x.c.bus.readLiveInputToken('A')
  const id = x.c.bus.beginSteer('A', facade)
  assert.notEqual(id, undefined)
  x.c.bus.dispose()
  assert.equal(x.c.bus.steerPending('A'), false)
  assert.equal(x.c.bus.endSteer('A', id), false)
})

test('中文旧稿后追加英文（查看→查看README）：换图后仍保持禁发', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.speechStartFn?.()
  await x.finish('查看')
  x.input.attachmentIds = ['B']
  x.input.draft = '查看README'
  x.input.draftRev++
  x.notifyLive()
  await x.r.advance(1300)
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [])
  assert.match(x.input.draft, /next/)
})

test('steer 交付未知且已开新段：异常不恢复旧候选、不覆盖守卫', async t => {
  const calls = []
  let rejectFirst
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    if (calls.length === 1) return new Promise((_resolve, reject) => { rejectFirst = reject })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.attachmentIds = ['B']
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.mic.speechStartFn?.()
  x.input.attachmentIds = []
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  rejectFirst(new Error('network'))
  await x.r.flush()
  x.mic.stateFn?.('transcribing')
  x.mic.stateFn?.('listening')
  x.mic.emptyFinalFn?.(false)
  await x.r.render()
  await x.r.advance(1400)
  await x.r.flush()
  assert.deepEqual(calls, ['old'])
  assert.match(x.input.draft, /old/)
  assert.deepEqual(x.submitted, [])
})

test('同会话替换输入实例后，恢复的旧稿仍被守卫拦住', async t => {
  const calls = []
  let resolveFirst
  const x = await mount(t, {}, { running: true })
  x.c.bus.steerSubmit = (_sid, text) => {
    calls.push(text)
    if (calls.length === 1) return new Promise((resolve) => { resolveFirst = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.mic.speechStartFn?.()
  await x.finish('', { force: true })
  resolveFirst(true)
  await x.r.flush()
  x.swapLiveFacade()
  x.input.draft = 'old'
  x.input.draftRev++
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.attachmentIds = ['C']
  x.notifyLive()
  x.mic.speechStartFn?.()
  await x.finish('next', { force: true })
  await x.r.advance(1300)
  assert.deepEqual(calls, ['old'])
  assert.deepEqual(x.input.attachmentIds, ['C'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /next/)
  assert.deepEqual(x.submitted, [])
})

test('跨会话迟到成功回包：A 守卫按 A 版本记录，A 清空后 fresh 可发送', async t => {
  const calls = []
  let resolveFirst
  const bInput = { draft: 'other', attachmentIds: [], occurrences: [], draftRev: 10, phase: 'plain' }
  const x = await mount(t, {}, { running: true, extraSessions: { B: bInput } })
  x.c.bus.steerSubmit = (sid, text) => {
    calls.push(`${sid}:${text}`)
    if (calls.length === 1) return new Promise((resolve) => { resolveFirst = resolve })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  assert.deepEqual(calls, ['A:old'])
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'B', useSession: f => f({ running: true }),
    useInput: f => f(bInput),
    inputActions: {
      setDraft(text) { bInput.draft = text; bInput.draftRev++ },
      captureInsertion() { return { start: bInput.draft.length, end: bInput.draft.length, draftRev: bInput.draftRev } },
      insertText() { return false },
      submit() {},
    },
  }))
  await x.r.render()
  await x.r.flush()
  resolveFirst(true)
  await x.r.flush()
  x.input.draft = ''
  x.input.draftRev++
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false)
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'A', useSession: f => f({ running: true }),
    useInput: f => f(x.input), inputActions: x.actions,
  }))
  await x.r.render()
  await x.r.flush()
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const micA = globalThis.__micEngine
  micA.speechStartFn?.()
  micA.segmentFn('fresh', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(calls, ['A:old', 'A:fresh'])
})

test('换到低 revision 输入实例时守卫以新实例版本为基线，清空后可解除', async t => {
  const x = await mount(t)
  x.c.bus.setDraftAutoSendGuard('A', 5)
  x.input.draft = 'old'
  x.input.draftRev = 2
  x.swapLiveFacade()
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = ''
  x.input.draftRev = 3
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false)
})

test('换实例首拍缺 draftRev：空稿不解除守卫，完整快照恢复后仍保护', async t => {
  const x = await mount(t)
  x.c.bus.setDraftAutoSendGuard('A', 5)
  x.input.draft = ''
  delete x.input.draftRev
  x.swapLiveFacade()
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = 'old'
  x.input.draftRev = 2
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = ''
  x.input.draftRev = 3
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false)
})

test('A 的 steer 在切到 B 后异常回包：回到 A 仍被守卫拦住', async t => {
  const calls = []
  let rejectFirst
  const bInput = { draft: 'other', attachmentIds: [], occurrences: [], draftRev: 10, phase: 'plain' }
  const x = await mount(t, {}, { running: true, extraSessions: { B: bInput } })
  x.c.bus.steerSubmit = (sid, text) => {
    calls.push(`${sid}:${text}`)
    if (calls.length === 1) return new Promise((_resolve, reject) => { rejectFirst = reject })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'B', useSession: f => f({ running: true }),
    useInput: f => f(bInput),
    inputActions: {
      setDraft(text) { bInput.draft = text; bInput.draftRev++ },
      captureInsertion() { return { start: bInput.draft.length, end: bInput.draft.length, draftRev: bInput.draftRev } },
      insertText() { return false },
      submit() {},
    },
  }))
  await x.r.render()
  await x.r.flush()
  rejectFirst(new Error('network'))
  await x.r.flush()
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'A', useSession: f => f({ running: true }),
    useInput: f => f(x.input), inputActions: x.actions,
  }))
  await x.r.render()
  await x.r.flush()
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const micA = globalThis.__micEngine
  micA.speechStartFn?.()
  micA.segmentFn('fresh', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(calls, ['A:old'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /fresh/)
  assert.deepEqual(x.submitted, [])
})

test('换实例缺 draftRev 后仅经订阅完成清稿重设：typed fresh 可发送', async t => {
  const x = await mount(t, {}, { running: true })
  x.c.bus.setDraftAutoSendGuard('A', 5)
  x.input.draft = ''
  delete x.input.draftRev
  x.swapLiveFacade()
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = 'old'
  x.input.draftRev = 2
  x.notifyLive()
  x.input.draft = ''
  x.input.draftRev = 3
  x.notifyLive()
  x.input.draft = 'typed'
  x.input.draftRev = 4
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), false)
  x.mic.speechStartFn?.()
  await x.finish('fresh', { force: true })
  await x.r.advance(1300)
  assert.equal([...x.steered, ...x.submitted].some((s) => /typed.*fresh/.test(s)), true)
})

test('跨会话异常回包缺目标版本：不削弱已有守卫基线', async t => {
  const calls = []
  let rejectFirst
  const bInput = { draft: 'other', attachmentIds: [], occurrences: [], draftRev: 10, phase: 'plain' }
  const x = await mount(t, {}, { running: true, extraSessions: { B: bInput } })
  x.c.bus.steerSubmit = (sid, text) => {
    calls.push(`${sid}:${text}`)
    if (calls.length === 1) return new Promise((_resolve, reject) => { rejectFirst = reject })
    return Promise.resolve(true)
  }
  x.mic.speechStartFn?.()
  await x.finish('old')
  await x.r.advance(1200)
  x.input.draft = 'old next'
  x.input.draftRev = 3
  x.c.bus.setDraftAutoSendGuard('A', 3)
  x.notifyLive()
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'B', useSession: f => f({ running: true }),
    useInput: f => f(bInput),
    inputActions: {
      setDraft(text) { bInput.draft = text; bInput.draftRev++ },
      captureInsertion() { return { start: bInput.draft.length, end: bInput.draft.length, draftRev: bInput.draftRev } },
      insertText() { return false },
      submit() {},
    },
  }))
  await x.r.render()
  await x.r.flush()
  delete x.input.draftRev
  rejectFirst(new Error('network'))
  await x.r.flush()
  x.input.draft = ''
  x.input.draftRev = 3
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = 'old next'
  x.input.draftRev = 3
  x.notifyLive()
  x.r.mount(() => x.c.MicButton({
    bus: x.c.bus, sessionId: 'A', useSession: f => f({ running: true }),
    useInput: f => f(x.input), inputActions: x.actions,
  }))
  await x.r.render()
  await x.r.flush()
  x.r.button().props.onClick({ detail: 1 })
  await x.r.flush()
  const micA = globalThis.__micEngine
  micA.speechStartFn?.()
  micA.segmentFn('fresh', { force: true })
  await x.r.render()
  await x.r.advance(1300)
  assert.deepEqual(calls, ['A:old'])
  assert.match(x.input.draft, /old/)
  assert.match(x.input.draft, /fresh/)
  assert.deepEqual(x.submitted, [])
})

test('换实例完整非空首拍查询后，订阅仍绑定新 store 并能解除守卫', async t => {
  const x = await mount(t, {}, { running: true })
  x.c.bus.setDraftAutoSendGuard('A', 5)
  x.input.draft = 'old'
  x.input.draftRev = 2
  x.swapLiveFacade()
  x.notifyLive()
  assert.equal(x.c.bus.draftAutoSendBlocked('A'), true)
  x.input.draft = ''
  x.input.draftRev = 3
  x.notifyLive()
  x.input.draft = 'typed'
  x.input.draftRev = 4
  x.notifyLive()
  x.mic.speechStartFn?.()
  await x.finish('fresh', { force: true })
  await x.r.advance(1300)
  assert.equal([...x.steered, ...x.submitted].some((s) => /typed.*fresh/.test(s)), true)
})

for (const code of ['asrCustomUnavailable', 'asrCustomSegmentLost']) {
  test(`B2 hold：${code} 终态失败后，迟到空定稿 noAutoSend 不得提交暂存稿（草稿保留）`, async t => {
    const x = await mount(t, {})
    await x.configure({ mode: 'hold' })
    x.mic.stateFn('speech')
    x.mic.hasPendingFinals = () => true
    await x.finish('第一句', { force: true })
    assert.equal(x.input.draft, '第一句', '首段应落稿并暂存为 heldDraft')
    assert.deepEqual(x.submitted, [], '第二段定稿在途时不得提交')
    // 第三段 partial 终态失败（客户端 onError 应撤销暂存提交意图）
    x.mic.errorFn(code)
    await x.r.flush()
    x.mic.holding = false
    x.mic.hasPendingFinals = () => false
    // 第二段空定稿随后到达，带 force + noAutoSend
    await x.finish('', { force: true, noAutoSend: true })
    await x.r.advance(1300)
    assert.deepEqual(x.submitted, [], `${code}: 空定稿 noAutoSend 不得提交旧稿`)
    assert.equal(x.input.draft, '第一句', `${code}: 草稿应保留`)
  })
}

test('B2 hold：无终态失败时，正常松手空定稿仍提交暂存稿（保持既有行为）', async t => {
  const x = await mount(t, {})
  await x.configure({ mode: 'hold' })
  x.mic.stateFn('speech')
  x.mic.hasPendingFinals = () => true
  await x.finish('正常松手稿', { force: true })
  assert.deepEqual(x.submitted, [], '在途期间暂存')
  x.mic.hasPendingFinals = () => false
  await x.finish('', { force: true })
  await x.r.advance(100)
  assert.deepEqual(x.submitted, ['正常松手稿'], '正常松手收尾必须提交暂存稿')
  assert.equal(x.input.draft, '', '提交后草稿清空')
})

test('B2：换图 + 第二段终态失败 + 第一段 noAutoSend 迟到落稿：先登记附件守卫，第三段不得把旧稿与新图提交', async t => {
  const x = await mount(t, { attachmentIds: ['A'] })
  x.mic.stateFn('speech')
  x.mic.partialFn('旧图')
  await x.r.render()
  x.input.attachmentIds = ['B']
  await x.r.render()
  // 第二段终态失败
  x.mic.errorFn('asrCustomSegmentLost')
  await x.r.flush()
  // 第一段带 noAutoSend 迟到落稿（此时已检测到附件 A→B）
  await x.finish('旧图的问题', { noAutoSend: true })
  assert.ok(x.input.draft.includes('旧图的问题'), '旧段文本应落稿')
  assert.deepEqual(x.input.attachmentIds, ['B'])
  // 第三段成功：必须被附件变更守卫拦住，不得把两段文字与新图 B 一起提交
  x.mic.stateFn('speech')
  await x.finish('第二段的问题')
  await x.r.advance(1300)
  assert.deepEqual(x.submitted, [], '后续新段不得把旧留稿与新附件一起提交')
  assert.ok(x.input.draft.includes('旧图的问题') && x.input.draft.includes('第二段的问题'), '草稿应保留两段文字')
  assert.deepEqual(x.input.attachmentIds, ['B'], '附件保持新图 B')
})
