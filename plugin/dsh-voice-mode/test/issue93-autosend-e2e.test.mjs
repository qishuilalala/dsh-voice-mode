/**
 * Issue #93 行为回归：真实 MicButton 自动发送链路 + 受控引擎事件/假时钟。
 *
 * 覆盖两条会把「已定稿文本」永久留在草稿里的客户端守卫：
 *  1) scheduleAutoSend 到点后因 eng.state === 'speech' 直接 return（噪声/回声导致）；
 *  2) llmCorrect 纠错完成后因 engineRef.state === 'speech' 丢弃提交（同一根因的另一半）。
 * 另锁：holding 时仍不得发送（真实按住的边界不能被放大）。
 *
 * 不变量：真 client.tsx/MicButton + 假引擎事件 + 假时钟；只读 src/。
 */
import assert from 'node:assert/strict'
import { liveInputCtx, voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub, asrStub } from './helpers/mic-renderer.mjs'

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}

async function withMic({ fetchOverride, bootConfig } = {}) {
  const r = micRenderer()
  let draft = ''
  const live = { get draft() { return draft }, attachmentIds: [], occurrences: [], draftRev: 1, phase: 'plain' }
  const { ctx } = liveInputCtx(() => live)
  const c = await voiceClient({ react: reactStub, 'asr.ts': asrStub }, { ctx })
  const baseFetch = globalThis.fetch
  if (fetchOverride) globalThis.fetch = fetchOverride
  const submitted = []
  const props = {
    bus: c.bus,
    sessionId: 'A',
    useSession: (fn) => fn({ running: false }),
    useInput: (fn) => fn({ draft, phase: 'idle' }),
    inputActions: {
      setDraft(v) {
        draft = v
      },
      submit() {
        submitted.push(draft)
        draft = ''
      },
    },
  }
  await r.mount(() => c.MicButton(props))
  r.button().props.onClick({ detail: 1 })
  await r.flush()
  const mic = globalThis.__micEngine
  assert.ok(mic, 'MicButton did not create ASR engine')
  return {
    r,
    c,
    mic,
    get draft() {
      return draft
    },
    submitted,
    async enter(text) {
      mic.state = 'speech'
      mic.segmentFn(text, {})
      await r.flush()
      await r.render()
      await r.flush()
    },
    close() {
      globalThis.fetch = baseFetch
      r.close()
      c.close()
      delete globalThis.__micEngine
    },
  }
}

async function basicFetch(url, init) {
  const s = String(url)
  if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: false }) }
  if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
  return new Response(JSON.stringify({}), { status: 200 })
}

await t('Issue #93：定稿后 1.2s 引擎仍 state=speech，也必须自动提交（旧实现直接 return）', async () => {
  const x = await withMic({
    fetchOverride: async (url, init) => {
      const s = String(url)
      if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: false }) }
      if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
      return new Response(JSON.stringify({}), { status: 200 })
    },
  })
  try {
    await x.enter('底噪测试文本')
    assert.equal(x.draft, '底噪测试文本', '定稿应先写入草稿')
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 1, `state=speech 时到点必须提交（实际提交 ${x.submitted.length} 次）`)
    assert.equal(x.submitted[0], '底噪测试文本')
  } finally {
    x.close()
  }
})

await t('Issue #93：llmCorrect 纠错 RTT 内状态变成 speech，纠错完成仍必须提交（旧实现直接 return）', async () => {
  let resolveCorrect
  const correctResult = new Promise((resolve) => {
    resolveCorrect = resolve
  })
  let correctRequested = false
  const x = await withMic({
    fetchOverride: async (url, init) => {
      const s = String(url)
      if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: true }) }
      if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
      if (s.endsWith('/voice-mode/correct')) {
        correctRequested = true
        return { ok: true, json: async () => ({ text: await correctResult }) }
      }
      return new Response(JSON.stringify({}), { status: 200 })
    },
  })
  try {
    await x.enter('纠错前的文本')
    assert.equal(x.draft, '纠错前的文本')
    await x.r.advance(1200)
    for (let i = 0; i < 4; i++) await Promise.resolve()
    assert.equal(correctRequested, true, '到点应发起 /correct 请求')
    x.mic.state = 'speech' // 纠错等待期间引擎因底噪进入 speech
    resolveCorrect('纠错后的文本')
    for (let i = 0; i < 8; i++) await Promise.resolve()
    await x.r.flush()
    assert.equal(x.submitted.length, 1, `纠错完成时 speech 不得吞掉提交（实际提交 ${x.submitted.length} 次）`)
    assert.equal(x.submitted[0], '纠错后的文本')
  } finally {
    x.close()
  }
})

await t('边界保持：到点时引擎 holding（真实按住）仍不得自动提交', async () => {
  const x = await withMic({
    fetchOverride: async (url, init) => {
      const s = String(url)
      if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: false }) }
      if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
      return new Response(JSON.stringify({}), { status: 200 })
    },
  })
  try {
    await x.enter('按住中文本')
    x.mic.holding = true
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 0, 'holding 时不得自动提交')
  } finally {
    x.close()
  }
})

await t('边界保持：计时窗内真的继续说话（onPartial 新文本）仍取消旧计时，只发合并后的定稿', async () => {
  const x = await withMic({
    fetchOverride: async (url, init) => {
      const s = String(url)
      if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: false }) }
      if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
      return new Response(JSON.stringify({}), { status: 200 })
    },
  })
  try {
    await x.enter('第一段')
    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('第二段')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    assert.equal(x.draft, '第一段 第二段')
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 0, '新 partial 取消旧计时，不得把半成品/旧文本先发出')

    x.mic.state = 'listening'
    x.mic.stateFn('listening') // 真实引擎在 onSegment 之前先 restoreState(listening)
    x.mic.segmentFn('第二段', {})
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    assert.equal(x.draft, '第一段 第二段', '定稿必须替换 live partial，不能重复追加')
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 1)
    assert.equal(x.submitted[0], '第一段 第二段', '应发送两段累积后的完整文本')
  } finally {
    x.close()
  }
})


await t('Issue #93：旧定稿被新开口取消后，新段空定稿/弃段结束 → 恢复自动发送', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  try {
    await x.enter('第一段')
    x.mic.state = 'speech'
    x.mic.stateFn('speech') // 新段开口：取消旧计时，保留 pending
    x.mic.state = 'listening'
    x.mic.stateFn('listening') // 短噪声弃段/空定稿结束：没有 onSegment
    await x.r.advance(1300)
    assert.equal(x.submitted.length, 1, 'pending 应在新段结束后恢复发送（实际 0 次→草稿永久滞留）')
    assert.equal(x.submitted[0], '第一段')
  } finally {
    x.close()
  }
})

await t('Issue #93：空 partial 也证明新段在跑 → 取消计时，新段结束后恢复旧定稿', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  try {
    await x.enter('第一段')
    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('') // 刚起口未解出字
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 0, '空 partial 期间不得把旧定稿提前发出')
    x.mic.state = 'listening'
    x.mic.stateFn('listening')
    await x.r.advance(1300)
    assert.equal(x.submitted.length, 1)
    assert.equal(x.submitted[0], '第一段')
  } finally {
    x.close()
  }
})

await t('Issue #93：新段留下 live partial 后空定稿 → 剥掉幽灵尾并恢复旧定稿发送', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  try {
    await x.enter('第一段')
    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('第二段')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    assert.equal(x.draft, '第一段 第二段')
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 0, 'live partial 存在时旧计时已取消')
    x.mic.state = 'listening'
    x.mic.stateFn('listening') // 空定稿：无 onSegment，仅 restoreState
    await x.r.advance(1300)
    assert.equal(x.submitted.length, 1)
    assert.equal(x.submitted[0], '第一段', '幽灵 partial 尾不得随旧快照一起发出')
  } finally {
    x.close()
  }
})


await t('Issue #93：客户端默认向引擎传 noiseSuppression=true（/config 响应缺该字段也默认开）', async () => {
  const r = micRenderer()
  const recording = asrStub.replace(
    'export function createAsrEngine(options) {',
    'export function createAsrEngine(options) {\n  globalThis.__asrOptions = options',
  )
  assert.notEqual(recording, asrStub, 'asrStub 文本形态变化，替换失败')
  const c = await voiceClient({ react: reactStub, 'asr.ts': recording })
  let draft = ''
  try {
    await r.mount(() =>
      c.MicButton({
        bus: c.bus,
        sessionId: 'A',
        useSession: (fn) => fn({ running: false }),
        useInput: (fn) => fn({ draft, phase: 'idle' }),
        inputActions: {
          setDraft(v) {
            draft = v
          },
          submit() {},
        },
      }),
    )
    r.button().props.onClick({ detail: 1 })
    await r.flush()
    assert.equal(globalThis.__asrOptions?.noiseSuppression, true, '客户端默认未把 noiseSuppression=true 传给 ASR 引擎')
  } finally {
    r.close()
    c.close()
    delete globalThis.__asrOptions
    delete globalThis.__micEngine
  }
})


await t('边界保持：没有 pending 时，空定稿/弃段也不得把 live partial 幽灵留在草稿', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  try {
    await x.enter('第一段')
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 1, '前置：第一段应自动发送')
    await x.r.render() // 同步宿主清空草稿后的 draftRef
    await x.r.flush()

    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('幽灵')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    assert.equal(x.draft, '幽灵')

    x.mic.state = 'listening'
    x.mic.stateFn('listening') // 空定稿/弃段：没有 onSegment，也没有 pending
    await x.r.advance(1)
    await x.r.flush()
    assert.equal(x.draft, '', 'live partial 尾必须被剥离，不能留成已定稿文本')
    assert.equal(x.submitted.length, 1, '不得重复发送已发送的定稿')
  } finally {
    x.close()
  }
})


await t('Issue #93：纠错 RTT 内新 partial 使草稿改写 → 跳过旧提交；新段空定稿后剥离并恢复旧定稿（重跑纠错）', async () => {
  let resolveCorrect
  const correctResult = new Promise((resolve) => {
    resolveCorrect = resolve
  })
  let correctCalls = 0
  const x = await withMic({
    fetchOverride: async (url, init) => {
      const s = String(url)
      if (s.endsWith('/voice-mode/config')) return { ok: true, json: async () => ({ autoSend: true, mode: 'toggle', llmCorrect: true }) }
      if (s.endsWith('/voice-mode/toggle')) return { ok: true, json: async () => ({ active: 'A' }) }
      if (s.endsWith('/voice-mode/correct')) {
        correctCalls++
        if (correctCalls === 1) return { ok: true, json: async () => ({ text: await correctResult }) }
        return { ok: true, json: async () => ({ text: '纠错前' }) }
      }
      return new Response(JSON.stringify({}), { status: 200 })
    },
  })
  try {
    await x.enter('纠错前')
    await x.r.advance(1200)
    for (let i = 0; i < 4; i++) await Promise.resolve()
    assert.equal(correctCalls, 1, '应发起第一次纠错')

    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('新句')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    assert.equal(x.draft, '纠错前 新句')

    resolveCorrect('纠错后的旧文本')
    for (let i = 0; i < 8; i++) await Promise.resolve()
    await x.r.flush()
    assert.equal(x.submitted.length, 0, '草稿已被 live partial 改写，纠错结果不得覆盖/提交')

    x.mic.state = 'listening'
    x.mic.stateFn('listening') // 新段空定稿：无 onSegment
    await x.r.advance(1300)
    for (let i = 0; i < 8; i++) await Promise.resolve()
    await x.r.flush()
    assert.equal(x.submitted.length, 1, '清理幽灵 partial 后应恢复旧定稿并重新纠错提交')
    assert.equal(x.submitted[0], '纠错前')
    assert.ok(correctCalls >= 2, '恢复后应重新执行纠错（不绕过 llmCorrect）')
  } finally {
    x.close()
  }
})

await t('Issue #93：保序定稿队列未清空时不得恢复旧 pending（并发定稿只发一条合并消息）', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  try {
    await x.enter('第一段')
    x.mic.hasPendingFinals = () => true

    // C（第二段）进入定稿在途；B（第三段）随后开始并先定稿返回。
    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('第二段')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    x.mic.state = 'transcribing'
    x.mic.stateFn('transcribing')

    x.mic.state = 'speech'
    x.mic.stateFn('speech')
    x.mic.partialFn('第三段')
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    x.mic.state = 'transcribing'
    x.mic.stateFn('transcribing')

    // B 的保序队列仍在等 C：listen 状态先到，但 pendingFinals 非空，不得恢复旧 pending。
    x.mic.state = 'listening'
    x.mic.stateFn('listening')
    await x.r.advance(1)
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 0, '保序队列未清空时提前恢复了旧 pending')

    // C 到达后按序发射 C、B；合并后的整句只能发送一次，且不得重复包含旧文本。
    x.mic.hasPendingFinals = () => false
    x.mic.segmentFn('第二段', {})
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    x.mic.segmentFn('第三段', {})
    await x.r.flush()
    await x.r.render()
    await x.r.flush()
    await x.r.advance(1200)
    assert.equal(x.submitted.length, 1, `并发定稿应只发送一次（实际 ${JSON.stringify(x.submitted)}）`)
    assert.equal(x.submitted[0], '第一段 第二段 第三段')
  } finally {
    x.close()
  }
})

await t('抢话末字迟到，短噪声在发送前后开段又弃段，整句只发送一次', async () => {
  const x = await withMic({ fetchOverride: basicFetch })
  const state = value => {
    x.mic.state = value
    x.mic.stateFn(value)
  }
  try {
    state('speech')
    x.mic.partialFn('等一')
    await x.r.render()
    assert.equal(x.draft, '等一')
    state('transcribing')
    await x.r.advance(1300)
    assert.deepEqual(x.submitted, [], '末字未落定前不能发半句')
    state('listening')
    x.mic.segmentFn('等一下', {})
    await x.r.render()
    assert.equal(x.draft, '等一下')
    await x.r.advance(1199)
    state('speech')
    x.mic.partialFn('')
    await x.r.advance(180)
    assert.deepEqual(x.submitted, [], '新段必须撤销上一轮计时')
    state('listening')
    await x.r.advance(1201)
    assert.deepEqual(x.submitted, ['等一下'])
    await x.r.render() // 宿主清空草稿，覆盖提交重试窗口
    state('speech')
    x.mic.partialFn('')
    state('listening')
    await x.r.advance(5000)
    assert.equal(x.draft, '')
    assert.deepEqual(x.submitted, ['等一下'], '弃段不得让已发出的整句再次入队')
  } finally {
    x.close()
  }
})

console.log(`\nissue93-autosend-e2e：${passed} 项通过`)
