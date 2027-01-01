# 当前恢复点（2026-12-31）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.69`（2026-12-31）。源码修复提交 `8a7009e`，依赖安全提交 `ee928be`，发布前回填 `bd0478c`，发布提交 `cfc556b`，lib/tag 提交 `39817a2`；npm `latest=0.7.69`、`gitHead=39817a2`，含 provenance；GitHub Release 已创建（非草稿、非预发布）。发布工作流：https://github.com/qishuilalala/dsh-voice-mode/actions/runs/52914306066 。
- **本轮修复**：Issue #95 二次深挖——用宿主实时输入快照收口写回、附件/草稿守卫与单飞 steer；权威范围与证据见 [findings](../findings/2026-12-30-issue95-intermittent-attachment.md) 8.20/8.21/8.22。另升级内联 `ws` 到 8.23.4 并回填 THIRD_PARTY_NOTICES。
- **验证**：发布门禁 `typecheck + npm test + anchors` 通过，默认测试 **128 个文件**；兼容上界 `0.4.1-alpha.1`、矩阵 13/41/38（见 [兼容契约](../compat-contract.md)）；本轮聚焦 `voice-writeback` **144 项**、ASR/宿主/唤醒/steer **43 项**、真实宿主 `host-input` **0.4.0-rc.1 与 0.3.0-rc.1 各 17/17**；`pnpm audit --audit-level high` 无公告；Codex 窄范围复审 **ACCEPT**（`/tmp/codex-narrow-final7.log`）。
- **线上运行态**：2026-12-31 14:22:34 重启 dsh.service（旧 PID 535319，2026-12-31 09:16:49 启动；新 PID 1035444），加载 `v0.7.69`（`buildTag=cfc556b`），dsh 核心仍 `0.3.0-rc.1`；`/voice-mode`、`/voice-mode/config`、`/voice-mode/settings`、`/voice-mode/models/status` 均 200；`/config` 实测 `buildTag=cfc556b`、`autoSend=true`、`mode=hold`、`noiseSuppression=true`、`llmCorrect=false`、`streamingAsrModel=zh`、`ttsEngine=mimo`、`bargeInMode=auto`、`silenceMs=1500`；`/settings` 为 `managedBy=plugin`，既有用户覆盖保留；client bundle rev `a5cbb670573e`、`BUILD_TAG=cfc556b`；启动后严重错误计数 0、`NRestarts=0`；本次重启由独立 transient 单元 `dsh-voice-restart-0769.service` 执行。
- **回滚锚点**：上一正式版本 `v0.7.67`，当前正式版本 `v0.7.69`。`v0.7.68` tag 来自 THIRD_PARTY_NOTICES 门禁失败的尝试（未生成 npm 版本与 GitHub Release），不作回滚锚点。
- **分发**：npm 0.7.69 已从官方 registry 下载核验：tarball 含 24 个文件，`lib/index.js` 与 `lib/client.js` 的 BUILD_TAG 均为 `39817a2`（发布工作流在 tag 重建口径；线上本地装载为 release 提交 `cfc556b`）；tarball integrity `sha512-dP97MevpivAC5bCofC9a836qHMnQaeSPxTBx8kMbNZKdXyE+Dy9g4NsBPRhKAfk7t7mm1nNaZ1V2c1Wnye1c/Q==`，shasum `a9db1abd61436220746a00a14f0fc7153f710784`；全新目录 `npm install dsh-voice-mode@0.7.69 --ignore-scripts` 后 import 通过。DSH Store 当前仍为 `blocked`（检查版本 0.7.55，7 条既有 supply-chain/权限审查项），不阻塞 npm/GitHub 发布但商店分发未完成。
- **发布流程**：`release.yml` 已增加 tag 提交必须包含在 `origin/main` 的硬校验（2026-12-28，配 `test/release-workflow-gate.test.mjs`）；`dsh upstream version check` 已忽略 `stage` 等非发布通道 dist-tag（#96，2026-12-28）；当前版本仍按源码 → CI → lib 提交 → tag 发布。v0.7.68 曾因 `THIRD_PARTY_NOTICES.md` 未随 `ws@8.23.4` 更新在 CI 失败，修复并顺延为 v0.7.69。
- **main 维护态（2027-01-01）**：代码基线 `288340d`（Dependabot #97 ai-plugin-scanner-action 1.2.831 与 #98 schemastery 3.21.0、cordis 4.3.0 + lib 重建合并；巡检状态提交叠加，HEAD 以 `git log` 为准），工作树干净；`pnpm install --frozen-lockfile`、`check-lib-drift`（7 产物）、`check-build-tag`（`b0a361e`）、anchors/notices/engines/root-manifest/release-sync、默认测试 131/131 通过；当前 main CI/Scan 通过。线上仍运行 v0.7.69（2026-12-31 14:22 重启，`cfc556b`），未为含未发布 Issue #99 B2 的 main 重启。

## 开放风险

- **Issue #99 未发布**：B 的自定义本地 ASR 模型已通过 Codex 内部验收并提交（`6e85cf6`，修订 `bbefdbe`；宿主 `customStreamingAsr` 仅覆盖 `zh` 流式 Zipformer2），待 Windows Desktop 真机、子进程硬内存上限（cgroup v2 / Job Object）与宿主强杀后卡死子进程回收验收后才能发布；A 的固定缓存离线文档已补，但 v0.7.69 正式包在 Windows 的离线实测仍待补；C 的微软 Speech Pack 不作兼容承诺。证据与范围见 [findings](../findings/2026-12-31-issue99-local-model.md)。
- **线上 buildTag 与未发布 main**：main 的 lib `b0a361e` 与线上 `cfc556b` 不一致；当前 main 含未发布 Issue #99 B2，按用户“暂不发布”要求未执行重启。正式发布或获得部署授权后再统一执行安全重启、宿主/客户端 buildTag 验收。
- **真机验收未完成**：尚未在 Windows 11 官方桌面端按 #95/#94 原环境复核选区、图片、中途换图；真实麦克风、多口音、高底噪、外放回声、真人听审与英文口音未复核。英文 Kroko 未缓存，未做真实英文识别。自动化、输入层宿主测试、离线模型与合成 TTS 不能替代。
- **旧宿主输入层**：0.1.1/0.1.2/0.1.5/0.1.6 没有 `insertText`；保护态只能走 `setDraft` 失败后的找回，本轮新增了复制入口，但体验仍不如现代宿主原位插入。
- **找回区与保守取舍**：迟到的同会话定稿会进入内存找回区并暂停后续口述的自动发送，新口述可能并入找回内容；找回区仅当前页面内存、最多 16 个会话，刷新/关页清空。普通文本里出现 `> ` 也会触发保护路径，跳过实时整稿回填、纠错和纯文字转发。
- **Kroko 许可版本未确认**：上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态仍需复核；无 finish 的流结束行为需真实宿主事件。慢定稿已在受控时序复现并修复，仍需真机验证；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **Issue #93 真机复核（2026-12-24）**：真实高底噪/回声环境、默认开启 `noiseSuppression` 与原生 AEC/外放打断的兼容性、400ms 尾窗对「朗读结束后立即抢话」的截字/回声残留、`llmCorrect` 独立模型的真实宿主调用仍需真机/产品复核。
- **固定窗口测试锁**：默认测试仍含若干固定长度源码窗口锁，后续修改可能需要同步窗口。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)
- 测试：`cd plugin/dsh-voice-mode && pnpm install --frozen-lockfile && pnpm run build && pnpm run typecheck && pnpm test`（干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`）；真实云 L4 用 `pnpm run verify:l4`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
