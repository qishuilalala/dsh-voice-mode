# 尾句不播（issue #78）诊断配方与已排除假设

> 状态：**已修并发布（v0.7.47 + v0.7.48）**：hold 缓冲补投、AudioContext 挂起看门狗（含 `statechange`）、`<audio>` 卡死推进、补投/恢复不依赖定时器；端到端冒烟新增「每句 final 帧 → 真实起播」断言。回归锁：`hold-no-loss` / `hold-clear`(8) / `audio-context-resume`(3) / `fallback-stall-guard`。截至 2026-11-30 的排查结论：宿主侧「尾句是否离开宿主、是否早于 tts-idle」**已被证伪为问题点**，剩余嫌疑在客户端播放与环境侧。本文记录已排除项、可复现证据与下一步的一键取证方法，避免重复劳动。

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

## 已复现的客户端机制（2026-11-30 探针实测）

用仓库现成台架（真 `voiceClient` + `micRenderer` + AudioContext 桩）跑了下列场景，逐条记录「真正被调度起播的句数」：

| 场景 | 时序 | 结果 |
|---|---|---|
| A | 句0、句1 帧 → 无 idle | 2/2 起播 ✅ |
| B | 句0、句1 → tts-idle | 2/2 ✅ |
| C | 单句 → 结束 | 1/1 ✅ |
| D | 单句 → turn=listening → tts-idle | 1/1 ✅ |
| E | toggle 语音模式进入后两句 | 2/2 ✅ |
| **F** | 句0 播完 → **backchannel hold 生效** → 句1 帧（data+final） | **1/2，尾句整句消失** ❌ |

**F 是本轮唯一复现出的静默丢句机制，且它结构性只吃「最后一句」**：`client.tsx` 的 hold 分支在 `holdSpeechFrames >= HOLD_CLEAR_FRAMES(=2)` 之前 `return` 丢弃帧；每句恒 2 帧（data+final），若 hold 恰好覆盖最后一句的两帧，该句**永远不会再被投递**（后面没有帧来触发恢复）。用户外放扬声器时，AI 自身声音被采到并被判成「用户附和（backchannel）」正是触发源，与「外放」「toggle 持续收音」这两个报告特征吻合。

**已修（2026-11-30）**：hold 期不再丢帧——帧进入有界缓冲，窗口结束补投给播放引擎；显式清 hold（用户硬打断/退出/让步传 0）仍丢弃缓冲，避免打断后又冒旧句。真浏览器复测（Chromium + 真 Web Audio）：hold 覆盖整轮时 4 帧全部缓冲、窗口结束 2 句全部起播。原「丢帧」实现的问题在于：每句恒 2 帧，尾句后面没有帧能再触发恢复，于是整句永久丢失。

**仍然**：F 只能解释「尾句没播」，**解释不了「下一轮才念出来」**——被丢弃的帧不会重播。因此该症状仍可能是两种成因叠加（F 丢句 + 用户把下一轮首句误听成上一轮尾句），或另有「延迟起播」机制（下一轮 `warm()` 恢复被挂起的 AudioContext 时，已调度但未走动的 source 一起响起），需现场数据区分。

## 全量静默丢句点审计（2026-11-30，逐点核查）

「最后一句不播」虽然只暴露一个症状，但能造成静默丢句的入口有多处。为确认没有第二处同族缺陷，按调用链逐点核查并给出处置：

| # | 位置 | 触发条件 | 判定 | 处置 |
|---|---|---|---|---|
| 1 | 客户端 `readAloud=off` | 关闭朗读 | 合理 | — |
| 2 | 客户端会话不匹配 / 多标签非 owner | 多标签页 | 合理（防叠播） | — |
| 3 | 客户端拒绝线 `rejectSeqUpTo` | 用户打断/停止朗读后的在途帧 | 合理 | — |
| 4 | **backchannel hold** | 外放回声被判成用户附和 | **缺陷**（整句吞掉，且结构性只吃最后一句） | **已修**：缓冲 + 到期补投；skip/dispose 丢弃缓冲 |
| 5 | 拼帧 `chunkId` 校验 | SSE 丢帧 | 合理（宁少一句不播坏音频） | 已有 `tts-drop-sentence` 诊断 |
| 6 | 空音频（0 字节） | 合成成功但无内容 | 合理 | — |
| 7 | B7 容器校验 | 未知容器且无 audio/* MIME | 合理，但**原来静默无痕** | 已补 `tts-drop-container` 诊断 |
| 8 | **AudioContext 被系统挂起** | 设备休眠/独占设备/策略挂起，且恰好发生在「尾句已调度未走动」窗口 | **缺陷**（静默到下一轮首个帧才补响） | **已修**：resume 看门狗（≤5s 重试）+ **statechange 监听**（覆盖「调度完成之后才被挂起」，真 Chromium 实测 0.9s 内自愈），skip/dispose 停止 |
| 9a | **定时器被节流**（后台标签页） | Chrome 隐藏页把 setTimeout 节流到分钟级；hold 补投与挂起恢复都依赖定时器 | **缺陷**（同一句要等到下一轮首个帧/可见时才响） | **已修**：后续帧到达时**同步**补投已过期缓冲（保句序）、visible 时补投 + 恢复上下文；定时器只做兜底 |
| 9 | **`<audio>` 降级链卡死** | 降级后媒体元素既不 ended 也不 error | **缺陷**（`fallbackBusy` 永久为真，此后全静默） | **已修**：按「时长 + 宽限」推进并记 `tts-fallback-stall` |
| 10 | `decodeAudioData` 失败 | 浏览器解码器不认该容器 | 合理（降级 `<audio>`） | 连续 2 次粘滞降级（既有） |
| 11 | 宿主 tap 未生效 | 非语音会话 / `readAloud=off` / purpose 流 | 合理 | — |
| 12 | 宿主 `muted()` / `turnGen` 变化 | 用户停止朗读、焦点离开 | 合理（用户意图） | — |
| 13 | 宿主队列上限 500 | 病理性积压 | 合理（有告警） | — |
| 14 | 宿主单句重试耗尽 | 引擎/网络持续失败 | 合理（显式 `tts-skip` 提示） | — |
| 15 | 宿主空音频丢弃 | 合成成功但无内容 | 合理 | — |
| 16 | 宿主 epoch 变化（cancel） | 打断/让出 | 合理 | — |

结论：#4 / #8 / #9 是三处**会静默吃掉内容**的真实缺陷，已全部修复并有回归锁（`hold-no-loss`、`hold-clear`、`audio-context-resume`、`fallback-stall-guard`）。其余入口均为用户意图或「宁少不坏」的保守守卫，保留。

## 真实链路 E2E 证据（2026-11-30，dsh 0.2.2-rc.5）

用仓库既有隔离 E2E（`scripts/full-e2e.sh` + `smoke-voice-chain.mjs --loop`）在**真实宿主**上跑通
「真语音 → 识别 → 自动发送 → 真 LLM（OpenRouter）→ 真 Edge TTS → 浏览器真实起播」：

| 版本 | final 句帧 | 真实起播 | 结论 |
|---|---:|---:|---|
| **v0.7.47（含修复）** | 4 | **4** | 每句都起播，含最后一句 ✅ |
| v0.7.46（修复前，同环境对照） | 2 | 2 | 该环境无回声/hold 触发，不暴露缺陷（说明缺陷依赖环境触发条件，与三机制结论一致） |
| **v0.7.47 + once 模式** | 6 | **6** | once 模式同样每句起播，且回复读完后自动退出（`hasHeldAudio`/`drained` 交互无回归） |
| 修复后 + 真 Chromium 挂起实验 | 2 已调度 | 2 | 调度完成后 `ctx.suspend()` → statechange 看门狗 0.9s 内恢复 running |
| **v0.7.48 + dsh 0.2.3-alpha.3** | 6 | **6** | 跨宿主版本复验：新 alpha 线同样每句起播（含尾句），说明修复不依赖单一宿主形态 |

`smoke-voice-chain.mjs --loop` 已新增**永久断言**：`final 句数 == 真实起播次数`（通过包装
`AudioBufferSourceNode.start` 计数），覆盖「帧到齐但最后一句不播」这一整类回归；旧版只断言
「收到音频帧且 tts-error=0」，对尾句丢失是盲的。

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
