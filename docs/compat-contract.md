# dsh-voice-mode 宿主与平台兼容性契约

> 使用口径：本文按日期和版本记录真实回归结果，不代表未测宿主或硬件自动通过。当前包声明 `>=0.1.1-rc.2 <0.4.0-0`；现行发布状态见[首页](../README.md)。历史小节中的类型、端点和行号按其记录时点解读。

## 现行验证集与跨平台矩阵（2026-12-19）

默认验证集取 **engines.dsh 下界 + 当前已验证上界 + 每条小版本线最新已验证版本 + 上游当前 latest/next** 去重。当前下界为 `0.1.1-rc.2`、已验证上界为 `0.3.0-rc.4`（registry 当前 `latest=0.3.0-rc.4`、`next=0.3.0-rc.4`、`alpha=0.3.0-alpha.1`）。

默认 11 版：`0.1.1-rc.2`、`0.1.2-rc.1`、`0.1.5-rc.3`、`0.1.6-alpha.2`、`0.1.7-rc.2`、`0.2.0-rc.2`、`0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-rc.5`、`0.2.3-alpha.4`、`0.3.0-rc.4`（以 `scripts/verify-dual.sh` 的 `DEFAULT_VERSIONS` 为单一真源，`scripts/check-anchors.mjs` 默认目标与 `.github/workflows/ci.yml` 类型矩阵同步对齐）。每版检查 9 个 `dsh.client.inject` 锚点和 host/client 双端类型；其中 10 个核心做隔离 runtime 冒烟（`0.1.2-rc.1` 历史未入核心冒烟，如实保留边界；`0.3.0-rc.4` 需 Node 24 运行宿主）。历史全集共 **35 版**锚点/双端类型 + **32 个核心**隔离冒烟；每日上游版本巡检由 `.github/workflows/dsh-version-check.yml` 自动比对。

### 运行时、架构与客户端兼容边界

| 维度 | 支持范围与机制 | 降级与已知边界 |
| --- | --- | --- |
| **dsh 宿主版本** | `>=0.1.1-rc.2 <0.4.0-0`（现行 11 版 CI 类型矩阵与锚点守卫，历史 35 版归档） | `≤0.1.6` 走 `ctx.settings.register`；`≥0.1.7` 走 `$DSH_HOME/voice-mode.settings.json` 覆盖层与 `/voice-mode/settings`，热切换行为一致；`<0.4.0-0` 防止未验证 0.4 线预发布被自动放行（0.3.x 宿主自身要求 Node 24+） |
| **Node.js 运行时** | `>=18.0.0`（CI 实测 Node 18 / 22 安装与导入，发布环境 Node 24；仓库单测直引 `.ts` 需 Node ≥22.18） | 官方 Electron 桌面端内运行本地 `kokoro` 时自动探测系统 `PATH` 或 `DSHVM_NODE` 上的独立 Node ≥18 子进程；未安装独立 Node 时返回 `kokoro_needs_node` 可操作提示 |
| **操作系统与 CPU 架构** | WASM 识别（zipformer2 + Silero VAD + SenseVoice）与纯 WASM 本地 `vits` 跨平台通用；原生 `kokoro`（`sherpa-onnx-node`）预编译覆盖 macOS `arm64/x64`、Linux `x64/arm64`（glibc）、Windows `x64/ia32` | `sherpa-onnx-node` 仅在选择 `kokoro` 时按需动态加载：Windows `arm64` 或 Linux `musl` 等无预编译原生插件的平台不会拖崩 `vits` 或在线引擎 |
| **桌面端与浏览器** | DSH 官方桌面端（Electron）、Chrome / Edge 103+、Firefox 100+、Safari 16+（要求安全上下文 `localhost` / `HTTPS` / `dsh-app://`） | 采集优先 `AudioWorklet`、自动回退 `ScriptProcessor` 并按实际采样率重采样；Safari/耳机无原生 `echoCancellation` 时自动启用 `NlmsAec` 并在 `detect` 档回落朗读期手动打断；macOS 兼容 `ctrl+click` 右键防误触；触屏粗指针自动展示旁侧 `⋯` 快捷菜单 |

在插件目录手工复验：

```bash
bash scripts/verify-dual.sh --list          # 当前默认 11 版集合
bash scripts/verify-dual.sh --list --full   # 35 版历史全集
bash scripts/ensure-core.sh 0.2.2-rc.5      # 准备指定版本隔离核心
bash scripts/verify-dual.sh 0.2.2-rc.5      # 复验指定版本（锚点 + 双端类型 + 隔离冒烟）
bash scripts/verify-dual.sh --full          # 35 版锚点/双端类型 + 32 核心冒烟
bash scripts/typecheck-dual.sh 0.2.2-rc.5   # 仅复验该版 host/client 类型
```

核心路径可用 `DSHVM_CORE_ROOT` 指向测试目录；单个自定义入口仍用 `smoke-runtime.sh <bin.js> <port>`。历史 `0.1.2-rc.1`、`0.1.5-rc.1`、`0.1.7-alpha.1` 在全集台架里只有锚点/类型层；历史 L3 客户端环境缺口和 L4/真机未验项仍以各节记录为准。默认选版缩减不等于补齐证据，支持声明与运行时默认值均不改变。

## 1. 接口面全枚举（第一性原理）

voice-mode 与宿主的交互只有 12 个契约点，分两层：

**服务端 host half（`src/index.ts`）**：
1. `ctx.webServer.register({kind,path,handler})`
2. `ctx.settings.register(ns, schema, {base})` + `scope.get()/watch()/update()`
3. `ctx.on('llm/stream', (options,next))` + `GenerateOptions.sessionId/purpose` + `StreamChunk`
4. `ctx.on('system-prompt/assemble', (assembly,context,next))` + `PromptAssembly.sections` + `AssembleContext` + 运行时注入的 `context.agent.id`
5. `ctx.get('sessions').get(id)`（会话存在性校验）
6. `@deepseek-ai/schemastery`（运行时 `z`，schema 定义）

**客户端 client half（`src/client.tsx` + `src/settings-form.tsx`）**：
7. 包 manifest `dsh.client.inject` 锚点列表
8. `ctx.slots.inject(name, ()=>ctx.slots.register(...))`
9. 槽位名：`conversation.input.right` / `conversation.input.dock` / `shell.overlay` / `settings.plugin.item`
10. `ctx.sessions.binding(id).session.cancel()`（barge-in 打断取消回合）
11. `ctx.settingsScope.bind({namespace})` + `getSnapshot()/subscribe()/set()`
12. 标准 props：`useInput`（读 draft/phase）+ `inputActions.setDraft(text)/submit()`

## 2. 逐点核对结论（0.1.1-rc.2 vs 0.1.2-alpha.4）

| # | 契约点 | 0.1.1 证据 | 0.1.2 证据 | 结论 |
|---|---|---|---|---|
| 1 | `webServer.register` | 签名一致（`kind:'exact'\|'prefix'`, `path`, `handler`） | 一致 | ✅ 双向 |
| 2 | `settings.register/scope` | `SettingsRegisterOptions.base` + `SettingsScope.get/watch/update` 均存在 | 一致 | ✅ 双向 |
| 3 | `llm/stream` | `sessionId?: Branded<'SessionId'>`、`purpose:'compaction'\|'session-title'` | 一致 | ✅（`as string` 两边都必要） |
| 4 | `system-prompt/assemble` | **已是 Promise 瀑布** `(assembly,ctx,next:()=>Promise)=>Promise`；`PromptAssembly.sections:AssembledSection[]` | 一致 | ✅ 双向 |
| 4b | `context.agent.id` | `assembleContextFor(agent,signal)` 返回 `{agent,scope:agent,signal}`；`Agent.id:SessionId` | 完全一致 | ✅ 双向 |
| 5 | `ctx.get('sessions').get(id)` | `SessionStore.get(id)` 存在 | 存在 | ✅（服务名 `sessions` 两边同） |
| 6 | `schemastery` | `^3.18.1` | 核心用 `^3.18.2` | ⚠️ 见 §3 Minor-1 |
| 7 | `dsh.client.inject` 锚点 | 9 交集锚点均存在 | 存在；`dsh-client-runtime` 无 alpha 已弃用 | ✅（已收敛 9 交集） |
| 8 | `ctx.slots.inject/register` | `SlotRegistry` 提供 `inject/register` | 一致 | ✅ 双向 |
| 9 | 槽位名 4 个 | `right/dock/shell.overlay/settings.plugin.item` 全部在对应包声明 | 一致 | ✅ 双向 |
| 10 | `sessions.binding(id).session.cancel()` | `SessionFace.cancel(): Promise<RpcResult>` | `ISession.cancel(): Promise<RemoteResult>` | ✅（返回类型变，voice-mode 忽略返回值 + 可选链） |
| 11 | `settingsScope.bind({namespace})` | `bind<T>(spec:SettingsScopeSpec<T>)`；`SettingsScopeSpec={namespace,decode?}`；`getSnapshot/subscribe/set/unset` | 完全一致 | ✅ 双向 |
| 12 | `useInput`+`inputActions` | `InputActions{setDraft,addImages,removeImage,pruneImages,submit}`；`useInput` 标准 prop | 一致 | ✅ 双向 |

**结论：12 个契约点全部双向兼容，无 Blocker。**

## 3. 对抗性审查发现

### Blocker
无。

### Important
- **I-1 双版本 typecheck 机制缺失**：devDependencies 只钉 `0.1.2-alpha.4`，`tsc` 只对 alpha 类型跑。未来若改动误用 alpha 独有 API，typecheck 无法发现 0.1.1 不兼容。**需落地「对 0.1.1-rc.2 类型跑第二遍 tsc」的脚本**。
- **I-2 锚点健康检查缺失**：9 交集锚点是「当前」交集。0.1.1→0.1.2 已证明 dsh 会删/改名锚点包（`dsh-client-runtime` 无 alpha、`dsh-client-ui-slots` 降级为类型品牌）。**需落地「锚点存在性检查」脚本**，升级 dsh 时自动预警下一版是否删了某个锚点。

### Minor
- **M-1 schemastery 依赖方式不一致**：voice-mode 把 `@deepseek-ai/schemastery@^3.18.1` 放 `dependencies`；官方插件 dshmarket 放 `peerDependencies`（`^3.18.1`）；核心 alpha 用 `^3.18.2`。`^3.18.1` 与 `^3.18.2` patch 兼容、schema API 稳定，故不构成功能破坏，但「dependency 自带副本」与官方「peer 由核心提供单一副本」惯例不一致，可能造成重复副本/版本漂移。**建议把 schemastery 移到 peerDependencies（与 cordis 并列）**。

### Open Questions
- **O-1** dsh 0.1.3+ 是否会继续删锚点包？需持续读 dsh release notes（`settings.plugin.item` 是否会被 SKILL 提到的 `settings.section` 取代；`dsh-client-*` 是否继续拆分）。
- **O-2** peerDependencies 是否应补核心服务包（`dsh-settings/llm/system-prompt/host-webserver`）？官方参考插件 `dsh-client-ui-cordis` 只 peer `cordis`（通过 ctx 访问的服务不声明 peer），voice-mode 当前同此惯例。是否补齐属风格选择，非缺陷。

### Verdict
当前双向兼容方案**健全**（12 契约点全核对通过）。真正的风险不是「现在不兼容」，而是「**未来某次升级静默破坏 0.1.1 兼容而无人发现**」。核心缺口是可复现的防回归机制（I-1、I-2），次要是 schemastery 依赖方式对齐（M-1）。

## 4. 落地行动项（全部脚本化、可复现）

- [x] 报告本文件（`docs/compat-contract.md`）。
- [x] I-1：`scripts/typecheck-dual.sh`——0.1.1 与 0.1.2 两套类型各跑 `tsc`（四组 host/client 均 ✓）。
- [x] I-2：`scripts/check-anchors.mjs`——`dsh.client.inject` 锚点逐包校验存在性（9 锚点双边全 ✓）。
- [x] I-3：`scripts/smoke-runtime.sh`——隔离 DSH_HOME boot + host 三端点 + **client 冒烟**（`smoke-client.mjs` 用 headless chromium 走首次引导流程，断言 mic 按钮渲染 + console 0 error）。
  - 已实测：0.1.1-rc.2 与 0.1.2-alpha.4 双核心**均通过**（host 三端点 + client mic + console 0 error）。
  - client 冒烟走通首次引导：Internal Testing Notice → Continue → API/workspace 配置 → Configure later → Choose workspace → 目录选择器 Open → mic 渲染（0.1.1 与 0.1.2 流程一致）。
  - dsh 核心获取：`pnpm add @deepseek-ai/dsh@<版本>`（0.1.1 用 `NODE_OPTIONS=--max-old-space-size=4096`，避开 npm 大包 OOM）。
- [x] 顶层编排：`scripts/verify-dual.sh`（= `npm run verify:dual`）——一键顺序跑锚点 + 双版本 typecheck + 双版本 runtime 冒烟，已端到端实测通过（FINAL_EXIT=0）。
- [ ] M-1（评估后**维持现状，不改**）：`schemastery` 保持 `dependencies`（`^3.18.1`），见下。

### npm scripts 速查

```bash
npm run check:anchors      # 锚点存在性
npm run typecheck:dual     # 双版本 typecheck
npm run smoke:runtime -- <dsh核心bin.js> [port]   # 单版本 runtime 冒烟（host+client）
npm run verify:dual        # 一键全量（锚点 + typecheck + 双版本 runtime 冒烟）
```

## 5. 后续迭代指引（跟上 dsh 步伐）

每次 dsh 出新版本线（如 0.1.3-rc.0）时：

1. 读 dsh release notes，重点看**客户端锚点包**与 **dsh-settings/session 导出**的增删改。
2. 一条命令全量回归：`npm run verify:dual`（默认 0.1.1 + 0.1.2）；对新版本则 `check-anchors.mjs <新版>`、`typecheck-dual.sh 0.1.1 <新版>`、`smoke-runtime.sh <新版核心> <port>`。
3. 更新本文件与 `docs/archive/reviews/migrate-alpha-012.md` 的契约点结论。

> 类型证据（本机核对用，可再生成）：0.1.1 各子包 `.d.ts` 经 `npm pack @deepseek-ai/<pkg>@0.1.1-rc.2` 解包比对。

---

## 6. Windows 复核（2026-09-03）与脚本跨平台修复

上述结论此前在 Linux 上取得。本次在 **Windows 11 + Git Bash + Node 24** 上复核，
三个验证脚本各有一处**在 Windows 上必然失败**的实现问题，均已修复；修完后双版本全部通过。

### 6.1 修掉的三个跨平台问题

| # | 脚本 | 问题 | 表现 | 修法 |
|---|---|---|---|---|
| 1 | `check-anchors.mjs` | `execFileSync('npm', …)` | `npm` 实为 `npm.cmd`，不经 shell 报 ENOENT；显式写 `npm.cmd` 又被 Node 20+ 安全限制拒绝（EINVAL）。两者都被 catch 吞成「锚点不存在」→ **9 锚点 × 2 版本 = 18 个假失败** | 改走 registry HTTP（不 spawn），每包只取一次 packument；并区分「版本不存在」(exit 1) 与「网络故障」(exit 2) |
| 2 | `smoke-runtime.sh` | `link:$PWD` | Git Bash 下 `$PWD` 是 `/c/...`，pnpm 在 Windows 上解析不了，**静默跳过**（退出码仍 0），到 boot 阶段才报 `cannot resolve profile bundle` | `cygpath -m` 转原生路径；并在 install 后立即校验链接真的建起来 |
| 3 | `smoke-client.mjs` | 引导按钮正则纯英文 | dsh 界面语言跟随浏览器，中文环境下 `/continue\|later\|skip/` 一个都匹配不到，引导关不掉 → 30s 等不到 mic | 正则补中文；**主路径改为预置 `settings.yaml` + `storages/workspace.json`**，与语言、与弹窗文案解耦 |

### 6.2 mic 断言口径校正（重要）

原实现：等不到 `[data-dshvm="mic"]` 即判 FAIL。**这个口径不成立**——实测（Windows 上逐步走 DOM 确认）：

> mic 按钮挂在「活跃会话」的输入区上；活跃会话要发出第一条消息才真正创建（记录在浏览器
> `localStorage['dsh.sessions.current']`）；发消息需要模型凭据，而隔离冒烟 home 故意不配
> （走「稍后配置」）。**因此隔离环境里拿不到 mic 是环境使然，不是插件回归。**

现改为三分支：有 mic → PASS；**无会话且无 mic → SKIP（打印原因）**；**有会话却无 mic → FAIL**（这才是真回归）。
不加区分的原口径会把环境限制误报成产品问题。

mic 实际渲染由真实实例佐证：配置完整的 dsh 0.1.1-rc.2 上 `document.querySelector('[data-dshvm="mic"]')` 存在。

### 6.3 Windows 复核结果

| 项 | 0.1.1-rc.2 | 0.1.2-alpha.5 |
|---|---|---|
| 锚点存在性（9 个） | ✅ 全在 | ✅ 全在（alpha.4 亦全在） |
| host typecheck | ✅ | ✅ |
| client typecheck | ✅ | ✅ |
| boot | ✅ | ✅ |
| `/voice-mode` | ✅ 200 | ✅ 200 |
| `/voice-mode/config` | ✅ 200 | ✅ 200 |
| `/voice-mode/models/status` | ✅ 200 | ✅ 200 |
| console error | ✅ 0 条 | ✅ 0 条 |
| mic 断言 | ⚠ SKIP（无凭据，见 6.2） | ⚠ SKIP（同） |

> 双版本 typecheck 的取得方式：本次未跑 `typecheck-dual.sh`（它用 `pnpm add` 临时改写
> `package.json` + lockfile，在已用 npm 装好且插件正 link 给本机 dsh 的环境里风险偏高）。
> 改为等价而无副作用的做法：合并前的 `node_modules` 恰是 0.1.1-rc.2 类型 → 跑一次 tsc；
> `npm install` 拉到合并后的 0.1.2-alpha.5 类型 → 再跑一次。两次均 host/client 通过，
> 覆盖面与 `typecheck-dual.sh` 一致。

> 当前 `verify-dual.sh` 用 `DSHVM_CORE_ROOT` 指定隔离核心根目录，位置参数为版本号；Windows 可用 Git Bash 路径设置该变量。单个自定义核心入口改用 `bash scripts/smoke-runtime.sh <bin.js> <port>`。

---

## 7. 0.1.5 线复核（2026-09-10，升级 0.1.5-alpha.2 前的预检）

- **目标版本组合**：主包 0.1.5-alpha.2 + 全部子包解析为 **0.1.5-rc.1**（`^0.1.5-alpha.2` 吸收同版本线的 rc.1，registry 现状即如此；pi-ai 0.85.1、cordis 4.0.2）。GitHub 已发 0.1.5-rc.1 主包尚未上 npm，待其上架后可再对齐一轮。
- **12 契约点对 0.1.5 的变化评估**：
  - 上游移除/收紧：`ctx.agent`（改为显式传 Agent）、Inbox 运行时类（类型化）、`agentLoop.create()` 异步化、会话格式 V3。voice-mode 源码扫描：`ctx.agent` / `.inbox` / `agentLoop` **0 命中**，不触碰这些面 ✅
  - 契约点 1–12 类型面：对 0.1.5-alpha.2 类型 typecheck host+client **双过** ✅（`typecheck-dual.sh` 已扩 cordis 映射：`0.1.3-*|0.1.5-* → 4.0.2`，依据 `dsh-host-webserver@0.1.5-alpha.2` peerDeps）
  - 契约点 7（9 交集锚点）：0.1.3-alpha.2 / 0.1.5-alpha.1 / 0.1.5-alpha.2 全在 ✅（`check-anchors.mjs` registry 直查）——O-1 担心的"0.1.3+ 继续删锚点包"本轮未发生
  - 运行时：隔离冒烟 host 三端点 + mic 渲染 + console 0 error ✅；**真实 profile 全量副本演练**（含 better-sidebar/dshmarket/真实 settings/sessions 269M）boot 成功、三端点 200、日志无错误 ✅
- **V3 会话迁移**：逐会话懒迁移（打开旧会话时生成新版日志、保留原文件）；boot 期不批量重写。回滚场景：升级后继续过的会话旧核心不可读，但原始文件仍在（另有 269M sessions 备份）。
- **本轮矩阵口径（2026-09-10 当日两轮实测：升级预检 + 同步复核）**：0.1.1-rc.2 = 锚点 + 类型 + runtime 冒烟 ✅（核心 `/tmp/dsh011-core`）；0.1.2-rc.1 = 锚点 + 类型（cordis 4.0.2，peerDeps 实证）+ 冒烟 ✅（核心 `/tmp/dsh012-core`，由 0.1.2 回滚 tar 解出）；0.1.5 = 锚点（alpha.2 与 rc.1 都查）+ 类型（alpha.2 与 rc.1 两套都过）+ 冒烟（`/tmp/dsh015-core`，mic 走"已建会话"强断言）+ 真实 profile 演练 ✅。锚点检查覆盖 0.1.1-rc.2 / 0.1.2-rc.1 / 0.1.5-alpha.2 / 0.1.5-rc.1 四个版本，9 交集锚点全在。三行矩阵当日全绿。
- **同步落地（2026-09-10）**：devDeps 已对齐 0.1.5-rc.1（dsh-host-webserver/llm/settings/system-prompt + cordis ^4.0.2；peerDeps 维持 ^4.0.1 以覆盖 0.1.1 线的 cordis 4.0.1）；`typecheck-dual.sh` 默认线更新为区间两端（0.1.1-rc.2 + 0.1.5-rc.1）、cordis 映射修正为 `0.1.2-*` 起 4.0.2；`verify-dual.sh` 默认双冒烟为 0.1.1 + 全局（0.1.5），0.1.2 核心可显式传参；package.json 描述兼容声明扩为 0.1.1 → 0.1.5。对齐后 `npm test`（含 verify-client 40 项）复跑全过。
- **宿主要求声明（2026-09-10，供插件市场展示）**：package.json `engines.dsh = ">=0.1.1-rc.2"`（无上界——按「全版本支持」目标，未来版本线视为默认兼容，由锚点回归预检在每次 dsh 升级前预警；曾试 `<0.2.0-0` 上界，与目标不符故去掉）。机制（dshmarket `discovery-compatibility.js`）：市场按需抓取各插件 npm `latest` manifest，识别两类声明做合取——`engines.dsh`（engine 级，区间外判 definite incompatible）与 `peerDependencies` 中 `@deepseek-ai/dsh-*` 锁步包（peer 级，隐式 caret 上界之上的新宿主仍宽容）；两类都缺席才显示「未声明宿主要求」。区间经 dshmarket 自家 `satisfiesRange(includePrerelease)` 与 `deriveHostCompatibility` 端到端实证（0.1.1-rc.2 → 0.1.5-rc.1 compatible；0.1.1-rc.1 / 0.1.0-rc.6 incompatible）。**生效前提：发布含该字段的新版本到 npm**（市场读 published latest manifest，事实缓存 TTL 24h）。
- **全版本支持目标（2026-09-10 定案，2026-09-24 R15 修正）**：插件的宿主兼容目标从「0.1.1 → 0.1.5 双版本」升级为「**0.1.1-rc.2 起全版本、持续跟进新线**」。原锚点回溯实测称"9 交集锚点在 0.1.0-rc.8 缺 1、0.0.1-rc.5 缺 2"——**R15 新鲜全量实测纠正**：0.1.0-rc.8 实为 **9/9 全在**；缺 1 的是 0.1.0-rc.2/rc.3/rc.6/rc.7（缺 `dsh-client-ui-renderer`）；0.0.1-rc.5 缺 1（同包）、rc.1/rc.2 缺 3。**R17 再纠正**：缺 1 锚点**不拦语音主链路**——0.1.0-rc.2/3/6/7 真流程全部 PASS（4/2/4/4 帧 / 0 tts-error），host 面（settings/webServer/sessions/LLM/SSE/TTS）完整可用；缺的仅为单个客户端 UI 槽位。诚实下界维持 `0.1.1-rc.2` 不变（保守口径；0.1.0 系可用但 UI 槽位不全，不纳入宣称）。跨版本分叉清单（回归装置已全部消化，见 `test/spoken-prompt-rpc.sh`）：① RPC 路径 ≤0.1.2 点形（`/api/session.create`）→ 0.1.5 起斜杠形（`/api/session/create`）；② remote 信封要求 `payload.args` 包裹；③ typert 描述符把字段整体嵌进 `args.request`；④ `session/prompt` 的 `requestId` 由可选变**必填**（schema 实证）。集成回归（create → toggle → prompt → SSE audio 帧）已在 0.1.5 线端到端通过（6 帧、0 tts-error），装置本身跨版本自适应。
- **遗留（2026-09-10 线上复核后更新）**：`settings.plugin.item` 槽位已验证——线上回环浏览器 Settings→Plugins 页 voice-mode 设置表单正常渲染、console/pageerror 0；0.1.5-rc.1 主包上架 npm 后，把全局 dsh 对齐到 rc.1 并重放 `verify:dual`（`/tmp/dsh011-core`、`/tmp/dsh012-core`、`/tmp/dsh015-core` 三份核心已备好，可直接复用）。

## 8. 0.1.5-rc.2 升级复核（2026-09-14，原子升级）

**修正 §7 的一处错误认知**：原 §7.② 说"typert 描述符把字段整体嵌进 `args.request`"——**这是错的**。0.1.5-rc.2 实测发现：**内嵌字段逐端点不同**，不是统一 `request`：

| 端点 | schema 形态（实测）| 实测错误信息（无字段时）|
|---|---|---|
| `session/create` | `args.request.{cwd, agentPreset?, ...}` | "missing 'request'; unexpected 'cwd'" |
| `session/list`   | `args._request.{...}` （**下划线开头**）| "missing '_request'" |
| `session/cancel` | `args.request.{sessionId, ...}` | "missing 'request'; unexpected '_request'" |
| `session/prompt` | `args.request.{sessionId, requestId, mode, content}` | accepted=true（24 audio 帧实测）|
| `settings/describe` | `args:{}` （不嵌字段）| 返回完整 schema |
| `llm/listProviders` | `args:{}` （不嵌字段）| 返回 4 provider |

> 对 voice-mode 的实际影响：**无**。voice-mode 源码通过 `ctx.get('sessions')` / `ctx.on('llm/stream', ...)` 等服务层契约访问 dsh，不直接发 RPC。
> 对 `test/spoken-prompt-rpc.sh` 的影响：rpc() 兼容梯已扩展支持第 3 参指定内嵌字段名（默认 `request`）。

### 升级结果（2026-09-14，0.1.5-alpha.2 → 0.1.5-rc.2）

- **方式**：原子升级，`systemd-run --unit=upgrade-dsh-015rc2` 独立单元执行（`<external>/work/upgrade-dsh-015rc2.sh`），失败自动回滚 `<external>/work/dsh-0.1.5-alpha.2-pre-rollback-20260914-095242.tar.gz`。
- **结果**：`STATUS: OK`；`dsh --version=0.1.5-rc.2`；`/voice-mode` 200；NRestarts=0；journal 0 错误关键字。
- **0.1.5-rc.1 → 0.1.5-rc.2**：tarball 解包 diff 仅 `package.json`（子包依赖版本号 bump），代码层零变更。
- **Provider 列表**（升级后实测）：`deepseek-official`, `opencode-go`, `openrouter`, `minimax`；agent-default-model = `minimax / MiniMax-M3`。
- **站点补丁**：`patch.sh`（双形态兼容）落到 rc.2 后仍走"形态二"（`ctx.remote.$host.isLoopback`）——已 applied。

### 4 版本矩阵（2026-09-14 当日实测）

| 版本 | 锚点（9 交集）| typecheck host+client | 隔离冒烟 host+mic | 真实 LLM 端到端 |
|---|---|---|---|---|
| 0.1.1-rc.2（/tmp/dsh011-core）| ✅ 9/9 | ✅ host ✅ client | ✅ 三端点 200 + mic | n/a（隔离无 LLM key）|
| 0.1.2-rc.1（/tmp/dsh012-core）| ✅ 9/9 | ✅ host ✅ client | ✅ 三端点 200 + mic | n/a |
| 0.1.5-rc.1（/tmp/dsh015-core）| ✅ 9/9 | ✅ host ✅ client | ✅ 三端点 200 + mic | ✅ 线上 0.1.5-rc.1 跑过（UPGRADES.md 09-10 记录，6 帧）|
| 0.1.5-rc.2（/tmp/dsh015-rc2-core）| ✅ 9/9 | ✅ host ✅ client | ✅ 三端点 200 + mic | ✅ **24 帧、0 tts-error**（本轮新测）|

### 端到端 RPC 形态（0.1.5-rc.2 实证）

```
session/create:  POST /api/session/create  payload.args.request.{cwd, agentPreset?}
session/prompt:  POST /api/session/prompt  payload.args.request.{sessionId, requestId, mode, content}
session/list:    POST /api/session/list    payload.args._request.{...}
settings/describe: POST /api/settings/describe  payload.args:{}
llm/listProviders: POST /api/llm/listProviders  payload.args:{}
```

所有 /api/* 端点必须包 `payload.args` 信封。无 args 报 "Remote payload must contain exactly one plain-object args field"。

### 本轮兼容性结论

- voice-mode 9 交集锚点 + 5 类型包 + 服务层契约 **全部双向兼容 0.1.1-rc.2 → 0.1.5-rc.2**；
- voice-mode 源码**无变更**——本次升级**只**对基础设施层（dsh 核心、RPC schema、测试脚本注释）做了更新；
- 跨版本兼容目标维持「0.1.1-rc.2 起全版本、持续跟进新线」（engines.dsh 无上界）。

---

## 9. 0.1.6-alpha.2 复核（2026-09-18，preview 通道实证）

### 「最新版本」口径明文化

```
npm view @deepseek-ai/dsh dist-tags     # 复算命令
# 稳定最新 (latest/next)：0.1.5-rc.2  ← 与本机 dsh --version 一致 ✅
# 绝对最新 (alpha)：        0.1.6-alpha.2  ← 本节实证覆盖
# 绝对最新 (beta)：        （空）
```

本机 dsh 与 npm 稳定最新已对齐。预览通道 alpha 是上游尚未升 RC 的下一档，本节即为其兼容核验。

### 实证矩阵（2026-09-18 当日）

| 维度 | 0.1.6-alpha.2 结果 | 判据 |
|---|---|---|
| 锚点 9 交集 | ✅ **9/9 存在** | `node scripts/check-anchors.mjs 0.1.6-alpha.2` → exit 0 |
| typecheck host | ✅ 0 error | `tsc -p tsconfig.json --noEmit`（cordis 4.0.2，P3 修复后） |
| typecheck client | ✅ 0 error | `tsc -p tsconfig.client.json --noEmit` |
| 隔离冒烟 boot | ✅ | `DSH_HOME=/tmp/dsh-smoke-XXXXX` boot → URL 就绪 |
| `/voice-mode` | ✅ 200 + `"ok":true` | curl 实证 |
| `/voice-mode/config` | ✅ 200 + `ttsEngine` | curl 实证 |
| `/voice-mode/models/status` | ✅ 200 + `asr` | curl 实证 |
| client mic 渲染 | ✅ | `document.querySelector('[data-dshvm="mic"]')` 存在 |
| client console | ✅ 0 error | playwright 捕获 |
| 集成回归（真实 LLM）| n/a（隔离无 key）| 由 0.1.5-rc.2 端到端 6 帧 / 0 tts-error 代证（基线 P1）|

### 与 §8（0.1.5-rc.2）差异

- **零差异**：9 交集锚点全部存在；RPC 形态仍走 `args.request.{...}` + 强制 args 信封。
- **新增实证**：alpha 通道子包 `peerDependencies.@deepseek-ai/cordis` 已升至 `^4.0.2`（0.1.1 线的 `^4.0.1` 不复存在），本仓库 cordis 映射同步扩到 `0.1.2-*|0.1.3-*|0.1.4-*|0.1.5-*|0.1.6-*|0.1.7-*|0.1.8-*|0.1.9-*|0.1.10-*` → `4.0.2`。
- **无 breaking**：voice-mode 源码未触碰，业务行为未变化。

### engines.dsh 语义澄清（修正 §7 错误认知）

§7 的「区间经 dshmarket `satisfiesRange(includePrerelease)` 端到端实证」是**对的**，但容易被误读为「`engines.dsh` 在 semver 默认语义下也匹配所有 prereleases」。实测澄清：

| range | dshmarket `satisfiesRange(host, range, {includePrerelease:true})` |
|---|---|
| `>=0.1.1-rc.2` | 0.1.1-rc.2 ✅ / 0.1.2-rc.1 ✅ / 0.1.5-rc.2 ✅ / 0.1.6-alpha.2 ✅ |

`engines.dsh` 在 semver 默认规则下确实匹配不到 `0.1.5-rc.2` / `0.1.6-alpha.2`（prerelease 排斥），但 **dshmarket 用自己的 `includePrerelease:true` 判定**，本机 `dshmarket/lib/check.js` 实测对 0.1.6-alpha.2 返回 `true`。dsh 核心全库无 `engines` 字段访问；npm 不校验自定义 engine 键。**因此 `engines.dsh = ">=0.1.1-rc.2"` 不需要改**——改它会引入无意义的 churn。

### 隔离核心获取（可复用步骤）

```bash
mkdir -p /tmp/dsh016a2-core && cd /tmp/dsh016a2-core && pnpm init >/dev/null
NODE_OPTIONS=--max-old-space-size=4096 pnpm add @deepseek-ai/dsh@0.1.6-alpha.2
# 验证：bin.js 与 package.json 版本号
ls node_modules/@deepseek-ai/dsh/lib/bin.js
node -e "console.log(require('./node_modules/@deepseek-ai/dsh/package.json').version)"  # 0.1.6-alpha.2
```

### §7 / §8 漂移修正（顺手）

- §7 表行：「0.1.5-rc.1（/tmp/dsh015-core）」→ 实测 `/tmp/dsh015-core` 为 `0.1.5-alpha.2`（由 0.1.5-alpha.2 升级预检时遗存的回滚 tar 解出，**未**对齐到 0.1.5-rc.1）。本轮 §9 alpha 复核改用 `/tmp/dsh016a2-core` 提供真 alpha 隔离核验，避免与该核心混用。
- §7 末段「0.1.5-rc.1 主包上架 npm 后把全局 dsh 对齐到 rc.1 并重放 verify:dual」—— 已过期：§8 实测为 `0.1.5-rc.2`，且 verify:dual 当前 4 版本矩阵已通过（含 0.1.5-rc.1 / 0.1.5-rc.2 两档）。

### 本轮兼容性结论（更新到 §7 的「全版本支持目标」）

- voice-mode 9 交集锚点 + 5 类型包 + 服务层契约 **全部双向兼容 0.1.1-rc.2 → 0.1.6-alpha.2**；
- 本轮 voice-mode 业务源码**零变更**；唯一代码改动是 `scripts/typecheck-dual.sh` 的 cordis 映射扩展（消除未知版本线静默错配的隐患）；
- 跨版本兼容目标维持「0.1.1-rc.2 起全版本、持续跟进新线」（engines.dsh 无上界）。


---

## 10. 全版本矩阵 + 0.1.7 破坏性变更实证（2026-09-23，全版本实测轮）

> 本轮目标：不取代表线，逐版本实测 npm 上全部 25 个 dsh 版本。
> 方法：四层维度（锚点存在性 → typecheck host+client → 隔离冒烟 → 真流程 LLM 端到端）。
> 真流程装置：`scripts/full-e2e.sh`（隔离 DSH_HOME + 工作区 link + 复用本机 DEEPSEEK_API_KEY env 注入）。

### 10.1 全版本证据矩阵（25/25 已实测）

| dsh 版本 | 锚点 9/9 | typecheck host+client | 真流程（LLM 帧 / tts-error） | 判定 |
|---|---|---|---|---|
| 0.0.1-rc.1 | ❌ 缺 3（cordis-client-runner / client-ui-renderer / client-ui-settings-plugins） | ❌ **host FAIL** | — | **结构性不兼容** |
| 0.0.1-rc.2 | ❌ 缺 3（同上） | ❌ **host FAIL** | — | **结构性不兼容** |
| 0.0.1-rc.5 | ❌ 缺 1（client-ui-renderer） | ✅ ✅ | ✅ **4 帧 / 0 tts-error（R18，npm 扁平树 + BOOT_ARGS 覆盖 + fixture 跳过 HMR）** | **PASS（缺锚点不拦主链路）** |
| 0.1.0-rc.2/rc.3/rc.6/rc.7 | ❌ 缺 1（client-ui-renderer） | ✅ ✅ | ✅ **4/2/4/4 帧 / 0 tts-error（R17，fixture 跳过 HMR watch）** | **PASS（缺锚点不拦语音主链路）** |
| 0.1.0-rc.8 | ✅ 9/9 | ✅ ✅ | ✅ **2 帧 / 0 tts-error（R15，fixture 跳过 HMR watch）** | **PASS（最年老全绿版本）** |
| 0.1.1-rc.1 | ✅ | ✅ | ✅ **2 帧 / 0 tts-error（R16，fixture 跳过 HMR watch）** | **PASS** |
| 0.1.1-rc.2 | ✅ | ✅ | ✅ **4 帧 / 0 tts-error（R15）** | **PASS** |
| 0.1.2-alpha.2 ~ alpha.5、0.1.2-rc.1 | ✅ | ✅ | ✅ **4/4/2/4/4 帧 / 0 tts-error（R14）** | **PASS（0.1.2 线 5/5）** |
| 0.1.3-alpha.2 | ✅ | ✅ | ✅ **4 帧 / 0 tts-error（R10，npm 扁平树）** | **PASS** |
| 0.1.5-alpha.1 / alpha.2 | ✅ | ✅ | ✅ **2/4 帧 / 0 tts-error（R10/R11）** | **PASS** |
| 0.1.5-rc.1 / rc.2 | ✅ | ✅ | ✅ **2/2 帧 / 0 tts-error（含生产回归）** | **PASS** |
| **0.1.5-rc.3** | ✅ | ✅ | **✅ PASS：4 帧 / 0 tts-error** | **兼容（本轮新实证）** |
| 0.1.6-alpha.1 / alpha.2 | ✅ | ✅ | ✅ **2/4 帧 / 0 tts-error（R17/R8）** | **PASS** |
| **0.1.7-alpha.1** | ✅ | ✅ | ✅ **4 帧 / 0 tts-error（双路径 shim，R8）** | **PASS（新能力）** |
| **0.1.7-alpha.2** | ✅ | ✅ | ✅ **2 帧 / 0 tts-error（双路径 shim，R8）** | **PASS（新能力）** |

**结构性格局（一句话）**：`0.1.1-rc.1` 起为可支持下界（此前 8 版缺 `dsh-client-ui-renderer` 等锚点包，宿主尚无客户端槽位体系，属宿主太老而非插件缺陷）；`engines.dsh = ">=0.1.1-rc.2"` 与实证一致，**不需改**。

### 10.2 0.0.1-rc.1 / rc.2 host FAIL 根因（实测报错）

`src/index.ts` 报 `error TS2339: Property 'webServer' does not exist on type 'Context'`（+ 连带 TS7006 隐式 any）。
即：`ctx.webServer.register()` 这个 host HTTP 面契约在 0.0.1-rc.1/rc.2 **尚不存在**，插件核心能力（HTTP 路由/SSE）当时无处挂载。

### 10.3 0.1.7-alpha 破坏性变更根因（第一性原理，官方源码实证）

运行时报错（`/tmp/dshcore/dsh-0-1-7-alpha-2` 隔离 boot 实证）：
```
voice-mode (dsh-voice-mode): TypeError: ctx.settings.register is not a function
dsh: warning: 1 entry did not activate
```
→ 插件 `apply` 在 `ctx.settings.register(NS_VOICE_MODE, schema, {base})` 处抛错，**整个插件未激活**，故三端点 fail、SSE 0 帧。

**官方新范式**（读 `@deepseek-ai/dsh-agent-default-model@0.1.7-alpha.2` 源码，位于 dsh-base bundle）：

```js
class AgentDefaultModelConfig extends Service {
  static Config = z.object({                       // ← 配置声明为插件自身 static Config
    provider: z.string().required().volatile(),    // ← 需表单化的字段标 .volatile()
    model: z.string().required().volatile(),
    reasoningEffort: z.string().volatile()
  });
  constructor(ownerContext, config) {
    super(ownerContext, "agentDefaultModel");
    this.config = config;                          // ← 读配置走 this.config.<field>.get()
    ownerContext.inject(["settings"], (child) => { // ← 可选：自带页面的 UI 策略
      child.effect(() => child.settings.configure({ auto: false }, ownerContext.fiber));
    });
  }
}
```

**0.1.7 架构转向**（读 `@deepseek-ai/dsh-settings@0.1.7-alpha.2` 官方 README）：
- 设置表单**由插件自身 Cordis Config 派生**（"Edit fields that plugins declare with `.volatile()`"），不再有独立 register API；
- `ctx.settings` 退化为纯 UI 表单服务，仅剩 `configure / describe / update / replace / mutate`（**无 register**，已逐方法核对 `SettingsForms` 类型定义实证）；
- "Business plugins read their Config references directly"——业务插件直接读自己的 Config。

**兼容修法（下一轮待实施，双路径 compat shim）**：
`ctx.settings.register` 存在 → 走现行路径（≤0.1.6 全版本）；
不存在 → 走 0.1.7 新路径：把 `createVoiceSettingsSchema()` 的字段迁为插件 `static Config` + `.volatile()` 标记，读取改为 `this.config.<field>.get()`，并保留 `base` 语义的等价实现（需评估 0.1.7 Loader 的 profile patch 是否已覆盖 base 层职责）。
**注意**：`.volatile()` 字段要求"volatile config cannot contain functions"（`dsh-client-ui-settings` client.js 实证），schema 默认值需可序列化——现有 VOICE_SETTINGS_DEFAULTS 均为字面量，预计可平移，但须逐字段实测。

---

## 11. 双路径 shim 实施与验证（2026-09-23，全版本实测轮 R4–R8）

> 目标：不取代表线——`0.1.7-alpha.x` 必须真兼容，同时 `≤0.1.6` 全版本零回归。
> 方法：能力检测双路径 + 每条路径独立实证。凭据经用户授权复用本机 `DEEPSEEK_API_KEY`。

### 11.1 实施内容（`src/index.ts`，业务逻辑零改动）

1. **Config 扩展 12→27 字段**：新增 `autoSend / autoResume / mode / bargeInMode / echoGateDb / shortcut / spokenFormat / senseVoice / wakeWord / toolBeep / senseITN / captionFontSize / captionMaxWidth / backchannelYield / yieldMs`（与 `VoiceSettingsValue` 一一对应，0.1.7+ 由此派生读取）。
2. **双路径设置桥**：`typeof ctx.settings.register === 'function'` → 路径 A（`register(ns, schema, {base})` + `get()` + `watch()`，行为与旧版逐行一致）；否则 → 路径 B（`voiceSettingsFromConfig(config)` 平面拷贝）。
3. **watch 守卫**：`settingsScopeRef` 非空才挂 `watch`（路径 B 无 watch；引擎/语速热更换退为下次进入生效，Known Limitation）。
4. **`/mode` 端点双写**：路径 A 用 `scope.update()`；路径 B 用 `SettingsForms.mutate(ns, [{op:'set',…}])`；两者皆无则 500 明错。
5. **`register` 必须 bind 调用**：其内部读 `this.registrations`，裸调丢 `this` 直接抛 `TypeError`（0.1.5-rc.3 隔离 boot 实证）。
6. **schemastery `^3.18.1` → `^3.18.4`**（`.volatile()` 存在性实证版本；见下条为何最终未用）。

### 11.2 否决 `.volatile()`（实证驱动的减法）

- 探针实证：`schemastery@3.18.4` 的 `.volatile()` 破坏 schema 函数调用形态——`sv({})` 返回 `{ttsEngine:{}}` 而非应用默认值。
- 传导链实证：`dsh-settings@0.1.5-rc.3` 的设置分层会**调用**插件 Config 做 `mergeLayers`，`{}` 透过合并污染 → `ValidationError: $.ttsEngine expected … but got {}`，插件未激活。
- 结论：Config 字段**刻意不标 volatile**（0.1.7 功能读取走 config 直接读，不依赖 volatile；仅官方 UI 自动投影受影响——本插件自带 settings-form 面板 + `/voice-mode/config`，不受影响）。

### 11.3 验证矩阵（最终态代码）

| dsh 版本 | typecheck host+client | 真流程（deepseek-v4-pro） | 结论 |
|---|---|---|---|
| 0.1.1-rc.2 | ✅✅ | ✅ **4 帧 / 0 tts-error（R15，测试 fixture 跳过 HMR watch）** | **PASS（下界守住了）** |
| 0.1.2-alpha.2 ~ alpha.5 | ✅✅ | ✅ **4/4/2/4 帧 / 0 tts-error（R11/R14）** | **PASS（0.1.2 线 5/5）** |
| 0.1.2-rc.1 | ✅✅ | ✅ **4 帧 / 0 tts-error（R10）** | **PASS** |
| 0.1.3-alpha.2 | ✅✅ | ✅ **4 帧 / 0 tts-error（R10，npm 扁平树）** | **PASS** |
| 0.1.5-alpha.1 | ✅✅ | ✅ **2 帧 / 0 tts-error（R10）** | **PASS** |
| 0.1.5-alpha.2 | ✅✅ | ✅ **4 帧 / 0 tts-error（R11）** | **PASS** |
| 0.1.5-rc.1 | ✅✅ | ✅ **2 帧 / 0 tts-error（R10）** | **PASS** |
| 0.1.5-rc.2 | ✅✅ | ✅ **2 帧 / 0 tts-error（R8 最终态复验）** | **PASS（生产回归）** |
| 0.1.5-rc.3 | ✅✅ | ✅ **4 帧 / 0 tts-error** | **PASS** |
| 0.1.6-alpha.1 | ✅✅ | ✅ **2 帧 / 0 tts-error（R17，pnpm overrides 锁定 app-boot）** | **PASS** |
| 0.1.6-alpha.2 | ✅✅ | ✅ **4 帧 / 0 tts-error（R8）** | **PASS** |
| 0.1.7-alpha.1 | ✅✅ | ✅ **4 帧 / 0 tts-error** | **PASS（新能力）** |
| 0.1.7-alpha.2 | ✅✅ | ✅ **2 帧 / 0 tts-error** | **PASS（新能力）** |
| 0.1.7-rc.1 | ✅✅ | ✅ **4 帧 / 0 tts-error（R21，next 通道新版本）** | **PASS** |
| 0.0.1-rc.1/rc.2 | ❌ host FAIL（`ctx.webServer` 不存在）+ ❌ 缺 3 锚点 + ❌ **不可安装**（依赖 `@deepseek-ai/dsh-workspace-context` 双源 404，上游已删包，R18 实证） | — | **结构性不兼容（三重）** |
| 余 0.0.1/0.1.0 六版 | typecheck ✅（0.0.1-rc.5 起） | — | 锚点缺失，结构性不兼容 |

另：`npm test` 380 项 exit 0；生产 dsh（0.1.5-rc.2）`/voice-mode` 200、NRestarts=0、journal 干净。

### 11.4 测试装置修复（harness，与插件代码无关）

- `full-e2e.sh` / `smoke-runtime.sh` 测试 profile 追加 `"patchReload": "startup"`——`dsh-app-boot@0.1.5-rc.3` 起自定义 profile 默认 live 重载，要求 HMR 服务；最小 profile 无此服务则 boot 直接抛错死亡（隔离 boot 实证）。
- **0.1.1 遗留阻塞**：`dsh-app-boot@0.1.1-rc.2` 无 `patchReload` 字段、无条件 watch，且其 HMR 插件构造要求 loader internal 分类成功（cordis-plugin-hmr + cordis-plugin-loader 源码实证）。R13 深挖到分类链路：`node --expose-internals` 下 flag 可达（instrument 实证 `execArgv has flag: true`）、`require('internal/modules/esm/loader')` 成功、`getOrInitializeCascadedLoader()` 返回 truthy，但最终仍 HMR 缺失——分类判定（v1=`getModuleJobForImport` / v2=`getOrCreateModuleJob`）在 dsh 进程上下文中未通过（独立探针在 Node 22.20.0 下分类为 v1，dsh 内行为不一致，原因未定位）。pnpm `--shamefully-hoist` 扁平树同样卡死在此步。**裸 profile（不含本插件）对照 boot 同样死亡**，证实与本插件无关。待补方案：Node 24.12+ 重跑（官方注释称 v2 落地于 24.12，分类逻辑按该版本设计）、或 pin 历史传递依赖、或生产 profile 裁剪法。**不得**为此改插件代码。调试中对 `/tmp` core 做的临时 instrument 已全部还原（有 1 个文件用同版本异树备份还原，语法校验通过；`/tmp` 树为一次性 fixture，不影响生产与仓库）。
- **R15 解法（已验证 PASS）**：对 `/tmp` 测试 core 的 `profile-boot-*.js` 打**环境变量门控补丁**——`DSH_TEST_SKIP_HMR_WATCH=1` 时跳过两处 `watchUserPatches` 调用（HMR 文件监听与语音流程正交）。补丁仅存在于 `/tmp` fixture，不进仓库、不碰生产。用法：`DSH_TEST_SKIP_HMR_WATCH=1 bash scripts/full-e2e.sh <0.1.1-core-bin> <port>`（full-e2e.sh 本身无需改，env 自动透传）。0.1.1-rc.2 由此跑通 **4 帧 / 0 tts-error**。

### 11.5 新鲜依赖树通病（R10 实证：0.1.3-alpha.2）

- 现象：`pnpm add @deepseek-ai/dsh@0.1.3-alpha.2` 新鲜树，隔离 boot 死于 `dsh-session-persistence-jsonl could not be resolved`（包在 `.pnpm` store 内存在且已链接，但 loader 解析失败，底层错误被吞）。
- 对照：**裸 profile（不含本插件）同样死亡** → 与本插件无关。
- 模式归纳：旧版本 loader（0.1.1 的 HMR watch、0.1.3 的 bundle 解析）与**今日新鲜解析的传递依赖树**存在组合不兼容；历史 core 树（已删除）当时可跑。属测试环境问题，非插件缺陷。
- 已解决（R10）：同一版本改用 `npm install`（扁平 node_modules）重建 core 后，旧 loader 恢复解析——`/tmp/dshcore-npm/dsh-0-1-3-alpha-2` boot 成功（`/voice-mode` 200），真流程 **4 帧 / 0 tts-error PASS**。结论：**旧版本 loader 要求 npm 式扁平依赖树；pnpm 隔离布局（`.pnpm` 虚拟存储）下其插件名解析失败**。后续旧版本（0.1.1/0.1.0 系）core 一律用 npm 扁平安装（`/tmp/dshcore-npm/dsh-<ver>`）。
- 纪律：旧版本 e2e 阻塞一律先做裸 profile 对照；对照同样失败则定性为 harness/环境问题，**不得**改插件代码去"修"它。

### 11.6 caret 偏斜修复：pnpm overrides（R17 实证：0.1.6-alpha.1）

- 现象：`dsh@0.1.6-alpha.1` 的 caret 依赖把 `dsh-app-boot` 解析到 `0.1.6-alpha.2`（后者删了 `watchUserPatches` 导出），profile-boot import 期直接 `SyntaxError`，插件代码未执行即死。
- 修法（仅 `/tmp` fixture，不进仓库）：在 core 的 `package.json` 加 `"pnpm":{"overrides":{"@deepseek-ai/dsh-app-boot":"0.1.6-alpha.1"}}`，删 `node_modules` + lock 重装。注意顶层 `pnpm add` 改不了嵌套解析，必须走 overrides。
- 结果：真流程 **2 帧 / 0 tts-error PASS**。教训：prerelease 线的 caret 是"同线最新"，不是"同版本锁定"——旧版本 core 必须 pin 传递依赖，默认解析即漂移。

---

## 12. 0.1.7-rc.2 / 0.2.0-rc.1 / 0.2.0-rc.2 复核（2026-10-01）

> 方法：隔离核心 `/tmp/dshcore/dsh-<ver>`（`ensure-core.sh`，pnpm）；锚点 + typecheck + 隔离冒烟 + 两核心包级 diff。真 LLM 端到端、生产升级、发布不在本轮范围。

### 12.1 结论

| 版本 | 锚点 9/9 | typecheck host+client | 隔离冒烟（修复后） | 判定 |
|---|---|---|---|---|
| 0.1.7-rc.2 | ✅ | ✅✅ | ✅ 三端点 200 + mic + console 0 error | PASS |
| 0.2.0-rc.1 | ✅ | ✅✅ | ✅ 同上 | PASS |
| 0.2.0-rc.2 | ✅ | ✅✅ | ✅ 同上 | PASS |

旧线回归：typecheck 0.1.1-rc.2 / 0.1.5-rc.2 ✅✅；本机 0.1.5-rc.3 冒烟 ✅；`npm test` 通过。

### 12.2 本轮发现并修复的真回归（typecheck 全绿但客户端不可用）

- **现象**：三版本冒烟 host 三端点 200，但客户端 `dsh-voice-mode: pending (waiting for service: settingsScope)` + `web boot: 1 entry did not activate`，mic 不渲染。
- **根因**：`client.tsx` 的 `export const inject` 含 `settingsScope`；该客户端服务仅 ≤0.1.6 提供，0.1.7+ 已移除（`dsh-client-ui-settings` 包 0.1.7-rc.2/0.2.0-rc.2 逐字节相同，无该 provider）。cordis 4.0.4 的 inject 无"可选"语义（`Fiber._refresh` 对 inject 全部键判定缺失即 INACTIVE），故插件客户端永远 pending。
- **修法**：`inject` 去掉 `settingsScope`，设置卡片注册处改 `ctx.get('settingsScope')` 可选查找（客户端 runner 的 ctx facade 明确支持 `ctx.get(name)` 可选查找，`dsh-cordis-client-runner/lib/client.js` dynamicCordisContext）。
- **旧线不退化的证据**：插桩探测（已还原）——本机 0.1.5-rc.3 上 `ctx.get('settingsScope')` 为 `object`（卡片照常注册），0.2.0-rc.2 上为 `undefined`（跳过）。**更正（2026-10-01）**：此处曾写「0.1.7+ 官方设置页不再有本插件卡片，属已知差异（插件自带面板 + `/voice-mode/config`）」——**不成立**：0.1.7+ 上插件实际没有任何设置页，`/mode` 持久化也会 500。属功能缺失，已在 §13 修复。
- 教训：`full-e2e.sh` 只覆盖 host 链路，**0.1.7-alpha.x 起的客户端可用性此前未被任何脚本断言**；冒烟（mic + console）才是客户端终局判据。

### 12.3 契约 diff（0.1.7-rc.2 vs 0.2.0-rc.2，核心包 lib 逐文件 diff）

| 项 | 0.1.7-rc.2 → 0.2.0-rc.2 | 影响 | 处置 |
|---|---|---|---|
| dsh-settings | lib 逐字节相同（`register` 仍无；`configure/describe/update/replace/mutate`） | 双路径分派不变，走路径 B | 无 |
| dsh-host-webserver | 逐字节相同 | `/voice-mode` 路由注册不变（三端点 200 实证） | 无 |
| dsh-system-prompt | 逐字节相同 | `system-prompt/assemble` 不变 | 无 |
| dsh-llm | 仅一处类型声明文本差异（MessageSourceMap 注释串） | `llm/stream` 事件无影响（host typecheck ✅） | 无 |
| 客户端 9 锚点包 | connection / locale / settings / settings-plugins 逐字节相同；renderer（useMemo）、layout（CSS）各 1 处；api-remotes（561 行）、conversation（187 行）、runner（81 行：session.fork 签名加 onCreated、新增 `sidebar.right.tab.files.actions` 槽位等）有增量 | 本插件用槽位 `conversation.input.dock/right`、`shell.overlay`、`settings.plugin.item` 均在；冒烟 mic 渲染 ✅ | 无 |
| typert RPC 描述符 | session/create\|prompt\|cancel → `args.request`；session/list → `args._request`；settings/describe、llm/listProviders → `args:{}`；无 args 报 "exactly one plain-object args field"（两版本探针输出一致） | 与 §8 实证表完全一致 | 无 |
| readBytes 统一 | 插件 src 无 remote 文件读取调用（grep 0 命中） | 无 | 无 |

### 12.4 官方语音输入共存

0.2.0-rc.2 核心含 `dsh-experimental-client-ui-voice-input`（占用槽位 `conversation.input.activity`、`plugins.bundle.config`、`plugins.bundle.activation`）。本插件占用 `conversation.input.dock/right`，**槽位不冲突**；冒烟中两者同页，data-dshvm="mic" 正常渲染、console 0 error。共存策略：互不依赖，用户可二选一；官方麦克风"未就绪→引导至语音插件设置"指向官方 bundle 设置而非本插件。**浏览器层并发采集已实测（2026-10-07，Chromium + 假设备）**：两路 `getUserMedia`（约束不同：本插件的 AEC/降噪组合 vs 默认）同时处于 live 且都收到音频，停掉其中一路不影响另一路——浏览器本身不存在设备争用。**仍未实测**真实硬件/操作系统层面的独占行为（如个别 Windows 驱动的独占模式），需真机；因两者互不依赖、用户可二选一，风险低。

### 12.5 桌面端结论

> **2026-10-07 更新：已在真 Electron 上做桌面端外壳等价实测**（`scripts/desktop-shell/` + `scripts/smoke-desktop-shell.mjs`，Electron 44.0.0 + Xvfb；逐项复刻官方 `apps/desktop/src` 的 `registerSchemesAsPrivileged`、`forwardWebRequest`、`microphone-permissions`、ws 头改写与启动传输配置）。dsh 0.1.7-rc.2 / 0.2.0-rc.2 / 0.2.1-alpha.1（及 0.1.6-alpha.2）上全部通过：`dsh-app://app` 为安全上下文；dsh 完整界面在该协议下引导成功；插件客户端半区加载、mic 按钮渲染、页面 console 0 error；`/voice-mode/config`、`/settings`（含写入读回）、`/toggle`、二进制 `/asr` 体、SSE `/stream` 经壳转发均正常（壳删除 Origin/Host/Sec-Fetch-Site 后插件的同源/回环判定放行）；官方麦克风策略下纯音频 `getUserMedia` 放行、音视频混合请求被拒（插件只请求音频）；插件真实 AudioWorklet（Blob 内联）在自定义协议页里加载并收到麦克风帧。**与真实桌面端的差异**（不影响上述结论）：首页由 Host 的 Web 首页自引导而非读打包 dist + `dshDesktopBoot` 注入；无更新/菜单/托盘/目录选择等壳功能；macOS 的系统麦克风授权环节（`systemPreferences`）与 Windows 安装器/路径行为仍属 OS 层，无法在 Linux 复现。以下为此前的源码推断（保留作依据）：

- 无本地桌面端安装包，**以下为源码推断**（已由上方 2026-10-07 的 Electron 外壳等价实测验证）。
- host 逻辑（路由/SSE/ASR/TTS）与 Electron 壳无关，天然兼容。
- 客户端：`dsh.client.platform` 在 `dsh-client-modules/lib/index.js:65/714` 仅校验为字符串且只放行 `"web"`，桌面端内嵌同一 Web 客户端，`"web"` 适用；无桌面特有分支。
- 麦克风权限为 OS/Electron 层（上游 0.2.0-rc.1 已修 macOS 录音权限）；本插件 AudioWorklet 采集走标准 `getUserMedia`，待桌面端真机核对。

### 12.6 测试装置备注

- 本机 `node_modules` 由 `<home>` 的 pnpm store 链接，root 下 `typecheck-dual.sh` 的 `pnpm add` 报 `ERR_PNPM_UNEXPECTED_STORE`；用 `pnpm_config_store_dir=<home>/.local/share/pnpm/store/v11` 环境变量绕过（`npm_config_store_dir` 无效）。
- `/tmp/dshcore` 在本轮开始时不存在，已按 `ensure-core.sh` 重建三核心。

---

## 13. 设置面全版本修复（2026-10-01）：槽位 × 数据面 × 迁移

> 触发：§12.2 修复后复核发现 0.1.7+ 上**插件没有任何设置页**、`/mode` 持久化返回 500（0.7.16 及之前均存在；之前的冒烟只测 mic/console，从未断言设置卡片）。

### 13.1 实测事实（均为各版本隔离核心）

| 维度 | ≤0.1.5（0.1.1-rc.2、0.1.5-rc.3） | 0.1.6-alpha.x | 0.1.7-alpha.1 ~ 0.2.0-rc.2 |
|---|---|---|---|
| 卡片槽位 | 仅 `settings.plugin.item`（Settings → Plugins） | 仅 `plugins.bundle.config`（插件详情页，key=包名）；`settings.plugin.item` 已不存在 | 同左 |
| 客户端 `settingsScope` | 有 | 有 | **无** |
| 官方存储写 `voice-mode` | 可（`ctx.settings.register`） | 可 | **拒写**：`settings/rejected: Plugin entry "voice-mode" has no volatile fields`（update/mutate 均如此） |

推论：0.1.6-alpha.x 此前卡片注册在不存在的槽位上（不可见）；0.1.7+ 既无槽位也无存储。`.volatile()` 产出 `Volatile` 引用对象（`.get()` 读值，`sv({})` 得 `{ttsEngine:{}}`），≤0.1.6 宿主按普通值分层会抛 `ValidationError`，且 Config 是模块加载期静态值、无法按宿主版本切换——一份 Config 不能同时满足两条线（§11.2 的结论在此被进一步证实）。

### 13.2 方案对抗性评估

1. **条件 `.volatile()`**（让官方设置页自动生成）：需在模块加载期识别宿主版本（读宿主包版本/进程参数），桌面端/嵌入式宿主下不可靠；官方自动页是裸字段、无引擎/音色联动与试听；一旦判错，≤0.1.6 整个插件起不来（最坏后果）。**否决**。
2. **插件自持久化**（采用）：不依赖宿主内部存储行为，全版本同一份卡片代码；代价是 0.1.7+ 上存在两处配置来源（profile 配置为基线、覆盖层优先），以文档与恢复方式（改文件为 `{}`）说明。
3. **只补文档**：公开插件在 0.1.7+ 无设置页，不可接受。**否决**。

### 13.3 实现（`src/settings-store.ts`、`src/settings-http-scope.ts`、`src/index.ts`、`src/client.tsx`）

- **数据面**：有 `settingsScope` → 官方存储（≤0.1.6，行为不变）；无 → 覆盖层文件 `<profile.home | $DSH_HOME | ~/.dsh>/voice-mode.settings.json`。最终值 = 插件 Config 基线 ⊕ 覆盖层，经 `createVoiceSettingsSchema` 校验补全。
- **端点**：`GET/POST /voice-mode/settings`（loopback + 同源 + 16KB 上限 + 键白名单 + schema 校验；非法值/未知键 400，跨源 403；≤0.1.6 宿主 POST 返回 409）。写入串行、原子（临时文件 + rename）、0600；写后经与 ≤0.1.6 `watch` 同一个 `applyVset` 热生效（引擎/音色/语速即时）。`/mode` 在 0.1.7+ 改走同一持久化（修复 500）。
- **槽位**：两个槽位都注册（宿主上不存在的槽位注册是惰性的，各版本实测无报错）；卡片数据源按 `settingsScope` 有无选择。
- **升级迁移**：覆盖层文件不存在时，一次性读 `settings.yaml`（未被导入）或 `settings.yaml.imported`（dsh 0.1.7 导入后改名）的 `voice-mode:` 段，仅平铺标量，逐键校验，未知/已砍键丢弃，落盘后以覆盖层为准。覆盖层某键升级后变非法 → 仅丢该键；文件损坏 → 忽略并告警，回退 Config 基线。
- **踩到的坑（均有测试守卫）**：① host 直接访问 `ctx.profileContext` 在旧宿主抛 `cannot get property "profileContext" without inject`，整个插件起不来（0.1.5-rc.3 隔离核心首次实测暴露）→ 改 `ctx.get` + try/catch；② `index.ts` 直接引 `node:fs` 会使三个 stub 式单测（settings-load / barge-in-detect / preview-error）无法编译 → 读写封装进 `settings-store.ts`，三测加 stub。

### 13.4 验证矩阵（`scripts/smoke-runtime.sh` = host 三端点 + mic/console + `scripts/smoke-settings.mjs`）

| dsh 版本 | 卡片入口 | 数据面 | 结果 |
|---|---|---|---|
| 0.1.1-rc.2 | Settings → Plugins | 官方存储 | ✅（需 `DSH_TEST_SKIP_HMR_WATCH=1` 门控补丁，见 §11.4） |
| 0.1.5-rc.3 | Settings → Plugins | 官方存储 | ✅ |
| 0.1.6-alpha.2 | 插件详情页 | 官方存储 | ✅（修复前卡片不可见） |
| 0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2 | 插件详情页 | 覆盖层 | ✅ 含：旧设置迁移、写入生效、刷新保留、落盘、引擎热切换、非法值/未知键 400、跨源 403 |
| 0.2.0-rc.1 / rc.2 | 插件详情页 | 覆盖层 | ✅ 同上 |

补充实测（0.2.0-rc.2 隔离实例，重启 dsh 进程）：POST 语速/静音 → `/config` 立即反映；`/mode` 200；重启后设置保留；覆盖层含 1 个非法键 + 1 个合法键 → 仅丢非法键；覆盖层损坏 → 插件照常启动并回退基线。`npm test` 全绿（含 `settings-store` 15 项）。

未验证：桌面端（Electron）下卡片与写入；0.1.6-alpha.1（核心未装，槽位按 alpha.2 推断）；多 profile 共用同一 `$DSH_HOME` 时共享一份覆盖层（设计如此）。

---

## 14. 官方文档与最佳实践对照 + 桌面端（2026-10-02）

> 资料（均为上游 `deepseek-ai/deepseek-harness` master 与本机 0.2.0-rc.2 核心内随包 README）：`docs/cookbook/adding-a-settings-card.md`、`docs/subsystems/settings.md`、`docs/subsystems/slots.md`、`docs/subsystems/voice-input.md`、`docs/user/develop/basic/config.md`、`apps/desktop/README.md`、`apps/desktop/src/web-document.ts`、`apps/desktop/src/main.ts`、`.agents/notes/implemented/architecture/2026-09-11-desktop-electron-node-runtime.md`；`@deepseek-ai/dsh-settings` / `dsh-client-ui-settings` / `dsh-client-ui-settings-plugins` / `dsh-experimental-*voice-input*` 包 README。

### 14.1 官方对「插件设置」的规定

1. **存储**：设置改由当前 Profile 的插件配置保存（profile patch）；设置服务**只暴露插件 Config 里标 `.volatile()` 的字段**，普通字段不进表单；写入由 ConfigEditor 持久化、整份 Config 校验、乐观 revision 防陈旧写。业务代码读 `config.x.get()`，监听 `loader/volatile-update`。
2. **界面**：官方**没有**自动生成的全局插件设置页（`autoGenerate` 已声明但「no shipped client does so yet」）；插件自带页面时调用 `ctx.settings.configure({ auto: false }, ctx.fiber)`。官方把插件设置放在 **Plugins 页 → 该插件详情**：槽位 `plugins.bundle.config`（key = npm 包名）/ `plugins.row.config`（key = `<包名>#<row id>`）/ `plugins.detail.section`，页面会收到 `view`（summary|page）与 `form`（`form.state` / `form.mutate(ops, expectedRevision)`）。Settings 弹窗另有 `settings.section`（每个条目一个设置页，如 General / Models / Built-in plugins）；「Built-in plugins」只是内置插件只读清单。
3. **旧设置迁移**：`settings.yaml` 在首次启动后被导入一次（各段写入同 id 的条目）并改名 `.imported`，被拒的段只留在改名文件里。
4. **插件作者兼容**：官方发布说明只写「自定义设置插件需适配」，无逐版本迁移指南（`docs/upgrade-guide` 仅有 v0.1.7-rc.2 的 schedule/transcript 两篇，与设置无关）。

### 14.2 官方「语音输入」的设置在哪

官方语音输入（实验性）是**默认关闭**的可选 bundle：Plugins 页 → 语音输入 → 打开开关后，识别器/语言/模型下载源/准备进度都在**该 bundle 的详情页**（`plugins.bundle.config`），输入框上的麦克风（槽位 `conversation.input.activity`）在未就绪时只给引导弹窗、动作指向详情页。列表里只显示描述和开关——所以未启用时看不到任何设置。其识别偏好经 Settings 服务存（`.volatile()` 字段）。本插件的输入框槽位是 `conversation.input.dock/right`，与官方不冲突。

### 14.3 本插件现状 vs 官方推荐

| 项 | 官方推荐 | 本插件现状 | 评价 |
|---|---|---|---|
| 设置页位置 | Plugins 页插件详情（`plugins.bundle.config`，key=包名） | 已注册（≥0.1.6-alpha）；另在 Settings 弹窗注册专属页 `settings.section`（所有版本） | 对齐，且入口更好找 |
| 存储（0.1.7+） | `.volatile()` + profile patch + `form` | 插件自有文件 `$DSH_HOME/voice-mode.settings.json` + `/voice-mode/settings` | **偏离官方**；原因见 §13.1/§11.2：volatile Config 在 ≤0.1.6 宿主上会让整个 dsh 启动失败（0.1.5-rc.3 实测 `ValidationError ... got {}`） |
| 旧设置迁移 | 官方导入器按同 id 条目导入 | 插件自行迁移（因条目无 volatile 字段，官方导入被拒） | 偏离官方（同上） |
| 生态先例 | — | `dsh-better-sidebar@0.24.1`（已适配 0.2.x）同样「自有受保护 host 路由 + `settings.section` 专属页」 | 自持久化在生态中是既有模式 |

### 14.4 向官方收敛的可行性（已实验，未实施）

实验（0.1.5-rc.3 / 0.1.6-alpha.2 / 0.1.7-alpha.1 / 0.2.0-rc.2 隔离核心）：
- bundle 补丁的 `disabled` 支持 `!!js` 表达式，对加载器上下文求值（`cordis-plugin-loader` 的 `evaluate`：`with (ctx) eval(expr)`）。直接写 `settings` 会在旧宿主抛 `cannot get property "settings" without inject`；写 `ctx.get('settings')` + `typeof ...configure === 'function'` 可行：旧宿主两核心上 live 入口被禁用且启动正常，新宿主两核心上 live 入口加载并经 `config.x.get()` 读到 volatile 值。
- 即可用「第二个 row（`dsh-voice-mode/live`，仅新宿主启用，Config 全 `.volatile()`）」承载官方路线，主 row 保持不变。
- 未解决/待定：① `plugins.row.config` 的 `form` 绑定与 UI 呈现未实测；② 官方导入器只按「同 id 条目」导入，live row 需另取 id，旧设置迁移仍需插件侧一次写入（走官方存储）；③ 客户端半边只挂在裸包名 row，live row 不携带；④ 需决定 profile 级（官方）与 `$DSH_HOME` 级（现状，桌面端与 CLI 共享）的存储粒度。
- 结论：技术上可行，是对现有结构的较大改动，**需产品决策后再做**。

### 14.5 桌面端（Electron）——源码推断，无桌面端实测

- 官方架构：桌面端是**完整 dsh Web 应用的 Electron 外壳**；Host 为 Electron RunAsNode 子进程（`ELECTRON_RUN_AS_NODE=1` + `--expose-internals`）；页面加载 `dsh-app://app/`，请求经 `forwardWebRequest` 转发到 Host（loopback）；桌面 profile 为 `$DSH_HOME/profiles/desktop`，插件用同一 Web Plugin Manager 安装（或 `dsh plugin --profile desktop add`）；Electron 与 `@deepseek-ai/dsh` 恒为同一 exact 版本。官方桌面冒烟已含「外部插件共享 Cordis 并提供路由」。
- 逐项核对本插件：
  1. `dsh.client.platform = "web"` 是客户端模块表唯一接受的值，桌面端同样适用 ✅。
  2. 请求转发会**删除 `Origin`/`Host`/`Sec-Fetch-Site` 并改写 Cookie**；`security.ts:sameOriginRequest` 在无 Origin 时放行（`if (!origin) return true`），Host 侧回环检查来自 Electron 主进程对 127.0.0.1 的请求 ✅（`/voice-mode/*` 含 SSE 流式与新增 `/settings` 均走同一路径）。
  3. 自定义协议特权含 `standard/secure/supportFetchAPI/corsEnabled/stream` → 安全上下文，`getUserMedia` 与 AudioWorklet（Blob 内联）可用；麦克风仅放行主框架 `dsh-app://app` 的音频请求，插件在主框架 ✅；macOS 授权/entitlement 由官方打包提供。
  4. ASR/SenseVoice 走 sherpa-onnx **WASM**（worker_threads），与 Electron 的 Node 无 ABI 依赖 ✅；`msedge-tts` 纯 JS ✅。
  5. ✅（已实测并修复，2026-10-02）**本地 Kokoro 引擎**：在 Electron 44.0.0 / Node 24.18.1（`ELECTRON_RUN_AS_NODE=1 --expose-internals`，与官方桌面端宿主同款）下，`sherpa-onnx-node` 的 `generate()` 抛 `Error: External buffers are not allowed`（Electron V8 内存笼拒绝 N-API 外部缓冲区），普通 Node 正常；WASM 路径不可替代（Kokoro WASM 输出 NaN 且 RTF 极差）。修复：宿主是 Electron 时，为 Kokoro 子进程另找真 Node ≥18（env `DSHVM_NODE` 优先，其次 PATH 上的 `node`）作 `fork` 的 `execPath`；找不到则以明确提示失败（切换 Edge/VITS）。vits（WASM）、Edge（纯 JS）、ASR（WASM）在 Electron 下均实测正常；全部 33 个单测套件在 Electron 运行时下通过。实现与单测：`src/tts-runtime.ts`、`test/tts-runtime.test.mjs`；冒烟：`DSHVM_HOST_CMD=… DSHVM_TTS_SMOKE=1 bash scripts/smoke-runtime.sh`。
  6. 设置覆盖层位于 `$DSH_HOME`（桌面端与 CLI 共用同一 home），`profileContext.home` 取不到时回退 `$DSH_HOME`/`~/.dsh` ✅。
- 桌面端运行时等价验证（2026-10-02，Linux 上以 Electron 44.0.0 RunAsNode 作宿主）：已安装形态的完整冒烟（宿主端点、中英文界面、设置页写入/迁移/热切换、引擎合成）在 dsh 0.1.7-rc.2 / 0.2.0-rc.2 通过；同环境下 0.7.15 复现 issue #12（`/voice-mode/*` 404、mic 不渲染）。**仍无法在服务器上验证**：Windows/macOS 的 Electron 主进程与自定义协议 `dsh-app://`、系统麦克风授权、Windows 路径与 PATH 行为（其中 Origin/Host 被剥离的请求已由 `security.ts` 判定单测覆盖：无 Origin 放行、回环放行、跨站拒绝）。

---

## 15. 国际化（2026-10-02）：官方机制、根因与各版本边界

### 15.1 触发与根因（AST 盘点，而非凭印象）

> **本小节是 2026-10-02 的「根因快照」**（记录当时的状态），不是现态描述——下列六类根因**多数已由 §15.3 的修复要点消解**，条目里的符号/行号属**历史时点**。每条末尾的「现态」括注是 2026-10-21 R15-J 复核后的订正；**符号锚为权威**（见 `docs/adr/README.md`「符号锚为权威 + 行号快照为辅」口径），文中已失效的符号一律以括注注明，不再让读者误以为它现在还存在。

用户反馈英文界面里设置卡片中英混杂。用 TypeScript AST 扫描全部源码的中文字面量/JSX 文本（排除注释），归纳出**六类根因**，均系「文案绕过词典 / 两份数据漂移 / 把 host 的话当 UI 文案」：

1. 字段标题硬编码中文：`settings-form.tsx` 的 `FIELD_LABELS`（**已删**；词典里的 `*Label` 键标注「未对外使用」，en 还是 `ITN` 这类 stub）。**现态：`FIELD_LABELS` 已随整合批删除**（`src/strings.ts` 注释登记「整合批已删 FIELD_LABELS，`*Label` 键现为行标题唯一真源」），全仓 0 命中——本条**已不成立**，勿再当作现存根因。
2. 音色/镜像下拉标签硬编码中文（性别、口音、「常用男声」…）；且 host（`tts-local.ts`）与客户端各抄一份音色表，靠注释保证「同源」，host 那份的中文标签**从未被任何 UI 使用**。**现态：host 侧硬编码中文标签已移除**，音色目录改单一数据源（`src/voice-catalog.ts` + `src/voice-labels.ts` 按语言生成标签）——本条的「两份音色表」已收敛。
3. host 错误响应直接充当 UI 文案：固定中文（试听失败、`模型下载失败`）英文用户直接看到；英文机器消息（`rate limited`、`voice mode disabled`）与 `String(e)` 异常文本中文用户直接看到（并可能泄露内部细节）；客户端还用 `=== 'voice mode disabled'` 字符串比较做分支；试听失败出现「试听失败：试听失败：…」重复前缀。**现态：错误响应已码化为 `src/errors.ts` 稳定错误码表 + 客户端 `errorText()` 查词典，`client.tsx` 里的 `=== 'voice mode disabled'` 字符串比较已移除**（全仓 0 命中）——本条已消解。
4. LLM 口语化提示词只有中文版；试听例句只有中/英。**现态：`src/prompts.ts` 已是中/英两版**，试听例句按音色语种——本条已消解。
5. 语言只读一次（`<html lang>`/`navigator.language`），切换需刷新页面；词典无法被语言包扩展。**现态：语言切换已即时生效**（客户端 `useLang()` 重渲染，`src/i18n.ts` 的 `register`/`bind`/`subscribe` 支持词典扩展）——本条的「需刷新」与「无法扩展」均已过时。
6. 插件元数据（名称/描述）中英拼接成一个字符串，Plugins 页不随语言变化。**现态：元数据已分语言**（`locale/zh.json` 与 `locale/en.json` 各自带 `meta.title` / `meta.description`）——本条已消解。

### 15.2 采用的官方机制（均已在 0.1.1 → 0.2.0 各核心实测）

- **`ctx.locale`（dsh-client-locale）**：`register(ns, locale, dict)` / `bind(ns)` / `subscribe` 在 **0.1.1-rc.2 起全版本**存在（`addLanguage` 0.1.5 起、`resolveText` 0.1.7 起，本插件不用）。语义：当前语言 → `en` 回退、`{name}` 占位符、重复注册同 (ns, locale) 抛错、切换语言/注册词典都会通知订阅者。本插件把 zh/en 词典注册到 `voice-mode` 命名空间（`src/i18n.ts`），组件入口 `useLang()`（`useSyncExternalStore` 订阅）→ **切换语言不刷新即时生效**；外部语言包可补充其它语言，缺失回落英文；服务缺失/注册失败回退本地实现（读 `<html lang>`），不崩。
- **插件展示元数据**（官方食谱 `adding-a-package.md#plugin-display-metadata`）：`locale/en.json`、`locale/zh.json`（`meta.title` / `meta.description`）、`package.json` 导出 `./locale/*.json`、`files` 含 `locale/*.json`、顶层 `"icon": "./icon.svg"`；`package.json.description` 为回退，故改为纯英文。

### 15.3 其它修复要点

- **host 不发自然语言**：`errors.ts` 稳定错误码表（15 个）+ 英文机器消息；客户端 `errorText()` 按码查词典，**绝不展示 `error` 原文**；`String(e)` 外泄改为服务端日志 + `internal` 码。
- LLM 提示词中/英两版（`prompts.ts`），客户端 `/toggle` 上报 `lang`，host 缺省中文（旧客户端行为字节不变）；试听例句按音色 ShortName 语种前缀选（新增 ja/ko/fr/de/es/pt/it/ru）。
- 音色目录单一数据源（`voice-catalog.ts`：名称中/英写法、性别、口音、F0），标签由 `voice-labels.ts` 按语言生成（函数而非常量）；Edge 全量下拉存原始数据、渲染时按当前语言生成（否则切换语言后标签仍是旧语言）。
- 音色语种与界面语言不一致（英文界面 + 中文音色等）时给出提示，**不偷偷改默认值**（默认音色是既有用户行为，且界面语言≠对话语言）。
- 其它：`schema` 字段说明引用英文词典（单一来源）；运行日志一律英文；空闲退出提示改为「设置时取定文案」（避免 3 秒后重译比较在切换语言时失败）；文档中英互链、过时的「跟随浏览器语言、需刷新」说明更正。

### 15.4 验证

| 项 | 结果 |
|---|---|
| 单测 | `strings-coverage`（词典对称/占位符/字段标题/键引用/错误码闭合/**UI 文件零中文字面量 AST 红线**/日志英文；已做 7 种回归的反向变异验证）、`i18n`（官方服务语义复刻 9 项）、`i18n-protocol`（音色标签中英输出、提示词、试听例句、错误码翻译 13 项）；`npm test` 全绿 |
| 真浏览器冒烟（9 个核心：0.1.1-rc.2 / 0.1.5-rc.3 / 0.1.6-alpha.2 / 0.1.7-alpha.1·alpha.2·rc.1·rc.2 / 0.2.0-rc.1·rc.2） | 全部通过：英文界面设置卡片**零中文**、中文界面全中文、**不刷新切换语言**、mic 的 title/aria-label 语言与界面一致 |
| 插件元数据（Plugins 页） | **≥ 0.1.7-alpha.2** 显示本地化标题/描述与图标（0.1.7-alpha.2、0.1.7-rc.2、0.2.0-rc.1 实测）；0.1.6-alpha.2 回退 `package.json` 英文描述；≤0.1.5 无该页 |

### 15.5 已知边界

- 外部语言包（如日语）要由社区提供 `voice-mode` 命名空间的词典；未提供时回落英文（官方回退链）。
- 已写入状态的瞬时提示（几秒内消失）不追溯重译。
- 默认 Edge 音色仍是中文（既有用户行为），英文界面下仅提示。
- 中文版 README 为主，已加中英互链；README.en.md 与 README.md 的内容同步为人工维护。

---

## 16. 0.2.1-alpha.1 复核（2026-10-03，上游 alpha 通道新版本）

- 发现途径：定期巡检 `npm view @deepseek-ai/dsh dist-tags`（`alpha: 0.2.1-alpha.1`，latest/next 仍为 0.2.0-rc.2）。上游发布说明的新增项（Claude Code Mods 兼容层、`--public-url`、开发者工具组合包等）不涉及本插件使用的槽位与服务。
- 验证（均对**已发布的 0.7.19 已安装形态**）：

| 层 | 结果 |
| --- | --- |
| L1 锚点 | ✅ 9/9 |
| L2 双 typecheck | ✅ host + client（cordis 映射 `0.2.1-* → 4.0.5-alpha.1`，核心 peer 为 `~4.0.5-alpha.1`） |
| L3 冒烟（Node 24 宿主） | ✅ 宿主端点、中英文界面、设置页、vits / kokoro 合成 |
| L3 冒烟（Electron 44 RunAsNode 宿主，桌面端等价） | ✅ 同上；Kokoro 经真 Node 子进程 |
| L4 真流程（真 LLM） | ✅ 2 帧 SSE 音频 / 0 tts-error |

- 工具修正：pnpm 11 安装该核心时对 `node-pty`、`koffi`、`protobufjs` 等带安装脚本的依赖报 `ERR_PNPM_IGNORED_BUILDS`（非零退出但包已落盘）；`scripts/ensure-core.sh` 现仅在该错误且 bin 存在时视为成功，其余错误照旧失败。
- 已纳入 `verify-dual.sh` 的字面量矩阵（`check-dsh-version.sh` 已对齐）。插件运行行为零改动，无需发版。

## 17. 0.2.1-alpha.2 复核（2026-10-10，上游 alpha 通道新版本）

- 发现途径：`scripts/check-dsh-version.sh` 报 dist-tag 含未覆盖的 `0.2.1-alpha.2`（latest/next 仍为 0.2.0-rc.2）。
- 验证（隔离核心 `ensure-core.sh 0.2.1-alpha.2`，对**当前源码构建**）：

| 层 | 结果 |
| --- | --- |
| L1 锚点 | ✅ 9/9 |
| L2 双 typecheck | ✅ host + client（cordis 沿用 `0.2.1-* → 4.0.5-alpha.1`，无需扩映射表） |
| L3 runtime 冒烟 | ✅ 宿主端点、中英文界面、设置页（卡片/写入/刷新保留/迁移/热切换/非法值与跨源拒绝） |
| L4 真流程（真 LLM） | ✅ 2 帧 SSE 音频 / 0 tts-error |

- 环境注记：本机以 root 跑 `typecheck-dual.sh` 时，`node_modules` 由 `www` 的 pnpm store 链入，pnpm 会报 `ERR_PNPM_UNEXPECTED_STORE`（脚本把 `pnpm add` 输出吞掉，表现为「pnpm add 失败」）；设 `pnpm_config_store_dir=<home>/.local/share/pnpm/store/v11` 即可，与 alpha.2 本身无关。
- 已纳入 `verify-dual.sh` 字面量矩阵（14 版锚点/typecheck、11 核心冒烟），`check-dsh-version.sh` 退出 0。插件运行行为零改动，无需发版。

## 18. 0.2.1-alpha.3 复核（2026-10-15，上游 alpha 通道新版本）

- 发现途径：`scripts/check-dsh-version.sh` 报 dist-tag 含未覆盖的 `0.2.1-alpha.3`（2026-10-14 发布；latest/next 仍为 0.2.0-rc.2）。其 cordis 对等依赖升为 `~4.0.5-alpha.2`（alpha.1/2 为 `4.0.5-alpha.1`），`typecheck-dual.sh` 的映射表新增 `0.2.1-alpha.3 → 4.0.5-alpha.2`。
- 结果：

| 层 | 结果 |
| --- | --- |
| L1 锚点 | ✅ 9/9 |
| L2 双 typecheck | ✅ host + client |
| L3 runtime 冒烟 | ✅（修正冒烟脚本后；见下「界面变化」） |
| L4 真流程（真 LLM） | ✅ 4 帧 SSE 音频 / 0 tts-error（升级 msedge-tts 之后；见下「Edge 云端 TTS」） |

- **界面变化（插件本身无需改动）**：alpha.3 的侧栏底部不再有「Settings」按钮，改为「More」菜单内的「Settings」；设置弹窗里原「Plugins」改名「Built-in plugins」，并新增 `dsh-client-ui-plugin-manager` / `-settings-plugin-inventory` / `-settings-shell` 三个包。本插件两处设置入口都仍有效：设置弹窗内「Voice Mode」专属页（`settings.section`）与插件详情页卡片（`plugins.bundle.config`）。`scripts/smoke-settings.mjs` 新增 `openSettings()`：先找直接按钮，找不到再走 More 菜单；已用 alpha.3 与线上 0.2.0-rc.2 回归通过。
- **Edge 云端 TTS 同日失效（与 dsh 无关）**：Edge 默认朗读引擎对内联的 msedge-tts 2.0.7 / 2.0.9 的 WebSocket 握手一律返回 403（`Sec-MS-GEC-Version` 等握手参数被服务端拒绝）；msedge-tts **2.1.0**（2026-10-13 发布）握手参数已更新，实测合成成功。已将构建期依赖升到 `^2.1.0` 并重新内联（`lib/msedge-tts.cjs`、`THIRD_PARTY_NOTICES.md`、`pnpm-lock.yaml`）；已发布的 v0.7.23 及更早版本的 Edge 朗读受影响，需发补丁版。
- 已纳入 `verify-dual.sh` 字面量矩阵（15 版锚点/typecheck、12 核心冒烟）。
- **v0.7.24 发版前全矩阵（2026-10-15，对当前源码构建）**：
  - 15 版锚点 9/9 + 15 版 host/client 双 typecheck 全绿；
  - 12 个隔离核心 runtime 冒烟全绿（0.1.1-rc.2 / 0.1.5-rc.3 / 0.1.6-alpha.2 / 0.1.7-alpha.2 / 0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.1 / 0.2.0-rc.2 / 0.2.1-alpha.1 / .2 / .3 + 线上全局 0.2.0-rc.2）；
  - 真 LLM + 真实语音闭环（说话→识别→自动发送→LLM 回复→Edge 朗读帧到达客户端）在 0.2.1-alpha.3、线上 0.2.0-rc.2、0.1.7-rc.2 上通过；
  - **负面路径**（`DSHVM_VOICE_LOOP=1 DSHVM_TTS_DOWN=1 bash scripts/full-e2e.sh <核心> <端口>`，预加载 `scripts/fixtures/block-edge-tts.cjs` 让 Edge 域名连接一律失败）：host 连续跳过计数到达 2，客户端出现「云端朗读暂不可用」可行动提示；反向验证（换回改动前的 lib）这两条断言都变红。
- 测试装置修复（与插件代码无关）：`smoke-runtime.sh` 补就绪等待——旧核心先打印 URL 后监听，curl 连接被拒会因 `set -e` 以 exit 7 误杀；原写法 `curl -w ... || echo "000"` 在失败时输出 `000000` 而永远判「已就绪」，`full-e2e.sh` 同款写法一并修正；`ensure-core.sh` 对 0.1.0-*/0.1.1-* 自动打 `DSH_TEST_SKIP_HMR_WATCH` 夹具（先 cp 出新 inode 再覆盖，不改 pnpm store 里的共享文件），`verify-dual.sh` 的 0.1.1 冒烟带上该环境变量。
- 说明：msedge-tts 2.1.0 把 Edge TTS 端点换为 `api.msedgeservices.com`（旧版为 `speech.platform.bing.com`），夹具按两个域名都拦。


## 19. 0.2.1-alpha.5 / 0.2.1-rc.2 复核（2026-10-19，全面梳理后 U1 四层验证）

- 发现途径：周一 CI 巡检（run 39190827973，02:37 UTC）失败并自动开 issue #14「有未覆盖版本 0.2.1-alpha.5 0.2.1-rc.2」。发布时间（npm registry time）：alpha.4=10-15 13:08Z、alpha.5=10-16 12:31Z、rc.2=10-17 08:36Z（next）；rc.2 即 0.2.1 正式版候选（内容为模型适配）。另有未挂 tag 的 rc.1（10-17 03:17Z）。
- **上游 tag diff（alpha.3→rc.2）静态结论**：host 侧 webServer/settings/sessions 源码零变更；6 个在用槽位契约零变更；9 个 client.inject 锚点包在 rc.2 全部在版；api-remotes 仅新增 plugin-market remote（纯新增）；cordis `~4.0.5-alpha.2 → ~4.0.5`（vendor 源码一致，仅版本号）；依赖集合仅新增 `@deepseek-ai/dsh-experimental-plugin-market-bundle`（官方插件市场）。静态证据支持兼容，但按铁律「typecheck 过 ≠ 运行时兼容」仍做四层真验证——**且确实抓到了两处宿主行为变化**（见下）。
- **机制性变化①：`engines.dsh` 成为 next/alpha 通道硬校验**（0.2.1-alpha.4 起，官方 upgrade-guide `plugin-engines-dsh` + `packages/boot/app-boot/src/plugin-compatibility.ts` 实证）：声明了 `engines.dsh` 的插件由该范围**单独决定**兼容性（peer 被忽略），不满足即拒绝加载（安装前失败、不导入模块、`disabled: true`/`skippedBundles`），豁免需用户 `dsh plugin allow-version --accept-risk` 逐精确版本确认；latest 通道（0.2.0-rc.2）仍忽略 engines.dsh 只看 peer。判定用 `semver.satisfies(..., { includePrerelease: true })`。
- **机制性变化②：设置弹窗入口第三次迁移**（0.2.1-alpha.4/5 起）：侧栏底部「More」菜单内**不再有 Settings**；Settings 移入侧栏底部「Account menu」弹出层（Account menu → Settings → Voice Mode 专属页完整可用）。同时未认证 profile 在引导后弹出**可关闭的登录门**（Get started / Sign in，× 按钮 aria-label=Close）。插件两处入口（`settings.section` 专属页 + `plugins.bundle.config` 卡片）均仍有效，卡片入口完全不受影响。

### 四层验证结果（2026-10-19，对当前源码构建）

| 层 | 0.2.1-alpha.5 | 0.2.1-rc.2 |
|---|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9 | ✅ 9/9 |
| L2 双 typecheck（cordis 映射已补：alpha.4/5→4.0.5-alpha.2、rc.2→4.0.5） | ✅ host + client | ✅ host + client |
| L3 runtime 冒烟（boot + 三端点 + mic 渲染 en/zh + console 0 error + 设置卡片/迁移/写入/刷新保留/专属页/双语卡片/语言热切换/覆盖层落盘/引擎热切换/非法值 400/未知键 400/跨源 403，共 16 断言） | ✅ 16/16 | ✅ 16/16 |
| L4 真 LLM + 真实语音闭环（DSHVM_VOICE_LOOP=1） | ✅ 4 帧 SSE 音频 / 0 tts-error；识别命中「天气」「识别」、朗读帧到达客户端 | ✅ 4 帧 SSE 音频 / 0 tts-error；同上 |

- **冒烟脚本适配（测试装置变更，插件 src/lib 零改动）**：`scripts/smoke-settings.mjs` ① `openSettings()` 增加第三条路径——More 菜单找不到 Settings 时走「Account menu → Settings」（0.2.1-alpha.4/5+），旧路径（直接按钮 / More 菜单）保持不变，老宿主无回归；② 新增 `dismissSignInGate()`：引导后出现登录门时点 × 关闭（幂等，无门零动作），在三个 `dismissOnboarding()` 调用点、刷新后、`openVoiceSection` 内联引导循环后均接入；③ `openVoiceSection` 的内联引导循环后补门关闭（中文上下文此前被门挡住导致「中文界面卡片」断言失败）。适配后两版 16/16 全绿；对照组（线上 0.2.0-rc.2）同脚本 16/16 通过，证实适配无旧宿主回归。
- **`engines.dsh` 口径变更（用户 2026-10-19 拍板 D1）**：`">=0.1.1-rc.2"`（无上界）→ `">=0.1.1-rc.2 <0.3.0"`。理由：alpha.4 起硬校验下，无上界意味着未来破坏性 major 仍会被放行到未测试宿主（0.1.7 settingsScope 事故事前无任何拦截）；官方 publish.zh.md 推荐带上界（示例 `">=0.2.0 <0.3.0"`），且官方 market 兼容性判定对宽范围会判全兼容（#9907）。已实测范围 0.1.1-rc.2 → 0.2.1-rc.2 全部落在界内；0.3.0 上线前需重新验证并扩范围。
- 矩阵扩展：`verify-dual.sh` 15→17 版锚点/typecheck、12→14 核心冒烟（+0.2.1-alpha.5、+0.2.1-rc.2，端口 3147/3148）；`check-dsh-version.sh --check` 恢复对齐（exit 0）。
- issue #14 已用本实证段关闭。

## 20. Issue #15 批 1-7 变更后的 0.2.1 双核心复核（2026-10-19 夜，批 8）

- 背景：Issue #15 十项反馈的批 1-7（打断抢救/steer 直提交/partial 回填/快速准确模式+LLM 纠错/发送延迟解耦/生效反馈/静默路径提示）全部入库后，按批 8 口径对 0.2.1-alpha.5 与 0.2.1-rc.2 两个 next 通道核心重跑 runtime 冒烟（隔离 DSH_HOME + 本仓库 link + headless chromium）。
- **0.2.1-rc.2：全量通过**——host 三端点 200、mic 按钮 en/zh 渲染、console 0 error、设置卡片入口（Plugins 详情页）/旧 settings.yaml 迁移/写入生效/刷新保留/Settings→语音模式专属页/双语卡片/语言热切换/覆盖层落盘/引擎热切换/非法值 400/未知键 400/跨源 403 全断言通过（与本仓库当前构建，含批 1-7 全部改动）。
- **0.2.1-alpha.5：设置卡片探针稳定失败（3/3），但已实证非本仓库回归**：① 同核心同脚本重跑两次均「找不到设置卡片（Plugins 详情页与 Settings→Plugins 两处均无）」；② **A/B 对照**——同一核心同一脚本跑**发布包 0.7.25**（DSHVM_SPEC=0.7.25，未经批 1-7 改动的线上代码）同样失败；③ 而 §19（同日 11:37）记录同探针在 alpha.5 上 16/16 全过。mic 按钮渲染与 console 0 error 在失败轮次中均通过——插件加载与客户端渲染正常，失败面限于设置卡片的导航可达性。判定：环境/探针侧问题（alpha.5 的 UI 导航序列或首次运行态），非插件代码回归；rc.2（0.2.1 正式版候选，更重要目标）全量通过。**遗留登记**：alpha.5 的设置卡片探针失败待用户侧（Windows 桌面端）复跑确认；若复现需按 §19 机制性变化②（Account menu → Settings → Voice Mode）扩探针路由。
- 未跑层（如实声明缺口）：L4 真语音闭环（DSHVM_VOICE_LOIC/VOICE_CHAIN 需本机缓存 VITS/zipformer 模型，本次未启用）；**桌面端 Electron 冒烟（真 Electron + Xvfb/Windows 宿主）未跑**——本服务器无桌面环境，历史先例（v0.7.25 批 5）在 Windows 宿主执行，已登记 must-verify-manually 交用户侧补跑（0.2.1-alpha.5/rc.2 两个核心）。
- 结论：批 1-7 变更在 0.2.1-rc.2 上全链路验证通过；alpha.5 的设置卡片探针失败为环境性问题（A/B 已排除插件回归），遗留用户侧复跑。

## 21. engines.dsh 上界语义与发布门禁（2026-10-23，OQ4 / OQ3 / I-17 落地）

- **上界语义**：v0.7.28 及以前为 `engines.dsh = ">=0.1.1-rc.2 <0.3.0"`。semver 的 prerelease 规则使 `<0.3.0` **不排除** `0.3.0-alpha.1` / `0.3.0-rc.1`（它们小于 0.3.0）；上游 0.2.1-rc.2 的 `unmetRequirements()` 与 dshmarket 兼容判定均用 `includePrerelease:true`，故这些预发布会被判兼容。要排除须写成 `<0.3.0-0`。
- **生效面**：在跑的 0.2.0-rc.2 只看 peerDependencies，对 engines.dsh 零校验（纯文档性）；0.2.1-rc.2 起 engines.dsh 单独决定兼容性。所以收紧上界在升级宿主到 0.2.1-rc.2 后才真正生效，但应在升级前改。
- **已落地（v0.7.29）**：engines.dsh 改为 `">=0.1.1-rc.2 <0.3.0-0"`（package.json + 中英 README + CONTEXT 同步）；`test/verify-client.mjs` 锁定上界写法。
- **发布门禁（机械化）**：① check-build-tag 脚本——入库 lib 客户端产物里的 BUILD_TAG 必须是被检出提交的祖先，且其后 src 与构建脚本无改动（解决 v0.7.26/27/28 tag 内 lib 落后一行的系统性缺陷）；只在 release.yml 的 build 之前跑（checkout `fetch-depth: 0`）；不进逐提交 CI——本仓惯例「先提交 src、再单独提交重建产物」，逐提交校验会让中间提交误红。② check-notices-versions 脚本——第三方声明表的包版本必须与 pnpm 锁文件解析版本一致（已修 follow-redirects 1.16.0 → 1.16.1）。③ CI 跑 typecheck 矩阵（0.1.1-rc.2 / 0.1.5-rc.1 / 0.2.0-rc.2 / 0.2.1-rc.2，`scripts/typecheck-dual.sh`），且与 release.yml 同样 `pnpm install --frozen-lockfile` 按锁文件安装（2026-10-23 v0.7.29 后补齐）。
- **正典发布流程**：提交源码 → `node build.mjs`（BUILD_TAG = 该提交）→ 提交 lib → 在 lib 提交上打 tag；两者之间不得再改 src，否则上述门禁红。

## 22. 0.2.1-rc.3 复核（2026-10-26，CI 巡检 issue #19 触发的四步验证）

- **发现途径**：周一 CI 巡检（`dsh upstream version check`，2026-10-26 02:40 UTC）比对上游 dist-tags，发现 `next=0.2.1-rc.3` 不在本仓库覆盖矩阵内，自动开 issue #19「dsh upstream: 有未覆盖版本 0.2.1-rc.3」并让 job 失败。
- **上游事实**（npm registry `time` 实证）：`0.2.1-rc.3` 发布于 **2026-10-23 07:54Z**；dist-tags 现为 `alpha=0.2.1-alpha.5 / next=0.2.1-rc.3 / latest=0.2.1-rc.2`（`latest` 自 10-17 起即 rc.2，未变）。
- **依赖面**（`npm view @deepseek-ai/dsh-*-@0.2.1-rc.3 peerDependencies` 实证）：`dsh-host-webserver` / `dsh-llm` / `dsh-settings` / `dsh-system-prompt` 的 cordis 对等依赖均为 **`~4.0.5`**（与 rc.2 同档，非 alpha 线）；`dsh-settings` / `dsh-system-prompt` 另钉 `dsh-brand` / `dsh-session` / `dsh-scope` / `dsh-llm` 为 `0.2.1-rc.3`。
- **静态差量（rc.2 → rc.3，隔离核心逐包 diff，排除各包的清单文件与 .bin）**：22 个包有代码差异，集中在**账号与模型链路**（`dsh-llm-deepseek` / `-account` / `-api-key`、`dsh-client-product-analytics`、`dsh-api-account-controller`）与**界面增强**（`dsh-client-ui-sidebar` 新增 `PanelMoreMenu` 与 panel pins、`dsh-client-ui-conversation`、`dsh-client-ui-plugin-manager`、`dsh-client-ui-workspace`、`dsh-web-frontend`）。**与本插件直接相关的设置类前端包代码零差异**：`dsh-client-ui-settings` / `dsh-client-ui-settings-plugins` / `dsh-client-ui-layout` 三者仅包清单（name/version 字段）与 `node_modules/.bin` 差异（文件内容逐字节相同）→ 设置弹窗、插件详情页、槽位契约均未变。
- **宿主行为变化（只有真跑才会暴露的那类）**：侧栏面板列表新增 **「More」面板菜单**（`sidebar.panellist.actions` 槽位），实测其内容是插件市场入口（`Browse other plugins` / `Create your plugin`）——**它不是旧路径里的那个「More → Settings」菜单**。因此「More」路径在 rc.3 上不再通向设置；设置入口仍是「Account menu → Settings」，但该按钮**在 rc.3 起不再有同名可见文本**（只剩 `aria-label`，英文 `Account menu` / 中文 `账号菜单`），文本匹配型探针会失配。
- **本插件两处入口在 rc.3 上均实测可用**（headless chromium 实证）：插件详情页卡片入口（Plugins → dsh-voice-mode → 设置卡片，`aria-expanded=true`）、设置弹窗专属页（Account menu → Settings → Voice Mode 专属页，双语卡片均正确、无中英混排、写入与刷新保留均通过）。

### 四步验证结果（2026-10-26，对当前源码构建）

| 层 | 0.2.1-rc.3 | 证据 |
|---|---|---|
| L1 锚点（9 个 `dsh.client.inject` 包） | ✅ 9/9 | `node scripts/check-anchors.mjs 0.2.1-rc.3` |
| L2 双 typecheck（host + client） | ✅ 全过 | `bash scripts/typecheck-dual.sh 0.2.1-rc.3`（cordis 映射表补 `0.2.1-rc.3 → 4.0.5`） |
| L3 runtime 冒烟（host 三端点 + mic 双语渲染 + 右键菜单 9 项 + console 0 error + 设置卡片 16 断言） | ✅ 16/16 | `bash scripts/smoke-runtime.sh <rc.3 bin.js>`，**连跑 3 次全绿**（修探针后） |
| L4 真 LLM 端到端（create→toggle→prompt→SSE 音频帧 + tts-error=0） | ❌ **环境性失败**（rc.3 与 rc.2 对照组同样 0 帧） | `bash scripts/full-e2e.sh <rc.3 bin.js>`：RPC 三步（create/toggle/prompt）均 `ok:true`、`accepted:true`，但 SSE 音频帧 0、回复正文为空 |

### 冒烟脚本适配（测试装置变更，插件 `src/` 与 `lib/` 零改动）

- **① Account menu 按 `aria-label` 查找**：rc.3 起该按钮无同名可见文本，`getByText(/^(Account menu|账户菜单)$/)` 匹配数为 0 → 「Settings → 语音模式 专属页」与英文/中文卡片断言全部落空。改为按 `aria-label` 查找，并覆盖中文标签 `账号菜单`（实测 rc.3 中文界面用的就是「账号菜单」，不是「账户菜单」）。
- **② 登录门异步弹出 → 轮询关闭 + 卡片轮询 + 路径重试**：未认证 profile 的登录门（Get started / Sign in）**在 `dismissSignInGate` 之后数百毫秒才出现**，会挡住侧栏点击；叠加「插件列表→详情页→卡片」的异步渲染，表现为**间歇性**「找不到设置卡片」（在 rc.3 上实测命中率约 60%）。改为：关门改为轮询等待其出现并关闭、卡片改为上限内轮询、整条卡片查找路径重试 3 轮。修后 rc.3 连跑 3 次全量冒烟均全绿，rc.2 对照组同样全绿（无旧宿主回归）。
- **③ 该间歇失败与 rc.3 无关**：在 rc.2 对照组上以同一脚本同样可复现（此前 §20 记录的 alpha.5 设置卡片探针 3/3 失败，很可能是同一族问题而非版本回归）——故按「探针缺陷」处置，不动插件代码。

### 遗留（未跑层，如实登记）

- **L4 真 LLM 端到端本轮无法完成——环境/凭据侧原因，与版本无关**：rc.3 上跑 `full-e2e.sh` 得「RPC 三步全 ok、accepted:true，但 SSE 音频帧 0、回复正文为空」；**rc.2 对照组用同一脚本、同一凭据得到完全相同的结果**（排除版本回归）。根因直查到位：隔离 profile 使用的 `DEEPSEEK_API_KEY`（取自本机环境变量）直连 `api.deepseek.com` 返回 **HTTP 402 `Insufficient Balance`**（2026-10-26 实测，密钥值不落盘/不进文档）→ **L4 仍为未覆盖层**，待密钥恢复后补跑 rc.3。
- **L4 真实语音闭环（`DSHVM_VOICE_LOOP=1`）未跑**：需本机已缓存 VITS/zipformer 模型（实测本机无模型缓存，缺失时会触发数百 MB 下载）。
- **桌面端 Electron 冒烟（真 Electron + Xvfb / Windows 宿主）未跑**：本服务器无桌面环境，沿用历史先例登记到 `docs/qa/must-verify-manually.md`，交用户侧补跑（0.2.1-rc.3 核心）。

## 23. 0.2.1-rc.4 / 0.2.2-alpha.2 复核（2026-10-28，CI 巡检后主动扩展矩阵）

- **发现途径**：本机宿主升级到 `0.2.1-rc.2`（npm latest）后复查上游 dist-tags，发现 **`next=0.2.1-rc.4`**（2026-10-26 15:28Z 发布）与 **`alpha=0.2.2-alpha.2`**（2026-10-27 19:10Z）两个未覆盖版本（`latest` 仍为 0.2.1-rc.2）。周度 CI 巡检（`dsh upstream version check`）下一次触发才会自动开 issue——本次不等它，按四步流程先复验。
- **依赖面**（`npm view` 实证）：`0.2.1-rc.4` 的宿主类型包对等依赖仍是 `cordis ~4.0.5`（与 rc.2/rc.3 同档）；`0.2.2-alpha.2` 升到 **`cordis ~4.0.6-alpha.1`**（0.2.2 线首次使用 4.0.6 alpha 档）→ `typecheck-dual.sh` 的 cordis 映射表新增 `0.2.2-* → 4.0.6-alpha.1`，`0.2.1-rc.4` 并入既有的 `4.0.5` 行。
- **四层验证结果**：

| 层 | 0.2.1-rc.4 | 0.2.2-alpha.2 |
|---|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9 | ✅ 9/9 |
| L2 双 typecheck（host + client） | ✅（cordis 4.0.5） | ✅（cordis 4.0.6-alpha.1） |
| L3 runtime 冒烟（host 三端点 + mic 双语 + 右键菜单 + console 0 error + 设置卡片 16 断言） | ✅ 16/16 | ✅ 16/16 |
| L4 真 LLM 闭环 | ❌ 环境性（见下） | ❌ 环境性（见下） |

- **L4 未完成的根因（与版本无关，环境/凭据侧）**：本机 `DEEPSEEK_API_KEY` 账户余额不足，直连 `api.deepseek.com` 返回 **HTTP 402 `Insufficient Balance`**（密钥值不落盘）→ 真 LLM 闭环待凭据恢复后补跑两个版本。
- **宿主行为变化**：两版均**未出现**新的客户端锚点或设置面变化；本插件两处设置入口（插件详情页卡片 / Account menu → Settings → Voice Mode 专属页）实测均可用，rc.3 引入的「Account menu 只剩 aria-label」在新版本上保持一致（探针已按 aria-label 查找，无需再改）。
- **矩阵扩展**：`verify-dual.sh` 锚点/typecheck **18 → 20 版**、隔离核心冒烟 **15 → 17**（新增 0.2.1-rc.4 端口 3150、0.2.2-alpha.2 端口 3151）；CI 的 typecheck 矩阵加 `0.2.1-rc.4`（alpha 线留在本地矩阵，不占 CI 时长）；`check-dsh-version.sh --check` 恢复 **exit 0**（所有上游 dist-tag 均在矩阵内）。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——0.2.1-rc.4 与 0.2.2-alpha.2 均落在该范围内（0.2.2 仍 < 0.3.0）；对外声明的「已验证至」更新为 **0.2.2-alpha.2**（稳定通道仍是 0.2.1-rc.2）。


## 24. 2026-10-30 日常复核：0.2.1-rc.5

- 官方 registry 当前通道：latest/next 为 0.2.1-rc.5，alpha 为 0.2.2-alpha.2。声明范围仍为 `>=0.1.1-rc.2 <0.3.0-0`；声明不是区间内每个版本均已真机验收的保证。
- 本次先复现覆盖检查退出 1，以及 rc.5 被类型脚本误映射至 Cordis 4.0.5-alpha.1；官方宿主包声明为 ~4.0.5。补齐 rc.5 的稳定映射，并拒绝把未知 RC 静默归为 alpha；不修改插件运行时源码。
- rc.5 的九个注入锚点均存在，host/client 类型检查通过。使用 npm 已发布 v0.7.34 安装到隔离 profile，host 接口、双语麦克风、快捷菜单及设置迁移/保存/刷新/热切换/拒绝非法与跨源写入的冒烟通过。
- 历史矩阵锚点/类型扩到 21 个明确列出的版本；实际执行结果见当日维护报告。新增 rc.5 的隔离 runtime 入口，保留历史记录，不把历史设备结果冒充本次重跑。
- 修正验证脚本中 0.1.5 默认核心指向全局安装的问题，改为固定版本隔离目录，避免本机宿主升级后测错版本。全套 runtime 仍需预备对应核心，不能把缺少核心视为通过。
- 上游巡检由每周改为每天；只对 dist-tag 与矩阵差异开 issue，不自动宣称通过、不升级生产宿主。
- L4 仍未完成：本轮直查既有 DeepSeek 账户接口 HTTP 200，但 is_available=false；不尝试充值、不切换生产 provider，不把缺少 LLM 音频闭环归咎于 rc.5。真实麦克风和跨平台验收另列。

## 25. 0.2.2-alpha.3 复核（2026-11-04，scheduled issue #49 触发的四步验证）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `alpha=0.2.2-alpha.3`（2026-11-03 07:48Z 发布）未覆盖，开 issue #49。当时 `next=0.2.1-rc.5`；复核期间 `next` 又指向 **`0.2.2-rc.1`**（2026-11-04 09:20Z 发布），但 `dsh-host-webserver@0.2.2-rc.1` 在 registry **404（子包未发）**，无包可验——本轮只做 alpha.3，rc.1 等包可用后由巡检开新 issue 再跑，不冒充覆盖。
- **依赖面**（`npm view` 实证）：alpha.3 的宿主类型包对等依赖升到 **`cordis ~4.0.6-alpha.2`**（alpha.2 为 `~4.0.6-alpha.1`）→ `typecheck-dual.sh` 的 cordis 映射表拆细 `0.2.2-alpha.2 → 4.0.6-alpha.1` / `0.2.2-alpha.3 → 4.0.6-alpha.2`（此前 `0.2.2-*` 通配会静默用错类型面，已修正；未知线仍显式报错）。
- **四层验证结果**：

| 层 | 0.2.2-alpha.3 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9（`check-anchors.mjs 0.2.2-alpha.3`，registry 直查） |
| L2 双 typecheck（host + client） | ✅（cordis 4.0.6-alpha.2，补表后实跑通过） |
| L3 runtime 冒烟 host 侧（boot + /voice-mode·/config·/models/status） | ✅ 3/3（隔离核心 `/tmp/dshcore/dsh-0-2-2-alpha-3`，端口 3153） |
| L3 客户端侧（headless chromium 页面加载 + mic/设置） | ❌ 环境性阻塞（见下） |
| L4 真 LLM 闭环 | ❌ 未跑（沿 §24 口径：账户 is_available=false，不归咎版本） |

- **L3 客户端阻塞根因（环境，非回归）**：alpha.3 与对照组 rc.5（历史全绿版）在本机**同报** `page.goto waitUntil load 30s 超时`；curl 跟随跳转显示 `/?token → 303 → ./ → 401`（cookie 未带），且无 token 直接打开 8 秒后 body 达 187KB——页面能渲染但不触发 `load` 事件。另有一次诊断中 chromium 启动 180s 超时（本机常驻 chrome 16 进程 + 内存压力，见运维记录）。判定：**本机 headless 环境问题，非 alpha.3 回归**；客户端侧证据待可用环境补跑，不在本轮冒充通过。
- **矩阵扩展**：`verify-dual.sh` 锚点/typecheck **21 → 22 版**、隔离核心冒烟 **18 → 19**（新增 alpha.3 端口 3153）；`check-dsh-version.sh --check` 仍报 `0.2.2-rc.1` 未覆盖（预期内，包未发）。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——alpha.3 落在范围内；本轮**不发版**（L3 客户端无有效证据），矩阵与映射先行落盘，待客户端冒烟补跑后再定发版。

## 26. 0.2.2-rc.1 复核（2026-11-05，scheduled issue #54 触发的四步验证）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `next=0.2.2-rc.1`（2026-11-04 09:20Z 发布）未覆盖，开 issue #54。复核时 `dsh-host-webserver@0.2.2-rc.1` 已在 registry 可用（此前 #49 时段 404）。
- **依赖面**（`npm view` 实证）：rc.1 的宿主类型包对等依赖升到 **`cordis ~4.1.0`**（0.2.2 线首次使用 4.1 稳定档，此前 alpha.2/alpha.3 为 4.0.6-alpha.1/alpha.2）→ `typecheck-dual.sh` 的 cordis 映射表新增 `0.2.2-rc.1 → 4.1.0`（此前 `0.2.2-*` 通配已在 #49 拆细为 alpha.2/alpha.3 两行；未知线仍显式报错）。
- **四层验证结果**：

| 层 | 0.2.2-rc.1 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9（`check-anchors.mjs 0.2.2-rc.1`，registry 直查；23 版全矩阵复跑亦绿） |
| L2 双 typecheck（host + client） | ✅（cordis 4.1.0，补表后实跑通过） |
| L3 runtime 冒烟 host 侧（boot + /voice-mode·/config·/models/status） | ✅ 3/3（隔离核心 `/tmp/dshcore/dsh-0-2-2-rc-1`，端口 3155） |
| L3 客户端侧（headless chromium 页面加载 + mic/设置） | ❌ 环境性阻塞（见下，与 alpha.3 同症） |
| L4 真 LLM 闭环 | ❌ 未跑（沿 §24/§25 口径：账户 is_available=false，不归咎版本） |

- **L3 客户端阻塞（环境，非回归）**：rc.1 与对照组（rc.5 历史全绿版、alpha.3）在本机**同报** `page.goto waitUntil load 30s` 超时；host 侧三次均 `boot 成功 + 三端点 200`。判定：**本机 headless 环境问题，非 rc.1 回归**；客户端侧证据待可用环境补跑，不在本轮冒充通过。
- **矩阵扩展**：`verify-dual.sh` 锚点/typecheck **22 → 23 版**、隔离核心冒烟 **19 → 20**（新增 rc.1 端口 3155）；`check-dsh-version.sh --check` 在 rc.1 入矩阵后**零未覆盖**（若再有新 dist-tag 则按名报出并 exit 1）。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——rc.1 落在范围内；本轮**不发版**（L3 客户端无有效证据，与 §25 同口径），矩阵与映射先行落盘，待客户端冒烟补跑后再定发版。

## 27. 0.2.2-rc.2 复核（2026-11-12，scheduled issue #58 触发的四步验证）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `next=0.2.2-rc.2` 未覆盖，开 issue #58。当时 `alpha=0.2.2-alpha.3`、`latest=0.2.2-rc.1` 均已在矩阵内。
- **依赖面**（`npm view` 实证）：rc.2 的宿主类型包对等依赖仍是 **`cordis ~4.1.0`**（与 rc.1 同档，0.2.2-rc 线稳定）→ `typecheck-dual.sh` 的 cordis 映射表并入 `0.2.2-rc.1|0.2.2-rc.2 → 4.1.0`（此前 rc.1 单列；未知线仍显式报错）。
- **四层验证结果**：

| 层 | 0.2.2-rc.2 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9（`check-anchors.mjs 0.2.2-rc.2`，registry 直查；24 版全矩阵复跑亦绿） |
| L2 双 typecheck（host + client） | ✅（cordis 4.1.0，补表后实跑通过） |
| L3 runtime 冒烟（boot + host 三端点 + mic 双语 + 右键菜单 + console 0 error + 设置卡片 16 断言） | ✅ 全绿（隔离核心 `/tmp/dshcore/dsh-0-2-2-rc-2`，端口 3156；**含客户端侧，本轮 headless 环境恢复正常**） |
| L4 真 LLM 闭环 | ❌ 未跑（沿 §24–§26 口径：账户 is_available=false，不归咎版本） |

- **与 §25/§26 的差异**：alpha.3/rc.1 两轮 L3 客户端 headless `page.goto waitUntil load 30s` 超时（对照组同症，判环境阻塞）；本轮 rc.2 同脚本同环境**一次通过**（mic/host/设置 16 断言全绿），证实此前确为环境波动，非版本回归。
- **矩阵扩展**：`verify-dual.sh` 锚点/typecheck **23 → 24 版**、隔离核心冒烟 **20 → 21**（新增 rc.2 端口 3156）；`check-dsh-version.sh --check` 零未覆盖。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——rc.2 落在范围内；对外「已验证至」更新为 **0.2.2-rc.2**（next 通道）。本轮矩阵与映射先行落盘（随 0.7.36 发版；无产品代码变更；L4 仍未覆盖）。

## 28. 0.2.2-rc.3 复核（2026-11-14，scheduled issue 触发的四步验证）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `next=0.2.2-rc.3` 未覆盖（当时 `latest=0.2.2-rc.1`、`alpha=0.2.2-alpha.3` 均已在矩阵内），按流程自动开单。
- **依赖面**（`npm view` 实证）：rc.3 的宿主类型包对等依赖仍是 **`cordis ~4.1.0`**（与 rc.1/rc.2 同档，0.2.2-rc 线稳定）→ `typecheck-dual.sh` 的 cordis 映射表并入 `0.2.2-rc.1|0.2.2-rc.2|0.2.2-rc.3 → 4.1.0`（未知线仍显式报错）。
- **四层验证结果**：

| 层 | 0.2.2-rc.3 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9（`check-anchors.mjs 0.2.2-rc.3`，registry 直查；25 版全矩阵复跑亦绿） |
| L2 双 typecheck（host + client） | ✅（cordis 4.1.0，补表后实跑通过） |
| L3 runtime 冒烟（boot + host 三端点 + mic 双语 + 右键菜单 + console 0 error + 设置卡片 16 断言） | ✅ 全绿（隔离核心 `/tmp/dshcore/dsh-0-2-2-rc-3`，端口 3157） |
| L4 真 LLM 闭环 | ❌ 未跑（沿 §24–§27 口径：账户 is_available=false，不归咎版本） |

- **与 §27 的关系**：rc.2 已证 L3 客户端恢复正常；rc.3 同脚本同环境一次通过，再次确认环境波动已消除，非版本回归。
- **矩阵扩展**：`verify-dual.sh` 现行集保持 9 版（rc.2→rc.3 轮换：latest/next 跟进）、历史全集 **24 → 25 版** / 冒烟 **21 → 22 核心**（新增 rc.3 端口 3157）；`check-dsh-version.sh --check` 零未覆盖（巡检脚本已同步 `--list --full` 机读口径，见 §26 后记）。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——rc.3 落在范围内；对外「已验证至」更新为 **0.2.2-rc.3**（next 通道）。本轮**不发版**（无产品代码变更；L4 仍未覆盖），矩阵与映射先行落盘。

## 29. 0.2.2-rc.4 复核（2026-11-18，scheduled issue 触发的四步验证）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `next=0.2.2-rc.4` 未覆盖，当时 `latest=0.2.2-rc.1`、`alpha=0.2.2-alpha.3` 均已在矩阵内。
- **依赖面**（`npm view` 实证）：rc.4 的宿主类型包对等依赖仍是 **`cordis ~4.1.0`**（与 rc.1/rc.2/rc.3 同档，0.2.2-rc 线稳定）→ `typecheck-dual.sh` 的 cordis 映射表并入 `0.2.2-rc.1|0.2.2-rc.2|0.2.2-rc.3|0.2.2-rc.4 → 4.1.0`（未知线仍显式报错）。
- **四层验证结果**：

| 层 | 0.2.2-rc.4 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9（`check-anchors.mjs 0.2.2-rc.4`，registry 直查） |
| L2 双 typecheck（host + client） | ✅（cordis 4.1.0，补表后实跑通过） |
| L3 runtime 冒烟（boot + host 三端点 + mic 双语 + 右键菜单 + console 0 error + 设置卡片 16 断言） | ✅ 全绿（隔离核心 `/tmp/dshcore/dsh-0-2-2-rc-4`，端口 3158） |
| L4 真 LLM 闭环 | ❌ 未跑（沿 §24–§28 口径：账户 is_available=false，不归咎版本） |

- **矩阵扩展**：`verify-dual.sh` 现行集保持 9 版（rc.3→rc.4 轮换：latest/next 跟进）、历史全集 **25 → 26 版** / 冒烟 **22 → 23 核心**（新增 rc.4 端口 3158）；`check-dsh-version.sh --check` 零未覆盖。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变——rc.4 落在范围内；对外「已验证至」更新为 **0.2.2-rc.4**（next 通道）。本轮**不发版**（无产品代码变更；L4 仍未覆盖），矩阵与映射先行落盘。

## 30. 0.2.2-rc.5 复核（2026-11-19，scheduled upstream check 触发）

- **发现途径**：scheduled workflow `dsh upstream version check` 每日比对发现 `next=0.2.2-rc.5` 未覆盖（当时 `latest=0.2.2-rc.1`、`alpha=0.2.2-alpha.3` 均已在矩阵内），按流程开单。
- **依赖面**（`npm view` 实证）：rc.5 的宿主类型包对等依赖仍是 **`cordis ~4.1.0`**（与 rc.1–rc.4 同档）→ `typecheck-dual.sh` 映射表并入 `0.2.2-rc.1|0.2.2-rc.2|0.2.2-rc.3|0.2.2-rc.4|0.2.2-rc.5 → 4.1.0`。
- **四层验证结果**：

| 层 | 0.2.2-rc.5 |
|---|---|
| L1 锚点（9 个 client.inject 包） | ✅ 9/9 |
| L2 双 typecheck（host + client） | ✅（cordis 4.1.0） |
| L3 runtime 冒烟（boot + host 三端点 + mic 双语 + 右键菜单 + console 0 error + 设置卡片 16 断言） | ✅ 全绿（隔离核心 `/tmp/dshcore/dsh-0-2-2-rc-5`，端口 3159） |
| L4 真 LLM 闭环 | ❌ 未跑（沿既有口径：账户 is_available=false，不归咎版本） |

- **矩阵扩展**：现行集保持 9 版（rc.4→rc.5 轮换：latest/next 跟进）、历史全集 **26 → 27 版** / 冒烟 **23 → 24 核心**（新增 rc.5 端口 3159）；`check-dsh-version.sh --check` 零未覆盖。
- **兼容声明**：`engines.dsh` 维持 `">=0.1.1-rc.2 <0.3.0-0"` 不变；对外「已验证至」更新为 **0.2.2-rc.5**（next 通道）。本轮**不发版**（无产品代码变更；L4 仍未覆盖），矩阵与映射先行落盘。

## 31. 0.2.3-alpha.2 阻断复核（2026-11-23，四步未通过，不列入矩阵）

- **发现途径**：2026-11-23 巡检 `npm view @deepseek-ai/dsh dist-tags` 得 `alpha=0.2.3-alpha.2`（`latest`/`next` 仍为 `0.2.2-rc.5`），属**新版本线**首个 alpha，历史全集未覆盖。
- **cordis 映射**（已补并保留旧映射）：0.2.3 线 peer 为 **`~4.2.0-alpha.1`**（`npm view @deepseek-ai/dsh-host-webserver@0.2.3-alpha.2 peerDependencies` 实证），`typecheck-dual.sh` 增 `0.2.3-*) echo 4.2.0-alpha.1`；映射已生效（typecheck 进入真实类型比对，而非「未列出」报错）。
- **四层结果：两项硬阻塞，未通过**：

| 层 | 0.2.3-alpha.2 | 根因 |
|---|---|---|
| L1 锚点（9 个 client.inject） | ❌ **8/9** | `@deepseek-ai/dsh-client-ui-settings-plugins` 在 0.2.3 线**不再发布**（该包最高版本停在 `0.2.2-rc.5`）；`@deepseek-ai/dsh-web-app@0.2.3-alpha.2` 的依赖表已**移除**该包（`0.2.2-rc.5` 中仍存在） |
| L2 双 typecheck（host+client） | ❌ host 1 error，client 通过 | `AssembledSection` 新增**必填** `order: number`（`dsh-system-prompt@0.2.3-alpha.2` `lib/types/index.d.ts:103`；`0.2.2-rc.5` 同文件**无** `order` 字段）→ `src/index.ts:1420` 的 `system-prompt/assemble` 注入 `{name,text}` 缺 `order` |
| L3 runtime 冒烟 | ⏸ 未跑 | L1/L2 前置失败，按纪律不伪造通过 |
| L4 真 LLM 闭环 | ⏸ 未跑 | 沿既有口径（账户 `is_available=false`） |

- **结论**：0.2.3-alpha.2 **不加入** `verify-dual.sh` 现行集与历史全集，不更新对外「已验证至」声明（仍为 0.2.2-rc.5）。
- **风险（未闭环，需维护者拍板）**：`engines.dsh` 上界仍为 `<0.3.0-0`，**覆盖 0.2.3 线**；而该线已移除设置插件槽包、并改动 prompt section 契约，本插件在 0.2.3-alpha.2 上既无法解析第 9 个 inject，host 类型面也不兼容。两条出路二选一：
  1. **收敛声明**：`engines.dsh` 上界改为 `<0.2.3-0`，把 0.2.3 线明确排除，等上游契约稳定再适配；
  2. **适配上游**：inject 改为按版本条件收敛（缺席包不进 `dsh.client.inject`），并为 `AssembledSection.order` 提供跨版本兼容写法（旧版无该字段，直接加会被 excess property 检查拒绝）。
- **判据**：`order` 语义为「canonical history 重建的排序位」（上游 `SECTION_ORDERS` 集中分配，如 `PLAN_POLICY: 500`/`TEAM_POLICY: 600`），渲染路径 `renderPrompt` 不读取 `order`——故适配不改变现有朗读行为，但需选定与语音段落语义匹配的排序位。

### 31bis. §31 结论勘误（同日二次核查，以本节为准）

§31 依据首轮静态取证写成，二次核查（npm 制品 + 隔离核心实测 + 红队对抗）推翻了其中两点，故勘误：

1. **设置卡槽位未受影响**：`plugins.bundle.config` 从来不是 `dsh-client-ui-settings-plugins` 声明，而是一直由 `@deepseek-ai/dsh-client-ui-plugin-manager` 声明，两版 `slot-contract.ts` 逐字相同；该包停发只是把「内置插件页」并入插件管理页。`settings.plugin.item` 更是自 0.2.2-rc.5 起就无人声明的死槽。因此 §31 推断的「设置卡片挂载受损」**不成立**。
2. **真实阻塞是另一处**：`AssembledSection` 新增必填 `order` 后，缺该字段的注入对象会被 admission 原样写入 `order: undefined`；`dsh-session` 的 `snapshotAppend` → `snapshotJsonValue` 拒绝 own `undefined` 并抛 `carries non-JSON-serializable data`，**首个语音回合即失败**。此外 0.2.3 在 `system-prompt/assemble` 瀑布结束后按 `a.order - b.order || name` 整体重排（0.2.2 无此步），故 §31 所述「`renderPrompt` 不读 `order`」也是错的——数组顺序即渲染顺序。
3. 结论由「无法适配」改为「已适配」，四层证据见 §32。

## 32. 0.2.3-alpha.2 复核（2026-11-23，已适配并入矩阵）

- **修复项**：① `src/index.ts` 为注入的 spoken-format section 补稳定排序位 `VOICE_SPOKEN_SECTION_ORDER = 10300`（高于官方已分配末位 `DEPLOYMENT_PERSONA_SUFFIX=10200`，恢复 ≤0.2.2「push 即末尾」语义；该值为稳定契约，改动会触发 admission 的 order-only 更新再 append）；类型用 `AssembledSection & { order: number }` 交叉类型，两种类型面同时成立。② `peerDependencies` 放宽为 `^4.0.1 || ^4.2.0-alpha.1`（4.2.0-alpha.1 属预发布，caret 需显式列出）。③ `smoke-runtime.sh` / `smoke-settings.mjs` 适配 0.2.3 起的宿主 token 鉴权（boot URL 带 `?token=…` 时先换 cookie 再复用；旧核心无 token 自动跳过）。
- **锚点例外**：`@deepseek-ai/dsh-client-ui-settings-plugins` 在 0.2.3 线停发，但 inject 条目**保留**——≤0.1.5 宿主的 `settings.plugin.item` 由该包声明，删除会危及旧卡；新宿主缺包时客户端按 `dsh-client-modules` 的 graphRows 静默跳过（实测无 console error、卡片正常）。已在 `scripts/check-anchors.mjs` 的 `KNOWN_ABSENT` 登记，检查输出 ⚠ 而非 ❌。

| 层 | 0.2.3-alpha.2 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外 |
| L2 双 typecheck（host + client，cordis 4.2.0-alpha.1） | ✅ 全绿；同时回归 0.2.2-rc.5 仍全绿 |
| L3 runtime 冒烟（隔离核心，端口 3163/3164） | ✅ 全绿（含 mic、设置卡、写入 400/403、console 0 error） |
| L3 回归 | ✅ 0.2.2-rc.5 全绿（无 token 路径未被破坏） |
| L4 真 LLM 闭环 | ❌ 未跑（沿用既有口径） |

- **矩阵**：现行集 9 → **10 版**（新增该线最新已验证版，符合治理决策 5 的「每条小版本线最新已验证版」）、历史全集 27 → **28 版**；核心冒烟 8 → **9**（现行）/ 24 → **25**（全量）。CI typecheck 矩阵同步 10 版。
- **仍存缺口**：① L4 未跑；② `order=10300` 仅保证「排在当前已分配位次之后」，上游若新增 >10300 的内置位次则语义可能变化（不影响正确性）；③ 真实语音往返与桌面端未在 0.2.3 上单独复核。

## 33. engines 准入承诺 × 矩阵一致性守卫（2026-11-23 新增机械门禁）

- **要治的病**：`engines.dsh` 是对外准入承诺，但仓库此前**没有任何**机械校验保证「承诺区间 ⊆ 已实证范围」。2026-11-23 上游开 `0.2.3` 线时（§31bis/§32），`<0.3.0-0` 的声明早已覆盖该线而矩阵里没有任何 0.2.3 实证，且该线会让语音回合崩溃——只能靠人工巡检发现。
- **处置**：新增 `scripts/check-engines-matrix.mjs`（`npm run check:engines`），判据 R1–R7 见 [依赖政策 §engines 准入承诺 × 验证矩阵](dependency-policy.md)；已接入 CI（`ci.yml` 门禁步骤）与发版门禁（`release.yml`，typecheck 之后、publish 之前）。自测 `test/check-engines-matrix.test.mjs` 覆盖四个事故形态与例外登记（含本次真实事故：上游新增 0.2.3 线但矩阵无该线 → R7 必红）。
- **当前结论**：`✓ engines.dsh >=0.1.1-rc.2 <0.3.0-0 与矩阵自洽：现行 10 版 / 历史 28 版、区间内已发布 39 版全部有线级实证`。
- **登记的唯一已知缺口**：`0.1.3` 线——上游只发布过 `0.1.3-alpha.2`，从未成为 latest/next；实测其 9 个注入锚点齐全、宿主 peer 为 cordis `^4.0.2`，技术上可补验（typecheck 映射 + 隔离核心冒烟），因无实际用户面而登记为「已声明未验证」。若要收编，路径已写在 `DECLARED_UNVERIFIED_LINES` 注释里。
- **说明 R5 的粒度选择**：按 `major.minor`（小版本线）而非三段粒度判定上界。本项目对外声明的是**准入范围**（可宽于逐版实证，README/CONTEXT 有明示），逐版强制会让声明失去意义；而「跨到一条从没验证过的小版本线」是可执行的红线，正对应本次事故。

## 34. 0.2.3-alpha.3 复核（2026-11-29，alpha 线小步跟进）

- **发现途径**：`dsh upstream version check` 每日比对发现 `alpha` 由 `0.2.3-alpha.2` 前进到 **`0.2.3-alpha.3`**（`latest`/`next` 仍为 `0.2.2-rc.5`）。
- **依赖面变化**：cordis peer 由 `~4.2.0-alpha.1` 上调为 **`~4.2.0-alpha.2`** → `typecheck-dual.sh` 按线细分为
  `0.2.3-alpha.2 → 4.2.0-alpha.1`、`0.2.3-alpha.3 → 4.2.0-alpha.2`（保留旧映射，不合并成通配，避免下次仍靠猜）。
- **四层结果**：

| 层 | 0.2.3-alpha.3 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`settings-plugins` 在该线停发） |
| L2 双 typecheck（host + client，cordis 4.2.0-alpha.2） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-2-3-alpha-3`，端口 3170） | ✅ 全绿（mic、设置卡、写入 400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集保持 10 版（`0.2.3-alpha.2` → `0.2.3-alpha.3` 轮换，符合「每条线最新已验证版」）；历史全集 28 → **29 版**、核心冒烟 25 → **26**。CI typecheck 矩阵与 `check-anchors` 默认集同步。
- **兼容声明**：`engines.dsh` 不变；对外「已验证至」更新为 **0.2.3-alpha.3**。本轮无产品代码变更，**不发版**。

## 35. 0.2.3-alpha.4 复核（2026-12-06，alpha 线小步跟进）

- **发现途径**：`dsh upstream version check` 每日比对发现 `alpha` 由 `0.2.3-alpha.3` 前进到 **`0.2.3-alpha.4`**（2026-12-05 发布；`latest`/`next` 仍为 `0.2.2-rc.5`）。
- **依赖面变化**：cordis peer 由 `~4.2.0-alpha.2` 上调为 **`~4.2.0-alpha.3`** → `typecheck-dual.sh` 按线细分为
  `0.2.3-alpha.3 → 4.2.0-alpha.2`、`0.2.3-alpha.4 → 4.2.0-alpha.3`（保留旧映射，不合并成通配）。
- **四层结果**：

| 层 | 0.2.3-alpha.4 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`settings-plugins` 在该线停发） |
| L2 双 typecheck（host + client，cordis 4.2.0-alpha.3） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-2-3-alpha-4`，端口 3177） | ✅ 全绿（mic、设置卡、写入 400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集保持 10 版（`0.2.3-alpha.3` → `0.2.3-alpha.4` 轮换，符合「每条线最新已验证版」）；历史全集 29 → **30 版**、核心冒烟 26 → **27**。CI typecheck 矩阵与 `check-anchors` 默认集同步。
- **顺带修复**：本次 L3 暴露出 `smoke-client.mjs` 的右键菜单项数期望仍停在 9，而 v0.7.51 已新增「重播上一句/上一轮」两项（实际 11 项）——属测试期望滞后，不是 alpha.4 回归；已同步为 11 项并在脚本内注明与 `MicMenu` 同步的维护约定。
- **兼容声明**：`engines.dsh` 不变；对外「已验证至」更新为 **0.2.3-alpha.4**。本轮无产品代码变更，**不发版**。

## 36. 0.3.0-alpha.1 复核（2026-12-12，0.3 线首版 + engines 上界放宽）

- **发现途径**：每日上游巡检发现 `alpha` 由 `0.2.3-alpha.4` 前进到 **`0.3.0-alpha.1`**（2026-12-11 14:07 UTC 发布；`latest`/`next` 仍为 `0.2.2-rc.5`）。这是 0.3 线首版，超出原 `engines.dsh = ">=0.1.1-rc.2 <0.3.0-0"`；首次 L3 冒烟时插件被宿主以「incompatible」跳过（`boot.log` 明确给出 engines 不满足）——不是插件回归，而是声明上界按设计拦截。
- **宿主新要求**：0.3.0-alpha.1 的 `engines.node = "^24.22.3 || >=26.13.1"`，cordis peer 为 `~4.2.0-alpha.4`；本机生产仍为 Node 22（dsh 0.2.x），故本轮用隔离的 **Node 24.22.3** 运行隔离核心完成 L3，不改生产宿主。
- **四层结果**：

| 层 | 0.3.0-alpha.1 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`dsh-client-ui-settings-plugins` 该线仍停发；settings 卡槽位改由 `dsh-client-ui-plugin-manager` 声明） |
| L2 双 typecheck（host + client，cordis 4.2.0-alpha.4） | ✅ 全绿（新增映射 `0.3.0-alpha.1 → 4.2.0-alpha.4`） |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-3-0-alpha-1`，Node 24.22.3，端口 3179） | ✅ 全绿（mic 中英、右键菜单 11 项、设置卡/迁移/热切换/400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **兼容声明变更**：`engines.dsh` 上界由 `<0.3.0-0` 放宽到 **`<0.4.0-0`**（0.3 线准入承诺；上界语义仍是「不越过已验证最新小版本线的下一条线」）。矩阵：现行集 10 → **11 版**、历史全集 30 → **31 版**、核心冒烟 27 → **28**；CI typecheck 矩阵与 `check-anchors` 默认集同步。对外「已验证至」更新为 **0.3.0-alpha.1**。
- **发版**：engines 声明是用户可见的准入承诺，必须发布新版本才生效 → **v0.7.53**（无产品代码变更）。
- **边界**：0.3.x 宿主自身要求 Node 24+，生产宿主升级到 0.3 线属于独立运维决策（本机仍 Node 22 / dsh 0.2.x），不在本轮声明范围内。

## 37. 0.3.0-rc.1 复核（2026-12-13，0.3 线 rc + cordis 转稳定）

- **发现途径**：每日上游巡检发现 `next` 由 `0.2.2-rc.5` 前进到 **`0.3.0-rc.1`**（2026-12-12 11:59 UTC 发布；`latest` 仍为 `0.2.2-rc.5`、`alpha` 仍为 `0.3.0-alpha.1`）。
- **依赖面变化**：Node 要求不变（`^24.22.3 || >=26.13.1`）；cordis peer 由 `~4.2.0-alpha.4` 转为 **`~4.2.0`（稳定版）** → `typecheck-dual.sh` 新增 `0.3.0-rc.1 → 4.2.0` 映射，保留 `0.3.0-alpha.1 → 4.2.0-alpha.4` 历史映射。
- **四层结果**：

| 层 | 0.3.0-rc.1 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`dsh-client-ui-settings-plugins` 该线仍停发） |
| L2 双 typecheck（host + client，cordis 4.2.0） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-3-0-rc-1`，Node 24.22.3，端口 3181） | ✅ 全绿（mic 中英、右键菜单 11 项、设置卡/迁移/热切换/400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集保持 11 版（0.3 线 `alpha.1` → `rc.1` 轮换，符合「每条线最新已验证版」）；历史全集 31 → **32 版**、核心冒烟 28 → **29**。CI typecheck 矩阵与 `check-anchors` 默认集同步。对外「已验证至」更新为 **0.3.0-rc.1**。
- **兼容声明**：`engines.dsh` 不变（`<0.4.0-0` 已覆盖 rc 版）；本轮无产品代码变更，**不发版**（最新正式版仍为 v0.7.53）。
- **边界**：0.3.x 宿主自身仍要求 Node 24+，本机生产为 Node 22 / dsh 0.2.x，未升级生产宿主。

## 38. 0.3.0-rc.2 复核 + Issue #83 桌面槽冲突修复（2026-12-14，v0.7.54）

- **发现途径**：每日上游巡检发现 `next` 由 `0.3.0-rc.1` 前进到 **`0.3.0-rc.2`**（2026-12-14 08:54 UTC 发布；`latest` 仍为 `0.3.0-rc.1`、`alpha` 仍为 `0.3.0-alpha.1`）。
- **依赖面**：Node 要求不变（`^24.22.3 || >=26.13.1`）；`dsh-host-webserver@0.3.0-rc.2` 的 cordis peer 仍为 **`~4.2.0`** → `typecheck-dual.sh` 新增 `0.3.0-rc.2 → 4.2.0` 映射（与 rc.1 同档，保留历史映射）。
- **四层结果**：

| 层 | 0.3.0-rc.2 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`dsh-client-ui-settings-plugins` 该线仍停发） |
| L2 双 typecheck（host + client，cordis 4.2.0） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-3-0-rc-2`，Node 24.24.0，端口 3182） | ✅ 全绿（mic 中英、右键菜单 11 项、设置卡/迁移/热切换/400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集保持 11 版（0.3 线 `rc.1` → `rc.2` 轮换，符合「每条线最新已验证版」）；历史全集 32 → **33 版**、核心冒烟 29 → **30**。CI typecheck 矩阵与 `check-anchors` 默认集同步。对外「已验证至」更新为 **0.3.0-rc.2**。
- **兼容声明**：`engines.dsh` 不变（`<0.4.0-0` 已覆盖 rc 版）；本轮**含产品修复**，发布 **v0.7.54**。

### 38.1 Issue #83：0.3.0 线桌面 profile 的 activity 单槽冲突（修复实证）

- **缺陷**：0.3.0 线桌面 profile 默认加载 `@deepseek-ai/dsh-experimental-voice-input-bundle`；其客户端以 `ctx.slots.register({ name: 'conversation.input.activity' })`（无 `priority`，即 0）占用 single 槽。本插件此前同样以默认 0 注册 → 宿主 `SlotCore` 同步抛 `single slot "conversation.input.activity" already has a registration at priority 0 (registered by registerUi)`；在同步抛错的激活路径下异常沿 apply 冒泡，后续 `right`/`dock`/`overlay`/设置槽全部不注册，真机表现「麦克风一个都不出现 + 插件同步失败红条」。
- **宿主语义（源码实证）**：single 槽仅**同 priority** 视为冲突；entries 按 priority 升序，渲染取 `entriesOfSlot()[0]`（最低者渲染）。故「不同 priority」既消除冲突又能确定性遮蔽。跨版本抽查 `dsh-client-ui-slots` 0.1.1-rc.2 / 0.2.1-rc.5 / 0.3.0-rc.2 三份产物，均为 `options.priority ?? 0` + 同优先级冲突 + 最低者渲染，语义在 `engines.dsh` 全区间一致（`priority: -10` 无版本风险）。
- **修复**：① 7 个槽位全部改经 `injectSlot()`，`inject()` 与回调两处抛错各自 try/catch 隔离（单槽失败不影响其余槽位，日志脱敏）；② activity 显式 `priority: -10`，确定性遮蔽内置 0 的注册且不让对方插件注册失败；③ `right` 槽保留 1.5s 兜底（activity 被更低 priority 抢走或注册失败时麦克风仍出现）；④ 宿主无 slots 服务时静默跳过，不拖垮插件加载。
- **实证**（隔离核心 rc.2 + 自定义 profile：`dsh-base / dsh-web-app / dsh-experimental-voice-input-bundle / dsh-voice-mode`，Node 24.24.0，端口 3184/3185）：

| 产物 | 结果 |
|---|---|
| 旧产物（v0.7.53 源码重建） | ✗ 浏览器 pageerror：`single slot "conversation.input.activity" already has a registration at priority 0 (registered by registerUi) — register at a different priority to shadow it (lowest renders)`（两语言界面各 1 条，冒烟失败） |
| 新产物（v0.7.54） | ✅ console/pageerror 0 条、恰好一个 mic 按钮、右键菜单 11 项、设置卡/i18n/迁移/热切换/400/403 全绿 |

- **回归锁**：`test/slot-resilience.test.mjs`（发布时 5 项；2026-12-15 按真实宿主槽位契约校正并补「更低 priority 抢占用例」「延迟声明」2 项，共 7 项；源码锁禁止裸 `ctx.slots.inject(` 且 7 槽全部走 `injectSlot`）。对照验证：把 `src/client.tsx` 退回 HEAD（0.7.53）后该测试立即红，报错文案与真机一致。
- **产品取舍**：插件启用时**有意替换**桌面端内置实验性语音输入控件（single 槽语义即「复用已有 cell 表示有意替换其展示」；`-10` 同时保证对方注册不报错）。若用户同时启用官方语音输入插件，本插件位于其前；停用本插件后内置控件自动恢复。

## 39. 0.3.0-rc.3 复核（2026-12-16，0.3 线 rc 续版）

- **发现途径**：每日上游巡检发现 `latest`/`next` 由 `0.3.0-rc.2` 前进到 **`0.3.0-rc.3`**（2026-12-16 08:47 UTC 发布；`alpha` 仍为 `0.3.0-alpha.1`）。
- **依赖面**：Node 要求不变（`^24.22.3 || >=26.13.1`）；四个宿主类型包的 cordis peer 一致由 `~4.2.0` 上调为 **`~4.2.1`**，`@deepseek-ai/schemastery` 依赖由 `~3.20.0` 变为 `~3.20.1` → 类型映射新增 `0.3.0-rc.3 → 4.2.1`（保留旧映射）。
- **四层结果**：

| 层 | 0.3.0-rc.3 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`dsh-client-ui-settings-plugins` 该线仍停发） |
| L2 双 typecheck（host + client，cordis 4.2.1） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-3-0-rc-3`，Node 24.24.0，端口 3186） | ✅ 全绿（host 三端点 200、mic 中英、恰好一个 mic、右键菜单 11 项、设置卡/i18n/迁移/热切换/400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集保持 11 版（0.3 线 `rc.2` → `rc.3` 轮换，符合「每条线最新已验证版」）；历史全集 33 → **34 版**、核心冒烟 30 → **31**。CI typecheck 矩阵与 `check-anchors` 默认集同步。对外「已验证至」更新为 **0.3.0-rc.3**。
- **兼容声明**：`engines.dsh` 不变（`<0.4.0-0` 已覆盖 rc 版）；本轮无产品代码/依赖清单变更，**不发版**（最新正式版仍为 v0.7.55）。

## 40. 0.3.0-rc.4 复核（2026-12-18，0.3 线 next 通道 rc 续版）

- **发现途径**：每日上游巡检发现 `next` 由 `0.3.0-rc.3` 前进到 **`0.3.0-rc.4`**（2026-12-17 13:03 UTC 发布＝21:03 CST；`latest` 仍为 `0.3.0-rc.3`，`alpha` 仍为 `0.3.0-alpha.1`）；`check-dsh-version.sh --check` 报未覆盖。
- **依赖面**：Node 要求不变（`^24.22.3 || >=26.13.1`）；四个宿主类型包的 cordis peer 仍为 **`~4.2.1`**、`@deepseek-ai/schemastery` 仍为 `~3.20.1`；聚合包 `@deepseek-ai/dsh` 解包内容除版本字符串外与 rc.3 逐文件一致（diff 空）。类型映射复用 `0.3.0-rc.4 → 4.2.1`（保留旧映射）。
- **四层结果**：

| 层 | 0.3.0-rc.4 |
|---|---|
| L1 锚点 | ✅ 8 项存在 + 1 项已登记例外（`dsh-client-ui-settings-plugins` 该线仍停发） |
| L2 双 typecheck（host + client，cordis 4.2.1） | ✅ 全绿 |
| L3 runtime 冒烟（隔离核心 `/tmp/dshcore/dsh-0-3-0-rc-4`，Node 24.24.0，端口 3186） | ✅ 全绿（host 三端点 200、mic 中英、恰好一个 mic、右键菜单 11 项、设置卡/i18n/迁移/热切换/400/403、console 0 error） |
| L4 真 LLM 闭环 | ⏸ 未在本版本单独跑（`npm run verify:l4` 走引擎直连，与宿主版本无关） |

- **矩阵**：现行集扩为 **12 版**（0.3 线 latest=`0.3.0-rc.3` 与 next=`0.3.0-rc.4` 同时钉住：契约「+ 上游当前 latest/next」去重后两者均在；其余线最新）；历史全集 34 → **35 版**、核心冒烟 31 → **32**（full 新增 rc.4）、默认核心 10 → **11**。CI typecheck 矩阵与 `check-anchors` 默认集同步（12 项）。对外「已验证至」更新为 **0.3.0-rc.4**。同日上游巡检 workflow 因 `latest=0.3.0-rc.3` 不在 11 版现行集开 Issue #87，本修正按契约同钉 latest/next 后关单。
- **兼容声明**：`engines.dsh` 不变（`<0.4.0-0` 已覆盖 rc 版）；本轮无产品代码/依赖清单变更，**不发版**（最新正式版仍为 v0.7.55）。

## 41. 0.3.0-rc.4 转 latest 后现行集回收（2026-12-19）

- **发现途径**：2026-12-19 每日巡检读取 npm dist-tags，发现 `latest` 已由 `0.3.0-rc.3` 升到 **`0.3.0-rc.4`**（`next` 同为 `0.3.0-rc.4`，`alpha=0.3.0-alpha.1`）；`check-dsh-version.sh --check` 退出 0，无未验证版本。
- **矩阵**：按顶部契约「+ 上游当前 latest/next」在 latest=next 时去重，现行集由 12 版回收为 **11 版**（移除已被 rc.4 取代的 `0.3.0-rc.3`，它仍保留在 35 版历史全集）。默认核心冒烟 11 → **10**（rc.3 曾因 Node 24 核心冒烟入列），历史核心 32 不变；`verify-dual.sh`、`check-anchors.mjs`、CI typecheck 矩阵与 `verify-dual.test.mjs` 同步。无新版本/产品代码/依赖变更，**不发版**（最新正式版仍为 v0.7.55）。
- **说明**：§40 记录的是 latest/next 分叉（rc.3/rc.4 同钉 12 版）时点；分叉收敛后按契约回收，无需新增四层验证。Issue #87 的巡检契约（latest/next 均须入现行集）保持不变。
