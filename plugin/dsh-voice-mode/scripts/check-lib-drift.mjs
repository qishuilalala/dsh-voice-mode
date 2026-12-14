#!/usr/bin/env node
// 按当前依赖调用唯一构建入口，临时产物与 Git 跟踪的 lib 工作区文件比较。
// CI 必须在 Build 前运行；本地先按锁文件安装。不会覆盖 lib 或修改 Git 索引。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ignored = 'lib/.msedge-tts.meta.json'

function filesIn(dir, prefix = 'lib') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = `${prefix}/${entry.name}`
    return entry.isDirectory() ? filesIn(join(dir, entry.name), file) : [file]
  }).filter((file) => file !== ignored)
}

function normalize(file, bytes) {
  // 只忽略「构建标签赋值」这一行；版本、依赖、空白及其它字符串均参与比较。
  //   · lib/client.js：界面侧构建标签（用于 /config 比对与埋点）
  //   · lib/index.js：宿主侧构建标签（0.7.49 起 /config 暴露 buildTag，供界面检测混合版本）
  // 该值等于构建时的 git 短哈希，每次提交都会变，属于"按设计非确定"的内容；若不忽略，
  // 每次「源码提交 + lib 重建」都会被误判为产物漂移（0.7.49 实测踩到）。
  // 接受 var/const/let 三种声明形态（esbuild 对不同 format 的输出不同）。
  if (file !== 'lib/client.js' && file !== 'lib/index.js') return bytes
  const text = bytes.toString('utf8')
  let normalized = text
  // 客户端：var BUILD_TAG = "<hash>";
  normalized = normalized.replace(/^((?:var|const|let) BUILD_TAG = ")(?:[0-9a-f]{7,40}|unknown)(";)$/m, '$1<BUILD_TAG>$2')
  // 宿主（0.7.49+）：banner 写入的 globalThis 标签
  normalized = normalized.replace(/^(globalThis\.__DSHVM_BUILD_TAG__ = ")(?:[0-9a-f]{7,40}|unknown)(";)$/m, '$1<BUILD_TAG>$2')
  return normalized === text ? bytes : Buffer.from(normalized)
}

function firstDifference(a, b) {
  let offset = 0
  while (offset < Math.min(a.length, b.length) && a[offset] === b[offset]) offset++
  const prefix = a.subarray(0, offset).toString('utf8').split('\n')
  const excerpt = (bytes) => offset === bytes.length ? '<EOF>' : JSON.stringify(bytes.subarray(offset, offset + 100).toString('utf8'))
  return `首处差异：字节 ${offset + 1}，第 ${prefix.length} 行，第 ${prefix.at(-1).length + 1} 列（归一化后）\n` +
    `    入库：${excerpt(a)}\n    重建：${excerpt(b)}`
}

/**
 * 入库产物的构建标签必须成对一致（0.7.54 发布流程事故防复发）。
 * 事故：TAG 提交只回填 `lib/client.js`，checkout 出来的 tag 里 `lib/index.js` 落后一版；
 * 本次因 release.yml 在 publish 前重建两份产物而未污染 npm 包，但提交树自相矛盾，
 * 且同类问题若发生在本地发布路径会直接发布「界面与宿主版本不一致」误报的包。
 * 该检查在 Build 前运行（CI 同位置），只看入库文件，不依赖构建产物。
 */
function committedBuildTag(rel) {
  const text = readFileSync(join(root, rel), 'utf8')
  const m = text.match(/globalThis\.__DSHVM_BUILD_TAG__ = "([0-9a-f]{7,40}|unknown)"/) ||
    text.match(/^(?:var|const|let) BUILD_TAG = "([0-9a-f]{7,40}|unknown)";$/m)
  if (!m) throw new Error(`${rel} 里找不到构建标签（BUILD_TAG / __DSHVM_BUILD_TAG__）`)
  return m[1]
}
try {
  const hostTag = committedBuildTag('lib/index.js')
  const clientTag = committedBuildTag('lib/client.js')
  if (hostTag !== clientTag) {
    console.error(`✗ 构建标签不一致：lib/index.js=${hostTag} vs lib/client.js=${clientTag}`)
    console.error('  发布后会出现「界面与宿主版本不一致」误报；应同次 node build.mjs 重建两份产物并一起提交（TAG 提交必须回填双方）。')
    process.exit(1)
  }
} catch (error) {
  console.error(`✗ check-lib-drift：${error.message}`)
  process.exit(1)
}

let temp
try {
  const tracked = execFileSync('git', ['ls-files', '-z', '--', 'lib'], { cwd: root, encoding: 'utf8' })
    .split('\0').filter((file) => file && file !== ignored)
  if (!tracked.length) throw new Error('没有 Git 跟踪的 lib 产物')
  temp = mkdtempSync(join(tmpdir(), 'dsh-lib-drift-'))
  execFileSync(process.execPath, ['build.mjs', '--outdir', temp], { cwd: root, stdio: 'inherit' })
  const rebuilt = filesIn(temp)
  const trackedSet = new Set(tracked)
  const rebuiltSet = new Set(rebuilt)
  let failures = 0
  for (const file of [...new Set([...tracked, ...rebuilt])].sort()) {
    let difference
    if (!trackedSet.has(file)) difference = '重建生成了未入库产物'
    else if (!rebuiltSet.has(file)) difference = '入库产物未被重建（已删除或改名）'
    else {
      try {
        const expected = normalize(file, readFileSync(join(root, file)))
        const actual = normalize(file, readFileSync(join(temp, file.slice('lib/'.length))))
        if (!expected.equals(actual)) difference = firstDifference(expected, actual)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        difference = '工作区缺少入库产物'
      }
    }
    if (difference) {
      console.error(`✗ ${file}：${difference}`)
      failures++
    }
  }
  if (failures) {
    console.error(`✗ check-lib-drift：${failures} 个产物不一致；请核对依赖、重建并提交 lib。`)
    process.exitCode = 1
  } else {
    console.log(`✓ check-lib-drift：${tracked.length} 个入库产物与重建一致（忽略 BUILD_TAG）`)
  }
} catch (error) {
  console.error(`✗ check-lib-drift：${error.message}`)
  process.exitCode = 1
} finally {
  if (temp) rmSync(temp, { recursive: true, force: true })
}
