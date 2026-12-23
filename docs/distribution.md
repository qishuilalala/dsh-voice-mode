# 分发与可发现性（本仓库自有入口）

> 只维护本仓库能控制的入口。外部目录、商店、聚合站及其审核由各自所有者维护，不在本仓库跟踪、提交或催办。最近核对 2026-12-23。

## 本仓库入口

| 入口 | 维护位置 | 约束 |
| --- | --- | --- |
| GitHub 落地页 | 根 `README.md` / `README.en.md` | 中英双语互链；保留徽章、npm/Releases 链接、演示 GIF、架构图、安装命令、文档导航；根 README 含 `dsh-plugin.org` 收录声明（保留声明，不代办外部提交） |
| npm 页面 | `plugin/dsh-voice-mode/README.md` / `README.en.md` | 双语用户文档：安装/卸载、快捷键、37 项设置、架构、权限、排障；发布包 `files` 必须包含 |
| npm 搜索元数据 | 根与 `plugin/dsh-voice-mode/package.json` | `description` 必须中英双语且 **≤255 字符**（npm 注册表超长会截断：0.7.58 曾截断中文，0.7.59 改为 229 字符）；`keywords` 36 项含中英检索词；修改需发版才对已发布包生效 |
| 商店截图声明 | `plugin/dsh-voice-mode/screenshots.json` + 插件目录内图片 | 1–8 张相对路径、不越出插件目录、不用 SVG；当前 5 张均存在。dshmarket 等如何消费由站点决定，本仓库只保证声明合规 |
| GitHub 仓库元数据 | 网页/API（description、topics、homepage） | 本仓库 description 中英双语；20 个 topic（含 `dsh-plugin`）；homepage 为 npm |
| 根 manifest | 根 `package.json` | 与插件 manifest 的 name/version/description/keywords/engines/dsh 等字段同步，由 `scripts/check-root-manifest.mjs` 与 `scripts/check-release-sync.mjs` 守卫 |
| 文档站 | — | 本仓库未配置 GitHub Pages；是否另建站点是独立决定 |

## 不变量与自检

- 根 `README.md` 与 `README.en.md` 同时存在并互链，不得只保留中文。
- 根与插件 `package.json` 的 `description` / `keywords` 同步；描述不超 255 字符，关键词不得退化为纯英文或纯中文。
- `screenshots.json` 引用素材必须存在；`test/discovery-metadata.test.mjs` 守卫双语 README、中英描述/关键词、截图声明与根 README 收录声明。
- npm 搜索结果（0.7.59 实测，size=20）：`dsh-voice-mode`、`dsh 语音`、`字幕 语音`、`voice-mode dsh`、`voice-assistant dsh` 命中；`speech-to-text dsh`、`barge-in dsh` 未进前 20（关键词已在包内，排序非仓库可保证，不再通过刷关键词追逐）。
- 不跟踪、不评论、不提交外部目录/商店/PR；若外部平台状态变化，不写入本仓库任务状态。
