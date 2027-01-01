# Issue #99 本地模型：固定缓存离线说明、自定义流式 Zipformer2 与微软 Speech Pack 边界

> 固定模型缓存与自定义中文流式 Zipformer2 已随 [v0.7.70](https://github.com/qishuilalala/dsh-voice-mode/releases/tag/v0.7.70) 发布。分发核验见 [STATE](../rules/STATE.md)。自定义模型从 `5f63b93` 的隔离实验接入宿主（`6e85cf6`、`bbefdbe`），后续补充宿主强退回收、Linux 内存限制和 [Windows 桌面运行时验收](https://github.com/qishuilalala/dsh-voice-mode/pull/100)。第 4 节区分运行时实测与尚未覆盖的真机环境。

## 1. 诉求与范围

| 线 | Issue #99 诉求 | 本次处理 | 状态 |
| --- | --- | --- | --- |
| **A** | 本地固定模型缓存与离线复用缺少说明，用户不知道如何复用已下载模型 | 插件中英 README 增补 `cacheDir` 默认路径、固定清单、锚点/校验/重下/降级、离线准备与清理边界；根 README 导航补入口 | Windows 官方 Electron 已验证 v0.7.69 冷启动、缺件、清单摘要不符和恢复，断网采用应用层模拟 |
| **B** | 希望指定另一套本地模型目录（自定义 encoder / decoder / joiner / tokens） | 宿主配置 `customStreamingAsr`（host-only），仅覆盖 `zh` 流式识别，限定为本地 sherpa-onnx 流式 Zipformer2 目录；独立子进程加载，失败不静默回退内置 `zh` | 已合入 `main`，验证结果见第 4 节 |
| **C** | 询问能否使用 Windows 自带的微软 Speech Pack 模型 | 取得中文 Speech Pack 1.0.21.0 样本做只读加载与图结构检查；不能通过改目录复用，**不作兼容承诺**；报告的 1.0.23.0 未实测 | 仅答复与证据，不进入实现 |

**本次范围外**：微软 Speech Pack 适配、任意 RNN-T / CTC / Paraformer / NeMo、自定义 SenseVoice、`en` 自定义模型、多模型槽位、目录选择器/路径 UI、运行期热切换、自定义目录下载/修复/清理/复制、共享可写/同步/网络盘、通用 RPC/多进程池/sidecar。

## 2. 第一性原理与第三方样本证据

### 2.1 固定缓存离线（A）

- 模型来源固定为插件清单（仓库 + 文件 + SHA256），`cacheDir` 是宿主配置；离线复用即提前以 `<cacheDir>/<组织>/<仓库>/<文件>` 准备好文件。
- 加载时逐文件校验固定 SHA256；缺件会尝试下载，摘要不符会尝试删除并重下；离线且无法补齐时按能力降级（SenseVoice 回退流式定稿、VAD 缺失影响端点/打断）。因此文档写“尝试”而非“一定删除重下”，离线前须备齐且摘要一致。

### 2.2 微软 Speech Pack 样本（仅 1.0.21.0）

样本：`/tmp/issue99-ms/model`，`AppxManifest.xml` 标明 `Identity Version="1.0.21.0"`；Issue 报告者机器为 `1.0.23.0`，本次未取得、未实测。

与标准 sherpa-onnx 2.0.4 流式 Zipformer2 的差异（只读检查；`/tmp/issue99-inspect.py`、`/tmp/issue99-meta.py`）：

- **metadata 为空**：encoder / decoder / joiner 三个 ONNX 的 `metadata_props` 均为 `{}`；标准 sherpa 模型含 `model_type=zipformer2`、`comment=streaming zipformer2` 等。
- **直接加载失败**：用 sherpa-onnx 2.0.4 的 OnlineRecognizer 指向微软三图与 `tokens.list`，进入 NeMo 分支并报 `'vocab_size' does not exist in the metadata`，WASM 以 `exit(-1)` 终止宿主进程（`/tmp/issue99-c-load.log:1-10`；`/tmp/issue99-b-load.log:1` 记录静音解码返回空文本的对照）。
- **IO/状态不同**：微软 encoder 输入为 `cache_frames`、`inp_cache_k/v`、`inp_cache_cnn`，输出 `hidden_state`、`oup_cache_*`、`oup_lid`、`oup_ci`；decoder 输入 `prev_label` + LSTM `h0/c0`，输出 `h1/c1`；joiner 输入 `enc_hidden`(512) / `dec_hidden`(1024)。标准 Zipformer2 使用另一套 `cached_key/val/conv` 状态与 decoder token 上下文。微软 decoder 还含 2 个 `com.microsoft` 域节点。
- **词表语义不同**：`tokens.list` `wc -l` 为 14,437 但末行无换行，实际 14,438 项，末项 `<blank>`，与 joiner 输出 14,438 一致；该布局不能直接当作 sherpa `tokens.txt` 使用。
- 结论：缺少的是状态管理与图契约，补 metadata、改文件名或换绑定都不能解决，需要独立运行时适配；本次不承诺支持。

### 2.3 两套本地中文流式模型与子进程烟测

- **模型 1**：内置中文缓存复制改名到 `/tmp/issue99-custom`（`enc.onnx` / `dec.onnx` / `join.onnx` / `vocab.txt`）。四文件 SHA256 与内置 `csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30` 完全相同，只算接线样本，不是独立来源。
- **模型 2**：公开 HF `csukuangfj/sherpa-onnx-streaming-zipformer-multi-zh-hans-int8-2023-12-13` 下载到 `/tmp/issue99-model2b`；模型卡未标 license，仅作本地验收、不入仓。四文件 SHA256 见 `/tmp/issue99-model2b.sha256`：

| 模型 2 文件 | SHA256 |
| --- | --- |
| `encoder-epoch-20-avg-1-chunk-16-left-128.int8.onnx` | `96c4670136522ecf59da5fbbf9029b6c765d54a041f7a4ada914603b38f18002` |
| `decoder-epoch-20-avg-1-chunk-16-left-128.onnx` | `93f0df50c2834fe225bbabd664d59fc2488b15736fbc6acaabddec3188dea9b4` |
| `joiner-epoch-20-avg-1-chunk-16-left-128.int8.onnx` | `7fa442b8b35b1ab217dbceadb57a7da5388ee445c6c722eab576a57071e0dcea` |
| `tokens.txt` | `6722bd1585f46f84456b29c3550a343a3cc375b971645773c02ed8e0b4e2405c` |

B1 真实子进程 + VITS 合成短句结果（Linux、WASM、sherpa-onnx 2.0.4；该路径直接驱动 ASR 子进程，不经过 SenseVoice）：

- 模型 1：init（路径/ONNX 校验、加载、0.5s 静音探针）约 2.7–3.0 秒；段 A 首个非空 partial 约 130ms；空包 final 保留「散步」；reset 后同 streamId 与新开流逐字一致。
- 模型 2：init 约 2.0–2.4 秒；首个非空 partial 约 70ms；空包 final 保留「散步」；reset 后同 streamId 与新开流逐字一致。
- VITS 合成带随机性，句末语气词可能为「吧」或「啊」；测试固定校验实词尾词「散步」与 reset/新流逐字对照。最终验证见 `/tmp/b2r5b-lead-full.log` 与 `/tmp/b2r5-lead-asr-child.log`（28 项）。

**`model_type=zipformer2` 不能区分流式/非流式导出**：它只说明图类型；因此子进程 init 除了要求 encoder metadata 含 `model_type=zipformer2`，还必须实际建流、喂 0.5s 静音、执行至少一次 `decode` 并 `getResult` 作为短解码探针；探针失败即拒绝。真实语音、尾词和段边界另行验证，不能用静音探针替代。

**坏模型的宿主风险**：直接在主线程加载不兼容模型会让 sherpa WASM 以 `exit(-1)` 终止宿主（`/tmp/issue99-c-load.log:8-10`，最终退出码 255），主线程 `try/catch` 无法恢复。B1 因此把自定义模型移入独立 fork 子进程（最小环境变量、清空 `execArgv`、仅 JSON IPC），子进程退出后宿主同 PID 仍可响应。宿主强退时的回收验证与内存限制见第 4 节。

## 3. 实现摘要

### 3.1 B1 隔离实验（提交 `5f63b93`，6 个文件）

- `src/asr-local-model.ts`：路径/归属校验（本机绝对目录、四个互异单层基名、拒绝 `..`/UNC/设备/ADS/保留名/尾点尾空格/符号链接与重定向、常规文件、与 `cacheDir` 及受管仓库互含拒绝）、ONNX TensorProto 外部数据与嵌套深度扫描、encoder `model_type=zipformer2` 校验；稳定错误码 `local_model_*`，不带出路径。
- `src/asr-child.ts`：ESM 子进程入口，四 op（`init` / `feed` / `reset` / `shutdown`）；init 校验、加载、0.5s 静音探针；feed 按 streamId 增量 `accept`、排空 `decode`、final 补尾并释放；失败流标记到 reset；错误只回稳定码。
- `src/asr-child-client.ts`：父端 fork/IPC 客户端（请求 id 匹配、超时/退出/发送失败统一回收子进程、迟到消息忽略、错误仅稳定码）。
- `test/asr-custom-model.test.mjs`（15 项）、`test/asr-child.test.mjs`（当前 28 项，含两套真实模型与 VITS；B1 验收时 26 项，B2 增加 reset 与协议回归）、`scripts/test-files.txt` 登记。

### 3.2 B2 产品接入（提交 `6e85cf6` + 修订 `bbefdbe`，Codex 内部 ACCEPT）

**改动文件**：

- 源码：`src/index.ts`（`CustomStreamingAsrConfig`、Config schema、`parseCustomStreamingAsr`、apply 快照、warmup 分流、`/models/retry`）、`src/asr-host.ts`（自定义实例/状态/终态失败、按流 reset、warmup/retry、`modelStatus`）、`src/asr.ts`（终态失败停止本段重试/自动发送；段身份与 `noAutoSend`）、`src/client.tsx`（终态失败作废在途纠错/发送意图、空定稿、附件与既有草稿守卫）、`src/errors.ts`（新增两个 `HostErrorCode`）、`src/settings-form.tsx`（状态行与重试按钮）、`src/strings.ts`（中英文案）。
- 构建/打包：`build.mjs`（新增 `src/asr-child.ts` → `lib/asr-child.mjs`，`sherpa-onnx` 与 `node:*` 外置；`lib/index.d.ts` 增 `CustomStreamingAsrConfig`）、`package.json`（`files` 加 `lib/asr-child.mjs`）、`tsconfig.json`、`scripts/test-files.txt`、`scripts/verify-install.sh`（检查 `lib/asr-child.mjs` 存在并可 import）、生成物 `lib/asr-child.mjs` / `lib/index.js` / `lib/index.d.ts` / `lib/client.js`。
- 测试：新增 `test/asr-custom-host.test.mjs`；更新 `asr-host-rebuild`、`asr-lifecycle-races`、`asr-streaming-model`、`finalize-concurrency`、`host-security-behavior`、`package-install`、`issue93-autosend-e2e`、`voice-writeback`、`asr-child`、`helpers/mic-renderer`。

**配置行为**：

- 宿主 `Config.customStreamingAsr?: { dir, encoder, decoder, joiner, tokens }`，全部为字符串，缺省（`undefined`）走内置；schema 接受任意值后由 `parseCustomStreamingAsr` 归一，显式空值/缺项/非法值（含 `''`、`false`、`[]`、数字、路径字符串等）为 `invalid`，自定义 `zh` 明确失败且 schema 不回显原值。
- 仅 `zh` 槽位：`streamingAsrModel=en` 时仍走内置 Kroko；不进入 `VoiceSettingsSchema` / 设置覆盖层 / 客户端引导载荷 / SSE / `/config` 路径字段。
- `apply()` 时解析并固定快照；修改配置需重启宿主或重新加载插件；无运行期热切换。手动重试只重读同一配置。
- 接口：`createAsrRuntime` 新增 `customStreamingAsr` 快照与仅供测试的 `customAsrChildOptions` 注入；`retryModel('asr')` 对自定义目标返回 `boolean | 'pending'`；`/models/retry` 对确定无效配置返回 `200 {ok:false}`，对可重试目标启动即回 `202`，最终结果由状态轮询显示。
- 受管路径：`customManagedPaths` 传 `cacheDir`、固定流式模型仓库（zh/en）、VAD、SenseVoice，以及 VITS + Kokoro int8/fp32 的受管目录；防止自定义目录与缓存/模型仓库重定向互含。

**状态与错误码**：

- `ModelStatus.asr` 增加 `source: 'builtin' | 'custom'` 与 `custom: { target, active, state, reason }`；`target`/`active` 只是固定标签（`builtin` / `custom` / `none`），不含路径；`state` 为 `off` / `idle` / `loading` / `ready` / `failed`；`reason` 为稳定码（如 `custom_config_invalid`、`custom_model_external_data`、`custom_model_unsupported`、`custom_child_timeout`），不携带路径。确定立即无效的配置在未加载时直接报告 `failed/custom_config_invalid`。
- HTTP `/asr`：加载中仍为 202；配置/模型不可用 503 `asr_custom_unavailable`；段子进程失败 503 `asr_custom_segment_lost`；段超时 504 `asr_custom_segment_lost`。响应只给固定错误消息。
- 内置 `asr.ready` 保持“文件存在”语义不变；自定义就绪看子进程 init + 探针回执。
- 冷启动失败、子进程死亡或段超时：该段写入失败终态，同 epoch 重试直接返回同一错误，不重建流/不补喂半段；下一新段才允许一次受控重建。并发 final 复用同一结果。
- 来源等待结束后重新核对代际、段身份与已缓存终态；旧请求不得串取新代文本，旧候选失败不得覆盖已活跃/已定稿的段。
- 旧实例只服务旧段/在途定稿；新段按当前目标选源（`en` 即使旧自定义段仍持有引用也走内置 Kroko；自定义 `zh` 失败不回退旧 `en`/旧 `zh`）。
- `/models/retry` 对自定义 `zh` 只读校验并启动子进程，不下载、不写盘；进行中合并返回 202；设置面板轮询状态，显示“待加载/加载中/不可用”并保留重试按钮（加载中禁用）。自定义目录不进入下载/修复/清理路径。
- 终态失败的旧段仍可正常落稿，但不再自动发送；不设置会话级禁发，后续新段仍可正常自动发送。空定稿、附件变更、既有草稿守卫、在途 LLM 纠错与按住滚段均有独立边界处理。

**子进程协议与上限**：

- 单个子进程（`lib/asr-child.mjs`，由宿主 bundle 定位）；JSON IPC + base64 Float32LE；四 op 为 `init` / `feed` / `reset` / `shutdown`；子进程环境按白名单构造，清空继承 `execArgv`，不传凭据。
- 父端默认上限：请求 pending 最多 **2**（1 在途 + 1 等待）；排队原始 PCM 最多 **8 MiB**；单条编码后 IPC 消息最多 **12 MiB**；单次回执文本最多 **64 KiB**；单段累计样本最多 **60s @16 kHz**。
- 超时默认：init 30s、final 20s、partial 4s、reset 1s、shutdown 1s。reset 入队余量用单调时钟叠加前面排队请求的剩余时限，避免长队/墙钟跳变误杀；宿主按实例登记待清理流并在队列释放后继续按 `streamId` 清理。
- 模型文件：单文件 ≤ 512 MiB、四文件合计 ≤ 768 MiB；ONNX 嵌套深度 ≤ 64、消息数上限 1,000,000；探针 0.5s 静音；自定义 `zh` 尾垫 0.5s（与内置 zh 一致）。
- 片段：每段固定来源、实例与子进程代际；`reset` 按目标流/整场；子进程死亡或协议错误回收整代，父端不把旧实例误用于新段。

## 4. 验证证据与未验证项

**已验证（Linux，均为实现/回归证据，不是发布验收）**：

- B1：`/tmp/b1-custom-lead5.log:17` 通过 15 项（含微软样本只读拒绝）；`/tmp/b1-child-lead5.log:32` 当时通过 24 项；后续 B2 回归扩展到 28 项。B1 源码 strict `tsc` 与 `verify-client` 见 `/tmp/codex-issue99-b1-review6.log`（Codex 第六轮复审判 **ACCEPT**）。
- B2：Codex 第五轮复审判 **ACCEPT**（`/tmp/codex-issue99-b2-review5.log`）；主代理复跑 `/tmp/b2r5b-lead-full.log` 全量 **131/131 个测试文件通过**。其中 `asr-custom-host` 全部用例通过（覆盖无配置内置 zh/en、坏配置下 en 可用且 zh 不回退、自定义经 child、并发 final、SenseVoice 优先级、zh↔en 段边界、死亡/超时/解码错误终态与下一段恢复、warmup 不下内置模型、retry 合并与旧实例保留、dispose 撞 init、vadOnly、HTTP 202/503/504、modelStatus 无路径、reset 按流清理、长队 reset、配置入口、TTS 受管路径、并发 final、来源等待代际、自动发送/纠错边界）；`asr-child` 28 项（两套真实模型 + VITS）、`asr-custom-model` 15 项、`asr-host-rebuild` 13 项、`asr-streaming-model` 12 项、`host-security-behavior` 68 项、`finalize-concurrency` 27 项、`issue93-autosend-e2e` 15 项、`voice-writeback` 148 项、`package-install` 14 项。
- 打包安装：`/tmp/b2-r5-verify-install.log` 显示打包产物在 pnpm 严格安装策略与 npm 全新安装下均通过，入口与 `lib/asr-child.mjs` 加载成功；`/tmp/b2r5-build.log` 生成 `lib/asr-child.mjs` 等产物；`/tmp/b2r5-drift.log` 记录 7 个入库产物一致；`/tmp/b2r5-verify-client.log` 42 项通过；`/tmp/b2r5-lead-typecheck.log` host + client `tsc --noEmit` 通过。
- 两套真实模型 VITS 短句尾词「散步」与 reset/新流逐字对照在最终全量中通过（`/tmp/b2r5b-lead-full.log`）；固定断言不依赖随机句末语气词。

**macOS arm64，Node 22.24.0（2027-01-01）**

- 从 npm 取回 `dsh-voice-mode@0.7.69`，核对包摘要与 [当时的 STATE](https://github.com/qishuilalala/dsh-voice-mode/blob/14a6537/docs/rules/STATE.md) 一致。该包支持 `cacheDir`，不含 `customStreamingAsr`。在中文带空格的缓存目录中，用包内 `verifyCachedModel` 分别核对中文流式模型四个文件，缺件、错误内容均返回 false，匹配清单时返回 true。这只验证缓存判定，不覆盖 Windows 断网冷启动。
- 用模拟的宿主注册接口分别加载 npm 正式包与本地构建，关闭 SenseVoice，拦截并拒绝 `fetch`。正式包中，`tokens.txt` 缺失或摘要错误时，模型重试均尝试联网并返回 `ok: false`，恢复文件后无需联网即成功。候选构建的自定义模型从 `loading` 进入 `ready`，未调用 `fetch`。自定义目录缺少 encoder 时，运行时返回 503，未回退到内置中文。
- 宿主为自定义识别子进程保留独立管道。子进程在导入 sherpa 前启动工作线程监听管道断开，即使识别占住主线程也能结束自身进程。分别让模拟库在导入、创建识别器和解码时同步阻塞，确认进入阻塞后再强制结束临时宿主。对照 `43d6531` 在导入和解码两种情形下 900 ms 后子进程仍存活，修复版均已退出。
- 在 Node 18.20.8、22.24.0、24.21.0 各用一次真实中文模型，在加载期间强制结束临时宿主，三次均确认子进程退出。正常关闭对照的退出码均为 0。
- 用 macOS 官方 DeepSeek Harness 0.4.0-rc.2 的 Electron 运行时以 `ELECTRON_RUN_AS_NODE=1` 执行 `test/asr-child.test.mjs`，31 项通过，包含两套真实模型和 VITS 合成短句。覆盖进程通信、尾词和流重置，未操作桌面界面，也未测真人识别准确率。
- 在独立 Node 进程中以 `--max-old-space-size=64` 加载上述模型并完成 0.5 秒静音解码。V8 报告堆上限 112 MiB，进程常驻内存仍从 86 MiB 升到 366 MiB。这是单次观测，不能据此为不同模型选定额度。仅限制 JS 堆无法满足加载前的进程内存上限。

**Linux arm64，隔离虚拟机，内核 6.12.123，Node 22.24.0（2027-01-01）**

- 宿主与识别子进程使用普通用户 UID 1000。管理员事先准备同一委托树中的宿主组和专用子组，仅授予迁移权限。设置 `DSHVM_ASR_CGROUP` 时，子进程在导入 sherpa 前自行加入目标组。未设置时沿用原行为。限制适用于整个目标组，不覆盖迁移前的 Node 启动开销，也不代表所有安装默认受限。
- 用同一套真实中文模型，在 `memory.max` 为 1 GiB 的组完成加载、静音解码和正常退出。切到 64 MiB 组，内核记录 `oom_kill` 增加 1，识别子进程收到 `SIGKILL`。同一宿主进程仍存活，切回 1 GiB 组后可再次加载和解码。两档额度用于对照实验，不是生产推荐值。
- 上限为 `max`、无迁移权限、目标为宿主组、含 `..`、目录缺失或变量为空时均拒绝启动。强制结束正在加载真实模型的临时宿主后，专用组在 3 秒内清空。回归测试另覆盖同步导入、创建和解码阻塞。

**Windows 进程限制与验收范围（2027-01-02）**

- [Windows Server 2025，Node 22.24.0](https://github.com/qishuilalala/dsh-voice-mode/actions/runs/53163561515/job/164629375743) 在 `c12fe7a` 通过 30 项，含中文空格路径、junction 与尾点目录别名、同步阻塞时宿主强退回收。该次没有 VITS 缓存，跳过两项语音测试，当时还没有 Job Object 限制。
- 现有实现用 Windows Job Object 把每个自定义识别进程的提交内存限制在 2 GiB，在导入识别库前加入并回读限制。仅在 x64、ARM64 的识别子进程使用同架构的 Koffi 3.6.0 平台包。通用包的安装脚本会使 pnpm 11 严格安装失败，平台包没有安装脚本。直接使用平台包依赖其原生接口，升级需在 Windows 复跑。测试在加载时查询实际 Job 并验证小额申请成功、超限申请失败。
- [Windows 桌面验收](../../.github/workflows/asr-desktop.yml) 安装固定摘要的官方 Windows x64 桌面端，使用 Electron 的 Node 模式和真实中文模型验证子进程。单独用正式包的模型重试接口模拟断网，覆盖缺件、坏摘要和恢复。只在临时目录操作，不改个人缓存。该任务不涉及桌面界面、真实麦克风或用户目录 ACL。
- [Windows Node 22](https://github.com/qishuilalala/dsh-voice-mode/actions/runs/53167008767/job/164640227062) 在 `feab704` 上通过 32 项。[官方桌面端 0.4.0-rc.2](https://github.com/qishuilalala/dsh-voice-mode/actions/runs/53167008727/job/164640226268) 的 Electron 44.11.5 / Node 24.22.3 通过 33 项，使用分发入口 `lib/asr-child.mjs`。两者均实测 4 KiB 申请成功、超额提交被系统拒绝、平台绑定缺失时不加载模型，以及 junction、尾点别名和三种阻塞时强退回收。
- 桌面运行时以模型 1 识别 VITS 合成短句，识别出「散步」，重置与新流输出一致。模型 2 未在该运行器上测试。`v0.7.69` 正式包在独立进程冷启动时无下载请求。缺词表和摘要错误时各有两次网络请求被拦截，恢复后零请求加载成功。

**npm 正式包 v0.7.70（2027-01-02）**

- 从官方 registry 下载，包摘要与发布日志及 registry 元数据一致。25 个文件逐一核验，7 个构建产物与标签提交 `3555b1f` 的本地重建结果相同。
- macOS 官方 Electron 44.11.5 与仅启用回环网卡的 Linux arm64 虚拟机均通过模拟宿主调用正式包的模型接口。固定缓存冷启动、恢复后重试均为零下载。缺词表和摘要错误均加载失败。macOS 另测自定义目录缺词表时返回 `custom_model_missing`，补回文件后同一宿主重试进入 `ready`，没有下载请求。
- Linux 普通用户在预设 64 MiB 组内加载自定义模型，内核仅终止识别进程，宿主报告 `custom_child_exited`。改用预设 1 GiB 组后同一宿主重试成功。单独用正式包子进程入口复验，在加载中强制结束临时宿主，本次观测到专用组在 21 ms 后清空。

**适用环境与未验证项**

- 官方 Windows x64 安装包在 Windows Server 2025 CI 已验证 `ELECTRON_RUN_AS_NODE`、子进程与识别链路。尚未在用户的 Windows 11 桌面通过实际界面、个人目录权限和麦克风验证，Windows ARM64 也未实测。
- Linux 仅验证了预设 cgroup v2 的部署，未配置时没有额外硬上限。部署到具体宿主前须核对其内存组和额度。
- 微软 Speech Pack 1.0.23.0 未取得/未测。
- A 的 Windows 缺件、摘要错误与恢复采用应用层断网模拟，未切断 Windows 物理网络。
- 本轮以官方运行时、真实模型、合成语音及模拟宿主复核可交付功能。未验证的桌面交互和硬件环境单列，不据此承诺全平台兼容。

## 5. 范围外与复验方法

**范围外**包括微软 Speech Pack、任意第三方 RNN-T/CTC/Paraformer/NeMo、SenseVoice 自定义、`en` 自定义、多模型槽位、目录选择器、热切换、共享/同步/网络盘、自定义目录的下载/修复/清理/复制、用户自填 SHA、全量 ONNX 算子/metadata/词表 ID 校验、磁盘快照与模型文件描述符传递。

**复验方法**

在 `plugin/dsh-voice-mode` 运行 `node test/asr-custom-host.test.mjs`、`node test/asr-custom-model.test.mjs`、`node test/asr-child.test.mjs`。发布前复跑 `pnpm run build && pnpm run typecheck && pnpm test`、`bash scripts/verify-install.sh` 及仓库根目录的 `git diff --check`。Windows 官方运行时验收见 [ASR desktop 工作流](../../.github/workflows/asr-desktop.yml)。
