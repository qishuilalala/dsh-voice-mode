/**
 * P2-2/2-3 语义端点判定单测（纯函数，离线）：连词升档 / 长句缓冲 / 普通句最小窗口 / RMS。
 * 批 E：普通句从「立即端点 0ms」改为「保底 200ms」（CONFIRM_MIN_MS）——B5 主因候选 1
 * 修复（自然换气停顿 ≥silenceMs 误切段）。最小窗口契约由 endpoint-short.test.mjs 守住。
 */
import assert from 'node:assert/strict'
import { endpointConfirmMs, rmsOf, CONJUNCTION_TAIL } from '../src/asr-host.ts'

let passed = 0
const t = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`) }

t('普通句（句号收尾）→ 确认窗口 CONFIRM_MIN_MS（200ms，最小窗口防换气停顿误切段）', () => {
  assert.equal(endpointConfirmMs('今天天气不错。', 3000), 200)
})

t('列举连词结尾（可能续说）→ 升档多等 800ms', () => {
  assert.equal(endpointConfirmMs('先准备材料，然后', 3000), 800)
})

t('其他延续词（还有/比如/或者）→ 均升档', () => {
  assert.equal(endpointConfirmMs('你可以说中文，还有', 3000), 800)
  assert.equal(endpointConfirmMs('比如', 3000), 800)
  assert.equal(endpointConfirmMs('或者', 3000), 800)
})

t('长句（>8s）→ 给 350ms 缓冲（防句内小停顿误切）', () => {
  assert.equal(endpointConfirmMs('这是一段比较长的说明内容。', 9000), 350)
})

t('连词结尾且长句 → 连词升档优先（800）', () => {
  assert.equal(endpointConfirmMs('我们再讨论一下，然后', 12000), 800)
})

t('rmsOf：空输入 0、按平方根均值计算', () => {
  assert.equal(rmsOf(new Float32Array(0)), 0)
  const half = rmsOf(new Float32Array([1, 0, 1, 0]))
  assert.ok(Math.abs(half - Math.SQRT1_2) < 1e-6, `rms=${half}`)
})

t('CONJUNCTION_TAIL 正则集生效（尾部带空格容错）', () => {
  assert.ok(CONJUNCTION_TAIL.test('然后'))
  assert.ok(CONJUNCTION_TAIL.test('接着'))
  assert.ok(!CONJUNCTION_TAIL.test('后来'))
  assert.ok(!CONJUNCTION_TAIL.test('目前'))
})

console.log('英文连词（仅 english=true 启用，默认中文路径零行为变化）')
t('英文连词/延续词结尾（大小写不敏感、允许尾随 ASCII 标点）→ 800ms', () => {
  for (const s of ['We should check the logs and', 'we should check the logs AND,', 'but the server is down so', 'I will finish this because', 'first then', 'also', 'plus']) {
    assert.equal(endpointConfirmMs(s, 3000, true), 800, `"${s}" 应升档`)
  }
  for (const s of ['sand', 'command', 'also known as', '今天天气不错。']) {
    assert.equal(endpointConfirmMs(s, 3000, true), 200, `"${s}" 不应升档`)
  }
  // 默认参数（中文/未传 english）不启用英文规则
  assert.equal(endpointConfirmMs('We should check the logs and', 3000), 200)
})

console.log(`\nendpoint：${passed} 项通过`)
