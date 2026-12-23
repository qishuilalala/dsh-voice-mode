# 分发与可发现性（搜索/流量入口）

> 本页记录插件依赖的外部可见入口与硬约束；改 README、manifest、截图或删除 `docs/` 内容前先核对。最近审计 2026-12-23。

## 入口清单

| 入口 | 维护位置 | 当前状态与注意 |
| --- | --- | --- |
| GitHub 落地页 | 根 `README.md` / `README.en.md` | 中英双语互相链接；必须保留徽章、npm/Releases 链接、演示 GIF、架构图、安装命令、快捷方式与文档导航。删素材前先确认非展示引用 |
| GitHub 仓库元数据 | 网页/API（description、topics、homepage） | 20 个 topic（含收录硬要求 `dsh-plugin`）；description 中英双语；homepage 为 npm |
| npm 搜索 | 根与 `plugin/dsh-voice-mode/package.json` | `description` 必须中英双语且 **≤255 字符**（npm 注册表超长会截断；0.7.58 中文后半段被切，0.7.59 改为 229 字符）；`keywords` 36 项含中英检索词。已发布 0.7.59 核验：描述完整、关键词 36 项。搜索实测见下 |
| npm 页面 | `plugin/dsh-voice-mode/README.md` / `README.en.md` | 双语用户文档（安装/卸载、快捷键、37 项设置、架构、权限、排障）；发布包 `files` 必须包含 |
| 插件市场（dshmarket） | `plugin/dsh-voice-mode/screenshots.json` + 插件目录内图片 | 1–8 张相对路径、不得越出插件目录、不得用 SVG；本地素材存在。市场卡片优先用策展截图，无策展才回退 README（仅安装详情弹窗） |
| awesome-dsh-plugin 目录 | 上游 `data/plugins/qishuilalala__dsh-voice-mode--plugin-dsh-voice-mode.yml` | 条目已于 2026-08-24 收录（HTTP 200）。通过自身仓库 push + 夜间构建更新，不发 PR/不排序；`dsh-plugin` topic 是硬要求 |
| dsh-plugin.org 扫描 | 根 `package.json` 的 `dsh.bundle.patch`、`exports`、`main`、name/version/description/license/author/keywords 等镜像字段 | `scripts/check-root-manifest.mjs` 守卫；根/插件两份 manifest 同步 |
| dsh-plugin.org 上架（搜索/目录） | 根 README 必须含固定收录声明并链接 `https://dsh-plugin.org/`；再经 `/submit` 或 `dshplugin/dsh-plugin-hub` issue 提交 | 2026-12-23 核查目录 29 个分片与 sitemap：**本仓库未收录**（只有 fork `nutshelllee/dsh-voice-mode-desktop`）。根因是站点「README 无收录声明不收录」硬要求，非清理误删；声明已入根/插件中英 README。提交 issue 需维护者网页执行（本机 token 无 `issues:write`），当前未创建；收录待站点扫描 |
| awesome-ai-plugins | 外部 PR | PR #1029 已合并（2026-10-28）；历史申请材料无需留仓 |
| DSH Store（AI-Scarlett/DSH-Store） | 外部定时复检 | 当前 `blocked / review-required`；7 条原因均为高权限/供应链人工评审，issue #918 仍 open。用 `npm run check:store` 跟状态，不是仓库可修故障 |
| 文档站 | — | GitHub Pages 当前 404，从未配置自动部署；如需站点是新增部署动作，不是已丢失入口 |
| GitHub 社交预览 | 网页 Settings → Social preview | 无 API，需手工上传 `plugin/dsh-voice-mode/assets/social-preview-card-1280x640.png` |

## 不变量与自检

- 根 README 中英两个文件必须同时存在并互相可跳转；不要只保留中文落地页。
- README（根中英 + 插件中英）必须保留逐字收录声明：`This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.`，否则 dsh-plugin.org 不收录。
- 根 `package.json` 与插件 `package.json` 的 `description` / `keywords` 同步；描述不得超 npm 255 字符上限（0.7.58 曾因此截断中文，0.7.59 改为 229 字符），关键词不得去重为纯英文或纯中文。
- `screenshots.json` 与所有引用素材必须存在；`test/discovery-metadata.test.mjs` 守卫根 README、双语包说明与关键词、截图声明。
- npm 搜索实测（`registry.npmjs.org/-/v1/search`，size=20，0.7.59）：按包名、`dsh 语音`、`字幕 语音`、`voice-mode dsh`、`voice-assistant dsh` 命中；`speech-to-text dsh`、`barge-in dsh` 未进前 20（关键词存在，排名因素）。`description`/`keywords` 更新需发版才会在已发布包生效。
- 完整收录状态如发生变化（dsh-plugin.org 收录、DSH Store 审核、awesome 条目、npm 搜索），更新本页日期与事实，不沿用历史快照。
- 历史分发审计的详细证据保存在 Git 历史（`f5bbde9` 及更早）与本地维护笔记，不把大段调研重新塞回产品仓。
