// 独立的 DSH 输入契约检查。用临时 npm 环境中的真实 SessionInputShell 和 Lexical。
// 不启动应用，不读取账号，不访问模型。准备方式见 docs/qa/TEST-SYSTEM.md。
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { voiceClient } from './helpers/voice-client.mjs'
import { asrStub, micRenderer, reactStub } from './helpers/mic-renderer.mjs'

if (!process.argv[2]) throw new Error('需要传入装有 DSH 依赖的临时 npm 目录')
const root = resolve(process.argv[2])
const modules = join(root, 'node_modules')
const conversation = join(modules, '@deepseek-ai/dsh-client-ui-conversation')
const tmp = mkdtempSync(join(root, 'check-input-'))
const outfile = join(tmp, 'facade.cjs')
const require = createRequire(import.meta.url)
const { version } = require(join(conversation, 'package.json'))
/** 真实宿主输入状态同步读取入口（对齐 plugins 经 ctx.conversation.input.for + state.getSnapshot）。 */
const liveCtx = (shell) => {
  const scopes = new Map()
  const facade = {
    state: {
      getSnapshot: () => shell.snapshot,
      subscribe: (fn) => shell.state.subscribe(fn),
    },
    setDraft(text) {
      shell.actions.setDraft(text)
    },
  }
  return {
    sessions: {
      scope: (sid) => {
        if (sid !== 'A') return undefined
        if (!scopes.has(sid)) scopes.set(sid, { shell })
        return scopes.get(sid)
      },
    },
    get: (name) => name === 'conversation'
      ? { input: { for: () => facade } }
      : undefined,
  }
}
try {
  await build({
    entryPoints: [join(conversation, 'src/client/input/facade.ts')],
    bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', outfile,
    external: ['lexical', '@lexical/*'],
    loader: { '.css': 'empty' },
    plugins: [{
      name: 'headless-ui',
      setup(b) {
        b.onResolve({ filter: /^@deepseek-ai\/dsh-client-ui-primitives(\/client)?$/ }, () => ({ path: 'ui', namespace: 'ui' }))
        // 仅替代不会在无界面模式中渲染的视觉组件。保留引用的真实序列化。
        b.onLoad({ filter: /.*/, namespace: 'ui' }, () => ({
          resolveDir: modules,
          contents: `
            export { formatQuoteText } from './@deepseek-ai/dsh-client-ui-primitives/src/client/markdown/quote-text.ts'
            export const QuotePreview = () => null, ReferenceIconRegular = () => null
            export const focusWithoutRing = () => {}, isMobileDevice = () => false
          `,
        }))
      },
    }],
  })
  const { SessionInputShell } = require(outfile)
  for (const kind of ['quote', 'attachment', 'both', 'force', 'edit']) {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    const quote = kind !== 'attachment'
    const ids = kind === 'quote' ? [] : ['photo']
    a.setDraft('前文')
    if (quote) assert.equal(a.insertQuote('引用内容'), true)
    if (ids.length) assert.equal(a.addAttachments(ids), true)
    const before = shell.snapshot.draft
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.partialFn('临时')
      await r.render()
      assert.equal(shell.snapshot.draft, before)
      if (quote) assert.equal(shell.draftSnapshot.quotes.length, 1)
      mic.segmentFn('定稿', { force: kind === 'force' })
      await r.render()
      if (kind !== 'force') {
        assert.deepEqual(sent, [])
        assert.equal(shell.snapshot.draft, before + '定稿')
        if (quote) assert.equal(shell.draftSnapshot.quotes.length, 1)
      }
      if (kind === 'edit') assert.equal(a.insertText('修改', a.captureInsertion()), true)
      await r.render()
      await r.advance(1200)
      const text = quote ? '前文\n\n> 引用内容\n\n定稿' : '前文定稿'
      assert.deepEqual(sent, kind === 'edit' ? [] : [{ text, ids }])
      assert.equal(shell.snapshot.draft, kind === 'edit' ? before + '定稿修改' : '')
      console.log('✓ DSH', version, kind)
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 真实输入层复现：临时转写已 setDraft 上屏后，用户才插入引用。revision 已变化，
  // 无法证明临时尾前缀仍由插件持有：保留原稿与引用芯片，定稿进入找回。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('before')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.partialFn('临时')
      await r.render()
      assert.equal(shell.snapshot.draft, 'before 临时')
      assert.equal(a.insertQuote('引用内容'), true)
      await r.render()
      assert.equal(shell.snapshot.draft, 'before 临时> 引用内容 ')
      mic.segmentFn('定稿')
      await r.render()
      // revision 已因宿主插入引用而前进：无法证明临时尾前缀仍由插件持有，保留原稿交找回。
      assert.equal(shell.snapshot.draft, 'before 临时> 引用内容 ')
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.match(r.text(), /定稿/)
      await r.advance(1200)
      assert.deepEqual(sent, [])
      console.log('✓ DSH', version, 'midquote')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 真实输入层空草稿边界：输入框只有图片附件、没有任何文本时，定稿仍须经 insertText
  // 进入编辑器并可自动发送；只附加图片不应让 captureInsertion/insertText 映射失败。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    assert.equal(a.addAttachments(['photo']), true)
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.partialFn('临时')
      await r.render()
      assert.equal(shell.snapshot.draft, '')
      mic.segmentFn('定稿')
      await r.render()
      assert.equal(shell.snapshot.draft, '定稿')
      assert.deepEqual(shell.snapshot.attachmentIds, ['photo'])
      await r.advance(1200)
      assert.deepEqual(sent, [{ text: '定稿', ids: ['photo'] }])
      assert.equal(shell.snapshot.draft, '')
      console.log('✓ DSH', version, 'empty-attachment')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 真实输入层结构坐标：前缀 AB 在临时转写上屏后被换成引用芯片（剪贴板文本仍为 AB），
  // 再加引用与图片。临时尾的纯文本下标不再等于宿主编辑器坐标，必须交找回而不能删芯片。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('AB')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.partialFn('par')
      await r.render()
      assert.equal(shell.snapshot.draft, 'AB par')
      shell.setDraft({
        text: 'AB par',
        references: [{ source: 'reference', ref: 'AB', offset: 0, length: 2, label: 'AB', clipboardText: 'AB' }],
      })
      assert.equal(a.insertQuote('quoted'), true)
      assert.equal(a.addAttachments(['photo']), true)
      await r.render()
      const before = shell.snapshot.draft
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.equal(shell.snapshot.occurrences.length, 1)
      mic.segmentFn('final')
      await r.render()
      assert.equal(shell.snapshot.draft, before)
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.equal(shell.snapshot.occurrences.length, 1)
      assert.deepEqual(shell.snapshot.attachmentIds, ['photo'])
      assert.deepEqual(sent, [])
      assert.match(r.text(), /final/)
      await r.advance(1200)
      assert.deepEqual(sent, [])
      console.log('✓ DSH', version, 'structural-coordinate')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 真实输入层旧渲染快照：宿主在 React 重渲染之前插入引用与图片，插件必须用
  // 宿主实时快照识别保护态；revision 变化后不再原位替尾，保留原稿与引用/图片并找回。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('AB')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.partialFn('par')
      await r.render()
      assert.equal(shell.snapshot.draft, 'AB par')
      // 刻意不调用 r.render()：插件仍持有旧的渲染快照。
      assert.equal(a.insertQuote('quoted'), true)
      assert.equal(a.addAttachments(['photo']), true)
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      mic.segmentFn('final')
      await r.render()
      assert.equal(shell.snapshot.draft, 'AB par> quoted ')
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.deepEqual(shell.snapshot.attachmentIds, ['photo'])
      assert.deepEqual(sent, [])
      assert.match(r.text(), /final/)
      await r.advance(1200)
      assert.deepEqual(sent, [])
      console.log('✓ DSH', version, 'stale-render')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 无临时尾的旧渲染快照：宿主刚加引用与图片、尚未重渲染就交付定稿，仍须用
  // 宿主实时 insertText 写入并保留引用；只取消自动发送，不能走整稿 setDraft。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('AB')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      assert.equal(a.insertQuote('quoted'), true)
      assert.equal(a.addAttachments(['photo']), true)
      mic.segmentFn('final')
      await r.render()
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.equal(shell.snapshot.attachmentIds.length, 1)
      assert.match(shell.snapshot.draft, /final/)
      assert.deepEqual(sent, [])
      await r.advance(1200)
      assert.deepEqual(sent, [])
      console.log('✓ DSH', version, 'stale-render-no-tail')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 真实输入层错发回归：图 A 下首段换图留稿；重叠的第二段在排空后不能把
  // “第一句+第二句”连同新图 B 一起自动提交。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    assert.equal(a.addAttachments(['A']), true)
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      const setState = s => { mic.state = s; mic.stateFn(s) }
      setState('speech')
      setState('transcribing')
      mic.hasPendingFinals = () => true
      setState('speech')
      a.removeAttachment('A')
      a.addAttachments(['B'])
      await r.render()
      setState('speech')
      mic.hasPendingFinals = () => false
      mic.segmentFn('第一句')
      await r.render()
      assert.deepEqual(sent, [])
      assert.equal(shell.snapshot.draft, '第一句')
      mic.partialFn('第二')
      setState('transcribing')
      setState('listening')
      mic.segmentFn('第二句')
      await r.render()
      await r.advance(1400)
      assert.deepEqual(sent, [], '附件变化后的整份草稿不能被后续段自动提交')
      assert.equal(shell.snapshot.draft, '第一句第二句')
      assert.deepEqual(shell.snapshot.attachmentIds, ['B'])
      console.log('✓ DSH', version, 'attachment-guard')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 实时输入保护：宿主加引用/图片后、插件重渲染前来了 partial；partial 必须跳过
  // 整稿回填，不能把刚加的引用洗掉。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('AB')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      // 不先 r.render()：宿主实时状态已带引用与图片，React 仍是旧快照。
      assert.equal(a.insertQuote('quoted'), true)
      assert.equal(a.addAttachments(['photo']), true)
      const before = shell.snapshot.draft
      mic.partialFn('par')
      await r.render()
      assert.equal(shell.snapshot.draft, before)
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.deepEqual(shell.snapshot.attachmentIds, ['photo'])
      assert.deepEqual(sent, [])
      console.log('✓ DSH', version, 'partial-live-quote')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 实时输入保护：引用/图片写入后、无重渲染连续两段定稿；第二段必须基于最新
  // 宿主草稿/结构继续 insertText，不能拿旧 draftRef 整稿覆盖第一段和引用。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('AB')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      assert.equal(a.insertQuote('quoted'), true)
      assert.equal(a.addAttachments(['photo']), true)
      mic.segmentFn('第一段')
      mic.segmentFn('第二段')
      await r.render()
      await r.advance(1400)
      assert.deepEqual(sent, [])
      assert.match(shell.snapshot.draft, /第一段/)
      assert.match(shell.snapshot.draft, /第二段/)
      assert.match(shell.snapshot.draft, /quoted/)
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      assert.deepEqual(shell.snapshot.attachmentIds, ['photo'])
      console.log('✓ DSH', version, 'double-final-live')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 1200ms 自动发送窗口内换图：当次取消发送并把草稿记入会话守卫，后句强制定稿也不能带走。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    assert.equal(a.addAttachments(['A']), true)
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      mic.segmentFn('first')
      await r.render()
      a.removeAttachment('A')
      assert.equal(a.addAttachments(['B']), true)
      await r.advance(1400)
      assert.deepEqual(sent, [], '窗口内换图后当次不能发送')
      assert.equal(shell.snapshot.draft, 'first')

      mic.speechStartFn?.()
      mic.segmentFn('second', { force: true })
      await r.render()
      await r.advance(1400)
      assert.deepEqual(sent, [], '换图后的下一段也不能把旧稿连同新图发出')
      assert.match(shell.snapshot.draft, /first/)
      assert.match(shell.snapshot.draft, /second/)
      assert.deepEqual(shell.snapshot.attachmentIds, ['B'])
      console.log('✓ DSH', version, 'window-attachment-guard')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 临时尾被用户改写后，下一拍 partial 不得覆盖旧证据；定稿必须走找回并保留用户文字。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    a.setDraft('base')
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      mic.partialFn('par')
      await r.render()
      assert.equal(shell.snapshot.draft, 'base par')
      a.setDraft('base parx')
      mic.partialFn('partial')
      await r.render()
      assert.equal(shell.snapshot.draft, 'base parx', '失效的临时尾证据不得被下一拍 partial 覆盖')
      mic.segmentFn('final', { force: true })
      await r.render()
      await r.advance(1400)
      assert.deepEqual(sent, [])
      assert.equal(shell.snapshot.draft, 'base parx')
      assert.match(r.text(), /final/)
      console.log('✓ DSH', version, 'partial-evidence')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 1200ms 窗口内换图并在守卫建立前卸载重挂：候选追踪仍须拦住下一段强制定稿。
  {
    const sent = []
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        sent.push({ text, ids })
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    assert.equal(a.addAttachments(['A']), true)
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    try {
      const renderMic = () => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: false }), useInput: f => f(shell.snapshot),
      })
      await r.mount(renderMic)
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      mic.segmentFn('first')
      await r.render()
      a.removeAttachment('A')
      assert.equal(a.addAttachments(['B']), true)
      // 守卫尚未建立，组件卸载重挂后再强制定稿。
      r.unmount()
      await r.mount(renderMic)
      await r.render()
      await r.flush()
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic2 = globalThis.__micEngine
      assert.notEqual(mic2, mic, '重挂必须换新引擎')
      mic2.speechStartFn?.()
      mic2.segmentFn('second', { force: true })
      await r.render()
      await r.advance(1400)
      assert.deepEqual(sent, [], '重挂后的强制定稿不能把旧稿和新图一起发出')
      assert.match(shell.snapshot.draft, /first/)
      assert.match(shell.snapshot.draft, /second/)
      assert.deepEqual(shell.snapshot.attachmentIds, ['B'])
      console.log('✓ DSH', version, 'window-remount-guard')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }

  // 纯文本曾上屏临时尾后，替尾仍须按纯文本分流走 steer，而不是跳过直达提交。
  {
    const shell = new SessionInputShell({
      actx: {},
      commandAttachments: { serialize: async () => [], release() {} },
      defaultSink: async (text, ids) => {
        return { kind: 'success' }
      },
    })
    const a = shell.actions
    const r = micRenderer()
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx: liveCtx(shell) })
    const baseFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => String(url).endsWith('/config')
      ? { ok: true, json: async () => ({ mode: 'toggle', autoSend: true, llmCorrect: false }) }
      : baseFetch(url, options)
    const steerCalls = []
    c.bus.steerSubmit = async (_sid, text) => {
      steerCalls.push(text)
      return true
    }
    try {
      await r.mount(() => c.MicButton({
        bus: c.bus, sessionId: 'A', inputActions: a,
        useSession: f => f({ running: true }), useInput: f => f(shell.snapshot),
      }))
      r.button().props.onClick({ detail: 1 })
      await r.flush()
      const mic = globalThis.__micEngine
      mic.speechStartFn?.()
      mic.partialFn('par')
      await r.render()
      assert.equal(shell.snapshot.draft, 'par')
      mic.segmentFn('final', { force: true })
      await r.render()
      await r.advance(1400)
      assert.deepEqual(steerCalls, ['final'])
      assert.equal(shell.snapshot.draft, '')
      console.log('✓ DSH', version, 'partial-pure-steer')
    } finally {
      r.close()
      c.close()
      delete globalThis.__micEngine
      shell.dispose()
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
