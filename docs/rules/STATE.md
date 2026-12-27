# 当前恢复点（2026-12-27）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.63`（2026-12-27；兼容 dsh `0.4.0-alpha.3` 与 `0.4.0-rc.1`，矩阵 12/39/36；发布提交 `5fa6c5b`，tag `v0.7.63` 指向 lib 提交 `4eb1512`；npm `latest=0.7.63`、`gitHead=4eb1512`，GitHub Release 已生成）。
- **主线未发布**　已修复引用和附件听写、切会话慢定稿、连续松手、停止与跳句、模型就绪误报和缺条件冒烟。真实输入层已加入 CI。验收证据、兼容取舍和未测项见[主线复核](../findings/2026-12-27-voice-review.md)。本轮未重启线上服务。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.4.0-rc.1`（矩阵 12/39/36）；细节见 [兼容契约](../compat-contract.md)。构建使用 `vendor` 内锁定的 `@voice-mode/core@0.1.0`；`lib/` 与源码分提交。
- **线上运行态（发布时记录）**　2026-12-27 09:20:05 重启 dsh.service（旧 PID 2814089，2026-12-24 14:58:06 启动；新 PID 3657672，2026-12-27 09:20:06 启动），加载 v0.7.63（`buildTag=5fa6c5b`），dsh 核心仍 `0.3.0-rc.1`；本地 `plugin/dsh-voice-mode/node_modules` 已按锁文件对齐（`@deepseek-ai/cordis 4.2.1`、`@deepseek-ai/schemastery 3.20.1`、`@types/react 19.3.4`、`playwright-core 1.66.1`、`typescript 7.1.2`）；`/voice-mode`、`/voice-mode/config`、`/voice-mode/settings`、`/voice-mode/models/status` 均 200；`/config` 实测 `buildTag=5fa6c5b`、`autoSend=true`、`mode=hold`、`noiseSuppression=true`、`llmCorrect=false`、`streamingAsrModel=zh`、`ttsEngine=mimo`、`bargeInMode=auto`；`/settings` 为 `managedBy=plugin`，用户覆盖（mode=hold、silenceMs=1500、shortcut=Ctrl+Shift+V、ttsEngine=mimo 等）全部保留，新字段 `llmCorrectProvider/Model/ReasoningEffort` 为 `""`；启动日志严重错误计数 0；client bundle rev `80c342792563` 含 `hasPendingFinals`、`ECHO_TAIL_MS=400` 且 `BUILD_TAG=5fa6c5b`；本次重启由独立 transient 单元执行，会话经 `session-auto-resume` 恢复。
- **开发依赖（2026-12-24）**：PR #91 合并（`@deepseek-ai/cordis 4.2.1`、`@deepseek-ai/schemastery 3.20.1`、`@types/react 19.3.4`、`playwright-core 1.66.1`，`lib` 已重建且本地 node_modules 已按 `pnpm install --frozen-lockfile` 对齐）；PR #92 合并（TypeScript `7.1.2`，6 个 AST 守卫测试改走 `typescript/sync` + `typescript/ast` 兼容包装 `test/ts-ast.mjs`）；两项均已通过 CI/Scan。
- **回滚锚点**：上一正式版本 `v0.7.62`，当前正式版本 `v0.7.63`。

## 开放风险

- **真机验收未完成**：真实麦克风、多口音、噪声、回声与听感尚未复核；自动化、真实模型离线链路与 TTS 样本不能替代。步骤见 [must-verify-manually](../qa/must-verify-manually.md)。
- **Kroko 许可版本未确认**：英文流式模型上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态三项 Important 仍待复核。无 finish 的流结束行为仍需真实宿主事件。慢定稿已在模拟时序下复现并修复，仍需真机验证；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。
- **Issue #93 真机复核（2026-12-24）**：代码已修复并有自动化回归（当时清单共 126 个文件）；真实高底噪/回声环境、默认开启 `noiseSuppression` 与原生 AEC/外放打断的兼容性、400ms 尾窗对「朗读结束后立即抢话」的截字/回声残留、`llmCorrect` 独立模型的真实宿主调用，以及已知未做的「阈值可调设置」与「纠错动态耗时秒数」仍需真机/产品复核，见 [must-verify-manually](../qa/must-verify-manually.md)。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)。npm 0.7.63 已核验（229 字符双语描述、36 关键词、tarball sha512 与 registry integrity 一致、tarball 双产物 BUILD_TAG=4eb1512；仓库当前 lib 的 BUILD_TAG=5fa6c5b）；外部目录/商店不在本仓库跟踪或提交。
- 测试：`cd plugin/dsh-voice-mode && pnpm install --frozen-lockfile && pnpm run build && pnpm run typecheck && pnpm test`（干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`）；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
