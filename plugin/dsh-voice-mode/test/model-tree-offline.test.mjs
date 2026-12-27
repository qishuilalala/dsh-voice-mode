/**
 * I-3 回归：Kokoro 离线可用。运行：node test/model-tree-offline.test.mjs
 *
 * 旧 ensureModelTree 每次先 GET HF 列举 API，离线/镜像抖动即返回 false，
 * 187MB 完整缓存形同虚设（barge-in 杀子进程后每次冷启动都重跑）。
 * 现要求：本地清单 .model-tree.json + 逐文件 stat 完整 → 0 网络；无清单用哨兵+文件数兜底；清单在整树成功后才写。
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureModelFile, ensureModelTree } from '../src/models.ts'
import { createSherpaLocalEngine } from '../src/tts-local.ts'
import { localModelStatus } from '../src/model-integrity.ts'
import { KOKORO_TREE } from '../scripts/model-tree.mjs'

const FILES = ['d/a', 'd/b', 'd/sub/c']
let online = true
const calls = []
globalThis.fetch = async (url) => {
  const u = String(url)
  calls.push(u)
  if (!online) throw new TypeError('fetch failed')
  if (u.includes('/tree/')) {
    return { url: u, status: 200, ok: true, json: async () => FILES.map(path => ({ type: 'file', path, size: 10 })) }
  }
  if (u.includes('/api/models/')) {
    return { url: u, status: 200, ok: true, headers: { get: () => null }, json: async () => ({ siblings: FILES.map((rfilename) => ({ rfilename })) }), body: null }
  }
  return { url: u, status: 200, headers: { get: () => null }, body: new ReadableStream({ start(c) { c.enqueue(new Uint8Array(10)); c.close() } }) }
}

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`) }
const opts = (dir, extra = {}) => ({ repo: 'r', repoDir: dir, subdir: 'd', primaryHost: '', allowCustomHost: false, broadcast: () => {}, ...extra })

await t('整树成功后写清单；之后离线 + 完整 → true 且 0 网络', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = true
    assert.equal(await ensureModelTree(opts(dir)), true)
    assert.ok(existsSync(join(dir, 'd', '.model-tree.json')), '成功后应写清单')
    online = false
    calls.length = 0
    assert.equal(await ensureModelTree(opts(dir)), true, '离线 + 清单完整应成功')
    assert.equal(calls.length, 0, '本地完整时 0 网络')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('清单存在但文件缺失/大小不符 → 不信本地，回退联网补全', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = true
    await ensureModelTree(opts(dir))
    rmSync(join(dir, 'd', 'sub', 'c'))
    calls.length = 0
    assert.equal(await ensureModelTree(opts(dir)), true)
    assert.ok(calls.length > 0, '缺文件必须联网补')
    assert.ok(existsSync(join(dir, 'd', 'sub', 'c')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('失败的整树不写清单', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = false
    assert.equal(await ensureModelTree(opts(dir)), false)
    assert.ok(!existsSync(join(dir, 'd', '.model-tree.json')))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('无清单（旧缓存）：哨兵存在 + 文件数达标 → 离线 true；不达标 → 不兜底', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    mkdirSync(join(dir, 'd'), { recursive: true })
    for (const f of ['phontab', 'x1', 'x2']) writeFileSync(join(dir, 'd', f), 'data')
    online = false
    calls.length = 0
    assert.equal(await ensureModelTree(opts(dir, { sentinel: 'd/phontab', minFiles: 3 })), true)
    assert.equal(calls.length, 0)
    assert.equal(await ensureModelTree(opts(dir, { sentinel: 'd/phontab', minFiles: 4 })), false, '文件数不足不得兜底')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('清单和远端列表均须满足最少文件数、唯一文件名和哨兵要求', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = true
    assert.equal(await ensureModelTree(opts(dir)), true)
    const manifest = join(dir, 'd', '.model-tree.json')
    const files = FILES.map(rel => ({ rel, size: 10 }))
    for (const extra of [{ minFiles: 4 }, { sentinel: 'd/absent', minFiles: 3 }]) {
      assert.equal(await ensureModelTree(opts(dir, extra)), false, '清单、API 都不够完整，必须失败')
    }
    online = false
    for (const incomplete of [files.slice(0, 1), [files[0], files[0], files[1]]]) {
      writeFileSync(manifest, JSON.stringify({ files: incomplete }))
      assert.equal(await ensureModelTree(opts(dir, { minFiles: 3, sentinel: 'd/a' })), false)
    }
    rmSync(manifest)
    writeFileSync(join(dir, 'd', 'a'), '')
    writeFileSync(join(dir, 'd', 'x.part'), 'partial')
    assert.equal(await ensureModelTree(opts(dir, { minFiles: 3, sentinel: 'd/b' })), false)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('清单内非空文件被截断后必须补下，不能将截断的长度写回清单', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = true
    assert.equal(await ensureModelTree(opts(dir)), true)
    writeFileSync(join(dir, 'd', 'a'), 'x')
    calls.length = 0
    assert.equal(await ensureModelTree(opts(dir)), true)
    assert.ok(calls.some(u => u.endsWith('/d/a')), '截断的文件必须从上游重新下载')
    assert.equal(calls.filter(u => u.includes('/resolve/')).length, 1, '只需重下截断的文件')
    online = false
    assert.equal(await ensureModelTree(opts(dir)), true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('指定 revision 后列举和逐文件下载均锁定该版本，完整的旧缓存仍离线复用', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = true
    calls.length = 0
    const options = opts(dir, { revision: 'pinned', sentinel: 'd/a', minFiles: 3 })
    assert.equal(await ensureModelTree(options), true)
    assert.ok(calls.some(u => u.includes('/tree/pinned?recursive=true')))
    assert.equal(calls.filter(u => u.includes('/resolve/pinned/')).length, 3)
    rmSync(join(dir, 'd', '.model-tree.json'))
    online = false
    calls.length = 0
    assert.equal(await ensureModelTree(options), true)
    assert.deepEqual(calls, [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('远端清单与已验 SHA 的 phontab 大小矛盾时不能覆盖文件或写入清单', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  const prevFetch = globalThis.fetch
  try {
    const options = opts(dir, { revision: 'rev', sentinel: 'd/phontab', minFiles: 2 })
    mkdirSync(join(dir, 'd'))
    const path = join(dir, options.sentinel)
    writeFileSync(path, '1234')
    const spec = { file: options.sentinel, sha256: createHash('sha256').update('1234').digest('hex') }
    const urls = []
    globalThis.fetch = async url => {
      urls.push(url)
      const files = [options.sentinel, 'd/phonindex'].map(path => ({ path, type: 'file', size: 5 }))
      return url.includes('/tree/') ? { url, ok: true, json: async () => files }
        : { url, status: 200, body: new Response('12345').body }
    }
    assert.equal(await ensureModelFile({ ...options, spec }), true)
    assert.equal(await ensureModelTree(options), false)
    assert.ok(!urls.some(url => url.endsWith('/phontab')))
    assert.equal(readFileSync(path, 'utf8'), '1234')
    assert.ok(!existsSync(join(dir, 'd', '.model-tree.json')))
  } finally {
    globalThis.fetch = prevFetch
    rmSync(dir, { recursive: true, force: true })
  }
})

const voices = ['phontab', 'phondata', 'phondata-manifest', 'phonindex', 'intonations',
  ...Array.from({ length: 350 }, (_, i) => 'voice' + i)]
await t('旧 Kokoro 缓存的隐藏文件和额外文件不能补足缺失的语音表', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    const options = opts(dir, KOKORO_TREE)
    const data = join(dir, KOKORO_TREE.subdir)
    mkdirSync(data)
    online = false
    for (const f of voices) writeFileSync(join(data, f), 'x')
    calls.length = 0
    assert.equal(await ensureModelTree(options), true)
    assert.deepEqual(calls, [])
    rmSync(join(data, 'phonindex'))
    writeFileSync(join(data, '.DS_Store'), 'x')
    assert.equal(await ensureModelTree(options), false)
    writeFileSync(join(data, 'extra'), 'x')
    assert.equal(await ensureModelTree(options), false, '额外文件不能顶替 phonindex')
    writeFileSync(join(data, 'phonindex'), 'x')
    rmSync(join(data, 'extra'))
    rmSync(join(data, 'voice1'))
    assert.equal(await ensureModelTree(options), false, '.DS_Store 不能计入 355 个文件')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

await t('本地朗读状态拒绝空文件和摘要不符的权重，状态查询只读', async () => {
  for (const kind of ['kokoro', 'vits']) {
    const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
    const engine = createSherpaLocalEngine({ kind, cacheDir: dir, modelHost: () => '', allowCustomHost: false, broadcast() {} })
    try {
      online = false
      calls.length = 0
      const { repo, files } = engine.status().local
      const data = join(dir, repo, KOKORO_TREE.subdir)
      mkdirSync(data, { recursive: true })
      for (const file of files) writeFileSync(join(dir, repo, file.name), '')
      assert.equal(engine.status().local.ready, false)
      for (const file of files) writeFileSync(join(dir, repo, file.name), 'x')
      if (kind === 'kokoro') {
        assert.equal(engine.status().local.ready, false, '只有 phontab 不足以运行 Kokoro')
        for (const f of voices) writeFileSync(join(data, f), 'x')
      }
      const deadline = Date.now() + 3000
      while (engine.status().local.loading && Date.now() < deadline) await new Promise(r => setTimeout(r, 10))
      assert.equal(engine.status().local.loading, false)
      assert.equal(engine.status().local.ready, false, '文件齐全但权重内容错误，不得上报已就绪')
      assert.equal(engine.status().ready, false)
      for (const file of files) assert.equal(readFileSync(join(dir, repo, file.name), 'utf8'), 'x', '查询状态不得更改缓存')
      assert.deepEqual(calls, [])
    } finally {
      await engine.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

await t('已知摘要的小型权重和完整语音表可离线就绪，文件改变后失效', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-tree-'))
  try {
    online = false
    calls.length = 0
    const data = join(dir, KOKORO_TREE.subdir)
    const model = join(dir, 'model.onnx')
    const status = localModelStatus(dir, [{ file: 'model.onnx', sha256: createHash('sha256').update('weights').digest('hex') }], true)
    const waitReady = async expected => {
      const deadline = Date.now() + 3000
      while ((status().loading || status().ready !== expected) && Date.now() < deadline) await new Promise(r => setTimeout(r, 10))
      assert.equal(status().ready, expected)
    }
    mkdirSync(data, { recursive: true })
    writeFileSync(model, 'weights')
    assert.equal(status().ready, false)
    for (const f of voices) writeFileSync(join(data, f), 'x')
    writeFileSync(join(data, 'phontab'), 'x')
    await waitReady(true)
    writeFileSync(join(data, 'voice1'), '')
    await waitReady(false)
    writeFileSync(join(data, 'voice1'), 'x')
    await waitReady(true)
    writeFileSync(model, 'corrupt')
    assert.equal(status().ready, false)
    await waitReady(false)
    writeFileSync(model, 'weights')
    await waitReady(true)
    rmSync(join(data, 'phonindex'))
    assert.equal(status().ready, false)
    assert.deepEqual(calls, [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

console.log(`model-tree-offline：${passed} 项通过，0 项失败`)
