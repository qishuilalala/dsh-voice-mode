# 当前恢复点（2026-12-24）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.60`（2026-12-24；发布提交 `5a8b92c`，tag `v0.7.60` 指向 lib 提交 `685af58`；npm `latest=0.7.60`、`gitHead=685af58`，GitHub Release 已生成）。内容为兼容 dsh `0.3.0-rc.5`、`0.4.0-alpha.1`（`engines.dsh` 上界放宽至 `<0.5.0-0`，矩阵 13/37/34）；上一版 `v0.7.59`（2026-12-23）为修复 0.7.58 双语描述超 255 字符被 npm 截断（改为 229 字符；`description` 完整、36 关键词）；0.7.58 恢复搜索与分发入口（中英根/插件 README、npm 双语元数据/36 关键词、GitHub 双语简介、dsh-plugin.org 收录声明与分发审计、axios 1.22.0 安全更新）+ 精简文档与工程门禁。上一版 `v0.7.58`（发布提交 `565509b`，tag 指向 lib 提交 `990d64b`；npm `gitHead=990d64b`、GitHub Release 已生成）。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.4.0-alpha.1`（矩阵 13/37/34）；细节见 [兼容契约](../compat-contract.md)。构建使用 `vendor` 内锁定的 `@voice-mode/core@0.1.0`；`lib/` 与源码分提交。
- **线上运行态**：2026-12-23 18:21:14 重启 dsh.service 后加载 v0.7.59；`/voice-mode/config` 实测 `buildTag=cf0a564`、`streamingAsrModel=zh`（设置默认 zh，ASR 模型 zh 且 ready；线上 API 切 en 再切回 zh 已验证于 v0.7.57 时）。v0.7.60 发布后未升级生产宿主（线上仍为 v0.7.59）。真实麦克风仍未验证。
- **回滚锚点**：上一正式版本 `v0.7.59`，当前正式版本 `v0.7.60`。

## 开放风险

- **真机验收未完成**：真实麦克风、多口音、噪声、回声与听感尚未复核；自动化、真实模型离线链路与 TTS 样本不能替代。步骤见 [must-verify-manually](../qa/must-verify-manually.md)。
- **Kroko 许可版本未确认**：英文流式模型上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态三项 Important，以及两项待复现项仍未闭环；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。
- **Issue #93（2026-12-24 待评估）**：高底噪/回声时说完话不会自动发送（固定 `SPEECH_RMS` 门限），且 `llmCorrect` 复用默认模型导致发送延迟；用户已给复现与临时补丁，待确认根因与取舍（[Issue #93](https://github.com/qishuilalala/dsh-voice-mode/issues/93)）。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)。npm 0.7.60 已核验（229 字符双语描述、36 关键词、tarball 完整性与 BUILD_TAG 已核对）；外部目录/商店不在本仓库跟踪或提交。
- 测试：`cd plugin/dsh-voice-mode && pnpm run typecheck && pnpm test`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
