/**
 * Issue #93 设置字段接线守卫（host/schema/client/ASR/UI 五端 + 生效时机）。
 * 行为测试：test/llm-correct.test.mjs（独立模型）、test/issue93-noise-suppression.test.mjs（降噪约束）、
 * test/issue93-autosend-e2e.test.mjs（自动发送）。本文件防止字段在某一端漏接。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const indexSrc = read('src/index.ts')
const stringsSrc = read('src/strings.ts')
const formSrc = read('src/settings-form.tsx')
const pendingSrc = read('src/effective-pending.ts')
const clientSrc = read('src/client.tsx')
const asrSrc = read('src/asr.ts')

let passed = 0
const t = (name, fn) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const count = (src, re) => (src.match(re) ?? []).length

const schemaStart = indexSrc.indexOf('export function createVoiceSettingsSchema')
const schemaBody = indexSrc.slice(schemaStart, indexSrc.indexOf('\n}', schemaStart))
const configSchemaStart = indexSrc.indexOf('export const Config: z<Config> = z.object')
const configSchemaBody = indexSrc.slice(configSchemaStart, indexSrc.indexOf('\n})', configSchemaStart))

t('host：四个字段齐备于 VoiceSettingsValue / defaults / DESC / settings schema / Config / fromConfig', () => {
  for (const field of ['llmCorrectProvider', 'llmCorrectModel', 'llmCorrectReasoningEffort']) {
    assert.match(indexSrc, new RegExp(`\\b${field}: string\\b`), `VoiceSettingsValue/Config interface 缺 ${field}: string`)
    assert.match(indexSrc, new RegExp(`\\b${field}: ''`), `defaults 缺 ${field}: ''`)
    assert.equal(count(indexSrc, new RegExp(`^  ${field}: en\\.desc`, 'gm')), 1, `DESC 缺 ${field}`)
    assert.match(schemaBody, new RegExp(`\\b${field}: z\\s*\\.string\\(\\)`), `settings schema 缺 ${field}`)
    assert.match(configSchemaBody, new RegExp(`\\b${field}: z\\.string\\(\\)\\.default\\(''\\)`), `Config schema 缺 ${field}`)
    assert.equal(
      count(indexSrc, new RegExp(`llmCorrectProvider, llmCorrectModel, llmCorrectReasoningEffort, noiseSuppression`, 'g')),
      2,
      'voiceSettingsFromConfig 的 destructure/return 必须都带三个模型字段',
    )
  }
  assert.match(indexSrc, /\bnoiseSuppression: boolean\b/, 'VoiceSettingsValue/Config interface 缺 noiseSuppression: boolean')
  assert.match(indexSrc, /\bnoiseSuppression: true,/, 'defaults 缺 noiseSuppression: true（Issue #93 默认开启降噪）')
  assert.equal(count(indexSrc, /^  noiseSuppression: en\.desc/m), 1, 'DESC 缺 noiseSuppression')
  assert.match(schemaBody, /\bnoiseSuppression: z\.boolean\(\)/, 'settings schema 缺 noiseSuppression')
  assert.match(configSchemaBody, /\bnoiseSuppression: z\.boolean\(\)\.default\(true\)/, 'Config schema 缺 noiseSuppression default(true)')
})

t('host：/correct 把三字段传入 correctText；/config 回传 noiseSuppression', () => {
  assert.match(indexSrc, /correctText\(ctx, trimmed, lang, \{/, '/correct 未传独立模型 override')
  for (const field of ['llmCorrectProvider', 'llmCorrectModel', 'llmCorrectReasoningEffort']) {
    assert.match(indexSrc, new RegExp(`\\b${field},\\s*$`, 'm'), `/correct 未把 ${field} 传给 correctText`)
  }
  assert.match(indexSrc, /\bnoiseSuppression: vset\.noiseSuppression,/, '/config 未回传 noiseSuppression')
})

t('strings：四组 label/desc（及占位符）中英双语均落地', () => {
  for (const key of [
    'llmCorrectProviderLabel',
    'llmCorrectModelLabel',
    'llmCorrectReasoningEffortLabel',
    'noiseSuppressionLabel',
    'descLlmCorrectProvider',
    'descLlmCorrectModel',
    'descLlmCorrectReasoningEffort',
    'descNoiseSuppression',
    'llmCorrectProviderPlaceholder',
    'llmCorrectModelPlaceholder',
    'llmCorrectReasoningEffortPlaceholder',
  ]) {
    assert.ok(count(stringsSrc, new RegExp(`^  ${key}:`, 'gm')) >= 2, `strings 缺 zh/en 双语的 ${key}`)
  }
})

t('settings-form：4 个新设置行存在，LLM 三字段用 TextField，降噪用 CheckRow', () => {
  for (const field of ['llmCorrectProvider', 'llmCorrectModel', 'llmCorrectReasoningEffort']) {
    assert.match(formSrc, new RegExp(`<Row name="${field}" desc=\\{tr\\('desc\\w+'\\)\\}>`), `缺少 ${field} 行`)
    assert.match(formSrc, new RegExp(`<TextField[\\s\\S]{0,160}field="${field}"`), `${field} 未用 TextField`)
  }
  assert.match(formSrc, /<Row name="noiseSuppression" desc=\{tr\('descNoiseSuppression'\)\}>/, '缺少 noiseSuppression 行')
  assert.match(formSrc, /<CheckRow field="noiseSuppression" checked=\{value\.noiseSuppression !== false\}/, 'noiseSuppression 未用 CheckRow（默认开）')
  assert.match(formSrc, /\bnoiseSuppression: \(v\) => \(v \? tr\('valueOn'\) : tr\('valueOff'\)\),/, 'NEXT_ENTRY_FMT 缺 noiseSuppression')
  assert.match(pendingSrc, /\{ key: 'noiseSuppression', label: 'noiseSuppressionLabel' \}/, 'noiseSuppression 未登记为下次进入生效')
})

t('client/asr：boot 默认开、fetchConfig 白名单、AsrConfig 与 getUserMedia 约束贯通', () => {
  assert.equal(count(clientSrc, /^\s+noiseSuppression: true,/gm), 2, 'DEFAULT_BOOT/bootNow 两处默认值缺 noiseSuppression:true')
  assert.equal(count(clientSrc, /^\s+noiseSuppression: boolean$/gm), 1, 'VoiceBootConfig 缺 noiseSuppression')
  assert.match(clientSrc, /\bnoiseSuppression: c\.noiseSuppression !== false,/, 'fetchConfig 未按「缺省开、显式 false 关」透传 noiseSuppression')
  assert.match(clientSrc, /\bnoiseSuppression: cfg\.noiseSuppression !== false,/, 'createAsrEngine 未按「缺省开、显式 false 关」传 noiseSuppression')
  assert.match(asrSrc, /\bnoiseSuppression\?: boolean/, 'AsrConfig 缺 noiseSuppression')
  assert.match(asrSrc, /\bnoiseSuppression: config\.noiseSuppression !== false,/, 'getUserMedia 未按配置请求 noiseSuppression')
})

console.log(`\nissue93-settings-wiring：${passed} 项通过`)
