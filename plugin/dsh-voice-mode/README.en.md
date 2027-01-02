# dsh-voice-mode

[![npm version](https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=cb3837)](https://www.npmjs.com/package/dsh-voice-mode)
[![npm downloads](https://img.shields.io/npm/dm/dsh-voice-mode?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-voice-mode)
[![Plugin Security Scan](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml)
[![CI](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square)](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE)

Full-duplex voice conversation plugin for **DeepSeek Harness (DSH)** across Web and official Desktop: local host-side streaming speech recognition (ASR / STT) into an editable draft, sentence-by-sentence TTS read-aloud with live captions, and instant voice or keyboard barge-in. No extra speech-service API key is required on the default path; the host LLM uses its own configured model and billing.

> Listing statement: This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

[简体中文](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/README.md) · **English** · [Changelog](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CHANGELOG.md) · [Compatibility Contract](https://github.com/qishuilalala/dsh-voice-mode/blob/main/docs/compat-contract.md)

![dsh-voice-mode full-duplex voice conversation](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/assets/hero-banner.png)

---

## Key Capabilities

- **Host-side streaming speech recognition (ASR / STT)**: runs `zipformer2` streaming recognition and optional `SenseVoice` finalization (punctuation + inverse text normalization) locally via `sherpa-onnx`. Words stream into the composer draft as you speak, split after ~1.5 s of silence, and auto-send after ~1.2 s more quiet (or stay in the draft as dictation when auto-send is off).
- **Three interaction modes**: **Continuous listening (`toggle`)**, **Push-to-talk (`hold`, via pointer/touch on the mic button or holding `Ctrl` / macOS `⌃ Control`)**, and **One-shot (`once`)** — switchable live from Settings, right-click menu, or touch `⋯` menu.
- **Five read-aloud TTS engines**: Microsoft Edge online TTS by default; fully offline local Chinese `vits` and bilingual zh+en `kokoro` (103 voices); 8 built-in OpenAI-compatible online presets (with independent per-preset API keys) plus custom endpoints; and Xiaomi MiMo TTS — with automatic 30-second local fallback on remote timeout or failure.
- **Live caption overlay & compact button UI**: bottom-right caption overlay with 4 font-size tiers, 3 width tiers, mobile safe-area inset handling, and recent 8-sentence history; turning off both the status bar and captions folds all voice indicators, timers, and error badges onto the single mic button.
- **True barge-in & backchannel yielding**: speaking during playback cancels queued audio and the running turn while salvaging the 250 ms pre-onset speech buffer so initial syllables are not swallowed; short backchannels (`right`, `嗯`, `对`) pause playback for 1.5 s instead of aborting the reply; loudspeaker setups without native echo cancellation automatically degrade to hold-to-interrupt.
- **Editable post-ASR replacements & wake word**: maintain custom post-recognition replacement rules with hit counters right inside the Settings panel, with optional pre-send LLM typo correction and standby wake-word activation.

![Real recording: streaming transcription → pause auto-send → sentence read-aloud with live captions](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-voice-flow.gif)

![Compact UI: all voice states folded into the mic button](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-compact-ui.gif)

---

## Installation & Quick Start

**Requirements**: DeepSeek Harness `>=0.1.1-rc.2 <0.5.0-0` (verified across client injection anchors, dual host/client typechecks, and isolated runtime smoke tests from `0.1.1-rc.2` through `0.4.1-alpha.2`; dsh 0.3.x/0.4.x itself requires Node 24+), Node.js `>=18.0.0`, and a modern browser supporting `getUserMedia` + Web Audio (Chrome / Edge / Firefox / Safari 16+) or the official DSH Desktop app.

```sh
# Option 1: Install from npm (recommended; replace "web" with your target profile if needed)
dsh plugin --profile web add dsh-voice-mode

# Equivalent via npx when the dsh CLI is not installed globally:
npx -y @deepseek-ai/dsh plugin --profile web add dsh-voice-mode

# Option 2: Build and install from source (Node.js 22.18+ on the 22.x line and pnpm 11)
git clone https://github.com/qishuilalala/dsh-voice-mode.git
cd dsh-voice-mode/plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run build
dsh plugin --profile web add .
```

Restart the DSH host process after installing or updating the bundle. On the first recognition after entering voice mode, the plugin lazily downloads the local Chinese streaming model (~160 MB). If you mainly speak English, set **Streaming recognition language** to English under Settings → Advanced → Recognition & speech; the first English recognition then downloads the ~71 MB Kroko model. Optional ~228 MB SenseVoice model; `.part` resume and live progress in the status bar; users in mainland China can set `modelHost` to `https://hf-mirror.com`, or pre-download via `npm run prefetch` (it prefetches every pinned model; for offline placement, `cacheDir` and default cache paths see [Local model cache and offline reuse](#local-model-cache-and-offline-reuse)).

---

### Dictating with quotes or attachments (v0.7.64)

When the draft contains a quote or attachment, live text stays in the captions. The final text is inserted once at the end of the selection, preserving the selection and chips. In this mode the plugin skips whole-draft correction and direct steering. A literal `> ` can trigger the same protection because some hosts only expose a text representation of a quote. If interim text was already written before a quote or attachment was added, the plugin replaces or removes that interim tail in place when it can verify the location was not edited, so no half sentence remains.

If the editor refuses insertion, the attachment changes during recognition, or a result returns after the tab or session has stopped waiting, check the original conversation. You can copy, insert or discard the recovered text. Inserting it does not send it. Recovery holds up to 16 conversations in this page's memory. Refreshing or closing the page clears it. An unsuccessful recognition request has no final text to recover.

## Gestures & Shortcuts (Windows / Linux vs macOS)

| Action | Windows / Linux | macOS | Behaviour |
| --- | --- | --- | --- |
| Enter / exit voice mode | `Ctrl+Shift+V` | `⌃ Control + ⇧ Shift + V` | App-wide toggle (uses `Control` on macOS by default, not `⌘ Command`; customizable or clearable in Settings → Shortcuts) |
| Toggle from composer | `Alt+Enter` | `⌥ Option + Return` | Toggles voice mode while focused in the chat composer without inserting a newline; leaves `Ctrl/⌘ + Enter` intact for sending |
| Continuous listening (`toggle`) | Speak directly; hold `Ctrl` to send now | Speak directly; hold `⌃ Control` to send now | Splits into draft after ~1500 ms silence and auto-sends after ~1.2 s more quiet; hold `Ctrl` / `⌃ Control` ≥250 ms while speaking to send immediately on release |
| Push-to-talk (`hold`) — pointer/touch | Hold the mic button | Hold the mic button | Hold to record even from idle. Release to send by default, or keep a draft if auto-send is off. Slide up or press `Esc` to cancel. |
| Push-to-talk (`hold`) — keyboard | Hold `Ctrl` (≥220 ms) | Hold `⌃ Control` (≥220 ms) | After entering voice mode, hold to record. Release to send or keep a draft if auto-send is off. Press `Esc`, switch windows or use a key combination to cancel. |
| One-shot (`once`) | Speak one turn; exits after reply with auto-send on, or keeps the draft and exits with auto-send off | Same | Turns off the mic after sending and exits once read-aloud finishes; holding mic or `Ctrl` / `⌃ Control` during playback interrupts and resumes listening |
| Interrupt / stop reading | Speak / hold `Ctrl` / `Esc` | Speak / hold `⌃ Control` / `Esc` | Under `auto`, speaking interrupts immediately; under `manual` (or `detect` without native AEC), hold mic or `Ctrl` / `⌃ Control` during playback; `Esc` stops reading the current reply, double-`Esc` exits |
| Quick settings menu | Right-click mic button (or Menu key) | Right-click / two-finger click mic | On touch devices, tap `⋯` next to the mic (or 450 ms idle long-press outside `hold` mode) to switch modes, read-aloud scope, captions, status bar, and auto-send |

---

## Settings Panel & Full 37-Key Reference

**Universal entry on every DSH version: Settings → Voice Mode**. Secondary entry points by host version:

- `dsh <= 0.1.5`: Settings → Plugins → Plugin config → Voice Mode
- `dsh >= 0.1.6-alpha`: Left sidebar **Plugins** → installed `dsh-voice-mode` → "Voice Mode" card on its detail page (on `0.1.7+`, values persist in `$DSH_HOME/voice-mode.settings.json` with `0600` permissions; to reset to defaults, replace its content with `{}` rather than deleting the file)

![Redesigned 4-tab Settings Panel](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/settings-panel.png)

### Settings Reference (37 Keys)

| Key | Default | Description |
| --- | --- | --- |
| `ttsEngine` | `edge` | Read-aloud engine: `edge` Microsoft online (default) / `vits` local Chinese / `kokoro` local zh+en / `openai` OpenAI-compatible server / `mimo` Xiaomi MiMo; **applies live** |
| `kokoroModel` | `int8` | Kokoro model precision: `int8` (default, ~109 MB, CPU-friendly) / `fp32` (~311 MB, higher fidelity); shares 103 voices; **applies live** |
| `voice` | per engine | Voice id: 5 VITS speakers; 103 Kokoro voices (dropdown + ◀▶ stepper, popular male voices `62/68/75/76` pinned); 322 Edge voices; inline "Preview" button synthesizes a sample live; **applies live** |
| `rate` | `1.1` | Playback speed multiplier (`0.5` slow – `2.0` fast); **applies live** |
| `interruptLevel` | `0` | Barge-in sensitivity (host VAD frame count + echo gate): `0` high threshold (3 frames) / `1` medium (2 frames) / `2` low (1 frame) |
| `bargeInMode` | `detect` | Barge-in mode: `detect` probes native browser echo cancellation (falls back to hold-to-interrupt during playback when inactive) / `auto` speak-to-interrupt (headphones) / `manual` hold mic or `Ctrl` to interrupt (loudspeakers) |
| `echoGateDb` | `6` | Fallback echo-gate threshold (`3`–`12` dB) used only when native AEC is unavailable |
| `silenceMs` | `1500` | Silence duration in milliseconds (`500`–`30000`) that ends a spoken sentence |
| `idleTimeoutMinutes` | `5` | Minutes of inactivity before auto-exiting voice mode (`1`–`120`; playback and running turns renew activity, capped at 2 hours) |
| `modelHost` | empty (official) | Model download mirror override (e.g. `https://hf-mirror.com` for mainland China); applies on the next download attempt |
| `autoSend` | `true` | Send after a pause or on push-to-talk release. Turn off to keep drafts. In continuous mode you can still explicitly send by holding and releasing `Ctrl` while speaking. Applies immediately. |
| `autoResume` | `false` | Automatically re-enter voice mode when switching back to your last active voice session (off by default) |
| `mode` | `toggle` | Interaction mode: `toggle` continuous listening / `hold` push-to-talk / `once` single turn then auto-exit; **applies live** |
| `readAloud` | `voice` | Read-aloud scope: `voice` only in voice mode / `always` all replies in the visible session (including typed prompts) / `off` never; **applies live** |
| `showStatusBar` | `true` | Show the voice status bar above the composer; when off, indicators fold onto the mic button; **applies live** |
| `showCaptions` | `true` | Show the floating live caption overlay during playback; **applies live** |
| `shortcut` | `Ctrl+Shift+V` | App-wide shortcut to enter/exit voice mode (modifier + letter/digit/Enter/Space/Tab; supports live recording in Settings, empty = disabled); **applies live** |
| `composerShortcut` | `Alt+Enter` | Shortcut to toggle voice mode while focused in the composer (`Option+Return` on macOS, no newline inserted, empty = disabled); **applies live** |
| `wakeWord` | empty (off) | Standby wake word (e.g. `你好小D`, 3–4 chars recommended): active in `toggle` standby only, can be spoken continuously with the command (prefix stripped), resets to standby after each utterance or barge-in |
| `toolBeep` | `false` | Play a short subtle beep when the agent invokes a tool (off by default) |
| `spokenFormat` | `true` | Inject a spoken-style prompt ("short natural sentences, no Markdown formatting") into active voice-mode replies only; **applies live** |
| `senseVoice` | `true` | Re-transcribe finalized segments with SenseVoice for punctuation and ITN (disabling saves ~228 MB of model downloads and uses streaming zipformer only) |
| `senseITN` | `true` | SenseVoice inverse text normalization (normalizes spoken numbers, dates, and currencies) |
| `streamingAsrModel` | `zh` | Streaming recognition language for live captions, wake word, short-reply yielding, and the streaming fallback final: `zh` Chinese (default) / `en` English (~71 MB; downloads automatically on the first English recognition if missing; captions update about every 1.3 s). Does not change SenseVoice finalization (still auto-detects language); for mixed Chinese/English speech choose your main language; **applies on the next recognition after the English model is ready** |
| `openaiPreset` | empty (manual) | Built-in online TTS preset: `siliconflow-cosyvoice2` / `siliconflow-fish` / `dafeiyu-tts` / `openrouter-openai` / `openai-official` / `groq-playai` / `selfhosted-kokoro` / `selfhosted-vllm` (or `custom`); **applies live** |
| `openaiBaseUrl` | empty (preset/config) | Online TTS base URL override (priority: settings panel > preset > bundle config); **applies live** |
| `openaiModel` | empty (preset/config) | Online TTS model override (same priority as `openaiBaseUrl`); **applies live** |
| `openaiApiKey` | empty (config fallback) | Global fallback API key for OpenAI-compatible TTS (`0600` host-only storage, never returned to the browser); **applies live** |
| `openaiApiKeys` | `{}` | Per-preset API key map (`{presetId: key}` stored host-side; switching presets automatically switches keys without 401 mismatches; API exposes booleans only); **applies live** |
| `mimoApiKey` | empty (config fallback) | Dedicated Xiaomi MiMo API key (`api-key` header, isolated from OpenAI keys, host-only `0600` storage); **applies live** |
| `asrReplacements` | `[]` | Post-ASR replacement rules `[{from:[misheard], to:target}]` (up to 200 rules / 12 KB, rewrites partials and finals with hit counters); **applies live** |
| `captionFontSize` | `0` | Caption font-size tier: `0`=12px / `1`=14px / `2`=18px / `3`=24px |
| `captionMaxWidth` | `1` | Caption max-width tier: `0`=50vw / `1`=70vw / `2`=90vw |
| `backchannelYield` | `true` | Backchannel yielding: short acknowledgements during playback pause TTS briefly instead of triggering a hard barge-in |
| `yieldMs` | `1500` | Backchannel yield window in milliseconds (`500`–`3000`) before playback resumes automatically |
| `bargeInSalvage` | `true` | Barge-in speech salvage: merges 250 ms pre-onset audio from the playback ring buffer into the new ASR segment so initial words are preserved |
| `llmCorrect` | `false` | Optional pre-send LLM pass to fix homophones/typos/punctuation (uses the host default model by default, or the dedicated correction model fields below; falls back to the raw transcript on error or timeout) |
| `llmCorrectProvider` | empty | Dedicated correction provider (used only with `llmCorrectModel`; empty uses the host default model; affects voice correction only, not the main conversation model); **applies live** |
| `llmCorrectModel` | empty | Dedicated correction model id (used only with a provider; a faster lightweight model shortens the pre-send wait); **applies live** |
| `llmCorrectReasoningEffort` | empty | Optional correction reasoning effort (provider-defined, e.g. `low`/`high`/`max`; empty uses the model default; may be set alone); **applies live** |
| `noiseSuppression` | `true` | Capture noise suppression (`getUserMedia` `noiseSuppression`; on by default — real-device data shows an order-of-magnitude lower noise floor). It changes the capture chain linear echo path — turn it off if you use speakers or custom AEC and see self-interrupts/echo (restores the old linear path); **applies on next voice-mode entry** |

**Four effect-timing tiers**: ① **Immediate** (shortcuts, interaction mode, read-aloud scope, auto-send, caption/status-bar toggles, TTS engine/preset/keys/voice/rate, replacement rules, LLM correction model, spoken-format prompt, model mirror) ② **Next recognition** (streaming recognition language, SenseVoice finalization, ITN) ③ **Next utterance** (silence threshold) ④ **Next voice-mode entry** (barge-in sensitivity/mode, echo gate, auto-resume, wake word, tool beep, caption dimensions, yielding/salvage, LLM correction, capture noise suppression, idle timeout). Pending changes display a banner at the top of the settings card showing their **current effective values**.

### Local Voices & Common Edge Voices

> **Official Desktop (Electron) note**: Electron's V8 sandbox disallows external native buffers used by Kokoro's addon, so the plugin automatically spawns a system Node.js (`>=18` on `PATH`, or pointed to by `DSHVM_NODE`) for local `kokoro`. If standalone Node.js is not installed, use `edge` or pure-WASM local `vits`.

- **Local VITS (Chinese, 5 speakers)**: `suyingxue`, `gunian`, `fushiyu`, `bingjiao`, `bazong`
- **Local Kokoro (zh+en bilingual, 103 voices)**: pinned male voices `62`, `68`, `75`, `76`; common Mandarin female voices `48` (`zf_xiaobei`), `49` (`zf_xiaoni`), `50` (`zf_xiaoxiao`), `51` (`zf_xiaoyi`)
- **Common Edge ShortNames** (run `node scripts/list-voices.mjs` in the package directory to list all 322 voices):

| Edge ShortName | Description |
| --- | --- |
| `zh-CN-XiaoxiaoNeural` | Xiaoxiao · Mandarin Female (default) |
| `zh-CN-XiaoyiNeural` | Xiaoyi · Mandarin Female |
| `zh-CN-YunxiNeural` | Yunxi · Mandarin Male |
| `zh-CN-YunjianNeural` | Yunjian · Mandarin Male |
| `zh-CN-YunyangNeural` | Yunyang · Mandarin Male |
| `zh-CN-liaoning-XiaobeiNeural` | Xiaobei · Northeastern Mandarin Female |
| `zh-HK-HiuMaanNeural` | HiuMaan · Cantonese Female |
| `zh-TW-HsiaoYuNeural` | HsiaoYu · Taiwanese Mandarin Female |
| `en-US-AriaNeural` | Aria · English Female |
| `en-US-GuyNeural` | Guy · English Male |

---

## Advanced YAML Configuration (`settings.yaml` / `cordis.patch.yml`)

In addition to configuring everything in the GUI Settings panel, you can seed defaults in your host configuration (`enabled`, `cacheDir`, and `allowLan` are host-config-only; runtime settings prioritize the GUI Settings file):

### OpenAI-Compatible TTS (`ttsEngine: openai`)

**Migration notice · checked 2027-01-02**  With `dafeiyu-tts`, there are now 8 presets. Existing preset IDs retain their own `openaiTts.apiKeys[presetId]` entries. Check existing model, voice and format overrides before switching.

- **`openai-official`**  [OpenAI plans to retire](https://developers.openai.com/api/docs/deprecations/) `gpt-4o-mini-tts`, `tts-1` and `tts-1-hd` on **2027-01-06**. The replacement Realtime API is incompatible with `/v1/audio/speech`. Switch to SiliconFlow, Xiaomi MiMo, another OpenRouter model or a local engine.
- **`openrouter-openai`**  The [OpenRouter speech catalog](https://openrouter.ai/api/v1/audio/speech/models) has delisted the default `openai/gpt-4o-mini-tts-2025-12-15`. Enter a listed model such as `minimax/speech-2.8-turbo` or `qwen/qwen3-tts-1.7b` in Advanced and enter its matching voice in the voice field. The plugin will not change your billed model automatically.
- **`groq-playai`**  [Groq · Orpheus (English)](https://console.groq.com/docs/text-to-speech/orpheus) replaces retired PlayAI. The model is `canopylabs/orpheus-v1-english`. Choose `autumn` (default), `diana`, `hannah`, `austin`, `daniel` or `troy`. Only WAV is supported, with a maximum of 200 characters per request. Clear old PlayAI model and voice overrides.
- **`siliconflow-fish`**  If `fish-speech-1.5` is retired, select CosyVoice2 or override the model in Advanced and choose a matching voice.

An explicit `openaiTts.responseFormat` overrides the preset format. The fallback is `mp3`. For Groq, omit this field or set it to `wav`.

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

### Xiaomi MiMo TTS (`ttsEngine: mimo`)

Xiaomi MiMo uses `POST /v1/chat/completions` audio output with an `api-key` header and keeps its credential strictly isolated from `openaiTts` (official docs: <https://mimo.mi.com>):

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

### Post-ASR Replacement Rules (`asrReplacements`)

Editable live in **Settings → Voice Mode → Advanced → Recognition replacements** (applies immediately), or seeded in YAML:

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    asrReplacements:
      - from: [ski男, ski 男]
        to: Sakina
```

Rules starting or ending with ASCII letters/digits match whole words only (`sina` will not alter `Sinatra`), while CJK rules match longest-first substrings in a single pass across partial captions, composer drafts, and wake-word checks.

### Local model cache and offline reuse

There are two separate model sources:

- **Pinned list (`cacheDir`)**: available in `v0.7.69`. Models in the plugin's built-in list, verified and downloaded against pinned SHA256 digests, and reusable offline by pre-populating the cache; see the next subsection.
- **Custom local model directory (`customStreamingAsr`, host config only)**: available since `v0.7.70`. Covers only the Chinese streaming (`zh`) slot. Specify a local sherpa-onnx streaming Zipformer2 model directory in host configuration; see "Custom local streaming model directory" for scope, trust boundary and failure behaviour.

The pinned list and custom directories are two separate paths; the scope of the latter is described below and does not mean arbitrary model directories are supported. Custom directories never enter the plugin's download, repair, digest-mismatch re-download or cleanup paths, and do not affect `en` (always built-in Kroko).

#### Pinned list and `cacheDir`

Model weights live in the DSH host process's local cache directory. Defaults depend on the host process account and platform:

| Platform | Default cache directory |
| --- | --- |
| Windows | `%LOCALAPPDATA%\dsh-voice-mode\models` (the `LOCALAPPDATA` of the DSH host process account; falls back to `%USERPROFILE%\AppData\Local\dsh-voice-mode\models` when `LOCALAPPDATA` is unset) |
| macOS / Linux | `~/.cache/dsh-voice-mode/models` |

The pinned-list path uses only the models listed below. "Offline reuse" here means pre-populating the cache with models from that list.

`cacheDir` is a host-config key (not a Settings-panel field) read by the **DSH host process**. If the host runs remotely or in a container, use a path on that host. Override it under `config` of the `voice-mode` plugin entry (single quotes keep Windows backslashes; forward slashes work too):

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    cacheDir: 'D:\语音模型\缓存'
```

Restart the DSH host process after changing host configuration.

Models are stored at `<cacheDir>/<org>/<repo>/<file>`, for example `<cacheDir>\csukuangfj\sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30\encoder.int8.onnx`. Current pinned list (sizes are approximate):

| Purpose | Repo (`<org>/<repo>`) | Files | Size |
| --- | --- | --- | --- |
| Chinese streaming (default `zh`) | `csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30` | `encoder.int8.onnx`, `decoder.onnx`, `joiner.int8.onnx`, `tokens.txt` | ~160 MB |
| English streaming (`en`) | `csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06` | `encoder.onnx`, `decoder.onnx`, `joiner.onnx`, `tokens.txt` | ~71 MB |
| Silero VAD | `csukuangfj/vad` | `silero_vad.onnx` | ~2 MB |
| SenseVoice finalization | `csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17` | `model.int8.onnx`, `tokens.txt` | ~228 MB |
| Local VITS read-aloud | `csukuangfj/sherpa-onnx-vits-zh-ll` | `model.onnx`, `lexicon.txt`, `tokens.txt`, `G_multisperaker_latest.json`, `date.fst`, `phone.fst`, `number.fst` | ~130 MB |
| Local Kokoro read-aloud (`int8`) | `csukuangfj/kokoro-int8-multi-lang-v1_1` | `model.int8.onnx`, `voices.bin`, `tokens.txt`, `lexicon-us-en.txt`, `lexicon-zh.txt`, `date-zh.fst`, `number-zh.fst`, `phone-zh.fst` | ~109 MB |
| Local Kokoro read-aloud (`fp32`) | `csukuangfj/kokoro-multi-lang-v1_1` | `model.onnx`, `voices.bin`, `tokens.txt`, `lexicon-us-en.txt`, `lexicon-zh.txt`, `date-zh.fst`, `number-zh.fst`, `phone-zh.fst` | ~311 MB |

SHA256 of the four Chinese streaming files (for manual verification; for all other pinned digests, the `MODELS` list in `scripts/prefetch.mjs` inside the **currently installed package** is authoritative — the [repository link](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/scripts/prefetch.mjs) is for reference only):

| File | SHA256 |
| --- | --- |
| `encoder.int8.onnx` | `5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f` |
| `decoder.onnx` | `06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e` |
| `joiner.int8.onnx` | `b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b` |
| `tokens.txt` | `6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652` |

**Preparing offline** (either way):

- From the plugin package directory, run `npm run prefetch -- --cache-dir "D:/语音模型/缓存"` with network access. It currently prefetches **every** model in the pinned list (about 1 GB, including both streaming models, VAD, SenseVoice and local TTS) and verifies each file's SHA256; models you do not need can be deleted afterwards. On macOS/Linux, substitute a POSIX path.
- Starting in `v0.7.70`, run `npm run prefetch -- --zh-streaming --cache-dir "D:/语音模型/缓存"` for Chinese streaming ASR, VAD and Chinese VITS only (about 300 MB). Turn off SenseVoice for offline use with this subset. Version `0.7.69` ignores this flag and downloads all models.
- Or copy the same tree from another machine (keep `<cacheDir>/csukuangfj/<repo>/<file>`) and ensure every file's SHA256 matches the pinned list.

**Loading behaviour**: the host verifies each cached file against its pinned SHA256 and uses it directly on a match. A missing file triggers an online download attempt; on a digest mismatch the host attempts to delete the local file and re-download as needed (`.part` resume applies only to unfinished downloads). If the host is offline or cannot obtain the file, the corresponding capability fails or degrades: SenseVoice falls back to streaming finalization as before, a missing VAD affects endpointing/barge-in hints, and the status bar reports a model download failure. For fully offline use, every needed model must be present and matching before going offline.

`cacheDir` is the **plugin-managed cache root**: choose a dedicated, writable directory and keep your original model copies; do not point it directly at an original model library you need to preserve, share or protect (it may be cleaned or rewritten). The **Delete** button next to a ready local VITS/Kokoro engine in the Settings panel removes the corresponding TTS subdirectories under this root: `csukuangfj/sherpa-onnx-vits-zh-ll` for VITS, and `csukuangfj/kokoro-int8-multi-lang-v1_1` plus `csukuangfj/kokoro-multi-lang-v1_1` for Kokoro.

**What works offline**:

- Streaming ASR in the selected language: Chinese (default) or English Kroko.
- Silero VAD (`csukuangfj/vad`) for endpointing and barge-in detection; prepare it for full offline behaviour (without it, those hints degrade and the status bar reports an error).
- SenseVoice when `senseVoice` is enabled (default on); when disabled or unavailable, finalization falls back to the streaming model.
- Read-aloud: to read aloud offline, also provide the VITS or Kokoro files for the selected local engine (Kokoro uses the directory for the current `kokoroModel` precision).
- Cloud TTS (`edge` / `openai` / `mimo`), the host chat LLM, and `llmCorrect` when enabled still need their own network and configuration.

#### Custom local streaming model directory (host-only, `zh` only)

In addition to the pinned list, host configuration can use `customStreamingAsr` to point at a local **sherpa-onnx streaming Zipformer2** model directory for Chinese streaming recognition (`zh`) only; `en` always uses built-in Kroko. This setting takes effect only in host configuration and is not exposed in the Settings panel, `/config`, SSE or client payloads.

This configuration requires `v0.7.70` or later. On `v0.7.69`, use `cacheDir` above.

Configure it under `config` of the `voice-mode` plugin entry (single quotes keep Windows backslashes; forward slashes also work):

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

- `dir`: an absolute local directory (on Windows use an explicit drive letter, e.g. `D:\语音模型\zh-zipformer2`; relative paths, UNC/network paths and device paths are rejected).
- Use the resolved path. The plugin checks parent directories too, so a symlink or Windows junction anywhere in the path can prevent loading. For example, on macOS use `/private/var` where `/var` is a symlink to it.
- `encoder` / `decoder` / `joiner` / `tokens`: **single-level file names** inside `dir` (no path separators), all distinct; the four files must come from the same export and match each other.
- The model must match the current streaming interface: 16 kHz, 80-dim acoustic features, sherpa-onnx streaming Zipformer2 transducer (encoder / decoder / joiner graphs + tokens).
- Applies to the `zh` slot only; `en` is always built-in Kroko, and multiple custom slots are not supported.
- After changing host configuration, **restart the host or reload the plugin**; there is no runtime hot switching, directory picker or settings UI.

**Trust boundary**: the configuring account is responsible for model source, licence and file integrity. `dir` must be a local directory controlled by this account and not writable by other accounts or processes at runtime; **shared writable directories, sync drives, network drives/UNC and cross-account directories are not supported**. The directory and its files are used read-only: the plugin does not download, repair, clean or copy them, and the directory must not equal or contain/be contained by `cacheDir` or the pinned cache repositories. Before loading, the plugin checks paths and ownership (absolute local path, single-level file names, rejecting symlinks/redirects, device names, ADS and so on), rejects ONNX external-data tensors, requires the encoder's `model_type=zipformer2`, and runs a short silent decode probe; `model_type=zipformer2` alone cannot distinguish streaming from non-streaming exports, and a failed probe is treated as incompatible. These checks **do not guarantee that an arbitrary model will work**.

**Failure and retry**:

- If configuration is invalid (explicit empty values, missing fields, illegal paths/file names), files are missing, the model is incompatible or contains external data, or the child process fails, custom `zh` **fails explicitly** and never silently falls back to built-in `zh`; `en` remains available with built-in Kroko. The Settings panel shows unavailable plus a retry button, and `/asr` returns stable error codes (503 for configuration/model unavailability, 503 for a segment child-process failure, 504 for a segment timeout).
- When an older usable instance exists, existing segments and in-flight finalization keep being served by the old instance until the segment ends or goes idle; a candidate instance takes over new segments only after initialization and the probe succeed, and a failed candidate leaves the old instance in place while showing the failure.
- **Retry** re-reads the same configuration and performs local read-only validation and child-process start only; it **never goes online, downloads or writes to disk**, and concurrent retries are merged.
- HTTP, SSE and the Settings panel expose only fixed labels and stable error codes; error logs likewise record stable codes only, without model directory paths or raw child-process exceptions.

**Explicitly unsupported**: Microsoft Speech Pack; arbitrary RNN-T / CTC / Paraformer / NeMo models; custom SenseVoice models; custom `en` models; multiple model slots; directory picker/path UI; runtime hot switching; shared/sync/network drives; download, repair, cleanup or copy of custom directories; and deployments where the model directory can be modified by other processes at runtime.

**Optional memory limit on Linux.** Administrators can set `DSHVM_ASR_CGROUP` in the host environment to the absolute path of a dedicated cgroup v2 directory under `/sys/fs/cgroup/`. Keep the host outside this group, allow the child to join it, and set a finite positive `memory.max` shared by all processes in the group. The child joins before importing the recognizer. The plugin never creates groups or changes limits. Invalid settings prevent the custom model from starting. With this variable unset, the plugin imposes no additional hard memory limit.

**Windows memory limit.** On x64 and ARM64, each custom recognition process joins a dedicated Job Object before loading the model. The limit is 2 GiB of committed memory per process. Keep the optional dependency for your architecture, `@koromix/koffi-win32-x64` or `@koromix/koffi-win32-arm64`. The custom model cannot start if the dependency is missing, the architecture is unsupported or Windows prevents job assignment. Built-in models do not need this feature.

**Windows testing.** We verified local recognition, the memory limit and child exit after forced host termination using the official 0.4.0-rc.2 desktop Electron runtime on Windows Server 2025 x64. The Windows 11 UI, user directory permissions, microphones and Windows ARM64 remain untested.

---

## Architecture & Host HTTP Routes

![dsh-voice-mode architecture diagram](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/architecture.svg)

- **Single-active session isolation**: only the session referenced by `activeVoiceSession` engages ASR/TTS; all other sessions pass through `llm/stream` with zero overhead.
- **Lossless stream tap**: observes final answer `text-delta` chunks without blocking chat rendering, skipping reasoning blocks, tool calls, and fenced code blocks.
- **Epoch invalidation**: every barge-in increments the per-session queue epoch and aborts in-flight synthesis so stale audio frames never play.

| Host HTTP Route | Description |
| --- | --- |
| `GET /voice-mode` | Health check returning `{ok, name, enabled, active}` |
| `GET /voice-mode/stream` | SSE stream for audio chunks, session mode sync, model download progress, and error codes |
| `POST /voice-mode/toggle` | Enter or exit voice mode (validates session existence and tab ownership) |
| `POST /voice-mode/asr` | Accepts `16kHz` mono `Float32` PCM deltas and returns streaming transcripts, finals, or VAD speech flags |
| `POST /voice-mode/cancel` | Invalidates the TTS queue and optionally cancels the running agent turn |
| `POST /voice-mode/preview` | Isolated one-shot voice synthesis preview |
| `POST /voice-mode/correct` | Pre-send LLM transcript correction (falls back to original text on failure/timeout) |
| `GET /voice-mode/config` | Client bootstrap configuration snapshot |
| `GET /voice-mode/voices` | Available voice catalog |

---

## Install, Enable & Uninstall

| Stage | Operation |
| --- | --- |
| Install | `dsh plugin --profile web add dsh-voice-mode` (`web` = your profile name; the profile is initialised on first use) |
| Enable | Restart or reload the host, then configure under Settings → Voice Mode. Voice mode is off by default and never changes host behaviour silently |
| Upgrade | Re-run `add` with the target version; browser-side changes apply on page reload, host-side changes need a host restart |
| Uninstall | `dsh plugin --profile web remove dsh-voice-mode`, then restart the host. To remove all traces also delete `$DSH_HOME/voice-mode.settings.json` and the model cache (`~/.cache/dsh-voice-mode/`, or `%LOCALAPPDATA%\dsh-voice-mode\` on Windows) |
| Rollback | Reinstall the previous version (`add dsh-voice-mode@<previous>`) and restart; the settings overlay is plain JSON and reads back directly |

The plugin declares only a `prepack` script (used when packaging from source); installing or removing it runs no lifecycle scripts.

## Permissions, Privacy & Security

| Capability | Plugin Behaviour | Data Destination |
| --- | --- | --- |
| **network** | `edge` sends spoken reply text to Microsoft's Read Aloud service; `openai` / `mimo` send spoken text to your selected preset or custom endpoint; local `vits` / `kokoro` synthesize completely offline after downloading SHA256-pinned models from Hugging Face (or your configured mirror); `/voice-mode/*` binds to host loopback by default | Microphone audio goes only to your connected DSH host for local ASR (no cloud ASR). Chat prompts follow your host LLM setup |
| **fs-read / fs-write** | Reads/writes the model cache (`~/.cache/dsh-voice-mode/models/` on macOS/Linux, `%LOCALAPPDATA%\dsh-voice-mode\models\` on Windows) and `$DSH_HOME/voice-mode.settings.json` (`0600`); **never accesses workspace files** | Local machine |
| **shell (child process)** | Runs local TTS in a dedicated `child_process.fork` worker; under Electron desktop, probes system Node.js for Kokoro; **never interpolates shell strings or user input** | Local machine |
| **env** | Reads path/runtime environment variables (`DSH_HOME`, `LOCALAPPDATA`, `PATH`, optional `DSHVM_NODE`) | Local machine |

- In Voice Mode, select **Copy diagnostics** in the status bar above the chat input. To show the bar, use **Settings → Voice Mode → Display & interaction**. The snapshot includes a build hash, runtime state, selected settings, and any available stage timings. It contains no audio or transcript text. The plugin sends no telemetry.
- API keys are stored host-only (`0600`) and never returned to browsers; third-party notices for bundled code are listed in [THIRD_PARTY_NOTICES.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md), and vulnerability reporting is documented in [SECURITY.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/SECURITY.md).
- Downloaded speech models from the [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) ecosystem remain under their upstream model licenses (not covered by this package's MIT license); attribution and license notes for runtime-downloaded models are in [NOTICE](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/NOTICE). The English Kroko model card states CC-BY-SA without a version (weights are downloaded unmodified at runtime and credited in NOTICE); real-microphone, accent and noise validation is still pending.

---

## Troubleshooting

| Symptom | Resolution |
| --- | --- |
| Clicking mic shows permission denied | Allow microphone access in the browser address bar (or iOS Settings → Safari → Microphone); non-loopback origins require `HTTPS` |
| Model download is slow or stalls | Downloads resume automatically via `.part` files; in mainland China set `modelHost` to `https://hf-mirror.com` in Settings → Advanced |
| Live captions show Chinese for English speech | In Settings → Voice mode → Advanced → Streaming recognition language, select `English` (downloads ~71 MB on the first English recognition; applies on the next recognition once the model is ready). Final text is still auto-detected by SenseVoice; no need to change it |
| Unsure how to trigger push-to-talk | From idle, **hold the mic button directly**; for keyboard push-to-talk, enter voice mode first and hold **`Ctrl` (bottom-left `⌃ Control` on macOS, not `⌘ Command`)** for ≥220 ms until the status bar shows recording |
| Default Edge TTS has no audio | Edge relies on Microsoft's online service; switch to offline local `vits` / `kokoro` or a configured online preset in Settings → Read-aloud (`0.7.23` and earlier are deprecated due to an upstream handshake change — upgrade to latest) |
| Desktop Kokoro asks for Node.js | Install Node.js `>=18` on system `PATH` (or set `DSHVM_NODE`) and restart the desktop app, or switch to `vits` / `edge` |
| Loudspeaker echo interrupts playback | Default `detect` switches to hold-to-interrupt when native AEC is absent; you can also set `bargeInMode` to `manual` or `interruptLevel` to `0` |
| Wake word does not trigger | Ensure interaction mode is `toggle` (`hold` disables wake word); after each utterance or barge-in the session returns to standby — check the live standby transcript in the status bar |

---

## Development & License

Use Node.js 22.18+ on the 22.x line and pnpm 11 for local development. See the [contribution guide](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CONTRIBUTING.md#本地开发) for the full workflow.

```sh
cd plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run check:lib-drift  # check committed bundles before build overwrites lib
pnpm run build            # builds lib/index.js, lib/index.d.ts, lib/client.js, and workers
pnpm run typecheck        # dual host + browser TypeScript checks
pnpm test                 # unit tests and consistency guards
```

Released under the [MIT License](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE), with early foundations derived from [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice) (MIT).
