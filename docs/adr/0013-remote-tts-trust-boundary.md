# ADR-0013：远程 TTS 信任边界

- 状态：已接受（PR #66，2026-11 起；后续扩展见补记）
- 日期：2026-11

## 决策

- `ttsEngine: openai` 支持任意 `POST /v1/audio/speech`；逐句请求，`rate` 映射 `speed`，情感标签剥离。
- 配置在宿主侧 `openaiTts`（baseUrl/apiKey/model/voice/responseFormat/timeoutMs/instructions）；密钥只在 host 内存与出站 Auth 头，**不进浏览器 bundle**；设置卡片可填的 key 写宿主 0600 文件，GET `/settings` 只回空串/布尔，支持 `clearSecrets`。
- `fallback: vits | kokoro`：远程失败/慢时该句及随后 30s 走本地；打断 abort 不算失败。
- `baseUrl` 只接受 http(s)，拼接幂等；未配置时 `ready=false`。
- 后续 `openaiTts.apiKeys` 按预设存 key，优先级 `apiKeys[预设id] > apiKey`；信任边界不变，`/presets`、`/config`、日志均不含 key，错误片段经 `redact.ts` 脱敏。

## 后果

朗读文本会发送到用户自填端点（含鉴权头），需信任该端点；本地回退避免整句静默。实现与测试见 `src/tts-openai.ts`、`tts-mimo.ts`、`settings-view.ts` 及对应测试。
