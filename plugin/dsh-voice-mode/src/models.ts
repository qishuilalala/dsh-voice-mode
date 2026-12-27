/**
 * fork 新增：模型文件安全下载（SHA256 校验 + 上游白名单 + 断点续传）。
 *
 * 与上游实现的差异（安全加固）：
 *  - 每个模型文件下载完成后校验 SHA256（官方 LFS 指针哈希，写死于清单）；
 *  - 已存在的本地文件在首次加载时同样校验，不匹配即删除重下；
 *  - 下载目标 host 白名单（huggingface.co / hf-mirror.com），重定向跳转到
 *    白名单之外的域名一律拒绝；自定义镜像需显式 allowCustomModelHost；
 *  - 校验失败（篡改/损坏）跨全部上游重试后仍然失败时，fail-loud 上报。
 */
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { KOKORO_TREE, localModelTree, remoteModelTree, saveModelTree, treeFileSize } from '../scripts/model-tree.mjs'
export { isSafeModelRel } from '../scripts/model-tree.mjs'

/** 官方模型源（默认）。 */
export const HOST_PRIMARY = 'https://huggingface.co'
/** 国内镜像源（回退）。 */
export const HOST_FALLBACK = 'https://hf-mirror.com'

/** 默认允许的模型下载域名（严格白名单）。 */
export const ALLOWED_MODEL_HOSTNAMES = ['huggingface.co', 'hf.co', 'hf-mirror.com'] as const

export interface ModelFileSpec {
  /** 固定上游版本，避免 main 替换文件后与已锁定摘要不一致。 */
  revision?: string
  /** 仓库内相对文件名（可含子目录）。 */
  file: string
  /** 官方内容 SHA256（LFS oid / 文本内容哈希）。 */
  sha256: string
}

export interface EnsureModelOptions {
  /** 模型仓库（org/repo）。 */
  repo: string
  /** 仓库本地目录（cacheDir/repo）。 */
  repoDir: string
  spec: ModelFileSpec
  /** 设置/配置指定的模型源（'' = 默认源）。 */
  primaryHost: string
  /** 是否允许白名单之外的模型源（默认关）。 */
  allowCustomHost: boolean
  broadcast: (event: string, payload: unknown) => void
  /** I-2：外部取消信号（引擎 close/dispose 时 abort，立即中止在途下载；.part 保留）。 */
  signal?: AbortSignal
  /** I-2：body 空闲看门狗毫秒数（缺省 120s；仅测试覆盖）。 */
  idleTimeoutMs?: number
}

/**
 * 校验并规范化模型源：仅 https + 白名单域名（或显式允许自定义）。
 * 返回规范化的 origin（无尾斜杠）；非法返回 null（调用方回退默认源）。
 */
export function validateModelHost(raw: string, allowCustomHost: boolean): string | null {
  if (!raw) return null
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (u.protocol !== 'https:') return null
  const hostname = u.hostname.toLowerCase()
  if (!(ALLOWED_MODEL_HOSTNAMES as readonly string[]).includes(hostname) && !allowCustomHost) {
    return null
  }
  return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ''}`
}

/** 响应最终 URL 的域名是否在允许范围内（防重定向逃逸白名单）。
 *  允许官方源与其子域（LFS 会重定向到 us.aws.cdn.hf.co / cdn-lfs.huggingface.co 等）。 */
export function redirectHostAllowed(finalUrl: string, allowCustomHost: boolean): boolean {
  try {
    const u = new URL(finalUrl)
    if (u.protocol !== 'https:') return false
    const hostname = u.hostname.toLowerCase()
    if (allowCustomHost) return true
    return (
      hostname === 'huggingface.co' ||
      hostname.endsWith('.huggingface.co') ||
      hostname === 'hf.co' ||
      hostname.endsWith('.hf.co') ||
      hostname === 'hf-mirror.com' ||
      hostname.endsWith('.hf-mirror.com')
    )
  } catch {
    return false
  }
}

/**
 * I-10：SHA256 校验结果缓存（path → size+mtime+sha，仅缓存「已匹配 spec」的正结果）。
 * 每次 barge-in 杀子进程后 ensureReady 都会重走 ensureModelFile；239MB 全量哈希在 host
 * 主线程分块执行 0.6–1.6s（期间 /asr、SSE 心跳、LLM 流抖动）。文件 size+ino+ctime 不变即视为未被改动
 * （用 ctime 而非 mtime：utimes / cp -p / 解压能回填 mtime，改不了 ctime）。
 */
const verifiedCache = new Map<string, string>()
const cacheKey = (st: { size: number; ino: number; ctimeMs: number }): string => `${st.size}:${st.ino}:${st.ctimeMs}`

/** 流式计算文件 SHA256。 */
export async function sha256OfFile(path: string): Promise<string> {
  const hash = createHash('sha256')
  const { createReadStream } = await import('node:fs')
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(path)
    stream.on('data', (c: Buffer) => hash.update(c))
    stream.on('error', reject)
    stream.on('end', () => resolve())
  })
  return hash.digest('hex')
}

/**
 * 上游请求超时（毫秒）：**只约束「响应头到达前」**。
 *
 * 模型下载可合法地慢——310MB 主模型在 ~250KB/s 慢网上需 ~20 分钟（ensureModelFile
 * 尾部对 .part 续传的说明正为此存在），因此绝不能给整个请求设总时长，否则慢网用户的
 * 合法下载会被误杀（实测 AbortSignal.timeout 同样会中止 body 流式读取，见下）。
 *
 * 用法：AbortController + 拿到响应头立即 clearTimeout——头之后的 body 流不再受超时
 * 约束。上游「接受连接后永不吐头」时 60s 内 abort，由上层换下一个 host 重试。
 */
const MODEL_FETCH_HEADERS_TIMEOUT_MS = 60000
/**
 * I-2：body 空闲看门狗——**收到字节即重置**，不设总时长（慢网 1B/s 只要持续有数据就不误杀）。
 * 上游吐完头后卡死（undici 默认 300s 才断，每文件 2 上游 ×300s）时 120s 内 abort，换下一上游/由上层退避。
 */
const MODEL_BODY_IDLE_TIMEOUT_MS = 120000

/** 建立 body 空闲看门狗：kick() 重置，stop() 解除；超时 abort 共用的 ac。 */
function makeIdleWatch(ac: AbortController, ms: number): { kick: () => void; stop: () => void } {
  let t: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  const stop = (): void => {
    stopped = true
    clearTimeout(t)
    t = undefined
  }
  const kick = (): void => {
    if (stopped) return
    clearTimeout(t)
    t = setTimeout(() => ac.abort(new Error('model download idle timeout')), ms)
  }
  return { kick, stop }
}

/**
 * 带「仅响应头阶段」超时的 fetch：超时只在上游不吐响应头时触发；
 * 头一旦到达即解除超时，body 可慢速流式传输（慢网合法续传不被误杀）。
 */
async function fetchWithHeadersTimeout(url: string, init: RequestInit, ac: AbortController = new AbortController()): Promise<Response> {
  const timer = setTimeout(() => ac.abort(new Error('model fetch headers timeout')), MODEL_FETCH_HEADERS_TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: ac.signal })
  } finally {
    // 无论成功/失败都解除计时器：body 阶段与失败路径都不该被这条超时约束。
    clearTimeout(timer)
  }
}

/** 下载单个模型文件（带校验与上游回退）。 */
export async function ensureModelFile(opts: EnsureModelOptions): Promise<boolean> {
  const { repoDir, spec, primaryHost, broadcast } = opts
  const localPath = join(repoDir, spec.file)
  const partPath = `${localPath}.part`

  // 1) 已有文件：校验哈希；不匹配 → 删除重下（篡改/损坏自愈）。
  const existing = await stat(localPath).catch(() => null)
  if (existing?.isFile()) {
    // I-10：size+mtime 未变且此前已校验通过 → 跳过全量哈希。
    if (verifiedCache.get(localPath) === `${cacheKey(existing)}:${spec.sha256}`) return true
    const ok = (await sha256OfFile(localPath).catch(() => '')) === spec.sha256
    if (ok) {
      verifiedCache.set(localPath, `${cacheKey(existing)}:${spec.sha256}`)
      return true
    }
    await unlink(localPath).catch(() => undefined)
  }

  await mkdir(join(repoDir, spec.file.includes('/') ? spec.file.slice(0, spec.file.lastIndexOf('/')) : ''), {
    recursive: true,
  }).catch(() => undefined)

  const hosts = [...new Set([primaryHost, HOST_PRIMARY, HOST_FALLBACK].filter(Boolean))]
  let lastError = 'no upstream reachable'
  for (const host of hosts) {
    if (opts.signal?.aborted) break // I-2：已取消（dispose）不再尝试后续上游
    try {
      const done = await downloadVerified({ ...opts, host, partPath, localPath })
      if (done) return true
    } catch (e) {
      lastError = String(e)
    }
  }
  // 不删 .part：保留断点续传进度。慢网络（如 310MB Kokoro 主模型 @ ~250KB/s）
  // 单次请求无法下载完，删掉会让每次预览都从头开始、永远不完成。
  // 仅在校验失败（downloadVerified 内部 SHA 不匹配）时才清 .part——那里已处理。
  // 原始错误串只进宿主日志；下行（SSE，所有客户端可见）不带，避免泄露路径/URL（host 只发稳定码的约定）。
  if (opts.signal?.aborted) return false // dispose/热重载主动取消：不是下载失败，不发错误也不告警
  if (lastError) console.warn(`[dsh-voice-mode] model download failed: ${spec.file}: ${lastError}`)
  broadcast('asr-error', { file: spec.file, reason: 'checksum_or_download_failed' })
  return false
}

async function downloadVerified(opts: {
  repo: string
  repoDir: string
  spec: ModelFileSpec
  host: string
  allowCustomHost: boolean
  partPath: string
  localPath: string
  broadcast: (event: string, payload: unknown) => void
  signal?: AbortSignal
  idleTimeoutMs?: number
}): Promise<boolean> {
  const { repo, spec, host, allowCustomHost, partPath, localPath, broadcast } = opts
  // I-2：单次下载共用一个 AbortController——headers 超时、body 空闲看门狗、外部 signal 都 abort 它。
  const ac = new AbortController()
  const onAbort = (): void => ac.abort(opts.signal?.reason)
  if (opts.signal?.aborted) onAbort()
  else opts.signal?.addEventListener('abort', onAbort, { once: true })
  const idle = makeIdleWatch(ac, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS)
  try {
    return await downloadBody()
  } finally {
    idle.stop()
    opts.signal?.removeEventListener('abort', onAbort)
  }
  async function downloadBody(): Promise<boolean> {
  const url = `${host}/${repo}/resolve/${spec.revision ?? 'main'}/${spec.file}`
  const partSt = await stat(partPath).catch(() => null)
  const resumeFrom = partSt?.isFile() ? partSt.size : 0
  const headers: Record<string, string> = { 'user-agent': 'dsh-voice-mode' }
  if (resumeFrom > 0) headers.range = `bytes=${resumeFrom}-`

  // M4（Issue #15 审查 Minor）：补超时。早年裸 fetch 在上游「接受连接后永不响应」
  //  时无限挂起——ensureModelFile 的 Promise 不 settle，modelsLoading 永不为 null，
  //  后续每次 ASR 请求都永久等待（真机「进语音模式后麦克风无响应、控制台无错」根因）。
  //  注意只限 headers 阶段：body 流式读取不计入（慢网合法续传需数分钟，models.ts:152-154）。
  const res = await fetchWithHeadersTimeout(url, { headers, redirect: 'follow' }, ac)
  idle.kick() // I-2：头已到，开始计 body 空闲
  // 重定向后的最终域名必须仍在白名单内（防恶意模型源把请求导去任意地址）。
  if (!redirectHostAllowed(res.url, allowCustomHost)) {
    await res.body?.cancel().catch(() => undefined)
    return false
  }
  if (res.status === 416) {
    // Range 不可满足 = 已完整：先取消响应体再校验改名，防 socket 滞留。
    await res.body?.cancel().catch(() => undefined)
    if ((await sha256OfFile(partPath).catch(() => '')) === spec.sha256) {
      await rename(partPath, localPath)
      return true
    }
    await unlink(partPath).catch(() => undefined)
    return false
  }
  if (res.status !== 200 && res.status !== 206) {
    // 提前返回必须取消响应体：不读不取消会让 socket/缓冲滞留（A1 审计 Important）。
    await res.body?.cancel().catch(() => undefined)
    return false
  }
  // 续传只在服务端返回 206 时成立；若带已有 .part 却返回 200 全量（部分镜像/CDN
  // 忽略 Range），必须从头重写，否则在旧字节上追加全量 → 半旧半新损坏（SHA256 会拦下，但浪费一次全量下载）。
  const resume = res.status === 206 ? resumeFrom : 0
  const total = Number(res.headers.get('content-length') ?? 0) + resume
  const src = res.body
  if (!src) return false
  const sink = createWriteStream(partPath, resume > 0 ? { flags: 'a' } : {})
  const reader = src.getReader()
  let received = resume
  await new Promise<void>((resolve, reject) => {
    let failed = false
    let wakeDrain: (() => void) | null = null
    sink.on('error', (e) => {
      if (failed) return
      failed = true
      ac.abort(e)
      wakeDrain?.()
      wakeDrain = null
      void reader.cancel(e).catch(() => undefined)
      reject(e)
    })
    sink.on('finish', () => resolve())
    void (async () => {
      try {
        for (;;) {
          if (failed) return
          const { done, value } = await reader.read()
          if (done || failed) break
          idle.kick() // I-2：收到字节即重置
          received += value.byteLength
          if (!sink.write(value)) {
            await new Promise<void>((r) => {
              if (failed) { r(); return }
              wakeDrain = r
              sink.once('drain', () => { wakeDrain = null; r() })
            })
            if (failed) return
            idle.kick()
          }
          if (total > 0) {
            broadcast('asr-progress', {
              file: spec.file,
              percent: Math.min(100, Math.round((received / total) * 100)),
            })
          }
        }
        if (!failed) sink.end()
      } catch (e) {
        if (!failed) {
          failed = true
          sink.destroy(e as Error)
          void reader.cancel(e).catch(() => undefined)
          reject(e)
        }
      }
    })()
  })
  // 完整性校验：不匹配即弃（换下一个上游）。
  idle.stop()
  const actual = await sha256OfFile(partPath).catch(() => '')
  if (actual !== spec.sha256) {
    await unlink(partPath).catch(() => undefined)
    return false
  }
  await rename(partPath, localPath)
  const st = await stat(localPath).catch(() => null)
  if (st) verifiedCache.set(localPath, `${cacheKey(st)}:${spec.sha256}`) // I-10
  return true
  }
}

/**
 * 确保某仓库子目录内的全部文件存在（如 Kokoro 的 espeak-ng-data：按目录分发的 ~355 个
 * 语音表文件，无独立 SHA 清单）。核对文件数、哨兵和已知文件大小；
 * 权重和 phontab 等有 SHA 清单的文件仍先走 ensureModelFile 强校验。
 * 任一文件在所有上游失败时返回 false（上层可退避重试）。
 */
export async function ensureModelTree(opts: {
  repo: string
  repoDir: string
  subdir: string
  revision?: string
  primaryHost: string
  allowCustomHost: boolean
  broadcast: (event: string, payload: unknown) => void
  /** I-2：取消信号 / body 空闲看门狗毫秒数（同 ensureModelFile）。 */
  signal?: AbortSignal
  idleTimeoutMs?: number
  /** 本地清单、旧缓存和远端列表均须满足哨兵和最少文件数要求。 */
  sentinel?: string
  minFiles?: number
  requiredFiles?: string[]
}): Promise<boolean> {
  const { repo, repoDir, subdir, primaryHost, allowCustomHost, broadcast } = opts
  const hosts = [...new Set([primaryHost, HOST_PRIMARY, HOST_FALLBACK].filter(Boolean))]
  // 取其父目录（子目录文件写入正确层）。
  const subRoot = join(repoDir, subdir)
  // I-3：本地已完整 → 0 网络。旧实现每次（含 barge-in 杀子进程后的冷启动）都先打 HF 列举 API，
  // 离线即失败，而 187MB 缓存其实完好。
  const local = await localModelTree(opts)
  if (local.complete) return true
  await mkdir(subRoot, { recursive: true }).catch(() => undefined)

  const listing = opts.revision ? '/tree/' + opts.revision + '?recursive=true' : '?blobs=true'
  let tree: ReturnType<typeof remoteModelTree> = null
  for (const host of hosts) {
    if (opts.signal?.aborted) break
    const listAc = new AbortController()
    const onListAbort = (): void => listAc.abort(opts.signal?.reason)
    if (opts.signal?.aborted) onListAbort()
    else opts.signal?.addEventListener('abort', onListAbort, { once: true })
    const listIdle = makeIdleWatch(listAc, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS)
    try {
      const res = await fetchWithHeadersTimeout(host + '/api/models/' + repo + listing, {
        headers: { 'user-agent': 'dsh-voice-mode' },
      }, listAc)
      if (!redirectHostAllowed(res.url, allowCustomHost)) {
        await res.body?.cancel().catch(() => undefined)
        continue
      }
      if (res.ok) {
        listIdle.kick()
        tree = remoteModelTree(await res.json(), opts, local.sizes)
        if (tree) break
      } else {
        await res.body?.cancel().catch(() => undefined)
      }
    } catch {
      // 尝试下一个 host
      if (opts.signal?.aborted) break
    } finally {
      listIdle.stop()
      opts.signal?.removeEventListener('abort', onListAbort)
    }
  }
  if (!tree) return false

  let allOk = true
  let done = 0
  const queue = [...tree]
  const total = queue.length
  const worker = async (): Promise<void> => {
    for (;;) {
      const entry = queue.shift()
      if (!entry) return
      const [rel, expected] = entry
      const localPath = join(repoDir, rel)
      const partPath = localPath + '.part'
      if (await treeFileSize(localPath, expected)) {
        done++
        continue
      }
      // 已验 SHA 的哨兵只允许 ensureModelFile 写入，不能用仅核对大小的树下载覆盖。
      if (rel === opts.sentinel && (rel === KOKORO_TREE.sentinel || verifiedCache.has(localPath))) {
        allOk = false
        continue
      }
      await mkdir(join(repoDir, rel.slice(0, rel.lastIndexOf('/'))), { recursive: true }).catch(() => undefined)
      let ok = false
      for (const host of hosts) {
        try {
          // I6 修复：逐路径段编码，保留目录分隔符 `/`（原 encodeURIComponent(rel) 会编成 %2F 致 404）。
          const encodedRel = rel.split('/').map(encodeURIComponent).join('/')
          const url = host + '/' + repo + '/resolve/' + (opts.revision ?? 'main') + '/' + encodedRel
          const ac = new AbortController()
          const onAbort = (): void => ac.abort(opts.signal?.reason)
          if (opts.signal?.aborted) onAbort()
          else opts.signal?.addEventListener('abort', onAbort, { once: true })
          const idle = makeIdleWatch(ac, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS)
          try {
          const res = await fetchWithHeadersTimeout(url, { headers: { 'user-agent': 'dsh-voice-mode' }, redirect: 'follow' }, ac)
          if (!redirectHostAllowed(res.url, allowCustomHost)) {
            await res.body?.cancel().catch(() => undefined)
            continue
          }
          if (res.status !== 200) {
            await res.body?.cancel().catch(() => undefined)
            continue
          }
          idle.kick()
          const reader = res.body?.getReader()
          if (!reader) continue
          const sink = createWriteStream(partPath)
          let size = 0
          await new Promise<void>((resolve, reject) => {
            let failed = false
            let wakeDrain: (() => void) | null = null
            sink.on('error', (e) => {
              if (failed) return
              failed = true
              ac.abort(e)
              wakeDrain?.()
              wakeDrain = null
              void reader.cancel(e).catch(() => undefined)
              reject(e)
            })
            sink.on('finish', resolve)
            void (async () => {
              try {
                for (;;) {
                  if (failed) return
                  const r = await reader.read()
                  if (r.done || failed) break
                  idle.kick()
                  size += r.value.byteLength
                  if (!sink.write(r.value)) {
                    await new Promise<void>((r2) => {
                      if (failed) { r2(); return }
                      wakeDrain = r2
                      sink.once('drain', () => { wakeDrain = null; r2() })
                    })
                    if (failed) return
                    idle.kick()
                  }
                }
                if (!failed) sink.end()
              } catch (e) {
                if (!failed) {
                  failed = true
                  sink.destroy(e as Error)
                  void reader.cancel(e).catch(() => undefined)
                  reject(e as Error)
                }
              }
            })()
          })
          if (size > 0 && (expected === undefined || size === expected)) {
            await rename(partPath, localPath)
            ok = true
            break
          }
          } finally {
            idle.stop()
            opts.signal?.removeEventListener('abort', onAbort)
          }
        } catch {
          // 下一个 host
          if (opts.signal?.aborted) break // I-2：已取消不再换上游
        }
      }
      if (ok) {
        done++
        broadcast('asr-progress', { file: rel, percent: Math.round((done / total) * 100) })
      } else {
        allOk = false
      }
    }
  }
  // 限并发：表文件小而多，8 路足够。
  await Promise.all(Array.from({ length: 8 }, () => worker()))
  // I-3：整树成功后才写清单（逐文件 size），下次启动本地 stat 即判完整，0 网络。
  return allOk && saveModelTree(opts, tree)
}
