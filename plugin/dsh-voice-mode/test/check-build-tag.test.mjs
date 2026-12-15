// 黑盒回归：隔离 Git 仓库验证发布门 check-build-tag 的三条判据：
//  ① 宿主/界面两份入库产物标签存在且一致；
//  ② 标签是 ref 的祖先，且标签之后 src/build.mjs 未变化；
//  ③ 单侧回填（0.7.54 事故形态）在正式发布路径上直接红，而不是只靠事后 CI。
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const fixture = mkdtempSync(join(tmpdir(), 'check-build-tag-test-'))
const git = (...args) => execFileSync('git', args, { cwd: fixture, encoding: 'utf8' })
const run = () =>
  spawnSync(process.execPath, ['scripts/check-build-tag.mjs'], { cwd: fixture, encoding: 'utf8' })
const writeLib = (clientTag, hostTag) => {
  writeFileSync(join(fixture, 'lib/client.js'), `globalThis.__DSHVM_BUILD_TAG__ = "${clientTag}";\nexport const x = 1;\n`)
  writeFileSync(join(fixture, 'lib/index.js'), `globalThis.__DSHVM_BUILD_TAG__ = "${hostTag}";\nexport const y = 1;\n`)
}

try {
  for (const dir of ['src', 'scripts', 'lib']) mkdirSync(join(fixture, dir))
  copyFileSync(new URL('../scripts/check-build-tag.mjs', import.meta.url), join(fixture, 'scripts/check-build-tag.mjs'))
  git('init', '--quiet')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  writeFileSync(join(fixture, 'src/a.ts'), 'export const a = 1\n')
  writeFileSync(join(fixture, 'build.mjs'), '// build stub\n')
  git('add', '.')
  git('commit', '-qm', 'src')
  const srcCommit = git('rev-parse', '--short', 'HEAD').trim()

  writeLib(srcCommit, srcCommit)
  git('add', '.')
  git('commit', '-qm', 'lib')
  const ok = run()
  assert.equal(ok.status, 0, ok.stdout + ok.stderr)
  assert.match(ok.stdout, new RegExp(`BUILD_TAG ${srcCommit} 与 HEAD 的源码一致`))

  // 0.7.54 事故：TAG 提交只回填了 client，index 仍停在旧标签。两份标签各自都是祖先、
  // 且 src 自较新的那个标签后未变——旧门禁会绿，新门禁必须在发布前红。
  const libCommit = git('rev-parse', '--short', 'HEAD').trim()
  writeLib(libCommit, srcCommit)
  const mismatch = run()
  assert.equal(mismatch.status, 1, mismatch.stdout + mismatch.stderr)
  assert.match(mismatch.stderr, /构建标签不一致：lib\/client\.js=.* vs lib\/index\.js=/)

  // 宿主/界面两侧都落后于源码变更，也必须红（不允许用同样的旧标签蒙混）。
  writeLib(srcCommit, srcCommit)
  writeFileSync(join(fixture, 'src/a.ts'), 'export const a = 2\n')
  git('add', 'src/a.ts')
  git('commit', '-qm', 'src change')
  const stale = run()
  assert.equal(stale.status, 1, stale.stdout + stale.stderr)
  assert.match(stale.stderr, /之后源码已变化，lib 落后/)

  console.log('check-build-tag：3 项通过')
} finally {
  rmSync(fixture, { recursive: true, force: true })
}
