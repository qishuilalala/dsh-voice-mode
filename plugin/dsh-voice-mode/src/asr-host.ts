/**
 * zipformer2 流式 ASR（host 侧，sherpa-onnx Node WASM）。
 *
 * - 模型：默认中文 csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30
 *   （encoder.int8.onnx ≈153.7MB / decoder.onnx / joiner.int8.onnx / tokens.txt）；
 *   Issue #88 可选英文 Kroko（encoder.onnx / decoder.onnx / joiner.onnx / tokens.txt，锁 revision）。
 * - 懒下载：首次识别触发，断点续传（.part），上游失败自动换 host
 *   （huggingface.co <-> hf-mirror.com）。
 * - 流式协议：每「发声段」一个 OnlineStream；POST 增量 PCM（f32 LE 16k），
 *   host 记录已喂样本数只吃增量；final=1 时按本段模型补尾垫（zh 0.5s / en 1.5s）并返回定稿文本。
 * - 下载进度经 SSE `asr-progress` 广播，完成发 `asr-ready`（client 状态条用）。
 */
import { statSync } from 'node:fs'
import { redactSecrets } from './redact.ts'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createSenseWorkerClient, type SenseWorkerClient } from './sense-worker.ts'
import {
  AsrChildError,
  createAsrChildClient,
  type AsrChildClient,
  type AsrChildClientOptions,
} from './asr-child-client.ts'

// sherpa-onnx 无 TS 声明，定义我们用到的极小面。
import sherpa_onnx from 'sherpa-onnx'
interface SherpaStream {
  acceptWaveform(sampleRate: number, samples: Float32Array): void
  clear(): void
  free(): void
}
interface SherpaRecognizer {
  createStream(): SherpaStream
  isReady(stream: SherpaStream): boolean
  decode(stream: SherpaStream): void
  getResult(stream: SherpaStream): { text: string }
  free(): void
  config: { featConfig: { sampleRate: number } }
}
interface SherpaVad {
  acceptWaveform(samples: Float32Array): void
  /** 帧级实时检测状态：当前是否正在检测到语音（打断根治用，比 RMS 能量能区分语音/噪声）。 */
  isDetected(): boolean
  isEmpty(): boolean
  front(): { samples: Float32Array; start: number }
  pop(): void
  clear(): void
  free(): void
}
const { createOnlineRecognizer, createVad } = sherpa_onnx as unknown as {
  createOnlineRecognizer(config: Record<string, unknown>): SherpaRecognizer
  createVad(config: Record<string, unknown>): SherpaVad
}

import { ensureModelFile, validateModelHost, HOST_PRIMARY, type ModelFileSpec } from './models.ts'

/** 流式识别模型选项（Issue #88）：只影响实时字幕/唤醒词/让位判断与流式回退定稿；SenseVoice 仍固定 auto。 */
export type StreamingAsrModel = 'zh' | 'en'

/** 模型仓库与文件清单（SHA256 固定，供应链校验）。 */
export const MODEL_REPO = 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30'
const MODEL_FILES: ModelFileSpec[] = [
  { file: 'encoder.int8.onnx', sha256: '5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f' },
  { file: 'decoder.onnx', sha256: '06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e' },
  { file: 'joiner.int8.onnx', sha256: 'b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b' },
  { file: 'tokens.txt', sha256: '6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652' },
]

/**
 * 英文流式模型（Issue #88）：Kroko 社区模型，英文专用。
 * 上游许可为 CC-BY-SA（Banafo 模型卡；版本未在模型卡标明），署名见 NOTICE/README；
 * 仅运行时按需下载，不随包分发权重。固定 revision 防止上游 main 替换同名文件。
 */
export const EN_MODEL_REPO = 'csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06'
const EN_MODEL_REVISION = '572aaf4e2e0c603c3fc2a574d096e755a178faa1'
const EN_MODEL_FILES: ModelFileSpec[] = [
  { file: 'encoder.onnx', revision: EN_MODEL_REVISION, sha256: 'd4881c57449d581e0770fd53fa66c2fdc6cd167d92ece7c715e603defc96d9d4' },
  { file: 'decoder.onnx', revision: EN_MODEL_REVISION, sha256: '455ba38466fce8d5a57e7db68a323b684079ca4d9e1dd93a740d9b2429aae3b1' },
  { file: 'joiner.onnx', revision: EN_MODEL_REVISION, sha256: 'd406f616736350e2a7df3e39398b78eb2fc1a2ca6973a19d3853fa3227e25b52' },
  { file: 'tokens.txt', revision: EN_MODEL_REVISION, sha256: '396dbeb5f4858875690716084f54e90d339679d0ba3e6b5b584f3d7589254d2d' },
]

interface StreamingModelSpec {
  repo: string
  files: ModelFileSpec[]
  encoder: string
  decoder: string
  joiner: string
  tokens: string
  /** 定稿尾垫（秒）：Kroko 需 1.5s 才能 flush 尾词；中文模型 0.5s 现状保持不变。 */
  finalizePadSec: number
}

/** 语言 → 流式模型规格。默认 zh；en 仅用于英文语音（中英混说请选主要语言）。 */
const STREAMING_MODELS: Record<StreamingAsrModel, StreamingModelSpec> = {
  zh: {
    repo: MODEL_REPO,
    files: MODEL_FILES,
    encoder: 'encoder.int8.onnx',
    decoder: 'decoder.onnx',
    joiner: 'joiner.int8.onnx',
    tokens: 'tokens.txt',
    finalizePadSec: 0.5,
  },
  en: {
    repo: EN_MODEL_REPO,
    files: EN_MODEL_FILES,
    encoder: 'encoder.onnx',
    decoder: 'decoder.onnx',
    joiner: 'joiner.onnx',
    tokens: 'tokens.txt',
    finalizePadSec: 1.5,
  },
}

/** 规范化设置值：未知值回退 zh（保持默认/旧配置行为）。 */
export function resolveStreamingAsrModel(raw: unknown): StreamingAsrModel {
  return raw === 'en' ? 'en' : 'zh'
}

/** P2-1 Silero VAD 模型：官方 sherpa 文档下载源（csukuangfj/vad，~2MB）。 */
export const VAD_REPO = 'csukuangfj/vad'
const VAD_FILES: ModelFileSpec[] = [
  { file: 'silero_vad.onnx', sha256: 'a35ebf52fd3ce5f1469b2a36158dba761bc47b973ea3382b3186ca15b1f5af28' },
]

/** P4-1 SenseVoice 定稿模型（int8 ~228MB，带标点 + ITN；模型总体积 160+228=388MB ≤500MB 约束）。 */
export const SENSE_REPO = 'csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
// 修复：SenseVoice 词表 tokens.txt 必须一并下载（缺则 createOfflineRecognizer 报 length 错误，定稿永远降级 zipformer）。
const SENSE_FILES: ModelFileSpec[] = [
  { file: 'model.int8.onnx', sha256: 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51' },
  { file: 'tokens.txt', sha256: 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc' },
]

export interface AsrRuntimeOptions {
  cacheDir: string
  /** 模型上游 host getter（下载期读最新设置；为空用默认源）。 */
  modelHost: () => string
  /** Issue #88：流式识别模型（getter 实时读设置；缺省 zh = 旧行为）。 */
  streamingAsrModel?: () => StreamingAsrModel
  /** P4：SenseVoice 定稿重译开关（getter 实时读设置；false 时不下载/不创建模型）。 */
  senseVoice: () => boolean
  /** 断句静音阈值（getter 实时读设置，毫秒）：驱动端点 VAD 的 minSilenceDuration。 */
  silenceMs: () => number
  /** 批 2：SenseVoice 逆文本归一化开关（getter 实时读设置；默认 true = I10）。 */
  senseITN: () => boolean
  /** 是否允许白名单之外的模型下载源（默认关；仅 https，供应链校验）。 */
  allowCustomHost: boolean
  /** 状态广播（SSE）：{kind:'asr-progress'|'asr-ready', ...} */
  broadcast: (event: string, payload: unknown) => void
  /** 批 7N（ADR-0006）：打断方式（getter 实时读设置）。manual 模式下需 manualPressed=true
   *  才允许 feed 进入 ASR 流；auto 模式忽略 manualPressed。外放自打断根治：
   *  manual = 用户按住 mic/Ctrl 才视为在说话。批 7O：detect 取值仅透传，
   *  host 侧闸门仍只判 === 'manual'（detect 的运行时降级由客户端第一级探测决定）。 */
  bargeInMode: () => 'auto' | 'manual' | 'detect'
  /** 转写文本出口改写（中间结果与定稿；isFinal=false 时不累加命中计数防膨胀）；缺省不改。 */
  replaceText?: (text: string, isFinal?: boolean) => string
  /**
   * B2：自定义 zh 流式模型快照（由 apply() 解析并固定；缺省 unconfigured）。
   * 显式空值/缺项/非法值 → invalid（自定义 zh 明确失败，不静默回退内置 zh）。
   */
  customStreamingAsr?: CustomStreamingAsrSnapshot
  /** B2 测试注入：透传给 AsrChildClient 的选项（子入口/超时/限额）；产品路径不传。 */
  customAsrChildOptions?: AsrChildClientOptions
  /**
   * B2：额外受管目录（apply 传入 cacheDir 下 TTS 仓库/目录），与自定义目录互含时拒绝，
   * 防止 TTS 校验/修复/递归清理到达自定义模型目录。
   */
  extraManagedPaths?: string[]
}

/** 宿主 Config.customStreamingAsr 的五个字符串字段（host-only，不下发客户端）。 */
export interface CustomStreamingAsrConfig {
  dir: string
  encoder: string
  decoder: string
  joiner: string
  tokens: string
}

/** apply() 解析后的自定义目标快照。 */
export type CustomStreamingAsrSnapshot =
  | { kind: 'unconfigured' }
  | { kind: 'invalid' }
  | { kind: 'configured'; config: CustomStreamingAsrConfig }

export type AsrCustomState = 'off' | 'idle' | 'loading' | 'ready' | 'failed'
export type AsrSourceLabel = 'builtin' | 'custom' | 'none'

export interface AsrCustomStatus {
  /** 当前语言目标：zh 且配置了 customStreamingAsr → custom；其余 → builtin。 */
  target: 'builtin' | 'custom'
  /** 实际来源：正在服务/下一次可用的来源（off/loading 冷启动时可为 none）。 */
  active: AsrSourceLabel
  state: AsrCustomState
  /** 稳定原因码；不携带路径或子进程原始异常。 */
  reason: string | null
}

/** 自定义 zh 子进程的稳定终态错误（只在 /asr 响应体出现）。 */
export type AsrCustomFailureCode = 'asr_custom_unavailable' | 'asr_custom_segment_lost'

interface AsrFailure {
  errorCode: AsrCustomFailureCode
  status: 503 | 504
}

type Transcript = { text: string; model?: StreamingAsrModel; dropped?: boolean; failure?: AsrFailure }
type AsrResult = Transcript & { loading?: boolean; endpoint?: boolean; isSpeech?: boolean }

export interface AsrRuntime {
  /**
   * 处理一段 PCM：final=false 返回 partial；final=true 返回定稿并销毁该段流。
   * offset：本包在段内的绝对样本起始索引（P1-4 增量上行；缺省 0 = 全量上传，
   * 与旧客户端兼容——host 始终只喂 [offset, offset+len) 中尚未喂过的部分）。
   * manualPressed（批 7N/ADR-0006）：manual 模式下必须为 true 才入流；
   * auto 模式忽略。未传视为 false（默认 deny，manual 模式默认拒收）。
   */
  feed(
    sessionId: string,
    samples: Float32Array,
    final: boolean,
    offset?: number,
    /** 客户端段身份（epoch = segmentEpoch 快照；旧世代请求被忽略/清理）。 */
    epoch?: number,
    /** 批 7N：manual 模式下用户是否按住 mic/Ctrl。auto 模式忽略。 */
    manualPressed?: boolean,
  ): Promise<AsrResult>
  /** 播放期打断检测通道（vadOnly）：AI 朗读中客户端常规 partial 断流，
   *  此方法只喂独立检测 VAD（不进 ASR 流、不碰端点 VAD），返回帧级 isSpeech。 */
  detect(sessionId: string, samples: Float32Array): Promise<{ isSpeech: boolean }>
  /** 请求开始时记录代际，丢弃在整场重置后才传完的旧音频。 */
  generation(sessionId: string): number
  /** 退出或打断时重置整个会话。指定 epoch 时只丢弃这一段。 */
  reset(sessionId: string, epoch?: number): void
  /** 释放 runtime（清定时器 + 全部段）；插件卸载时调用。 */
  dispose(): void
  /** 模型实时状态（设置面板轮询；含下载进度/就绪/失败退避倒计时）。 */
  modelStatus(): ModelsStatus
  /** 手动重试下载（镜像切换/失败后）：清失败退避并触发对应模型 ensure。 */
  /** 自定义 asr 重试只读校验并启动 child；已在进行中时返回 'pending'（路由回 202）。 */
  retryModel(kind: 'asr' | 'vad' | 'sense'): Promise<boolean | 'pending'>
  /** 预热（非阻塞）：后台加载 zipformer2 recognizer + VAD（+ SenseVoice 若开启），
   *  把「首次开语音 ~5s 模型加载」前移到 host 启动，首次进入语音即时可用。 */
  warmup(): void
  /** 批 E：SenseVoice 预热前置（await 版）——enterMode on 时等待 worker 就绪（5s 上限），
   *  让用户进 voice mode 时 228MB SenseVoice 模型已完成下载 + worker 已 create，
   *  避免冷启动撞 finalize 时 20s race timeout（B5 辅因候选 3）。关闭时立即 resolve。 */
  warmupSense(): Promise<void>
  /** 批 A：标记缓存键过期——仅清 senseWorkerLangKey，
   *  不主动 dispose recognizer/senseWorker；让现有 fingerprint-gated lazy 路径
   *  （getSenseWorker:396-401）下次自然重建。设置面板拨滑块
   *  触发 settingsScope.watch ASR 字段 diff 时调用。守 I1：in-flight finalize 拿到
   *  旧 recognizer 引用不被 free（否则段定稿丢句）。 */
  markStale(): void
}

/** 模型状态返回（/voice-mode/models/status 载荷）。 */
export interface ModelFileStatus {
  name: string
  exists: boolean
  /** 本地文件字节（存在时）。 */
  size: number
}
export interface ModelsStatus {
  asr: {
    repo: string
    lang: StreamingAsrModel
    ready: boolean
    files: ModelFileStatus[]
    failLatchMs: number
    /** B2：当前生效的流式来源（zh + 自定义配置 → custom；en/未配置 → builtin）。 */
    source: 'builtin' | 'custom'
    custom: AsrCustomStatus
  }
  vad: { repo: string; ready: boolean; size: number; failLatchMs: number }
  sense: { repo: string; ready: boolean; size: number; failLatchMs: number; enabled: boolean }
  /** 正在下载的文件与百分比（最近一次 asr-progress 值）。 */
  progress: { file: string; percent: number } | null
}

/** PCM f32 LE 载荷 -> Float32Array（校验长度对齐）。 */
/** 每解 N 帧让出一次事件循环：64s 单包（403 全量重发）同步 decode 会阻塞 host 主进程。 */
const DECODE_YIELD_EVERY = 8
const yieldToLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

export function pcmToSamples(buf: Buffer): Float32Array | null {
  // 0 长度留给增量定稿（final=1 空包）由调用方构造空样本；此处仍拒非法对齐。
  if (buf.length % 4 !== 0) return null
  // 独立对齐拷贝：避免 buf.byteOffset % 4 !== 0 抛 RangeError、避免原地修改调用方 Buffer 或 pin 8KB slab。
  const len = buf.length / 4
  const out = new Float32Array(len)
  if (buf.byteOffset % 4 === 0) {
    out.set(new Float32Array(buf.buffer, buf.byteOffset, len))
  } else {
    const aligned = Buffer.from(buf)
    out.set(new Float32Array(aligned.buffer, aligned.byteOffset, len))
  }
  // A1 审计 Minor：只验对齐不验内容。NaN/Inf 会污染 VAD 门限与解码器状态
  //（客户端已清洗，但宿主不能假设调用方可信——本机任何进程都能 POST /asr）。
  let bad = 0
  for (let i = 0; i < out.length; i++) {
    if (!Number.isFinite(out[i])) {
      out[i] = 0
      bad++
    }
  }
  if (bad > 0) console.warn(`[dsh-voice-mode] pcm contained ${bad} non-finite sample(s); coerced to 0`)
  return out
}

/**
 * /asr 单次请求体积上限：4MB 约为 64s f32 PCM；增量语义下单包 ≤300ms≈19KB、
 * 旧客户端全量 ≤30s 段 1.92MB，均不命中；超限 413（防无界内存累积）。
 */
const MAX_ASR_BYTES = 4 * 1024 * 1024
/** host 段空闲回收阈值：页面崩溃/断电后 90s 无活动即清（防 stream/vad 悬挂）。 */
const SEGMENT_IDLE_MS = 90000

// --- P2-2/P2-3 端点确认窗口（host 语义自适应） ---
/** 静默期内「又开口」判别的 RMS 阈值（续说 → 取消待确认端点）。 */
const VAD_CONTINUE_RMS = 0.02
/** 确认窗口：列举连词结尾多等（「然后/还有/以及/并且…」）；长句给缓冲防句内小停顿误切；
 *  短句也给最小 200ms 窗口防「自然换气停顿 ≥silenceMs」即切段（B5 主因候选 1）。 */
const CONFIRM_CONJUNCTION_MS = 800
const CONFIRM_LONG_SENTENCE_MS = 350
const CONFIRM_LONG_SENTENCE_S = 8
const CONFIRM_MIN_MS = 200
/** 列举连词 / 延续词（结尾匹配 → 升档多等，语义端点提示，本地启发式）。
 * 疑问/终止收尾无需处理：默认端点路径（VAD 段完成即端点）已是最快，
 * 语义提示只在「要更慢」的方向上生效（连词/长句）。 */
export const CONJUNCTION_TAIL = /(然后|还有|以及|并且|而且|此外|再说|接着|然后呢|比方说|比如说|比如|例如|等等|或者|或是|还有呢)$/
/** 英文连词/延续词（仅 en 段启用；大小写不敏感、词边界，防 sand/command 误命中）。 */
const EN_CONJUNCTION_TAIL = /\b(?:and|but|or|so|because|then|also|plus)$/i

/** P2-2/P2-3：VAD 段完成后的确认窗口（毫秒）；短句也保底 CONFIRM_MIN_MS（200ms）。
 * 导出供单测（语义判定）：连词结尾升档多等；长句给缓冲防句内小停顿误切；
 * 短句防「自然换气停顿 ≥silenceMs」即切段（B5 主因候选 1）。 */
export function endpointConfirmMs(text: string, spokenMs: number, english = false): number {
  const tail = text.trimEnd()
  if (CONJUNCTION_TAIL.test(tail)) return CONFIRM_CONJUNCTION_MS
  if (english && EN_CONJUNCTION_TAIL.test(tail.replace(/[.,!?;:]+$/, ''))) return CONFIRM_CONJUNCTION_MS
  if (spokenMs > CONFIRM_LONG_SENTENCE_S * 1000) return CONFIRM_LONG_SENTENCE_MS
  return CONFIRM_MIN_MS
}
/** 静默增量 RMS（判断是否又开口续说）；导出供单测。 */
export function rmsOf(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.sqrt(sum / samples.length)
}

export function createAsrRuntime(options: AsrRuntimeOptions): AsrRuntime {
  const { cacheDir, modelHost, streamingAsrModel, broadcast, senseVoice, silenceMs, senseITN, allowCustomHost, bargeInMode } = options
  /** 设置面板实时进度：记录最近一次 asr-progress（含 VAD/SenseVoice 下载）。 */
  let lastProgress: { file: string; percent: number } | null = null
  const localBroadcast = (event: string, payload: unknown): void => {
    if (event === 'asr-progress') lastProgress = payload as { file: string; percent: number }
    broadcast(event, payload)
  }
  const vadDir = join(cacheDir, VAD_REPO)
  const senseDir = join(cacheDir, SENSE_REPO)
  /** 规范化模型源（下载期读最新设置；非法值回退官方源；白名单由 models.ts 强制）。 */
  const normalizedModelHost = (): string => validateModelHost(modelHost(), allowCustomHost) ?? HOST_PRIMARY
  /** 当前应使用的流式模型（getter 实时读设置；未知值回退 zh）。 */
  const desiredStreamingModel = (): StreamingAsrModel => resolveStreamingAsrModel(streamingAsrModel?.() ?? 'zh')
  const modelDir = (spec: StreamingModelSpec): string => join(cacheDir, spec.repo)
  /** 段对象（epoch = 客户端段身份）。 */
  interface Segment {
    /** B2：本段固定来源与子进程代际（创建后不随热切/新候选改变）。 */
    sourceKind: 'builtin' | 'custom'
    stream: SherpaStream | null
    /** 内置来源：本段固定 recognizer（引用计数由识别器门槛保证）。 */
    rec: SherpaRecognizer | null
    /** 自定义来源：本段固定子进程实例与流 ID。 */
    customInstance: CustomInstance | null
    streamId: string | null
    fed: number
    /** 段级 reset 显式取消：即使之后整会话 reset 清掉 dropped 占位，旧任务也不能再回来。 */
    epochCancelled?: boolean
    /** 本段创建时的流式模型（决定终段尾垫与英文连词端点提示；切模型后旧段仍沿用旧值）。 */
    model: StreamingAsrModel
    /** 本段创建时所用流式模型的定稿尾垫（秒）；切模型后旧段仍用旧值。 */
    padSec: number
    vad: SherpaVad | null
    silenceMs: number
    /** P2-2：VAD 段完成后的待确认端点（仅语义需升档时存在）。 */
    pendingEndpoint: { at: number; confirmMs: number; textAtPending: string } | null
    /** 上次 partial 文本（P2-2 无新实词提前判完判据）。 */
    lastText: string
    /** P4-1：本段全量样本（16k f32；SenseVoice 定稿重译用）。 */
    allSamples: Float32Array[]
    /** 最近一次 feed 时刻（host 侧超时回收判定）。 */
    lastActivity: number
    /** WASM 句柄释放标记（幂等守卫：防 decode 让出/并发 reset/dispose 触发 double-free 或 UAF）。 */
    freed: boolean
  }
  const freeSegment = (s: Segment): void => {
    if (s.freed) return
    s.freed = true
    try {
      s.vad?.free?.()
    } catch {
      // ignore
    }
    if (s.sourceKind === 'custom') {
      // 自定义流经子进程释放（final 成功时子进程已自行释放，streamId 会被清空）。
      // 只用指定 streamId 清理本段拥有的流；队列满时由宿主串行重试，且不清别的会话。
      scheduleCustomStreamReset(s.customInstance, s.streamId)
      s.streamId = null
      if (s.customInstance) {
        const inst = s.customInstance
        s.customInstance = null
        releaseCustomInstance(inst)
      }
    } else if (s.stream) {
      try {
        s.stream.free()
      } catch {
        // ignore
      }
    }
  }
  /** 后台模型下载取消控制器：dispose 时中止在途下载（防热重载后台残留）。 */
  const dlAbort = new AbortController()
  /** 按 (sessionId, epoch) 串行化 feedRaw：防止 decode yieldToLoop / ensureSessionVad 让出期间
   *  同段并发 partial/final 交错读写或释放同一 WASM stream。 */
  const segChains = new Map<string, Promise<void>>()
  const withSegLock = async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    const prev = segChains.get(key) ?? Promise.resolve()
    let release!: () => void
    const next = new Promise<void>((r) => {
      release = r
    })
    const tail = prev.then(() => next)
    segChains.set(key, tail)
    await prev
    try {
      return await fn()
    } finally {
      release()
      if (segChains.get(key) === tail) segChains.delete(key)
    }
  }
  /** 进行中的段：sessionId -> epoch -> 段对象。改嵌套 Map（弃 sessionId#epoch 字符串拼接）：
   *  epoch 单调 + 按 sessionId 分组，天然消除「# 分隔符」与「前缀清理跨会话误清」两类边界。 */
  const segments = new Map<string, Map<number, Segment>>()
  /** 已定稿文本缓存：sessionId -> epoch -> 文本。finalize 幂等 + 客户端对瞬时失败的
   *  final 重试时返回同文；同时作废「定稿后迟到 partial 重建幽灵段」。 */
  const finalized = new Map<string, { results: Map<number, Transcript>; updated: number }>()
  /** 定稿进行中：sessionId -> epoch -> Promise<text>。并发 final（客户端重试撞上首发
   *  定稿的 senseP 窗口）共享同一结果，防「首发已删段未缓存、重试重建空段」丢句。 */
  const finalizing = new Map<string, Map<number, Promise<Transcript>>>()
  /** 已从 segments 摘除、仍在定稿的在途段（按 session/epoch 取消）。 */
  const finalizingSegments = new Map<string, Map<number, Segment>>()
  const cacheFinal = (sessionId: string, epoch: number, result: Transcript): void => {
    const fm = finalized.get(sessionId)?.results ?? new Map<number, Transcript>()
    fm.set(epoch, result)
    finalized.set(sessionId, { results: fm, updated: Date.now() })
    if (fm.size > 32) {
      const busy = finalizing.get(sessionId)
      for (const [k] of fm) {
        if (busy?.has(k)) continue
        fm.delete(k)
        break
      }
    }
  }
  /** 会话 reset 代际（重入/打断递增）：在途 finalize 完成时据此判定是否还能写缓存，
   *  防「重入后 epoch 归零，撞上旧会话陈旧缓存条目返回错误文本」的重入冲突。 */
  const resetGen = new Map<string, number>()

  // ---------------------------------------------------------------------------
  // B2：自定义 zh 本地流式模型（B1 子进程客户端）。
  // 每个段固定来源与子进程代际；宿主主线程绝不创建该模型的内置 recognizer。
  // ---------------------------------------------------------------------------
  const customSnapshot: CustomStreamingAsrSnapshot = options.customStreamingAsr ?? { kind: 'unconfigured' }
  interface CustomInstance {
    generation: number
    client: AsrChildClient
    /** 引用计数：在途 feed（瞬态） + 未完成段（段生命周期）。 */
    refs: number
    dead: boolean
    disposing: boolean
    /** 待按流清理的 streamId（去重登记；队列释放后继续清理，不设固定放弃时限）。 */
    pendingResets: Set<string>
    /** 是否正在串行执行 pendingResets 清理。 */
    resetDraining: boolean
    /** 清理期间发生过队列变化：结束后补一次，避免漏唤醒。 */
    resetWake: boolean
  }
  const customInstances = new Set<CustomInstance>()
  /** 当前已通过 init 探针且仍存活的子进程实例。 */
  let customCurrent: CustomInstance | null = null
  /** 在途 init（候选）Promise：合并并发加载/重试。 */
  let customCandidate: Promise<CustomInstance | null> | null = null
  /** 冷启动期间等待候选结果的段身份：候选失败时把该段登记为终态失败（同 epoch 不重建）。 */
  const customWaiters = new Map<string, { sessionId: string; epoch: number; gen: number }>()
  let customState: AsrCustomState = customSnapshot.kind === 'unconfigured' ? 'off' : 'idle'
  let customReason: string | null = null
  /** 失败后是否允许下一次新段受控重建（模型/配置错误需手动重试，不自动重试）。 */
  let customAutoRetry = true
  let customGeneration = 0
  let customDisposed = false
  let customStreamSeq = 0
  /** 当前实际在用的来源（builtin/custom）；null = 尚未使用。 */
  let currentSource: 'builtin' | 'custom' | null = null

  const customChildOptions = options.customAsrChildOptions ?? {}
  const customManagedPaths = (): string[] => [
    join(cacheDir, MODEL_REPO),
    join(cacheDir, EN_MODEL_REPO),
    join(cacheDir, VAD_REPO),
    join(cacheDir, SENSE_REPO),
    ...(options.extraManagedPaths ?? []).filter((p): p is string => typeof p === 'string' && p.length > 0),
  ]

  const errorCodeOf = (e: unknown): string => {
    if (e instanceof AsrChildError) return e.code
    if (e && typeof e === 'object') {
      const code = (e as { code?: unknown }).code
      if (typeof code === 'string') return code
    }
    return 'asr_child_error'
  }

  /** 子进程致命错误（进程将退出/已退出/协议不可信）；非致命错误只使当前段失败。 */
  const CUSTOM_FATAL_CHILD_CODES: ReadonlySet<string> = new Set([
    'asr_child_exited',
    'asr_child_error',
    'asr_child_timeout',
    'asr_child_protocol_error',
    'asr_child_send_failed',
    'asr_child_kill_failed',
    'asr_child_disposed',
  ])

  /** init 失败 → 稳定原因码 + 是否允许下一新段自动重建（仅子进程瞬时故障允许）。 */
  const classifyInitFailure = (e: unknown): { reason: string; transient: boolean } => {
    const code = errorCodeOf(e)
    switch (code) {
      case 'local_model_path_invalid':
        return { reason: 'custom_model_path_invalid', transient: false }
      case 'local_model_file_missing':
        return { reason: 'custom_model_missing', transient: false }
      case 'local_model_file_changed':
        return { reason: 'custom_model_changed', transient: false }
      case 'local_model_overlap':
        return { reason: 'custom_model_overlap', transient: false }
      case 'local_model_too_large':
        return { reason: 'custom_model_too_large', transient: false }
      case 'local_model_invalid_onnx':
        return { reason: 'custom_model_invalid_onnx', transient: false }
      case 'local_model_external_data':
        return { reason: 'custom_model_external_data', transient: false }
      case 'local_model_metadata_invalid':
        return { reason: 'custom_model_metadata_invalid', transient: false }
      case 'local_model_unsupported':
        return { reason: 'custom_model_unsupported', transient: false }
      case 'local_model_config_invalid':
        return { reason: 'custom_config_invalid', transient: false }
      case 'local_model_init_failed':
        return { reason: 'custom_model_init_failed', transient: false }
      case 'asr_child_timeout':
        return { reason: 'custom_child_timeout', transient: true }
      case 'asr_child_exited':
      case 'asr_child_disposed':
        return { reason: 'custom_child_exited', transient: true }
      case 'asr_child_protocol_error':
        return { reason: 'custom_child_protocol_error', transient: true }
      case 'asr_child_error':
        return { reason: 'custom_child_start_failed', transient: true }
      default:
        return { reason: 'custom_model_init_failed', transient: false }
    }
  }

  /** feed/final 失败 → HTTP 终态码（503/504 segment_lost）。 */
  const classifyFeedFailure = (e: unknown): { failure: AsrFailure; fatal: boolean; reason: string } => {
    const code = errorCodeOf(e)
    if (code === 'asr_child_timeout') {
      return {
        failure: { errorCode: 'asr_custom_segment_lost', status: 504 },
        fatal: true,
        reason: 'custom_child_timeout',
      }
    }
    if (CUSTOM_FATAL_CHILD_CODES.has(code)) {
      return {
        failure: { errorCode: 'asr_custom_segment_lost', status: 503 },
        fatal: true,
        reason: code === 'asr_child_exited' || code === 'asr_child_disposed' ? 'custom_child_exited' : 'custom_child_lost',
      }
    }
    return {
      failure: { errorCode: 'asr_custom_segment_lost', status: 503 },
      fatal: false,
      reason: 'custom_segment_lost',
    }
  }

  const maybeDisposeCustomInstance = (inst: CustomInstance): void => {
    if (customDisposed) return
    if (inst === customCurrent) return
    if (inst.refs > 0 || inst.disposing) return
    inst.disposing = true
    inst.pendingResets.clear()
    customInstances.delete(inst)
    void inst.client.dispose().catch(() => undefined)
  }

  const retainCustomInstance = (inst: CustomInstance): void => {
    inst.refs++
  }

  const releaseCustomInstance = (inst: CustomInstance): void => {
    inst.refs = Math.max(0, inst.refs - 1)
    maybeDisposeCustomInstance(inst)
  }

  const markCustomInstanceDead = (inst: CustomInstance, reason: string): void => {
    if (inst.dead) return
    inst.dead = true
    inst.pendingResets.clear()
    if (customCurrent === inst) {
      customCurrent = null
      if (!customDisposed) {
        customState = 'failed'
        customReason = reason
        customAutoRetry = true
      }
    }
    maybeDisposeCustomInstance(inst)
  }

  const customInstanceAlive = (inst: CustomInstance): boolean => {
    if (inst.dead || inst.disposing) return false
    if (inst.client.exited) {
      markCustomInstanceDead(inst, 'custom_child_exited')
      return false
    }
    return true
  }

  /**
   * 串行清理某实例登记的待清理流（只清指定 streamId，绝不无 streamId 清全部）。
   * B1 客户端 pending 上限为 2：队列满时 reset 被本地拒绝（asr_child_busy）→ 保留登记项，
   * 等 onPendingChange 回调（队列释放）后继续；不轮询、不设固定放弃时限。
   * 子进程退出/替换/被 dispose 时清空登记（流随进程回收）。
   */
  const drainCustomStreamResets = (inst: CustomInstance): void => {
    if (inst.resetDraining) return
    if (customDisposed || inst.dead || inst.disposing) {
      inst.pendingResets.clear()
      return
    }
    if (inst.pendingResets.size === 0) return
    inst.resetDraining = true
    inst.resetWake = false
    void (async () => {
      try {
        while (inst.pendingResets.size > 0 && !customDisposed && !inst.dead && !inst.disposing) {
          const streamId = inst.pendingResets.values().next().value as string | undefined
          if (streamId === undefined) break
          try {
            await inst.client.reset(streamId)
            inst.pendingResets.delete(streamId)
          } catch (e) {
            const code = errorCodeOf(e)
            if (code === 'asr_child_busy') {
              // 队列满：保留登记，等 pending 变化回调再次唤醒；不设放弃时限。
              return
            }
            if (CUSTOM_FATAL_CHILD_CODES.has(code) || inst.client.exited) {
              // 子进程终止/替换：流随进程回收，剩余待清理项自然作废。
              inst.pendingResets.clear()
              return
            }
            // 其他应用错误（如 invalid_request）：按流无法清理，丢弃该项避免无限重试。
            inst.pendingResets.delete(streamId)
          }
        }
      } finally {
        inst.resetDraining = false
        if (inst.resetWake) {
          inst.resetWake = false
          if (inst.pendingResets.size > 0 && !customDisposed && !inst.dead && !inst.disposing) {
            queueMicrotask(() => drainCustomStreamResets(inst))
          }
        }
      }
    })()
  }

  const scheduleCustomStreamReset = (inst: CustomInstance | null, streamId: string | null): void => {
    if (!inst || !streamId || customDisposed) return
    if (inst.dead || inst.disposing) return
    inst.pendingResets.add(streamId)
    drainCustomStreamResets(inst)
  }

  /** 启动一个候选子进程：校验 + 加载 + 探针，全部成功才算 ready；失败保留旧实例。 */
  const startCustomCandidate = (): Promise<CustomInstance | null> => {
    if (customCandidate) return customCandidate
    if (customDisposed) return Promise.resolve(null)
    if (customSnapshot.kind === 'invalid') {
      customState = 'failed'
      customReason = 'custom_config_invalid'
      customAutoRetry = false
      return Promise.resolve(null)
    }
    if (customSnapshot.kind !== 'configured') return Promise.resolve(null)
    const config = customSnapshot.config
    customState = 'loading'
    customReason = null
    const run = (async (): Promise<CustomInstance | null> => {
      const gen = ++customGeneration
      let inst: CustomInstance | null = null
      const client = createAsrChildClient({
        ...customChildOptions,
        onPendingChange: (pending) => {
          customChildOptions.onPendingChange?.(pending)
          if (inst) {
            inst.resetWake = true
            drainCustomStreamResets(inst)
          }
        },
      })
      inst = {
        generation: gen,
        client,
        refs: 0,
        dead: false,
        disposing: false,
        pendingResets: new Set<string>(),
        resetDraining: false,
        resetWake: false,
      }
      const created = inst
      customInstances.add(created)
      try {
        await client.init({
          dir: config.dir,
          encoder: config.encoder,
          decoder: config.decoder,
          joiner: config.joiner,
          tokens: config.tokens,
          cacheDir,
          managedPaths: customManagedPaths(),
          // 自定义 zh 的尾垫与当前内置 zh 一致（0.5s）。
          padSec: STREAMING_MODELS.zh.finalizePadSec,
        })
        if (customDisposed) {
          created.dead = true
          created.pendingResets.clear()
          void client.dispose().catch(() => undefined)
          return null
        }
        if (client.exited) throw new AsrChildError('asr_child_exited')
        const old = customCurrent
        customCurrent = created
        customState = 'ready'
        customReason = null
        customAutoRetry = true
        customWaiters.clear()
        if (old && old !== created) maybeDisposeCustomInstance(old)
        return created
      } catch (e) {
        created.dead = true
        created.pendingResets.clear()
        const info = classifyInitFailure(e)
        // 候选失败：旧可用实例只继续服务其已有旧段，不再接新段（新段按当前目标选源）。
        const demoted = customCurrent
        if (demoted) customCurrent = null
        if (!customDisposed) {
          customState = 'failed'
          customReason = info.reason
          customAutoRetry = info.transient
        }
        if (demoted) maybeDisposeCustomInstance(demoted)
        // 冷启动失败：等待中的段写入 unavailable 终态，同 epoch 不允许再次触发 init。
        for (const waiter of customWaiters.values()) {
          if (customDisposed) continue
          if ((resetGen.get(waiter.sessionId) ?? 0) !== waiter.gen) continue
          // 段终态优先：已成功/已作废/在途 final 的段不得被候选失败覆盖。
          if (finalized.get(waiter.sessionId)?.results.get(waiter.epoch) !== undefined) continue
          if (finalizing.get(waiter.sessionId)?.has(waiter.epoch)) continue
          // 同 epoch 已有活跃段（可能是切换后的内置 en 段）：旧候选失败不得覆盖其段终态。
          if (segments.get(waiter.sessionId)?.has(waiter.epoch)) continue
          if (finalizingSegments.get(waiter.sessionId)?.has(waiter.epoch)) continue
          cacheFinal(waiter.sessionId, waiter.epoch, {
            text: '',
            model: 'zh',
            failure: { errorCode: 'asr_custom_unavailable', status: 503 },
          })
        }
        customWaiters.clear()
        customInstances.delete(created)
        void client.dispose().catch(() => undefined)
        return null
      }
    })()
    customCandidate = run
    run.finally(() => {
      if (customCandidate === run) customCandidate = null
    }).catch(() => undefined)
    return run
  }

  type CustomAcquire =
    | { kind: 'loading' }
    | { kind: 'unavailable'; reason: string }
    | { kind: 'custom'; instance: CustomInstance; release: () => void }

  /** 获取自定义来源（除非 final 请求否则不等待 init：partial 走 202 loading）。 */
  const acquireCustomSource = async (
    finalRequest: boolean,
    waiter?: { sessionId: string; epoch: number; gen: number },
  ): Promise<CustomAcquire> => {
    if (customCurrent) {
      if (customInstanceAlive(customCurrent)) {
        const inst = customCurrent
        retainCustomInstance(inst)
        return { kind: 'custom', instance: inst, release: () => releaseCustomInstance(inst) }
      }
      // customInstanceAlive 已把死亡实例摘除并置 failed。
    }
    if (customDisposed) return { kind: 'loading' }
    if (customSnapshot.kind === 'invalid') {
      customState = 'failed'
      customReason = 'custom_config_invalid'
      customAutoRetry = false
      return { kind: 'unavailable', reason: 'custom_config_invalid' }
    }
    if (customSnapshot.kind !== 'configured') return { kind: 'unavailable', reason: 'custom_config_invalid' }
    if (customState === 'failed' && !customAutoRetry) {
      return { kind: 'unavailable', reason: customReason ?? 'custom_model_init_failed' }
    }
    const candidate = customCandidate ?? startCustomCandidate()
    if (!finalRequest) {
      if (waiter) customWaiters.set(`${waiter.sessionId}\u0000${waiter.epoch}`, waiter)
      return { kind: 'loading' }
    }
    const inst = await candidate
    if (customDisposed) return { kind: 'loading' }
    if (inst && customInstanceAlive(inst)) {
      retainCustomInstance(inst)
      return { kind: 'custom', instance: inst, release: () => releaseCustomInstance(inst) }
    }
    return { kind: 'unavailable', reason: customReason ?? 'custom_model_init_failed' }
  }

  let recognizer: SherpaRecognizer | null = null
  /**
   * M-2（Issue #15 R2）：dispose 后禁止 zipformer recognizer 懒重建。
   *
   * 漏洞（与 senseDisposed/M7① 同型，但 zipformer 侧此前没有守卫）：dispose() 只 free
   * **当时已存在**的 recognizer；而在途的 ensureModels()（首用要下 153MB encoder，窗口
   * 以秒计）完成后，getRecognizer 会新建 recognizer 并赋值回闭包——这个 dispose 完全
   * 不知道的 ~150MB WASM 块再无人 free（热重载每代泄漏一块，长命 host 进程内线性累积）。
   * 修法：dispose 置位本标志；getRecognizer 在 await 之后、创建之前判序，已 dispose
   * 则返回 null，绝不新建（与 senseDisposed 相同的「完成前判序」思路）。
   */
  let recognizerDisposed = false
  let recognizerModel: StreamingAsrModel | null = null
  /** 识别器引用计数：feed（含 finalize 等待）与预热取到 recognizer 后持有；>0 时禁止切换/free。 */
  let recognizerRefs = 0
  /** 串行化 recognizer 获取/切换（含模型下载），避免并发调用各自 free/create。 */
  let recognizerChain: Promise<void> = Promise.resolve()
  /** 本 runtime 已通过 SHA256 校验的流式模型（切回旧模型免重复校验）。 */
  const readyModels = new Set<StreamingAsrModel>()
  /** 按模型的下载失败退避（与 vad/sense 一致：60s 内不重试）。 */
  const failUntil = new Map<StreamingAsrModel, number>()
  /** 串行化模型下载，避免并发 ensure 重复下载/进度混淆。 */
  let modelLoadChain: Promise<void> = Promise.resolve()
  /** 同模型的并发 ensure 复用同一 promise（否则每个 100ms partial 都会向 loadChain 塞一次空转）。 */
  const ensureInFlight = new Map<StreamingAsrModel, Promise<boolean>>()

  const ensureModels = (model: StreamingAsrModel): Promise<boolean> => {
    const inflight = ensureInFlight.get(model)
    if (inflight) return inflight
    const run = modelLoadChain.then(async (): Promise<boolean> => {
      if (readyModels.has(model)) return true
      if (Date.now() < (failUntil.get(model) ?? 0)) return false
      const spec = STREAMING_MODELS[model]
      const specDir = modelDir(spec)
      // 逐文件 ensure：已存在则校验 SHA256（篡改/损坏自愈重下），缺失则懒下载。
      // 不能只查存在性就跳过——否则损坏模型绕过校验被 recognizer 加载后崩溃。
      for (const f of spec.files) {
        if (!(await ensureModelFile({ repo: spec.repo, repoDir: specDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal }))) {
          failUntil.set(model, Date.now() + 60000)
          broadcast('asr-error', { file: f.file })
          return false
        }
      }
      readyModels.add(model)
      broadcast('asr-ready', { model })
      return true
    })
    modelLoadChain = run.then(() => undefined, () => undefined)
    const result = run.finally(() => {
      lastProgress = null // I-13：成功/失败都清，否则设置面板永久显示「下载中 x%」遮蔽失败态
    })
    ensureInFlight.set(model, result)
    const clear = (): void => {
      if (ensureInFlight.get(model) === result) ensureInFlight.delete(model)
    }
    result.then(clear, clear)
    return result
  }
  /** 新模型文件是否已全部落盘（用于区分「已缓存→可立即切换」与「需下载→后台准备、旧模型继续服务」）。 */
  const modelFilesPresent = (model: StreamingAsrModel): boolean => {
    const spec = STREAMING_MODELS[model]
    const dir = modelDir(spec)
    return spec.files.every((f) => {
      try {
        const st = statSync(join(dir, f.file))
        return st.isFile() && st.size > 0
      } catch {
        return false
      }
    })
  }

  /**
   * 获取当前模型 recognizer，并加一引用（调用方必须 releaseRecognizer）。
   * 切换模型只在没有任何引用/进行中段时发生（在途 finalize 的 feed 持有引用，覆盖 reset
   * 清空 finalizing 登记的窗口）；否则继续用旧模型，待旧段/定稿结束后的下一次调用再切
   * （I1：in-flight finalize 的旧 recognizer 引用不可被 free）。
   */
  const getRecognizer = (target: StreamingAsrModel): Promise<SherpaRecognizer | null> => {
    const run = recognizerChain.then(async (): Promise<SherpaRecognizer | null> => {
      // M-2：入口判序——dispose 之后不得再起 recognizer 初始化。
      if (recognizerDisposed) return null
      // B2：目标必须由调用方在来源选择时一次捕获后传入（队列内不得重读语言设置）。
      const wanted = target
      // 自定义 zh 配置存在时绝不创建/下载内置中文 recognizer（新段只能走 child 或明确失败）。
      if (wanted === 'zh' && customSnapshot.kind !== 'unconfigured') return null
      if (recognizer && recognizerModel === wanted) {
        recognizerRefs++
        return recognizer
      }
      if (recognizer && (recognizerRefs > 0 || segments.size > 0)) {
        recognizerRefs++
        return recognizer
      }
      const old = recognizer
      const alreadyReady = readyModels.has(wanted)
      // 目标模型尚需下载时，不阻塞已有 recognizer：后台开始准备，当前继续用旧模型服务；
      // 下载完成后下一次空闲切换。否则切 en 的慢下载/失败会一并冻结仍在工作的中文识别。
      if (old && !alreadyReady && !modelFilesPresent(wanted)) {
        void ensureModels(wanted).catch(() => undefined)
        recognizerRefs++
        return old
      }
      // 文件已缓存时等待 SHA 校验（很快）；首次无旧模型时也等待加载/下载。
      if (!alreadyReady && !(await ensureModels(wanted))) {
        if (recognizerDisposed) return null
        if (old) {
          recognizerRefs++
          return old
        }
        return null
      }
      // M-2：await 期间 dispose 可能已到达（首用下载窗口以秒计）——此时绝不新建。
      if (recognizerDisposed) return null
      const spec = STREAMING_MODELS[wanted]
      const dir = modelDir(spec)
      const created = createOnlineRecognizer({
        modelConfig: {
          transducer: {
            encoder: join(dir, spec.encoder),
            decoder: join(dir, spec.decoder),
            joiner: join(dir, spec.joiner),
          },
          tokens: join(dir, spec.tokens),
          numThreads: 4,
          provider: 'cpu',
          debug: 0,
        },
      })
      // 新 recognizer 创建成功后才释放旧实例；创建抛错时旧实例与 recognizerModel 都保持不变。
      if (old) {
        try {
          old.free()
        } catch {
          // ignore
        }
        recognizer = null
        recognizerModel = null
      }
      recognizer = created
      recognizerModel = wanted
      recognizerRefs++
      return created
    })
    recognizerChain = run.then(() => undefined, () => undefined)
    return run
  }

  const releaseRecognizer = (): void => {
    if (recognizerRefs > 0) recognizerRefs--
  }

  type RecognitionAcquire =
    | { kind: 'loading' }
    | { kind: 'unavailable'; reason: string }
    | { kind: 'builtin'; rec: SherpaRecognizer; release: () => void }
    | { kind: 'custom'; instance: CustomInstance; release: () => void }

  /**
   * B2：新段的来源选择（旧段由 feedRaw 的固定来源快路径继续服务，不经过这里）。
   * - en 永远内置 Kroko（不因旧自定义段仍有引用而返回自定义）；
   * - zh 且配置了自定义 → 只能 child 或明确失败，绝不复用旧内置 en / 内置 zh；
   * - zh 未配置 → 既有内置 zh/en 切换门槛不变。
   * 语言目标与内置 recognizer 初始化使用同一次捕获的 wanted（队列内不重读设置）。
   */
  const acquireRecognitionSource = async (
    finalRequest: boolean,
    waiter: { sessionId: string; epoch: number; gen: number },
  ): Promise<RecognitionAcquire> => {
    if (recognizerDisposed) return { kind: 'loading' }
    const wanted = desiredStreamingModel()
    const customTarget = wanted === 'zh' && customSnapshot.kind !== 'unconfigured'
    if (!customTarget) {
      // 目标为内置（en 或未配置自定义时的 zh）；只使用这次捕获的 wanted。
      const rec = await getRecognizer(wanted)
      if (!rec) {
        if (recognizerDisposed) return { kind: 'loading' }
        // 内置 en 加载失败按既有语义返回 loading/无识别器（不退回自定义）。
        return { kind: 'loading' }
      }
      currentSource = 'builtin'
      return { kind: 'builtin', rec, release: releaseRecognizer }
    }
    // 目标为自定义 zh：新段必须走 child 或明确失败；不得回退旧内置 en/zh。
    const acquired = await acquireCustomSource(finalRequest, waiter)
    if (acquired.kind === 'loading') return acquired
    if (acquired.kind === 'unavailable') return acquired
    currentSource = 'custom'
    return acquired
  }

  // --- P2-1 Silero VAD：独立懒下载（失败仅降级端点提示，不阻塞 ASR）。 ---
  let vadModelReady = false
  let vadLoading: Promise<string | null> | null = null
  /** 性能修复：VAD 下载失败退避（60s 内不重试）——否则源不可达时每拍 partial 都重试下载，增量识别被拖慢数百 ms。 */
  let vadFailAt = 0
  const ensureVadModel = async (): Promise<string | null> => {
    if (vadModelReady) return join(vadDir, VAD_FILES[0].file)
    if (Date.now() < vadFailAt) return null
    if (!vadLoading) {
      vadLoading = (async () => {
        for (const f of VAD_FILES) {
          if (!(await ensureModelFile({ repo: VAD_REPO, repoDir: vadDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal }))) {
            vadFailAt = Date.now() + 60000
            return null
          }
        }
        vadModelReady = true
        return join(vadDir, VAD_FILES[0].file)
      })().finally(() => {
        vadLoading = null
        lastProgress = null // I-13：成功/失败都清，否则设置面板永久显示「下载中 x%」遮蔽失败态
      })
    }
    return vadLoading
  }
  /** Silero VAD 实例工厂（端点 VAD 与检测 VAD 共用，threshold 可调）。 */
  const newVad = (vadPath: string, threshold = 0.5, minSilenceDuration = 0.5): SherpaVad =>
    createVad({
      sileroVad: {
        model: vadPath,
        threshold,
        minSilenceDuration,
        minSpeechDuration: 0.25,
        maxSpeechDuration: 20,
        windowSize: 512,
      },
      sampleRate: 16000,
      numThreads: 1,
      provider: 'cpu',
      debug: 0,
      bufferSizeInSeconds: 30,
    })
  /** 为会话惰性创建 Silero VAD（每段一次；模型缺失返回 null = 客户端静音兜底）。 */
  const ensureSessionVad = async (seg: Segment): Promise<SherpaVad | null> => {
    if (seg.freed || recognizerDisposed) return null
    if (seg.vad) return seg.vad
    const vadPath = await ensureVadModel()
    if (!vadPath || seg.freed || recognizerDisposed) return null
    if (seg.vad) return seg.vad
    // 端点 VAD 的静音阈值跟随设置（秒）：默认 1500ms，给思考停顿留空间；
    // 检测 VAD（打断）仍用短阈值 0.35 + 默认 0.5s，与断句解耦。
    seg.vad = newVad(vadPath, 0.5, seg.silenceMs / 1000)
    return seg.vad
  }
  /** 播放期检测通道 VAD 池：按会话独立实例（跨段纪元存活）。只喂 vadOnly 音频，
   *  不与端点 VAD 共享状态——朗读期回声/人声若混入端点 VAD 会污染断句判定。 */
  const detectVads = new Map<string, SherpaVad>()
  /** 检测 VAD 最近使用时刻（90s 清扫依据；reset/dispose 之外的生命周期兜底）。 */
  const detectVadLastUse = new Map<string, number>()
  const ensureDetectVad = async (sessionId: string): Promise<SherpaVad | null> => {
    if (recognizerDisposed) return null
    const existing = detectVads.get(sessionId)
    if (existing) return existing
    const vadPath = await ensureVadModel()
    if (!vadPath || recognizerDisposed) return null
    const existingAfter = detectVads.get(sessionId)
    if (existingAfter) return existingAfter
    // 检测 VAD 更灵敏（0.35 vs 端点 0.5）：打断要抓轻声/正常音量的人声前沿，
    // 0.5 会让 VAD 闪烁（真→假→真），confirmMs 飙到 1~2.7s。端点 VAD 仍 0.5（断句保守）。
    const vad = newVad(vadPath, 0.35)
    detectVads.set(sessionId, vad)
    return vad
  }

  // --- P4-1 SenseVoice 定稿重译：懒下载 + 懒创建（失败自然降级 zipformer 定稿）。 ---
  let senseModelReady = false
  let senseLoading: Promise<string | null> | null = null
  /** I1：SenseVoice 下载失败退避（失败后 60s 内不再尝试，防每句定稿卡 228MB 下载）。 */
  let senseFailAt = 0
  /** B4：SenseVoice worker 创建失败退避（60s），防每拍 partial（~200ms）无限 fork 崩溃风暴。 */
  let senseWorkerFailAt = 0
  const ensureSenseModel = async (): Promise<string | null> => {
    if (senseModelReady) return join(senseDir, SENSE_FILES[0].file)
    if (Date.now() < senseFailAt) return null
    if (!senseLoading) {
      senseLoading = (async () => {
        for (const f of SENSE_FILES) {
          if (!(await ensureModelFile({ repo: SENSE_REPO, repoDir: senseDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal }))) {
            senseFailAt = Date.now() + 60000
            return null
          }
        }
        senseModelReady = true
        return join(senseDir, SENSE_FILES[0].file)
      })().finally(() => {
        senseLoading = null
        lastProgress = null // I-13：成功/失败都清，否则设置面板永久显示「下载中 x%」遮蔽失败态
      })
    }
    return senseLoading
  }
  // —P4-1（离主线程）SenseVoice 解码跑在 worker 线程：主线程只做消息 RPC。—
  // worker 崩溃/退出/终止后置 null，下次调用懒重建（期间降级 zipformer）。
  let senseWorker: SenseWorkerClient | null = null
  let senseWorkerSyncing: Promise<SenseWorkerClient | null> | null = null
  /** 批 2：上次建 worker 用的 language+ITN 指纹；变化触发 terminate+重建。 */
  let senseWorkerLangKey = ''
  let senseDisposed = false
  const getSenseWorker = async (): Promise<SenseWorkerClient | null> => {
    if (!senseVoice()) return null // P4：开关关闭 → 只用流式 zipformer
    if (senseDisposed) return null
    // 批 7O：语言已固定 'auto'（批 7M 砍 recognitionLanguage），指纹仅剩 ITN 一维——
    // buildSenseLangKey 内联为 `auto\0{itn}`（asr-sense-key.ts 半死模块收缩）。
    const langKey = `auto\u0000${senseITN() ? '1' : '0'}`
    // 批 2：lang 变化 → 终止旧 worker（createSenseWorkerClient 已 reject pending，见 sense-worker.ts:135）
    if (senseWorker && langKey !== senseWorkerLangKey) {
      void senseWorker.terminate()
      senseWorker = null
      senseWorkerSyncing = null
    }
    if (senseWorker) return senseWorker
    if (Date.now() < senseWorkerFailAt) return null
    if (senseWorkerSyncing && langKey === senseWorkerLangKey) return senseWorkerSyncing
    const myLangKey = langKey
    senseWorkerLangKey = myLangKey
    const syncP = (async () => {
      // M7①：dispose 已到达则根本不要起初始化（含其后的模型 ensure 与 fork）。
      if (senseDisposed) return null
      const sensePath = await ensureSenseModel()
      if (!sensePath || senseDisposed || senseWorkerLangKey !== myLangKey) return null
      try {
        // worker 文件与 lib/index.js 同级：相对 bundle 所在目录解析，转绝对路径（Node 拒绝 file:// 字符串）。
        const workerPath = fileURLToPath(new URL('./sense-worker.mjs', import.meta.url))
        const w = new Worker(workerPath, {
          workerData: {
            sherpaModule: 'sherpa-onnx',
            modelDir: senseDir,
            language: 'auto',
            useITN: myLangKey.endsWith('1') ? 1 : 0,
          },
        })
        const client = createSenseWorkerClient(w)
        // 崩溃/退出自动重建：清引用后下次 getSenseWorker 懒重建（防永久降级 zipformer）。
        client.onDeath(() => {
          if (senseWorker === client) {
            senseWorker = null
            senseWorkerSyncing = null // 清同步位：否则下次 getSenseWorker 命中旧的已解析 promise，永久降级 zipformer
            senseWorkerLangKey = '' // 清 lang 指纹：下次重建用最新设置
          }
        })
        // 建 recognizer（worker 内 create；主线程只等回执，不阻塞事件循环）。
        if (!(await client.request('create'))) {
          await client.terminate()
          throw new Error('sense worker create returned false')
        }
        // M7① / B4：create 期间 dispose 或配置变更可能已到达。此时绝不赋值、直接销毁。
        if (senseDisposed || senseWorkerLangKey !== myLangKey) {
          await client.terminate()
          return null
        }
        senseWorker = client
        return client
      } catch (e) {
        senseWorkerFailAt = Date.now() + 60000
        console.warn('[dsh-voice-mode] SenseVoice worker init failed: ' + redactSecrets(e))
        // A1 审计 Minor：静默降级到 FunASR 时用户无感知（质量变了但无解释）。
        // 走 SSE 下行提示（瞬态、不阻断识别）。
        broadcast?.('asr-notice', { code: 'sense_degraded' })
        return null
      }
    })().finally(() => {
      // 未产出时清空同步位，令下次调用可重建（否则恒 null）。
      if (senseWorkerSyncing === syncP && (!senseWorker || senseDisposed)) senseWorkerSyncing = null
    })
    senseWorkerSyncing = syncP
    return syncP
  }
  /** P4-1：整段 PCM → worker 内 SenseVoice 离线定稿（失败返回 null，上层降级 zipformer）。 */
  const senseTranscribe = async (allSamples: Float32Array[]): Promise<string | null> => {
    try {
      const worker = await getSenseWorker()
      if (!worker) return null
      const total = allSamples.reduce((acc, c) => acc + c.length, 0)
      if (total === 0) return null
      const buf = new Float32Array(total)
      let off = 0
      for (const c of allSamples) {
        buf.set(c, off)
        off += c.length
      }
      // fetch 侧 Promise.race(10s) 在 worker 异步回执下真正可触发（主线程不被 decode 占住）。
      return await worker.request('decode', buf)
    } catch (e) {
      console.warn('[dsh-voice-mode] SenseVoice re-transcribe failed: ' + redactSecrets(e))
      return null
    }
  }

  const feedRaw = async (
    sessionId: string,
    samples: Float32Array,
    final: boolean,
    offset = 0,
    epoch = 0,
    manualPressed = false,
  ): Promise<AsrResult> => {
    // 批 7N（ADR-0006）：manual 模式下用户必须按住 mic/Ctrl 才允许 feed 入流。
    // 外放回声不会触发 VAD 自动打断，但常规 ASR 仍会拾取回声入段——所以 manual 模式
    // 默认拒绝未按住帧（防御性服务端守卫；客户端 asr.ts:handleAudio 已先做同样守卫）。
    // auto 模式不限制（保持原行为不变；不变量 I2 不动）。
    if (bargeInMode() === 'manual' && !manualPressed) {
      return { text: '' }
    }
    // 在首个 await 前绑定请求所属会话，等识别器或同段锁时都可能 reset 并复用段号。
    const myGen = resetGen.get(sessionId) ?? 0
    const segmentSilence = silenceMs()
    const stale = (): boolean => recognizerDisposed || (resetGen.get(sessionId) ?? 0) !== myGen
    // 段终态优先于来源选择：已成功/已作废/失败缓存与在途 final 都在获取来源前返回，
    // 避免子进程退出/候选失败/语言切换时覆盖已成功 final 或重建半段。
    if (!recognizerDisposed) {
      const earlyCached = finalized.get(sessionId)?.results.get(epoch)
      if (earlyCached !== undefined) {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return { text: '', dropped: true }
        return earlyCached
      }
      const earlyInflight = finalizing.get(sessionId)?.get(epoch)
      if (earlyInflight) {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return { text: '', dropped: true }
        return await earlyInflight
      }
    }
    // 已有段：来源与子进程代际固定，直接沿用该段的来源（不随新候选/语言切换变化）。
    const sourceForSegment = (seg: Segment): RecognitionAcquire | null => {
      if (seg.sourceKind === 'custom' && seg.customInstance) {
        const inst = seg.customInstance
        retainCustomInstance(inst)
        return { kind: 'custom', instance: inst, release: () => releaseCustomInstance(inst) }
      }
      if (seg.sourceKind === 'builtin' && seg.rec) {
        recognizerRefs++
        const rec = seg.rec
        return { kind: 'builtin', rec, release: releaseRecognizer }
      }
      return null
    }
    const peekSeg = segments.get(sessionId)?.get(epoch)
    let acquired: RecognitionAcquire | null = peekSeg ? sourceForSegment(peekSeg) : null
    if (!acquired) acquired = await acquireRecognitionSource(final, { sessionId, epoch, gen: myGen })
    const releaseAcquired = (): void => {
      if (acquired && (acquired.kind === 'builtin' || acquired.kind === 'custom')) acquired.release()
    }
    // 来源等待结束后先核对代际：整场 reset/重入后旧请求只能明确取消，不得返回新代会话的结果。
    if (recognizerDisposed || (resetGen.get(sessionId) ?? 0) !== myGen) {
      releaseAcquired()
      return { text: '', dropped: true }
    }
    // 等待期间该 epoch 可能已成功/失败/作废或进入在途 final：优先返回已有终态，避免先 202/串取新结果。
    {
      const cachedNow = finalized.get(sessionId)?.results.get(epoch)
      if (cachedNow !== undefined) {
        releaseAcquired()
        return cachedNow
      }
      const inflightNow = finalizing.get(sessionId)?.get(epoch)
      if (inflightNow) {
        releaseAcquired()
        return await inflightNow
      }
    }
    // 来源等待期间同 epoch 可能已被其他来源请求建立为活跃段（如切 en 后同 epoch 已有正常段）：
    // 按当前段归属继续，不得返回 loading/503 或让旧候选失败覆盖该段。
    if (acquired.kind === 'loading' || acquired.kind === 'unavailable') {
      const segNow = segments.get(sessionId)?.get(epoch)
      const segSource = segNow ? sourceForSegment(segNow) : null
      if (segSource) {
        releaseAcquired()
        acquired = segSource
      }
    }
    if (acquired.kind === 'loading') return { text: '', loading: true }
    if (acquired.kind === 'unavailable') {
      const failureResult: Transcript = {
        text: '',
        model: 'zh',
        failure: { errorCode: 'asr_custom_unavailable', status: 503 },
      }
      // 终态失败按段缓存：同 epoch 重试不再触发 init/重建（下一新段才允许受控重建）。
      // 若该 epoch 已有成功/作废/在途 final/活跃段，则绝不覆盖。
      if (!stale() && !recognizerDisposed &&
          finalized.get(sessionId)?.results.get(epoch) === undefined &&
          !finalizing.get(sessionId)?.has(epoch) &&
          !segments.get(sessionId)?.has(epoch) &&
          !finalizingSegments.get(sessionId)?.has(epoch)) {
        cacheFinal(sessionId, epoch, failureResult)
      }
      return failureResult
    }
    let releaseSource: (() => void) | null = acquired.release
    let builtinRec: SherpaRecognizer | null = acquired.kind === 'builtin' ? acquired.rec : null
    let customInst: CustomInstance | null = acquired.kind === 'custom' ? acquired.instance : null
    const dropAcquired = (): void => {
      releaseSource?.()
      releaseSource = null
    }
    try {
      if (stale()) return { text: '', dropped: true }
      // 预热 SenseVoice recognizer：说话早期即并行创建（228MB 加载 2-5s 阻塞事件循环，
      // 若拖到 final 同步等待会阻塞宿主响应 → 浏览器链路上游超时兜底 502）。
      // 预热失败静默（final 时如仍未就绪则走 Promise.race 20s 降级 zipformer）。
      // 修复：仅在 senseVoice 开启时预热/下载——关闭时不得下载 228MB 大模型
      // （否则与设置语义「关闭可省模型只走流式识别」矛盾，且冲破总体积预算）。
      if (!final && senseVoice()) {
        // 预热 worker（模型下载 + worker 内 create）：阻塞在 worker 线程，主线程只等回执。
        void getSenseWorker().catch(() => {})
      }
      return await withSegLock(`${sessionId}\u0000${epoch}`, async () => {
        if (stale()) return { text: '', dropped: true }
        // 幂等守卫：该 epoch 已定稿（客户端对瞬时失败的 final 重试 / 定稿后迟到 partial）→
        // 返回缓存文本、不重建流。
        const cached = finalized.get(sessionId)?.results.get(epoch)
        if (cached !== undefined) return cached
        // 并发 final 守卫前置：同 epoch 已在定稿时立刻复用（避免再重建段或重复解码）。
        const existingInflight = finalizing.get(sessionId)?.get(epoch)
        if (final && existingInflight) return await existingInflight
        let sessSegs = segments.get(sessionId)
        if (!sessSegs) {
          sessSegs = new Map<number, Segment>()
          segments.set(sessionId, sessSegs)
        }
        let seg = sessSegs.get(epoch)
        if (!seg) {
          if (samples.length === 0 && final) {
            // 空 final 不应留下空会话 map：否则 `segments.size > 0` 会阻塞模型切换/回收。
            if (sessSegs.size === 0) segments.delete(sessionId)
            return { text: '', dropped: true }
          }
          if (customInst) {
            // 自定义段：不创建宿主 WASM 流；固定子进程实例与流 ID（子进程惰性建流）。
            seg = {
              sourceKind: 'custom',
              stream: null,
              rec: null,
              customInstance: customInst,
              streamId: `c${++customStreamSeq}`,
              fed: 0,
              model: 'zh',
              padSec: STREAMING_MODELS.zh.finalizePadSec,
              vad: null,
              silenceMs: segmentSilence,
              pendingEndpoint: null,
              lastText: '',
              allSamples: [],
              lastActivity: Date.now(),
              freed: false,
            }
            retainCustomInstance(customInst) // 段生命周期固定引用，旧段完成前不释放该代实例
            sessSegs.set(epoch, seg)
          } else if (builtinRec) {
            const segModel = recognizerModel ?? 'zh'
            seg = {
              sourceKind: 'builtin',
              stream: builtinRec.createStream(),
              rec: builtinRec,
              customInstance: null,
              streamId: null,
              fed: 0,
              model: segModel,
              padSec: STREAMING_MODELS[segModel].finalizePadSec,
              vad: null,
              silenceMs: segmentSilence,
              pendingEndpoint: null,
              lastText: '',
              allSamples: [],
              lastActivity: Date.now(),
              freed: false,
            }
            sessSegs.set(epoch, seg)
          } else {
            return { text: '', loading: true }
          }
        } else {
          // 段固定来源：本次外层拿到的来源若与旧段不一致，切回旧段自身的来源引用
          // （旧段/在途 final 不被新候选或语言切换影响）。
          if (seg.sourceKind === 'custom' && seg.customInstance) {
            if (customInst !== seg.customInstance) {
              dropAcquired()
              builtinRec = null
              const inst = seg.customInstance
              retainCustomInstance(inst)
              customInst = inst
              releaseSource = () => releaseCustomInstance(inst)
            }
          } else if (seg.sourceKind === 'builtin' && seg.rec) {
            if (builtinRec !== seg.rec) {
              dropAcquired()
              customInst = null
              recognizerRefs++
              builtinRec = seg.rec
              releaseSource = releaseRecognizer
            }
          }
        }
        seg.lastActivity = Date.now()
        // P1-4 增量上行：samples 为从 offset 开始的段内切片；只喂尚未喂过的部分
        // （兼容旧客户端 offset=0 全量上传；若 final 且无新数据，仅补尾垫）。
        let endpoint = false
        let text = ''
        // 打断根治阶段一：Silero VAD 帧级检测结果（仅非 final 时有意义，VAD 缺失时为 undefined）。
        let isSpeech: boolean | undefined
        let customFinalSamples: Float32Array | null = null
        const segRate = seg.sourceKind === 'builtin' && builtinRec ? builtinRec.config.featConfig.sampleRate : 16000
        if (offset + samples.length > seg.fed) {
          const skip = Math.max(seg.fed - offset, 0)
          const inc = samples.subarray(skip)
          if (seg.freed || recognizerDisposed) return { text: '', dropped: true }
          if (seg.sourceKind === 'custom' && customInst && seg.streamId) {
            // 自定义：增量经子进程解码；final 与最后一段增量合并为一次 final feed
            //（子进程负责补尾垫、inputFinished、排空并释放流）。
            seg.fed = offset + samples.length
            // P4-1：累积本段全量（SenseVoice 定稿重译输入）；有界防御同内置（60s 上限）。
            if (seg.fed <= segRate * 60) seg.allSamples.push(inc)
            if (final) {
              customFinalSamples = inc
            } else {
              let childText: string
              try {
                childText = await customInst.client.feed(seg.streamId, inc, { final: false })
              } catch (e) {
                const info = classifyFeedFailure(e)
                if (info.fatal) markCustomInstanceDead(customInst, info.reason)
                if (stale() || seg.freed) return { text: '', dropped: true }
                const failureResult: Transcript = { text: '', model: seg.model, failure: info.failure }
                // 段失败终态：摘除段并记录失败缓存，同 epoch 不再重建/补喂。
                sessSegs.delete(epoch)
                if (sessSegs.size === 0) segments.delete(sessionId)
                freeSegment(seg)
                cacheFinal(sessionId, epoch, failureResult)
                return failureResult
              }
              if (stale() || seg.freed || seg.epochCancelled) return { text: '', dropped: true }
              text = childText
              seg.lastText = text
            }
          } else if (builtinRec && seg.stream) {
            seg.stream.acceptWaveform(segRate, inc)
            seg.fed = offset + samples.length
            // P4-1：累积本段全量（SenseVoice 定稿重译输入）；有界防御——异常客户端绕过
            // 前端 30s 段上限时，超 60s 不再累积（防无界内存；zipformer 流不受影响）。
            if (seg.fed <= segRate * 60) seg.allSamples.push(inc)
            {
              let n = 0
              while (!seg.freed && !recognizerDisposed && builtinRec.isReady(seg.stream)) {
                builtinRec.decode(seg.stream)
                // 分块让出：大包（全量重发/长段）不再整段霸占事件循环；恢复后必复检 freed/disposed。
                if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop()
              }
            }
            if (seg.freed || recognizerDisposed) return { text: '', dropped: true }
            // 取 ASR 结果（确认窗口的无新实词判据用）。
            text = builtinRec.getResult(seg.stream).text
            seg.lastText = text
          }
          // P2-1/P2-2：同一增量喂 Silero VAD；完整说话段（静音 ≥ 0.5s）完成 → 端点判定。
          // P2-2/P2-3 语义确认窗口：短句保底 CONFIRM_MIN_MS（200ms）；长句 350ms；列举连词结尾升档 800ms。
          // 待确认期间「又开口（RMS 续说）」取消端点；达到 confirmMs 才判完成（不再用 CONFIRM_MIN_MS 短路升档窗口）。
          if (!final) {
            const vad = await ensureSessionVad(seg)
            if (seg.freed || recognizerDisposed) return { text: '', dropped: true }
            if (vad) {
              // 1) 确认窗口内的次批增量：先判续说/到点。
              if (seg.pendingEndpoint) {
                const now = Date.now()
                const rms = rmsOf(inc)
                if (rms > VAD_CONTINUE_RMS) {
                  seg.pendingEndpoint = null // 又开口/续说：取消端点
                } else if (now - seg.pendingEndpoint.at >= seg.pendingEndpoint.confirmMs) {
                  seg.pendingEndpoint = null
                  endpoint = true
                }
              }
              // 2) 喂 VAD，检测新完整段。
              vad.acceptWaveform(inc)
              // 打断根治：isDetected() 为帧级实时「当前是否正在检测到语音」，
              // 随 partial 响应下行，客户端据此驱动打断（已取代 RMS 能量快路径）。
              isSpeech = vad.isDetected()
              if (!vad.isEmpty()) {
                // 取最后一段的语音时长（确认窗口伸缩依据）。
                let spokenMs = 0
                while (!vad.isEmpty()) {
                  const sp = vad.front()
                  spokenMs = (sp.samples.length / 16000) * 1000
                  vad.pop()
                }
                const confirmMs = endpointConfirmMs(seg.lastText, spokenMs, seg.model === 'en')
                if (confirmMs <= 0) {
                  endpoint = true
                } else {
                  seg.pendingEndpoint = { at: Date.now(), confirmMs, textAtPending: seg.lastText }
                }
              }
            }
          }
        }
        if (!final) return { text, model: seg.model, endpoint, isSpeech }
        if (seg.freed || recognizerDisposed) return { text: '', dropped: true }
        // 并发 final 守卫：同 epoch 已在定稿 → 等待并复用其结果。
        const inflightMap = finalizing.get(sessionId)
        const inflightP = inflightMap?.get(epoch)
        if (inflightP) return await inflightP
        // 同步摘除本段（先于 free）：否则 senseP 窗口内 reset()/dispose() 会遍历 segments
        // 对已 free 的 stream/vad 二次释放（WASM double-free Blocker）。
        sessSegs.delete(epoch)
        if (sessSegs.size === 0) segments.delete(sessionId)
        let inflightSegs = finalizingSegments.get(sessionId)
        if (!inflightSegs) {
          inflightSegs = new Map()
          finalizingSegments.set(sessionId, inflightSegs)
        }
        inflightSegs.set(epoch, seg)
        // B4：20s 超时驱逐卡死的 SenseVoice worker，防止后续全部定稿永久头阻塞超时。
        const evictWedgedSenseWorker = (): void => {
          const wedged = senseWorker
          if (wedged) {
            senseWorker = null
            senseWorkerSyncing = null
            void wedged.terminate().catch(() => undefined)
          }
        }
        // 定稿工作封装为 promise 并登记，供并发 final 复用。
        let finalizeP: Promise<Transcript>
        const cleanupFinalizing = (): void => {
          const ff = finalizing.get(sessionId)
          if (ff?.get(epoch) === finalizeP) {
            ff.delete(epoch)
            if (ff.size === 0) finalizing.delete(sessionId)
          }
          const fs = finalizingSegments.get(sessionId)
          if (fs?.get(epoch) === seg) {
            fs.delete(epoch)
            if (fs.size === 0) finalizingSegments.delete(sessionId)
          }
        }
        finalizeP = (async (): Promise<{ text: string; failure?: AsrFailure }> => {
          const all = seg.allSamples
          let senseTimer: ReturnType<typeof setTimeout> | null = null
          const senseP = all.length > 0
            ? Promise.race([
                senseTranscribe(all),
                new Promise<null>((resolve) => {
                  senseTimer = setTimeout(() => { evictWedgedSenseWorker(); resolve(null) }, 20000)
                }),
              ]).finally(() => {
                if (senseTimer) clearTimeout(senseTimer)
              })
            : Promise.resolve(null)
          let settled = seg.lastText
          let failure: AsrFailure | null = null
          try {
            if (seg.sourceKind === 'custom' && customInst) {
              try {
                if (!seg.freed && !recognizerDisposed && seg.streamId) {
                  // 自定义定稿：子进程补 0.5s 尾垫、inputFinished、排空并释放流；空增量仍补尾。
                  const input = customFinalSamples ?? new Float32Array(0)
                  settled = await customInst.client.feed(seg.streamId, input, { final: true })
                  seg.lastText = settled
                  // 成功：子进程已释放该流，无需再按流 reset。
                  seg.streamId = null
                }
              } catch (e) {
                if (!stale() && !seg.freed && !seg.epochCancelled) {
                  const info = classifyFeedFailure(e)
                  if (info.fatal) {
                    // 致命：子进程将退出/已回收，流随进程释放。
                    markCustomInstanceDead(customInst, info.reason)
                    seg.streamId = null
                  }
                  // 非致命（含 final 被 B1 队列入队前拒绝）：保留 streamId，由 freeSegment 按流 reset，
                  // 清理子进程/父端遗留的半流状态。
                  failure = info.failure
                }
              } finally {
                freeSegment(seg)
              }
            } else if (builtinRec) {
              try {
                if (!seg.freed && !recognizerDisposed && seg.stream) {
                  // 定稿：尾垫静音让尾部字 flush 出来（中文 0.5s；Kroko 1.5s，按本段模型固化）。
                  const pad = new Float32Array(Math.round(builtinRec.config.featConfig.sampleRate * seg.padSec))
                  seg.stream.acceptWaveform(builtinRec.config.featConfig.sampleRate, pad)
                  let n = 0
                  while (!seg.freed && !recognizerDisposed && builtinRec.isReady(seg.stream)) {
                    builtinRec.decode(seg.stream)
                    if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop()
                  }
                  if (!seg.freed && !recognizerDisposed) {
                    settled = builtinRec.getResult(seg.stream).text
                  }
                }
              } finally {
                freeSegment(seg)
              }
            } else {
              freeSegment(seg)
            }
          } catch {
            freeSegment(seg)
          }
          if (failure) {
            // 流式定稿失败即段失败终态：不等待/不采用 SenseVoice 结果，避免掩盖外部失败。
            if (senseTimer) clearTimeout(senseTimer)
            void senseP.catch(() => undefined)
            return { text: '', failure }
          }
          const sense = await senseP
          // 空串掩蔽修复：SenseVoice 返回空/空白视同未产出，回退已成功的流式定稿。
          return { text: (sense && sense.trim() ? sense : settled) || '' }
        })().then((outcome): Transcript => {
          const finalText: Transcript = outcome.failure
            ? { text: '', model: seg.model, failure: outcome.failure }
            : { text: outcome.text, model: seg.model }
          const dropped = (): Transcript => {
            cleanupFinalizing()
            return { text: '', model: seg.model, dropped: true }
          }
          if (recognizerDisposed || seg.epochCancelled) return dropped()
          if ((resetGen.get(sessionId) ?? 0) !== myGen) {
            // 已算出的有效文本仍交给客户端原会话迟到找回；失败/空结果按丢弃处理。
            if (outcome.failure || !outcome.text.trim()) return dropped()
            cleanupFinalizing()
            return finalText
          }
          const cachedNow = finalized.get(sessionId)?.results.get(epoch)
          if (cachedNow?.dropped) return dropped()
          cacheFinal(sessionId, epoch, finalText)
          cleanupFinalizing()
          return finalText
        }).catch((e) => {
          // I7 修复：与 .then 同口径校验代际——旧定稿在 reset+新会话 epoch=0 后抛错不得删新登记。
          if (recognizerDisposed || seg.epochCancelled || (resetGen.get(sessionId) ?? 0) !== myGen ||
              finalized.get(sessionId)?.results.get(epoch)?.dropped) {
            cleanupFinalizing()
            return { text: '', dropped: true }
          }
          cleanupFinalizing()
          console.warn('[dsh-voice-mode] finalize failed: ' + redactSecrets(e))
          return { text: '', dropped: true }
        })
        if (!inflightMap) {
          finalizing.set(sessionId, new Map<number, Promise<Transcript>>())
        }
        finalizing.get(sessionId)!.set(epoch, finalizeP)
        return await finalizeP
      })
    } finally {
      releaseSource?.()
    }
  }

  // host 侧超时回收：无活动超 90s 的段（页面崩溃/断电/kill 后悬挂）清理，每 30s 扫一次。
  const sweep = (): void => {
    const now = Date.now()
    for (const [sid, sessSegs] of segments) {
      for (const [epoch, s] of sessSegs) {
        if (now - s.lastActivity > SEGMENT_IDLE_MS) {
          freeSegment(s)
          sessSegs.delete(epoch)
        }
      }
      if (sessSegs.size === 0) segments.delete(sid)
    }
    // final 在异步解码前就会摘除流，不能仅凭空流判断会话已结束。
    // 最近的终态也覆盖短噪声弃段和迟到 partial。清扫恰好落在 reset 后不应令旧流复活。
    // resetGen 保持单调，直到 dispose。每场至多保留最近 32 段。
    for (const [sid, cache] of finalized) {
      if (segments.has(sid) || finalizing.has(sid)) continue
      if (now - cache.updated > SEGMENT_IDLE_MS) finalized.delete(sid)
    }
    // 检测 VAD 清扫：会话 90s 无检测活动即释放（reset/dispose 之外的兜底，
    // 防切换会话/异常退出后旧会话检测 VAD 常驻——对抗审查 Important#4）。
    for (const [sid, at] of detectVadLastUse) {
      if (now - at > SEGMENT_IDLE_MS) {
        try {
          detectVads.get(sid)?.free?.()
        } catch {
          // ignore
        }
        detectVads.delete(sid)
        detectVadLastUse.delete(sid)
      }
    }
  }
  const sweepTimer = setInterval(sweep, 30000)

  // 替换在文本出口统一套用：定稿缓存存原文，重试同一 final 时同样被改写；
  // 仅 final=true 累加命中计数，防 partial 高频刷屏把 onHit 膨胀 10–15 倍。
  const feed: AsrRuntime['feed'] = async (...args) => {
    const out = await feedRaw(...args)
    if (out.dropped || out.failure) return out
    const isFinal = Boolean(args[2])
    return options.replaceText && out.text ? { ...out, text: options.replaceText(out.text, isFinal) } : out
  }

  /** 当前语言目标是否为自定义 zh（en/未配置 → false）。 */
  const customTargetActive = (): boolean =>
    desiredStreamingModel() === 'zh' && customSnapshot.kind !== 'unconfigured'

  /** 自定义预热：只读校验/启动 child，绝不触发内置 zh/en/VAD/SenseVoice 下载循环。 */
  const warmupCustomTarget = (): void => {
    if (customDisposed) return
    if (customSnapshot.kind === 'invalid') {
      customState = 'failed'
      customReason = 'custom_config_invalid'
      customAutoRetry = false
      return
    }
    if (customSnapshot.kind !== 'configured') return
    if (customCurrent && customInstanceAlive(customCurrent)) return
    if (customCandidate) return
    if (customState === 'failed' && !customAutoRetry) return
    void startCustomCandidate()
  }

  /** 实际来源标签（固定标签，不含路径/异常）：目标 custom 失败冷启动时可为 none。 */
  const effectiveSourceLabel = (): AsrSourceLabel => {
    const targetCustom = customTargetActive()
    if (targetCustom) {
      // 新 zh 段只能用当前已通过探针的自定义实例；失败/加载中没有可用来源（不回退旧内置）。
      return customCurrent && customInstanceAlive(customCurrent) ? 'custom' : 'none'
    }
    // 目标为内置（en 或未配置 zh）：旧自定义段仍存活时如实显示其来源，待其结束即内置。
    if (currentSource === 'custom' && !recognizer &&
        [...customInstances].some((inst) => customInstanceAlive(inst) && inst.refs > 0)) {
      return 'custom'
    }
    return 'builtin'
  }

  return {
    feed,
    generation: sessionId => resetGen.get(sessionId) ?? 0,
    detect: async (sessionId, samples) => {
      // 打断根治：检测通道 fail-closed——VAD 模型缺失返回 false（不打断，
      // 客户端计数随之清零，防残留累计误触发）。
      const vad = await ensureDetectVad(sessionId)
      if (!vad) return { isSpeech: false }
      detectVadLastUse.set(sessionId, Date.now())
      if (samples.length > 0) vad.acceptWaveform(samples)
      const speech = vad.isDetected()
      // 检测 VAD 只消费帧级状态：排空已完成段队列（sherpa 内部按段 malloc，
      // 不排空会随打断次数累积泄漏——对抗审查 Important#3）。
      while (!vad.isEmpty()) vad.pop()
      return { isSpeech: speech }
    },
    reset: (sessionId, epoch) => {
      const sessSegs = segments.get(sessionId)
      if (epoch !== undefined) {
        // 只清未定稿的段，迟到的 partial 也不能重建它。
        const seg = sessSegs?.get(epoch)
        if (seg) {
          seg.epochCancelled = true
          freeSegment(seg)
        }
        const inflight = finalizingSegments.get(sessionId)?.get(epoch)
        if (inflight) {
          inflight.epochCancelled = true
          // 自定义在途定稿：清理指定流（子进程串行处理，final 回执后再释放）。
          if (inflight.sourceKind === 'custom') {
            scheduleCustomStreamReset(inflight.customInstance, inflight.streamId)
          }
        }
        sessSegs?.delete(epoch)
        if (sessSegs?.size === 0) segments.delete(sessionId)
        cacheFinal(sessionId, epoch, { text: '', dropped: true })
        return
      }
      // 清该会话全部世代的段（嵌套 Map 按 sessionId 整组回收）。
      if (sessSegs) {
        for (const [, s] of sessSegs) {
          freeSegment(s)
        }
        segments.delete(sessionId)
      }
      // 自定义子进程：整场 reset 只清理本会话各段拥有的流（上面的 freeSegment 已按 streamId
      // 清理）；空会话不向 child 发任何清场，绝不调用无 streamId 的 reset（会清掉别的会话音频，
      // 且短超时排队在 init/final 后会误杀子进程）。
      finalized.delete(sessionId) // 会话重置：清定稿缓存（重入后 epoch 从 0 重新起算）
      resetGen.set(sessionId, (resetGen.get(sessionId) ?? 0) + 1) // 递增代际：作废在途定稿的缓存写回
      finalizing.delete(sessionId) // 清在途定稿登记（其 .then 靠代际守卫放弃缓存写回）
      finalizingSegments.delete(sessionId)
      // 打断根治：释放该会话检测通道 VAD（下次需要时惰性重建）。
      const dv = detectVads.get(sessionId)
      if (dv) {
        try {
          dv.free?.()
        } catch {
          // ignore
        }
        detectVads.delete(sessionId)
      }
      detectVadLastUse.delete(sessionId)
    },
    dispose: () => {
      clearInterval(sweepTimer)
      dlAbort.abort(new Error('asr runtime disposed'))
      // M7①：先置位再清理——令在途的 getSenseWorker 初始化在完成前判序退出
      // （否则它会把一个 dispose 不知道的 Worker 赋值回 senseWorker，线程泄漏）。
      senseDisposed = true
      // M-2：同样先置位再释放——令在途的 getRecognizer 在创建前判序退出
      // （否则它会新建一个 dispose 不知道的 ~150MB WASM recognizer 并赋值回闭包，
      //  该块再无人 free，热重载每代泄漏一块）。
      recognizerDisposed = true
      // B2：先置位再回收自定义子进程（在途 init/feed 完成后不得再赋值回闭包）。
      customDisposed = true
      const customToDispose = [...customInstances]
      customInstances.clear()
      customCurrent = null
      customCandidate = null
      customWaiters.clear()
      for (const inst of customToDispose) {
        inst.dead = true
        inst.disposing = true
        inst.pendingResets.clear()
        void inst.client.dispose().catch(() => undefined)
      }
      if (customSnapshot.kind !== 'unconfigured') {
        customState = 'failed'
        customReason = 'custom_child_exited'
      }
      // 释放 SenseVoice worker（terminate 常驻线程，防热重载后线程泄漏）。
      let w = senseWorker
      senseWorker = null
      senseWorkerSyncing = null
      if (w) void w.terminate()
      for (const [, sessSegs] of segments) {
        for (const [, s] of sessSegs) {
          freeSegment(s)
        }
      }
      segments.clear()
      finalized.clear()
      finalizing.clear()
      finalizingSegments.clear()
      resetGen.clear()
      // 释放 zipformer recognizer（WASM ~150MB+）：热重载/卸载否则每代泄漏一块大内存。
      try {
        recognizer?.free?.()
      } catch {
        // ignore
      }
      recognizer = null
      recognizerModel = null
      for (const [, dv] of detectVads) {
        try {
          dv.free?.()
        } catch {
          // ignore
        }
      }
      detectVads.clear()
      detectVadLastUse.clear()
    },
    warmup: () => {
      // B2：自定义 zh 目标只读/启动 child（不触发内置 zh/en/VAD/SenseVoice 下载循环）。
      const wanted = desiredStreamingModel()
      if (wanted === 'zh' && customSnapshot.kind !== 'unconfigured') {
        warmupCustomTarget()
        return
      }
      // 非阻塞预热：host 启动即后台加载，把 ~5s 模型加载前移。
      // 逐项 fire-and-forget，任一项失败不影响其它；下载失败会走既有 60s 退避。
      void getRecognizer(wanted)
        .then((rec) => {
          if (rec) releaseRecognizer()
        })
        .catch(() => undefined)
      void ensureVadModel().catch(() => undefined)
      if (senseVoice()) void getSenseWorker().catch(() => undefined)
    },
    // 批 E：SenseVoice 预热前置 enterMode——返回 Promise 让 /toggle on=true await，
    // 内部 5s 上限防止慢模型下载 hang 住 enterMode（失败/超时静默降级走 finalize 时 race）。
    warmupSense: async (): Promise<void> => {
      if (!senseVoice()) return // 关闭时不预热（与 warmup() 语义对齐，遵守 I10）
      // 5s 上限：典型冷启动 2-5s；超过则上层 fallback 不阻塞 /toggle 返回。
      // Minor-3（Issue #15 R12）：持句柄 + race 落定即 clear——同型反模式第三处
      // （前两处：senseP :620-629、listEdgeVoices :177-185）。早年该 timer 为 ref'd
      // 且无句柄：每次 /toggle on（index.ts await asr.warmupSense()）都留一个 ≤5s 的
      // 悬挂 ref'd timer，关停窗口内拖住 host 自然退出。按 OQ-3 裁定不取 unref，
      // 与另两处修法一致。
      let warmupTimer: ReturnType<typeof setTimeout> | null = null
      await Promise.race([
        getSenseWorker().then(() => undefined).catch(() => undefined),
        new Promise<void>((resolve) => {
          warmupTimer = setTimeout(resolve, 5000)
        }),
      ]).finally(() => {
        if (warmupTimer) clearTimeout(warmupTimer)
      })
    },
    // 批 A：仅清缓存键——不 dispose recognizer/senseWorker，避免破坏 I1（in-flight
    // finalize 拿到的旧 recognizer 引用被 free 会丢句）。让现有 fingerprint-gated 路径
    // （getSenseWorker:396-401）下次自然触发重建。
    markStale: () => {
      senseWorkerLangKey = ''
      senseWorkerFailAt = 0
    },
    modelStatus: () => {
      // 同步快照（大小 stat 用已缓存信息：asr 文件逐个 stat 是异步——模型状态为诊断用途，损失精度可接受：
      // 改为同步收集已存在文件大小并异步顺带）。为接口简单，直接返回收集结果：
      const lang = desiredStreamingModel()
      // 子进程空闲期死亡：状态如实显示失败（不自动切内置 zh；下一新段才受控重建）。
      if (customCurrent && !customInstanceAlive(customCurrent)) {
        // customInstanceAlive 已摘除并置 failed。
      }
      const targetCustom = lang === 'zh' && customSnapshot.kind !== 'unconfigured'
      const active = effectiveSourceLabel()
      // 配置快照非法（显式空值/缺项/非对象）是确定失败：未触发加载也如实报告 failed。
      const customStateView: AsrCustomState =
        customSnapshot.kind === 'unconfigured' ? 'off' : customSnapshot.kind === 'invalid' ? 'failed' : customState
      const customReasonView = customSnapshot.kind === 'invalid' ? 'custom_config_invalid' : customReason
      const spec = STREAMING_MODELS[lang]
      const specDir = modelDir(spec)
      const asrFiles: ModelFileStatus[] = spec.files.map((n) => ({
        name: n.file,
        exists: (() => {
          try {
            return statSync(join(specDir, n.file)).isFile()
          } catch {
            return false
          }
        })(),
        size: (() => {
          try {
            return statSync(join(specDir, n.file)).size
          } catch {
            return 0
          }
        })(),
      }))
      const vadSize = (() => {
        try {
          return statSync(join(vadDir, VAD_FILES[0].file)).size
        } catch {
          return 0
        }
      })()
      const senseSize = (() => {
        try {
          return statSync(join(senseDir, SENSE_FILES[0].file)).size
        } catch {
          return 0
        }
      })()
      const senseAllExist = SENSE_FILES.every((f) => {
        try {
          const st = statSync(join(senseDir, f.file))
          return st.isFile() && st.size > 0
        } catch {
          return false
        }
      })
      return {
        // ready 语义 = 文件可用（exists），而非进程内是否已实例化——
        // 重启后文件齐全却显示「未下载」会误导用户（体验修复）。
        asr: {
          repo: spec.repo,
          lang,
          ready: asrFiles.every((f) => f.exists && f.size > 0),
          files: asrFiles,
          failLatchMs: Math.max(0, (failUntil.get(lang) ?? 0) - Date.now()),
          // B2：source 为当前语言目标来源；custom.active 为实际可用来源（固定标签，无路径）。
          source: targetCustom ? 'custom' : 'builtin',
          custom: {
            target: targetCustom ? 'custom' : 'builtin',
            active,
            state: customStateView,
            reason: customReasonView,
          },
        },
        vad: {
          repo: VAD_REPO,
          ready: vadSize > 0,
          size: vadSize,
          failLatchMs: Math.max(0, vadFailAt - Date.now()),
        },
        sense: {
          repo: SENSE_REPO,
          ready: senseAllExist,
          size: senseSize,
          failLatchMs: Math.max(0, Math.max(senseFailAt, senseWorkerFailAt) - Date.now()),
          enabled: senseVoice(),
        },
        progress: lastProgress,
      }
    },
    retryModel: async (kind) => {
      if (kind === 'vad') {
        vadFailAt = 0
        return !!(await ensureVadModel())
      }
      if (kind === 'sense') {
        if (!senseVoice()) return false // 关闭时不下载 228MB（与设置语义一致）
        senseFailAt = 0
        senseWorkerFailAt = 0
        return !!(await ensureSenseModel())
      }
      // B2：自定义 zh 目标——只重新只读校验并启动 child（不下载/不写盘），合并并发重试。
      if (customTargetActive()) {
        if (customDisposed) return false
        if (customSnapshot.kind === 'invalid') {
          customState = 'failed'
          customReason = 'custom_config_invalid'
          customAutoRetry = false
          return false
        }
        if (customCandidate) return 'pending'
        // 重试总是启动候选（即使旧实例可用）：探针通过才接新段，失败保留旧实例。
        const inst = await startCustomCandidate()
        return !!(inst && customInstanceAlive(inst))
      }
      // asr：已就绪则无需动作；未就绪则触发下载（模型下载失败时点重试补下）。
      const model = desiredStreamingModel()
      failUntil.delete(model)
      return await ensureModels(model)
    },
  }
}

/** JSON 响应：writeHead 显式写头（gzip 包装器只拦截 writeHead 路径；
 *  statusCode+setHeader+end 的隐式头会产出「gzip 头 + 明文 body」断链）。 */
const respondJson = (res: ServerResponse, status: number, payload: unknown): void => {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

/** HTTP 助手：把一块 Buffer 作为 f32 PCM 载荷处理 /asr 请求。 */
export function handleAsrRequest(
  asr: AsrRuntime,
  activeSessionId: string | null,
  req: IncomingMessage,
  res: ServerResponse,
): void {
  const generation = activeSessionId ? asr.generation?.(activeSessionId) : undefined
  const chunks: Buffer[] = []
  let received = 0
  let tooLarge = false
  req.on('error', () => {
    if (!res.writableEnded && !res.destroyed) res.destroy()
  })
  req.on('data', (c: Buffer) => {
    if (tooLarge) return
    received += c.length
    if (received > MAX_ASR_BYTES) {
      tooLarge = true
      req.pause?.()
      respondJson(res, 413, { code: 'payload_too_large', error: 'pcm payload too large' })
      req.resume?.()
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    if (tooLarge) return
    // 校验会话归属：仅活跃语音会话可识别（防滥用/串流）；畸形 URL 返 400 不崩宿主。
    let url: URL
    try {
      url = new URL(req.url ?? '/', 'http://localhost')
    } catch {
      respondJson(res, 400, { code: 'bad_request', error: 'invalid url' })
      return
    }
    const sessionId = url.searchParams.get('sessionId') ?? ''
    const final = url.searchParams.get('final') === '1'
    const reset = url.searchParams.get('reset') === '1'
    const epochParam = url.searchParams.get('epoch')
    const epochN = Number(epochParam)
    const epochOK = epochParam === null || (Number.isFinite(epochN) && epochN >= 0 && Number.isInteger(epochN))
    // P1-4：本包在段内的绝对样本起始索引（缺省 0 = 全量上传，兼容旧客户端）。
    const offsetParam = url.searchParams.get('offset')
    // 修复：显式 offset 必须 有限 && >=0 && ≤ 段长逻辑上限（64s）。
    // 否则 1e300/Infinity 会把数位水位毒化：fed 被抬到天文数 → 本段后续增量永不喂入。
    const offsetOK =
      offsetParam === null ||
      (Number.isFinite(Number(offsetParam)) && Number(offsetParam) >= 0 && Number(offsetParam) <= MAX_ASR_BYTES / 4)
    if (!offsetOK) {
      respondJson(res, 400, { code: 'bad_request', error: 'invalid offset' })
      return
    }
    if (!epochOK) {
      respondJson(res, 400, { code: 'bad_request', error: 'invalid epoch' })
      return
    }
    const epoch = epochParam === null ? 0 : Math.floor(epochN)
    const offset = offsetParam === null ? 0 : Math.floor(Number(offsetParam))
    if (!sessionId || sessionId !== activeSessionId) {
      respondJson(res, 403, { code: 'unknown_session', error: 'not the active voice session' })
      return
    }
    if (generation !== asr.generation?.(sessionId)) {
      respondJson(res, 200, { text: '', dropped: true })
      return
    }
    // 旧式 reset=1 即使带 epoch 也仍是整场重置，只有显式指定 scope 才按段清理。
    if (reset) {
      if (url.searchParams.get('scope') === 'segment') {
        if (!epochParam?.trim()) {
          respondJson(res, 400, { code: 'bad_request', error: 'missing epoch' })
          return
        }
        asr.reset(sessionId, epoch)
      } else {
        asr.reset(sessionId)
      }
      respondJson(res, 200, { ok: true })
      return
    }
    const raw = Buffer.concat(chunks)
    // P1-4 增量定稿：全部样本已随 partial 上传时为「空 body + final=1」，
    // 只补尾垫返回定稿；空 + 非 final 仍按非法载荷 400。
    const samples = raw.length === 0 ? (final ? new Float32Array(0) : null) : pcmToSamples(raw)
    if (!samples) {
      respondJson(res, 400, { code: 'bad_request', error: 'invalid pcm payload' })
      return
    }
    // 打断根治：播放期检测通道（vadOnly=1）。AI 朗读中客户端常规 partial 断流
    // （自聊防护丢弃语音帧入段），此通道只喂独立检测 VAD 返回 isSpeech，
    // 不进 ASR 流、不碰端点 VAD——让「开口打断」在朗读中真实可用。
    if (url.searchParams.get('vadOnly') === '1') {
      void asr
        .detect(sessionId, samples)
        .then((out) => {
          respondJson(res, 200, { isSpeech: out.isSpeech })
        })
        .catch((e: unknown) => {
          console.warn(`[dsh-voice-mode] asr detect failed: ${redactSecrets(e)}`)
          respondJson(res, 500, { code: 'internal', error: 'internal error' })
        })
      return
    }
    void asr
      .feed(sessionId, samples, final, offset, epoch, url.searchParams.get('manual') === '1')
      .then((out) => {
        if (out.failure) {
          // B2：自定义 zh 段终态失败（稳定码 + 固定错误消息，不透传路径/子进程原始异常）。
          respondJson(res, out.failure.status, {
            code: out.failure.errorCode === 'asr_custom_unavailable' ? 'asr_custom_unavailable' : 'asr_custom_segment_lost',
            error: out.failure.errorCode === 'asr_custom_unavailable'
              ? 'custom streaming ASR unavailable'
              : 'custom streaming ASR segment lost',
          })
          return
        }
        if (out.loading) {
          respondJson(res, 202, { loading: true })
          return
        }
        // P2-1：透传 Silero VAD 端点提示（客户端收到即定稿）。
        // 打断根治阶段一：透传 VAD 帧级 isSpeech（undefined 不序列化，兼容旧客户端与无 VAD 信息路径）。
        const body: Record<string, unknown> = { text: out.text }
        if (out.model) body.model = out.model
        if (out.dropped) body.dropped = true
        if (out.endpoint) body.endpoint = true
        if (out.isSpeech !== undefined) body.isSpeech = out.isSpeech
        respondJson(res, 200, body)
      })
      .catch((e: unknown) => {
        console.warn(`[dsh-voice-mode] asr decode failed: ${redactSecrets(e)}`)
        respondJson(res, 500, { code: 'internal', error: 'internal error' })
      })
  })
}
