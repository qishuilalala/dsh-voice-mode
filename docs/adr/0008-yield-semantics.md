# ADR-0008：让位语义（Phase 1）

- 状态：已接受 Phase 1（#1 backchannel 检测 + #2 让位 prompt）
- 日期：2026-09-14

## 背景

用户赶话或插话“嗯/对”时，旧实现只有硬打断或完全让读完；LLM 也缺少“何时停、停多久”的约束。

## 决策

1. **Backchannel 检测**：`matchBackchannel` 识别短回应（中文词 + 英文词）；命中后客户端在短窗口内丢弃 TTS 帧（`setBackchannelHold`），不传播 epoch，不取消整轮；继续说长句则升级为 hardBreak。
2. **Prompt**：`spokenPrompt` 中写入让位规则（用户开口时在句边界停下、回答后留停顿、不一次问两个问题）。
3. **边界**：让位是软停（语义层），hardBreak 是硬取消；让位走 epoch/帧丢弃路径，不伪造帧、不改 TTS 队列协议。
4. 未做/推迟：Inattentive silence、end-of-turn probability、让位历史记忆。
5. 英文 `okay`/`right` 与短唤醒词误触发修正见 ADR-0017（v0.7.57）。

## 后果

- 减少“AI 一直说到完”的抢话，短回应不会误触发整轮取消；默认开启（`backchannelYield`）。
- `right` 默认超过长度上限、在中文路径不命中；仅 en 路径额外放行。唤醒词与让位词表不同：唤醒词会剥前缀，让位词不会。
