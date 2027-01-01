/**
 * B1 父端客户端：管理单个独立 ASR 子进程（fork ESM 入口）的初始化、增量识别、重置与退出。
 *
 * 不实现重试/自动重建（由 B2 宿主决定）；一个实例只绑定一个子进程：
 *  - 请求按递增 id 匹配；只接受当前子进程回执，迟到/未知消息忽略；
 *  - 超时、退出、发送失败、进程错误统一 reject 所有 pending 并 kill 子进程；
 *  - feed 发送前检查 pending 数与排队原始 PCM 总量，超限直接拒绝稳定错误；
 *  - 子进程环境只保留最小白名单，不传 NPM_TOKEN/GH_TOKEN 等凭据；
 *  - Linux 大小写精确透传 DSHVM_ASR_CGROUP；有设置但非 Linux 则拒绝；未设置保持原行为；
 *  - 所有错误只带稳定 code，不把文件路径/原始异常写进 message。
 */
import { fork, type ChildProcess } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import type { LocalModelDirConfig } from './asr-local-model.ts'

export const ASR_CHILD_DEFAULT_TIMEOUTS = {
  initMs: 30_000,
  finalMs: 20_000,
  partialMs: 4_000,
  resetMs: 1_000,
  shutdownMs: 1_000,
} as const

/** 1 个在途 + 1 个等待。 */
export const ASR_CHILD_MAX_PENDING_REQUESTS = 2
/** 排队中的原始 PCM 总量上限（8 MiB）。 */
export const ASR_CHILD_MAX_QUEUED_PCM_BYTES = 8 * 1024 * 1024
/** 单次回执文本上限（64 KiB UTF-8）；超限按协议错误回收该代进程。 */
export const ASR_CHILD_MAX_TEXT_BYTES = 64 * 1024
/** 单条 IPC 消息编码后上限（base64 + JSON；与 8 MiB 原始 PCM 相容，<= 12 MiB）。 */
export const ASR_CHILD_MAX_MESSAGE_BYTES = 12 * 1024 * 1024
/** 单段累计样本上限（60s @16kHz）。 */
export const ASR_CHILD_MAX_SEGMENT_SAMPLES = 60 * 16_000

export class AsrChildError extends Error {
  readonly code: string
  readonly exitCode?: number | null

  constructor(code: string, info?: { exitCode?: number | null }) {
    super(code)
    this.name = 'AsrChildError'
    this.code = code
    if (info?.exitCode !== undefined) this.exitCode = info.exitCode
  }
}

export interface AsrChildTimeouts {
  initMs?: number
  finalMs?: number
  partialMs?: number
  resetMs?: number
  shutdownMs?: number
}

export interface AsrChildClientOptions {
  /** 子进程入口；缺省为与客户端同目录的 asr-child.mjs（B2 构建产物）。B1 测试传编译产物。 */
  childPath?: string
  /** 可选 Node 可执行文件（Electron 宿主找真 Node 时用）；缺省 process.execPath。 */
  execPath?: string
  timeouts?: AsrChildTimeouts
  maxPendingRequests?: number
  maxQueuedPcmBytes?: number
  maxTextBytes?: number
  maxMessageBytes?: number
  maxSegmentSamples?: number
  /** 诊断回调：只接收截断后的 stderr 行，不进入错误 message。 */
  onStderrLine?: (line: string) => void
  /** B2：pending 请求数变化通知（用于宿主在队列释放后继续按流清理，不轮询/不设固定放弃时限）。 */
  onPendingChange?: (pending: number) => void
}

export interface AsrChildInitConfig extends LocalModelDirConfig {
  cacheDir?: string
  managedPaths?: string[]
  padSec?: number
}

export interface AsrChildFeedOptions {
  final?: boolean
  offset?: number
}

type Op = 'init' | 'feed' | 'reset' | 'shutdown'

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (reason: unknown) => void
  timer: NodeJS.Timeout
  /** 该请求的绝对超时时刻（单调时钟 performance.now；reset 超时会叠加排队在前的请求剩余时限）。 */
  deadline: number
  op: Op
  rawBytes: number
  /** feed 所属 streamId（失败时用于标记该段并拒绝同流排队请求）。 */
  streamId?: string
  onSettledOk?: () => void
  onSettledError?: () => void
}

interface SendHooks {
  beforeQueue?: () => void
  onSettledOk?: () => void
  onSettledError?: () => void
  streamId?: string
}

interface SegmentState {
  id: number
  samples: number
  closing: boolean
  failed: boolean
}

const CHILD_ENV_KEYS = [
  'PATH',
  'HOME',
  'USERPROFILE',
  'SystemRoot',
  'SystemDrive',
  'TEMP',
  'TMP',
  'TMPDIR',
  'LANG',
  'LC_ALL',
  'ELECTRON_RUN_AS_NODE',
] as const

/** 最小环境变量白名单；Windows 环境变量名大小写不敏感，按小写匹配。 */
const buildChildEnv = (source: NodeJS.ProcessEnv): NodeJS.ProcessEnv => {
  const lower = new Map<string, string>()
  for (const [k, v] of Object.entries(source)) {
    if (typeof v === 'string') lower.set(k.toLowerCase(), v)
  }
  const out: NodeJS.ProcessEnv = {}
  for (const key of CHILD_ENV_KEYS) {
    const value = lower.get(key.toLowerCase())
    if (value !== undefined) out[key] = value
  }
  const cgroup = source.DSHVM_ASR_CGROUP
  if (cgroup !== undefined) {
    if (process.platform !== 'linux') throw new Error('asr_child_error')
    out.DSHVM_ASR_CGROUP = cgroup
  }
  return out
}

const validTimeout = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

const isErrorCode = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z][a-z0-9_]{1,63}$/.test(value)

/** Float32Array → base64（显式小端，不依赖宿主字节序）。 */
const float32ToBase64 = (samples: Float32Array): string => {
  if (samples.length === 0) return ''
  const buf = Buffer.allocUnsafe(samples.length * 4)
  for (let i = 0; i < samples.length; i++) buf.writeFloatLE(samples[i], i * 4)
  return buf.toString('base64')
}

export class AsrChildClient {
  private readonly childPath: string
  private readonly execPath?: string
  private readonly timeouts: Required<AsrChildTimeouts>
  private readonly maxPendingRequests: number
  private readonly maxQueuedPcmBytes: number
  private readonly maxTextBytes: number
  private readonly maxMessageBytes: number
  private readonly maxSegmentSamples: number
  private readonly onStderrLine?: (line: string) => void
  private readonly onPendingChange?: (pending: number) => void

  private child: ChildProcess | null = null
  private nextId = 1
  private readonly pending = new Map<number, PendingRequest>()
  private queuedPcmBytes = 0
  /** 每段按代际（SegmentState 对象身份）隔离；旧段边界回执不得清理新段计数。 */
  private readonly segments = new Map<string, SegmentState>()
  private nextSegmentId = 1
  private initialized = false
  private exitedFlag = false
  private disposed = false
  private fatalCode: string | null = null
  private exitCodeValue: number | null = null
  private exitSignalValue: NodeJS.Signals | null = null
  private initPromise: Promise<void> | null = null
  private shutdownPromise: Promise<void> | null = null
  private disposePromise: Promise<void> | null = null
  private terminationRun: Promise<void> | null = null
  private stderrTail = ''
  private readonly diagnostics: string[] = []

  constructor(options: AsrChildClientOptions = {}) {
    this.childPath = options.childPath ?? fileURLToPath(new URL('./asr-child.mjs', import.meta.url))
    this.execPath = options.execPath
    const t = options.timeouts ?? {}
    this.timeouts = {
      initMs: validTimeout(t.initMs, ASR_CHILD_DEFAULT_TIMEOUTS.initMs),
      finalMs: validTimeout(t.finalMs, ASR_CHILD_DEFAULT_TIMEOUTS.finalMs),
      partialMs: validTimeout(t.partialMs, ASR_CHILD_DEFAULT_TIMEOUTS.partialMs),
      resetMs: validTimeout(t.resetMs, ASR_CHILD_DEFAULT_TIMEOUTS.resetMs),
      shutdownMs: validTimeout(t.shutdownMs, ASR_CHILD_DEFAULT_TIMEOUTS.shutdownMs),
    }
    const maxPending = options.maxPendingRequests
    this.maxPendingRequests =
      typeof maxPending === 'number' && Number.isFinite(maxPending) && maxPending >= 1
        ? Math.min(ASR_CHILD_MAX_PENDING_REQUESTS, Math.floor(maxPending))
        : ASR_CHILD_MAX_PENDING_REQUESTS
    const maxBytes = options.maxQueuedPcmBytes
    this.maxQueuedPcmBytes =
      typeof maxBytes === 'number' && Number.isFinite(maxBytes) && maxBytes >= 0
        ? Math.floor(maxBytes)
        : ASR_CHILD_MAX_QUEUED_PCM_BYTES
    const maxText = options.maxTextBytes
    this.maxTextBytes =
      typeof maxText === 'number' && Number.isFinite(maxText) && maxText >= 0
        ? Math.floor(maxText)
        : ASR_CHILD_MAX_TEXT_BYTES
    const maxMessage = options.maxMessageBytes
    this.maxMessageBytes =
      typeof maxMessage === 'number' && Number.isFinite(maxMessage) && maxMessage >= 1
        ? Math.floor(maxMessage)
        : ASR_CHILD_MAX_MESSAGE_BYTES
    const maxSegment = options.maxSegmentSamples
    this.maxSegmentSamples =
      typeof maxSegment === 'number' && Number.isFinite(maxSegment) && maxSegment >= 1
        ? Math.floor(maxSegment)
        : ASR_CHILD_MAX_SEGMENT_SAMPLES
    this.onStderrLine = options.onStderrLine
    this.onPendingChange = options.onPendingChange
  }

  /** 当前子进程 PID；未启动或已退出时为 undefined。 */
  get childPid(): number | undefined {
    return this.child?.pid ?? undefined
  }

  get exited(): boolean {
    return this.exitedFlag
  }

  get lastExitCode(): number | null {
    return this.exitCodeValue
  }

  get lastExitSignal(): NodeJS.Signals | null {
    return this.exitSignalValue
  }

  /** 少量诊断行（最多 20 行，每行截断 500 字符）；不用于错误回传。 */
  get diagnosticsLines(): readonly string[] {
    return this.diagnostics
  }

  /** 仅供 B1 测试/诊断：当前跟踪的段状态数量（含 closing/failed），成功后应为 0 或无残留。 */
  get trackedSegmentCount(): number {
    return this.segments.size
  }

  /** 可等待的终止流程：致命错误/超时/协议错误/显式 dispose 触发，确认子进程退出后 resolve。 */
  get termination(): Promise<void> {
    return this.terminationRun ?? Promise.resolve()
  }

  private spawnChild(): ChildProcess {
    if (this.child) return this.child
    // fd 4 只由宿主持有写端，强退时子进程可在识别线程之外收到 EOF。
    const child = fork(this.childPath, ['--dsh-asr-parent-watch'], {
      stdio: ['ignore', 'ignore', 'pipe', 'ipc', 'pipe'],
      execArgv: [],
      env: buildChildEnv(process.env),
      ...(this.execPath ? { execPath: this.execPath } : {}),
    })
    this.child = child
    this.exitedFlag = false
    child.stdio[4]?.on('error', () => {})
    child.on('message', (msg: unknown) => this.onChildMessage(child, msg))
    child.on('error', () => this.onChildError(child))
    child.on('exit', (code: number | null, signal: NodeJS.Signals | null) => this.onChildExit(child, code, signal))
    child.on('disconnect', () => this.onChildDisconnect(child))
    child.stderr?.on('data', (chunk: Buffer | string) => this.consumeStderr(child, chunk))
    return child
  }

  private consumeStderr(me: ChildProcess, chunk: Buffer | string): void {
    if (me !== this.child) return
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    this.stderrTail += text
    let idx = this.stderrTail.indexOf('\n')
    while (idx >= 0) {
      const line = this.stderrTail.slice(0, idx).replace(/\r$/, '').trim()
      this.stderrTail = this.stderrTail.slice(idx + 1)
      if (line) {
        const clipped = line.slice(0, 500)
        this.diagnostics.push(clipped)
        if (this.diagnostics.length > 20) this.diagnostics.shift()
        this.onStderrLine?.(clipped)
      }
      idx = this.stderrTail.indexOf('\n')
    }
    if (this.stderrTail.length > 8192) this.stderrTail = this.stderrTail.slice(-8192)
  }

  private onChildMessage(me: ChildProcess, raw: unknown): void {
    // 每个实例只绑定一个子进程；旧/其他来源的迟到消息直接忽略。
    if (me !== this.child) return
    if (!raw || typeof raw !== 'object') return
    const msg = raw as Record<string, unknown>
    const id = msg.id
    if (typeof id !== 'number' || !Number.isSafeInteger(id)) return
    const p = this.pending.get(id)
    // 未知/迟到 ID（含重复回执）仍忽略，不按协议错误处理。
    if (!p) return
    // 命中当前 pending 后先检查整条编码后回执大小（含额外字段），超限按协议错误回收整代。
    let responseBytes: number
    try {
      responseBytes = Buffer.byteLength(JSON.stringify(raw), 'utf8')
    } catch {
      this.failFatal('asr_child_protocol_error')
      return
    }
    if (responseBytes > this.maxMessageBytes) {
      this.failFatal('asr_child_protocol_error')
      return
    }
    const ok = msg.ok
    if (typeof ok !== 'boolean') {
      // 对应请求的回执格式异常：整代进程不可信，拒绝全部 pending 并 kill。
      this.failFatal('asr_child_protocol_error')
      return
    }
    if (ok) {
      if (p.op === 'feed') {
        if (typeof msg.text !== 'string') {
          this.failFatal('asr_child_protocol_error')
          return
        }
        if (Buffer.byteLength(msg.text, 'utf8') > this.maxTextBytes) {
          // 超限按协议错误回收整代进程，不静默截断后继续。
          this.failFatal('asr_child_protocol_error')
          return
        }
      }
      this.settlePending(id, p)
      p.onSettledOk?.()
      if (p.op === 'feed') p.resolve(msg.text as string)
      else p.resolve(undefined)
      return
    }
    if (!isErrorCode(msg.error)) {
      this.failFatal('asr_child_protocol_error')
      return
    }
    this.settlePending(id, p)
    if (p.op === 'feed' && typeof p.streamId === 'string') {
      // feed 应用错误：该 streamId 进入失败边界，同流已排队请求一并拒绝，reset 前不得重建半段。
      this.failStreamAndQueued(p.streamId)
    } else {
      p.onSettledError?.()
    }
    p.reject(new AsrChildError(msg.error))
  }

  private failStreamAndQueued(streamId: string): void {
    const state = this.segments.get(streamId)
    if (state) {
      state.failed = true
      state.closing = true
    } else {
      this.segments.set(streamId, {
        id: this.nextSegmentId++,
        samples: 0,
        closing: true,
        failed: true,
      })
    }
    for (const [pendingId, other] of [...this.pending]) {
      if (other.op !== 'feed' || other.streamId !== streamId) continue
      this.pending.delete(pendingId)
      clearTimeout(other.timer)
      this.queuedPcmBytes = Math.max(0, this.queuedPcmBytes - other.rawBytes)
      other.onSettledError?.()
      other.reject(new AsrChildError('asr_child_stream_failed'))
    }
    this.notifyPending()
  }

  private settlePending(id: number, p: PendingRequest): void {
    this.pending.delete(id)
    clearTimeout(p.timer)
    if (p.op === 'feed') this.queuedPcmBytes = Math.max(0, this.queuedPcmBytes - p.rawBytes)
    this.notifyPending()
  }

  private rejectAll(error: Error): void {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer)
      p.onSettledError?.()
      p.reject(error)
    }
    this.pending.clear()
    this.queuedPcmBytes = 0
    this.notifyPending()
  }

  private notifyPending(): void {
    try {
      this.onPendingChange?.(this.pending.size)
    } catch {
      // 回调异常不得影响协议处理/终止流程
    }
  }

  private failFatal(code: string): void {
    if (this.fatalCode === null) this.fatalCode = code
    this.rejectAll(new AsrChildError(code))
    // 致命错误不依赖调用方 dispose：立即启动有界升级终止（SIGTERM → 等待 → SIGKILL → 确认）。
    void this.startTermination()
  }

  private onChildDisconnect(me: ChildProcess): void {
    if (me !== this.child || this.exitedFlag) return
    this.failFatal('asr_child_exited')
  }

  private onChildError(me: ChildProcess): void {
    if (me !== this.child) return
    if (this.fatalCode === null) this.fatalCode = 'asr_child_error'
    this.rejectAll(new AsrChildError('asr_child_error'))
    if (typeof me.pid === 'number') {
      void this.startTermination()
      return
    }
    // spawn 失败：没有真实进程可等退出
    this.child = null
    this.exitedFlag = true
  }

  private startTermination(): Promise<void> {
    if (this.terminationRun) return this.terminationRun
    const run = this.terminateChild()
    this.terminationRun = run
    // 内部自动启动时避免未处理拒绝；显式等待 termination 仍能拿到失败。
    run.catch(() => {})
    return run
  }

  /** 有界升级终止：SIGTERM → 等待 → SIGKILL → 等待 → 确认退出。 */
  private async terminateChild(): Promise<void> {
    const child = this.child
    if (!child || this.isGone(child)) return
    try {
      child.kill('SIGTERM')
    } catch {
      // 子进程可能已退出
    }
    await this.waitForExit(child, this.timeouts.shutdownMs)
    if (!this.isGone(child)) {
      try {
        child.kill('SIGKILL')
      } catch {
        // ignore
      }
      await this.waitForExit(child, Math.max(200, Math.min(this.timeouts.shutdownMs, 1000)))
    }
    if (!this.isGone(child)) throw new AsrChildError('asr_child_kill_failed')
  }

  private onChildExit(me: ChildProcess, code: number | null, signal: NodeJS.Signals | null): void {
    this.exitCodeValue = code
    this.exitSignalValue = signal
    // 已被 error/dispose 分离的旧子进程：只记录退出信息，不影响当前实例。
    if (me !== this.child) return
    this.child = null
    this.exitedFlag = true
    if (this.fatalCode === null) this.fatalCode = 'asr_child_exited'
    this.rejectAll(new AsrChildError('asr_child_exited', { exitCode: code }))
  }

  private sendRequest<T>(
    op: Op,
    payload: Record<string, unknown>,
    timeoutMs: number,
    rawBytes = 0,
    hooks: SendHooks = {},
  ): Promise<T> {
    const child = this.child
    if (!child || this.exitedFlag || this.fatalCode !== null) {
      const code = this.fatalCode ?? (this.initialized ? 'asr_child_exited' : 'asr_child_not_ready')
      return Promise.reject(new AsrChildError(code))
    }
    // 所有正常请求共用 pending 上限；shutdown 是有界关闭路径，允许在满队列时触发。
    if (op !== 'shutdown' && this.pending.size >= this.maxPendingRequests) {
      return Promise.reject(new AsrChildError('asr_child_busy'))
    }
    const id = this.nextId
    const message: Record<string, unknown> = { id, op, ...payload }
    let encodedBytes: number
    try {
      encodedBytes = Buffer.byteLength(JSON.stringify(message), 'utf8')
    } catch {
      return Promise.reject(new AsrChildError('asr_child_invalid_request'))
    }
    if (encodedBytes > this.maxMessageBytes) {
      return Promise.reject(new AsrChildError('asr_child_message_limit'))
    }
    this.nextId++
    hooks.beforeQueue?.()
    // reset 按流清理可能排在 init/final 之后（子进程串行处理消息）。默认 resetMs=1s 从入队计时
    // 会误杀仍在正常 init/final 的子进程；这里把 reset 的超时起点顺延到前面请求的剩余时限之后。
    // 排队余量/截止必须用单调时钟：父端墙钟前跳不得把剩余时限算短而误杀正常子进程。
    let effectiveTimeout = timeoutMs
    const queuedAt = performance.now()
    if (op === 'reset') {
      for (const pending of this.pending.values()) {
        const remaining = pending.deadline - queuedAt
        if (remaining > 0) effectiveTimeout = Math.max(effectiveTimeout, remaining + timeoutMs)
      }
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return
        this.failFatal('asr_child_timeout')
      }, effectiveTimeout)
      const p: PendingRequest = {
        resolve: (value: unknown) => resolve(value as T),
        reject,
        timer,
        deadline: queuedAt + effectiveTimeout,
        op,
        rawBytes,
        streamId: hooks.streamId,
        onSettledOk: hooks.onSettledOk,
        onSettledError: hooks.onSettledError,
      }
      this.pending.set(id, p)
      if (op === 'feed') this.queuedPcmBytes += rawBytes
      this.notifyPending()
      try {
        // 返回 false 只表示 IPC 背压；不阻塞等待，由回执/超时推进。
        child.send(message, (err: Error | null) => {
          if (err && this.pending.has(id)) this.failFatal('asr_child_send_failed')
        })
      } catch {
        if (this.pending.has(id)) this.failFatal('asr_child_send_failed')
      }
    })
  }

  /** 启动子进程（若未启动）并执行 init（校验、加载、短解码探针）；成功才 resolve。 */
  init(config: AsrChildInitConfig): Promise<void> {
    if (this.disposed) return Promise.reject(new AsrChildError('asr_child_disposed'))
    if (this.initialized) return Promise.reject(new AsrChildError('asr_child_already_initialized'))
    if (this.initPromise) return this.initPromise
    if (this.fatalCode !== null || this.exitedFlag) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? 'asr_child_exited'))
    }
    const p = this.doInit(config)
    this.initPromise = p
    return p
  }

  private async doInit(config: AsrChildInitConfig): Promise<void> {
    if (!config || typeof config !== 'object') throw new AsrChildError('asr_child_invalid_request')
    const payload: Record<string, unknown> = {
      dir: config.dir,
      encoder: config.encoder,
      decoder: config.decoder,
      joiner: config.joiner,
      tokens: config.tokens,
    }
    if (typeof config.cacheDir === 'string') payload.cacheDir = config.cacheDir
    if (Array.isArray(config.managedPaths)) payload.managedPaths = config.managedPaths
    if (typeof config.padSec === 'number') payload.padSec = config.padSec
    // fork 前完成发送容量校验：超限/队列已满时直接拒绝，不留下存活子进程。
    if (this.pending.size >= this.maxPendingRequests) throw new AsrChildError('asr_child_busy')
    this.assertMessageFits('init', payload)
    try {
      if (!this.child) this.spawnChild()
    } catch {
      throw new AsrChildError('asr_child_error')
    }
    await this.sendRequest<void>('init', payload, this.timeouts.initMs)
    this.initialized = true
  }

  private assertMessageFits(op: Op, payload: Record<string, unknown>): void {
    const message = { id: this.nextId, op, ...payload }
    let encodedBytes: number
    try {
      encodedBytes = Buffer.byteLength(JSON.stringify(message), 'utf8')
    } catch {
      throw new AsrChildError('asr_child_invalid_request')
    }
    if (encodedBytes > this.maxMessageBytes) throw new AsrChildError('asr_child_message_limit')
  }

  /**
   * 增量 PCM（16kHz Float32 单声道）识别。final=true 时子进程补尾、inputFinished、排空并释放流。
   * 发送前检查 pending 数与排队原始 PCM 总量；超限直接拒绝，不影响已有请求。
   */
  feed(streamId: string, samples: Float32Array, options: AsrChildFeedOptions = {}): Promise<string> {
    if (!this.initialized) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? 'asr_child_not_ready'))
    }
    if (!this.child || this.exitedFlag || this.fatalCode !== null) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? 'asr_child_exited'))
    }
    if (typeof streamId !== 'string' || streamId.length === 0 || !(samples instanceof Float32Array)) {
      return Promise.reject(new AsrChildError('asr_child_invalid_request'))
    }
    const current = this.segments.get(streamId)
    if (current?.failed) {
      return Promise.reject(new AsrChildError('asr_child_stream_failed'))
    }
    if (this.pending.size >= this.maxPendingRequests) {
      return Promise.reject(new AsrChildError('asr_child_busy'))
    }
    const rawBytes = samples.byteLength
    if (this.queuedPcmBytes + rawBytes > this.maxQueuedPcmBytes) {
      return Promise.reject(new AsrChildError('asr_child_pcm_limit'))
    }
    // 段代际：closing 的旧段不再累计；新段只会在真正入队时创建，本地拒绝不得留下 segment。
    const baseSamples = current && !current.closing ? current.samples : 0
    if (baseSamples + samples.length > this.maxSegmentSamples) {
      return Promise.reject(new AsrChildError('asr_child_segment_limit'))
    }
    const final = options.final === true
    const payload: Record<string, unknown> = {
      streamId,
      samples: float32ToBase64(samples),
      final,
    }
    if (typeof options.offset === 'number' && Number.isFinite(options.offset)) payload.offset = options.offset
    let segment: SegmentState | undefined
    return this.sendRequest<string>(
      'feed',
      payload,
      final ? this.timeouts.finalMs : this.timeouts.partialMs,
      rawBytes,
      {
        streamId,
        beforeQueue: () => {
          let state = this.segments.get(streamId)
          if (!state || state.closing) {
            state = { id: this.nextSegmentId++, samples: 0, closing: false, failed: false }
            this.segments.set(streamId, state)
          }
          state.samples += samples.length
          if (final) state.closing = true
          segment = state
        },
        onSettledOk: () => {
          if (final && segment && this.segments.get(streamId) === segment) this.segments.delete(streamId)
        },
        onSettledError: () => {
          // feed 错误使该段进入失败边界，保留状态直到 reset 成功，避免父子计数脱节/半段重建。
          if (segment && this.segments.get(streamId) === segment) {
            segment.failed = true
            segment.closing = true
          }
        },
      },
    )
  }

  /** 释放指定流（无 streamId 释放全部）；子进程幂等回 ok。未启动/已退出时直接 resolve。 */
  reset(streamId?: string): Promise<void> {
    if (!this.child || this.exitedFlag || this.fatalCode !== null) return Promise.resolve()
    const payload: Record<string, unknown> = {}
    if (typeof streamId === 'string') payload.streamId = streamId
    let capturedSingle: SegmentState | undefined
    let capturedMany: Array<[string, SegmentState]> = []
    const p = this.sendRequest<void>('reset', payload, this.timeouts.resetMs, 0, {
      // 边界请求真正入队时捕获当次要关闭的段；成功回执只删除仍为当前对象的旧段。
      beforeQueue: () => {
        if (typeof streamId === 'string') {
          const current = this.segments.get(streamId)
          if (current) {
            capturedSingle = current
            if (!current.failed) current.closing = true
          }
        } else {
          capturedMany = [...this.segments.entries()]
          for (const [, current] of capturedMany) {
            if (!current.failed) current.closing = true
          }
        }
      },
    })
    return p.then(() => {
      if (typeof streamId === 'string') {
        if (capturedSingle && this.segments.get(streamId) === capturedSingle) this.segments.delete(streamId)
      } else {
        for (const [sid, state] of capturedMany) {
          if (this.segments.get(sid) === state) this.segments.delete(sid)
        }
      }
    })
  }

  /** 请求子进程释放资源并退出；不负责等待进程真正退出（dispose 负责）。 */
  shutdown(): Promise<void> {
    if (this.shutdownPromise) return this.shutdownPromise
    if (!this.child || this.exitedFlag || this.fatalCode !== null) return Promise.resolve()
    const p = this.sendRequest<void>('shutdown', {}, this.timeouts.shutdownMs).then(() => {
      this.initialized = false
    })
    this.shutdownPromise = p
    return p
  }

  /** 优雅 shutdown → 有限等待 → SIGTERM → 有限等待 → SIGKILL → 确认退出；全程有界。 */
  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise
    this.disposed = true
    const p = (async () => {
      const child = this.child
      if (!child || this.exitedFlag) return
      let graceful = false
      try {
        await this.shutdown()
        graceful = true
      } catch {
        // shutdown 失败/超时：进入有界终止升级
      }
      if (graceful) await this.waitForExit(child, this.timeouts.shutdownMs)
      if (!this.isGone(child)) {
        await this.startTermination()
      } else if (this.terminationRun) {
        await this.terminationRun
      }
    })()
    this.disposePromise = p
    return p
  }

  private isGone(child: ChildProcess): boolean {
    return this.exitedFlag || child.exitCode !== null || child.signalCode !== null
  }

  private waitForExit(child: ChildProcess, ms: number): Promise<void> {
    if (this.isGone(child)) return Promise.resolve()
    return new Promise<void>((resolve) => {
      let done = false
      const finish = (): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        child.off('exit', finish)
        resolve()
      }
      const timer = setTimeout(finish, ms)
      child.once('exit', finish)
    })
  }
}

/** 便捷工厂（B2 宿主/测试按需使用）。 */
export const createAsrChildClient = (options: AsrChildClientOptions = {}): AsrChildClient =>
  new AsrChildClient(options)
