#!/usr/bin/env node
/**
 * 发布门（E-1 / OQ3）：入库产物里的构建标签（0.7.51 起为 banner 注入的 globalThis 行，
 * 旧产物为 `var BUILD_TAG = "…"`）必须是 HEAD 的祖先（或自身），
 * 且 BUILD_TAG..HEAD 之间 src/ 与 build.mjs 没有变化——即「入库产物 = 当前源码的构建物」。
 * 为什么不要求 BUILD_TAG == HEAD：lib 自己的提交必然晚于它所嵌入的哈希（自指），
 * 正典流程 = 提交源码 → build（BUILD_TAG=该提交）→ 提交 lib → 在 lib 提交打 tag；
 * 只要中间没再改 src，就等价。v0.7.26/27/28 的缺陷是 tag 内 lib 落后于 src（见 OQ3）。
 *
 * 0.7.54 复盘补强：宿主产物 lib/index.js 与界面产物 lib/client.js 的构建标签必须一致。
 * 事故：TAG 提交只回填 client，tag 内 index 落后一版；旧门禁只读 client，release.yml 又在
 * build 前运行，故 tag 树自相矛盾仍可放行。该检查只看入库文件、不依赖构建产物，必须在
 * release.yml 的 Build 之前运行；CI 的 check-lib-drift 同位置另有成对检查。
 * 用法：node scripts/check-build-tag.mjs [ref=HEAD]   退出码 0 绿 / 1 红
 */
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ref = process.argv[2] || 'HEAD'
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const fail = (m) => { console.error('✗ check-build-tag: ' + m); process.exit(1) }

/** 读入库产物的构建标签；新形态（globalThis banner）与旧形态（var BUILD_TAG）都接受。 */
function buildTagOf(rel) {
  const src = readFileSync(join(root, rel), 'utf8')
  const m =
    src.match(/globalThis\.__DSHVM_BUILD_TAG__\s*=\s*"([0-9a-f]{7,40}|unknown)"/) ||
    src.match(/BUILD_TAG\s*=\s*"([0-9a-f]{7,40}|unknown)"/)
  if (!m) fail(`${rel} 里找不到 BUILD_TAG`)
  return m[1]
}

const clientTag = buildTagOf('lib/client.js')
const hostTag = buildTagOf('lib/index.js')
if (clientTag !== hostTag) {
  fail(
    `入库产物构建标签不一致：lib/client.js=${clientTag} vs lib/index.js=${hostTag}\n` +
      '  → 同次 node build.mjs 重建两份产物并一起提交；TAG 提交必须同时回填，否则 tag 树自相矛盾',
  )
}
const tag = clientTag
if (tag === 'unknown') fail('BUILD_TAG=unknown（在非 git 环境构建）')
try { git('cat-file', '-e', tag + '^{commit}') } catch { fail(`BUILD_TAG ${tag} 不是仓库中的提交（浅克隆？需 fetch-depth: 0）`) }
try { git('merge-base', '--is-ancestor', tag, ref) } catch { fail(`BUILD_TAG ${tag} 不是 ${ref} 的祖先`) }
const changed = git('diff', '--name-only', tag, ref, '--', 'src', 'build.mjs').split('\n').filter(Boolean)
if (changed.length) fail(`BUILD_TAG ${tag} 之后源码已变化，lib 落后：\n  ${changed.join('\n  ')}\n  → 重新 node build.mjs 并提交 lib，再打 tag`)
console.log(`✓ BUILD_TAG ${tag} 与 ${ref} 的源码一致`)
