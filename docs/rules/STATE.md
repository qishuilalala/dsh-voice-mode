# 当前恢复点（2026-12-27）

> 只记录现在有效的事实和下一步；历史、过程与证据留在 Git 历史。任务完成后重写本文件，不追加流水账。

## 版本与运行态

- **最新正式版**：`v0.7.64`（2026-12-27）。源码提交 `0c6b083`，发布/tag 提交 `7495569`；npm `latest=0.7.64`、`gitHead=7495569`，`dist.attestations` 含 provenance；GitHub Release 已创建（非草稿、非预发布）。发布工作流：https://github.com/qishuilalala/dsh-voice-mode/actions/runs/52121707202 。
- **本轮修复**：引用/附件听写（#95/#94）、临时转写残留、按住说话取消/裁头后的识别流隔离、Kokoro 离线就绪误判与多余语音表下载、默认测试触发付费云调用、React 19 peer 声明、冒烟前置条件。`#95` 已关闭并附验证边界；`#94` 冲突且会重复前文，已注明被主线取代后关闭，CHANGELOG 保留署名。
- **验证**：默认测试 127 个文件退出 0；`check-lib-drift`、typecheck、12 版本类型矩阵、真实 DSH `0.4.0-rc.1` 输入层 6 场景、9 锚点检查（3 项登记例外）、notices/root-manifest/engines/release-sync、离线模型门禁 10/10、Kokoro 无 `espeak-ng-data` 的真实缓存合成、pnpm/npm 全新安装与官方 registry 审计全部通过。CI：https://github.com/qishuilalala/dsh-voice-mode/actions/runs/52121361989 ；扫描：https://github.com/qishuilalala/dsh-voice-mode/actions/runs/52121362128 。
- **测试口径**：默认清单 127 个文件（126 个 `*.test.mjs` + `verify-client.mjs`）；`l4-real-llm.mjs` 仅能显式 `pnpm run verify:l4`。接管基线运行默认套件时曾因它触发一次真实 LLM→MiMo 付费调用（已从默认清单移除），该次未重新复跑。
- **兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.4.0-rc.1`（矩阵 12/39/36）；React peer 为 `^18.2.0 || ^19.0.0`；细节见 [兼容契约](../compat-contract.md)。
- **线上运行态**：本轮未部署、未重启 dsh.service；线上仍加载 `v0.7.63`（`buildTag=5fa6c5b`，dsh 核心 `0.3.0-rc.1`），用户配置未改动。2026-12-27 09:20 的重启记录此前已在 `v0.7.63` 交付中核验；v0.7.64 的部署不在本轮范围。
- **回滚锚点**：上一正式版本 `v0.7.63`，当前正式版本 `v0.7.64`。
- **分发**：npm 0.7.64 已从官方 registry 重新下载核验：tarball 含 24 个文件，`lib/index.js` 与 `lib/client.js` 的 BUILD_TAG 均为 `7495569`；tarball integrity `sha512-0ASMcNXNS7b3uloRRnU1RK2zDgaYzTfx/jbykEATaBNpI0nOz2lxYFQyzaZZ5Jwr6YsymEIfeS0DmY7IV98jIA==`；全新目录 `npm install dsh-voice-mode@0.7.64` 可 import，两个 sherpa 运行库均为 2.0.4。DSH Store 当前仍为 `blocked`（检查版本 0.7.55，7 条既有 supply-chain/权限审查项），不阻塞 npm/GitHub 发布但商店分发未完成。

## 开放风险

- **真机验收未完成**：尚未在 Windows 11 官方桌面端按 #95/#94 原环境复核选区、图片、中途换图；真实麦克风、多口音、高底噪、外放回声、真人听审与英文口音未复核。英文 Kroko 未缓存，未做真实英文识别。自动化、输入层宿主测试、离线模型与合成 TTS 不能替代。
- **旧宿主输入层**：0.1.1/0.1.2/0.1.5/0.1.6 没有 `insertText`；保护态只能走 `setDraft` 失败后的找回，本轮新增了复制入口，但体验仍不如现代宿主原位插入。
- **找回区与保守取舍**：迟到的同会话定稿会进入内存找回区并暂停后续口述的自动发送，新口述可能并入找回内容；找回区仅当前页面内存、最多 16 个会话，刷新/关页清空。普通文本里出现 `> ` 也会触发保护路径，跳过实时整稿回填、纠错和纯文字转发。
- **Kroko 许可版本未确认**：上游只标 CC-BY-SA、未写版本；当前按运行时下载未修改权重 + NOTICE 署名/链接处理，商用前需确认。
- **2026-12-15 对抗复核遗留**：同机反代回环判定、`X-Forwarded-For` 分桶、`/focus` 首次加载竞态仍需复核；无 finish 的流结束行为需真实宿主事件。慢定稿已在受控时序复现并修复，仍需真机验证；见 [报告](../findings/2026-12-15-adversarial-review.md)。
- **Issue #93 真机复核（2026-12-24）**：真实高底噪/回声环境、默认开启 `noiseSuppression` 与原生 AEC/外放打断的兼容性、400ms 尾窗对「朗读结束后立即抢话」的截字/回声残留、`llmCorrect` 独立模型的真实宿主调用仍需真机/产品复核。
- **发布流程缺口**：`release.yml` 尚未硬校验 tag 必须在 origin/main；本轮按正典从源码→CI→lib 提交→tag 手动执行并核验。默认测试仍含若干固定长度源码窗口锁，后续修改可能需要同步窗口（本轮调整了 3 处 `onNotice` 窗口）。
- **体验观察**：英文 partial 约 1.25s 更新；SenseVoice 语言锁、混合语种体验仍是后续议题。

## 入口

- 用户：根 [README](../../README.md)、[插件说明](../../plugin/dsh-voice-mode/README.md) / [English](../../plugin/dsh-voice-mode/README.en.md)
- 开发：根 [CONTEXT](../../CONTEXT.md)、[贡献指南](../../CONTRIBUTING.md)、[文档索引](../README.md)
- 分发： [分发与可发现性](../distribution.md)
- 测试：`cd plugin/dsh-voice-mode && pnpm install --frozen-lockfile && pnpm run build && pnpm run typecheck && pnpm test`（干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`）；真实云 L4 用 `pnpm run verify:l4`；真机与离线门禁分别见 [must-verify-manually](../qa/must-verify-manually.md)、[offline-gates](../qa/offline-gates.md)。
