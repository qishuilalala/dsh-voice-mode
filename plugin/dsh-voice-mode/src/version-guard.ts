/**
 * 宿主 ↔ 界面版本一致性判定（Issue #78 排查副产物）。
 *
 * 背景：dsh 的插件**宿主侧**（`lib/index.js`）在进程启动时加载，而**浏览器侧 bundle**
 * （`lib/client.js`）由 `/plugins/??…&rev=<内容哈希>` 端点按请求从磁盘读取、`rev` 随内容变化。
 * 于是「升级插件后只刷新页面、不重启宿主」会出现**混合版本**：界面已是新版、宿主仍是旧版，
 * 任何宿主侧的修复都不会生效，而现象上与「没修好」完全一样（本次排查就踩到这个坑：
 * 生产宿主仍是 11-20 启动的 v0.7.39，磁盘/界面早已是 v0.7.48）。
 *
 * 判定只用构建标签（`BUILD_TAG` = 构建时的 git 短哈希）：两侧相等才是同一次构建。
 * 缺失/unknown 一律不报警（避免老版本或非 git 构建误报）。
 */

/** 两侧是否来自不同构建。unknown/空值视为不可判定 → 不报警。 */
export function isVersionMismatch(clientTag: unknown, hostTag: unknown): boolean {
  const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '')
  const client = norm(clientTag)
  const host = norm(hostTag)
  if (!client || !host) return false
  if (client === 'unknown' || host === 'unknown') return false
  return client !== host
}

/** 面向用户的提示文案（中文由 strings 提供，这里只做占位替换，便于单测）。 */
export function versionMismatchText(template: string, clientTag: string, hostTag: string): string {
  return String(template)
    .replace('{client}', String(clientTag || '?'))
    .replace('{host}', String(hostTag || '?'))
}
