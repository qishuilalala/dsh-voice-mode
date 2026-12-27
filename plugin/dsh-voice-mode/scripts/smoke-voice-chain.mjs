#!/usr/bin/env node
/**
 * 语音全链路冒烟（真实语音 → 浏览器采集 → 插件 worklet → POST /asr → host 流式识别 → 文本）。
 * 无需 LLM 凭据：只验证「说话→识别」这一半；朗读半边由 full-e2e / smoke-tts-engines 覆盖。
 *
 * 素材：用本地 VITS（sherpa-onnx WASM，离线、确定性）合成一句中文，写成 16k mono wav，交给 Chromium 的
 *   --use-file-for-fake-audio-capture 当麦克风输入（循环播放）。会话：经 dsh RPC（session/create）创建真实会话。
 * --loop：完整闭环（需宿主有 LLM 凭据，如 full-e2e.sh 的隔离实例）：说话 → 识别 → 自动发送 → LLM 回复 → 朗读音频帧到达客户端、无 tts-error。
 * 用法：node scripts/smoke-voice-chain.mjs <宿主启动 URL> [--loop]   环境变量：DSHVM_ELECTRON=<electron> 时在桌面端外壳里跑（需 xvfb-run）
 *        DSHVM_MODEL_CACHE=<模型缓存目录>（默认 ~/.cache/dsh-voice-mode/models）；缺 VITS/zipformer 模型时退出 2
 *        node scripts/smoke-voice-chain.mjs --check-models 仅检查本地素材。
 * 仅适用 dsh ≥0.1.7（桌面端外壳路径；Chromium 路径对 ≥0.1.5 的 RPC 形态通用）。
 */
import { createRequire } from 'node:module'
import { existsSync, writeFileSync, mkdtempSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyCachedModel } from './prefetch.mjs'

const url = process.argv[2]
const loop = process.argv.includes('--loop')
// --tts-down：负面路径——云端朗读整体不可用（配合 scripts/fixtures/block-edge-tts.cjs）时，用户必须看到可行动的提示
const ttsDown = process.argv.includes('--tts-down')
// --once（配合 --loop）：交互模式设为 once——说完一句、回复读完后应自动退出语音模式（0.1.7+ 插件设置端点）
const once = process.argv.includes('--once')
// --always：不进语音模式，readAloud=always 下经 RPC 发一条打字消息 → 回复应在当前标签页朗读；再点按钮应停止朗读
const always = process.argv.includes('--always')
// --multi N：同一语音会话连续 N 轮（兼容 DSHVM_MULTI / DSHVM_VC_MULTI；argv 优先）。
// 历史包袱：隔离 wrapper 曾用 `--multi N` 传参而本脚本只读 env，导致多轮断言静默跳过；现三处统一。
const multiArgIdx = process.argv.indexOf('--multi')
const multiArgVal = multiArgIdx >= 0 ? Number(process.argv[multiArgIdx + 1]) : NaN
const multiTurns = Number.isInteger(multiArgVal) && multiArgVal > 0 ? multiArgVal
  : (Number(process.env.DSHVM_VC_MULTI) || Number(process.env.DSHVM_MULTI) || 1)
if (!url) { console.error('用法: node scripts/smoke-voice-chain.mjs <宿主启动 URL>'); process.exit(2) }
if (ttsDown && (!loop || always)) {
  console.error('✗ --tts-down 需要 --loop，且不能与 --always 同用')
  process.exit(2)
}
const here = dirname(fileURLToPath(import.meta.url))
const cache = process.env.DSHVM_MODEL_CACHE || join(homedir(), '.cache', 'dsh-voice-mode', 'models')
const vits = 'csukuangfj/sherpa-onnx-vits-zh-ll'
const required = {
  [vits]: ['model.onnx', 'lexicon.txt', 'tokens.txt', 'date.fst', 'phone.fst', 'number.fst'],
  'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30': ['encoder.int8.onnx', 'decoder.onnx', 'joiner.int8.onnx', 'tokens.txt'],
}
for (const [repo, files] of Object.entries(required)) {
  for (const file of files) {
    if (await verifyCachedModel(cache, repo, file)) continue
    console.error(`  ✗ 语音冒烟未执行，VITS / zipformer 文件缺失或 SHA256 校验失败：${join(cache, repo, file)}`)
    process.exit(2)
  }
}
if (url === '--check-models') process.exit(0)
const { chromium, _electron: electron } = await import('playwright-core')
let failed = false
const ok = (m) => console.log(`  ✓ ${m}`)
const bad = (m) => { console.error(`  ✗ ${m}`); failed = true }

// 1) 合成真实语音 → wav（前后各留静音，让端点检测有停顿；整段循环播放）
const sherpa = createRequire(join(here, '..', 'package.json'))('sherpa-onnx')
const V = join(cache, vits)
const tts = sherpa.createOfflineTts({
  model: { vits: { model: join(V, 'model.onnx'), lexicon: join(V, 'lexicon.txt'), tokens: join(V, 'tokens.txt') }, numThreads: 1, debug: 0, provider: 'cpu' },
  ruleFsts: ['date.fst', 'phone.fst', 'number.fst'].map((f) => join(V, f)).join(','), ruleFars: '', maxNumSentences: 1,
})
const WANT = ['天气', '识别']
const speech = tts.generate({ text: '今天天气很好，我们来测试语音识别。', sid: 0, speed: 1 })
const SR = 16000
const n16 = Math.floor(speech.samples.length * SR / speech.sampleRate)
const pcm = new Int16Array(SR * 1 + n16 + SR * 3)
for (let i = 0; i < n16; i++) {
  const p = i * speech.sampleRate / SR, j = Math.floor(p), t = p - j
  const v = speech.samples[j] * (1 - t) + (speech.samples[j + 1] ?? 0) * t
  pcm[SR + i] = Math.max(-1, Math.min(1, v)) * 32767
}
const wav = Buffer.alloc(44 + pcm.length * 2)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
wav.write('data', 36); wav.writeUInt32LE(pcm.length * 2, 40); Buffer.from(pcm.buffer).copy(wav, 44)
const wavPath = join(mkdtempSync(join(tmpdir(), 'dshvm-voice-')), 'speech.wav')
writeFileSync(wavPath, wav)
ok(`合成测试语音 ${(pcm.length / SR).toFixed(1)}s（VITS，16k mono）`)

// 2) 启动浏览器（Chromium 或桌面端外壳），麦克风 = 该 wav 循环
const fakeAudio = ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}`]
let page, closer
if (process.env.DSHVM_ELECTRON) {
  const app = await electron.launch({ executablePath: process.env.DSHVM_ELECTRON, args: ['--no-sandbox', ...fakeAudio, join(here, 'desktop-shell', 'main.cjs'), url] })
  page = await app.firstWindow(); closer = () => app.close()
} else {
  const exe = process.env.PLAYWRIGHT_CHROMIUM || ['/root/.cache/ms-playwright/chromium-1237/chrome-linux64/chrome', '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome'].find(existsSync)
  const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}), args: ['--use-fake-ui-for-media-stream', ...fakeAudio] })
  const ctx = await browser.newContext({ permissions: ['microphone'], viewport: { width: 1400, height: 900 } })
  page = await ctx.newPage(); closer = () => browser.close()
  await page.goto(url, { waitUntil: 'load' })
}
// 统计客户端自己的 SSE 流上收到的朗读音频帧与 tts-error（包装 EventSource；--loop 用）
await page.addInitScript(() => {
  window.__vc = { audio: 0, ttsError: 0, skip: 0, skipMax: 0, finals: 0, lastFinalId: -1, starts: 0 }
  // Issue #78 回归口径：统计「每句的 final 帧」与「真实起播次数」——两者必须一致，
  // 否则说明有句子收到了音频却没被播放（尾句静默/被 hold 吞掉/解码后未调度）。
  const wrap = window.EventSource
  window.EventSource = function (u, o) {
    const e = new wrap(u, o)
    if (String(u).includes('/voice-mode/stream')) {
      e.addEventListener('audio', (ev) => {
        window.__vc.audio++
        try {
          const f = JSON.parse(ev.data)
          if (f && f.final) {
            window.__vc.finals++
            window.__vc.lastFinalId = Math.max(window.__vc.lastFinalId, Number(f.sentenceId) || 0)
          }
        } catch {}
      })
      e.addEventListener('tts-error', () => { window.__vc.ttsError++ })
      e.addEventListener('focus', (ev) => { window.__vc.focus = ev.data })
      e.addEventListener('turn', (ev) => { window.__vc.turn = ev.data })
      e.addEventListener('tts-skip', (ev) => { try { const s = Number(JSON.parse(ev.data).streak) || 1; window.__vc.skip++; window.__vc.skipMax = Math.max(window.__vc.skipMax, s) } catch {} })
    }
    return e
  }
  window.EventSource.prototype = wrap.prototype
  // 真实起播计数：Web Audio 主路径（每句一次 start）；降级 <audio> 也计入（语义都是「真的播了」）
  try {
    const proto = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype
    if (proto) {
      const origStart = proto.start
      proto.start = function (...args) {
        try { window.__vc.starts++ } catch {}
        return origStart.apply(this, args)
      }
    }
    const mediaProto = window.HTMLMediaElement && window.HTMLMediaElement.prototype
    if (mediaProto) {
      const origPlay = mediaProto.play
      mediaProto.play = function (...args) {
        try { if (this.getAttribute && this.getAttribute('data-dshvm-tts')) window.__vc.starts++ } catch {}
        return origPlay.apply(this, args)
      }
    }
  } catch {}
})
/** 读快捷菜单全部项（label/disabled）；菜单未开 → open=false。 */
const readMenuItems = (page) =>
  page.evaluate(() => {
    const menu = document.querySelector('[role="menu"]')
    if (!menu) return { open: false, items: [] }
    return { open: true, items: Array.from(menu.querySelectorAll('button')).map((b) => ({ label: (b.textContent || '').trim(), disabled: !!b.disabled })) }
  })

/** 右键打开语音快捷菜单并读取菜单项。 */
const openMenu = async (page) => {
  await page.click('[data-dshvm="mic"]', { button: 'right' }).catch(() => {})
  await page.waitForTimeout(600)
  return readMenuItems(page)
}

const REPLAY_LAST = /重播上一句|Replay last sentence/
const REPLAY_TURN = /重播上一轮|Replay last reply/
/** 在菜单项里按文案正则找目标项。 */
const findMenuItem = (menu, re) => menu.items.find((it) => re.test(it.label)) || null
/** 点击菜单里匹配文案的项；返回是否点到（点击走 DOM click，不依赖 Playwright 可点性）。 */
const clickMenuItem = async (page, re) =>
  page.evaluate((pattern) => {
    const rx = new RegExp(pattern)
    const menu = document.querySelector('[role="menu"]')
    const b = menu && Array.from(menu.querySelectorAll('button')).find((x) => rx.test(x.textContent || ''))
    if (!b) return false
    b.click()
    return true
  }, re.source)

const texts = []
const asrStatus = []
page.on('response', async (r) => {
  if (!r.url().includes('/voice-mode/asr')) return
  asrStatus.push(r.status())
  try { const j = JSON.parse(await r.text()); if (j.text) texts.push(j.text) } catch { /* 非 JSON 忽略 */ }
})
await page.waitForLoadState('load').catch(() => {})
await page.waitForTimeout(4000)

// 3) 创建真实会话（≥0.1.5 斜杠形 RPC + args.request 信封）并让 UI 选中它
const created = await page.evaluate(async () => {
  const r = await fetch('/api/session/create', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'vc-1', method: 'session/create', payload: { args: { request: { cwd: '/tmp' } } } }) })
  return r.text()
})
let sid = ''
try { const d = JSON.parse(created); sid = d.result?.sessionId || d.result?.value?.sessionId || d.result?.id || '' } catch { /* 解析失败见下 */ }
sid ? ok(`经 RPC 创建真实会话 ${sid.slice(0, 18)}…`) : (bad(`会话创建失败：${created.slice(0, 160)}`), await closer(), process.exit(1))
await page.evaluate((id) => { try { localStorage.setItem('dsh.sessions.current', id) } catch {} }, sid)
await page.reload({ waitUntil: 'load' }).catch(() => {})
await page.waitForTimeout(4000)
for (let i = 0; i < 5; i++) {
  if (!(await page.evaluate(() => !!document.querySelector('[role="dialog"]')))) break
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('[role="dialog"] button')).find((x) => /continue|later|skip|ok|继续|稍后|跳过|好的|确定/i.test(x.textContent || '')); b?.click() })
  await page.waitForTimeout(700)
}
// 0.2.x 宿主的预览公告 / 登录门遮罩（role=presentation，不是 role=dialog）会盖住输入区：Escape + 关闭按钮逐个关掉
for (let i = 0; i < 5; i++) {
  if (!(await page.evaluate(() => !!document.querySelector('[role="presentation"]')))) break
  await page.keyboard.press('Escape').catch(() => {})
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const root = document.querySelector('[role="presentation"]')
    const b = root && Array.from(root.querySelectorAll('button')).find((x) => /close|got it|later|skip|ok|关闭|知道了|稍后|跳过|好的|确定/i.test((x.getAttribute('aria-label') || '') + ' ' + (x.textContent || '')))
    b?.click()
  })
  await page.waitForTimeout(600)
}
const mic = await page.waitForSelector('[data-dshvm="mic"]', { timeout: 30000 }).catch(() => null)
if (!mic) { bad('mic 按钮未渲染'); await closer(); process.exit(1) }
ok('mic 按钮渲染（当前会话已选中）')

// Issue #48：快捷菜单必须出现「重播上一句 / 重播上一轮」；首次进入无历史时都应为**禁用**态
// （「出现」与「禁用」都要断言，否则禁用逻辑坏了也全绿）。
{
  const menu = await openMenu(page)
  const last = findMenuItem(menu, REPLAY_LAST)
  const turn = findMenuItem(menu, REPLAY_TURN)
  menu.open && last && last.disabled && turn && turn.disabled
    ? ok('快捷菜单含「重播上一句 / 重播上一轮」（无历史时禁用）')
    : bad(`快捷菜单重播项异常（open=${menu.open} last=${JSON.stringify(last)} turn=${JSON.stringify(turn)}）`)
  await page.keyboard.press('Escape').catch(() => {})
  await page.waitForTimeout(300)
}

if (always) {
  const st = await page.evaluate(async () => (await fetch('/voice-mode/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ readAloud: 'always' }) })).status)
  st === 200 ? ok('朗读范围已设为 always') : bad(`设置 always 失败（HTTP ${st}）`)
  // 真实用户打字时已与页面交互过（浏览器自动播放策略据此放行 AudioContext）：先在空白处点一下
  await page.mouse.click(5, 5)
  await page.waitForTimeout(1500)
  // 发给界面当前显示的会话（MicButton 上报的焦点会话；UI 可能没选中上面 RPC 新建的那个）
  const focusSid = await page.evaluate(() => { try { return JSON.parse(window.__vc.focus || '{}').sessionId || '' } catch { return '' } })
  focusSid ? ok(`可见会话已上报焦点 ${focusSid.slice(0, 18)}…`) : bad('可见会话没有上报焦点（/focus）')
  const sent = await page.evaluate(async (id) => {
    const r = await fetch('/api/session/prompt', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId: 'vc-2', method: 'session/prompt', payload: { args: { request: { sessionId: id, requestId: 'vc-always-1', mode: 'queue', content: [{ type: 'text', text: '请用中文写三句话介绍一下春天，每句话单独成句。' }] } } } }) })
    return { status: r.status, body: (await r.text()).slice(0, 300) }
  }, focusSid || sid)
  sent.status === 200 && !/"ok":false|error/i.test(sent.body) ? ok('经 RPC 发出打字消息（未进入语音模式）') : bad(`发送失败（HTTP ${sent.status}）：${sent.body}`)
  let reading = false
  for (let i = 0; i < 90 && !reading; i++) {
    await page.waitForTimeout(1000)
    reading = await page.evaluate(() => document.querySelector('[data-dshvm="mic"]')?.getAttribute('data-state') === 'reading')
  }
  const vc = await page.evaluate(() => window.__vc)
  if (!reading) console.log('  诊断：最后 focus 事件', vc.focus, '最后 turn', vc.turn)
  reading ? ok(`always：未进语音模式也在本标签页朗读（${vc.audio} 帧，按钮进入朗读态）`) : bad(`always：90s 内没有开始朗读（音频帧 ${vc.audio}）`)
  if (reading) {
    // Issue #78：always 路径同样要求「每句 final 帧 → 一次真实起播」，之后再做停止朗读验证。
    let prevAudio = -1
    let stableCount = 0
    for (let i = 0; i < 30; i++) {
      await page.waitForTimeout(500)
      const cur = await page.evaluate(() => window.__vc)
      if (cur.audio === prevAudio) stableCount++
      else { stableCount = 0; prevAudio = cur.audio }
      if (stableCount >= 6) break
    }
    const last = await page.evaluate(() => window.__vc)
    const fmt = `final 句=${last.finals}（最后 id=${last.lastFinalId}）/ 真实起播=${last.starts}`
    last.finals > 0 && last.starts >= last.finals
      ? ok(`always：每句 final 帧都真实起播（${fmt}，含最后一句）`)
      : bad(`always：有句子收到音频却未起播（${fmt}）——尾句静默缺陷回归`)
    await page.click('[data-dshvm="mic"]')
    let stopped = false
    for (let i = 0; i < 20 && !stopped; i++) {
      await page.waitForTimeout(250)
      stopped = await page.evaluate(() => document.querySelector('[data-dshvm="mic"]')?.getAttribute('data-state') === 'off')
    }
    const voiceOn = await page.evaluate(async (id) => (await (await fetch('/voice-mode')).json()).active === id, focusSid)
    stopped && !voiceOn ? ok('朗读中点按钮 = 停止朗读（没有误进语音模式）') : bad(`停止朗读失败（按钮复位=${stopped}，误进语音=${voiceOn}）`)
    await page.waitForTimeout(3000)
    const still = await page.evaluate(() => document.querySelector('[data-dshvm="mic"]')?.getAttribute('data-state'))
    still !== 'reading' ? ok('停止后本回合余句不再播放') : bad('停止后又继续朗读')
  }
  await page.evaluate(async () => { await fetch('/voice-mode/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ readAloud: 'voice' }) }) })
  await closer()
  process.exit(failed ? 1 : 0)
}

// 4) 点 mic 进入语音模式 → 等待真实语音被识别
if (once) {
  const st = await page.evaluate(async () => (await fetch('/voice-mode/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'once' }) })).status)
  st === 200 ? ok('交互模式已设为 once') : bad(`设置 once 失败（HTTP ${st}）`)
}
// I-19 读屏口径：读屏软件只播报 aria-live 区域的文本变化。进入前挂观察器，统计识别全程每个 live 区的变化次数与内容。
await page.evaluate(() => {
  window.__live = []
  const seen = new WeakSet()
  const hook = () => document.querySelectorAll('[aria-live]').forEach((el) => {
    if (seen.has(el) || el.closest('[aria-hidden="true"]')) return
    seen.add(el)
    const rec = { tag: el.getAttribute('data-dshvm') || el.getAttribute('role') || el.tagName, texts: [el.textContent || ''] }
    window.__live.push(rec)
    new MutationObserver(() => { const t = el.textContent || ''; if (t !== rec.texts[rec.texts.length - 1]) rec.texts.push(t) })
      .observe(el, { subtree: true, childList: true, characterData: true })
  })
  hook(); new MutationObserver(hook).observe(document.body, { subtree: true, childList: true })
})
const liveStart = Date.now()
await mic.click()
let state = ''
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(1000)
  state = await page.evaluate(async () => { const r = await fetch('/voice-mode'); const j = await r.json(); return j.active ? 'active' : 'idle' })
  if (state === 'active') break
}
state === 'active' ? ok('已进入语音模式（/toggle 经真实会话放行，麦克风授权通过）') : bad('未能进入语音模式（/voice-mode 无 active 会话）')
let heard = false
for (let i = 0; i < 40 && !heard; i++) {
  await page.waitForTimeout(1000)
  heard = WANT.every((w) => texts.some((t) => t.includes(w)))
}
console.log('  识别文本片段:', JSON.stringify([...new Set(texts)].slice(-4)))
heard ? ok(`真实语音经 采集→worklet→/asr→host 识别：命中关键词「${WANT.join('」「')}」`) : bad(`未识别到关键词（/asr 状态码：${[...new Set(asrStatus)].join(',') || '无请求'}）`)
{
  const live = await page.evaluate(() => window.__live)
  const secs = Math.max(1, (Date.now() - liveStart) / 1000)
  const changes = live.reduce((n, r) => n + r.texts.length - 1, 0)
  const said = [...new Set(texts)].filter((t) => t.length >= 2)
  const leaked = live.filter((r) => r.texts.some((x) => said.some((t) => x.includes(t))))
  console.log('  读屏播报（aria-live 变化）:', JSON.stringify(live.filter((r) => r.texts.length > 1).map((r) => ({ [r.tag]: r.texts.slice(1, 8) }))))
  leaked.length === 0 ? ok(`实时转写文字未进入任何读屏播报区（识别 ${texts.length} 次 partial/final）`) : bad(`实时转写进入了读屏播报区：${leaked.map((r) => r.tag).join(',')}`)
  // 识别全程只应有状态翻转（聆听/说话/识别中…），远少于每秒一次；旧实现每次 partial 与每秒计时都会触发
  changes <= Math.ceil(secs / 3) + 4 ? ok(`读屏播报 ${changes} 次 / ${secs.toFixed(0)}s（只随状态翻转，不随转写与计时刷屏）`) : bad(`读屏播报过于频繁：${changes} 次 / ${secs.toFixed(0)}s`)
}
asrStatus.length && asrStatus.every((s) => s === 200) ? ok(`/voice-mode/asr 请求全部 200（${asrStatus.length} 次）`) : bad(`/asr 出现非 200：${[...new Set(asrStatus)].join(',')}`)
if (ttsDown && heard) {
  // 负面路径：LLM 回复的每一句都合成失败 → host 连续 tts-skip（streak 递增）→ 客户端必须出现可行动提示
  const NOTICE = /Read-aloud keeps failing|朗读连续失败/
  let seen = false
  let vc = { audio: 0, skip: 0, skipMax: 0 }
  for (let i = 0; i < 240 && !(seen && vc.skipMax >= 2); i++) {
    await page.waitForTimeout(500)
    vc = await page.evaluate(() => window.__vc)
    if (!seen) seen = await page.evaluate((src) => new RegExp(src).test(document.body.innerText), NOTICE.source)
  }
  vc.skipMax >= 2 ? ok(`host 连续跳过计数到达 ${vc.skipMax}（tts-skip ×${vc.skip}）`) : bad(`90s 内连续失败计数未达 2（skipMax=${vc.skipMax}）——失败被静默了？`)
  seen ? ok('客户端出现「云端朗读暂不可用」可行动提示（状态条/toast）') : bad('连续失败后客户端没有出现可行动提示（用户只会觉得没声音）')
  vc.audio === 0 ? ok('无朗读音频帧（符合云端不可用的前提）') : bad(`夹具未生效：仍收到 ${vc.audio} 帧音频`)
} else if (loop && heard) {
  // 识别定稿后插件自动发送给 LLM → 回复按句朗读：客户端 SSE 上应出现音频帧
  let vc = { audio: 0, ttsError: 0 }
  for (let i = 0; i < 90 && vc.audio < 1; i++) { await page.waitForTimeout(1000); vc = await page.evaluate(() => window.__vc) }
  vc.audio >= 1 ? ok(`LLM 回复的朗读音频帧到达客户端（${vc.audio} 帧）——说话→识别→发送→回复→朗读 闭环成立`) : bad('90s 内客户端未收到朗读音频帧（自动发送/LLM/TTS 链路中断）')
  vc.ttsError === 0 ? ok('tts-error 0') : bad(`出现 tts-error ×${vc.ttsError}`)
  // Issue #78：每句 final 帧必须对应一次真实起播；尾句也不例外（旧缺陷正是「帧到齐但最后一句不播」）
  if (vc.audio >= 1) {
    let prev = -1
    let stable = 0
    for (let i = 0; i < 30; i++) {
      await page.waitForTimeout(500)
      vc = await page.evaluate(() => window.__vc)
      if (vc.audio === prev) stable++
      else { stable = 0; prev = vc.audio }
      if (stable >= 6) break // 3s 无新帧 → 本轮朗读已收尾
    }
    const { finals, starts, lastFinalId } = vc
    const fmt = `final 句=${finals}（最后 id=${lastFinalId}）/ 真实起播=${starts}`
    finals > 0 && starts >= finals
      ? ok(`每句 final 帧都真实起播（${fmt}，含最后一句）`)
      : bad(`有句子收到音频却未起播（${fmt}）——尾句静默缺陷回归`)
  }
  // --multi N / DSHVM_VC_MULTI=N / DSHVM_MULTI=N：同一语音会话连续 N 轮，逐轮断言「每句 final 帧 → 真实起播」。
  // 单轮通过不代表多轮通过——跨回合状态（seq/拒绝线/队列回收/焦点）只在第 2 轮起出现。
  if (multiTurns > 1) {
    const activeSid = await page.evaluate(async () => (await (await fetch('/voice-mode')).json()).active)
    for (let turn = 2; turn <= multiTurns; turn++) {
      await page.evaluate(() => { window.__vc.audio = 0; window.__vc.finals = 0; window.__vc.starts = 0; window.__vc.lastFinalId = -1 })
      const status = await page.evaluate(async ([sid, t]) => {
        const r = await fetch('/api/session/prompt', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'client-request', rpcId: 'vc-mt-' + t, method: 'session/prompt', payload: { args: { request: { sessionId: sid, requestId: 'vc-mt-req-' + t, mode: 'queue', content: [{ type: 'text', text: '请用中文连续说三句关于第' + t + '个话题的短句，每句以句号结尾，不要列表和代码。' }] } } } }),
        })
        return r.status
      }, [activeSid, turn])
      let prevAudio = -1
      let stableTurns = 0
      let mv = { audio: 0, finals: 0, starts: 0 }
      for (let i = 0; i < 120; i++) {
        await page.waitForTimeout(500)
        mv = await page.evaluate(() => window.__vc)
        if (mv.audio === prevAudio) stableTurns++
        else { stableTurns = 0; prevAudio = mv.audio }
        if (mv.finals > 0 && stableTurns >= 6) break
      }
      const mfmt = `turn=${turn} http=${status} audio=${mv.audio} final=${mv.finals} 起播=${mv.starts}`
      mv.finals > 0 && mv.starts >= mv.finals
        ? ok(`多轮第 ${turn} 轮：每句 final 帧都真实起播（${mfmt}）`)
        : bad(`多轮第 ${turn} 轮：有句子收到音频却未起播（${mfmt}）`)
    }
  }
  // Issue #48：真实点一次「重播上一句」——菜单项应可用，点击后新增一次真实起播
  //（重播走本地缓存字节，不再请求 TTS；starts 必须 +1 才算真的播出来）。
  if (!once && !always && vc.finals > 0) {
    const before = await page.evaluate(() => window.__vc.starts)
    const menuState = await openMenu(page)
    const lastItem = findMenuItem(menuState, REPLAY_LAST)
    if (lastItem && !lastItem.disabled) {
      await clickMenuItem(page, REPLAY_LAST)
      let after = before
      for (let i = 0; i < 30; i++) {
        await page.waitForTimeout(300)
        after = await page.evaluate(() => window.__vc.starts)
        if (after > before) break
      }
      after > before
        ? ok(`重播上一句：点击后真实起播（starts ${before} → ${after}）`)
        : bad(`重播上一句：点击后未起播（starts ${before} → ${after}）`)
    } else {
      bad(`重播上一句：有历史时菜单项仍不可用（item=${JSON.stringify(lastItem)}）`)
    }
    await page.keyboard.press('Escape').catch(() => {})
    await page.waitForTimeout(300)
  }
  // Issue #48：真实点一次「重播上一轮」，starts 增量应等于最近一轮的 final 句数
  //（单回合场景可精确断言；多轮 E2E 下各轮 counters 已重置，只断言「有起播」）。
  if (!once && !always && vc.finals > 0) {
    const beforeTurn = await page.evaluate(() => window.__vc.starts)
    const menuTurnState = await openMenu(page)
    const turnItem = findMenuItem(menuTurnState, REPLAY_TURN)
    if (turnItem && !turnItem.disabled) {
      await clickMenuItem(page, REPLAY_TURN)
      let afterTurn = beforeTurn
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(300)
        afterTurn = await page.evaluate(() => window.__vc.starts)
        if (afterTurn > beforeTurn) break
      }
      const delta = afterTurn - beforeTurn
      const exact = multiTurns === 1 ? vc.finals : null
      delta >= 1 && (exact === null || delta === exact)
        ? ok(`重播上一轮：点击后真实起播（starts ${beforeTurn} → ${afterTurn}，+${delta}${exact === null ? '' : `，等于该轮 ${exact} 句`}）`)
        : bad(`重播上一轮：起播数异常（+${delta}，期望${exact === null ? '≥1' : exact}）`)
    } else {
      bad(`重播上一轮：有历史时菜单项仍不可用（item=${JSON.stringify(turnItem)}）`)
    }
    await page.keyboard.press('Escape').catch(() => {})
    await page.waitForTimeout(300)
  }
  if (once && vc.audio >= 1) {
    // once：回复读完（回合结束 + host tts-idle + 本地播完 + 1.2s 稳定窗）后自动退出，按钮回到未激活
    let exited = false
    for (let i = 0; i < 180 && !exited; i++) {
      await page.waitForTimeout(1000)
      exited = await page.evaluate(async () => {
        const j = await (await fetch('/voice-mode')).json()
        return !j.active && document.querySelector('[data-dshvm="mic"]')?.getAttribute('aria-pressed') === 'false'
      })
    }
    exited ? ok('once：回复读完后自动退出语音模式（按钮复位）') : bad('once：180s 内没有自动退出语音模式')
  }
}
await page.evaluate(async (id) => { await fetch('/voice-mode/toggle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: id, on: false }) }) }, sid).catch(() => {})
await closer()
process.exit(failed ? 1 : 0)
