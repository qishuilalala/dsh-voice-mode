# 当前恢复点（2027-01-02）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**为 [v0.7.71](https://github.com/qishuilalala/dsh-voice-mode/releases/tag/v0.7.71)（2027-01-02）。[发布工作流](https://github.com/qishuilalala/dsh-voice-mode/actions/runs/53272630777)通过。[npm](https://www.npmjs.com/package/dsh-voice-mode/v/0.7.71) 的 `latest=0.7.71`，`gitHead=ca1693f`，含 provenance。标签指向产物提交 `ca1693f`，对应发布提交 `040e5a5`，包含 `dsh 0.4.1-alpha.2` 兼容矩阵、反代 XFF 限流加固、`/focus` 指数退避、异常流尾句修复、在线 TTS 预设更新（含 [#103](https://github.com/qishuilalala/dsh-voice-mode/pull/103) 大肥鱼 TTS 与 Groq Orpheus 迁移）及设置面板 5 项体验修复。
- [Issue #99](https://github.com/qishuilalala/dsh-voice-mode/issues/99#issuecomment-8286372272) 已答复并关闭。Windows 内存限制与桌面运行时验收见 [#100](https://github.com/qishuilalala/dsh-voice-mode/pull/100)，合并提交 `14a6537`。支持固定缓存离线复用、精简中文预取、通过宿主配置只读加载本地中文流式 Zipformer2。失败不静默回退。见[配置示例](../../plugin/dsh-voice-mode/README.md#本地模型缓存与离线复用)。
- **验证**覆盖 7 个入库产物、宿主和客户端类型、131 个测试文件、13 版锚点、pnpm/npm 全新安装、DSH `0.4.0-rc.1` 真实输入层 17 项、本地 VITS/ASR 离线门禁 10/10，以及 v0.7.70 的 Windows Server 2025 官方桌面版 Electron 运行时。[兼容契约](../compat-contract.md) 的上界为 `0.4.1-alpha.2`，矩阵 13/42/39。
- **上次线上实测** 2026-12-31 14:22:34 重启 dsh.service（旧 PID 535319，2026-12-31 09:16:49 启动；新 PID 1035444），加载 `v0.7.69`（`buildTag=cfc556b`），dsh 核心仍 `0.3.0-rc.1`；`/voice-mode`、`/voice-mode/config`、`/voice-mode/settings`、`/voice-mode/models/status` 均 200；`/config` 实测 `buildTag=cfc556b`、`autoSend=true`、`mode=hold`、`noiseSuppression=true`、`llmCorrect=false`、`streamingAsrModel=zh`、`ttsEngine=mimo`、`bargeInMode=auto`、`silenceMs=1500`；`/settings` 为 `managedBy=plugin`，既有用户覆盖保留；client bundle rev `a5cbb670573e`、`BUILD_TAG=cfc556b`；启动后严重错误计数 0、`NRestarts=0`；本次重启由独立 transient 单元 `dsh-voice-restart-0769.service` 执行。
- **回滚锚点**为上一正式版本 `v0.7.70`，当前正式版本 `v0.7.71`。未生成 npm 与 GitHub Release 的 `v0.7.66`、`v0.7.68` 不作回滚锚点。
- **分发核验**已核对 `dsh-voice-mode@0.7.71` 正式包全部 25 个文件（`integrity` 与 OIDC provenance 有效，0 已知漏洞）。使用空缓存从官方 registry 安装 `dsh-voice-mode@0.7.71`（`--ignore-scripts`）并加载插件入口成功；仓库入库宿主与客户端 BUILD_TAG 均为 `040e5a5`，npm 正式包按标签提交重建后均为 `ca1693f`。DSH Store 仍为 `blocked`，检查版本 0.7.55 的 7 条既有审查项不影响 npm 和 GitHub Release。

## 开放风险

- **自定义模型**仅覆盖中文流式 Zipformer2。Windows 须成功应用 2 GiB 进程提交内存上限。Linux 须预设专用 cgroup v2 和 `DSHVM_ASR_CGROUP` 才有额外硬上限。macOS、Linux 和 Windows 均已测宿主强退回收。Windows 11 用户权限与界面、Windows ARM64、Windows 物理断网未验证。微软 Speech Pack 不在支持范围。见[验证记录](../findings/2026-12-31-issue99-local-model.md)。
- **线上服务**本轮未重启。上次实测为 `v0.7.69`（`buildTag=cfc556b`）。部署前须确认目标机器的内存限制，部署后复核宿主与客户端的 buildTag。
- **真机验收未完成**：尚未在 Windows 11 官方桌面端按 #95/#94 原环境复核选区、图片、中途换图；真实麦克风、多口音、高底噪、外放回声、真人听审与英文口音未复核。英文 Kroko 未缓存，未做真实英文识别。自动化、输入层宿主测试、离线模型与合成 TTS 不能替代。
- **旧宿主输入层**：0.1.1/0.1.2/0.1.5/0.1.6 没有 `insertText`；保护态只能走 `setDraft` 失败后的找回，本轮新增了复制入口，但体验仍不如现代宿主原位插入。
- **找回区与保守取舍**：迟到的同会话定稿会进入内存找回区并暂停后续口述的自动发送，新口述可能并入找回内容；找回区仅当前页面内存、最多 16 个会话，刷新/关页清空。普通文本里出现 `> ` 也会触发保护路径，跳过实时整稿回填、纠错和纯文字转发。
- **Kroko 许可版本未确认**：上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2027-01-02 修复（随 `v0.7.71` 发布）**已覆盖可信代理 XFF 限流、首次加载焦点退避与取消、异常流尾句、设置卡五项交互及 8 个在线预设的兼容和迁移提示。反代仍须鉴权，慢会话、慢定稿、真实流终止事件及触控与主题待真机复核。见[复核报告](../findings/2026-12-15-adversarial-review.md#二2027-01-02-复核与修复随-v0771-发布)。
- **在线朗读**需留意 OpenAI 的 2027-01-06 停服时间。OpenRouter 原模型已下架，须手动更换模型与音色。Groq 旧 ID 改用 Orpheus 英文和 WAV，旧的显式模型、音色及格式覆盖仍会生效。见[迁移说明](../../plugin/dsh-voice-mode/README.md#openai-兼容在线-ttsttsengine-openai)。未做真实云合成。
- **Issue #93 真机复核（2026-12-24）**：真实高底噪/回声环境、默认开启 `noiseSuppression` 与原生 AEC/外放打断的兼容性、400ms 尾窗对「朗读结束后立即抢话」的截字/回声残留、`llmCorrect` 独立模型的真实宿主调用仍需真机/产品复核。
- **固定窗口测试锁**：默认测试仍含若干固定长度源码窗口锁，后续修改可能需要同步窗口。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)
- 测试：`cd plugin/dsh-voice-mode && pnpm install --frozen-lockfile && pnpm run build && pnpm run typecheck && pnpm test`（干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`）；真实云 L4 用 `pnpm run verify:l4`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
