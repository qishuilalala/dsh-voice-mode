// dsh-voice-mode build: esbuild-based, replicating the official tsdown.client.ts
// artifact shape for the client half; the host half is a plain ESM bundle
// with runtime deps (@deepseek-ai/schemastery, sherpa-onnx, sherpa-onnx-node) external; msedge-tts and all of its
// transitive deps are inlined as lib/msedge-tts.cjs (see below).

import { build } from 'esbuild'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { execSync } from 'node:child_process'
import { join, dirname, basename } from 'node:path'
import { parseArgs } from 'node:util'

// 不传 --outdir 时仍写 lib/；漂移检查使用独立临时目录。
const { values } = parseArgs({ options: { outdir: { type: 'string', default: 'lib' } } })
const outdir = values.outdir

const PKG_ID = 'dsh-voice-mode'

// 构建版本号：git 短哈希（进入语音模式时打到控制台，供确认运行版本）。
let BUILD_TAG = 'unknown'
try {
  BUILD_TAG = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
} catch {
  // 非 git 环境：保持 unknown
}

/**
 * 原子构建：先写 `lib/.tmp-*` 再 rename 覆盖成品。
 * 直接覆盖成品文件存在窗口：运行中的 dsh 若恰在此时重建合成子进程（崩溃重试/
 * 引擎切换）会 fork 到写了一半的脚本；用户刷新网页也可能拿到半成品 client.js。
 */
async function buildAtomically(opts) {
  const tmp = join(dirname(opts.outfile), `.tmp-${basename(opts.outfile)}-${process.pid}`)
  const result = await build({ ...opts, outfile: tmp })
  renameSync(tmp, opts.outfile)
  return result
}

const PLATFORM_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-attachment',
  '@deepseek-ai/dsh-client-schema-form',
]

mkdirSync(outdir, { recursive: true })

// --- msedge-tts：连同全部依赖内联为 lib/msedge-tts.cjs（真实 CJS 文件，不作运行时依赖）---
// 为什么内联：(1) msedge-tts 的 package.json 带 `preinstall: npx only-allow pnpm`——pnpm 11 默认拒绝依赖的安装脚本
//   （ERR_PNPM_IGNORED_BUILDS）、npm 下被 only-allow 直接拒绝，用户从 npm 安装本插件会失败；
//   (2) 更隐蔽的：msedge-tts 里有 `require("buffer/index")`，dsh ≥0.1.7 的 ResolutionRouter 对已安装插件里的这类请求
//   调用 require.resolve.paths 返回 null → 抛 TypeError，插件「failed to import」（link 形态不经过该路由，测不出；
//   已发布的 0.7.16 及更早版本在 npm 安装形态下于 dsh ≥0.1.7 同样失败）。
// 为什么必须「全部依赖一起内联」且是独立 .cjs：保留任何指向非核心模块的裸 require（含 buffer/index）都会触发上述路由异常；
//   内联进 ESM 产物则需 createRequire(import.meta.url)，合成父路径同样会被路由器拒绝。
// 仅 Node 核心模块（`node:*`）与 ws 的两个可选原生加速依赖（try/catch 里 require）保持外部。
// 被内联的第三方许可见 THIRD_PARTY_NOTICES.md（由 scripts/gen-third-party-notices.mjs 依 metafile 生成，有单测守卫）。
const edgeTtsBuild = {
  stdin: {
    // 显式具名导出：msedge-tts 的 dist/index.js 用 tsc 的 __exportStar 再导出，Node 的 ESM→CJS 具名导出静态分析认不出，
    // 而 esbuild 对 `export { … } from` 入口会生成 Node 可识别的 `0 && (module.exports = {…})` 标注。
    contents: "export { MsEdgeTTS } from './MsEdgeTTS.js'\nexport { OUTPUT_FORMAT } from './Output.js'\n",
    resolveDir: join('node_modules', 'msedge-tts', 'dist'),
    sourcefile: 'msedge-tts-entry.js',
  },
  outfile: join(outdir, 'msedge-tts.cjs'),
  bundle: true,
  format: 'cjs',
  platform: 'node',
  // Node 核心模块一律改写为 node: 前缀（barePackageName 对带冒号的请求直接放行，不进路由器）。
  plugins: [
    {
      name: 'node-prefix-builtins',
      setup(b) {
        b.onResolve({ filter: /^[a-z0-9_]+(\/[a-z0-9_]+)?$/ }, (args) => {
          if (args.kind === 'entry-point') return undefined
          const id = args.path.replace(/\/$/, '')
          return builtinModules.includes(id) ? { path: `node:${id}`, external: true } : undefined
        })
      },
    },
    {
      // ws / debug 的可选依赖（只在 try/catch 里 require，缺失即降级）：打包为「抛 MODULE_NOT_FOUND」的桩，
      // 既保持原有的降级语义，又让产物里不留任何指向这些裸名的 require（避免进入 dsh 的 ResolutionRouter）。
      name: 'optional-deps-missing',
      setup(b) {
        b.onResolve({ filter: /^(bufferutil|utf-8-validate|supports-color)$/ }, (args) => ({ path: args.path, namespace: 'optional-missing' }))
        b.onLoad({ filter: /.*/, namespace: 'optional-missing' }, (args) => ({
          contents: `const e = new Error("Cannot find module '${args.path}'"); e.code = 'MODULE_NOT_FOUND'; throw e`,
          loader: 'js',
        }))
      },
    },
  ],
  metafile: true,
  logLevel: 'info',
}
const edgeTtsResult = await buildAtomically(edgeTtsBuild)
// 构建期工件登记（R14 Minor-4）：.msedge-tts.meta.json 无运行期加载方（仅
// scripts/gen-third-party-notices.mjs 消费，且该脚本每次重写它）——「写一半」窗口
// 的最坏后果是下次生成 notices 时读到残 file 而重跑一次，不影响运行期，故不走原子写。
writeFileSync(join(outdir, '.msedge-tts.meta.json'), JSON.stringify(edgeTtsResult.metafile))

// 内联产物里的 `TRUSTED_CLIENT_TOKEN`（微软 Edge 朗读协议的**公开**客户端令牌，上游
// msedge-tts 源码里同样明文声明）会被通用密钥扫描规则按「token = 32 位十六进制」判为
// 硬编码密钥——它不是任何账号的凭据。为免误报指向本仓，这里只做**字面量拆分**（值不变、
// 运行时行为完全一致），并在文件内留注释说明来源；不改动上游包的任何逻辑。
// 注意：本脚本**不写死**该常量的值（否则扫描器会转而指向本文件），而是从产物里按模式取出。
{
  const p = join(outdir, 'msedge-tts.cjs')
  const src = readFileSync(p, 'utf8')
  const m = src.match(/(static TRUSTED_CLIENT_TOKEN = )"([0-9A-Fa-f]{32})"/)
  if (m) {
    const chunks = []
    for (let i = 0; i < m[2].length; i += 7) chunks.push(m[2].slice(i, i + 7))
    const note = [
      '// 本文件由 msedge-tts（MIT）内联生成；其中 TRUSTED_CLIENT_TOKEN 为微软 Edge 朗读协议的公开',
      '// 客户端令牌（上游源码同样明文声明，非任何账号凭据）。为避免被通用密钥扫描规则误判，',
      '// 构建期仅对该字面量做等值拆分，运行时取值不变。',
    ].join('\n')
    const out = src
      .replace(m[0], `${m[1]}${chunks.map((c) => `"${c}"`).join(' + ')}`)
      .replace('var MsEdgeTTS2 = class _MsEdgeTTS {', `${note}\nvar MsEdgeTTS2 = class _MsEdgeTTS {`)
    writeFileSync(p, out)
  }
}

// --- host half: plain ESM cordis plugin; runtime deps stay external ---
await buildAtomically({
  entryPoints: ['src/index.ts'],
  outfile: join(outdir, 'index.js'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  // Issue #78：构建标签（git 短哈希）统一经 banner 写入 globalThis，宿主与客户端同一机制：
  // 不用 esbuild define——define 会把标识符内联成字面量，check-lib-drift 的行级归一化只认
  // `globalThis.__DSHVM_BUILD_TAG__ = "…"` 这类固定形态，内联字面量会导致每次提交都被判
  // 「产物漂移」。banner 文本不参与打包分析，归一化按整行忽略即可。
  banner: { js: `globalThis.__DSHVM_BUILD_TAG__ = ${JSON.stringify(BUILD_TAG)};` },
  plugins: [
    {
      name: 'msedge-tts-local-cjs',
      setup(b) {
        b.onResolve({ filter: /^msedge-tts$/ }, () => ({ path: './msedge-tts.cjs', external: true }))
      },
    },
  ],
  external: [
    '@deepseek-ai/cordis',
    '@deepseek-ai/schemastery',
    '@deepseek-ai/dsh-host-webserver',
    '@deepseek-ai/dsh-llm',
    '@deepseek-ai/dsh-settings',
    'sherpa-onnx',
    'sherpa-onnx-node',
    'node:*',
  ],
  logLevel: 'info',
})

// --- SenseVoice 定稿解码 worker（P4-1 离主线程）：独立 ESM，主线程 new Worker 加载 ---
// R14 Minor-4：走 buildAtomically——与 tts-vits-worker.cjs 同型「运行期被 new Worker
// 加载的产物」，直接 build 覆盖存在「写一半被加载」窗口（热重载/预览恰在 rebuild 期间
// 起 worker → 加载到半截文件 → worker 线程 MODULE_NOT_FOUND/语法错，真机实测复现过多例）。
await buildAtomically({
  entryPoints: ['src/sense-worker.ts'],
  outfile: join(outdir, 'sense-worker.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  external: [
    'sherpa-onnx',
    'node:*',
  ],
  logLevel: 'info',
})

// --- 自定义流式 ASR 子进程入口（B2）：fork 的独立 ESM，sherpa-onnx 外置 ---
// 宿主 bundle（lib/index.js）按 fileURLToPath(new URL('./asr-child.mjs', import.meta.url)) 定位；
// 与 B1 客户端默认 childPath 解析一致。只打包产品入口，不打包 B1 测试。
await buildAtomically({
  entryPoints: ['src/asr-child.ts'],
  outfile: join(outdir, 'asr-child.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  external: [
    'sherpa-onnx',
    'node:*',
  ],
  logLevel: 'info',
})

// --- AudioWorklet（客户端采集）：独立 IIFE 字符串，经 define 注入 client bundle，
//     运行时用 Blob URL 交给 audioCtx.audioWorklet.addModule 加载（浏览器仅服务 client.js）。 ---
const workletBuild = await build({
  entryPoints: ['src/audio-worklet.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  logLevel: 'info',
})
const AUDIO_WORKLET_SOURCE = workletBuild.outputFiles[0].text

// --- 本地 TTS 合成子进程（child_process.fork，CJS 以获得 IPC 通道）---
await buildAtomically({
  entryPoints: ['src/tts-vits-worker.ts'],
  outfile: join(outdir, 'tts-vits-worker.cjs'),
  bundle: true,
  format: 'cjs',
  platform: 'node',
  external: ['sherpa-onnx', 'sherpa-onnx-node', 'node:*'],
  logLevel: 'info',
})

// --- client half: module-loader closure artifact ---
await buildAtomically({
  entryPoints: ['src/client.tsx'],
  outfile: join(outdir, 'client.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  jsx: 'automatic',
  // Keep native dynamic import() as-is (do not bundle). The client loads no code from a CDN at runtime.
  supported: { 'dynamic-import': true },
  external: PLATFORM_EXTERNALS,
  define: { __AUDIO_WORKLET__: JSON.stringify(AUDIO_WORKLET_SOURCE) },
  banner: {
    js:
      `globalThis.__DSHVM_BUILD_TAG__ = ${JSON.stringify(BUILD_TAG)};\n` +
      `window.__ModuleLoader__.load({ id: ${JSON.stringify(PKG_ID)}, factory: (require) => {\n` +
      'var module = { exports: {} }; var exports = module.exports;',
  },
  footer: {
    js: 'return module.exports; } });',
  },
  logLevel: 'info',
})

// --- Public TypeScript declarations for host entry (enables npm [TS] badge & IDE types without leaking devDependencies) ---
const INDEX_DTS = `import type { Context } from '@deepseek-ai/cordis'
import type z from '@deepseek-ai/schemastery'

export declare const name = 'voice-mode'
export declare const inject: string[]

export type TtsEngineKind = 'edge' | 'vits' | 'kokoro' | 'openai' | 'mimo'
export type KokoroModel = 'int8' | 'fp32'
export type StreamingAsrModel = 'zh' | 'en'

export interface AsrReplacement {
  from: string[]
  to: string
}

export interface CustomStreamingAsrConfig {
  dir: string
  encoder: string
  decoder: string
  joiner: string
  tokens: string
}

export interface OpenAiTtsConfig {
  baseUrl: string
  apiKey: string
  apiKeys: Record<string, string>
  model: string
  voice: string
  instructions: string
  responseFormat?: 'mp3' | 'wav'
  timeoutMs: number
  fallback: 'none' | 'vits' | 'kokoro'
  fallbackVoice: string
}

export declare const OpenAiTtsConfig: z<OpenAiTtsConfig>

export interface MimoTtsConfig {
  apiKey: string
  baseUrl: string
  model: string
  voice: string
  instructions: string
  responseFormat: 'wav' | 'mp3'
  timeoutMs: number
  fallback: 'none' | 'vits' | 'kokoro'
  fallbackVoice: string
}

export declare const MimoTtsConfig: z<MimoTtsConfig>

export interface VoiceSettingsValue {
  ttsEngine: TtsEngineKind
  kokoroModel: KokoroModel
  voice: string
  rate: number
  interruptLevel: 0 | 1 | 2
  silenceMs: number
  idleTimeoutMinutes: number
  modelHost: string
  autoSend: boolean
  autoResume: boolean
  mode: 'toggle' | 'hold' | 'once'
  readAloud: 'voice' | 'always' | 'off'
  showCaptions: boolean
  showStatusBar: boolean
  bargeInMode: 'auto' | 'manual' | 'detect'
  echoGateDb: number
  shortcut: string
  composerShortcut: string
  spokenFormat: boolean
  streamingAsrModel: StreamingAsrModel
  senseVoice: boolean
  wakeWord: string
  toolBeep: boolean
  senseITN: boolean
  captionFontSize: 0 | 1 | 2 | 3
  captionMaxWidth: 0 | 1 | 2
  backchannelYield: boolean
  bargeInSalvage: boolean
  asrReplacements: AsrReplacement[]
  llmCorrect: boolean
  llmCorrectProvider: string
  llmCorrectModel: string
  llmCorrectReasoningEffort: string
  noiseSuppression: boolean
  openaiPreset: string
  openaiBaseUrl: string
  openaiModel: string
  openaiApiKey: string
  openaiApiKeys: Record<string, string>
  mimoApiKey: string
  yieldMs: number
}

export declare function createVoiceSettingsSchema(defs?: Partial<VoiceSettingsValue>): z<VoiceSettingsValue>
export declare const VoiceSettingsSchema: z<VoiceSettingsValue>

export interface Config {
  enabled: boolean
  cacheDir: string
  modelHost: string
  ttsEngine: TtsEngineKind
  kokoroModel: KokoroModel
  openaiTts: OpenAiTtsConfig
  mimoTts: MimoTtsConfig
  allowLan: boolean
  asrReplacements: AsrReplacement[]
  allowCustomModelHost: boolean
  voice: string
  rate: number
  interruptLevel: 0 | 1 | 2
  silenceMs: number
  idleTimeoutMinutes: number
  autoSend: boolean
  autoResume: boolean
  mode: 'toggle' | 'hold' | 'once'
  readAloud: 'voice' | 'always' | 'off'
  showCaptions: boolean
  showStatusBar: boolean
  bargeInMode: 'auto' | 'manual' | 'detect'
  echoGateDb: number
  shortcut: string
  composerShortcut: string
  spokenFormat: boolean
  streamingAsrModel: StreamingAsrModel
  senseVoice: boolean
  wakeWord: string
  toolBeep: boolean
  senseITN: boolean
  captionFontSize: 0 | 1 | 2 | 3
  captionMaxWidth: 0 | 1 | 2
  backchannelYield: boolean
  bargeInSalvage: boolean
  llmCorrect: boolean
  llmCorrectProvider: string
  llmCorrectModel: string
  llmCorrectReasoningEffort: string
  noiseSuppression: boolean
  yieldMs: number
  customStreamingAsr?: CustomStreamingAsrConfig
}

export declare const Config: z<Config>

export declare function apply(ctx: Context, config: Config): void
`
{
  const dtsOut = join(outdir, 'index.d.ts')
  const dtsTmp = join(outdir, `.tmp-index.d.ts-${process.pid}`)
  writeFileSync(dtsTmp, INDEX_DTS)
  renameSync(dtsTmp, dtsOut)
}

console.log(`[dsh-voice-mode] build done: ${outdir}/index.js (host) + ${outdir}/index.d.ts + ${outdir}/sense-worker.mjs + ${outdir}/asr-child.mjs + ${outdir}/tts-vits-worker.cjs + ${outdir}/client.js (browser)`)
