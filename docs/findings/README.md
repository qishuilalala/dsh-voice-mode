# findings —— 当前未闭环的验证记录

只保留仍影响当前版本判断的报告；已修复问题的过程数据留在 Git 历史。

| 文件 | 事项 |
| --- | --- |
| [2026-12-31-issue99-local-model.md](2026-12-31-issue99-local-model.md) | Issue #99：A 固定缓存离线文档、B 自定义本地流式 Zipformer2 模型（B1、B2 均已 Codex ACCEPT，未发布）、C 微软 Speech Pack 不承诺；待 Windows 真机、硬内存与强杀回收验收 |
| [2026-12-30-issue95-intermittent-attachment.md](2026-12-30-issue95-intermittent-attachment.md) | Issue #95 后续：图片附件偶发未插入的假设验证、附件变化写回修复、基线清理与回归（v0.7.67） |
| [2026-12-27-voice-review.md](2026-12-27-voice-review.md) | v0.7.64 接管复核：#95 与 PR #94 的真实输入层对照、旧 Kokoro 语音表结论更正、默认测试付费调用事件、录音/播放顺序及平台复验范围 |
| [2026-12-15-adversarial-review.md](2026-12-15-adversarial-review.md) | v0.7.54 发布面与设置链路复核；另见 12 月 27 日对慢定稿的复核 |
| [2026-12-22-issue-88-english-streaming-asr.md](2026-12-22-issue-88-english-streaming-asr.md) | Issue #88 英文流式识别发布核验、v0.7.57 修正与真机保留项 |

新发现命名 `<YYYY-MM-DD>-<topic>.md`；数字必须绑定版本/配置/样本，并标明是否真机。真实录音不进入公开仓库。
