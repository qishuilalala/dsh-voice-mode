# ADR-0002：客户端注入锚点取新旧版本交集，脚本化双向兼容验证

- 状态：已接受
- 日期：2026-09-02

## 背景

dsh 0.1.2-alpha 重构客户端插件体系：`dsh-client-runtime` 下线、`dsh-client-ui-slots` 变为类型品牌，原注入锚点在 alpha 下无法解析。用户要求同一份代码兼容 0.1.1-rc.2 与 0.1.2-alpha。

## 决策

1. `dsh.client.inject` 收敛为两版都存在的 9 个锚点；客户端服务用可选链防御跨版本差异。
2. 放宽 `@deepseek-ai/cordis` peer 至 `^4.0.1`。
3. 用脚本固化双向验证：`check-anchors.mjs`（锚点存在）、`typecheck-dual.sh`（双版本类型）、`smoke-runtime.sh`（隔离启动 + 端点 + 客户端界面/console）、`verify-dual.sh`（编排）。

## 后果

同一份代码可挂载旧新两版；升级 dsh 时可用一条命令回归。锚点交集是当前交集，后续仍可能被上游删除，需要持续检查；版本集合与平台边界见[兼容契约](../compat-contract.md)。
