/**
 * Issue #15 批 6：运行态 boot 快照镜像（设置卡片「当前生效值」的数据源）。
 *
 * 为什么需要它：设置卡片（host 侧 settings 槽位）拿不到客户端 bus，而「当前生效值」
 * 的真语义 = **运行中的语音会话实际在用的配置** = 客户端 fetchConfig（每次进入语音
 * 模式）拉到的 boot 快照。host 的 /config 与 /settings 同源（都返回 vset）——拿它俩
 * 互比在稳态永相等（审查 I-1：那只能比出「挂载时的一次性快照」，是同类 misleading）。
 *
 * 生命周期：客户端 fetchConfig 成功即刷新（进入语音模式、会话切换、以及快捷菜单/快捷键
 * 等触发 `dshvm-settings-changed` 后；无轮询）；null = 本页面加载后还没拉到过配置——此时
 * 卡片**不渲染**待生效列表（保守：没有运行态快照可比对，不猜）。
 *
 * 订阅：设置卡片经 useSyncExternalStore 订阅，避免「fetchConfig 已更新镜像、但卡片未重渲染」
 * 导致待生效提示停留在旧值（0.7.54 后实测：改快捷键后提示仍显示旧快捷键，切一次分段才消失）。
 */

let runtimeBoot: Record<string, unknown> | null = null
const listeners = new Set<() => void>()

/** fetchConfig 成功后调用（client.tsx）。 */
export function setRuntimeBoot(boot: Record<string, unknown> | null): void {
  if (runtimeBoot === boot) return
  runtimeBoot = boot
  for (const fn of [...listeners]) {
    try {
      fn()
    } catch {
      // 单个订阅者异常不得阻断其余订阅者刷新
    }
  }
}

/** 设置卡片渲染时读取（settings-form.tsx）。 */
export function getRuntimeBoot(): Record<string, unknown> | null {
  return runtimeBoot
}

/** 订阅运行态镜像变化（设置卡片用 useSyncExternalStore 消费）。 */
export function subscribeRuntimeBoot(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
