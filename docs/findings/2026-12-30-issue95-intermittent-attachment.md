# Issue #95 后续复核：图片附件存在时偶发未自动插入

基线：主线 `872f9bd`（v0.7.65）；修复随 **v0.7.67** 发布。复核对象为 [Issue #95](https://github.com/qishuilalala/dsh-voice-mode/issues/95) 在 2026-12-29 新增的 Windows 实测回复。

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

**v0.7.67 修复策略**：A 路不再把“附件变化”当成拒绝插入的理由——定稿仍写入草稿，只取消本轮自动发送并提示；同时清理后台/once/idle 未清掉的开口附件快照。B 路对 `insertFinal` 增加同一同步栈内“重新 capture 再试一次”的窄兜底；宿主冻结/映射失败仍会落入找回区，但不碰用户的引用/附件结构。这样不需要区分报告者当时是 A 还是 B，文字进入输入框的路径都被保留。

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

### 6.3 同步插入的窄兜底

`insertFinal` 对同一同步调用栈内首次 `insertText` 返回 false 的情况，重新 `captureInsertion()` 再试一次（最多两次）；仍失败返回 null，交找回区。不会跨用户编辑/发送重试，也不改变宿主冻结或映射失败时的保底行为。

### 6.4 新增/更新的回归

- `test/voice-writeback.test.mjs`：临时转写后新增附件→原位替换不自动发送；识别期间换图→写入草稿不自动发送；A→B→A 不误判；后台标签页与 idle 收尾后新开口不沿用旧基线。
- `test/host-input.mjs`：真实宿主空草稿+图片附件可插入并发送；原有引用/附件/两者/空定稿/改稿场景保持通过。
- `test/draft-compose.test.mjs`：`insertFinal` 首次拒写、二试成功只插入一次。

## 7. 结论与可复验产物（第 7 步）

- **已确认**：宿主 `captureInsertion`/`insertText` 同步同 rev；附件增删不改 rev；空草稿/引图混排在真实宿主可插；找回按钮保护态走 insertText；附件变化/旧暂存/瞬时 phase 锁/尾替换失败是可达的找回出口。
- **已证伪**：React 渲染导致 draftRev 过期的重试假设；A→B→A 误判；找回按钮等于 setDraft 的推论。
- **已修复**：附件变化时文字仍进入草稿（不自动发送）；后台/once/idle 的旧附件快照清除；`insertFinal` 增加同步重抓一次的窄兜底。此前无法区分报告者首败属于 A 还是 B 的两条路，均不再把“文字没进输入框”作为唯一结果。
- **仍保留的边界**：宿主在定稿时持续冻结/编辑器映射失败、已有找回暂存、临时尾被用户改写无法证明原位置时，仍会进入找回区并保留提示；这是有意保留的数据安全边界，不再让用户通过猜测或向报告者要日志来区分根因。
- **仓库变更**：本报告、`src/client.tsx`、`src/draft-compose.ts`、`src/strings.ts` 及上述测试；发布与部署证据回填见 [STATE](../rules/STATE.md)。
- **发布与验证**：v0.7.67（修复提交 `fd7c67d`，发布提交 `8ffaed3`，lib/tag 提交 `f3b9c67`）；npm `latest=0.7.67`、GitHub Release 与发布工作流 `52691599064` 成功；生产重启后宿主/客户端 buildTag 均为 `8ffaed3`，四端点 200，严重日志 0。
