# ADR-0007：内联情感/非语言标签 DSL

- 状态：已接受（本地引擎已实现；Edge 路径未实现）
- 日期：2026-09-14

## 决策

- 文本中的标签：`<break Nms>`、成对 `<whisper>…</whisper>`、`<laugh>`、`<sigh>`、`<emphasis>`；大小写不敏感，未知标签按字面保留。
- 本地 VITS/Kokoro 在 `src/emotion.ts` 解析，并在 `src/tts-local.ts` 合成 PCM 后处理（段间插入静音、whisper 段降增益）；`<laugh>/<sigh>/<emphasis>` 目前剥离不朗读。
- Edge 的 `<mstts:express-as>` 原始 SSML 路径暂不实施；不 fork msedge-tts。
- 不引入新依赖，不改变“逐句合成”和 epoch 取消语义。

## 后果

- 本地引擎获得停顿与耳语能力；Edge 默认路径仍为中性朗读。
- 标签必须成对/带单位；不完整的标签保守降级。相关测试见 `test/emotion-integration.test.mjs`。
