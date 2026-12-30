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
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub })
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

  // 真实输入层复现：临时转写已 setDraft 上屏后，用户才插入引用。临时尾必须原位替换为
  // 定稿，不能留下半句，也不能整稿 setDraft 洗掉引用芯片。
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
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub })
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
      assert.equal(shell.snapshot.draft, 'before 定稿> 引用内容 ')
      assert.equal(shell.draftSnapshot.quotes.length, 1)
      await r.advance(1200)
      assert.deepEqual(sent, [{ text: 'before 定稿\n\n> 引用内容', ids: [] }])
      assert.equal(shell.snapshot.draft, '')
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
    const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub })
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
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
