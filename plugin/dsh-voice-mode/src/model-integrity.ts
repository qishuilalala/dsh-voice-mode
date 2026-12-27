import { createHash } from 'node:crypto'
import { statSync, type Stats } from 'node:fs'
import { join } from 'node:path'
import type { ModelFileSpec } from './models.ts'
import { KOKORO_TREE, localModelTree } from '../scripts/model-tree.mjs'

/**
 * I-10：SHA256 校验结果缓存（path → size+ino+ctime+sha，仅缓存「已匹配 spec」的正结果）。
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

export const hasVerifiedFile = (path: string): boolean => verifiedCache.has(path)

export function rememberFile(path: string, st: Stats, expected: string): void {
  verifiedCache.set(path, `${cacheKey(st)}:${expected}`)
}

export async function verifyFile(path: string, st: Stats, expected: string): Promise<boolean> {
  if (verifiedCache.get(path) === `${cacheKey(st)}:${expected}`) return true
  if ((await sha256OfFile(path).catch(() => '')) !== expected) return false
  rememberFile(path, st, expected)
  return true
}

/**
 * 设置页同步读取状态，后台只读核验。与启动时的校验共享正结果，内容变化立即撤销旧结果。
 * 对同一份损坏文件只校验一次。Kokoro 的语音表文件很多，异步复查，不阻塞主线程。
 */
export function localModelStatus(dir: string, specs: ModelFileSpec[], kokoro: boolean) {
  let signature = ''
  let valid: boolean | undefined
  let treeReady: boolean | undefined
  let checking: Promise<boolean> | undefined
  const read = (name: string): Stats | undefined => {
    try {
      const st = statSync(join(dir, name))
      return st.isFile() ? st : undefined
    } catch { return undefined }
  }
  return (canScan = true) => {
    const stats = specs.map(f => read(f.file))
    const files = specs.map(({ file: name }, i) => ({ name, exists: !!stats[i], size: stats[i]?.size ?? 0 }))
    const key = stats.map(st => st ? cacheKey(st) : '-').join('/')
    if (signature !== key) {
      signature = key
      valid = treeReady = checking = undefined
    }
    const complete = files.every(f => f.size > 0) &&
      (!kokoro || KOKORO_TREE.requiredFiles.every(name => (read(name)?.size ?? 0) > 0))
    if (!complete) {
      treeReady = checking = undefined
      return { files, ready: false, loading: false }
    }
    if (canScan && !checking && valid !== false && (kokoro || valid === undefined)) {
      const check = (async () => {
        if (!valid) {
          for (const [i, spec] of specs.entries()) {
            const st = stats[i]
            if (!st || !(await verifyFile(join(dir, spec.file), st, spec.sha256))) return false
          }
        }
        return true
      })()
      checking = check
      void check.then(async ok => {
        if (checking !== check) return
        valid = ok
        const tree = ok && (!kokoro || (await localModelTree({ ...KOKORO_TREE, repoDir: dir }).catch(() => null))?.complete === true)
        if (checking === check) {
          treeReady = tree
          checking = undefined
        }
      })
    }
    return { files, ready: valid === true && treeReady === true, loading: !!checking && treeReady === undefined }
  }
}
