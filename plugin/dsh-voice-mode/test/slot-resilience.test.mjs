/**
 * Issue #83 回归：dsh 0.3.0-rc.1 桌面版的槽位冲突不得让麦克风整组消失。
 *
 * 真机缺陷（#83）：内置实验性语音输入以 priority 0 占用 single 槽
 * `conversation.input.activity`；插件同样默认 priority 0 注册 → 宿主 SlotCore 同步抛
 * `single slot ... already has a registration at priority 0`。该异常沿插件 apply 冒泡，
 * 导致**后面**的 `conversation.input.right` / `dock` / `overlay` / 设置各槽全部不再注册，
 * 用户看到一个麦克风都没有，顶部还挂同步失败红条。
 *
 * 本测试用与 dsh 0.3.0-rc.1 `SlotCore.register` 同语义的内存注册表（single/list/keyed
 * 同优先级冲突即抛错、按 priority 升序排序、`entriesOfSlot()[0]` 即渲染胜者）跑真实
 * client.tsx 产物，锁定三件事：
 *  ① 有内置占用时 apply 不抛错，activity 以显式更低 priority 成为渲染胜者；
 *  ② 任一槽位注册抛错被隔离——后续槽位（尤其设置面）仍然注册；
 *  ③ 源码形态：不存在裸 `ctx.slots.inject(`，全部走 `injectSlot()`。
 *
 * 运行：node test/slot-resilience.test.mjs
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-slot-'))
// 断言失败也必须回收临时目录（原实现只在末尾 rmSync，失败会泄漏 /tmp/dsh-vm-slot-*）。
process.on('exit', () => {
  try {
    rmSync(tmp, { recursive: true, force: true })
  } catch {
    // ignore
  }
})

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log('  ✓ ' + name)
}

// --------------------------------------------------------------------------
// 浏览器全局 stub（与 echo-tail.test.mjs 同模式：只挡 client.tsx 的浏览器依赖）
// --------------------------------------------------------------------------
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = { origin: 'http://127.0.0.1:0' }
const windowEvents = new Map()
globalThis.window = {
  addEventListener(k, fn) {
    if (!windowEvents.has(k)) windowEvents.set(k, new Set())
    windowEvents.get(k).add(fn)
  },
  removeEventListener(k, fn) {
    windowEvents.get(k)?.delete(fn)
  },
  getSelection: () => null,
}
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) })
// createAudioEngine 构造时会 new Audio()（<audio> 降级路径），浏览器全局必须存在。
globalThis.Audio = class {
  constructor() {
    this.paused = true
  }
  async play() {
    this.paused = false
    this.onplaying?.()
  }
  pause() {
    this.paused = true
  }
  removeAttribute() {}
  load() {}
}
// createVoiceBus 在 apply 时建立 SSE 订阅（浏览器 EventSource）；测试只关心注册面，用空壳。
globalThis.EventSource = class {
  constructor() {
    this.listeners = new Map()
  }
  addEventListener(k, fn) {
    this.listeners.set(k, fn)
  }
  close() {}
}

const reactStub = join(tmp, 'react-stub.mjs')
writeFileSync(
  reactStub,
  `
export const useEffect = () => {}
export const useRef = () => ({ current: null })
export const useState = () => [null, () => {}]
export const createElement = (Comp, props) => ({ Comp, props })
export const Fragment = 'fragment'
export const createContext = () => ({ Provider: () => null, Consumer: () => null })
export const memo = (x) => x
export const forwardRef = (x) => x
export default { useEffect, useRef, useState, createElement, Fragment, createContext, memo, forwardRef }
`,
)
const asrStub = join(tmp, 'asr-stub.mjs')
writeFileSync(
  asrStub,
  `
export function createAsrEngine() {
  return {
    state: 'idle', start: async () => {}, stop: async () => {}, forceSend: () => {},
    beginHeld: () => {}, endHeld: () => {}, holding: false,
    aboveEchoFloor: () => false, echoLevels: () => ({ floorRms: 0, residualRms: 0, peakRms: 0 }),
    discardSegment: async () => {},
    onSegment: () => () => {}, onPartial: () => () => {}, onState: () => () => {},
    onError: () => () => {}, onNotice: () => () => {}, onLevel: () => () => {}, onTelemetry: () => () => {},
  }
}
`,
)
const aecStub = join(tmp, 'aec-stub.mjs')
writeFileSync(
  aecStub,
  `
export class NlmsAec {
  constructor() {}
  process(mic) { return mic }
  windowAt(_t, n) { return new Float32Array(n) }
  setFrozen() {}
}
export function estimateBulkDelay() { return 0 }
`,
)
const resampleStub = join(tmp, 'resample-stub.mjs')
writeFileSync(resampleStub, 'export function resampleLinear(s) { return s }')
const fixtureStub = join(tmp, 'fixture-stub.mjs')
writeFileSync(
  fixtureStub,
  'export const fixtureRecorder = { isActive: false, begin() {}, mark() {}, noteDetect() {}, save() {}, noteIsSpeech() {} }',
)
const settingsFormStub = join(tmp, 'settings-form-stub.mjs')
writeFileSync(settingsFormStub, 'export const VoiceSettingsCard = () => null')
const i18nStub = join(tmp, 'i18n-stub.mjs')
writeFileSync(
  i18nStub,
  `
export const t = (k) => k
export const tr = (k) => k
export const useT = () => ({ t: (k) => k, tr: (k) => k })
export const locale = () => 'zh'
export const setLocale = () => {}
export const FIELD_LABELS = {}
export const DESC_LABELS = {}
export const STATE_LABELS = {}
export const SECTION_LABELS = {}
export const useLang = () => 'zh'
export const bindLocale = () => () => {}
export const activeLocale = () => 'zh'
export const lang = () => 'zh'
export const errorText = (_b, k) => k
`,
)

const clientBundle = join(tmp, 'client.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'client.tsx')],
  outfile: clientBundle,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  external: ['sherpa-onnx'],
  define: {
    __BUILD_TAG__: JSON.stringify('test-slot-resilience'),
    __AUDIO_WORKLET__: JSON.stringify('// stub worklet source for test'),
  },
  alias: { react: reactStub },
  plugins: [
    {
      name: 'stub-client-deps',
      setup(b) {
        const map = {
          '\\./asr\\.ts$': asrStub,
          '\\./aec\\.ts$': aecStub,
          '\\./resample\\.ts$': resampleStub,
          '\\./fixture-recorder\\.ts$': fixtureStub,
          '\\./settings-form\\.tsx$': settingsFormStub,
          '\\./i18n\\.ts$': i18nStub,
          '\\./error-text\\.ts$': i18nStub,
        }
        b.onResolve({ filter: /\.\.?\/(asr|aec|resample|fixture-recorder|i18n|error-text)\.ts$/ }, (args) => {
          for (const [pat, target] of Object.entries(map)) {
            if (new RegExp(pat).test(args.path)) return { path: target }
          }
        })
        b.onResolve({ filter: /\.\.?\/(settings-form)\.tsx$/ }, () => ({ path: settingsFormStub }))
      },
    },
  ],
  logLevel: 'silent',
})

const clientMod = await import(pathToFileURL(clientBundle).href)
assert.equal(typeof clientMod.apply, 'function', 'client bundle 未导出 apply')

// --------------------------------------------------------------------------
// 与 dsh 0.3.0-rc.1 SlotCore.register 同语义的最小注册表
// （冲突文案与判定逐条对齐 lib/client.js：single/list/keyed 同 priority 即抛；
//   entries 按 priority 升序；渲染取 entriesOfSlot()[0]）
// --------------------------------------------------------------------------
function createSlotCore() {
  const kinds = new Map()
  const entries = new Map()
  const pending = []
  const core = {
    declare(name, kind) {
      kinds.set(name, kind)
      entries.set(name, [])
      // 真实 SlotRegistry.inject 在声明出现时执行已排队的回调；后续声明变更还会重新执行。
      const waiting = pending.filter((p) => p.name === name)
      for (const p of waiting) {
        pending.splice(pending.indexOf(p), 1)
        p.cb()
      }
    },
    entriesOf: (name) => entries.get(name) ?? [],
    inject(name, cb) {
      if (kinds.has(name)) return cb()
      pending.push({ name, cb })
      return () => {}
    },
    register(options, component) {
      const kind = kinds.get(options.name)
      if (!kind) throw new Error(`slot "${options.name}" is not declared`)
      const priority = options.priority ?? 0
      const list = entries.get(options.name)
      const hint = (entry) =>
        `at priority ${priority}${entry.registrant ? ` (registered by ${entry.registrant})` : ''} — register at a different priority to shadow it (lowest renders)`
      if (kind === 'single') {
        const occupant = list.find((e) => (e.priority ?? 0) === priority)
        if (occupant) throw new Error(`single slot "${options.name}" already has a registration ${hint(occupant)}`)
      } else if (kind === 'list') {
        if (options.id === undefined) throw new Error(`list slot "${options.name}" requires options.id`)
        const occupant = list.find((e) => e.id === options.id && (e.priority ?? 0) === priority)
        if (occupant) throw new Error(`list slot "${options.name}" already has an entry with id "${options.id}" ${hint(occupant)}`)
      } else if (kind === 'keyed') {
        if (options.key === undefined) throw new Error(`keyed slot "${options.name}" requires options.key`)
        const occupant = list.find((e) => e.key === options.key && (e.priority ?? 0) === priority)
        if (occupant) throw new Error(`keyed slot "${options.name}" already has an entry for key "${options.key}" ${hint(occupant)}`)
      }
      const entry = { ...options, priority, component }
      list.push(entry)
      list.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      return () => {
        const i = list.indexOf(entry)
        if (i >= 0) list.splice(i, 1)
      }
    },
  }
  return core
}

/** 宿主侧槽位声明（按 dsh 0.3.0-rc.1 实际布局；本测试只关心基数与冲突语义）。 */
function declareHostSlots(core) {
  core.declare('conversation.input.activity', 'single')
  core.declare('conversation.input.right', 'list')
  core.declare('conversation.input.dock', 'list')
  // 0.3.0-rc.1 真实契约：shell.overlay 是 list（见 dsh-client-ui-layout children），不是 single。
  core.declare('shell.overlay', 'list')
  core.declare('settings.plugin.item', 'list')
  core.declare('settings.section', 'list')
  core.declare('plugins.bundle.config', 'keyed')
}

function makeCtx(core) {
  return {
    effect: (fn) => {
      const dispose = fn()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    get: () => undefined,
    slots: core,
  }
}

const names = (core, name) => core.entriesOf(name).map((e) => e.id ?? e.key ?? '(single)')

// --------------------------------------------------------------------------
// ① 桌面版冲突场景：内置 voice-input 以 priority 0 占用 activity
// --------------------------------------------------------------------------
await t('#83-①：activity 被内置 priority 0 占用时，apply 不抛错且插件以更低 priority 胜出', () => {
  const core = createSlotCore()
  declareHostSlots(core)
  // 模拟 dsh-experimental-client-ui-voice-input：register 无 priority（=0）
  core.register(
    { name: 'conversation.input.activity', id: 'builtin-voice', registrant: 'registerUi' },
    () => null,
  )
  const warnings = []
  const origWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    assert.doesNotThrow(() => clientMod.apply(makeCtx(core)), '有内置占用时 apply 抛错 → 后续槽位全部不注册（#83 原缺陷）')
  } finally {
    console.warn = origWarn
  }
  const activity = core.entriesOf('conversation.input.activity')
  assert.equal(activity.length, 2, `activity 应同时容纳内置与插件注册，实际 ${activity.length}`)
  assert.equal(activity[0].id, 'voice-mode', 'activity 渲染胜者应是插件（优先级更低者在 entries[0]）')
  assert.ok(activity[0].priority < 0, `插件 activity priority 应为负数以遮蔽内置 0，实际 ${activity[0].priority}`)
  assert.equal(activity[1].id, 'builtin-voice', '内置注册不应被顶掉（single 槽允许不同 priority 并存）')
  assert.deepEqual(names(core, 'conversation.input.right'), ['voice-mode'], 'right 兜底槽未注册')
  assert.deepEqual(names(core, 'conversation.input.dock'), ['voice-mode-status'], 'dock 状态条槽未注册')
  assert.deepEqual(names(core, 'shell.overlay'), ['voice-mode-overlay'], 'overlay 槽未注册')
  assert.deepEqual(names(core, 'settings.plugin.item'), ['voice-mode'], 'settings.plugin.item 未注册')
  assert.deepEqual(names(core, 'settings.section'), ['voice-mode'], 'settings.section 未注册')
  assert.deepEqual(names(core, 'plugins.bundle.config'), ['dsh-voice-mode'], 'plugins.bundle.config 未注册')
  assert.equal(warnings.length, 0, `正常遮蔽不应产生告警，实际：${warnings.join(' / ')}`)
})

// --------------------------------------------------------------------------
// ② 级联隔离：任一槽位注册抛错，后续槽位照常注册
// --------------------------------------------------------------------------
await t('#83-②：中间槽位（shell.overlay list 同 id 同优先级）冲突被隔离，设置面仍全部注册', () => {
  const core = createSlotCore()
  declareHostSlots(core)
  // 第三方先以同一 id、同一 priority 占 shell.overlay（真实 kind=list）：插件注册同 id 同优先级 → 抛错。
  core.register({ name: 'shell.overlay', id: 'voice-mode-overlay', registrant: 'other-plugin' }, () => null)
  const warnings = []
  const origWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    assert.doesNotThrow(() => clientMod.apply(makeCtx(core)), '单个槽位冲突让 apply 抛错 → 后续槽位连坐（#83 原缺陷）')
  } finally {
    console.warn = origWarn
  }
  assert.ok(
    warnings.some((w) => w.includes('shell.overlay')),
    `应记录被隔离槽位的告警，实际：${JSON.stringify(warnings)}`,
  )
  // 冲突槽位：只有第三方那一份，插件那份没注册（预期）
  assert.deepEqual(names(core, 'shell.overlay'), ['voice-mode-overlay'], '冲突槽位不应出现半注册状态')
  // 冲突之后的槽位必须仍然注册（原缺陷在这里全丢）
  assert.deepEqual(names(core, 'settings.plugin.item'), ['voice-mode'], '冲突后 settings.plugin.item 未注册（级联未隔离）')
  assert.deepEqual(names(core, 'settings.section'), ['voice-mode'], '冲突后 settings.section 未注册（级联未隔离）')
  assert.deepEqual(names(core, 'plugins.bundle.config'), ['dsh-voice-mode'], '冲突后 plugins.bundle.config 未注册（级联未隔离）')
  // 冲突之前的槽位也照常
  assert.deepEqual(names(core, 'conversation.input.right'), ['voice-mode'], '冲突前 right 未注册')
  assert.deepEqual(names(core, 'conversation.input.dock'), ['voice-mode-status'], '冲突前 dock 未注册')
})

// --------------------------------------------------------------------------
// ⑥ 更低 priority 抢占 activity：注册抛错被隔离，right 与设置面仍注册
// --------------------------------------------------------------------------
await t('#83-⑥：activity 被更低 priority 抢占时注册失败被隔离，right/设置面仍注册', () => {
  const core = createSlotCore()
  declareHostSlots(core)
  // 第三方以比插件 -10 更低的 priority 占用 single 槽（不同 priority 允许并存，但插件在 -10 同优先级冲突）
  core.register({ name: 'conversation.input.activity', id: 'lower', priority: -20, registrant: 'other-plugin' }, () => null)
  core.register({ name: 'conversation.input.activity', id: 'shadow', priority: -10, registrant: 'other-plugin' }, () => null)
  const warnings = []
  const origWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    assert.doesNotThrow(() => clientMod.apply(makeCtx(core)), 'activity 注册失败不得让 apply 抛错')
  } finally {
    console.warn = origWarn
  }
  assert.ok(warnings.some((w) => w.includes('conversation.input.activity')), `应记录 activity 注册失败告警，实际：${JSON.stringify(warnings)}`)
  // 插件未注册进 activity；right 兜底和设置面不得连坐。
  assert.deepEqual(names(core, 'conversation.input.right'), ['voice-mode'], 'right 兜底槽未注册')
  assert.deepEqual(names(core, 'settings.plugin.item'), ['voice-mode'], 'settings.plugin.item 未注册')
  assert.deepEqual(names(core, 'settings.section'), ['voice-mode'], 'settings.section 未注册')
})

// --------------------------------------------------------------------------
// ⑦ 延迟声明：apply 后槽位才声明，inject 回调仍执行，后续槽位照常注册
// --------------------------------------------------------------------------
await t('#83-⑦：槽位晚于 apply 声明时，inject 回调在声明后执行且不拖垮后续槽位', () => {
  const core = createSlotCore()
  core.declare('conversation.input.activity', 'single')
  core.declare('conversation.input.right', 'list')
  // 其余 5 个槽位在 apply 时尚未声明：插件 inject 进入 pending 队列
  assert.doesNotThrow(() => clientMod.apply(makeCtx(core)))
  assert.deepEqual(names(core, 'conversation.input.activity'), ['voice-mode'], '已声明的 activity 未注册')
  assert.deepEqual(names(core, 'conversation.input.right'), ['voice-mode'], '已声明的 right 未注册')
  // 延迟声明后，pending 回调应执行（真实宿主在 declaration 出现时 reconcile）。
  core.declare('conversation.input.dock', 'list')
  core.declare('shell.overlay', 'list')
  core.declare('settings.plugin.item', 'list')
  core.declare('settings.section', 'list')
  core.declare('plugins.bundle.config', 'keyed')
  assert.deepEqual(names(core, 'conversation.input.dock'), ['voice-mode-status'], '延迟声明的 dock 未注册')
  assert.deepEqual(names(core, 'shell.overlay'), ['voice-mode-overlay'], '延迟声明的 overlay 未注册')
  assert.deepEqual(names(core, 'settings.plugin.item'), ['voice-mode'], '延迟声明的 settings.plugin.item 未注册')
  assert.deepEqual(names(core, 'settings.section'), ['voice-mode'], '延迟声明的 settings.section 未注册')
  assert.deepEqual(names(core, 'plugins.bundle.config'), ['dsh-voice-mode'], '延迟声明的 plugins.bundle.config 未注册')
})

// --------------------------------------------------------------------------
// ③ 无内置占用（普通 web 组合）：插件仍以显式 priority 注册且成为唯一胜者
// --------------------------------------------------------------------------
await t('#83-③：无内置占用时 activity 正常注册且为唯一胜者', () => {
  const core = createSlotCore()
  declareHostSlots(core)
  assert.doesNotThrow(() => clientMod.apply(makeCtx(core)))
  const activity = core.entriesOf('conversation.input.activity')
  assert.equal(activity.length, 1)
  assert.equal(activity[0].id, 'voice-mode')
  assert.ok(activity[0].priority < 0)
})

// --------------------------------------------------------------------------
// ④ 防御：宿主不提供 slots 服务时 apply 不得崩（其余宿主面照常）
// --------------------------------------------------------------------------
await t('#83-④：ctx 无 slots 服务时 apply 不抛错（缺服务不拖垮插件加载）', () => {
  const ctx = { effect: () => () => {}, get: () => undefined }
  const warnings = []
  const origWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    assert.doesNotThrow(() => clientMod.apply(ctx))
  } finally {
    console.warn = origWarn
  }
})

// --------------------------------------------------------------------------
// ⑤ 源码锁：不得再有裸 ctx.slots.inject(...)；修复形态必须留在源码里
// --------------------------------------------------------------------------
await t('#83-⑤ 源码锁：7 个槽位全部走 injectSlot，activity 显式 priority，无裸 ctx.slots.inject', () => {
  const clientSrc = readFileSync(new URL('../src/client.tsx', import.meta.url), 'utf8')
  assert.ok(!clientSrc.includes('ctx.slots.inject('), '仍存在裸 ctx.slots.inject(——异常会再次级联打断后续槽位注册')
  for (const key of [
    'conversation.input.activity',
    'conversation.input.right',
    'conversation.input.dock',
    'shell.overlay',
    'settings.plugin.item',
    'settings.section',
    'plugins.bundle.config',
  ]) {
    assert.ok(clientSrc.includes(`injectSlot('${key}'`), `槽位 ${key} 未走 injectSlot 隔离`)
  }
  assert.ok(/const SLOT_ACTIVITY_PRIORITY = -\d+/.test(clientSrc), '缺少负值 SLOT_ACTIVITY_PRIORITY 常量')
  assert.ok(clientSrc.includes('priority: SLOT_ACTIVITY_PRIORITY'), 'activity 注册未使用显式 priority（会与内置 0 冲突）')
  const helperIdx = clientSrc.indexOf('const injectSlot = (')
  assert.ok(helperIdx > 0, '缺少 injectSlot helper')
  const helperBody = clientSrc.slice(helperIdx, clientSrc.indexOf('\n  }\n', helperIdx))
  assert.equal((helperBody.match(/catch \(error\)/g) ?? []).length, 2, 'injectSlot 必须同时隔离 inject() 与 callback 两处抛错')
})

rmSync(tmp, { recursive: true, force: true })
console.log(`\n全部 ${passed} 项通过`)
