# dsh-voice-mode

[![npm version](https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=cb3837)](https://www.npmjs.com/package/dsh-voice-mode)
[![npm downloads](https://img.shields.io/npm/dm/dsh-voice-mode?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-voice-mode)
[![Plugin Security Scan](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml)
[![CI](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square)](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE)

面向 **DeepSeek Harness（DSH）** 网页端与官方桌面端的全双工语音对话插件：在宿主端本地完成流式语音识别并写入可编辑草稿，模型回复生成时按句合成朗读并配实时字幕，朗读期间开口或按键即可随时打断。默认路径无需额外配置语音识别密钥；宿主对话大模型按原有配置计费与联网。

> 收录声明：This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

**简体中文** · [English](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/README.en.md) · [版本记录](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CHANGELOG.md) · [兼容契约](https://github.com/qishuilalala/dsh-voice-mode/blob/main/docs/compat-contract.md)

![dsh-voice-mode 全双工语音对话](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/assets/hero-banner.png)

---

## 核心功能

- **宿主本地流式语音输入（ASR / STT）**：基于 `sherpa-onnx` 运行 `zipformer2` 流式识别与可选 `SenseVoice` 定稿重译（自动标点与数字/日期规范化），边说边出字、实时回填会话草稿；默认停顿约 1.5 秒断句、再静音约 1.2 秒自动发送，也可关闭自动发送仅作语音听写。
- **三种收音交互模式**：支持「持续聆听（`toggle`）」「按住说话（`hold`，支持直接长按麦克风按钮或键盘 `Ctrl` / macOS `⌃ Control`）」「说完就关（`once`）」；可在设置页、桌面右键菜单或触屏 `⋯` 菜单即时切换。
- **五类逐句朗读引擎（TTS）**：默认使用微软 Edge 在线朗读；支持完全本地离线的中文 VITS 与中英混读 Kokoro（103 音色），也支持接入 8 个内置 OpenAI 兼容在线预设（可按预设独立保存 API Key）、自定义端点与小米 MiMo 语音合成；远程服务超时或异常时可自动回退本地引擎。
- **实时字幕浮层与紧凑模式**：朗读期间在右下角展示 4 档字号、3 档最大宽度的实时字幕（移动端避让底部安全区，播毕支持最近 8 句回看）；关闭状态条与字幕后，全部收音、朗读、计时与告警状态可收拢到输入框旁的单个麦克风按钮上。
- **自然打断与短词让位**：朗读期间开口即可终止当前音频与在途合成队列，并通过 2 秒预录环拼回刚开口的前半句语音（防吞字）；随口回应「嗯 / 对」等短词时自动暂停让位 1.5 秒后继续朗读；外放无回声消除环境下可自动切换或手动指定为按住打断。
- **口语纠错与可选唤醒词**：可在设置面板可视化维护识别纠错词表（修正人名、术语与中英混读听错写法），可选开启发送前大模型轻量纠错与待机唤醒词。

![语音模式实录：流式转写 → 停顿发送 → 按句朗读 + 实时字幕](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-voice-flow.gif)

![紧凑形态：语音状态收拢到右下角麦克风按钮](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-compact-ui.gif)

---

## 安装与快速开始

**环境要求**：DeepSeek Harness `>=0.1.1-rc.2 <0.5.0-0`（已实测覆盖 `0.1.1-rc.2` 至 `0.4.1-alpha.2` 的客户端注入锚点、双端类型检查与隔离运行态冒烟；0.3.x/0.4.x 宿主自身要求 Node 24+），Node.js `>=18.0.0`，支持 `getUserMedia` 与 Web Audio 的现代浏览器（Chrome / Edge / Firefox / Safari 16+）或 DSH 官方桌面客户端。

```sh
# 方式一：从 npm 安装（推荐；按实际环境替换 web 等 profile 名称）
dsh plugin --profile web add dsh-voice-mode

# 未全局安装 dsh CLI 时等价写法：
npx -y @deepseek-ai/dsh plugin --profile web add dsh-voice-mode

# 方式二：源码构建安装（使用 Node.js 22.18+ 的 22.x 版本与 pnpm 11）
git clone https://github.com/qishuilalala/dsh-voice-mode.git
cd dsh-voice-mode/plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run build
dsh plugin --profile web add .
```

组合包插件安装或升级后需**重启 DSH 宿主进程**生效。首次进入语音模式并开始识别时会自动按需下载本地中文流式模型（约 160MB）；主要说英语时，请在设置「高级 → 识别与口语」把「流式识别语言」设为 English，首次英文识别会再下载约 71MB 英文模型（Kroko）；可选约 228MB SenseVoice 定稿模型；支持 `.part` 断点续传，状态条实时显示下载进度；中国大陆网络可在设置中将模型镜像填为 `https://hf-mirror.com`，也可提前在包目录执行 `npm run prefetch` 预热缓存（会预取清单内全部模型；离线放置、`cacheDir` 与默认缓存位置见[本地模型缓存与离线复用](#本地模型缓存与离线复用)）。

---

### 带引用或附件时如何听写（v0.7.64）

草稿已有引用或附件时，实时文字留在字幕，定稿在选区末端插入一次，保留原选区内容和引用。此时跳过整稿纠错和直接转发给运行中智能体的路径。部分宿主只提供引用的纯文本投影，普通文字里出现 `> ` 也会启用这项保护。如果临时文字已经上屏后才加入引用/附件，插件会在能确认位置未被改写时原位替换或移除临时尾，避免半句残留。

编辑器拒绝插入、识别期间换了附件，或切页和切会话等待结束后才收到定稿时，到原会话查看保留的文字。可以复制、插入或丢弃，手动插入不会发送。找回区只存在当前页面内存里，最多保留 16 个会话，刷新或关页会清空。识别本身失败时没有定稿可找回。

## 操作手势与快捷键（Windows / Linux 与 macOS 对照）

| 操作场景 | Windows / Linux | macOS | 行为说明 |
| --- | --- | --- | --- |
| 进入 / 退出语音模式 | `Ctrl+Shift+V` | `⌃ Control + ⇧ Shift + V` | 应用内全局切换（注意 macOS 默认使用 `Control` 而非 `⌘ Command`）；可在设置「快捷键」中点「录制」改键或留空停用 |
| 输入框内快速切换 | `Alt+Enter` | `⌥ Option + Return` | 光标在聊天输入框内时切换语音模式，不插入换行，不占用 `Ctrl/⌘ + Enter` 发送键 |
| 持续聆听（`toggle`，默认） | 直接说话；说话中按住 `Ctrl` 立即发 | 直接说话；说话中按住 `⌃ Control` 立即发 | 停顿约 1500ms 断句进草稿、再静音约 1.2s 自动发送；说话时按住 `Ctrl` / `⌃ Control` ≥250ms 松开可立即发送 |
| 按住说话（`hold`）鼠标/触屏 | 按住麦克风按钮 | 按住麦克风按钮 | 未开启语音模式也能直接按住录音。松开后默认发送，关闭自动发送则保留草稿。上滑或按 `Esc` 可取消。 |
| 按住说话（`hold`）键盘 | 进入后长按 `Ctrl`（≥220ms） | 进入后长按 `⌃ Control`（≥220ms） | 按住期间持续收音。松开后默认发送，关闭自动发送则保留草稿。按 `Esc`、切走窗口或组合按键可放弃本段。 |
| 说完就关（`once`） | 说完自动停麦；开启自动发送时播完退出，关闭时保留草稿并退出 | 同左 | 适合单轮提问；朗读期长按麦克风或按 `Ctrl` / `⌃ Control` 打断后会恢复收音并留在语音模式 |
| 打断或停止朗读 | 开口说话 / 按住 `Ctrl` / `Esc` | 开口说话 / 按住 `⌃ Control` / `Esc` | 自动打断下开口即停；手动打断（`manual`）下朗读期按住麦克风或 `Ctrl` / `⌃ Control` 打断；按一次 `Esc` 停止本轮朗读，连按两次 `Esc` 退出 |
| 快捷菜单 | 右键点击麦克风按钮（或菜单键） | 右键 / 双指点按麦克风按钮 | 触屏端点击麦克风旁 `⋯` 按钮（或空闲非按住态长按 450ms），快速切换交互模式、朗读范围、字幕、状态条与自动发送，以及**重播上一句 / 上一轮** |

---

## 设置面板与全部配置项

**所有 dsh 版本通用入口：设置（Settings）→ 语音模式（Voice Mode）**。按宿主版本另有次要入口：

- `dsh <= 0.1.5`：设置 → Plugins → 插件配置 → 语音模式
- `dsh >= 0.1.6-alpha`：左侧 **Plugins** → 已安装的 `dsh-voice-mode` → 详情页「语音模式」卡片（`0.1.7+` 起设置保存在 `$DSH_HOME/voice-mode.settings.json`，权限 `0600`；如需恢复默认，请将文件内容改为 `{}` 而不要直接删除文件）

![四分段设置面板（语音输入 / 朗读 / 显示与交互 / 高级）](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/settings-panel.png)

### 完整设置项说明表（37 项）

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `ttsEngine` | `edge` | 朗读引擎：`edge` 微软在线（默认）/ `vits` 本地中文 / `kokoro` 本地中英混读 / `openai` OpenAI 兼容服务 / `mimo` 小米 MiMo；**即时生效** |
| `kokoroModel` | `int8` | Kokoro 模型精度：`int8`（默认，约 109MB，CPU 推荐）/ `fp32`（约 311MB，高音质）；共用 103 音色；**即时生效** |
| `voice` | 按引擎 | 朗读音色：VITS 5 说话人；Kokoro 103 音色（下拉 + ◀▶ 切换，常用男声 `62/68/75/76` 置顶）；Edge 全量 322 音色；行内「试听」可即时预览；**即时生效** |
| `rate` | `1.1` | 朗读语速倍率（`0.5` 慢速 ～ `2.0` 快速）；**即时生效** |
| `interruptLevel` | `0` | 发声打断灵敏度（服务端 VAD 帧检测 + 回声门控）：`0` 高门槛（3 帧）/ `1` 中（2 帧）/ `2` 低（1 帧） |
| `bargeInMode` | `detect` | 打断方式：`detect` 自动探测原生回声消除（未生效时朗读期自动切为长按打断）/ `auto` 强制开口即打断（耳机推荐）/ `manual` 手动长按麦克风或 `Ctrl` 打断（外放推荐） |
| `echoGateDb` | `6` | 无原生回声消除时的回声门控阈值（`3`–`12` dB）；原生回声消除生效时不参与门控 |
| `silenceMs` | `1500` | 判定一句话说完的静音停顿毫秒数（`500`–`30000`） |
| `idleTimeoutMinutes` | `5` | 无活动自动退出语音模式的分钟数（`1`–`120`；朗读与回合运行计为活动，硬上限 2 小时） |
| `modelHost` | 空（官方源） | 模型下载源覆盖（中国大陆网络可填 `https://hf-mirror.com`）；下次下载即生效 |
| `autoSend` | `true` | 停顿或按住说话松手后发送。关闭后保留草稿。持续聆听时仍可在说话中按住并松开 `Ctrl` 明确发送。即时生效。 |
| `autoResume` | `false` | 切换回上次语音会话时自动恢复进入语音模式（默认关） |
| `mode` | `toggle` | 交互模式：`toggle` 持续聆听 / `hold` 按住说话、松开发送 / `once` 说完一句、回复播完自动退出；**即时生效** |
| `readAloud` | `voice` | 朗读范围：`voice` 仅语音模式下的回复 / `always` 当前可见会话的所有回复（含打字发送）/ `off` 不朗读；**即时生效** |
| `showStatusBar` | `true` | 输入框上方的语音状态条开关；关闭后状态收拢到麦克风按钮旁；**即时生效** |
| `showCaptions` | `true` | 朗读期间右下角实时字幕浮层开关；**即时生效** |
| `shortcut` | `Ctrl+Shift+V` | 进入 / 退出语音模式的全局快捷键（修饰键 + 字母/数字/Enter/Space/Tab，支持面板「录制」，留空停用）；**即时生效** |
| `composerShortcut` | `Alt+Enter` | 光标在聊天输入框内时的切换快捷键（macOS 为 `Option+Return`，不插入换行，留空停用）；**即时生效** |
| `wakeWord` | 空（关） | 待机唤醒词（如「你好小D」，建议 3–4 字）：仅在 `toggle` 模式空闲待机时生效，可与指令连说并自动剥离词头，每句断句或打断后回到待机 |
| `toolBeep` | `false` | 模型调用工具时是否播放轻提示音（默认关） |
| `spokenFormat` | `true` | 仅为当前活跃语音会话注入「口语化短句、不输出 Markdown 排版符号」提示词；**即时生效** |
| `senseVoice` | `true` | 定稿是否使用 SenseVoice 重译补标点与逆文本归一化（关闭可省约 228MB 模型下载，仅跑流式识别） |
| `senseITN` | `true` | SenseVoice 逆文本归一化开关（将口语数字、日期、金额转为规范书面格式） |
| `streamingAsrModel` | `zh` | 流式识别语言（实时字幕、唤醒词与短应答让位用，也用于关闭 SenseVoice 后的回退定稿）：`zh` 中文（默认）/ `en` English（约 71MB；未下载时首次英文识别自动下载；字幕约每 1.3 秒刷新一次）。不影响 SenseVoice 定稿（仍自动识别语言）；中英混说请选主要语言；**英文模型就绪后的下次识别生效** |
| `openaiPreset` | 空（手动） | 在线 TTS 预设：`siliconflow-cosyvoice2` / `siliconflow-fish` / `dafeiyu-tts` / `openrouter-openai` / `openai-official` / `groq-playai` / `selfhosted-kokoro` / `selfhosted-vllm`（或 `custom` 自定义）；**即时生效** |
| `openaiBaseUrl` | 空（跟随预设/配置） | 在线 TTS 接口地址覆盖（优先级：设置面板 > 内置预设 > 宿主配置文件）；**即时生效** |
| `openaiModel` | 空（跟随预设/配置） | 在线 TTS 模型名覆盖（优先级同上）；**即时生效** |
| `openaiApiKey` | 空（回落配置） | 在线 TTS 全局备用密钥（仅以 `0600` 权限存宿主侧，接口永不回传明文）；**即时生效** |
| `openaiApiKeys` | `{}` | 按预设 ID 独立保存的在线 TTS 密钥表（优先级高于全局密钥，切换预设自动切换对应密钥，接口仅返回布尔状态）；**即时生效** |
| `mimoApiKey` | 空（回落配置） | 小米 MiMo 独立 API Key（走 `api-key` 请求头，与 OpenAI 兼容密钥隔离存储、永不回传明文）；**即时生效** |
| `asrReplacements` | `[]` | 识别后替换词表 `[{from:[听错写法], to:目标写法}]`（上限 200 条 / 12KB，中间结果与定稿均改写，面板显示命中计数）；**即时生效** |
| `captionFontSize` | `0` | 字幕字号档位：`0`=12px / `1`=14px / `2`=18px / `3`=24px |
| `captionMaxWidth` | `1` | 字幕最大宽度档位：`0`=50vw / `1`=70vw / `2`=90vw |
| `backchannelYield` | `true` | 短应答让位：朗读期用户插话「嗯 / 对」自动暂停让位，继续说长句则升级为硬打断 |
| `yieldMs` | `1500` | 短应答让位等待窗口毫秒数（`500`–`3000`），窗口结束未继续说话则恢复朗读 |
| `bargeInSalvage` | `true` | 打断语音抢救：确认打断时将语音起点前 250ms 起的预录音频并入新识别段，防止起音被吞 |
| `llmCorrect` | `false` | 发送前大模型轻量纠错（默认复用宿主主模型，也可用下方纠错模型字段单独指定；修正同音错字与标点，失败或超时自动回退原文） |
| `llmCorrectProvider` | 空 | 纠错专用 provider（与 `llmCorrectModel` 同时填写才生效；留空沿用宿主默认模型；只影响语音纠错，不改主对话模型）；**即时生效** |
| `llmCorrectModel` | 空 | 纠错专用模型 id（与 provider 同时填写才生效；可填更快的轻量模型以缩短发送前等待）；**即时生效** |
| `llmCorrectReasoningEffort` | 空 | 纠错专用推理强度（provider 定义，如 `low`/`high`/`max`；留空用模型默认；可单独填写）；**即时生效** |
| `noiseSuppression` | `true` | 采集端噪声抑制（`getUserMedia` 的 `noiseSuppression`，默认开启；实测高底噪环境底噪降低一个数量级）。开启会改变采集线性回声路径，外放/自研 AEC 环境若出现自打断或回声请关闭（恢复旧线性路径）；**下次进入语音模式生效** |

**生效时机分四档**：① 即时生效（快捷键、交互模式、朗读范围、自动发送、字幕与状态条开关、朗读引擎/预设/密钥/音色/语速、纠错词表、LLM 纠错模型、口语化提示词、模型镜像）② 下次识别生效（流式识别语言、SenseVoice 定稿重译、逆文本归一化）③ 下一段话生效（静音停顿阈值）④ 下次进入语音模式生效（打断灵敏度/方式、回声门控、自动恢复、唤醒词、工具提示音、字幕字号/宽度、让位与打断抢救、LLM 纠错、采集端降噪、空闲超时）。未立即生效的修改会在面板顶部提示其**当前生效值**。

### 本地音色与常用 Edge 音色

> **官方桌面端（Electron）说明**：桌面端宿主的 Electron V8 沙箱限制原生外部缓冲区，插件在运行本地 `kokoro` 时会自动探测并调用系统 `PATH` 上的独立 Node.js（`>=18`，或通过环境变量 `DSHVM_NODE` 指定可执行文件路径）。若本机未安装独立 Node.js，请使用默认的 `edge` 或纯 WASM 的本地 `vits`。

- **本地 VITS（纯中文，5 说话人）**：`suyingxue`（素映雪·女）、`gunian`（顾念·男）、`fushiyu`（傅斯遇·女）、`bingjiao`（冰娇·男）、`bazong`（霸总·男）
- **本地 Kokoro（中英混读，103 音色）**：置顶常用男声 `62`（深沉）、`68`（浑厚）、`75`（清亮）、`76`（磁性）；常用中文女声 `48`（小北）、`49`（小妮）、`50`（小小）、`51`（小艺）
- **常用 Edge 音色**（可在包目录运行 `node scripts/list-voices.mjs` 查看全部 322 个音色）：

| Edge ShortName | 说明 |
| --- | --- |
| `zh-CN-XiaoxiaoNeural` | 晓晓 · 普通话女声（默认） |
| `zh-CN-XiaoyiNeural` | 晓伊 · 普通话女声 |
| `zh-CN-YunxiNeural` | 云希 · 普通话男声 |
| `zh-CN-YunjianNeural` | 云健 · 普通话男声 |
| `zh-CN-YunyangNeural` | 云扬 · 普通话男声 |
| `zh-CN-liaoning-XiaobeiNeural` | 小北 · 东北话女声 |
| `zh-HK-HiuMaanNeural` | 晓曼 · 粤语女声 |
| `zh-TW-HsiaoYuNeural` | 小雨 · 台湾国语女声 |
| `en-US-AriaNeural` | Aria · 英语女声 |

---

## 进阶配置文件示例（`settings.yaml` / `cordis.patch.yml`）

除图形设置面板外，也可在宿主配置文件中为插件播种初始默认值（运行时以设置面板保存值为最高优先级，`enabled`、`cacheDir`、`allowLan` 等宿主级开关仅由配置文件控制）：

### OpenAI 兼容在线 TTS（`ttsEngine: openai`）

**迁移提醒 · 2027-01-02 核对**　新增 `dafeiyu-tts` 后共 8 个预设，原有预设 ID 和各自的 `openaiTts.apiKeys[presetId]` 保留。切换前请检查已有的模型、音色及格式覆盖值。

- **`openai-official`**　[OpenAI 公告](https://developers.openai.com/api/docs/deprecations/)定于 **2027-01-06** 停服 `gpt-4o-mini-tts`、`tts-1`、`tts-1-hd`。替代方案 Realtime API 不兼容 `/v1/audio/speech`。请迁移到硅基流动、小米 MiMo、OpenRouter 其他模型或本地引擎。
- **`openrouter-openai`**　[OpenRouter 语音目录](https://openrouter.ai/api/v1/audio/speech/models)已下架默认模型 `openai/gpt-4o-mini-tts-2025-12-15`。在「高级」中填写可用模型（如 `minimax/speech-2.8-turbo` 或 `qwen/qwen3-tts-1.7b`），在音色栏手填对应音色。插件不会自动更换计费模型。
- **`groq-playai`**　已下线的 PlayAI 由 [Groq · Orpheus (English)](https://console.groq.com/docs/text-to-speech/orpheus) 替代。模型为 `canopylabs/orpheus-v1-english`，默认音色 `autumn`，也可选 `diana`、`hannah`、`austin`、`daniel`、`troy`。仅支持 WAV，每次请求最多 200 个字符。请清除旧 PlayAI 音色和模型覆盖值。
- **`siliconflow-fish`**　若 `fish-speech-1.5` 下线，请切到 CosyVoice2 或在「高级」中覆盖模型并更换音色。

显式配置的 `openaiTts.responseFormat` 优先，其次是预设格式，最后回落到 `mp3`。使用 Groq 时请省略此项或填 `wav`。

可在设置面板直接选择 8 个内置预设并填写各预设独立密钥，也可在宿主配置中接入自建 [vLLM-Omni](https://github.com/vllm-project/vllm-omni)、[Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) 或 [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/tts) 等兼容 `POST /v1/audio/speech` 的服务端：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    enabled: true
    ttsEngine: openai
    voice: vivian
    openaiTts:
      baseUrl: http://127.0.0.1:8091/v1
      apiKey: ''
      apiKeys:
        siliconflow-cosyvoice2: ''
        openrouter-openai: ''
        openai-official: ''
      model: Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice
      voice: vivian
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
      instructions: ''
```

### 小米 MiMo 语音合成（`ttsEngine: mimo`）

小米 MiMo 使用独立的 `POST /v1/chat/completions` 音频输出接口与 `api-key` 请求头，密钥与 OpenAI 兼容引擎完全隔离（官方文档见 <https://mimo.mi.com>）：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    ttsEngine: mimo
    voice: 冰糖
    mimoTts:
      apiKey: ''
      baseUrl: https://api.xiaomimimo.com/v1
      model: mimo-v2.5-tts
      voice: mimo_default
      instructions: ''
      responseFormat: wav
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
```

### 识别纠错词表（`asrReplacements`）

可直接在「设置 → 语音模式 → 高级 → 识别纠错词表」中添加、删除并即时生效，也可在宿主配置中预置：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    asrReplacements:
      - from: [ski男, ski 男]
        to: Sakina
```

英文或数字开头的规则仅按完整词边界匹配（避免误改长词子串），中文规则按最长子串优先单遍替换，替换结果同时作用于实时字幕、输入框草稿与唤醒词匹配。

### 本地模型缓存与离线复用

模型来源有两条路径，互不替代：

- **固定清单（`cacheDir`）**：`v0.7.69` 可用。插件内置清单内的模型，按固定 SHA256 校验与下载，可提前放入缓存目录离线复用；见下节。
- **自定义本地模型目录（`customStreamingAsr`，仅宿主配置）**：从 `v0.7.70` 起可用。仅覆盖中文流式识别（`zh`）槽位，在宿主配置里指定一套本地 sherpa-onnx 流式 Zipformer2 模型目录；适用范围、信任边界与失败行为见「自定义本地流式模型目录」。

固定清单与自定义目录是两条路径；后者的适用范围见下，不代表支持任意模型目录。自定义目录不会进入插件的下载、修复、摘要不符重下或清理流程，也不影响 `en`（始终使用内置 Kroko）。

#### 固定清单与 `cacheDir`

模型权重存放在 DSH 宿主进程的本地缓存目录，默认值按宿主进程账户与平台决定：

| 平台 | 默认缓存目录 |
| --- | --- |
| Windows | `%LOCALAPPDATA%\dsh-voice-mode\models`（以 DSH 宿主进程账户为准；`LOCALAPPDATA` 未设时回退到 `%USERPROFILE%\AppData\Local\dsh-voice-mode\models`） |
| macOS / Linux | `~/.cache/dsh-voice-mode/models` |

固定清单路径只使用下列清单内模型；这里说的离线复用，是把清单内模型提前放到缓存目录。

`cacheDir` 是宿主配置项（不是设置面板字段），由 **DSH 宿主进程**读取。宿主跑在远端或容器里时，必须填写该宿主能访问的路径。可在 `voice-mode` 插件条目的 `config` 下覆盖（Windows 用单引号保留反斜杠，也可写正斜杠）：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    cacheDir: 'D:\语音模型\缓存'
```

修改宿主配置后需**重启 DSH 宿主进程**生效。

模型按 `<cacheDir>/<组织>/<仓库>/<文件>` 存放，例如 `<cacheDir>\csukuangfj\sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30\encoder.int8.onnx`。当前固定清单（规模为约数）：

| 用途 | 仓库（`<组织>/<仓库>`） | 文件 | 规模 |
| --- | --- | --- | --- |
| 中文流式识别（默认 `zh`） | `csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30` | `encoder.int8.onnx`、`decoder.onnx`、`joiner.int8.onnx`、`tokens.txt` | 约 160MB |
| 英文流式识别（`en`） | `csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06` | `encoder.onnx`、`decoder.onnx`、`joiner.onnx`、`tokens.txt` | 约 71MB |
| Silero VAD | `csukuangfj/vad` | `silero_vad.onnx` | 约 2MB |
| SenseVoice 定稿 | `csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17` | `model.int8.onnx`、`tokens.txt` | 约 228MB |
| 本地 VITS 朗读 | `csukuangfj/sherpa-onnx-vits-zh-ll` | `model.onnx`、`lexicon.txt`、`tokens.txt`、`G_multisperaker_latest.json`、`date.fst`、`phone.fst`、`number.fst` | 约 130MB |
| 本地 Kokoro 朗读（`int8`） | `csukuangfj/kokoro-int8-multi-lang-v1_1` | `model.int8.onnx`、`voices.bin`、`tokens.txt`、`lexicon-us-en.txt`、`lexicon-zh.txt`、`date-zh.fst`、`number-zh.fst`、`phone-zh.fst` | 约 109MB |
| 本地 Kokoro 朗读（`fp32`） | `csukuangfj/kokoro-multi-lang-v1_1` | `model.onnx`、`voices.bin`、`tokens.txt`、`lexicon-us-en.txt`、`lexicon-zh.txt`、`date-zh.fst`、`number-zh.fst`、`phone-zh.fst` | 约 311MB |

中文流式模型四件套的 SHA256（可手动核对；其余固定摘要以**当前安装版本包内**的 `scripts/prefetch.mjs` 的 `MODELS` 清单为准，[仓库链接](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/scripts/prefetch.mjs) 仅供查阅）：

| 文件 | SHA256 |
| --- | --- |
| `encoder.int8.onnx` | `5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f` |
| `decoder.onnx` | `06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e` |
| `joiner.int8.onnx` | `b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b` |
| `tokens.txt` | `6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652` |

**离线准备**（二选一）：

- 在插件包目录联网运行 `npm run prefetch -- --cache-dir "D:/语音模型/缓存"`。该命令当前会预取清单内**全部**模型（约 1GB，包含中英文流式、VAD、SenseVoice 与本地 TTS），并逐文件校验 SHA256；不需要的模型可事后从缓存目录删除。macOS/Linux 上把路径换成对应 POSIX 路径即可。
- 从 `v0.7.70` 起，若只需要中文流式识别、VAD 和中文 VITS，可运行 `npm run prefetch -- --zh-streaming --cache-dir "D:/语音模型/缓存"`（约 300 MB）。离线使用这组文件时请关闭 SenseVoice。`v0.7.69` 不识别这个开关，仍会预取全部模型。
- 从另一台机器复制同一目录结构（保留 `<cacheDir>/csukuangfj/<仓库>/<文件>`），并确认每个文件的 SHA256 与固定清单一致。

**加载行为**：宿主按固定 SHA256 校验缓存文件，命中即直接使用；缺失会尝试联网下载，摘要不符时会尝试删除本地文件并按需重新下载（`.part` 断点续传仅用于未完成的下载）。若离线或无法补齐，对应能力进入失败/降级：SenseVoice 按现有逻辑回退流式定稿，VAD 缺失影响端点/打断提示，状态条会提示模型下载失败。完全离线使用前必须把所需模型准备齐全且摘要一致。

`cacheDir` 是**插件管理的缓存根目录**：请选择一个独立、可写的专用目录，并保留原始模型副本，不要直接指向需要保留、共享或受保护的原始模型库（它可能被清理或重写）。设置面板本地朗读引擎旁的「删除」按钮会删除该根下对应 TTS 子目录：VITS 为 `csukuangfj/sherpa-onnx-vits-zh-ll`，Kokoro 为 `csukuangfj/kokoro-int8-multi-lang-v1_1` 与 `csukuangfj/kokoro-multi-lang-v1_1`。

**离线范围**：

- 流式识别：所选语言的流式模型（默认中文；主要说英语时还需英文 Kroko）。
- VAD：`csukuangfj/vad`（端点与打断检测；建议备齐，缺失时该部分能力降级并在状态条提示）。
- SenseVoice：`senseVoice` 开启时（默认开启）需要；关闭或缺失时由流式模型回退定稿。
- 朗读：如需离线朗读，另备所选本地引擎的 VITS 或 Kokoro 文件（Kokoro 按 `kokoroModel` 精度准备对应目录）。
- 云朗读（`edge` / `openai` / `mimo`）、宿主对话大模型，以及启用时的 LLM 纠错仍需各自联网与配置。

#### 自定义本地流式模型目录（host-only，仅 `zh`）

除固定清单外，宿主配置还可用 `customStreamingAsr` 指定一套本地 **sherpa-onnx 流式 Zipformer2** 模型目录，只覆盖中文流式识别（`zh`）槽位；`en` 始终使用内置 Kroko。该配置只在宿主配置中生效，不进入设置面板、`/config`、SSE 或客户端载荷。

以下配置需要 `v0.7.70` 或更高版本。`v0.7.69` 请用上面的 `cacheDir`。

在 `voice-mode` 插件条目的 `config` 下配置（Windows 用单引号保留反斜杠，也可写正斜杠）：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    customStreamingAsr:
      dir: 'D:\语音模型\zh-zipformer2'
      encoder: 'encoder.int8.onnx'
      decoder: 'decoder.onnx'
      joiner: 'joiner.int8.onnx'
      tokens: 'tokens.txt'
```

- `dir`：本机绝对目录（Windows 需显式盘符，如 `D:\语音模型\zh-zipformer2`；不接受相对路径、UNC/网络路径或设备路径）。
- 请填写真实路径。插件也会检查父目录，路径中有符号链接或 Windows 目录联接（junction）会导致加载失败。例如 macOS 的 `/var` 指向 `/private/var`，请使用解析后的完整路径。
- `encoder` / `decoder` / `joiner` / `tokens`：`dir` 内的**单层文件名**（不含路径分隔符），四者互不相同；四份文件须来自同一次导出、相互配套。
- 模型须满足当前流式接口：16 kHz、80 维声学特征、sherpa-onnx 流式 Zipformer2 transducer（encoder / decoder / joiner 三图 + tokens）。
- 仅 `zh` 槽位生效；`en` 始终为内置 Kroko，不支持多个自定义槽位。
- 修改宿主配置后需**重启宿主或重新加载插件**才生效；不做运行期热切换，也没有目录选择器或设置 UI。

**信任边界**：模型来源、许可与文件完整性由配置账户负责。`dir` 必须位于本账号受控、运行期不会被其他账户或其他进程改写的本地目录；**不支持共享可写目录、同步盘、网络盘/UNC 或跨账号目录**。目录及文件按只读使用：插件不下载、不修复、不清理、不复制，且不得与 `cacheDir` 或固定缓存仓库相等/互相包含。加载前会做路径与归属检查（绝对本地路径、单层文件名，拒绝符号链接/重定向、设备名、ADS 等）、拒绝 ONNX 外部数据张量、要求 encoder 的 `model_type=zipformer2`，并执行一次短静音解码探针；`model_type=zipformer2` 本身不能区分流式与非流式导出，探针失败同样视为不兼容。这些检查**不保证任意模型可用**。

**失败与重试**：

- 配置无效（显式空值、缺字段、非法路径/文件名）、缺件、模型不兼容、含外部数据或子进程失败时，自定义 `zh` **明确失败**，不会静默回退到内置 `zh`；`en` 仍可正常使用内置 Kroko。设置面板显示不可用与重试按钮，`/asr` 返回稳定错误码（配置/模型不可用为 503，段进程失败为 503、段超时为 504）。
- 已有可用旧实例时，旧段与在途定稿继续由旧实例服务，直到段结束或空闲；候选实例只有在初始化与探针通过后才接入新段，失败时保留旧实例并显示失败状态。
- 「重试」只重读同一配置并做本地只读校验、重启子进程，**不联网、不下载、不写盘**；并发重试会合并。
- HTTP、SSE 与设置面板只返回固定标签与稳定错误码；错误日志同样只记录稳定码，不输出模型目录路径或子进程原始异常。

**明确不支持**：微软 Speech Pack；任意 RNN-T / CTC / Paraformer / NeMo 模型；自定义 SenseVoice 模型；`en` 自定义模型；多模型槽位；目录选择器/路径 UI；运行期热切换；共享可写/同步/网络盘；对自定义目录的下载、修复、清理或复制；以及要求模型目录在运行期可被其他进程改写的部署方式。

**Linux 可选内存限制。** 管理员可以在宿主环境中设置 `DSHVM_ASR_CGROUP`，指向 `/sys/fs/cgroup/` 下预先授权的专用 cgroup v2 绝对路径。该组须与宿主分开，允许子进程自行加入，并已设置有限且大于零的 `memory.max`。上限由组内进程共享。插件在导入识别库前加入该组，不创建组、不改额度。配置无效时自定义模型启动失败。未设置时插件不施加额外的硬内存限制。

**Windows 内存限制。** x64 和 ARM64 的自定义识别子进程在加载模型前加入独立的 Job Object，每个进程的提交内存上限为 2 GiB。安装插件时请保留对应架构的可选依赖 `@koromix/koffi-win32-x64` 或 `@koromix/koffi-win32-arm64`。依赖缺失、架构不支持或系统不允许加入该组时，自定义模型会启动失败。内置模型不依赖此功能。

**Windows 验证范围。** 已在 Windows Server 2025 x64 上使用官方桌面版 0.4.0-rc.2 的 Electron 运行时验证本地识别、内存上限与宿主强退后的子进程回收。尚未验证 Windows 11 实际界面、用户目录权限、麦克风和 Windows ARM64。

---

## 数据流架构与宿主路由

![dsh-voice-mode 数据流架构](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/architecture.svg)

- **单活会话隔离**：同一时刻仅 `activeVoiceSession` 指向的会话开启语音拦截与朗读，其余会话完全零开销直通。
- **无损流观察**：宿主通过 `llm/stream` 旁路观察最终文本增量并按句切分合成，不阻塞聊天流渲染，自动过滤推理思考块与代码块。
- **纪元（Epoch）打断**：每次打断立即递增队列纪元并终止在途合成，过时音频帧全部丢弃，不会出现残留尾音。

| 宿主 HTTP 路由 | 用途说明 |
| --- | --- |
| `GET /voice-mode` | 健康检查，返回 `{ok, name, enabled, active}` |
| `GET /voice-mode/stream` | SSE 事件流（下行音频分块帧、会话状态同步、模型下载进度与错误码通知） |
| `POST /voice-mode/toggle` | 进入或退出语音模式（校验会话存在性与单活所有权） |
| `POST /voice-mode/asr` | 上传 `16kHz` 单声道 `Float32` 增量 PCM 音频，返回流式识别、定稿或打断检测结果 |
| `POST /voice-mode/cancel` | 作废当前会话朗读队列并按需取消运行中回合 |
| `POST /voice-mode/preview` | 独立音色试听合成接口（不影响会话朗读队列） |
| `POST /voice-mode/correct` | 发送前轻量大模型文本纠错接口（失败或超时自动回退原文） |
| `GET /voice-mode/config` | 客户端启动运行参数快照 |
| `GET /voice-mode/voices` | 获取当前可用音色目录 |

---

## 安装、启用与卸载

| 阶段 | 操作 |
| --- | --- |
| 安装 | `dsh plugin --profile web add dsh-voice-mode`（`web` 换成实际 profile 名；首次使用会初始化该 profile） |
| 启用 | 重启或刷新宿主后，在「设置 → 语音模式」按需配置；插件默认关闭语音模式，不会静默改动宿主行为 |
| 升级 | 同安装命令加目标版本，或直接 `add` 最新版；浏览器侧改动刷新页面生效，宿主侧改动需重启宿主进程 |
| 卸载 | `dsh plugin --profile web remove dsh-voice-mode` 后重启宿主；如需彻底清理，可删除用户设置覆盖层 `$DSH_HOME/voice-mode.settings.json` 与模型缓存目录（macOS/Linux `~/.cache/dsh-voice-mode/`，Windows `%LOCALAPPDATA%\dsh-voice-mode\`） |
| 回滚 | 重新安装上一个版本（`add dsh-voice-mode@<上一版本>`）并重启宿主；本插件不做数据迁移，设置覆盖层可直接回读 |

以上命令由 `dsh plugin` 转发给 profile 内包管理器，安装/卸载本身不执行本插件的任何生命周期脚本（本插件只声明 `prepack`，仅在从源码打包时使用）。

## 权限、隐私与安全边界

| 能力类别 | 插件实际行为 | 数据去向 |
| --- | --- | --- |
| **network** | `edge` 将待朗读文本发往微软在线朗读服务；`openai` / `mimo` 将待朗读文本发往所选预设或配置的远程接口；本地 `vits` / `kokoro` 在模型首次从 Hugging Face（或配置镜像）下载并校验 SHA256 后完全离线合成；宿主默认仅在本地回环地址监听 `/voice-mode/*` | 麦克风音频仅发往所连接的 DSH 宿主做本地识别，不上传第三方云 ASR；对话文本遵循宿主自身大模型配置 |
| **fs-read / fs-write** | 读写模型缓存目录（macOS/Linux `~/.cache/dsh-voice-mode/models/`，Windows `%LOCALAPPDATA%\dsh-voice-mode\models\`）与宿主侧 `0600` 权限设置文件 `$DSH_HOME/voice-mode.settings.json`；**不读写用户工作区文件** | 本机 |
| **shell（子进程）** | 本地 TTS 经 `child_process.fork` 运行固定子进程脚本；桌面端 Electron 下为 Kokoro 探测本机 Node.js 可执行文件；**不拼接外部命令、不执行用户输入** | 本机 |
| **env** | 读取 `DSH_HOME`、`LOCALAPPDATA`、`PATH` 与可选 `DSHVM_NODE` 等目录定位环境变量 | 本机 |

- 进入语音模式后，输入框上方状态条的「复制诊断」会复制构建哈希、运行状态、部分设置与可用的阶段耗时。若状态条已隐藏，可在「设置 → 语音模式 → 显示与交互」打开。插件没有遥测上报，诊断快照不含音频或转写。
- 远程 TTS 密钥只存宿主侧，读取接口仅返回布尔状态；内联第三方依赖版本与许可证清单见 [THIRD_PARTY_NOTICES.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md)，安全披露政策见 [SECURITY.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/SECURITY.md)。
- 本地语音模型由各自上游作者授权（源自 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 生态），本插件的 MIT 许可证不覆盖外部模型权重；运行时下载模型的署名与许可说明见 [NOTICE](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/NOTICE)，商用前请核对所选模型的上游许可证。英文 Kroko 模型上游只标 CC-BY-SA、未写版本（运行时下载未修改权重，署名与链接见 NOTICE）；真实麦克风/口音/噪声仍待真机复核。

---

## 常见问题排查

| 现象 | 排查与处理方式 |
| --- | --- |
| 点击麦克风提示权限被拒 | 在浏览器地址栏权限图标（iOS Safari 为系统设置 → Safari → 麦克风）允许麦克风；非本机访问必须使用 `HTTPS` 或 `localhost` 安全上下文 |
| 模型下载缓慢或中断 | 模型支持断点续传；中国大陆网络在「设置 → 语音模式 → 高级 → 模型镜像」填写 `https://hf-mirror.com` 后重新进入即可续传 |
| 英文语音的实时字幕显示中文乱码 | 在「设置 → 语音模式 → 高级 → 流式识别语言」选择 `English`（未下载时首次英文识别自动下载约 71MB；模型就绪后的下次识别生效）；定稿仍由 SenseVoice 自动识别语言，不需要修改它 |
| 按住说话不知道按哪个键 | 未开语音模式可直接**长按界面麦克风按钮**说话；用键盘时先进入语音模式，再长按 **`Ctrl`（macOS 为左下角 `⌃ Control`，非 `⌘ Command`）** ≥0.22 秒，待状态条显示「正在收音，松开发送」后说话 |
| 默认 Edge 朗读无声或连续报错 | Edge 依赖微软在线服务；网络受限或服务波动时可在「设置 → 语音模式 → 朗读」一键切换为本地离线的 `vits` / `kokoro` 或已配密钥的在线预设（注：`0.7.23` 及更早历史版本因上游握手变更已失效，请升级至最新版） |
| 桌面端选本地 Kokoro 提示需安装 Node.js | 在系统安装 Node.js `>=18`（或设置环境变量 `DSHVM_NODE` 指向 `node` 可执行文件）后重启桌面端，或改用免外部运行时的 `vits` / `edge` |
| 外放扬声器回声导致误打断 | 默认 `detect` 会在未检测到原生回声消除时自动改用长按打断；也可将打断方式显式设为 `manual`（朗读期按住麦克风或 `Ctrl` 打断），或将打断灵敏度调为 `0` 高门槛 |
| 开启唤醒词后没反应 | 确认交互模式为 `toggle`（`hold` 模式下唤醒词不启用）；每次说完一句或打断后会自动回到待机态，可查看状态条实时转写确认识别字词（建议设置 3–4 字唤醒词） |

---

## 开发与许可证

本地开发使用 Node.js 22.18+ 的 22.x 版本和 pnpm 11，完整步骤见[贡献指南](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CONTRIBUTING.md#本地开发)。

```sh
cd plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run check:lib-drift  # 在 build 覆盖 lib 前校验已提交的产物
pnpm run build            # 生成 lib/index.js、lib/index.d.ts、lib/client.js 及 worker 产物
pnpm run typecheck        # 宿主与客户端双端 TypeScript 类型检查
pnpm test                 # 运行全部单元测试与一致性守卫
```

本项目基于 [MIT 许可证](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE) 开源（`LICENSE` 保持标准 MIT 原文，便于许可证识别）；早期基础实现部分派生自 [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice)（MIT），派生署名与范围说明见 [NOTICE](https://github.com/qishuilalala/dsh-voice-mode/blob/main/NOTICE)。
