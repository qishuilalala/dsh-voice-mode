# Issue #95 后续复核：图片附件存在时偶发未自动插入

基线：主线 `872f9bd`（v0.7.65）；首轮修复随 **v0.7.67** 发布（提交 `fd7c67d` / `8ffaed3` / `f3b9c67`）。但第二轮对抗复审确认 v0.7.67 仍有两个 Blocker，当前候选 **v0.7.68** 改用宿主实时输入快照闭环（见文末第 8 节；第 7 节关于“两条路均已解决”的结论已被第 8 节取代）。复核对象为 [Issue #95](https://github.com/qishuilalala/dsh-voice-mode/issues/95) 在 2026-12-29 新增的 Windows 实测回复。

> 环境来自报告者：Windows 11 Build 26300、DSH 0.4.0-rc.1 官方 Windows Desktop、dsh-voice-mode 0.7.64、带图片附件时第一次未自动插入并出现找回区，点“重新填入草稿”成功；未改动设置或重启，第二次同场景自动插入成功。
>
> 边界：本机无法运行 Windows 官方桌面端，也没有调取报告者机器日志；因此以下先把可由源码/真实宿主确认的事实与假设分开，再按“任何可达的未插入路径都消除或收窄”修复，而不是要求报告者先提供诊断。

## 结论摘要

报告者的**结论方向**（看 `attachmentsChanged` 与 `insertText`）合理，但其中三处具体推断不成立：

1. **“附件换了又换回也会判为变化”不成立**：代码比较的是“开口时快照 vs 定稿时附件”，不是变化历史；真实插件测试中 A→B→A 可正常插入。
2. **“React 渲染周期让 `captureInsertion()` 的 `draftRev` 过期，应重新 capture 重试”不成立**：`insertFinal()` 在同一同步调用栈内完成 `captureInsertion()` 与 `insertText()`；宿主 `insertText` 用的也是同一个 `this.rev`，React 渲染无法插入两次调用之间。附件增删/剪枝也不改 `draftRev`。
3. **“找回按钮成功说明 setDraft 好、insertText 坏”不成立**：有引用/附件时，找回按钮同样走 `writeFinal → insertFinal → insertText`，并不走 `setDraft`。它只证明重试那一刻 insertText 可成功（或直接绕过了附件变化守卫）。

修复前可达两个分支：

- **A. 附件变化守卫**（`attachmentsChanged` 或已有找回暂存）：定稿时不尝试插入，直接进找回区；点找回按钮绕开守卫后成功。若第一次说话期间才添加/更换附件，这是设计内行为；若是快照陈旧，属于缺陷。
- **B. 宿主插入被拒**（`editingLocked` 或宿主 `insertText` 返回 false）：瞬时被拒；等到点找回按钮时锁已解除，所以重试成功。若锁持续存在，重试会失败（本机探针已确认），与报告者“100% 成功”不符，因此它只能是瞬时状态。

**v0.7.67 首轮修复策略（已被第 8 节修订）**：A 路不再把“附件变化”当成拒绝插入的理由——定稿仍写入草稿，只取消本轮自动发送并提示；同时清理后台/once/idle 未清掉的开口附件快照。B 路曾对 `insertFinal` 增加同一同步栈内“重新 capture 再试一次”的窄兜底；该重试在 v0.7.68 已移除，改由宿主实时快照与带版本的单次插入约束保证。这样不需要区分报告者当时是 A 还是 B。

## 1. 界定问题（McKinsey 第 1 步）

**问题陈述**：在 Windows 官方桌面端、有图片附件的输入框里，语音定稿未自动进入编辑器，进入找回区；随后点找回可插入，第二次同场景自动插入成功。

**已观测**：

- 首败：未自动插入，找回区出现“重新填入草稿/复制/丢弃”，点击“重新填入草稿”后文字进入草稿，引用与附件保留；
- 次成：同样有图片缩略图，无需干预自动插入；
- 用户自述两次之间未改设置、未重启、未换会话；
- 宿主为 `@deepseek-ai/dsh-client-ui-conversation@0.4.0-rc.1`，插件为 v0.7.64。

**未观测**：失败瞬间的 `attachmentsChanged`、`phaseRef`、宿主 `insertText` 返回值、`draftRev`、语言/模式、失败前是否有前一轮语音或提交、图片是在开口前还是开口中挂载。这些未知无法从现有证据唯一还原；修复改为同时覆盖所有可达的“未插入”路径，不以此为前提。

## 2. 问题结构化（第 2 步）

从“没有自动插入、出现找回区”倒推，只有以下出口（MECE）：

```text
定稿 onSegment
├─ 已有找回暂存 / 附件集合与开口快照不同          → nextDraft = null → 找回区
├─ 临时尾后才能插入（changedToRich）但原位替换失败 → nextDraft = null → 找回区
├─ writeFinal 返回 null
│  ├─ plugin editingLocked（phase = submitting/adjudicating/sending）
│  ├─ insertFinal 返回 null
│  │  ├─ 宿主无 captureInsertion/insertText
│  │  ├─ insertText 返回 false（宿主 frozen / draftRev 不符 / span 无法映射）
│  │  └─ 任一调用抛异常
│  └─ 无 setDraft 或 setDraft 抛异常（仅无引用/附件的纯文本路径）
└─ 插入成功 → 后续自动发送可能因附件变化而取消，但文字已插入（不会出现“无插入的找回区”）
```

关键 MECE 点：出现“找回区且未插入”与“`stillCurrent` 失败”无关；后者发生在插入之后，只会取消自动发送，不会弹找回区。

## 3. 假设与优先级（第 3 步）

| 编号 | 假设 | 代码/宿主证据 | 检验结果 |
|---|---|---|---|
| H1 | 说话期间附件发生变化，`attachmentsChanged` 为真，跳过插入 | [src/client.tsx:4220-4228](../../plugin/dsh-voice-mode/src/client.tsx#L4220-L4228) | **机制确认，已修复**：附件变化时仍插入草稿，但取消自动发送 |
| H2 | 附件曾经变化、定稿前又换回，也会触发守卫 | 比较的是 `spokenAttachments !== attachmentsRef.current`（终态） | **已证伪**：A→B→A 不触发守卫 |
| H3 | `captureInsertion()` 到 `insertText()` 之间隔了 React 渲染，导致 `draftRev` 过期 | [src/draft-compose.ts:132-139](../../plugin/dsh-voice-mode/src/draft-compose.ts#L132-L139)；宿主 `facade.ts:176-180` | **已证伪**：两次调用同步相邻、同一 `this.rev`；附件增删/prune 不推进 `rev` |
| H4 | 找回按钮走 `setDraft`，所以证明 `insertText` 路径有问题 | [src/client.tsx:5387-5393](../../plugin/dsh-voice-mode/src/client.tsx#L5387-L5393)；[src/client.tsx:3260-3264](../../plugin/dsh-voice-mode/src/client.tsx#L3260-L3264) | **已证伪**：保护态找回走 `writeFinal → insertFinal → insertText` |
| H5 | 宿主 phase 瞬时冻结（submitting/sending/adjudicating），`insertText` 返回 false | 宿主 `facade.ts:97-99,176-180` | **机制确认**；瞬时冻结可解释“首败后手动重试成功”，本次触发不明 |
| H6 | 空草稿 + 图片附件时宿主插入映射失败（结构性） | 真实 `SessionInputShell` 探针；升级后的 `test/host-input.mjs` 回归 | **已证伪**：空草稿 + `attachmentIds=['photo']` 插入成功 |
| H7 | 会话里已有找回暂存，后续定稿继续被强制进找回区 | [src/client.tsx:4226](../../plugin/dsh-voice-mode/src/client.tsx#L4226) | **机制确认**；若首败前有旧暂存则解释得通，现有回复未说明 |
| H8 | 临时转写先上屏，随后才加引用/附件，`changedToRich` 分支原位替换失败 | [src/client.tsx:4228-4234](../../plugin/dsh-voice-mode/src/client.tsx#L4228-L4234) | **分支机制确认**；报告未说明临时转写是否已上屏，不能确认 |

## 4. 分析验证（第 4 步）

### 4.1 宿主契约与同步性

真实宿主 `@deepseek-ai/dsh-client-ui-conversation@0.4.0-rc.1` 中：

- `captureInsertion(): () => ({ ...this.caretSpan(), draftRev: this.rev })`；
- `insertText(text, span): if (frozen(this.snapshot.phase) || this.disposed) return false; if (span.draftRev !== this.rev) return false; return this.draftEditor.insertAsyncText(span, text)`（`facade.ts:176-180`）。
- `this.rev` 只在编辑器内容投影变化时 `+= 1`（`facade.ts:239-246`）；仅移动选区、React 重渲染不会增加 `rev`。
- 插件 `insertFinal` 中两行紧邻，无 `await`、无 Promise、无事件派发；JavaScript 单线程下不存在 React 渲染插到两行之间导致 `span.draftRev` 过期的窗口。
- 本机真实宿主探针额外确认：`setDraft`、`addAttachments`、`removeAttachment`、`pruneAttachments` 后 `captureInsertion().draftRev` 均为同一值（1）。因此“附件刷新/上传完成会推进 rev”也不成立。

### 4.2 直接用真实宿主输入层复现

在真实 `SessionInputShell`（0.4.0-rc.1）+ Lexical 环境：

- 空草稿 + `attachmentIds=['photo']`：`captureInsertion()` 返回 `{start:0,end:0,draftRev:0}`，`insertText('定稿', {start:0,end:0,draftRev:0})` 返回 true，草稿变为“定稿”，附件仍在。
- 草稿“前文” + 引用 + 图片附件：插入“定稿”成功，引用数保持 1、附件 ID 保持 `['photo']`。

这两组覆盖了报告者“只有图片、无正文”的边界，未发现结构性映射失败。对应的空草稿场景已加入真实宿主输入检查（`test/host-input.mjs`）。

### 4.3 插件路径探针（模拟宿主 actions）

本次额外运行一次性探针（行为与现有测试台一致，未写入仓库），结果：

- 基线：附件 A 在开口前已存在，定稿后插入成功，未进找回区；
- 中途 A→B→A：定稿最终与开口快照相同，插入成功（H2 证伪）；
- 旧暂存存在：新定稿直接进找回区（H7 机制）；
- phase=`submitting`（瞬态）：定稿进找回区；phase 恢复 plain 后点“重新填入草稿”成功；
- phase=`sending`（持续）：找回按钮点击后再次失败并提示“未能插入”（与报告者“100% 成功”矛盾，故不是持续锁）；
- 附件 A→B（不换回）：修复前按设计进找回区；修复后定稿写入草稿、保留新附件、取消自动发送（H1 关闭）。

### 4.4 真实宿主空草稿探针的边界

空草稿 + 附件测试使用的是 `addAttachments()` 直接注入 ID，不等同于真实 UI 的拖拽/粘贴图片上传链路；但宿主图片上传只更新 `fileUploads` 状态，不改 `draftAttachments` ID 列表（`service.ts` 的 `beginFileUpload`/`finish` 路径），`attachmentIds` 本身是稳定的。因此“上传完成导致附件字符串变化”没有源码支持。

## 5. 对抗性复核（第 5 步）

- **反方论点 1：报告者说图片附件一直在，为什么还会 `attachmentsChanged`？** 若确实在开口前已存在且插件快照正常，H1 不应成立。但报告者的描述无法证明图片是在点击麦克风前挂载、上传是否在说话期间完成；也未曾提供 console/phase 数据。因此不能只凭“我看到缩略图”排除 H1。
- **反方论点 2：若手动找回 100% 成功，岂不是 insertText 没问题？** 不成立。找回按钮在有附件时仍调用 insertText；它只说明成功重试时状态可插，或绕过了守卫。它可作为“瞬时锁/守卫”的旁证，但不能区分二者。
- **反方论点 3：A→B→A 不触发不代表“变化过”不会影响，是否应记录变化历史？** 守卫设计目标是防止“旧语音带着新附件自动发出”，终态与开口态相同则附件集合未变；记录历史只会增加误报，不增加安全。维持终态比较。
- **反方论点 4：加一次插入重试不就能提高成功率吗？** 异步盲目重试仍会带来错位写入风险，因此只加“同一同步栈内重新 capture 再试一次”的窄兜底；它不能解决 phase 冻结，但能覆盖同一调用栈内宿主首次返回 false 的瞬时情形，且失败不会产生重复插入（宿主返回 false 等价“未应用”）。跨 tick 的 phase 恢复仍交由找回区，不自动猜。
- **反方论点 5：直接让“附件变了仍插入、但取消自动发送”安全吗？** 这是把“文字进入输入框”和“自动发送发送”解耦。附件变化时文字进入草稿、绝不自动发出，用户能看见并继续编辑；这比只进找回区更符合听写预期。若临时尾已先上屏，先原位替换；无法证明原位置才撤尾并保底进找回区。该策略变更已由 2026-12-30 用户要求“修复而非把问题留给报告者”授权。

## 6. 修复设计（第 6 步）

### 6.1 附件变化不再阻塞写回

`onSegment` 不再把 `attachmentsChanged` 并入“`nextDraft = null`”条件：

- 若临时尾已上屏（`changedToRich`），先尝试 `replaceWrittenTail()` 原位替换定稿；失败才撤掉临时尾并进找回区保底。
- 否则经 `writeFinal()` 走宿主 `insertText`（有引用/附件时）或普通写草稿；图片附件、引用芯片与正文都保留。
- 成功后置 `suppressAutoSend`：本轮**不**继续自动发送，hold/once 的收尾按既有语义退出并保留草稿；仅当 `autoSend` 开启时提示“语音已填入草稿，但识别期间附件发生变化，未自动发送。”
- 已有找回暂存仍维持原来的合并/找回语义，避免把两段未确认文字悄悄拆到不同位置。

### 6.2 清理附件开口快照

`spokenAttachments` 只在“本段仍在说”或“仍有定稿在途”时保留。修正了此前三个漏清路径：

- `listening/wake` 的 0ms 回调中，原先先因隐藏标签页、once 或无本地 on 状态提前返回，导致旧快照留到下一次开口；现在在检查本段状态/在途定稿后先清理，再处理自动发送恢复。
- `idle` 收尾时，若没有在途定稿，清理快照。
- 原有 `onSegment` 正常收尾清理保持不变。

真实宿主证据（`facade.ts`）表明附件增删、prune、上传状态都不改 `draftRev`；因此不能用“rev 已变”解释换图，必须从快照生命周期修正。

### 6.3 同步插入的窄兜底（v0.7.68 已撤销）

v0.7.67 曾在同一同步调用栈内对首次 `insertText` 返回 false 重新 `captureInsertion()` 再试一次。该重试没有宿主侧复现证据（宿主同一调用栈内使用同一个 `this.rev`，首次拒写就是真的被冻结或映射失败），反而扩大了不同调用栈之间状态漂移的假设面；v0.7.68 已恢复为**单次 capture/insert**，每次写入前后改读宿主实时快照确认 phase/结构/版本，失败的定稿保留在找回区。

### 6.4 新增/更新的回归

- `test/voice-writeback.test.mjs`：临时转写后新增附件→原位替换不自动发送；识别期间换图→写入草稿不自动发送；A→B→A 不误判；后台标签页与 idle 收尾后新开口不沿用旧基线。
- `test/host-input.mjs`：真实宿主空草稿+图片附件可插入并发送；原有引用/附件/两者/空定稿/改稿场景保持通过。
- `test/draft-compose.test.mjs`：`insertFinal` 的尾坐标保护与单次写入约束（二试测试已随该兜底移除）。

## 7. 结论与可复验产物（第 7 步）

- **已确认**：宿主 `captureInsertion`/`insertText` 同步同 rev；附件增删不改 rev；空草稿/引图混排在真实宿主可插；找回按钮保护态走 insertText；附件变化/旧暂存/瞬时 phase 锁/尾替换失败是可达的找回出口。
- **已证伪**：React 渲染导致 draftRev 过期的重试假设；A→B→A 误判；找回按钮等于 setDraft 的推论。
- **首轮修复（v0.7.67）**：附件变化时文字仍进入草稿（不自动发送）；后台/once/idle 的旧附件快照清除。**该版仍保留两个 Blocker**：渲染快照无法覆盖未发布的 phase/结构/附件变化，组件内禁发 Map 也不能跨重挂载存活；详见第 8 节。
- **仍保留的边界**：宿主在定稿时持续冻结/编辑器映射失败、已有找回暂存、临时尾被用户改写无法证明原位置时，仍会进入找回区并保留提示；这是有意保留的数据安全边界，不再让用户通过猜测或向报告者要日志来区分根因。
- **仓库变更**：本报告、`src/client.tsx`、`src/draft-compose.ts`、`src/strings.ts` 及上述测试；发布与部署证据回填见 [STATE](../rules/STATE.md)。
- **发布与验证（v0.7.67）**：修复提交 `fd7c67d`，发布提交 `8ffaed3`，lib/tag 提交 `f3b9c67`；npm `latest=0.7.67`、GitHub Release 与发布工作流 `52691599064` 成功；生产重启后宿主/客户端 buildTag 均为 `8ffaed3`，四端点 200，严重日志 0。**该发布状态作为历史保留；公开说明需按第 8 节更正。**

## 8. 第二轮对抗复审与实时输入闭环（v0.7.68 候选）

### 8.1 复审结论（REVISE）

v0.7.67 发布后，独立技术复审以 `b39d09f` 为基线，在真实 DSH 0.4.0-rc.1 输入层与插件源码上重新构造时序，结论为 **REVISE**：

1. **Blocker：整份草稿禁发仍可绕过。** 开口时有图 A，宿主换成 B 但 `draftRev` 不变；React 未刷新时强制定稿，宿主实发文字 + B。定稿后 1200ms 窗口内换图，到点也能发送。首段已正确留稿后，`MicButton` 卸载重挂，下一次强制定稿仍会实发两段 + B——禁发 Map 随组件销毁。
2. **Blocker：整稿写入仍会覆盖未发布的宿主状态。** 临时尾上屏后加引用，React 未刷新时下一拍 partial 用旧 `draftRef` 整稿 `setDraft`，把引用数从 1 写回 0；加引用后连续两条定稿，首条 `insertText` 保住引用，第二条仍拿旧 `draftRef` 覆盖掉首条与引用；phase 进入 `sending` 但 `rev` 不变时，迟到定稿仍能 `setDraft` 写入已冻结/即将清空的草稿并丢失。
3. **Important：** 手动发送后守卫可能继续禁发下一稿（组件首次看到的是已清空草稿，`seen` 仍为 false）；once 空尾撤尾失败提前 return 导致不收麦；hold 中间强制空尾可走 300ms 旧退出定时器，末段仍在途就停麦；唤醒命中原有计时器未在真实开段时立即暂停；纯文本临时尾被用户改写后，定稿与找回都可能追加成“临时半句 + 定稿”。
4. **Minor：** 第 6.3 节的同栈二试与测试已在源码移除，文档必须同步（已在本节修订）。

### 8.2 根因：渲染快照不是输入状态真源

`useInput`/`draftRef` 是 React 渲染时刻的副本；`draftRev` 只随编辑器内容投影变化。以下变化**不推进 `draftRev`**，因此“rev 没变”不能证明输入未变：

- 附件增删/替换/剪枝（宿主设施在附件存储层，不触碰编辑器 rev）；
- 手动发送把 phase 置为 `submitting`/`sending`（编辑器可能保持同一 rev，随后成功清空）；
- 引用/芯片/命令 claim 的添加（可能先于下一次 React 渲染到达）；
- 输入框在不同 `MicButton` 实例之间重挂载（组件内 ref/Map 全部重置，宿主草稿仍在）。

在这种状态下，任何“先读渲染 refs，再 `setDraft` 整稿，或用组件内 Map 记禁发”的方案都存在 TOCTOU 窗口。v0.7.67 的同步二试只是在错误的状态副本上多试一次，无法消除窗口，故撤销。

### 8.3 宿主公开的同步读取路径（已核对版本）

- **DSH 0.4.0-rc.1**：`ctx.sessions.scope(sessionId)` 返回会话 Context（`sessions.ts`）；`ctx.conversation.input.for(actx)` 返回会话输入 facade，`facade.state.getSnapshot()` 提供 `draft`、`draftRev`、`phase`、`attachmentIds`、`occurrences`、`claim`（`contract/input.ts`）；槽位 `useInput` 本身也来自该 `shell.state`。`sessions.binding(sessionId).ctx` 同样持有该 Context。
- **DSH 0.3.0-rc.1**：同一 `sessions.scope(id)` 与 `conversation.input.for(actx).state.getSnapshot()` 公开契约存在。
- **DSH 0.1.1-rc.2（声明兼容下界）**：下载 npm 包核对：`@deepseek-ai/dsh-client-runtime` 公开 `ISessions.scope(id)`、`binding(id).ctx`；`@deepseek-ai/dsh-client-ui-conversation` 的 `SessionInput` 公开 `readonly state: SnapshotStore<InputState>` 与 `SessionInputResolver.for(actx)`；`Context.conversation` 服务已声明。该版本 `InputState` 字段为 `imageIds`（而非 `attachmentIds`），phase 枚举为 `plain | adjudicating | claimed | submitting`（无 `sending`）。

因此，**已核实的 0.1.1-rc.2 / 0.3.0-rc.1 / 0.4.0-rc.1 公开契约都提供同步读取入口**；不是只能用渲染快照。插件按宿主实际加载路径优先取会话作用域 `scoped.get('conversation')`（再回退根上下文 `ctx.get('conversation')`/`ctx.conversation`），用 `sessions.scope(sid)` 或 `sessions.binding(sid).ctx` 取会话 Context，字段兼容 `attachmentIds`/`imageIds`。真实 Cordis graph 的注入/隔离域加载路径未在本机独立复跑（动态 runner 对服务直接返回的 Context 有隔离限制）；读不到或字段残缺时走安全降级，而不是渲染快照兜底。

### 8.4 v0.7.68 候选改动（历史；最终范围以 8.20 为准）

> 第十五轮后按架构师建议收窄：本节 3/4 中的 steer 多请求登记、已交付草稿账本与回包空稿解锁已撤回；唤醒词归一化/容错扩展也回到 v0.7.67 基线。当前发布候选见 **8.20**。

1. **实时输入视图（VoiceBus）**：`readLiveInput(sessionId)` 同步读取会话输入快照，归一化 `draft/attachments/occurrences/claim/phase/rev`。`MicButton` 在**每个读写边界**（真实开段、partial、定稿、撤尾/替尾、纠错写回、提交、定时器、重试、steer 判定）先刷新实时视图，写后再次读取完整快照，禁止把新 rev 与旧 draft/结构拼在一起。
2. **整稿写入只走无结构且可编辑的实时状态**：只有实时 phase 不在 `submitting/adjudicating/sending` 且无引用/芯片/附件时才允许纯文本 `setDraft`；否则只走带宿主校验的 `insertText`，失败进找回。整稿在写入函数内部用刚刷新的同一份实时快照重新计算，调用方不得传旧 ref 预算结果（找回按钮同样如此）。partial、撤尾、替尾、纠错写回全部遵循此门；**快照缺失或字段残缺时停用整稿写入和自动提交**，只用宿主校验的 `insertText` 留稿，被拒则保留找回。
3. **会话生命周期禁发守卫与候选追踪**：禁发状态从组件 `Map` 迁到 VoiceBus 的会话草稿生命周期（跨 `MicButton` 重挂载保留），绑定宿主输入 facade 实例与 store 订阅。记录保护写入落地后的实时 revision；守卫从 arm 起订阅同一 store，只有其后的空草稿事件且 `draftRev` 大于守卫 revision（字段齐全）才解除——即使手动发送清空后、下一次查询前又键入了新内容也不会误拦；旧空快照或字段残缺不会误解除。另从候选产生时（自动发送调度、纠错/steer 提交、新定稿、hold 暂存）用 `watchDraftCandidate` 追踪“候选草稿文本 + 原附件集合 + 输入实例”；候选以完整片段（末尾或词边界，前置插入也算）仍在当前草稿中且附件变化就进入禁发，从空稿/换成不含完整候选的新稿/输入实例更换自然脱落，因此可覆盖组件卸载重挂与 RPC 在途窗口，也不会误禁用户已发送后键入或整稿替换的新稿。
4. **统一提交与候选身份校验**：定时器、强制定稿、纠错 RPC 返回、重试、steer 成功清草稿/失败回退都先同步读取 phase/附件/结构/版本，并检查守卫；纯文本与富文本共用含“会话、宿主输入实例 token、revision、附件、草稿基线”的提交快照，避免用户清空并重建**同字新稿**后被旧纠错/steer/定时器覆盖或重复发送。开新段不再擦掉候选 revision；插件只把自己确认的写尾/撤尾记录为自身 revision，用户改写/清空重键不会获得候选身份；纠错写回后用写后的完整快照更新基线。已交付的 steer 原稿在完整快照、同输入实例与 revision 仍匹配时只移除已交付部分，证据不足时留稿并暂停自动提交。另以真实开段序号暂停已经启动的纠错/steer/重试意图；新开口后旧 RPC 返回只交回仍可信的候选恢复，不代发旧稿。
5. **撤尾、临时尾证据与找回只认证明**：`DraftPreview` 记录写入时的输入实例 token 与 revision；只要存在 `preview`（曾上屏临时尾），下一拍 partial 在更新 preview 前必须先证明旧尾仍在原位；证明失败时保留旧证据、停止草稿内预览，让定稿走找回。定稿和找回同样先调用 `tailSpanFor()` 证明原位替换区间；证明失败时保留找回内容和提示，不再把定稿追加到被改写半句后。空段撤尾、弃段、切设置、后台收尾全部走同一 `removeWrittenTail` 证据入口；**任何 revision 变化**（包括用户插入真实引用、一次整稿恢复、清空重建或普通文本后缀）都不再认原位，保留原稿交找回；即使引用节点看起来仍在原位也无法证明前缀由插件持有（8.11 收紧）。删除了 `changedToRich` 特判与纯文本追加兜底，所有临时尾统一处理；纯文本临时尾经 `insertText` 替尾后按写后实时是否受保护分流，普通纯文本仍走纠错/steer/重试。
6. **收尾排空**：once 留稿后空尾撤尾失败不再提前 return，取消发送后仍执行 `maybeExitSuppressed()`/排空检查；hold 已有留稿退出意图时，强制空尾不再启动 300ms 旧退出定时器，统一等 `maybeExitSuppressed()`。
7. **ASR 异常恢复**（首轮延续）：识别异常时恢复 speech/wake/listening 状态并发出 `recognitionFail`，避免永远卡在 `transcribing`。
8. **旧宿主字段与查找路径**：兼容 `imageIds`、无 `sending` 的阶段枚举、`binding(sid).ctx`；按宿主实际使用的会话作用域 `scoped.get('conversation')` 优先查找。

### 8.5 验证

- `test/voice-writeback.test.mjs`：窄范围最终候选 **144 项通过**（此前 148 项含已随交付账本/多请求功能撤回的用例；历史见 8.6–8.19）；覆盖实时写回、窗口换图后重挂、纠错/换图/新段、hold 换图、残缺快照两出口与查询守卫、旧候选不误禁新稿、once 窗口改正文及再次开口/纠错改正文收麦、空段撤尾不删用户替换、纯 `> ` 不冒充引用、同字重建后真实引用也不删字、hold 撤尾失败丢弃候选、纯文本临时尾后的纠错/steer/重试分流、单飞 steer 在途与重挂、换实例不迁移旧候选、纠错写回基线恢复、晚于空段返回的纠错恢复、once 改稿撤回/关闭自动发送/说话期间放弃、空定稿回调收麦与唤醒词保持、残缺快照空稿订阅恢复发送、整稿替换误归属（`educational`/`bobcat`/`café`/`查看README`）、无 `insertText` 老宿主恢复回退等。
- `test/host-input.mjs`：真实 DSH 0.4.0-rc.1 输入层 **17 个场景通过**（含 `partial-live-quote`、`double-final-live`、`stale-render`、`stale-render-no-tail`、`attachment-guard`、`window-attachment-guard`、`partial-evidence`、`window-remount-guard`、`partial-pure-steer`；0.3.0-rc.1 由复审另行跑 17/17）。
- `draft-compose`、`correct-cycle-behavior`、`steer-submit-behavior`、`steer-submit`、`llm-correct` 等聚焦回归通过；双端 TypeScript 检查通过。
- 默认全量测试 **128 个文件全部通过**（`npm test` 退出 0，构建 `lib` 后复跑）；`verify-client` 42 项、`caption-a11y` 23 项通过。

### 8.6 仍未收口的边界（不宣称已解决）

- **真实 Windows 桌面端/麦克风未复核**：上述均为源码、真实宿主输入层（0.4.0-rc.1）与合成 ASR 时序验证，不能替代 Windows 真机与真实口音/底噪环境。
- **真实宿主拒绝写入的情况仍走找回**：phase 确实冻结、宿主 `insertText` 校验拒绝、引用芯片坐标无法证明、用户改写了临时尾、宿主没有 `insertText` 时，插件都不猜位置，保留找回与复制入口。
- **极旧/受限宿主字段差异**：已兼容 `imageIds`、`binding.ctx` 与阶段枚举差异；若宿主服务尚未就绪/被隔离导致实时视图读不到或字段残缺，停用整稿写入与自动提交，仅用宿主校验的 `insertText` 留稿或交找回，自动发送交用户手动确认（安全降级，不承诺与实时路径同等的便利性）。真实 Cordis graph 接线需在真机/隔离冒烟中继续核对。
- **公开说明更正**：Issue #95 下 2026-12-30 的 v0.7.67 回复中“两条路均已解决”的判断不完整；最终发布 v0.7.68 后应以本轮证据更正，不再要求报告者补日志或验证方案。

### 8.7 第三轮复审的剩余问题与本候选修订

第三轮复审确认实时读取后的“同 rev 当次强制定稿、重挂载守卫、未渲染引用后的 partial/连续定稿、sending 中迟到定稿”已通过，但仍发现并复现了以下边界，本候选已修正并纳入上述回归：

1. **1200ms 窗口换图后下一段错发**：待提交候选原未绑定附件集合，窗口换图只丢弃候选、未把整份草稿记入会话守卫；现候选带附件身份，到点或新开口发现换图即记守卫并取消发送，once 留稿按排空收麦。
2. **找回按旧 ref 预算整稿导致覆盖未渲染新正文**：整稿计算已移入 `writeFinal` 内部，基于同一次刷新后的实时快照重新 compose；快照不可用时停用整稿。
3. **旧 RPC 覆盖/清除/发送同字新稿**：纯文本提交补齐会话/宿主输入实例/revision/附件身份；纠错、steer、定时器和重试均在返回时校验；开段序号让旧纠错/steer 意图暂停并交回候选恢复，不代发、不清新稿。
4. **手动发送后立即键入导致守卫误拦**：守卫现在订阅宿主输入 store，消费真实的空稿事件；旧版查询时清理仍保留为无订阅宿主的兜底。
5. **下一拍 partial 覆盖临时尾失效证据**：更新 preview 前先证明旧尾，失败则停止草稿内预览、保留旧证据供找回。
6. **已启动的纠错/steer 在开段后返回**：以开段序号暂停旧意图，失败回退前校验；成功也不清理新开段后的草稿。
7. **发布声明提前**：CHANGELOG 候选已回到 `[Unreleased]`，README 维持已发布的 v0.7.67 声明；发布时再由发布流程统一切换版本。
8. **未使用的直接清守卫入口**：已删除公开 `clearDraftAutoSendGuard`，订阅/查询清理与 dispose 使用内部清理函数。

候选当前验证（第五轮修订后）：`voice-writeback` 148 项、真实宿主 17 场景；默认全量 128 个测试文件见 8.5；双端 typecheck 通过。**最终是否可发布仍待复审结论；本节不宣称已获得 ACCEPT。**

### 8.8 第四轮复审的反例与本候选修订（仍在收口）

第四轮复审确认了实时读取、空稿订阅、旧稿找回合并、已建立守卫的重挂载与纠错重试基线，但仍以真实 0.4.0-rc.1 / 0.3.0-rc.1 输入层复现了 5 个 Blocker、3 个 Important 与 1 个 Minor；本候选按下列方式修订，并补齐对应回归（8.5 所列）：

1. **同字新稿被空段恢复误发**：开新段不再清除候选 revision；只有插件确认的写尾/撤尾才通过自身 revision 记录推进候选身份。`pauseSubmissionCandidate` 在暂停纠错/steer 候选时校验 revision 来自身份或插件自身写入；`heldDraft` 同样携带会话/输入实例/revision/附件身份并随插件写尾同步。若用户先重建草稿、再发出新 partial，写尾前会比对候选/自身 revision 并把在途候选或 hold 暂存标为失效，插件写尾不能把用户新稿洗成旧候选。自动发送、纠错、steer 失败、hold 的同字重建场景已加入身份校验回归；是否还有误恢复由复审探针继续验证。
2. **附件守卫的生命周期空窗**：VoiceBus 增加独立的候选追踪（`watchDraftCandidate`）：候选产生即记录草稿文本、原附件与输入实例，订阅宿主 store 并在每次守卫查询时评估；候选仍在当前草稿中（含被前置插入文字包围）且附件变化即禁发，草稿被清空/换成不含候选的新稿或输入实例更换则自然脱落。自动发送调度、纠错/steer 提交开始、onSegment 新定稿与 hold 暂存都会建立追踪；暂停候选保留原附件基线。由此覆盖 1200ms 窗口内卸载重挂、纯文本纠错后换图再开段、hold 留存后换图与下一段/末段空。
3. **实时快照残缺时仍能发稿/清稿/解除守卫**：steer 返回的 `unchanged()` 先要求完整实时刷新，失败即不清空、不回退队列；纠错/steer 失败回退走统一实时校验。显式守卫查询只有在快照明确含字符串 `draft`、数字 `draftRev`、空草稿且版本前进时才清除；缺字段不当作空稿。无完整快照时停用整稿与自动提交的既有降级保持。
4. **空段撤尾删除用户文字/重建同字尾被替换**：`DraftPreview` 绑定输入实例 token 与写入 revision；`liveTailSpanFor` 统一供下一拍 partial、定稿、找回、空段/弃段/切设置/后台收尾使用。revision 变化即不再认原位（8.11 后不再保留任何结构例外）；用户替换半句、清空重建同字草稿、普通追加文本、纯 `> ` 或真实引用节点都不再被当作前缀仍属插件的证据，空段撤尾保留用户文字，找回也不替换重建尾字。
5. **steer 已交付旧稿随下一段重发**：新增 `settleDeliveredSteer`：开新段后收到 `delivered=true`，只有在完整快照、同输入实例、期望 revision、无结构/附件且草稿仍是已交付原稿时才移除该原稿；旧稿被新段合并成更长草稿时无法只核销旧部分，就留稿并进入同一会话禁发以暂停自动提交，避免同一内容被下一段再次自动发出。
6. **纯文本临时尾替尾后绕过纠错/steer/重试（Important）**：`replaceWrittenTail` 后按写后实时草稿是否受保护决定提交快照；纯文本转换为字符串提交，纠错、steer 直达与重试重新生效，受保护才保留 `InsertedDraft`。已补纯文本临时尾的纠错、steer 与首次提交失败重试回归。
7. **旧候选误禁用户新稿（Important）**：待提交候选在补守卫前先验证 revision 与候选文本归属，用户已发送旧稿并键入的新稿不会因附件变化被当成旧候选保护；VoiceBus 候选追踪仅在候选仍在当前草稿中时生效。订阅空稿测试不再在键入前主动查询，确保确实由存储订阅解除守卫。
8. **once 窗口改正文后不收麦（Important）**：定时器在 `stillCurrent` 失败（含用户编辑、无完整快照）时按一次模式/按住松手标记排空并经 `maybeExitSuppressed` 收麦，不再停在 active。
9. **Minor 与声明**：无 `insertText` 老宿主在冻结解除后的手动找回增加与自动回填相同的“证据成立且纯文本才整稿替换”回退；CHANGELOG 继续保留 `[Unreleased]`，README 与包版本仍为 v0.7.67，findings 8.4/8.7 的完成性表述按本轮反例收窄，不再宣称旧稿恢复/换图保护已无空窗。

**当前仍未宣告收口**：上述修订尚待新一轮独立复审，不因测试变绿提前给出 ACCEPT 或发布；实际 Cordis graph 安装链路与 Windows 真机仍是未复核边界。

### 8.9 第五轮复审的反例与本候选修订（仍在收口）

第五轮复审在真实 0.4.0-rc.1 / 0.3.0-rc.1 输入层上确认了同字重建后再写临时尾、正常 hold 撤尾、纯文本替尾后的纠错/steer/重试与无 `insertText` 找回，但仍复现 4 个 Blocker、3 个 Important 与 1 个 Minor，本候选继续修订：

1. **Hold 撤尾失败却推进旧候选 revision**：`onSegment` 空段与 `onState` 收尾在 `removeWrittenTail` 失败时不再调用 `syncHeldDraftRevision`，而是作废 `heldDraft`/`heldDraftIdentity` 并取消自动发送；只有撤尾成功才同步 hold 候选基线。新增“hold 暂存后写临时尾、清空重建同字、末段为空”回归。
2. **换图后旧稿前插入文字解除守卫**：VoiceBus 候选追踪与待提交候选归属从“前缀匹配”改为“候选仍在当前草稿中”，旧稿前被宿主插入文字时仍识别旧候选仍在；已禁发追踪在整段旧稿被清空或换成不含候选的新稿时才脱落。新增“换图后在旧稿前插入文字、下一段强制定稿不发送”回归。
3. **纯文本 `> ` 冒充引用结构**：`liveTailSpanFor` 对 revision 变化不再仅凭 `> ` 文本后缀认可；必须从输入 facade 的 `draftSnapshot.quotes` 找到起点恰在原尾末端的引用，或从 reference occurrence 找到终点芯片。纯文本清空重建的 `base par> typed` 在空段后保留原稿；真实宿主引用插入仍可原位替换（旧宿主无 `draftSnapshot` 时保守交找回）。voice 测试为真实引用场景补 `draftSnapshot` 证据，host 测试的 facade 透出 `draftSnapshot`。**（此结构证据方案已被第七轮“一次整稿恢复引用”反例推翻，8.11 已改为任何 revision 变化都不认原位。）**
4. **steer 与下一次提交重叠/交付后未设守卫**：新增 `steerPendingRef`：旧 steer 未回包期间，onSegment 新定稿进入禁发分支，`submitDraftNow` 也拒绝再次发起 steer/提交。`delivered=true` 时统一走“仅完整未改守卫下清稿；清稿后重新读实时草稿若仍在则补会话守卫；不可清则 `settleDeliveredSteer` 留稿并禁发”，即使同周期改稿成 `old typed`、残缺快照或清稿无效也不让下一段重发旧文。steer 失败恢复改用 `wroteBack ? snapshot : draftSnapshot` 作为已确认写回基线。新增草稿被改写、清稿无效、残缺快照后再定稿、未回包时强制定稿等回归。
5. **Once 两条漏收麦（Important）**：once 模式在 `onState` 空段结束且已真实开过口、无待恢复候选、无在途提交时进入既有排空收麦；纠错 RPC 回包因用户改写/中止而放弃时调用 `noteSubmissionGaveUp`，按 once/按住松手语义排空。新增“once 窗口改正文后再次开口空段”“once 纠错 RPC 期间改正文”回归。
6. **有效候选在多 RPC 时序下静默漏发（Important）**：新增 `resumePausedCandidateIfIdle`：暂停候选后若空段已结束且没有状态回调再排计时，由 RPC 返回拍在 `listening/wake` 且无 tail/无 timer 时自行恢复自动发送调度。steer 失败使用写回基线恢复；空段收尾后才返回的纠错恢复候选并重新排程。新增“纠错写回 fixed 后新段 steer 失败”和“空段收尾后才返回的纠错”回归。
7. **测试对目标分支不敏感（Important）**：重挂用例先显式 `unmount()` 再挂载并断言新引擎；残缺快照 steer 用例增加不换附件变体，避免附件追踪掩盖 `refreshLiveInput` 门槛，另保留换图变体；守卫缺 `draft` 用例先编辑正文使候选追踪脱落，再删除 `draft`，确保该断言只由显式守卫查询决定；订阅空稿用例保持移除键入前主动查询。宿主测试仍覆盖两版本真实输入层（本机 0.4.0-rc.1 17 场景；复审另跑 0.3.0-rc.1 17 场景）。
8. **Minor 与声明**：无 `insertText` 老宿主找回回退已补；CHANGELOG `[Unreleased]` 比较链接从 v0.7.67 起算，README、包版本、STATE 仍指向已发布的 v0.7.67；findings 8.8 的完成性断言已按“已覆盖/待复审”收窄。无订阅宿主的两次查询之间清空并同字重建缺少空稿事件，属于兼容退化路径：有 store 订阅的已声明宿主按事件解除，fallback 只能按保守归属处理，未承诺同等判定。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量测试与双端 typecheck 结果见 8.5 与发布前复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.10 第六轮复审的反例与本候选修订（仍在收口）

第六轮复审确认第五轮全部时序已通过，四项测试突变也被对应回归抓住，但仍复现 3 个 Blocker、4 个 Important 与 1 个 Minor；本候选继续修订：

1. **真实引用与同字重建组合仍删字（Blocker）**：`liveTailSpanFor` 对 revision 变化现在同时要求“结构证据”（`draftSnapshot.quotes` 在原尾末端，或 occurrence 终点芯片）且 `revision === written.rev + 1`。清空重建同字（+2 或 +3）后再插入真实引用不再认原位，空段保留 `base par> reference `；一次结构插入（+1）仍可原位替换。**（该“+1 结构插入”例外已被第七轮反例推翻，8.11 已改为任何 revision 变化都交找回。）**
2. **steer 交付时旧稿被前置编辑（Blocker）**：交付核销的包含判断改用 `containsOwnedDraftCandidate`：接受末尾旧稿或作为词边界片段的旧稿（如 `typed old`、`user first`），拒绝单词内部偶然包含（`educational` 中的 `cat`）。证据不足时在对应会话补守卫；新增 `typed old` 和 `educational` 回归。
3. **steer 未回包跨重挂/跨会话（Blocker）**：在途标记从组件 ref 迁到 VoiceBus 的 `steerRequests`（按会话保存 requestId + 输入实例 token）；`beginSteer`/`endSteer`/`steerPending` 只按对应会话与请求结算，组件重挂后仍阻止第二次 steer；A/B 各自在途互不清除。新增 `settleDeliveredSteer` 总线方法与会话级守卫：跨会话回包仍可清理 A 的已交付原稿（核对 token、revision、草稿、结构与附件），否则只在 A 进入禁发，不会触碰当前 B。新增会话/请求身份单测与未回包重挂回归。
4. **Once 纠错放弃与收麦意图（Important）**：`runSubmit` 校验失败时清掉当前 `inflightCandidateRef` 并 `noteSubmissionGaveUp`（覆盖改稿后撤回但 revision 已变）；纠错周期因“关闭自动发送”失效时也触发放弃收麦；`noteSubmissionGaveUp` 在仍有活跃语音/在途定稿时不写全局退出标记；`scheduleAutoSend` 调度新候选时清除旧退出标记。新增改稿撤回、关闭自动发送、说话期间旧纠错放弃后新稿可发送回归。
5. **Once 初始聆听/唤醒窗口提前收麦（Important）**：新增 `segmentSeen`（仅真实 onSegment 置位）， `onState` 的 once 收麦条件与既有守卫的自动退出分支都要求已发生真实段；只说唤醒词或初始 listening 不再退出。新增初始守卫与唤醒词空 listening 回归。
6. **残缺快照交付后本地双重守卫（Important）**：`markAutoSendBlocked` 在总线可用时只设 VoiceBus 会话守卫（快照残缺用 revision -1），不再同时写组件 `Map`；宿主订阅到真实空稿时两边一起解除，下一段可发送。新增残缺交付后空稿订阅再输入 `fresh next` 回归。
7. **整稿替换的误归属（Important）**：候选归属从 `includes` 改为 `containsOwnedDraftCandidate`（Unicode 词边界 + 末尾旧稿），`educational` 不再因为内部包含 `cat` 被旧候选拦住；VoiceBus 候选追踪、待发守卫和 steer 交付核销共用该判断。新增 `educational` 回归。
8. **Minor 与声明**：`[Unreleased]` 比较链接已从 `v0.7.67` 起算；findings 8.5 改为与实现一致的“当前草稿中/边界片段”表述；CHANGELOG 中对同字重建与 steer 交付后禁发的句子改为条件式描述（证据/身份匹配才恢复或核销），未宣称无残余；发布声明面仍为 v0.7.67。

本候选验证：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.11 第七轮复审的反例与本候选修订（仍在收口）

第七轮复审确认上一轮典型路径以及 `typed old`、`educational`、同会话重挂、A/B 同时 steer 等通过，但仍复现 3 个 Blocker、4 个 Important 与 1 个 Minor；本候选继续收紧：

1. **一次整稿恢复引用仍删字（Blocker）**：公开 `InputState` 无法区分“单次 `insertQuote`”与“`setDraft(DraftSnapshot)` 一次恢复带真实引用”，两者 revision 增量与引用起点都可能完全相同。因此彻底移除 revision 变化后的引用/芯片结构例外：**任何 revision 变化都不再认临时尾原位**，保留原稿交找回；`midquote`、`stale-render` 宿主测试与 voice 引用回归改为验证“保留草稿且进入找回”，不再声称引用后的定稿会自动原位替换。单次引用/芯片不会再被插件替尾或撤尾。
2. **相邻续写归属（Blocker）**：`containsOwnedDraftCandidate` 改为限定英文词字符判定：前缀旧稿（`切换会话设置`、`old!typed`）或旧稿末尾前为非词边界（`user first`）算仍属于旧稿；单词内部（`educational`）或英文词尾（`bobcat` 中的 `cat`）不算。新增中文相邻续写换图守卫、`old!typed` 交付、`bobcat` 交付核销回归。
3. **输入实例更换与请求身份（Blocker）**：`pauseSubmissionCandidate` 发现 live 输入实例 token 与候选原 token 不同即放弃恢复，旧 steer 失败不会迁移到新实例；`settleDeliveredSteer` 在 token 不同且新实例仍带已交付原稿时只在新实例进入守卫，成功回包不会清空新实例；`endSteer` 改为返回“是否当前请求”，`then/catch` 只有当前请求才能执行清稿/暂停/守卫等副作用；同会话追加新请求时旧请求仍按 requestId 各自结算（8.13 改为多请求列表），`dispose()` 后的迟到回包不产生副作用；`settleDeliveredSteer` 总线校验还要求非空 `phase`。新增实例替换失败/成功、缺失 phase 核销回归。
4. **Once 首合法空定稿与跨会话旧纠错（Important）**：ASR 新增可选 `onEmptyFinal(wakeOnly)`；收到非唤醒词的空定稿事件后客户端置 `segmentSeen`，使首个合法空定稿进入排空收麦；只命中唤醒词（`wakeOnly=true`）仍保留命令窗口。新增空定稿事件收麦与唤醒词保持回归（该回归直接驱动引擎回调；生产 `emitEmptyFinal`/`onEmptyFinal` 由独立源码锁覆盖）。纠错周期失配仅在 `submitSid === sidRef.current` 且关闭自动发送时调用 `noteSubmissionGaveUp`，A 的旧纠错回包不再关闭 B 刚开启的 Once。
5. **测试敏感性与 Minor（Important）**：残缺快照空稿订阅用例现在先断言会话守卫已建立，再在宿主空稿订阅后键入 `fresh` 才断言守卫解除（避免主动空稿查询替订阅救场）；`bobcat` 交付核销用完整交付回包而不是手工总线调用，能抓住把交付判断退回 `includes`；请求身份用例断言同会话覆盖后旧 `endSteer` 返回 false、新请求仍占用；空定稿事件由 `onEmptyFinal` 回调驱动，生产 emit/dropped 路径另有源码锁。CHANGELOG 将跨重挂/跨会话在途保护归因改为 VoiceBus；发布声明仍为 v0.7.67。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.12 第八轮复审的反例与本候选修订（仍在收口）

第八轮复审确认第七轮真实引用、相邻续写、实例替换、请求覆盖、真实空定稿等主路径通过，并确认生产 ASR 台架能触发空定稿回调；但仍复现 3 个 Blocker、5 个 Important 与 1 个 Minor：

1. **前置插入 + 相邻续写组合（Blocker）**：`containsOwnedDraftCandidate` 改为“左右各看一个词边界”的通用判定（Unicode 字母数字词字符、CJK 相邻视为可续写）：`prefix old!typed`（旧稿前有空格、旧稿以标点结尾）、`切换会话设置`（中文相邻）仍归旧稿；`bobcat` 中 `b` 紧邻的 `cat`、`educational`/`catch` 词内 `cat`、`café` 中的 `caf` 不算。新增两类组合与 `café` 回归。
2. **旧 steer 未回包时新实例立即强制定稿（Blocker）**：`beginSteer` 记录发起时的草稿基线；`steerPending(session, token, draftNow)` 在 token 不同但当前草稿仍含基线时仍返回在途，`onSegment` 与提交入口都传当前草稿，第二次提交不会在旧回包前发出；新实例若换成无关草稿则不被旧请求拦住。新增实例更换后立即强制定稿回归。
3. **hardBreak 恢复 Once 复用旧 `segmentSeen`（Blocker）**：将 `segmentSeen` 声明移到 `hardBreak` 之前，并在 `resumeOnce` 重启引擎时清零，新轮次首次 `listening` 不再因上一轮段标记提前收麦；源码测试锁定该重置。
4. **同会话重开 Once 与旧纠错（Important）**：每次提交记录 `submitEngine`；纠错周期失配触发放弃收麦时同时要求 `submitSid === sidRef.current` 且 `engineRef.current === submitEngine`，旧录音轮次的回包不能关闭同会话新引擎；A→B 与 A 重开均不再误关新麦。
5. **ASR 空定稿分类（Important）**：客户端对定稿响应先做空白归一（`trim`），纯空白进入空定稿分支；宿主定稿异常/代际失配/已被释放的段在 `Transcript` 上标 `dropped` 并透传，客户端收到 `dropped` 只落定不触发 `onEmptyFinal`。只命中唤醒词（且非抢救段）的空定稿才传 `wakeOnly=true`；抢救段的普通人声空答不再被当作唤醒词保留窗口。源码锁覆盖生产 `emitEmptyFinal`、空白归一与 `dropped` 透传；宿主代际失配测试期望同步更新为 `dropped:true`。
6. **残缺快照下旧回包误设守卫（Important）**：`settleDeliveredSteer` 在快照不完整时先看 token：同实例仍保守进入守卫；token 不同的新实例只有在可读草稿仍包含已交付原稿时才进入守卫，快照残缺且草稿无关时不设置守卫。新增无关新稿回归。
7. **部分 VoiceBus 测试替身绕过在途保护（Important）**：组件把“可用总线登记”定义为 `beginSteer/endSteer/steerPending` 三者齐备；任一缺失就退回组件 `steerPendingRef`，不会出现提交门控读总线 `false`、回包路径却清本地标记的混合状态。新增只缺 `beginSteer` 的重叠提交回归。
8. **测试敏感性与 Minor（Important）**：空稿订阅回归不再在键入前主动查询，而在键入 `fresh` 后断言守卫已解除；新增同会话登记被新请求覆盖后旧回包不清草稿的集成回归、`endSteer` 返回值断言、旧 steer 未回包时新实例立即定稿回归、ASR 生产 emit/dropped 源码锁；`bobcat` 交付回归保留。宿主 `midquote`/`stale-render` 注释改为“保留原稿并找回”；findings 8.11 更正了“真实空定稿由替身驱动”的表述。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**
### 8.13 第九轮复审的反例与本候选修订（仍在收口）

第九轮复审确认第八轮四项重点反例与真实 ASR 空定稿主路径，但复现 4 个 Blocker、5 个 Important 与 1 个 Minor：

1. **宿主代际失配时有效文本被 `dropped` 丢弃（Blocker）**：`dropped` 只表示无可用文本。宿主 `.then` 代际失配若已有非空文本，不再标 `dropped`，让客户端按既有迟到定稿通道找回原会话；只有空结果/定稿异常/已释放段/无旧流的空增量 final/段级 reset 占位才标 `dropped`。客户端收到 `dropped` 只落定，不触发空定稿事件；有效迟到文本不再在进入迟到找回前被拦截。
2. **同会话多笔 steer 请求只保留一条（Blocker）**：VoiceBus 的 steer 登记改为每会话 `Map<requestId, {token, draft}>`；`beginSteer` 追加、`endSteer` 只删除对应 id；`steerPending(session, token, draftNow)` 遍历所有未结算请求，任一条 token 匹配或草稿仍含其基线即视为在途。`then/catch` 仍按 requestId 决定是否结算副作用。新增“两笔不同实例 `old`/`fresh` 在途、第三实例恢复 `old` 强制定稿仍被任一基线拦住”与 dispose 后迟到回包回归。
3. **回包时草稿/facade 暂不可读导致已交付对话重发（Blocker）**：VoiceBus 增加会话级 `deliveredSteerBaselines`，每次 `settleDeliveredSteer` 先忘记旧基线；快照残缺、接口不可读、token 不同、清稿无法确认、草稿仍含原稿时记住已交付基线。`draftAutoSendBlocked` 在每次查询时用当前实时草稿重新判定：仍含基线则建立/更新守卫并禁发，换成无关新稿则移除基线；输入实例更换后首次查询不会直接删除仍有归属的守卫。新增“回包拍 `draft` 缺失、恢复后仍拦截”与“前置旧稿守卫后换实例首次查询仍禁发”回归。
4. **混合文字相邻续写误判（Blocker）**：`containsOwnedDraftCandidate` 的词边界支持 Unicode 组合字符（`\p{M}`）与补充平面字母，并用汉字/假名/谚文等 CJK 区段判断相邻续写；`请用API设置`、`前カタカナ` 仍归旧稿，`𐐷cat`、`cafe\u0301` 不算旧稿。新增 API/片假名/组合重音/补充平面字母回归。
5. **旧纠错关闭 hardBreak 恢复的 Once（Important）**：记录每次提交的 `speechOpenSeq` 轮次，旧纠错周期失配触发收麦时还要求当前开口序号仍等于提交时轮次；hardBreak 恢复 once 时重置 `segmentSeen` 并推进开口序号。源码锁增加两项轮次断言。
6. **ASR 丢弃与空定稿边界（Important）**：partial 响应 `dropped:true` 不再推进 uploadedSamples 水位，下次从原 offset 补传；宿主段级 reset 占位、找不到旧流的空增量 final 标 `dropped:true`；唤醒后 partial 已见命令时记录 `wakeCommandSeen`，final 落空不再按“只说唤醒词”保留窗口；纯空白仍先归一到空定稿。新增生产 ASR 行为测试（合法空定稿触发、`dropped` 不触发、唤醒连说命令后 final 落空不按仅唤醒）与源码锁。
7. **facade 不可读时不再无条件建守卫（Important）**：`settleDeliveredSteer` 在无 live/残缺快照时只记住已交付基线，不建无归属守卫；后续快照恢复/实例更换后由 `deliveredSteerBaselineBlocked` 按当前草稿归属判定。相关回归已覆盖。
8. **测试敏感性与 Minor（Important）**：新增部分总线成功回包后本地登记清理（后续提交仍可发送）回归；host 代际失配测试期望改为 `dropped:true`；空稿订阅用例仍在键入 `fresh` 后断言解除；新增多请求/dispose/基线记忆/混合文字回归。CHANGELOG 将“只有空稿且版本前进才解除守卫”收窄为“同实例空稿事件解除，实例更换由交付基线重新归属”，并补记多请求与已交付基线策略。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.14 第十轮复审的反例与本候选修订（仍在收口）

第十轮复审确认第九轮有效迟到文本、多请求、基线记忆、Unicode、hardBreak、ASR dropped 等主路径，并复现 3 个 Blocker、4 个 Important、1 个 Minor：

1. **旧稿只多空白即被当同字重建（Blocker）**：`settleDeliveredSteer` 在同一实例 `draftNow === baseline` 且 revision 已变时，若原始 `snap.draft !== baseline`（如 `old `），不再走“同字新稿”放行，改为记住已交付基线并进入禁发。新增 `old ` 回归。
2. **旧实例空稿通知解除新实例守卫（Blocker）**：守卫 store 订阅回调现在记录订阅时的输入实例，取消时必须同时满足 `liveHostInput(sessionId).input === subscribedInput && guard.token === subscribedInput`；旧实例迟到空稿不会清除新实例守卫与交付基线。
3. **清稿后确认读不到丢弃交付基线（Blocker）**：组件成功回包分支不再自行判断清稿结果并直接 `markAutoSendBlocked`，而是先尝试清稿（`unchanged` 时），随后统一调用 `settleDeliveredSteer`；清稿后确认读取失败、失败重试、换实例均由交付结算保留基线并重新判定。清稿无效测试同时让 actions 与 live facade 拒绝清空，避免替身绕过真实宿主语义。
4. **分拍唤醒误记命令（Important）**：新增 `partialShowsWakeCommand`：partial 文本若只是唤醒词前缀（如 `你好小`）不记 `wakeCommandSeen`；只有已见真实命令内容才记。`wakeOnly` 统一用于 `emitEmptyFinal` 与 ASR 自身保留 `listening` 的条件，连说命令后 final 落空不再按仅唤醒保留。新增分拍唤醒 + 第二拍命令行为测试。
5. **宿主 dropped 竞态（Important）**：定稿 `.then` 增加 `recognizerDisposed`、已有 dropped 缓存占位保护，旧任务不能覆盖段级 reset 占位或把 dispose 回包当普通成功；代际失配只有 `text.trim()` 非空才走有效迟到文本，纯空白仍按 dropped。源码锁同步。
6. **Unicode 多脚本边界（Important）**：CJK 判定改用 Unicode Script（Han/Hiragana/Katakana/Hangul），覆盖补充平面汉字（`𠮷`）；邻字放行只依据邻字是否 CJK，不再因候选自身为 CJK 放行组合字符（`カ` + 组合浊点不再误归）。新增 `𠮷API設定` 与 `カ`+组合浊点回归。
7. **回归与 Minor（Important）**：新增 dropped partial 上传 offset 行为回归（首拍 dropped 后下一拍 offset 仍为 0）和唤醒分拍命令行为回归；源码锁更新为 `wakeOnly`/`partialShowsWakeCommand`/host dropped 分支；findings §8.5 改为“追加多笔请求与旧回包各自结算”；CHANGELOG 将代际失配有效文本限定为“非空有效文本”、清稿确认限定为“确认读不到时保留基线”。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**
### 8.15 第十一轮复审的反例与本候选修订（仍在收口）

第十一轮复审确认第十轮主路径，但复现 4 个 Blocker、3 个 Important、1 个 Minor：

1. **A1 在无关 A2 上结算后丢失基线（Blocker）**：`settleDeliveredSteer` 进入时不再遗忘基线；token 不同/当前草稿无关时也保留已交付基线，只在同输入实例确认清空或本请求观察到空稿证据后移除。`deliveredSteerBaselineBlocked` 查询遇到无关草稿不再删除基线；A2 无关稿可发送，A3 恢复 A1 旧稿仍禁发。新增 A1 结算于 A2 在途时 A3 恢复旧稿回归。
2. **清稿确认期间换实例（Blocker）**：成功清稿后的确认重新核对 `afterLive.input === live.input` 与当前草稿为空；实例切换/读取失败/草稿非空都不算核销成功，保留基线并在新实例仍含旧稿时补守卫。新增对应结算分支。
3. **加空格再删掉无法与同字重建区分（Blocker）**：每次 steer 请求在发起时订阅其输入实例的 store，记录 RPC 期间是否真的出现过空草稿（`emptySeen`）；组件回包时经 `steerEmptySeen` 取该证据传给交付结算。只有观察到生命周期结束证据才允许同字新稿；`old → old  → old` 无空稿证据仍保留基线并禁发。新增两条回归（无证据禁发、清空重建有证据放行）。
4. **组合字素邻接（Blocker）**：归属判断改为按字素取左邻基字（跳过组合符）并检测右邻组合符不可作候选边界。`カ\u3099API設定` 中 `API` 左邻基字 `カ` 为 CJK，仍归旧稿；`カ` 候选后紧跟组合浊点不算自身续写。新增两条回归。
5. **宿主段级 reset 与 dispose 收尾（Important）**：Segment 增加 `epochCancelled`，段级 reset 显式置位且随任务保留（整会话 reset 清掉 dropped 占位也不能让旧任务回来）；`.then/.catch` 见到 dispose/epochCancelled 一律 dropped。`.then/.catch` 所有返回路径都通过“只删除本任务登记”的 `cleanupFinalizing` 清理 `finalizing`，避免已结束定稿长期占用；代际失配有效文本仍走找回，纯空白仍 dropped。
6. **唤醒前缀标点/语气词（Important）**：`partialShowsWakeCommand` 先用 `stripWakePrefix` 判是否只有唤醒词，再用 `normalizeWake` 后的前缀比较（与唤醒匹配同口径）；`你好小，`、`嗯，你好 小` 不误记命令。新增两条 ASR 行为回归。
7. **回归与 Minor（Important）**：新增 A1/A2/A3 基线、清空证据、组合浊点、标点/语气词唤醒回归；ASR 源码锁补 `if (!text.trim()) return dropped()`、`seg.epochCancelled`；findings §8.5 已改为追加多请求各自结算，§8.14 顺序修正；CHANGELOG 收窄交付基线保留条件。末尾多余空行清理。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.16 第十二轮复审的反例与本候选修订（仍在收口）

第十二轮复审确认第十一轮主路径，但复现 2 个 Blocker、5 个 Important：

1. **A2 清空核销 A1 基线（Blocker）**：交付基线改为按“文本 + 输入实例 token”记录；守卫订阅空稿只删除 `subscribedInput` 对应的基线，不再按会话全部删除。A2 清空只核销 A2 的基线；A1 未核销的旧稿基线保留，A3 恢复 A1 旧稿仍禁发。新增 A1、A2、A3 回归。
2. **段级取消在整会话 reset 后丢失（Blocker）**：新增 `finalizingSegments` 在途段登记（从 `segments` 摘除后仍可被段级 `reset` 找到），段级 reset 同时给在途段置 `epochCancelled`；整会话 reset 清登记但旧任务自身持有的标记仍在，`.then/.catch` 据此保持 dropped。`cleanupFinalizing` 只清本任务自己的 `finalizing`/`finalizingSegments` 条目。
3. **空稿证据后新稿仍被禁发（Important）**：`settleDeliveredSteer` 在同实例且 `draftEmptied` 时提前核销该请求的基线并返回（不要求回包正文仍严格等于原稿）；RPC 期间清空后重建 `old typed` 可正常续写发送。新增回归。
4. **dispose 遗留 store 订阅（Important）**：`dispose()` 清空 `steerRequests` 前逐一调用各请求的退订函数；新增订阅计数回归（`beginSteer` 后 1，`dispose` 后 0，`endSteer` 返回 false）。
5. **规范等价与扩展字素（Important）**：归属判断先对候选与草稿做 NFC 规范化，并用 `Intl.Segmenter` 的字素边界要求候选出现位置是完整字素边界；`ガ` 与 `ガ` 视为同一旧稿，`👩`/`👍` 不再误归 `👩‍💻`/`👍🏽`。新增规范等价与两个扩展字素回归。
6. **唤醒前缀/容错/短噪声（Important）**：`partialShowsWakeCommand` 用 `normalizeWake` 的唤醒词归一化与 `isWakeOnlyText`（容错一编辑距离、且仅允许不短于唤醒词的命令判定）判断；final 文本若只是唤醒词前缀/容错形式也剥成空，不再作为命令发射。短噪声弃段分支补清 `wakeConsumed`/`wakeCommandSeen`/`wakeSilenceMs`。新增含标点唤醒词、容错短前缀、partial/final 同为前缀的 ASR 行为回归。
7. **回归与 Minor**：A2 清空基线、全/半拆除、dispose 退订、NFC/扩展字素、唤醒标点等回归；findings 8.15 之后新增 8.16，CHANGELOG 增补已交付基线按文本+token 保留及空稿证据核销。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.17 第十三轮复审的反例与本候选修订（仍在收口）

第十三轮复审确认第十二轮 A1/A2/A3、清稿确认、NFC/字素等主路径，但复现 1 个 Blocker、4 个 Important：

1. **唤醒词残片进入自动发送（Blocker）**：`wakeMatched` 区分“真实待机态命中”与“抢救段假设”；`isWakeOnlyText` 允许唤醒词内部单字插入（`你好小啊李`）但不把末尾追加命令字算唤醒；final 仅在 `matchedWake && isWakeOnlyText` 时剥空。partial 显示/草稿写入同样在 `wakeMatched && isWakeOnlyText` 时发空，唤醒后的第二拍标点前缀不再写入 partial 草稿。新增 `你好小啊李` 与第二拍标点回归。
2. **唤醒前缀过滤吞真实命令（Important）**：只有 `wakeMatched` 才做“仅唤醒”剥空；抢救段（`wakeMatched=false`）仍按 `stripWakePrefix` 处理，`暂停` 在配置 `暂停播放` 的朗读抢救中正常定稿；单字唤醒 `启` 后 final `停` 不再被一编辑容错判为仅唤醒。新增两条 ASR 行为回归。
3. **已捕获空稿证据在回包拍丢失（Important）**：`settleDeliveredSteer` 在检查 live 快照之前先消费 `draftEmptied`：按请求原 token 核销基线并清理与该 token 对应的显式守卫，不再因回包拍缺 `draft`/指向 A2 而保留。新增空稿证据 + 回包拍缺快照回归。
4. **空稿后旧回包前强制定稿留守卫（Important）**：重叠定稿写入后建立的守卫在旧请求成功且 `draftEmptied` 时按同 token 清除；随后下一段可自动发送合并后的 `old typed second next`。新增回归。
5. **回归敏感性（Important）**：A2 用例补充“A2 清空重建后仍可发送”（抓 A2 基线未核销）；ASR 源码锁增加 `if (inflight) inflight.epochCancelled = true`、在途段/自清理与短噪声三标记复位断言；新增 `你好小啊李`、第二拍标点、朗读抢救 `暂停`、单字唤醒 `停`、A2 重建、空稿证据缺快照、重叠守卫清除回归。
6. **Minor**：CHANGELOG 将“主动清稿前提”和“基线核销证据”分开表述；findings §8.17 记录本轮实际回归覆盖说明。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.18 第十四轮复审的反例与本候选修订（仍在收口）

第十四轮复审确认前轮主路径，但复现 2 个 Blocker、3 个 Important：

1. **旧 steer 回包误清新稿换图守卫（Blocker）**：`draftEmptied` 早退只在当前快照无附件、无结构且守卫 token 属于请求原实例时清除守卫；旧请求回包不再解除附件变化建立的守卫，下一段不会把正文和新图一起误发。新增附件变化 + 旧回包回归。
2. **唤醒边界统一（Blocker）**：`wakeword.ts` 新增 `wakeMatchSpan`，让 `matchWakeWord`、`stripWakePrefix`、partial 与 final 共用同一词头边界；允许前导平移与唤醒词内部单字插入（`你好小啊李`/`喂喂你好小李`），末尾追加命令字不并入窗口（`你好小李帮`）；冒号等标点归一。首拍命中只发剥离后的命令，partial 第二拍与 final 使用同一剥离。新增前导噪声、尾随冒号、错字扩展接命令回归。
3. **真实命令被吞（Important）**：final/partial 的“仅唤醒”与剥离分离：已真实命中时短命令（`暂停`）保留；抢救段只在唤醒词**精确前缀**时剥离，`暂停播报` 不再被一编辑距离剥掉；单字累计 `启停` 剥出 `停`。新增短命令、近似抢救词、单字累计三条 ASR 回归。
4. **无 `Intl.Segmenter` 回退（Important）**：归属判断在缺少 `Intl.Segmenter` 时用代码点/组合符/ZWJ/肤色/区域旗边界回退，不让 `👩`/`👍` 误归 `👩‍💻`/`👍🏽`；保留 NFC 等价语义。
5. **回归敏感性（Important）**：第二拍 partial 回归改为断言全部输出为空（抓首拍原样发射）；源码锁增加在途段赋值精确串、`cleanupFinalizing` 实际删除 `finalizingSegments` 条目的块断言；新增附件守卫、短命令、抢救近似词、单字累计、唤醒噪声/冒号/错字扩展回归。

当前口径：`voice-writeback` **148 项**、真实宿主 **17 场景**（0.4.0-rc.1 实测）；默认全量 128 文件与双端 typecheck 结果见 8.5 与最终复跑。**上述修订仍待独立复审，不宣称已获得 ACCEPT。**

### 8.19 第十五轮复审与暂停点（未发布）

第十五轮复审仍给 **REVISE**（4 个 Blocker、2 个 Important），候选未提交、未发布 v0.7.68：

1. **换图守卫按“当前空附件”判断仍不足**：旧 steer 回包当拍附件为空（A 已移除），但守卫其实是附件变化建立的，回包仍会清掉它；后续加 C 会误发正文与新图。需要按“守卫建立原因/来源请求”而非当前快照推断。
2. **中文旧稿后追加英文**：`查看` 在途时宿主追加 `README`，候选以汉字结尾、右侧英文仍被算作旧稿归属，第二段误发 `查看README 再总结`。
3. **唤醒窗口吞命令首字**：`喂喂你好小李` 后接 `喂喂你好小李：李白是谁`，最长窗口把命令首字 `李` 并进内部插入；缺字路径 `你好小开灯` 也只剩 `灯`。
4. **原文切点提前**：归一化会移除完整语气词（`这个`/`well`），但逐个截断前缀在 `这`/`we` 就达到归一化长度，导致 `这个启停` 裁成 `个启停`、`well hi stop` 裁成 `ll hi stop`。
5. Important：同一实例明确清空后旧交付基线仍复活；`暂停播放暂停` 后 `暂停播报` 被 final 判成仅唤醒；登记清理源码锁仍漏“条件恒假/成功路径不调用”的突变；无 `Intl.Segmenter` 时苏格兰标签旗仍误归。

当前验证：`voice-writeback` 148 项、ASR/宿主/唤醒聚焦 63 项、真实 `host-input` 17 场景、全量 128 文件均通过；但独立复审未放行，按用户要求不得向用户宣称已解决或发布。**当前暂停，等待用户决定继续收敛、缩小范围还是暂缓。**

### 8.20 窄范围最终候选（架构师指导后收口）

用户选择“缩小范围重审”，并明确要求 Codex 以架构师身份先定设计与验收标准。架构指导意见（2026-12-31，只读）确认：**Issue #95 核心是实时写回与附件/临时尾保护；steer 多请求登记、已交付草稿账本、逐请求空稿解锁和扩展唤醒词容错属于后加功能，应从发布候选撤回**。两项产品取舍也已按此执行：同一会话只允许一笔 steer 在途；重叠、换实例或交付证据不足时保守留稿，由用户确认发送。

#### 实际保留
1. **实时输入与写回**：写入/提交边界读取同一会话实时快照（输入实例、draft、结构、phase、附件、revision），兼容 `attachmentIds`/`imageIds`、`binding(sid).ctx` 与阶段枚举；只有明确可编辑的纯文本快照允许整稿 `setDraft`，富文本只走带宿主校验的单次 `insertText`；缺字段时停用整稿写入和自动提交。
2. **最小附件生命周期**：VoiceBus 保留每会话显式草稿守卫与候选追踪，守卫只在同一输入实例、保护写入后 revision 前进且明确空稿时解除；同会话换输入实例时守卫重绑新实例而不解除（新实例已为空才清），候选归属仅在候选仍留在当前草稿时用于继续保护，不用于授权清稿或恢复自动发送。NFC 与 `Intl.Segmenter` 判断完整字素边界，并补 `查看README` 的 CJK→拉丁续写；无 `Intl.Segmenter` 时局部归属保守按“仍包含”处理，不因无法判断而误放行。
3. **临时尾与找回**：临时尾证据绑定输入实例、写入 revision 与原位区间；任何 revision 变化都不再认原位，保留完整原稿交找回；附件变化且尾证成立时原位写回并留稿。空段撤尾、弃段、切设置、后台收尾与找回共用同一证据入口。
4. **单飞 steer**：VoiceBus `beginSteer/endSteer/steerPending` 改为每会话同时仅一笔请求，请求对象 id 区分过时回包；成功回包仅在 `unchanged()`（会话、输入实例、revision、草稿、守卫均匹配）时清稿一次，随后同实例读回空稿确认；确认失败、开新段或证据不足一律留稿并设守卫，不代发、不清新稿；显式失败且身份仍有效时回退队列；prompt 抛错等交付未知结果留稿禁发，即使已开新段也只释放自身在途登记、不恢复旧候选、不覆盖已有守卫；迟到回包写守卫时按目标会话读取草稿版本，不能用当前焦点会话 B 的 revision 写进 A（避免 A 清空后无法解锁）；换到低 revision 新实例时以新实例当前版本重设守卫基线，确保新实例清空后可解除；新实例快照缺 draft/draftRev 时不解除守卫（pendingRebase 待完整快照恢复后再重设；订阅与查询共用重设/清稿判定，完整非空首拍查询也退订旧 store 并绑定新 store，清稿后立即键入也能恢复）；跨会话迟到异常回包也按目标会话设守卫，目标版本暂不可读时不得用 -1 降低已有有效基线；避免双发。`dispose()` 清空登记，迟到回包无副作用。
5. **开段、排空与 ASR 核心**：保留 `onSpeechStart`、真实开段暂停旧意图、`onEmptyFinal(wakeOnly)` 供 once 区分；ASR 保留 `dropped` 不推进回退/水位、异常时恢复状态发 `recognitionFail`；宿主保留并发 final 幂等、段级 reset 取消、旧任务按身份清登记与有效迟到文本找回；`dropped` 回包在词表替换前短路，不计命中。
6. **范围外（回到 v0.7.67 基线或延期）**：`wakeword.ts` 与唤醒词测试整体回到 HEAD；ASR 唤醒分词/partial 重分类/命令窗口扩展撤回；steer 多请求、已交付基线账本、`draftEmptied` 解锁、逐请求空稿订阅撤回。唤醒识别边缘、重叠后的自动发送、跨实例自动认领旧稿、无 Segmenter 的局部归属、Windows 真机听感列为残余风险/后续事项。

#### 当前验证（同一候选）
- `test/voice-writeback.test.mjs` **144 项通过**；ASR/宿主/唤醒/steer 聚焦 43 项通过；真实 `host-input` **17 场景通过**（0.4.0-rc.1 与 0.3.0-rc.1 各自实测）；默认全量 **128 个测试文件通过**（`node build.mjs` 后复跑）；双端 TypeScript 通过；`git diff --check` 通过。
- 本轮尚未提交、尚未发布 v0.7.68；`README`、两个 manifest、`STATE` 仍声明 v0.7.67。下一步：按架构师验收矩阵用窄范围复审请求 Codex 给出 ACCEPT/REVISE，只有 ACCEPT 后才向用户汇报并等待发布确认。

**残留边界**：唤醒词实现回到基线，其既有识别边缘不在本候选修复范围；无 `Intl.Segmenter` 时局部归属保守可能多拦；重叠/证据不足时需用户手动确认发送；Windows 真机与真实麦克风未复核。

### 8.21 Codex 窄范围最终 ACK（ACCEPT）

2026-12-31 第 7 次窄范围最终复审（只读）给出 **ACCEPT**：上轮唯一 Blocker（完整非空首拍查询后未绑定新 store）已关闭；`voice-writeback` 144/144、真实 DSH 0.4.0-rc.1 与 0.3.0-rc.1 `host-input` 各 17/17、双端 TypeScript、`git diff --check`、`check-release-sync` 均通过；独立 store 探针确认每次重绑退订旧监听、新 store 只绑定一次，守卫解除/dispose 后监听数归零。报告：`/tmp/codex-narrow-final7.log`（Verdict — ACCEPT）。无 Blocker、无 Important；仅 Minor：CHANGELOG 解除条件漏列“新实例首拍完整且为空”，已在本文件同步前修正。

截至 8.21 记录时尚未提交、尚未发布；最终提交、版本顺延与发布结果见 8.22。残余风险延续：真实 Cordis 装载、Windows 真机/真实麦克风未验证；多请求账本、唤醒词扩展、重叠后自动恢复延期。

### 8.22 v0.7.69 发布、部署与 Issue #95 更正

- **发布顺延**：Candidate 先按 v0.7.68 提交并触发 tag；CI 在 `THIRD_PARTY_NOTICES.md` 与锁文件一致性门禁失败（`ws` 从 8.23.1 升到 8.23.4 后未回填 notices），未生成 npm 版本与 GitHub Release。按仓库“失败 tag 不作回滚锚点”的既有规则（参见 v0.7.66），保留失败 tag、修复 notices 后顺延为 **v0.7.69**。
- **安全修复**：`pnpm-workspace.yaml` 的 `ws` override 升到 `>=8.23.4`，关闭 2026-12-31 公布的 4 个 high 公告；`pnpm audit --audit-level high` 无公告，`THIRD_PARTY_NOTICES.md` 33 个包版本与锁文件一致。
- **提交**：`8a7009e` fix(voice) 实时输入快照与守卫收口；`ee928be` ws 8.23.4；`bd0478c` notices 回填与 v0.7.69 声明；`cfc556b` release: v0.7.69；`39817a2` lib/tag（v0.7.69）。发布工作流 run 52914306066 全绿（含 typecheck、128 文件测试、lib drift、notices、release-sync、npm publish provenance、GitHub Release）。
- **验证**：`voice-writeback` 144 项、ASR/宿主/唤醒/steer 聚焦 43 项、真实 `host-input` 0.4.0-rc.1 与 0.3.0-rc.1 各 17/17；Codex 窄范围最终复审 **ACCEPT**（`/tmp/codex-narrow-final7.log`）；`pnpm audit` 无 high；发布门禁全绿。
- **分发**：npm `0.7.69` 已传播；tarball 24 个文件，`lib/index.js` 与 `lib/client.js` BUILD_TAG 均为 `39817a2`（tag 重建口径）；integrity `sha512-dP97MevpivAC5bCofC9a836qHMnQaeSPxTBx8kMbNZKdXyE+Dy9g4NsBPRhKAfk7t7mm1nNaZ1V2c1Wnye1c/Q==`；全新目录 `npm install dsh-voice-mode@0.7.69 --ignore-scripts` 后 import 通过。GitHub Release：https://github.com/qishuilalala/dsh-voice-mode/releases/tag/v0.7.69 。
- **线上**：2026-12-31 14:22:34 由 transient 单元重启 dsh.service，旧 PID 535319 → 新 PID 1035444；`active`、`NRestarts=0`、dsh 0.3.0-rc.1；`/voice-mode`、`/config`、`/settings`、`/models/status` 均 200；`buildTag=cfc556b`；client bundle rev `a5cbb670573e`、tag `cfc556b`；设置保持 `autoSend=true/mode=hold/noiseSuppression=true/llmCorrect=false`；启动后严重日志计数 0。
- **公开更正**：在 Issue #95 下发布 v0.7.69 说明（https://github.com/qishuilalala/dsh-voice-mode/issues/95#issuecomment-8246371393），明确 v0.7.67 回复的不完整处与本轮修复范围；不把未复核的 Windows 真机说成已验证，不要求报告者补日志或执行验证方案。
- **残余**：真实 Cordis 装载、Windows 官方桌面端、真实麦克风/多口音未验证；唤醒词扩展、多请求并发结算、重叠后自动恢复延期；无 `Intl.Segmenter` 时保守多拦可能仍在。上一正式版 v0.7.67 为回滚锚点；失败 tag v0.7.68 不对外称已发布。
