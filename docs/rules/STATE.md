# 当前恢复点（2026-12-22）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.57`（发布提交 `7222e8a`，tag `v0.7.57` 指向 lib 提交 `74f6874`；npm `latest=0.7.57`、`gitHead=74f6874`，GitHub Release 已生成）。内容为 Issue #88 英文流式识别后续修正 + 中英文体验/文档修正；上一版为 `v0.7.56`。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.3.0-rc.4`（矩阵 11/35/32）；细节见 [兼容契约](../compat-contract.md)。构建使用 `vendor` 内锁定的 `@voice-mode/core@0.1.0`；`lib/` 与源码分提交。
- **线上运行态**：2026-12-22 17:13:39 重启 dsh.service 后加载 v0.7.57，`/config` 的 `buildTag=7222e8a`、`streamingAsrModel=zh`；设置默认 zh，ASR 模型 zh 且 ready；线上 API 切 en 再切回 zh 已验证。真实麦克风仍未验证。
- **回滚锚点**：上一正式版本 `v0.7.56`，当前正式版本 `v0.7.57`。

## 开放风险

- **真机验收未完成**：真实麦克风、多口音、噪声、回声与听感尚未复核；自动化、真实模型离线链路与 TTS 样本不能替代。步骤见 [must-verify-manually](../qa/must-verify-manually.md)。
- **Kroko 许可版本未确认**：英文流式模型上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态三项 Important，以及两项待复现项仍未闭环；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)、npm `latest=0.7.57`（元数据更新随下次发版生效）
- 测试：`cd plugin/dsh-voice-mode && pnpm run typecheck && pnpm test`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
