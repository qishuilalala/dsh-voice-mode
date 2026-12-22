# L4 真实 LLM → 朗读回归

`npm run verify:l4`（`test/l4-real-llm.mjs`）验证「真实 LLM 回复文本 → MiMo 合成 → 音频容器格式/延迟 → 输出不含凭据」。

- 凭据：`DSHVM_MIMO_API_KEY` / `MIMO_API_KEY` / 运行中 dsh 环境；LLM 支持 `DSHVM_LLM_*`、`OPENROUTER_API_KEY`、`DEEPSEEK_API_KEY`。
- 缺凭据时输出 `SKIP` 并 exit 0；**跳过不是通过**。默认 CI 不跑真调用，避免把第三方费用带进 CI。
- 不覆盖：麦克风收音、回声、打断、浏览器播放与听感；这些仍由 [must-verify-manually.md](must-verify-manually.md) 覆盖。
