# 尾句不播（issue #78）诊断配方与已排除假设

> 状态：**未修（根因未定）**。截至 2026-11-30 的排查结论：宿主侧「尾句是否离开宿主、是否早于 tts-idle」**已被证伪为问题点**，剩余嫌疑在客户端播放与环境侧。本文记录已排除项、可复现证据与下一步的一键取证方法，避免重复劳动。

## 症状（用户报告 issue #78）

- 每轮 AI 回复的**最后一句从不朗读**；到**下一轮回复开始时**才被念出来。
- 与句子数无关（单句回复也静默）；与引擎无关（本地 vits 亦复现）；`readAloud=voice/always` 都复现。
- 环境：dsh-voice-mode 0.7.46、dsh 0.2.2-rc.5、Windows、toggle 模式、Edge 引擎。

## 已排除（每条都有实测证据，不要重复怀疑）

| 假设 | 结论 | 证据 |
|---|---|---|
| 分句器把尾句扣住不给 | ❌ 排除 | 实测 `SentenceSegmenter.feed('第一句话。第二句话。')` 两句都在 **feed 阶段**返回，`flush()` 为空；单句同理 |
| 队列「pump 跨回合滞留 pending」 | ❌ 排除 | 真实 `TtsQueue` 探针：3 句入队 + 立刻 `noteTurnEnd`，事件序为 `data→final→…→final#3→idle`，`idle` 在尾帧之后 |
| 宿主先发 `tts-idle` 再发尾帧 | ❌ 排除（最紧时序也不成立） | 同上探针；且上游 `dsh-agent-loop@0.2.2-rc.5` 的 `agent/turn-stopping` 在 `await this.step()` **之后**派发（源码位于该包 `src` 的 `agent` 模块、dispatch 调用在其第 402 行），尾句在流的 finally/feed 阶段已入队 |
| 客户端按「回合状态」门控丢帧 | ❌ 排除 | `client.tsx` 的 SSE `audio` 分发是纯 fan-out，不带 turn/idle 条件；`tts-idle` 处理只置 `ttsDrained` 标志 |
| 客户端「hold 最后一块再播」设计 | ❌ 排除 | 播放引擎 `push(frame)` → `drainPending()` 即时 decode 并 `src.start(at)`，无尾块保留 |
| `noteTurnEnd` 提前返回导致 idle 丢失 | ✅ 存在但**只在**「尾句在 noteTurnEnd 之后才入队」时 | `tts-queue.ts` 的 `openTurns` 会被后续 enqueue 重新打开，pump finally 不再补发 → 该轮 idle 丢失（不会导致静默，只会让 once 模式延后退） |

## 一键取证（下次复现时按此抓数据）

1. **宿主侧**：以 `DSHVM_TTS_DEBUG=1` 重启 dsh（`systemctl restart dsh.service` 或对应 profile），复现一轮回复，抓服务日志：
   - 每句应有 `frame sid=… seq=N kind=data/final`；
   - 回合结束应有 `idle sid=… from=pump-drain|noteTurnEnd`；
   - 判读：若**尾句 final 帧存在且早于 idle** → 宿主已尽责，问题在客户端播放或输出设备；若**尾句 final 帧缺失** → 回到宿主侧继续查（这时才需要改队列/闸门）。
2. **客户端侧**：控制台执行 `localStorage['dsh-voice-mode.record']='meta'` 后复现，看 fixture 记录：
   - 出现尾句的 `tts-sentence` 标记 = 该句**真实起播**过 → 根因转向 AudioContext 输出/设备被占用/音量；
   - 出现 `tts-drop-sentence` = 帧不完整被整句丢弃 → 查 SSE 丢帧（`chunkId` 与已收块数不符）；
   - 两者都没有 = 帧没到达客户端 → 回到宿主广播/SSE 连接（换标签页/断线重连/多标签抢占）。
3. **多标签/焦点**：确认只有本标签页是 voice owner；`mode` 广播抢占会触发 `doSkipAudio` 清 pending 并停源（`client.tsx` 的 `preempted` 分支），落在尾句窗口同样会整句丢。

## 下一步（按取证结果分叉）

- **尾帧缺失** → 修队列/闸门时序；候选方案：tap 的 finally 在 `flushOnce()` 后等该会话队列「帧已广播」再 `onTurn('listening')`，并把 `turn-stopping` 的 `noteTurnEnd` 在 `tapInFlight` 期间延迟到该点统一调用（代价：turn 状态最多延后一句合成时长）。
- **尾帧存在但客户端无 `tts-sentence`** → 修客户端拼帧/调度（重点查 `chunkId` 完整性守卫与 `drainPending` 的 `decoding` 早退分支）。
- **有 `tts-sentence` 但无声** → 查 AudioContext 状态（`ctx.state`、`outputLatency`、被系统/其他应用独占）与 `duckGain` 是否停在 0。

## 维护

- 诊断开关 `DSHVM_TTS_DEBUG=1` 是**零行为影响**的（只加日志），接线在宿主的队列订阅与 idle 回调处（每句帧 + idle 各一行），用于后续同类「某句没播」问题的第一现场取证。
- 根因确定并修复后，把本文件改写为「复盘 + 回归测试位置」，并删除已排除项表。
