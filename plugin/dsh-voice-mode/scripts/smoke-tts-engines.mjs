#!/usr/bin/env node
/**
 * 朗读引擎冒烟：对运行中的宿主，依次切换 vits / kokoro 并经 /voice-mode/preview 真实合成，断言返回有效音频。
 * 用法：node scripts/smoke-tts-engines.mjs <宿主 URL> [--electron]
 *   --electron：宿主是 Electron RunAsNode（官方桌面端同款）。此时 Kokoro 需要另找真 Node（src/tts-runtime.ts）；
 *   PATH 上无真 Node 时，应得到可操作的失败（502），而不是挂死或原生异常。
 * 前置：本机已缓存 vits / kokoro 模型（否则首次合成会下载，耗时长）。需支持通过 POST /settings 切引擎的宿主。
 * Edge 需外网，不在此脚本范围（其合成路径是纯 JS，已由 lib/msedge-tts.cjs 的 getVoices 实测）。
 */
const url = new URL(process.argv[2] ?? '')
const electron = process.argv.includes('--electron')
const origin = url.origin
const H = { 'content-type': 'application/json', origin }
// smoke-runtime 的隔离 profile。与 smoke-settings 一样使用本次启动的宿主会话。
if (url.hostname === '127.0.0.1' && process.env.DSHVM_AUTH_COOKIE) H.cookie = process.env.DSHVM_AUTH_COOKIE
let failed = 0
const ok = (m) => console.log(`  ✓ ${m}`)
const bad = (m) => { failed++; console.log(`  ✗ ${m}`) }

async function setEngine(ttsEngine) {
  const r = await fetch(`${origin}/voice-mode/settings`, { method: 'POST', headers: H, body: JSON.stringify({ ttsEngine }) })
  return r.status
}
async function preview(voice) {
  const r = await fetch(`${origin}/voice-mode/preview`, { method: 'POST', headers: H, body: JSON.stringify({ voice }) })
  const buf = Buffer.from(await r.arrayBuffer())
  return { status: r.status, buf, type: r.headers.get('content-type') ?? '' }
}
const hasSound = (wav) => {
  // 跳过 44 字节头，按 16-bit PCM 找峰值；MP3/其它容器只看长度
  if (wav.length > 44 && wav.toString('ascii', 0, 4) === 'RIFF') {
    let peak = 0
    for (let i = 44; i + 1 < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)))
    return peak > 300
  }
  return wav.length > 2000
}

async function currentEngine() {
  const res = await fetch(origin + '/voice-mode/config', { headers: H })
  return res.ok ? (await res.json()).ttsEngine : undefined
}
async function select(engine) {
  const status = await setEngine(engine)
  if (status !== 200 || await currentEngine() !== engine) {
    throw new Error('切换到 ' + engine + ' 未生效（HTTP ' + status + '）')
  }
}
async function checkEngines() {
  await select('vits')
  let r = await preview('suyingxue')
  r.status === 200 && hasSound(r.buf) ? ok(`vits(WASM) 合成有声音（${r.buf.length} 字节）`) : bad(`vits 合成失败（HTTP ${r.status}）`)

  await select('kokoro')
  r = await preview('62')
  if (r.status === 200 && hasSound(r.buf)) ok(`kokoro(原生 addon${electron ? '，经真 Node 子进程' : ''}) 合成有声音（${r.buf.length} 字节）`)
  else if (electron && r.status === 502) {
    // 无真 Node：除 502 外，设置面板读的状态里必须带稳定错误码 kokoro_needs_node（客户端据此显示本地化的可操作提示）
    const st2 = await (await fetch(`${origin}/voice-mode/models/status`, { headers: H })).json()
    st2?.tts?.errorCode === 'kokoro_needs_node'
      ? ok('kokoro：Electron 宿主且无真 Node → 502 + 状态带 errorCode=kokoro_needs_node（设置面板显示本地化提示）')
      : bad(`kokoro 502 但状态缺 errorCode（tts=${JSON.stringify(st2?.tts?.errorCode)}）`)
  }
  else bad(`kokoro 合成失败（HTTP ${r.status}）`)
}

const previous = await currentEngine()
if (!previous) {
  bad('无法读取当前朗读引擎，未执行试听')
} else {
  try {
    await checkEngines()
  } catch (error) {
    bad(error.message)
  } finally {
    if (await currentEngine() !== previous) await select(previous)
  }
}
console.log(failed ? `✗ 引擎冒烟失败 ${failed} 项` : '✓ 引擎冒烟通过')
process.exit(failed ? 1 : 0)
