# Issue #95 后续复核：图片附件存在时偶发未自动插入

基线：主线 `872f9bd`（v0.7.65 已发布）；复核对象为 [Issue #95](https://github.com/qishuilalala/dsh-voice-mode/issues/95) 在 2026-12-29 新增的 Windows 实测回复。

> 环境来自报告者：Windows 11 Build 26300、DSH 0.4.0-rc.1 官方 Windows Desktop、dsh-voice-mode 0.7.64、带图片附件时第一次未自动插入并出现找回区，点“重新填入草稿”成功；未改动设置或重启，第二次同场景自动插入成功。
>
> 边界：本机无法运行 Windows 官方桌面端，也拿不到报告者的运行日志；以下结论区分“已在源码/真实宿主中确认”“已证伪”“仍需报告者数据”。

## 结论摘要

报告者的**结论方向**（看 `attachmentsChanged` 与 `insertText`）合理，但其中两条具体推断不成立：

1. **“附件换了又换回也会判为变化”不成立**：代码比较的是“开口时快照 vs 定稿时附件”，不是变化历史；真实插件测试中 A→B→A 可正常插入。
2. **“React 渲染周期让 `captureInsertion()` 的 `draftRev` 过期，应重新 capture 重试”不成立**：`insertFinal()` 在同一同步调用栈内完成 `captureInsertion()` 与 `insertText()`；宿主 `insertText` 用的也是同一个 `this.rev`，React 渲染无法插入两次调用之间。附件增删/剪枝也不改 `draftRev`。
3. **“找回按钮成功说明 setDraft 好、insertText 坏”不成立**：有引用/附件时，找回按钮同样走 `writeFinal → insertFinal → insertText`，并不走 `setDraft`。它只证明重试那一刻 insertText 可成功（或直接绕过了附件变化守卫）。

仍未确认的是：**这次首败到底是哪一个分支**。现有证据支持两个需要区分的原因：

- **A. 附件变化守卫**（`attachmentsChanged` 或已有找回暂存）：定稿时不尝试插入，直接进找回区；点找回按钮绕开守卫后成功。若第一次说话期间才添加/更换附件，这是设计内行为；若是快照陈旧，属于缺陷。
- **B. 宿主插入被拒**（`editingLocked` 或宿主 `insertText` 返回 false）：瞬时被拒；等到点找回按钮时锁已解除，所以重试成功。若锁持续存在，重试会失败（本机探针已确认），与报告者“100% 成功”不符，因此它只能是瞬时状态。

目前不应据报告者建议直接加“重新 capture 再试”；应先拿到区分 A/B 的证据，再决定修守卫快照还是修瞬时插入重试。

## 1. 界定问题（McKinsey 第 1 步）

**问题陈述**：在 Windows 官方桌面端、有图片附件的输入框里，语音定稿未自动进入编辑器，进入找回区；随后点找回可插入，第二次同场景自动插入成功。

**已观测**：

- 首败：未自动插入，找回区出现“重新填入草稿/复制/丢弃”，点击“重新填入草稿”后文字进入草稿，引用与附件保留；
- 次成：同样有图片缩略图，无需干预自动插入；
- 用户自述两次之间未改设置、未重启、未换会话；
- 宿主为 `@deepseek-ai/dsh-client-ui-conversation@0.4.0-rc.1`，插件为 v0.7.64。

**未观测**：失败瞬间的 `attachmentsChanged`、`phaseRef`、宿主 `insertText` 返回值、`draftRev`、语言/模式、失败前是否有前一轮语音或提交、图片是在开口前还是开口中挂载。以上恰好是区分根因所需。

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
| H1 | 说话期间附件发生变化，`attachmentsChanged` 为真，跳过插入 | [src/client.tsx:4220-4228](../../plugin/dsh-voice-mode/src/client.tsx#L4220-L4228) | **机制确认**；是否发生在本次未知 |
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
- 附件 A→B（不换回）：按设计进找回区（H1 机制）。

### 4.4 真实宿主空草稿探针的边界

空草稿 + 附件测试使用的是 `addAttachments()` 直接注入 ID，不等同于真实 UI 的拖拽/粘贴图片上传链路；但宿主图片上传只更新 `fileUploads` 状态，不改 `draftAttachments` ID 列表（`service.ts` 的 `beginFileUpload`/`finish` 路径），`attachmentIds` 本身是稳定的。因此“上传完成导致附件字符串变化”没有源码支持。

## 5. 对抗性复核（第 5 步）

- **反方论点 1：报告者说图片附件一直在，为什么还会 `attachmentsChanged`？** 若确实在开口前已存在且插件快照正常，H1 不应成立。但报告者的描述无法证明图片是在点击麦克风前挂载、上传是否在说话期间完成；也未曾提供 console/phase 数据。因此不能只凭“我看到缩略图”排除 H1。
- **反方论点 2：若手动找回 100% 成功，岂不是 insertText 没问题？** 不成立。找回按钮在有附件时仍调用 insertText；它只说明成功重试时状态可插，或绕过了守卫。它可作为“瞬时锁/守卫”的旁证，但不能区分二者。
- **反方论点 3：A→B→A 不触发不代表“变化过”不会影响，是否应记录变化历史？** 守卫设计目标是防止“旧语音带着新附件自动发出”，终态与开口态相同则附件集合未变；记录历史只会增加误报，不增加安全。维持终态比较。
- **反方论点 4：加一次插入重试不就能提高成功率吗？** 宿主的异步消费者契约明确要求拒绝后保留结果等待用户，盲目重试会在用户已改稿或附件又变化后插入到错误位置；而且 `draftRev` 失败不存在于当前同步路径，真正可能的 phase 冻结也不是同一 tick 重试能解决的。**本轮不建议加重试**。
- **反方论点 5：能否直接改成“附件变了仍插入、但不自动发送”？** 这能绕过找回区，但改变既有产品决策（[2026-12-27 findings](2026-12-27-voice-review.md) 中“换图只给找回入口”），且用户可能在说话中换图；未经确认不应改变。

## 6. 仍缺的证据与唯一下一步（第 6 步）

要区分 H1/H5/H7/H8，按信息价值排序只需报告者回答：

1. **首败时，图片附件是在开始说话之前就挂好，还是麦克风已经开始聆听后才添加/上传完成？** 同时说明当时输入框里是否还有引用、是否已有一段临时转写显示；
2. **模式**（toggle / hold / once），以及首败前是否刚发送过上一轮消息、是否有待发送/提交在途；
3. 第一次失败后到第二次尝试之间，是否点过“重新填入草稿”（会清除找回暂存，这是 H7 的关键）；
4. 能否打开桌面端 DevTools Console 复现并 capture `[dsh-voice-mode]` 相关日志；若无法取，可在下一版增加不改变行为的“失败原因码”日志后再复现。

若报告者确认“说话前图片已存在、说话期间未改附件、模式 toggle、无发送在途、无旧暂存”，则 H1/H7 排除，重点转向 H5 的宿主 phase 冻结与 H8 临时尾路径，需以诊断日志确认后再修。

**唯一下一步**：在 Issue #95 评论中提交以上已确认/已证伪结论与 4 个问题，等待报告者补充；暂不改动运行时行为、暂不发布诊断版，避免在证据不足时引入新变量。

## 7. 结论与可复验产物（第 7 步）

- **已确认**：宿主 `captureInsertion`/`insertText` 同步同 rev；附件增删不改 rev；空草稿/引图混排在真实宿主可插；找回按钮保护态走 insertText；附件变化/旧暂存/瞬时 phase 锁/尾替换失败是可达的找回出口。
- **已证伪**：React 渲染导致 draftRev 过期的重试假设；A→B→A 误判；找回按钮等于 setDraft 的推论。
- **待确认**：报告者首败的具体分支（A 守卫 vs B 瞬时锁）。
- **仓库变更**：本报告；`test/voice-writeback.test.mjs` 新增 A→B→A 回归；`test/host-input.mjs` 新增真实宿主空草稿+图片附件场景。产品行为未改，不发版。
