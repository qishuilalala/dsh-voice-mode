# 当前恢复点（2026-12-23）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.59`（2026-12-23；发布提交 `cf0a564`，tag `v0.7.59` 指向 lib 提交 `dc3c256`；npm `latest=0.7.59`、`gitHead=dc3c256`，GitHub Release 已生成）。内容为修复 0.7.58 双语描述超 255 字符被 npm 截断（改为 229 字符；`description` 完整、36 关键词）；0.7.58 恢复搜索与分发入口（中英根/插件 README、npm 双语元数据/36 关键词、GitHub 双语简介、dsh-plugin.org 收录声明与分发审计、axios 1.22.0 安全更新）+ 精简文档与工程门禁。上一版 `v0.7.58`（发布提交 `565509b`，tag 指向 lib 提交 `990d64b`；npm `gitHead=990d64b`、GitHub Release 已生成）。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.3.0-rc.4`（矩阵 11/35/32）；细节见 [兼容契约](../compat-contract.md)。构建使用 `vendor` 内锁定的 `@voice-mode/core@0.1.0`；`lib/` 与源码分提交。
- **线上运行态**：2026-12-22 17:13:39 重启 dsh.service 后加载 v0.7.57，`/config` 的 `buildTag=7222e8a`、`streamingAsrModel=zh`；设置默认 zh，ASR 模型 zh 且 ready；线上 API 切 en 再切回 zh 已验证。**v0.7.58/0.7.59 发布后未重启宿主**；当前进程仍为 v0.7.57。真实麦克风仍未验证。
- **回滚锚点**：上一正式版本 `v0.7.58`，当前正式版本 `v0.7.59`。

## 开放风险

- **真机验收未完成**：真实麦克风、多口音、噪声、回声与听感尚未复核；自动化、真实模型离线链路与 TTS 样本不能替代。步骤见 [must-verify-manually](../qa/must-verify-manually.md)。
- **Kroko 许可版本未确认**：英文流式模型上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态三项 Important，以及两项待复现项仍未闭环；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)。npm 0.7.59 已核验（229 字符双语描述、36 关键词）；dsh-plugin.org 必填收录声明已入四个 README，目录仍未收录，提交 issue 待维护者网页执行（本机 token 无 `issues:write`；提交正文与预填 URL 在本地 `.scratch/market/`，未入库）。
- 测试：`cd plugin/dsh-voice-mode && pnpm run typecheck && pnpm test`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
