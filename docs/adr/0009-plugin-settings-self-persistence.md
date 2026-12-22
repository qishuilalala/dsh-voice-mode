# ADR-0009：插件设置自持久化与覆盖层

- 状态：已接受
- 日期：2026-10-02

## 背景

dsh 0.1.7 起设置分层；`settingsScope` 在客户端消失，官方 store 只接受 `.volatile()` 字段，插件设置需要全版本、桌面端一致并跨刷新/重启保留。

## 决策

- ≤0.1.6：沿用 `ctx.settings.register` 官方存储。
- ≥0.1.7：写 `$DSH_HOME/voice-mode.settings.json` 覆盖层（0600），经 `GET/POST /voice-mode/settings` 读写；体积 ≤16KB、键白名单、schema 校验，非法值/跨源写入拒绝；`409` 保留给旧路径。
- 设置入口：`settings.plugin.item`（旧版）与 `settings.section`（全版本）并存；首次启动从旧设置迁移一次。
- 不采用“门控 + 官方 store”方案：收益仅 CLI 互通，代价是旧宿主启动风险与双重兼容成本。

## 后果

≥0.1.7 设置不在官方 store（不与 `dsh settings` 互通），多一条持久化路径；但全版本和桌面端行为一致。测试见 `test/settings-store.test.mjs`、`settings-load.test.mjs`。
