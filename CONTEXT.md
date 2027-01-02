# dsh-voice-mode —— 开发者上下文

> 当前心智模型；历史与“为什么”看 [ADR](docs/adr/README.md) 和 Git 历史，任务/发布状态看 [STATE](docs/rules/STATE.md)，用户说明看 [README](README.md) / [插件文档](plugin/dsh-voice-mode/README.md)。本文件只保留仍在代码中生效的约束，不追写批次流水账。

## 是什么

DSH 语音双工插件：浏览器采集 16kHz 音频 → 宿主本地流式识别（zipformer2）与整段定稿（SenseVoice）→ 草稿按静音或按键发送 → 宿主旁路观察模型回复并按句朗读 + 字幕 → 开口或按键打断。默认朗读走 Edge，本地 VITS / Kokoro 可选。

## 主链路

```
采集/AudioWorklet → 回声门控（原生 AEC 优先，NLMS 兜底）
 → 宿主 ASR/VAD → partial 上屏 / finalize 定稿 → 草稿 → 自动发送或按键发送
 → llm/stream 旁路 → 分句 → TtsQueue（重试/epoch）→ SSE 音频帧 → 播放 + 字幕
 → 播放期 VAD 检测 → 确认打断（hardBreak）或短应答让位
```

## 关键不变量

- **AEC/门控**：浏览器原生 `echoCancellation` 生效时旁路自研 NLMS；原生失效才用 `src/aec.ts`。门控使用播放期残差峰值 vs 回声地板（`echoGateDb`）；检测 VAD 阈值 0.35、端点 VAD 0.5；打断计数只在播放期累积。`detect` 模式探测不到原生 AEC（或运行时证据表明不可靠）时，朗读期降为按住/按键打断。录制端 `noiseSuppression` 默认开（Issue #93 真机数据；置 false 恢复 L0 线性回声路径；AGC 始终关）；TTS 播放结束后 `ECHO_TAIL_MS=400ms` 内仍按 isPlaying 处理（尾音窗；900ms 会吞掉短回复，已回退）。DSP 细节见 ADR-0001/0003/0006。
- **段生命周期**：宿主按 `sessionId`→epoch 维护段；finalize 幂等，带并发守卫；客户端对瞬时失败有界重试。主动取消时跳过旧序号，不能阻塞下一段。被动收口超时后只将成功返回的定稿交还原会话。`reset`/切会话/隐藏标签页后仍由引用计数保护在途 finalize，不得提前 free recognizer。
- **流式识别模型**：`streamingAsrModel` 默认 `zh`，`en` 用 Kroko（约 71MB，尾垫 1.5s；zh 尾垫 0.5s）。模型切换在旧段/在途 finalize 结束后、且新模型就绪时发生；未缓存时后台准备并继续用旧 recognizer；新 recognizer 创建成功后才 free 旧实例。英文 backchannel (`okay`/`right`) 与英文连词端点只按 `en` 段生效。见 ADR-0017。
- **唤醒词**：仅 `toggle` 待机时生效。匹配为 `startsWith` 快路径 + 有界容错慢路径；纯拉丁且 <5 字符的唤醒词不走 1-edit 容错（防普通短句误触发）；命中时保留同段命令并剥离词头；朗读期不把 TTS 回声收入待机段。单字词不走慢路径。见 `src/wakeword.ts`。
- **发送与端点**：端点 VAD 使用 `silenceMs`；定稿写入草稿后固定再等 1200ms 自动发送（与 `silenceMs` 解耦）；到点检查在途定稿、草稿版本、附件、按住状态、播放和自动发送配置，不得因 `eng.state === 'speech'` 丢弃已定稿文本（Issue #93）；真实新开口由 onState/onPartial（含空 partial）取消计时并保留 pending，新段空定稿/短噪声弃段后由 onState 恢复，草稿已改写则放弃恢复；并发定稿保序缓冲未清空前不得恢复（`hasPendingFinals`），非空定稿开始即清旧 pending。连续段累积为一条消息。按住说话遵守自动发送开关，持续聆听中的 Ctrl 主动松手可以立即发送。连词/长句可延长端点确认；英文连词仅 `en`。
- **草稿归属**　普通草稿替换临时尾。引用、附件、文件引用及引用投影只预览字幕，定稿按 `captureInsertion` 的最新坐标调用 `insertText`。临时文字先上屏后才出现引用/附件时，只在能证明原临时尾未被改写时原位替换或撤尾；切走再切回会话也清残留临时尾，无法证明时保留找回，不猜删用户文本。受保护输入绕开整篇替换、整稿纠错及纯文字直接提交。写入失败或识别期间换附件时保留原话，禁止提交旧草稿。找回内容按会话隔离，限当前页面内 16 个会话。
- **切换与重试**　宿主返回当前段实际使用的流式模型，旧宿主才回退到客户端段首设置。普通收口替换匹配的临时尾。超时才返回的结果需手动插入，禁止自动发送。跳句只影响当前句，停止朗读影响本轮余下内容。无进展超时仍是单次模式的退出条件。
- **纠错**：`llmCorrect` 默认关，发送前整条纠错；可设独立 `llmCorrectProvider`/`llmCorrectModel`/`llmCorrectReasoningEffort`（空 = 沿用宿主默认模型；provider/model 同时非空才启用），失败/超时回原文；`/correct` 仅回原文或纠错文本，不改主对话模型。
- **播放与让位**：`TtsQueue` 单句有重试预算与 epoch 打断；过时帧丢弃。朗读期短应答让位（`backchannelYield`）跳过当前句并短暂停帧，真说话则升级为 hardBreak；打断抢救（`bargeInSalvage`）把语音起点前的预录内容拼回新段。播放门分支不得 `return` 跳过末尾轮询（已回归守卫）。
- **空闲**：朗读、模型回合运行只续期不刷新活动基准；`idleTimeoutMinutes` 默认 5 分钟；最后真实用户活动后 2 小时为软上限；隐藏标签页仍续期。
- **安全**：`/voice-mode/*` 默认仅回环；状态/设置写入检查同源与来源；密钥只存宿主 `0600` 设置文件，接口仅返回布尔状态；错误只回稳定码，客户端走 `errorText()`；日志不得输出密钥。输入长度、限流、设置写入串行化与清理见 `src/security.ts` / `settings-store.ts` / `settings-http-scope.ts`。
- **兼容**：`engines.dsh` 为 `>=0.1.1-rc.2 <0.5.0-0`；已验证上界 `0.4.1-alpha.2`（矩阵 13/42/39），范围与边界见 [兼容契约](docs/compat-contract.md)。0.1.7+ 用 `$DSH_HOME/voice-mode.settings.json` 覆盖层，旧版走 `ctx.settings.register`；不得把 `settingsScope` 列入 client inject。
- **国际化**：用户可见文案只走 `strings.ts`（zh/en 键一一对应），由 `i18n.ts` 接宿主 locale；UI 文件禁止中文字面量（`strings-coverage.test.mjs` 守卫）。
- **本地 TTS**：模型就绪以 spec 文件存在且 SHA256 匹配为准；Kokoro 当前不要求/不预取 `espeak-ng-data` 语音表（锁定的 `sherpa-onnx-node@2.0.4` 忽略 `dataDir`，使用双语 lexicon）；`int8/fp32` 分目录缓存；Kokoro 为原生依赖，Electron 下探测独立 Node（`DSHVM_NODE`），失败给出可操作提示并回退。见 ADR-0009/0011/0013。

## 代码地图

- `src/index.ts`：插件 `apply`、路由/SSE、单活会话、设置 schema。
- `src/asr.ts` / `wakeword.ts` / `aec.ts`：采集、门控、打断、唤醒词。
- `src/asr-host.ts` / `sense-worker.ts`：宿主流式 ASR、定稿、VAD 检测、模型管理。
- `src/tts-*.ts` / `online-tts.ts`：朗读队列与引擎（Edge/OpenAI/MiMo/VITS/Kokoro）。
- `src/client.tsx` / `settings-form.tsx` / `strings.ts`：界面、设置、双语。
- `src/settings-store.ts` / `settings-view.ts` / `security.ts` / `redact.ts`：设置持久化与安全。
- 测试在 `plugin/dsh-voice-mode/test/`；开发与验证命令见 [CONTRIBUTING](CONTRIBUTING.md)。

## 诊断

- 控制台 `[dsh-voice] build=<hash>` 与开启 `dsh-voice-mode.telemetry` 后的状态条诊断行（delay/floor/resid/peak）。
- `npm run bench:echo-gate`、`npm run analyze:fixture -- <file>`、`localStorage['dsh-voice-mode.record']=meta|full`；录制与分析说明见 [fixture-recording](docs/fixture-recording.md)。
