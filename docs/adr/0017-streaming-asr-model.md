# ADR-0017 流式识别模型按语言选择（`streamingAsrModel`）

> 状态：已接受（Issue #88 实现，随 v0.7.56 发布；v0.7.57 追加英文体验/切换可靠性修正）。流式阶段选项，不改变 SenseVoice 定稿的自动语种判断。

## 背景

英文用户说话时，实时字幕/草稿先出现中文串（issue #88 示例「波斯的扎克伯斯特」），几秒后 SenseVoice 定稿才纠正为英文；最终草稿正常时发送内容不受影响，但唤醒词、backchannel 让位与端点提示都读流式 partial，且关闭/失败/超时 SenseVoice 时错误文本会进入发送内容。

根因已核实：流式链路固定加载 `csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30`（`src/asr-host.ts` 的 `MODEL_REPO`），其词表以中文为主；`src/asr-host.ts` 的定稿尾垫固定 0.5s。批 7M（`4532b48`）删除 `recognitionLanguage`，正因为旧字段只锁 SenseVoice 定稿语言，不能改变流式模型（见 ADR-0003 的「为什么砍 recognitionLanguage」记录）。

约束：

- 默认中文用户的行为必须逐字节保持（I10）；英文只能是显式选项。
- 不引入自动语种检测、双语单模型或双 recognizer 常驻；那会扩大模型体积/内存或制造不稳的切换。
- 流式模型切换不能打断在途段或在途 finalize（I1：旧 recognizer 引用不可被提前 free）。
- 运行时下载模型必须锁 revision + SHA-256、可镜像、可预取，且许可事实可追溯。

## 决策

- 新增设置 `streamingAsrModel: 'zh' | 'en'`，默认 `'zh'`；文案/字段名强调它只控制**流式阶段**（实时字幕、唤醒词/让位、SenseVoice 关闭/失败时的回退定稿），**不**恢复旧的 `recognitionLanguage`，SenseVoice 仍固定 `auto`。UI 位于设置「高级 → 识别与口语」，用分段控件呈现中文/English。
- `en` 固定映射 Kroko 英文流式模型 `csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06`，四个文件均锁 revision `572aaf4e2e0c603c3fc2a574d096e755a178faa1` 与 issue 核对过的 SHA-256；`zh` 清单不变。默认 `zh` 不产生任何新下载。
- 定稿尾垫按**段创建时的模型**固化：`zh` 0.5s、`en` 1.5s（Kroko 在 0.5s pad 下漏尾词，1.5s 才稳定；`zh` 对 pad 不敏感，避免给中文路径增加解码时间）。
- 模型切换按「下次识别」生效：设置 getter 实时读值；`getRecognizer` 只在没有引用中的 feed（含 finalize 等待）、没有进行中段时切换；否则继续用旧模型，待旧段/定稿结束后的下一次调用再切。引用计数覆盖 `getRecognizer` 返回值到 `feed` 结束（含 `finalizeP` 等待；`reset` 清空 finalizing 登记后仍由引用计数保护）；`getRecognizer` 用串行链避免并发 free/create。**目标模型文件未缓存时在后台准备（不阻塞旧 recognizer 继续服务），模型就绪后的下一次空闲识别切换；新 recognizer 创建成功后才 free 旧实例，创建/下载失败均保留旧模型**。模型权重按语言分别缓存，不自动清理；`modelStatus`/`retryModel`/`warmup` 跟随当前设置。
- 英文专属体验（v0.7.57，仅 en 生效）：`okay`/`right` 可触发短应答让位（默认中文路径仍 ≤4 且不新增词）；英文连词（and/but/or/so/because/then/also/plus）在英文段的端点确认升到 800ms；纯拉丁短唤醒词（<5 字符，如 `Hey D`）不再走 1 编辑距离容错，避免普通英文句误唤醒（`Hey D` 的精确前缀仍命中）。客户端经 `/config` 获知 `streamingAsrModel`，默认/旧宿主缺字段时按 zh 处理。
- `scripts/prefetch.mjs` 加英文模型条目并锁 revision；`prefetch-pins` 守卫扩展为同时解析 `EN_MODEL_REPO/EN_MODEL_FILES`。
- 许可：Kroko 为 Banafo 社区模型，上游只公开标注 CC-BY-SA，模型卡未写版本、`LICENSE` 文件为空；这是**许可版本未确认**的开放项，不隐藏。运行时只下载未修改权重、不随包分发；在 `NOTICE`/README 记录 Banafo 署名、转换仓库、CC-BY-SA 链接与未修改事实。自动生成的第三方包声明文件仍只由生成器管理 npm 内联包，不手改。**最终取舍（2026-12-22）**：在运行时下载、署名与许可链接齐全的前提下保留 Kroko 作为 `en` 默认；上游版本确认保留为发布后开放项，若维护者/法务要求确定版本，再改用 Apache-2.0 的 en-2023-06-21（修改 `STREAMING_MODELS.en` 的仓库/文件/尾垫表）。
- 明确不做：自动检测/热切换、双语模型、`senseLanguage`/`recognitionLanguage` 语言锁、默认改英文、按 UI 语言推断、额外的模型选择器或配置层。

## 后果

- 英文用户得到可读的英文 partial（实测英文 TTS 40 条 clean/noisy：Kroko WER 0%/1.8%，现行 zh 模型 105.6%/103.2%，CJK partial 从 38/40 降到 0/40），默认中文路径零行为变化；关闭 SenseVoice 时也使用所选流式模型。
- 代价：Kroko partial 更新中位约 1.25s（zh 0.36s），英文实时字幕/唤醒/让位感知更慢；模型约 71MB，缓存同时存在时约 480MB（zh 167 + en 71 + SenseVoice 239 + VAD 2 MB）；1.5s pad 每段多约 50–110ms 解码。中英混说时只能选主要语言；英文模型对中文输出英文/乱码，仅在 SenseVoice 开启且成功时由定稿救回。
- 许可风险：CC-BY-SA 版本未确认；若维护者要求确定许可，替换为 Apache-2.0 的 `en-2023-06-21`（约 190MB，实测 TTS WER 5.4%/8.4%，cadence 约 0.32s）只需改 `STREAMING_MODELS.en` 的仓库/文件/pad 表；两者真实人声样本各有胜负（LibriSpeech 20 条：en-2023 3.3% vs Kroko 8.7%，但 LibriSpeech 是 en-2023 训练域；编码助手 TTS 上 Kroko 明显更好），不能断言 Kroko 对真实口音必然更好。
- SenseVoice 锁定语言是独立议题：本次实测 auto→锁 `en` 仅有极小差异（clean 1.4%→1.2%，noisy 2.2%→2.0%，中文 8/8 相同），不足以纳入本 issue；另立议题并做真机 A/B。

## 依据

- Issue #88（https://github.com/qishuilalala/dsh-voice-mode/issues/88）与独立核验：HF API revision/tree/LFS 摘要四文件一致；Kroko 4 文件 71,047,214 B（下载口径 71.0 MB）；`en-2023-06-21` 190MB、Apache-2.0。
- 独立实测（Node 22.23.3，WASM `sherpa-onnx` 2.0.4，1 线程；8 句 × 5 音色 = 40 条 clean + 40 条 noisy，非 issue 原 80 条）：见 `docs/findings/2026-12-22-issue-88-english-streaming-asr.md`。
- 源码：`src/asr-host.ts` 的 `STREAMING_MODELS`/`getRecognizer`/`ensureModels`/`Segment.padSec`/`modelStatus`；`src/index.ts` 的 `streamingAsrModel` schema/getter；`src/settings-form.tsx` 的 `streamingAsrModel` 行；`src/strings.ts` 的 `streamingAsrModelLabel`；`scripts/prefetch.mjs` 的 `EN_ASR_REV`；`test/asr-streaming-model.test.mjs` 的 `createAsrRuntime` 行为用例、`test/prefetch-pins.test.mjs` 的 `EN_ASR_REV` 校验。
- 许可：Banafo/Kroko-ASR 模型卡（CC-BY-SA，版本未标明）、csukuangfj 转换仓库、FunASR MODEL_LICENSE、HF 模型卡；`NOTICE`。
