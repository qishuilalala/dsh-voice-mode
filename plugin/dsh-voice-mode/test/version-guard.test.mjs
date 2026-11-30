/**
 * 宿主 ↔ 界面版本一致性判定（Issue #78 排查副产物）。
 *
 * 为什么要它：dsh 插件分两半——宿主 `lib/index.js` 在进程启动时加载，浏览器 `lib/client.js`
 * 由 `/plugins/…&rev=<内容哈希>` 在**每次请求时从磁盘读取**（实测 rev 随文件内容变化）。
 * 于是「升级插件后只刷新页面、不重启宿主」会形成混合版本：界面新、宿主旧，宿主侧修复
 * 静默不生效，现象与「没修好」完全一样（本次排查即踩到：生产宿主仍是 11-20 启动的 v0.7.39）。
 *
 * 本测试锁三件事：
 *  ① 判定函数只在两侧都是**已知且不同**的构建标签时才报警（unknown/空值不误报）；
 *  ② 提示文案占位替换正确；
 *  ③ 客户端产物确实接入了判定（从 /config 读 buildTag 并调用判定），宿主 /config 也确实
 *     暴露了 buildTag——两侧缺一即红。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isVersionMismatch, versionMismatchText } from '../src/version-guard.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dsh-vm-version-guard-'))
let passed = 0
const t = (name, fn) => {
  fn()
  passed++
  console.log('  ✓ ' + name)
}

console.log('① 判定函数')
t('相同构建标签不报警', () => {
  assert.equal(isVersionMismatch('ab28ae5', 'ab28ae5'), false)
  assert.equal(isVersionMismatch('AB28AE5', 'ab28ae5'), false) // 大小写归一
})
t('两侧已知且不同 → 报警', () => {
  assert.equal(isVersionMismatch('ab28ae5', '075288b'), true)
})
t('缺失/unknown/空值不误报（老版本与非 git 构建）', () => {
  assert.equal(isVersionMismatch(undefined, '075288b'), false)
  assert.equal(isVersionMismatch('ab28ae5', undefined), false)
  assert.equal(isVersionMismatch('', ''), false)
  assert.equal(isVersionMismatch('unknown', 'ab28ae5'), false)
  assert.equal(isVersionMismatch('ab28ae5', 'unknown'), false)
  assert.equal(isVersionMismatch(123, {}), false)
})

console.log('② 提示文案')
t('占位替换（缺失用 ? 兜底）', () => {
  const s = versionMismatchText('界面 {client} / 宿主 {host}', 'ab28ae5', '075288b')
  assert.equal(s, '界面 ab28ae5 / 宿主 075288b')
  assert.equal(versionMismatchText('{client}-{host}', '', ''), '?-?')
})

console.log('③ 两端接线体检（产物级）')
{
  // 客户端：产物必须同时含 buildTag 读取与判定调用
  const clientBundle = join(tmp, 'client.js')
  await build({
    entryPoints: [join(here, '..', 'src', 'client.tsx')],
    outfile: clientBundle,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    define: { __BUILD_TAG__: JSON.stringify('test'), __AUDIO_WORKLET__: JSON.stringify('') },
    logLevel: 'silent',
  })
  const clientSrc = readFileSync(clientBundle, 'utf8')
  t('客户端产物读取 /config 的 buildTag 并做判定', () => {
    assert.ok(clientSrc.includes('buildTag'), '产物未读取 buildTag')
    assert.ok(clientSrc.includes('isVersionMismatch'), '产物未调用版本判定')
    assert.ok(clientSrc.includes('version-mismatch'), '产物缺诊断日志标记')
  })
  // 宿主：/config 载荷必须包含 buildTag 字段
  const hostBundle = join(tmp, 'index.js')
  await build({
    entryPoints: [join(here, '..', 'src', 'index.ts')],
    outfile: hostBundle,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['sherpa-onnx', 'sherpa-onnx-node', 'msedge-tts', 'ws', 'electron'],
    define: { __BUILD_TAG__: JSON.stringify('test') },
    logLevel: 'silent',
  })
  const hostSrc = readFileSync(hostBundle, 'utf8')
  t('宿主产物 /config 暴露 buildTag', () => {
    assert.ok(/buildTag:\s*/.test(hostSrc), '宿主 /config 未暴露 buildTag')
  })
}

rmSync(tmp, { recursive: true, force: true })
console.log(`\nversion-guard：${passed} 项断言通过`)
