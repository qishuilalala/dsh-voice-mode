# Issue #88 英文流式识别选项：第一性原理核实、对抗性审查与实测

> 状态：已随 `v0.7.56` 发布（2026-12-22）；`v0.7.57` 补丁追加真实验证发现的切换可靠性、英文唤醒/让位/端点与中英文体验修正；线上宿主已重启并复核 v0.7.57。真实麦克风/口音/噪声验收与 Kroko 许可版本确认仍未完成，保留为后续复核项。
>
> 日期：2026-12-22。范围：issue #88 的模型、数据、许可与接入方案；不改默认中文路径。
> 方法：5 个只读子角色（产品第一性原理 / ASR 运行时架构 / 设置-UI-i18n / 模型实测 / 许可与供应链）+ 主会话源码核对与真实模型端到端复核。实测仅用 TTS 与官方小样本，**未做真实麦克风/口音/回声验收**；未复现 issue 的原 80 条语料。

## 1. 结论

- Issue 描述的**故障链成立**：流式模型固定中文 → 英文语音的 partial/实时字幕是中文乱码；SenseVoice 定稿成功时最终草稿被纠正，但唤醒词、backchannel、端点提示读 partial；SenseVoice 关闭/失败/超时时错误文本会成为最终文本。
- 最小正确范围是**流式阶段的语种/模型选择**，默认中文、英文显式开启；不是恢复旧的 `recognitionLanguage`，不是默认改英文，不是双语单模型或自动检测。
- 推荐并已采用的英文模型是 **Kroko**（固定 revision + SHA-256）；TTS 数据下准确率/体积/速度均优于 Apache-2.0 的 en-2023-06-21。但真实人声小样本两者互有胜负，**不能断言 Kroko 对真实口音必然最好**；发布时未完成真机复测，仍需后续真机复核。
- 风险已登记：Kroko 上游只写 CC-BY-SA、未标版本、`LICENSE` 为空；当前仅在运行时下载未修改权重并加署名；若要消除版本不确定性，可改选 Apache-2.0 的 en-2023-06-21（代价：190MB、TTS WER 约 2 倍、cadence 约 0.32s）。
- 默认中文行为零变化；英文选项下 1.5s 尾垫、约 1.25s partial cadence（实时字幕滞后感）是显性代价。

## 2. 核实结论（issue 主张逐条）

| 主张 | 核实 | 证据 |
| --- | --- | --- |
| 流式模型固定中文 | ✅ | `src/asr-host.ts` `MODEL_REPO`；当前模型词表以中文为主 |
| 定稿尾垫 0.5s（`:725`） | ✅ | `src/asr-host.ts` `sampleRate / 2` |
| 批 7M `4532b48` 删除 `recognitionLanguage`，ADR-0003 记录 | ✅ | `git show 4532b48`；ADR-0003 |
| 现行 `BACKCHANNEL_WORDS` 有 `ok` 无 `okay` | ✅ | `src/asr.ts` 词表 |
| `CONJUNCTION_TAIL` 仅中文 | ✅ | `src/asr-host.ts` |
| en-kroko 仓库/revision 存在，四文件 SHA/体积与 issue 一致 | ✅ | HF API/tree/LFS：encoder 70,092,599 B、decoder 617,488 B、joiner 336,817 B、tokens 6,310 B；合计 71,047,214 B；SHA 与 issue 四个值一致 |
| en-2023-06-21 存在、Apache-2.0、约 190MB | ✅ | HF API：190,180,941 B int8 四文件；license: apache-2.0 |
| 只改模型常量与 pad 即可 | ❌ | 目录、下载/状态/retry/预热、prefetch、设置、测试均绑定单一当前模型；还需安全切换与状态跟随 |
| issue 的 80 条 WER 表可精确复现 | ❌（仅方向） | 原 80 条语料/脚本未公开；本次 40+40 条自建 TTS 上 Kroko 0%/1.8%（issue 7.2%/4.4%/10.1% 的总体口径不同），现行 zh 105.6%/103.2%（issue ~120% 两栏），排名方向一致 |
| 「比较了 8 个流式模型」 | ⚠️ | issue 表格为 6 个流式模型 + 1 个离线 SenseVoice 参考 |
| Kroko 许可 CC-BY-SA | ⚠️ | Banafo 模型卡称社区模型 CC-BY-SA；未写版本、`LICENSE` 为空；HF 元数据 `license: other / license_name: test` |
| 真实口音下 Kroko 最好 | ❌ 未验证 | 官方 `test_wavs` 仅 3–4 条，两种模型互有胜负；无真实麦克风数据 |

## 3. 第一性原理与方案取舍

最小成功链：用户说话 → 可读的 partial/实时字幕 → 可选唤醒/让位 → 可编辑定稿 → 发送 → 回复朗读。英文用户的失败在**第二环**，不在定稿环节；因此改 SenseVoice 语言锁或定稿逻辑修不了实时视图。旧 `recognitionLanguage` 被砍正是因为只锁定稿语言，流式模型仍会输出中文；本 issue 恢复它只会重复失败。

备选方案对比：

- **默认改英文**：牺牲中文用户（Kroko 对中文输出英文乱码），不可接受。
- **双语单模型（bilingual-zh-en）**：issue 的 TTS 数据 WER 34.5%，中英都不如专用模型；体积 199MB；不选。
- **自动语种检测/热切换**：需要 LID、双 recognizer 或热切换策略，中英混说不稳定，内存/复杂度高；不选。
- **只扩充 `recognitionLanguage`**：不能改变流式模型；历史已证明；不选。
- **显式流式模型选项（采纳）**：默认中文、英文用户主动选择；只影响实时字幕/唤醒/让位/回退定稿；SenseVoice 定稿仍自动。代价是混说需选主要语言，英文 partial 更新较慢（约 1.25s）。
- **英文后处理（okay/连词）**：v0.7.56 不纳入（保持默认中文零行为变化）；v0.7.57 改为仅 en 生效后补入（见下）。**SenseVoice 语言锁**影响定稿语义、需独立 A/B，排除。

## 4. 独立实测（模型子代理，2026-12-22）

环境：Node 22.23.3、`sherpa-onnx` WASM 2.0.4、1 线程、100ms chunk、逐 chunk `getResult()`、最终 pad。语料：8 句 × 5 音色（Edge Aria/Guy/Sonia + Kokoro af_maple/bf_vale）= 40 clean + 40 noisy（SNR 12dB 带限噪声+hum+轻混响）；**非 issue 原句**。WER 忽略大小写/标点；CJK 每字计 1 token。

| 模型 | 文件合计 | clean WER | noisy WER | clean CJK partial | 句尾 pad 最优 | partial 更新中位 | RTF（WASM 1线程） | 加载后 RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| en-kroko | 71.0 MB | 0.0% | 1.8% | 0/40 | 1.5s（0.5s 时 clean 3.8% / noisy 4.8%） | 1.25s | 0.095 | 233MB |
| en-2023-06-21 | 190 MB | 5.4% | 8.4% | 0/40 | 0.5/1.5s 相同 | 0.32s | 0.215 | 358MB |
| zh-int8（现行） | ~167 MB | 105.6% | 103.2% | 38/40（noisy 37/40） | 0.5/1.5s 相同 | 0.36s | 0.334 | 345MB |

补充：

- Kroko 1.5s pad 相比 0.5s 每段多约 57–112ms 解码；zh 模型上 pad 不改变结果。
- 中文 TTS（8 条）：zh 模型字符错误约 0.67%（clean/noisy 各 1/150）；Kroko 8 条均输出英文乱码（无法用于中文，只能作英文选项）。
- SenseVoice auto vs 锁 `en`（40 clean / 40 noisy）：clean 1.4%→1.2%，noisy 2.2%→2.0%；8 条中文完全相同。差异不足以纳入本 issue。
- 真实人声小样本（官方 test_wavs，3–4 条）：Kroko 与 en-2023 互有胜负，不支持「Kroko 明显最好」的外推；没有真实麦克风、口音与回声数据。
- 公开真人朗读补充（LibriSpeech dummy validation，20 条真实人声、clean）：en-kroko 1.5s WER **8.7%**（0.5s 10.0%），en-2023 **3.3%**（0.5s 3.1%），现行 zh **101.8%**；两英文模型 CJK partial 均为 0。Kroko 输出带大小写与标点，en-2023 输出全大写、无标点。该集合是 en-2023 的训练域（LibriSpeech/GigaSpeech），不能用它单独推翻编码助手 TTS 语料上的排序；但它证明 Kroko 并非对真实朗读也必然更优。
- issue 的绝对 WER/RTF 未复现（机器、语料、pad 清单不同）；但「英文专用模型消除 CJK、Kroko 在 TTS 上更准更小更快、zh 模型对 pad 不敏感」四条方向均复现。

## 5. 许可与供应链

- Kroko 为 `csukuangfj` 转换的 Banafo/Kroko 社区模型；Banafo 卡称 CC-BY-SA、未写版本，LICENSE 为空。**若按 CC-BY-SA 4.0 文义**（版本未确认），未修改权重的运行时下载不触发 ShareAlike 到代码/输出；仍需署名与许可链接。已写入 `NOTICE`（含 Banafo 模型卡与 CC-BY-SA 4.0 链接；README 指向 NOTICE），明确 MIT 不覆盖权重、未修改、Banafo 与转换仓库来源。**版本未确认是发布时保留的开放项，保留为后续复核**。
- 补充核查（2026-12-22）：Kroko 的引擎代码仓库 `kroko-ai/kroko-onnx` 为 Apache-2.0，但该许可不覆盖模型权重；若干独立社区文档（如 Red Panda Transcribe、AetherSDR）把 Kroko 社区模型标为 CC BY-SA 4.0，上游模型卡本身仍未写版本。**最终决策**：保留 Kroko 作为 `en` 默认（运行时下载、署名/链接齐全），把上游版本确认保留为发布后开放项；若要求确定许可，切到 Apache-2.0 的 en-2023-06-21（代价见上）。
- en-2023-06-21 / en-2023-06-26 为 Apache-2.0；前者准确率/体积/cadence 实测见上；若许可必须确定，切换仅改 `config` 中的模型表。
- 四文件固定 revision `572aaf4e…`；`models.ts` 的 `ensureModelFile` URL 构造支持 revision；`prefetch` 同步锁 revision 并加入 `prefetch-pins` 守卫；hf-mirror 对同一 revision 返回 206。
- 双模型缓存：zh 167 + en 71 + SenseVoice 239 + VAD 2 ≈ 480MB；未自动清理旧流式模型。
- 现有 `THIRD_PARTY_NOTICES.md` 由生成器管理 npm 内联包，不能手改；运行时模型归属写入 `NOTICE`。SenseVoice 的 FunASR 模型许可与 zh 模型 Apache-2.0 一并说明。

## 6. 对抗性审查（固定桶）

### Blocker

- 无代码级 blocker（聚焦测试与真实模型端到端已通过）。
- **发布时仍未闭环**：真实麦克风/多口音/噪声/回声验收未做；Kroko 许可版本未确认。维护者决定先发 v0.7.56 并在发布说明/NOTICE 明示这两项风险，后续继续复核；不得据此宣称真实口音/法务风险已验收。

### Important

1. Kroko partial 更新约 1.25s（zh 0.36s），实时字幕与唤醒/让位感知变慢；1.3s cadence 是产品显性代价，需真机体感确认。
2. 中英混说仅能选主要语言；`en` 下中文 partial 会乱码，只有 SenseVoice 成功定稿才能救回；SenseVoice 失败时最终文本也会错。
3. 模型切换必须 defer 到旧段/在途 finalize 结束；已用引用计数 + 串行链 + `Segment.padSec` 避免 UAF/double-free；需持续运行生命周期测试。
4. 许可版本与署名；如不能接受，切 Apache-2.0 en-2023-06-21（体验/体积代价见上）。
5. 真实人声样本中 en-2023 不输 Kroko（LibriSpeech 20 条 3.3% vs 8.7%）；TTS 数据不能证明 Kroko 对所有真实口音最优。LibriSpeech 是 en-2023 训练域，但这一反证足以阻止「Kroko 真实口音必然更好」的断言。
6. 双模型缓存约 480MB；用户切换语言后旧模型不会自动回收；prefetch 会多下载 71MB。

### Minor

- issue 的「8 个模型」与表格数量不符；「只改常量与 pad」不准确；WER 绝对值和 RTF 受语料/机器影响不可精确复现。
- 英文 `okay`/连词扩展在 v0.7.56 未纳入；v0.7.57 以 en 门控补入：`okay`/`right` 仅 en 命中（中文仍 ≤4），英文连词仅 en 段升档、带词边界并允许尾标点（防 `sand`/`command` 误命中）。
- `modelStatus` 的 ASR 行现在显示当前语言；切换语言后状态会显示新模型文件，而当前在途段仍用旧模型（下次识别语义）。
- `bench-asr.mjs` 未加入 en-kroko/pad 对比入口；本次实测脚本在 `/tmp`（未入库）。

### Open Questions

- 维护者是否接受 CC-BY-SA 社区模型（版本未标）/是否要求先确认许可或改用 Apache-2.0。
- 英文用户能否接受约 1.3s 的 partial 更新；是否应默认选 en-2023 以换 0.3s cadence（准确率更低、体积更大）。
- 真实编码助手口音/噪声语料上两模型的胜负仍未定；LibriSpeech 偏向 en-2023，编码助手 TTS 偏向 Kroko。
- SenseVoice 语言锁是否另立 issue，在真实英文/中文语料上做 A/B。
- 是否需要给 `npm run prefetch` 增加跳过英文模型的开关（当前全量预取多 71MB）。

### Verdict

Issue 方向正确；v0.7.56 范围收敛为**流式模型选项**，v0.7.57 追加仅 en 生效的 `okay`/连词与短唤醒词容错收紧；默认中文零行为变化；代码/测试/真实模型端到端可验证。**Verdict：有条件接受**——真实麦克风/口音验收与许可版本确认仍是发布后复核项；体验型模型对比与 SenseVoice 语言锁另立议题。

### 复核发现与处置（2026-12-22）

- 初版把 `okay`/英文连词全局生效，违反「默认中文零行为变化」；v0.7.56 移除，v0.7.57 改为仅 en 生效后补入。
- 初版在下载新模型前先 free 旧 recognizer，`en` 下载失败会一起失去旧中文识别；已改为新模型就绪后再 free，失败保留旧 recognizer，并补失败测试。
- 补测：在途 finalize + `reset` 后引用计数守卫（防 reset 清空 finalizing 登记后提前 free）、空 final 不留下空会话 map、旧 recognizer 恰好 free 一次且无 free 后调用、prefetch 的 `MODEL_REVS` 实际挂载与逐文件 revision。
- 许可：`NOTICE` 补 Banafo 模型卡与 CC-BY-SA 4.0 链接，并明确版本未确认；findings 改为「若按 4.0」的推定，不视作已确认。
- `prefetch` 保持全量预取（多 71MB），文档不再暗示跟随当前模型；是否加跳过开关列为后续。

### 二次复核发现与 v0.7.57 处置（2026-12-22）

- **切换阻塞旧模型**：`getRecognizer` 在旧 recognizer 存在、目标模型文件未缓存时会 `await ensureModels`，下载慢/失败时所有 partial/final 排队，旧 zh 一并冻结（且每 60s 重试重复阻塞）。v0.7.57 改为：缺文件时后台准备并继续用旧 recognizer 服务，就绪后的下一次空闲识别再切换；同模型并发 ensure 复用一个 promise。补「下载中/失败不阻塞」测试。
- **创建失败丢旧模型**：初版在 `old.free()` 后才 `createOnlineRecognizer`；若创建抛错旧模型已被释放。v0.7.57 改为先创建新 recognizer，成功后才 free 旧实例；创建失败保留旧模型。补失败注入测试。
- **英文短唤醒词误触发**：`matchWakeWord` 的 1 编辑距离容错把 `The dog…`/`They do…`/`Hey there…` 对 `Hey D` 判命中。v0.7.57 对纯拉丁且 <5 字符的唤醒词关闭容错（精确前缀仍命中）；`hey dash → hey dsh` 的长词容错保留。补负例测试。
- **英文让位/端点缺口**：`right` 在默认 ≤4 上限下不可达、`okay` 不在词表、英文句末 `and/but/so` 只有 200/350ms 窗口。v0.7.57 在 `en` 段启用 `okay`/`right` 与英文连词升档 800ms；中文默认路径仍 ≤4 且不新增词（客户端经 `/config` 获知模型，旧宿主缺字段按 zh）。
- **体验/文档**：设置标题改为「流式识别语言 / Streaming recognition language」，选项用「中文/Chinese」「English」；说明写清首次英文下载、applies 时机与关闭 SenseVoice 的交叉影响；SenseVoice 文案补交叉提醒；模型未下载按钮改为「下载 / 重试」；修正 README 下载时机、补英文用户引导与 Kroko 许可/真机限制；修正 ADR 索引「尚未发布」、ADR 不存在的「上表」与 findings「发布前不应发布」。
- **全链路实测**：临时宿主（真实 `apply`/设置存储/`/settings`/`/models/status`/`/asr`，真实 zh/en/VAD/SenseVoice 模型）验证设置持久化、非法值不覆盖、重启保留；默认 zh 对英文 partial 为中文、SenseVoice 定稿为英文；切 en 后 partial/final 英文；切 zh 后中文；SenseVoice off/on 均验证；`/config` 下发模型字段。**线上宿主复核**：17:13:39 重启后的 dsh.service 加载 v0.7.57；带本机启动令牌读取线上 `/config` 得 `buildTag=7222e8a`、`streamingAsrModel=zh`，`/settings` 为 zh，`/models/status` 的 asr 为 zh 且 ready=true；线上 POST 设 en 后 `/config` 与模型状态变 en，再设回 zh 并确认恢复。真实麦克风仍待真机验证。

## 7. 已落地范围

- 设置：`streamingAsrModel: 'zh' | 'en'`（默认 `zh`），Config/schema/默认值/getter、设置面板「高级 → 识别与口语」、中英文案、模型状态语言、README/CONTEXT/CHANGELOG。
- 运行时：`STREAMING_MODELS` 模型表（zh/en，en 锁 revision + SHA-256）；按模型 pad（zh 0.5s / en 1.5s）；`getRecognizer` 串行 + 引用计数 + 空闲时切换/释放旧 recognizer；`modelStatus`/`retryModel`/`warmup` 跟随当前模型。
- 英文体验（v0.7.57）：`okay`/`right` backchannel 与英文连词端点仅 `en` 生效；纯拉丁短唤醒词关闭模糊容错。
- 预取：`prefetch.mjs` 加入 Kroko 与固定 revision；`prefetch-pins` 扩展解析英文清单。
- 许可：`NOTICE`/README 记录 Banafo/Kroko 署名与未修改事实；不手改自动生成的 `THIRD_PARTY_NOTICES.md`。
- 未做：自动检测、双语模型、SenseVoice 语言锁、默认改英文、额外配置层、真实麦克风验收、bench-asr 更新。

## 8. 验证记录

- 聚焦单测：`test/asr-streaming-model.test.mjs`（9 项：默认 zh/0.5s pad、en/1.5s pad、已缓存时旧段/空 final 后切换、下载中/失败不阻塞旧 recognizer、新模型失败保留旧模型、创建抛错保留旧模型、在途 finalize+reset 引用守卫、modelStatus 跟随、/config 与英文门控接线）、`test/wakeword.test.mjs`（39 项，含英文短词误唤醒负例）、`test/backchannel.test.mjs`（32 项，含 en 门控）、`test/endpoint.test.mjs`（8 项，含英文连词）、`test/prefetch-pins.test.mjs`（7 项，含 revision 挂载/逐文件锁版本）、`test/strings-coverage.test.mjs`（21 项）、`test/settings-doc-consistency.test.mjs`、`test/settings-effective.test.mjs`、`test/asr-host-rebuild.test.mjs` 等均通过；`pnpm test` **124/124 文件**通过（L4 真实 LLM 首跑因 MiMo 合成 32.8s 超 30s 预算失败，复跑 8.75s 通过，属外部延迟波动）。
- 真实模型端到端（`createAsrRuntime`，WASM，senseVoice=false）：英文 Edge 音频经 en-kroko 输出 `Can you check the logs for the desktop app and tell me why the build failed?`；切 zh 后中文音频输出完整中文；`modelStatus` 跟随为 zh。日志中 `asr-ready` 按模型到达；无 CJK 英文残留。
- 真实模型全链路（临时宿主加载真实 `apply`/设置存储，挂真实 zh/en/VAD/SenseVoice 模型，`senseVoice` 关/开分别跑）：`/settings` 默认 zh、写 en 返回 200、非法 `fr` 返回 400 且不覆盖、重启后仍为 en；`/config` 返回 `streamingAsrModel`；`/toggle` + `/asr` 在默认 zh 下英文 partial 为中文、SenseVoice final 为英文；切 en 后 partial/final 为英文；切 zh 后中文；`/models/status` 随设置为 en/zh 且 ready=true。**尚未覆盖真实麦克风/口音/噪声**；线上宿主已重启并核对 v0.7.57（见上）。
- 已运行并通过：`pnpm run build`、`pnpm run check:lib-drift`（6 产物一致）、`pnpm run typecheck`、`pnpm test`（**124/124 文件**）、`pnpm run check:doc-anchors`（与基线精确一致）、`pnpm run check:root-manifest`、`node scripts/check-notices-versions.mjs`。
- 待补：真实麦克风/口音验收、Kroko 许可版本确认、真机体验（1.3s cadence、混合语种）；线上宿主已重启并核对版本/设置读写，但未做真实麦克风录音。

## 9. 证据位置

- Issue：https://github.com/qishuilalala/dsh-voice-mode/issues/88
- 模型：https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06 ；https://huggingface.co/Banafo/Kroko-ASR ；https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-21
- 许可：https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE
- 实测产物（临时，未入库）：`/tmp/issue88-probe/`（result-*.json、*.summary、scripts/、audio/）；端到端：`/tmp/issue88-e2e/run.mjs`。
- 源码锚点：`src/asr-host.ts` 的 `STREAMING_MODELS`/`getRecognizer`/`ensureModels`/`modelStatus`；`src/index.ts` 的 `streamingAsrModel`；`src/settings-form.tsx`；`src/strings.ts`；`src/asr.ts` 的 `BACKCHANNEL_WORDS`；`scripts/prefetch.mjs`。
