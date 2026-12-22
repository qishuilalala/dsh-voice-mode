/**
 * 设置 schema ↔ 插件 README 键表一致性守卫。
 * 用户按插件 README 配不出新能力是真实缺陷；开发者上下文不再维护全量设置表。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../../../', import.meta.url)
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8')

const indexSrc = read('plugin/dsh-voice-mode/src/index.ts')
const pluginReadme = read('plugin/dsh-voice-mode/README.md')
const pluginReadmeEn = read('plugin/dsh-voice-mode/README.en.md')

function schemaKeys(src) {
  const start = src.indexOf('export function createVoiceSettingsSchema')
  assert.ok(start > 0, '找不到 createVoiceSettingsSchema')
  const body = src.slice(start, src.indexOf('\n}', start))
  return [...body.matchAll(/^ {4}([a-zA-Z][a-zA-Z0-9]*): z/gm)].map((m) => m[1])
}

const readmeKeys = (md) => new Set([...md.matchAll(/^\|\s*`([a-zA-Z][a-zA-Z0-9]*)`\s*\|/gm)].map((m) => m[1]))

const inSchema = new Set(schemaKeys(indexSrc))
assert.ok(inSchema.size >= 25, 'schema 字段解析异常：' + inSchema.size)

let passed = 0
const t = (name, fn) => { fn(); passed += 1; console.log(`  ✓ ${name}`) }

console.log('settings-doc-consistency')

for (const [name, md] of [['README.md', pluginReadme], ['README.en.md', pluginReadmeEn]]) {
  t(`schema 的每个用户可见键都写进了 ${name} 设置表`, () => {
    const documented = readmeKeys(md)
    const missing = [...inSchema].filter((k) => !documented.has(k))
    assert.deepEqual(missing, [], `${name} 设置表缺这些键：` + missing.join(', '))
  })
  t(`${name} 设置表没有 schema 不存在的键`, () => {
    const stale = [...readmeKeys(md)].filter((k) => !inSchema.has(k))
    assert.deepEqual(stale, [], `${name} 有 schema 不存在的键：` + stale.join(', '))
  })
}

console.log(`\n${passed} passed`)
