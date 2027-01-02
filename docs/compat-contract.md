# 宿主与平台兼容契约

> 口径：按版本记录真实回归，不代表未测宿主或硬件自动通过。包声明 `>=0.1.1-rc.2 <0.5.0-0`；发布状态以 [STATE](rules/STATE.md) 为准。

## 现行验证集与边界

默认验证集 = engines 下界 + 已验证上界 + 每条小版本线最新已验证版本 + 上游 latest/next（去重）。下界 `0.1.1-rc.2`，已验证上界为 `0.4.1-alpha.2`。

默认 13 版：`0.1.1-rc.2`、`0.1.2-rc.1`、`0.1.5-rc.3`、`0.1.6-alpha.2`、`0.1.7-rc.2`、`0.2.0-rc.2`、`0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-rc.5`、`0.2.3-alpha.4`、`0.3.0-rc.5`、`0.4.0-rc.2`、`0.4.1-alpha.2`（单一真源：`scripts/verify-dual.sh` 的 `DEFAULT_VERSIONS`）。每版检查 9 个 `dsh.client.inject` 锚点与 host/client 双端类型；其中 12 个核心版本跑隔离 runtime 冒烟（`0.1.2-rc.1` 仅锚点/类型层，`0.3.0-rc.5`、`0.4.0-rc.2`、`0.4.1-alpha.2` 需 Node 24 宿主）。历史全集共 **42 版**锚点/双端类型 + **39 个核心**隔离冒烟。

| 维度 | 支持范围与机制 | 已知边界 |
| --- | --- | --- |
| dsh 宿主 | `>=0.1.1-rc.2 <0.5.0-0`，现行 13 版矩阵、历史 42 版归档 | `≤0.1.6` 用 `ctx.settings.register`；`≥0.1.7` 用 `$DSH_HOME/voice-mode.settings.json` 与 `/voice-mode/settings` 覆盖层；`<0.5.0-0` 阻止未验证 0.5 预发布自动放行 |
| Node.js | `>=18.0.0`（CI 用 Node 18/22 安装导入；发布环境 Node 24；仓库单测直引 `.ts` 需 Node ≥22.18） | Electron 内本地 Kokoro 自动找 `PATH`/`DSHVM_NODE` 上的独立 Node ≥18，找不到返回 `kokoro_needs_node` |
| 系统/架构 | WASM 识别与 VITS 跨平台；原生 Kokoro 覆盖 macOS `arm64/x64`、Linux `x64/arm64`、Windows `x64/ia32` | 无原生插件的平台（Windows arm64、Linux musl 等）不会拖崩 VITS 或在线引擎 |
| 桌面端/浏览器 | 官方 Electron、Chrome/Edge 103+、Firefox 100+、Safari 16+（需安全上下文） | 采集优先 AudioWorklet、回退 ScriptProcessor；无原生 AEC 时按 ADR-0006 降级为朗读期手动打断 |

手工复验（在 `plugin/dsh-voice-mode/`）：

```bash
bash scripts/verify-dual.sh --list          # 当前默认集合
bash scripts/verify-dual.sh 0.2.2-rc.5      # 锚点 + 双端类型 + 隔离冒烟
bash scripts/verify-dual.sh --full          # 42 版归档矩阵 + 39 核心冒烟
bash scripts/typecheck-dual.sh 0.2.2-rc.5   # 仅 host/client 类型
bash scripts/ensure-core.sh 0.2.2-rc.5      # 准备指定版本隔离核心
```

## 1. 接口与验证方法

插件只依赖 12 个宿主契约点：`webServer.register`、`settings.register/scope`、`llm/stream`、`system-prompt/assemble`（含 `context.agent.id`）、`sessions.get`、`schemastery`；客户端 `dsh.client.inject` 锚点、`ctx.slots.inject/register`、4 个槽位名、`session.cancel()`、`settingsScope.bind`、`useInput`/`inputActions`。

- **L1 锚点**：`scripts/check-anchors.mjs`（9/9 存在性）。
- **L2 类型**：`scripts/typecheck-dual.sh`（host/client 0 error；未知版本线显式失败，不静默回退）。
- **L3 冒烟**：`scripts/smoke-runtime.sh`（启动、三端点、麦克风/设置界面、console、英文/中文界面）。
- **L4 真流程**：`scripts/full-e2e.sh`（真 LLM + SSE 音频帧 ≥1，无 tts-error）。
- **安装形态**：`scripts/verify-install.sh`（pnpm 严格策略 + npm 全新安装、打包产物可 import）。
- **每日巡检**：`.github/workflows/dsh-version-check.yml` 对比 npm dist-tags 与默认集合。

## 2. 当前结论与未覆盖

- 对外「已验证至」更新为 **0.4.1-alpha.2**；历史版本证据保留在 Git 历史，当前只维护上表与脚本真源。
- 真实麦克风、口音、噪声、回声与听感未纳入 L1–L4；见 [must-verify-manually](qa/must-verify-manually.md)。
- 未列入默认矩阵或历史全集的版本不作兼容承诺；`0.5.x` 预发布不自动放行。
- 升级 dsh 时按 `scripts/verify-dual.sh --list` 复算版本集，并同步 `engines.dsh`、`package.json` 与本文；`npm run check:engines` 守卫声明与矩阵一致。

## 3. 2026-12-24 新增验证（0.3.0-rc.5 / 0.4.0-alpha.1）

| 层 | 0.3.0-rc.5（next） | 0.4.0-alpha.1（alpha，0.4 线首版） |
|---|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外 | ✅ 8 项存在 + 1 项已登记例外 |
| L2 双 typecheck（host + client） | ✅ cordis `~4.2.1` | ✅ cordis `~4.2.2-alpha.3` |
| L3 隔离 runtime（Node 24.24.0） | ✅ 端口 3186 | ✅ 端口 3187 |
| L4 真 LLM | ⏸ 未单独跑（引擎直连，与宿主版本无关） | ⏸ 未单独跑（引擎直连，与宿主版本无关） |

- 上游 2026-12-23 发布；Node 要求均为 `^24.22.3 || >=26.13.1`。`engines.dsh` 上界由 `<0.4.0-0` 放宽至 **`<0.5.0-0`**（0.4 线准入），随 v0.7.60 发布。默认 11→**13 版**、历史 35→**37 版**、核心冒烟 32→**34**。

## 4. 2026-12-27 新增验证（0.4.0-alpha.3 / 0.4.0-rc.1）

| 层 | 0.4.0-alpha.3（alpha） | 0.4.0-rc.1（next，0.4 线最新） |
|---|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外 | ✅ 8 项存在 + 1 项已登记例外 |
| L2 双 typecheck（host + client） | ✅ cordis `~4.2.2-alpha.4` | ✅ cordis `~4.3.0` |
| L3 隔离 runtime（Node 24.24.0） | ✅ 端口 3190 | ✅ 端口 3191 |
| L4 真 LLM | ⏸ 未单独跑（引擎直连，与宿主版本无关） | ⏸ 未单独跑（引擎直连，与宿主版本无关） |

- 上游 2026-12-26 发布；Node 要求均为 `^24.22.3 || >=26.13.1`。`engines.dsh` 区间不变（`>=0.1.1-rc.2 <0.5.0-0`）。`0.4.0-alpha.3` 覆盖 alpha dist-tag，`0.4.0-rc.1` 覆盖 next 与 0.4 线最新；latest 仍为 `0.3.0-rc.5`。默认 13→**12 版**（`0.3.0-rc.4`、`0.4.0-alpha.1` 因 latest/next 推进回收历史全集）、历史 37→**39 版**、核心冒烟 34→**36**。

## 5. 2026-12-30 新增验证（0.4.0-rc.2 / 0.4.1-alpha.1）

| 层 | 0.4.0-rc.2（latest/next，0.4 线最新） | 0.4.1-alpha.1（alpha，0.4.1 线首版） |
|---|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外 | ✅ 8 项存在 + 1 项已登记例外 |
| L2 双 typecheck（host + client） | ✅ cordis `~4.3.0` | ✅ cordis `~4.3.1-alpha.1` |
| L3 隔离 runtime（Node 24.24.0） | ✅ 端口 3194 | ✅ 端口 3195 |
| L4 真 LLM | ⏸ 未单独跑（引擎直连，与宿主版本无关） | ⏸ 未单独跑（引擎直连，与宿主版本无关） |

- 上游 2026-12-29 发布（rc.2 11:51:58Z、alpha.1 13:36:14Z）；Node 要求均为 `^24.22.3 || >=26.13.1`。`engines.dsh` 区间不变（`>=0.1.1-rc.2 <0.5.0-0`）。`0.4.0-rc.2` 覆盖 latest/next 与 0.4 线最新，`0.4.1-alpha.1` 覆盖 alpha 与新 0.4.1 线；`0.4.0-rc.1` 因 latest/next 推进回收历史全集。默认 12→**13 版**、历史 39→**41 版**、核心冒烟 36→**38**。

## 6. 2027-01-02 新增验证（0.4.1-alpha.2）

| 层 | 0.4.1-alpha.2（alpha，0.4.1 线续版） |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（Node 24 宿主） |
| L2 双 typecheck（host + client） | ✅ cordis `~4.3.1-alpha.3` |
| L3 隔离 runtime（Node 24.24.0） | ✅ 端口 3196（host + client，中文/英文界面与设置页通过） |
| L4 真 LLM | ⏸ 未单独跑（引擎直连，与宿主版本无关） |

- 上游 2027-01-01 10:23:36Z 发布；Node 要求 `^24.22.3 || >=26.13.1`，cordis peer `~4.3.1-alpha.3`。`engines.dsh` 区间不变（`>=0.1.1-rc.2 <0.5.0-0`）。`0.4.0-rc.2` 继续覆盖 latest/next 与 0.4 线最新，`0.4.1-alpha.2` 覆盖 alpha 与 0.4.1 线最新；`0.4.1-alpha.1` 因 alpha 推进回收历史全集。默认保持 **13 版**、历史 41→**42 版**、核心冒烟 38→**39**。
