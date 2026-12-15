// 运行态 boot 镜像的订阅语义：fetchConfig 更新后设置卡必须重算，且单个订阅者异常不连坐。
import assert from 'node:assert/strict'
import { getRuntimeBoot, setRuntimeBoot, subscribeRuntimeBoot } from '../src/runtime-boot.ts'

let passed = 0
const t = (name, fn) => {
  fn()
  passed += 1
  console.log('  ✓ ' + name)
}

console.log('runtime-boot')

t('set 触发订阅；同一对象重复 set 不重复通知', () => {
  let calls = 0
  const off = subscribeRuntimeBoot(() => calls++)
  try {
    const boot = { mode: 'hold', autoSend: true }
    setRuntimeBoot(boot)
    assert.equal(getRuntimeBoot(), boot)
    assert.equal(calls, 1)
    setRuntimeBoot(boot)
    assert.equal(calls, 1, '同一引用不重复通知')
    setRuntimeBoot({ mode: 'toggle' })
    assert.equal(calls, 2)
  } finally {
    off()
    setRuntimeBoot(null)
  }
})

t('退订后不再通知', () => {
  let calls = 0
  const off = subscribeRuntimeBoot(() => calls++)
  off()
  try {
    setRuntimeBoot({ mode: 'hold' })
    assert.equal(calls, 0)
  } finally {
    setRuntimeBoot(null)
  }
})

t('单个订阅者抛错不阻断其他订阅者', () => {
  let good = 0
  const offBad = subscribeRuntimeBoot(() => {
    throw new Error('boom')
  })
  const offGood = subscribeRuntimeBoot(() => good++)
  try {
    setRuntimeBoot({ mode: 'once' })
    assert.equal(good, 1)
  } finally {
    offBad()
    offGood()
    setRuntimeBoot(null)
  }
})

console.log(`runtime-boot：${passed} 项通过`)
