# 当前恢复点（2026-12-24）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.62`（2026-12-24；修正 v0.7.61 两处 Issue #93 回归：并发定稿保序时提前/重复恢复旧自动发送、900ms 尾窗吞掉朗读后短回复；保留自动发送修复、默认开启 `noiseSuppression`（可关）、`llmCorrect` 独立模型设置；发布提交 `cd8a67f`，tag `v0.7.62` 指向 lib 提交 `7310da9`；npm `latest=0.7.62`、`gitHead=7310da9`，GitHub Release 已生成）。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.4.0-alpha.1`（矩阵 13/37/34）；细节见 [兼容契约](../compat-contract.md)。构建使用 `vendor` 内锁定的 `@voice-mode/core@0.1.0`；`lib/` 与源码分提交。
- **线上运行态**：2026-12-23 18:21:14 重启 dsh.service 后加载 v0.7.59；`/voice-mode/config` 实测 `buildTag=cf0a564`、`streamingAsrModel=zh`（设置默认 zh，ASR 模型 zh 且 ready；线上 API 切 en 再切回 zh 已验证于 v0.7.57 时）。v0.7.60–v0.7.62 发布后尚未升级生产宿主；本次 v0.7.62 重启部署进行中，完成后回填。
- **回滚锚点**：上一正式版本 `v0.7.61`，当前正式版本 `v0.7.62`。

## 开放风险

- **真机验收未完成**：真实麦克风、多口音、噪声、回声与听感尚未复核；自动化、真实模型离线链路与 TTS 样本不能替代。步骤见 [must-verify-manually](../qa/must-verify-manually.md)。
- **Kroko 许可版本未确认**：英文流式模型上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态三项 Important，以及两项待复现项仍未闭环；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。
- **Issue #93 真机复核（2026-12-24）**：代码已修复并有自动化回归（126 个测试脚本：124 个 `*.test.mjs` + 2 个集成脚本）；真实高底噪/回声环境、默认开启 `noiseSuppression` 与原生 AEC/外放打断的兼容性、400ms 尾窗对「朗读结束后立即抢话」的截字/回声残留、`llmCorrect` 独立模型的真实宿主调用，以及已知未做的「阈值可调设置」与「纠错动态耗时秒数」仍需真机/产品复核，见 [must-verify-manually](../qa/must-verify-manually.md)。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)。npm 0.7.62 已核验（229 字符双语描述、36 关键词、tarball sha512 与 registry integrity 一致、tarball 双产物 BUILD_TAG=7310da9；仓库 lib 由发布提交 `cd8a67f` 构建，BUILD_TAG=cd8a67f）；外部目录/商店不在本仓库跟踪或提交。
- 测试：`cd plugin/dsh-voice-mode && pnpm run typecheck && pnpm test`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
