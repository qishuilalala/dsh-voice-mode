# 架构决策记录（ADR）

| 编号 | 决策 | 状态 |
| --- | --- | --- |
| [0001](0001-native-aec-primary.md) | 原生 AEC 优先，自研 NLMS 仅兜底 | 已接受 |
| [0002](0002-dual-version-compat.md) | 注入锚点取版本交集 + 脚本化双向兼容验证 | 已接受 |
| [0003](0003-server-side-vad.md) | 打断 VAD 维持服务端 Silero；下沉客户端为未实施提议 | 已接受（提议保留） |
| [0004](0004-realtime-transport-deferred.md) | 维持 HTTP 上行 + SSE 下行；WebSocket 方案 deferred | 提议 / Deferred |
| [0005](0005-acoustic-regression-harness.md) | 离线声学回归基准与可测参数 | 已接受 |
| [0006](0006-barge-in-auto-degrade.md) | 打断模式自动探测降级（`detect` 默认） | 已接受 |
| [0007](0007-emotion-tag-dsl.md) | 情感/非语言标签 DSL（本地引擎已实现，Edge 未实现） | 已接受（部分） |
| [0008](0008-yield-semantics.md) | 让位语义 Phase 1 + 4 层 prompt 方案 | 已接受 Phase 1 |
| [0009](0009-plugin-settings-self-persistence.md) | 插件设置自持久化覆盖层 + HTTP 端点 | 已接受 |
| [0010](0010-i18n-official-locale.md) | 绑定官方 locale，双语词典，host 只发错误码 | 已接受 |
| [0011](0011-bundle-msedge-tts-inline.md) | 内联 msedge-tts 及其依赖 | 已接受 |
| [0012](0012-barge-in-salvage.md) | 打断语音抢救，默认开（I10 豁免） | 已接受 |
| [0013](0013-remote-tts-trust-boundary.md) | 远程 TTS 信任边界与密钥隔离 | 已接受 |
| [0014](0014-voice-direction-2026-11.md) | 2026-11 方向：P1 可靠性优先 + TTS 扩张 | 已接受 |
| [0015](0015-asr-replacements-stopgap.md) | 误听词文本替换表（权宜） | 已接受 |
| [0016](0016-client-replay-cache.md) | 客户端内存重播缓存 | 已接受 |
| [0017](0017-streaming-asr-model.md) | 流式识别模型按语言选择（zh 默认 / en Kroko） | 已接受 |
| [0018](0018-noise-gate-and-echo-tail.md) | 噪声门限固定 + 默认采集端降噪；尾窗 400ms（Issue #93） | 已接受 |

原则：只记录仍在约束代码的决策、后果和边界；详细测量与历史过程看 Git 历史。引用代码优先用符号名，不写易漂移的行号。
