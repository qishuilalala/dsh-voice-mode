# QA 与验收

- [must-verify-manually.md](must-verify-manually.md)：发布前必须人工/真机复核的最小清单。
- [TEST-SYSTEM.md](TEST-SYSTEM.md)：自动化测试分层与复验命令。
- [offline-gates.md](offline-gates.md)：真实 VITS→ASR 离线门禁结果（非真机替代）。
- [l4-real-llm.md](l4-real-llm.md)：真实 LLM→朗读闭环的可选回归。

自动化测试命令：`cd plugin/dsh-voice-mode && pnpm run typecheck && pnpm test`。真实麦克风、听感与多口音无法由自动化替代。
