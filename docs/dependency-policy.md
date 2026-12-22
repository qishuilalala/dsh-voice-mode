# 依赖升级政策

适用于 `plugin/dsh-voice-mode`。版本由 `pnpm-lock.yaml` 锁定；合并门槛如下。

| 类别 | 内容 | 合并门槛 |
| --- | --- | --- |
| 开发工具与宿主类型 | TypeScript、esbuild、playwright-core、`@types/*`、`@deepseek-ai/dsh-*` 类型包、Cordis | 类型矩阵 + 单测 + 构建；升级后检查产物差异 |
| 运行时依赖 | `sherpa-onnx` / `sherpa-onnx-node`（需成对同版本）、`schemastery` | 大版本先核对 API 面；原生推理升级必须跑真实模型离线闸（`test/offline-gates.mjs`）和安装形态 |
| 内联依赖 | `msedge-tts` 打入 `lib/msedge-tts.cjs`；`@voice-mode/core` 来自 `vendor/voice-mode-core-0.1.0.tgz` | 重建产物；用 `scripts/gen-third-party-notices.mjs` 更新声明，并跑 `check-notices-versions.mjs`；实际服务/共享逻辑回归 |

- 运行时 major（`sherpa-onnx` 等）不能只看绿测；已发生的 1.13.6 兼容/性能问题由真实模型离线闸拦截，后续严格执行。
- 共享核心来自仓内 vendor 包；同步时同时更新 tgz 与锁文件，重建并提交 `lib/`。
- 内联依赖的传递漏洞随发布包分发；`pnpm-workspace.yaml` 的 `overrides` 修复后重新内联并跑 `pnpm audit --audit-level high`。
- 说明：`sherpa-onnx` 的模型文件按 SHA256 校验，模型下载与许可说明见 [NOTICE](../plugin/dsh-voice-mode/NOTICE) 与 [兼容契约](compat-contract.md)。
