/** 在仅含 npm 随包脚本的临时目录执行 CLI。全程使用夹具和隔离缓存。 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureModelTree } from '../src/models.ts'
import { KOKORO_TREE } from '../scripts/model-tree.mjs'

const dir = mkdtempSync(join(tmpdir(), 'dm-prefetch-'))
const cache = join(dir, 'cache')
const scripts = join(dir, 'scripts')
const cli = join(scripts, 'prefetch.mjs')
const stub = join(dir, 'fetch.mjs')
const repos = ['csukuangfj/kokoro-int8-multi-lang-v1_1', 'csukuangfj/kokoro-multi-lang-v1_1']
const sentinel = 'espeak-ng-data/phontab'
const manifest = 'espeak-ng-data/.model-tree.json'
const entry = 'espeak-ng-data/lang/voice 1'
const run = (mode) => {
  const child = spawnSync(process.execPath, ['--import', stub, cli, '--cache-dir', cache], {
    cwd: dir, env: { HOME: dir, LOCALAPPDATA: dir, MODE: mode }, encoding: 'utf8', timeout: 30000,
  })
  if (child.error) throw child.error
  return { status: child.status, calls: child.stdout.split('\n').filter(line => line.startsWith('GET ')), log: child.stdout + child.stderr }
}

async function fakeFetch(url) {
  console.log('GET ' + url)
  const mode = process.env.MODE
  if (mode === 'offline') throw Error('offline')
  if (url.includes('/tree/')) {
    const paths = ['phontab', 'phondata', 'phondata-manifest', 'phonindex', 'intonations',
      ...Array.from({ length: 350 }, (_, i) => 'lang/voice ' + i)].map(f => 'espeak-ng-data/' + f)
    if (mode === 'short') paths[354] = paths[0]
    if (mode === 'no-index') paths[3] = 'espeak-ng-data/extra'
    return Response.json([
      ...paths.map(path => ({ path, type: 'file', size: 4 })),
      { path: 'espeak-ng-data/lang', type: 'directory' },
      { path: 'README.md', type: 'file', size: 4 },
      { path: 'espeak-ng-data/resume.part', type: 'file', size: 4 },
    ])
  }
  if (mode === 'partial' && url.endsWith('/lang/voice%201')) return new Response('x')
  if (mode === 'bad-sha' && url.endsWith('/phontab')) return new Response('oops')
  return new Response('test')
}

try {
  mkdirSync(scripts)
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  for (const path of pkg.files.filter(p => p.startsWith('scripts/'))) {
    copyFileSync(new URL('../' + path, import.meta.url), join(dir, path))
  }
  // 仅将临时副本里的模型摘要替换为 4 字节夹具的实际 SHA，仍走真实流式校验。
  const digest = createHash('sha256').update('test').digest('hex')
  writeFileSync(cli, readFileSync(cli, 'utf8').replaceAll(/'[a-f0-9]{64}'/g, "'" + digest + "'"))
  writeFileSync(stub, 'globalThis.fetch = ' + fakeFetch.toString())
  const short = run('short')
  assert.equal(short.status, 1, '仅 phontab 和不完整的树绝不能报成功')
  assert.equal(short.calls.filter(u => u.includes('/tree/')).length, 4, '两档均应尝试两个源')
  for (const repo of repos) assert.ok(!existsSync(join(cache, repo, manifest)))

  const noIndex = run('no-index')
  assert.equal(noIndex.status, 1, '即使远端清单有 355 个文件，缺少 phonindex 也不能报成功')
  assert.equal(noIndex.calls.filter(u => u.includes('/tree/')).length, 4)
  for (const repo of repos) assert.ok(!existsSync(join(cache, repo, manifest)))

  const partial = run('partial')
  assert.equal(partial.status, 1, '上游返回非空但不完整的文件必须失败')
  for (const repo of repos) assert.ok(!existsSync(join(cache, repo, manifest)))
  const ready = run('ready')
  assert.equal(ready.status, 0, ready.log)
  assert.equal(ready.calls.filter(u => u.includes('/resolve/')).length, 2, '每档应只补下一个文件')
  for (const [i, repo] of repos.entries()) {
    const rev = ['155831f1b4ba23b1f5c058be6a61df90cefb2a37', '914313412b607d95400bcd12446233fbd1248801'][i]
    assert.ok(ready.calls.some(u => u.includes(repo + '/tree/' + rev)))
    assert.ok(ready.calls.some(u => u.endsWith(repo + '/resolve/' + rev + '/espeak-ng-data/lang/voice%201')))
    const repoDir = join(cache, repo)
    const { files } = JSON.parse(readFileSync(join(repoDir, manifest), 'utf8'))
    assert.equal(files.length, 355)
    assert.ok(files.every(f => f.size === 4))
    let fetched = false
    globalThis.fetch = async () => { fetched = true; throw Error('offline') }
    assert.equal(await ensureModelTree({ repo, repoDir, ...KOKORO_TREE,
      primaryHost: '', allowCustomHost: false, broadcast: () => {} }), true)
    assert.equal(fetched, false, '运行时应直接复用预取清单')
  }
  const offline = run('offline')
  assert.equal(offline.status, 0, offline.log)
  assert.deepEqual(offline.calls, [])
  const first = join(cache, repos[0])
  const tree = JSON.parse(readFileSync(join(first, manifest), 'utf8'))
  const index = tree.files.find(f => f.rel === 'espeak-ng-data/phonindex')
  index.rel = 'espeak-ng-data/extra'
  writeFileSync(join(first, index.rel), 'test')
  writeFileSync(join(first, manifest), JSON.stringify(tree))
  assert.equal(run('offline').status, 1, '本地清单也不能以多余文件顶替 phonindex')
  assert.equal(run('ready').status, 0)
  writeFileSync(join(cache, repos[0], entry), 'x')
  assert.equal(run('offline').status, 1, '截断文件离线应失败')
  assert.equal(run('ready').status, 0)
  writeFileSync(join(cache, repos[0], sentinel), 'oops')
  assert.equal(run('bad-sha').status, 1, '语音表补全不能绕过 phontab 的 SHA 校验')
  console.log('✓ Kokoro 两档预取、断点补全、离线复用、短清单和截断文件均已验证')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
