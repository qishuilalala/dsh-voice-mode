# 术语表

| 术语 | 含义与位置 |
| --- | --- |
| **AEC** | 声学回声消除。浏览器原生 `echoCancellation` 优先（Chrome 为 AEC3）；失效时用 `src/aec.ts` 的 NLMS 兜底。 |
| **参考信号 / far-end** | AEC 用的播放内容参考，来自客户端参考池按墙钟对齐；见 `src/client.tsx` 的参考池。 |
| **残差 / residual** | AEC 后仍留在麦克风信号中的回声 + 用户语音；`echoLevels().residualRms`，诊断行 `resid`。 |
| **回声地板 / echo floor** | 纯回声期残差的慢均值，只在播放期且非双讲时更新；`src/asr.ts` 的 `echoFloorRms`。塌到 0 是自打断常见根因。 |
| **残差峰值 / echo peak** | 残差的峰值保持值，约 0.4s 慢衰减；门控用它而不是瞬时值。诊断行 `peak`。 |
| **回声门控 / echo gate** | `echoPeak > echoFloor × 10^(echoGateDb/20)`；默认 6 dB。原生 AEC 生效时通常不靠它。 |
| **双讲 / double-talk** | 用户与 TTS 同时发声；冻结 AEC 自适应与地板更新，防滤波器/地板被带偏。 |
| **VAD / isSpeech** | Silero 语音活动检测；检测通道阈值 0.35，端点 VAD 0.5；`src/asr-host.ts` 下发。 |
| **确认窗 / confirmFrames** | 播放期连续命中检测帧才触发打断；`interruptLevel` 0/1/2 → 3/2/1 帧。 |
| **hardBreak** | 打断时取消当前回合/队列并停止播放。与让位（pauseAtBoundary）正交。 |
| **让位 / backchannel** | 用户回应“嗯/对”（英文模式另有 `okay`/`right`）时跳过当前句、短暂停帧，不取消整轮；由 `backchannelYield`/`yieldMs` 控制。 |
| **打断抢救 / salvage** | `bargeInSalvage`：把语音起点前约 250ms 的预录音频并入新识别段，避免吞掉句首。 |
| **端点 / finalize** | VAD 判定一句结束后的定稿。`silenceMs` 驱动端点；定稿后固定再等 1200ms 自动发送。 |
| **epoch** | 每次打断递增的队列纪元；旧 epoch 的音频/任务全部丢弃。 |
| **流式模型 / streamingAsrModel** | `zh`（zipformer2）或 `en`（Kroko，约 71MB）；只影响流式阶段，SenseVoice 定稿仍自动识别语言。 |
| **SenseVoice / ITN** | 整段定稿重译模型；ITN 将口语数字/日期/金额转为书面格式。 |
| **唤醒词** | `toggle` 模式待机时的可选触发词；命中后剥离词头并继续同段命令。 |
| **待办/已接受 ADR** | 设计决策记录；索引见 [ADR](adr/README.md)。 |
