// 供 npm 包中的 prefetch 和宿主共用。只依赖 Node 内置模块，兼容 Node 18。
import { randomUUID } from 'node:crypto'
import { readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const MANIFEST = '.model-tree.json'
export const KOKORO_TREE = {
  subdir: 'espeak-ng-data', sentinel: 'espeak-ng-data/phontab', minFiles: 355,
  requiredFiles: ['phonindex', 'phondata', 'intonations'].map(name => 'espeak-ng-data/' + name),
}

export function isSafeModelRel(rel, subdir) {
  if (typeof rel !== 'string' || !rel.startsWith(subdir + '/')) return false
  if (rel.includes('\\') || rel.includes('\0')) return false
  return !rel.split('/').some(seg => seg === '' || seg === '.' || seg === '..')
}

const isDataFile = rel => !rel.endsWith('.part') && !rel.includes('/.')

// 只统计目标子目录内不重复的正式文件。上游未报大小时沿用已有清单的大小。
function modelTreeIndex(files, { subdir, minFiles = 1, sentinel, requiredFiles = [] }, previous) {
  const sizes = new Map()
  for (const file of files) {
    const rel = file?.rel
    if (!isSafeModelRel(rel, subdir) || !isDataFile(rel)) continue
    const size = file.size ?? previous?.get(rel)
    if (size !== undefined && (!Number.isSafeInteger(size) || size <= 0)) return null
    sizes.set(rel, size)
  }
  if (!sizes.size || sizes.size < minFiles || (sentinel && !sizes.has(sentinel))) return null
  if (!requiredFiles.every(rel => sizes.has(rel))) return null
  return sizes
}

export function remoteModelTree(listing, options, previous) {
  const files = options.revision
    ? listing.filter(e => e.type === 'file').map(e => ({ rel: e.path, size: e.size }))
    : (listing.siblings ?? []).map(f => ({ rel: f.rfilename, size: f.size }))
  return modelTreeIndex(files, options, previous)
}

export async function treeFileSize(path, expected) {
  const st = await stat(path).catch(() => null)
  return st?.isFile() && st.size > 0 && (expected === undefined || st.size === expected) ? st.size : 0
}

async function snapshot(repoDir, sizes) {
  const files = []
  for (const [rel, expected] of sizes) {
    const size = await treeFileSize(join(repoDir, rel), expected)
    if (!size) return null
    files.push({ rel, size })
  }
  return files
}

// 老缓存没有清单。保留离线兜底，只计入非空正式文件，忽略临时文件和目录。
async function legacyComplete(options) {
  const { repoDir, subdir, sentinel, minFiles } = options
  if (!sentinel || !minFiles || !await treeFileSize(join(repoDir, sentinel))) return false
  const pending = [subdir]
  const files = []
  while (pending.length) {
    const dir = pending.pop()
    const entries = await readdir(join(repoDir, dir), { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const rel = dir + '/' + entry.name
      if (!isDataFile(rel)) continue
      if (entry.isDirectory()) pending.push(rel)
      else if (entry.isFile()) {
        const size = await treeFileSize(join(repoDir, rel))
        if (size) files.push({ rel, size })
      }
    }
  }
  return !!modelTreeIndex(files, options)
}

export async function localModelTree(options) {
  const { repoDir, subdir } = options
  let files
  try {
    files = JSON.parse(await readFile(join(repoDir, subdir, MANIFEST), 'utf8'))?.files
  } catch (error) {
    return { complete: error.code === 'ENOENT' && await legacyComplete(options), sizes: null }
  }
  if (!Array.isArray(files) || !files.every(f => Number.isSafeInteger(f?.size))) return { complete: false, sizes: null }
  const sizes = modelTreeIndex(files, options)
  const complete = !!sizes && sizes.size === files.length && !!await snapshot(repoDir, sizes)
  return { complete, sizes }
}

// 所有下载完成后再次核实实际文件，再原子替换清单，避免中断写入留下半份清单。
export async function saveModelTree({ repoDir, subdir }, sizes) {
  const files = await snapshot(repoDir, sizes)
  if (!files) return false
  const path = join(repoDir, subdir, MANIFEST)
  const tmp = path + '.' + randomUUID() + '.part'
  try {
    await writeFile(tmp, JSON.stringify({ files }))
    await rename(tmp, path)
    return true
  } catch {
    await unlink(tmp).catch(() => undefined)
    return false
  }
}
