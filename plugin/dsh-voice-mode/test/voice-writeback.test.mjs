// 真实 MicButton + 宿主公开的 InputState/InputActions 形状。draft 是剪贴板文本，
// captureInsertion 使用编辑器坐标（引用芯片只占 1 位）；submit 读取编辑器而不接受文本参数。
import assert from 'node:assert/strict'
import test from 'node:test'
import { voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub, asrStub } from './helpers/mic-renderer.mjs'

async function mount(t, state = {}, options = {}) {
  const r = micRenderer()
  const asr = asrStub.replace('const e={', 'const e={options,mode:options.mode,setMode(v){this.mode=v},')
  const c = await voiceClient({ react: reactStub, 'asr.ts': asr })
  const input = { draft: '', attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain', ...state }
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
  return { c, r, input, actions, mic, submitted, inserted, replaced, steered, corrections,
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

test('临时转写已上屏时再加入引用，原位替换为定稿且不重复临时稿', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  x.input.draft += '> 引用 '
  x.input.draftRev++
  await x.r.render()
  await x.finish('final')
  await x.r.advance(1200)
  assert.deepEqual(x.submitted, ['before final> 引用 '])
  assert.equal(x.input.draft, '')
  assert.doesNotMatch(x.submitted[0], /\bpar\b/)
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

test('临时转写已上屏后加入引用，空定稿也必须撤掉临时尾', async t => {
  const x = await mount(t, { draft: 'before' })
  x.mic.partialFn('par')
  await x.r.render()
  x.input.draft += '> 引用 '
  x.input.draftRev++
  await x.r.render()
  await x.finish('', { force: true })
  assert.equal(x.input.draft, 'before> 引用 ')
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
