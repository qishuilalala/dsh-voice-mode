<p align="center">
  <img src="assets/hero-logo.png" width="120" alt="dsh-voice-mode">
</p>

<h1 align="center">dsh-voice-mode</h1>

<p align="center">Full-duplex voice mode for DeepSeek Harness — speak to type · sentence-by-sentence read-aloud · voice barge-in</p>

<p align="center"><a href="README.md">中文</a> · <b>English</b> · <a href="plugin/dsh-voice-mode/README.md">中文用户文档</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square&color=blue" alt="License: MIT"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/releases"><img src="https://img.shields.io/github/v/release/qishuilalala/dsh-voice-mode?style=flat-square&color=brightgreen&include_prereleases" alt="Latest release"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml"><img src="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main" alt="Plugin Security Scan"></a>
  <a href="https://www.npmjs.com/package/dsh-voice-mode"><img src="https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=orange" alt="npm version"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml"><img src="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
</p>

![dsh-voice-mode full-duplex voice mode](assets/hero-banner.png)

> Streaming voice input, draft insertion, sentence-by-sentence read-aloud, live captions and spoken barge-in inside DeepSeek Harness sessions. Speech recognition runs locally on the host; read-aloud defaults to Microsoft Edge online TTS, with optional offline VITS / Kokoro, OpenAI-compatible endpoints or Xiaomi MiMo. Interruption and recognition quality depend on the microphone, speaker echo cancellation and network.

> Listing statement: This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

## Status

- **Host & cross-platform compatibility**: anchors, dual host/client type checks and isolated runtime smoke verified for `dsh 0.1.1-rc.2` through `0.4.0-rc.1` (matrix 12/39/36); see the [compatibility contract](docs/compat-contract.md) for evidence and boundaries.
- **Latest release**: `v0.7.63` (2026-12-27) adds compatibility with dsh `0.4.0-alpha.3` and `0.4.0-rc.1` (matrix 12/39/36); `v0.7.62` (2026-12-24) corrects two regressions in the v0.7.61 Issue #93 fix: old auto-sends are no longer restored early or duplicated while concurrent finalizations wait in the ordered queue (`hasPendingFinals` gate), and `ECHO_TAIL_MS` is reverted to 400ms (900ms was shown to drop short replies spoken right after playback). It retains the v0.7.61 high-noise auto-send fix, default-on `noiseSuppression` (can be turned off), and dedicated `llmCorrect` model settings. `v0.7.61` (2026-12-24) first included the Issue #93 fix; `v0.7.60` (2026-12-24) adds compatibility with dsh `0.3.0-rc.5` and `0.4.0-alpha.1` and widens `engines.dsh` to `<0.5.0-0` (then matrix 13/37/34); `v0.7.59` (2026-12-23) restores search and distribution entry points: complete Chinese/English root and plugin READMEs, a 229-character bilingual npm description with 36 keywords, bilingual GitHub description, the required dsh-plugin.org listing statement and a distribution audit; it also includes the English streaming-recognition fixes from v0.7.57. Install from [npm](https://www.npmjs.com/package/dsh-voice-mode) · [GitHub Releases](https://github.com/qishuilalala/dsh-voice-mode/releases) · history in [CHANGELOG](CHANGELOG.md).
- **Unreleased on main** · Voice input preserves quotes and attachments. Updated recording, playback and offline checks are described in the [changelog](CHANGELOG.md#unreleased) and [verification report in Chinese](docs/findings/2026-12-27-voice-review.md).
- **Verification boundary**: CI covers types, tests, committed build artifacts and fresh-install imports; it does not replace real-microphone acoustics or hardware acceptance. Declared range is `>=0.1.1-rc.2 <0.5.0-0`; unlisted versions are not promised.

---

## Core capabilities

In any DeepSeek Harness session, click the mic button next to the composer to start a voice conversation:

- **Streaming dictation** — local host-side streaming ASR (`zipformer2` streaming + `SenseVoice` punctuation/ITN finalization), no speech API key required. Streaming recognition language is Chinese (default) or English (Issue #88; select English in settings; the first English recognition downloads ~71 MB); English speech no longer shows Chinese captions. ~1.5 s pause splits a sentence into the draft, ~1.2 s more quiet auto-sends (or disable auto-send for dictation only).
- **Sentence read-aloud & captions** — replies are synthesized and played sentence by sentence while the model is still generating, with 4 caption font sizes, 3 max widths, the latest 8 sentences for review, and code blocks skipped.
- **Barge-in & yielding** — speak during playback to interrupt and salvage the first words (`bargeInSalvage`); short acknowledgements (“嗯 / 对”, plus `okay` / `right` in English mode) pause playback for 1.5 s then yield (`backchannelYield`); auto or manual hold-to-talk / `Ctrl` interrupt for open speakers.
- **Three interaction modes & five TTS engines** — continuous listening (`toggle`), push-to-talk (`hold`), one-shot (`once`); Edge cloud (default), offline local VITS (Chinese) / Kokoro (mixed Chinese/English, 103 voices), OpenAI-compatible endpoints with your own key, and Xiaomi MiMo.

### Problems it solves

| Pain point | How the plugin handles it |
| --- | --- |
| Captions too small or covering the composer on narrow screens | 4 sizes (12/14/18/24 px), 3 max widths (50/70/90 vw), mobile safe-area spacing, and an expandable review after playback |
| Open speakers cause self-interruption, or a short “mm-hm” kills the whole reply | Native browser echo cancellation is detected (falls back to push-to-interrupt while playing), plus short-reply yielding and 3 interrupt sensitivity levels |
| First words at the interruption point are lost | A 2 s pre-roll ring around the detected speech start is merged into the new segment (`bargeInSalvage`) |
| Proper nouns are mistranscribed | Editable post-ASR replacement rules (`asrReplacements`) and optional lightweight LLM correction before sending (`llmCorrect`) |

---

## Interface demo

![Recorded voice mode: streaming transcription → auto-send → sentence read-aloud + live captions](plugin/dsh-voice-mode/assets/demo-voice-flow.gif)

**Mic button states and quick menu** (community contribution [@dyguests](https://github.com/dyguests), PR #16 / #17): green bars while listening, blue bars while reading, red highlight for push-to-talk, spinner while a one-shot reply is pending. Desktop **right-click** the button or touch `⋯` next to it (or long-press 0.45 s when idle, not in hold mode) to open the quick menu; with the status bar and captions turned off, every state collapses into the single mic button:

![Recorded: all voice input states collapsed into the bottom-right mic button](plugin/dsh-voice-mode/assets/demo-compact-ui.gif)

---

## Quick start

The first recognition downloads the local Chinese streaming model (~160 MB); if you mainly speak English, set **Streaming recognition language** to English under Settings → Advanced → Recognition & speech, and the first English recognition downloads the ~71 MB Kroko model; optional ~228 MB SenseVoice finalization model. Downloads support resume; for mainland China, set the model mirror to `https://hf-mirror.com`. The host LLM is configured as usual.

```sh
dsh plugin --profile web add dsh-voice-mode
# Replace web with your actual profile (e.g. desktop); restart the host after install/upgrade
```

### Gestures & shortcuts (Windows / Linux vs macOS)

| Action | Windows / Linux | macOS | Behaviour |
| --- | --- | --- | --- |
| Enter / exit voice mode | `Ctrl+Shift+V` | `⌃ Control + ⇧ Shift + V` | App-wide toggle (macOS uses `Control` by default, not `⌘ Command`); customize or clear in Settings → Shortcuts |
| Toggle from composer | `Alt+Enter` | `⌥ Option + Return` | Toggles voice mode while focused in the chat composer without inserting a newline; leaves `Ctrl/⌘ + Enter` intact for sending |
| Continuous listening (`toggle`, default) | Speak directly; hold `Ctrl` to send now | Speak directly; hold `⌃ Control` to send now | ~1.5 s pause writes the draft, ~1.2 s more quiet auto-sends; hold `Ctrl` / `⌃ Control` ≥250 ms while speaking to send on release |
| Push-to-talk (`hold`) — pointer/touch | Hold the mic button | Hold the mic button | Hold to record even from idle. Release to send by default, or keep a draft if auto-send is off. Slide up or press `Esc` to cancel. |
| Push-to-talk (`hold`) — keyboard | Hold `Ctrl` (≥220 ms) | Hold `⌃ Control` (≥220 ms) | After entering voice mode, hold to record. Release to send or keep a draft if auto-send is off. Press `Esc`, switch windows or use a key combination to cancel. |
| One-shot (`once`) | Speak one turn; auto-exits after reply | Speak one turn; auto-exits after reply | Good for single questions; holding mic or `Ctrl` / `⌃ Control` during playback interrupts and stays in voice mode |
| Interrupt / stop playback | Speak / press `Esc` | Speak / press `Esc` | In auto mode speaking stops playback; in manual mode hold mic or `Ctrl` / `⌃ Control` during playback; `Esc` once stops reading the current reply, twice exits voice mode |
| Quick menu | Right-click the mic button (or menu key) | Right-click / two-finger click the mic button | Touch devices can tap `⋯` next to the mic (or long-press 0.45 s while idle): switch mode, read scope, captions, status bar, auto-send, and **replay last sentence / last turn** (replay cache lives only in this tab's memory) |

---

## Configuration

**Universal entry on all dsh versions: Settings → Voice Mode** — the plugin registers its own settings page. Additional per-version entries:

| dsh version | Secondary entry | Settings storage |
| --- | --- | --- |
| ≤ 0.1.5 | Settings → Plugins → plugin config → Voice Mode | dsh built-in settings store |
| ≥ 0.1.6-alpha | **Plugins** in the left sidebar → installed `dsh-voice-mode` → Voice Mode card | 0.1.6: built-in store; 0.1.7+: `$DSH_HOME/voice-mode.settings.json` (0600) |

The settings panel has four tabs: ① **Voice input** (interaction mode, wake word, auto-send, barge-in mode & sensitivity, silence threshold, shortcut recording) ② **Read aloud** (read scope, engine, online presets & per-preset API keys, voice audition, rate, “Test read-aloud”) ③ **Display & interaction** (caption size/width, status bar, auto-resume, tool beep, idle timeout) ④ **Advanced** (streaming recognition language, SenseVoice finalization, ITN, spoken format, yield window, barge-in salvage, LLM correction, replacement rules, model mirror & cache).

**Settings take effect in four tiers**: ① immediate (shortcuts, interaction mode, read scope, auto-send, caption/status-bar toggles, TTS engine/preset/voice/rate, replacement rules, spoken format, model mirror) ② next recognition (streaming recognition language, SenseVoice finalization, ITN) ③ next utterance (silence threshold) ④ next voice-mode entry (other acoustic gates, wake word, caption sizes, idle timeout, etc.). Pending values are listed at the top of the card with their **current effective values**.

Full **37-key settings table**, online TTS YAML examples and HTTP routes: [Chinese user guide](plugin/dsh-voice-mode/README.md) / [English user guide](plugin/dsh-voice-mode/README.en.md).

---

## Architecture overview

![dsh-voice-mode full-duplex data flow](plugin/dsh-voice-mode/assets/architecture.svg)

```mermaid
flowchart LR
    subgraph Client["Browser client"]
        Mic["Microphone 16 kHz<br/>AudioWorklet"] --> VAD["Client segmentation & echo gate"]
        VAD -->|"0.9 s incremental PCM"| UI["Draft preview + status bar + caption overlay"]
    end

    subgraph Host["Host dsh.host"]
        ASR["zipformer2 streaming ASR<br/>(local WASM)"] --> SV["SenseVoice finalization<br/>(punctuation + ITN)"]
        SV --> Draft["Session draft<br/>auto-send / correction"]
        Draft --> Tap["llm/stream tap"]
        Tap --> Seg["Sentence segmentation & Markdown cleanup"]
        Seg --> Q["TtsQueue<br/>retry budget + epoch interrupt"]
        Q --> TTS{"TTS engine"}
        TTS -->|edge| Edge["Edge online service"]
        TTS -->|vits| Vits["Local VITS (WASM)"]
        TTS -->|kokoro| Kokoro["Local Kokoro (native addon)"]
        TTS -->|openai| OpenAI["OpenAI-compatible endpoint"]
        TTS -->|mimo| MiMo["Xiaomi MiMo TTS"]
    end

    UI -->|POST /voice-mode/asr| ASR
    Edge -.->|SSE audio frames| UI
    Vits -.->|SSE audio frames| UI
    Kokoro -.->|SSE audio frames| UI
    OpenAI -.->|SSE audio frames| UI
    MiMo -.->|SSE audio frames| UI
    VAD -.->|interrupt / cancel| Q
```

Architecture decisions are recorded in [`docs/adr/`](docs/adr/README.md) (17 ADRs).

---

## Troubleshooting

| Symptom | Resolution |
| --- | --- |
| Clicking the mic does nothing; status bar shows an error | Microphone permission missing, or the page is served over plain HTTP on a LAN IP (browsers require `localhost` or HTTPS for microphone access) |
| Not sure which key to hold (especially on Mac) | Hold the **mic button** with mouse/touch, or enter voice mode and **hold `⌃ Control`** (not `⌘ Command`) while speaking; release to send |
| Status bar stuck at “loading model… x%” | First use downloads the recognition model; under Settings → Advanced → Model mirror choose `https://hf-mirror.com`, or run `npm run prefetch` in the plugin directory |
| English speech shows Chinese captions | Set **Streaming recognition language** to `English` under Settings → Advanced (first English recognition downloads ~71 MB; applies on the next recognition once ready); final text is unaffected and still auto-detected by SenseVoice |
| Default Edge read-aloud is silent or unavailable | Edge playback depends on Microsoft's online service; use “Test read-aloud” under Settings → Read aloud, or switch to offline local `VITS` / `Kokoro` or an online preset with a configured key |
| High ambient noise or speaker echo: status keeps showing speech and the final text never sends | Auto-send no longer discards finalized text because the engine briefly reports `speech` (and recovers if a new segment ends empty after canceling the timer); browser noise suppression is requested by default (`noiseSuppression`, can be turned off); a 400ms post-playback echo tail guard is kept (900ms would drop short replies after playback and was reverted). If speakers cause self-interrupts/echo, turn off capture noise suppression or use headphones / manual barge-in |
| LLM correction makes sending wait noticeably longer | Set a dedicated provider, model and reasoning effort for `llmCorrect` under Settings → Voice Mode → Advanced (independent of the main chat model; leave both provider and model empty to use the host default). Failures/timeouts still fall back to the raw text |
| Local Kokoro on desktop (Electron) asks for Node.js | Electron limits native external buffers; the plugin looks for standalone `Node.js ≥ 18` on `PATH` (or `DSHVM_NODE`). Without it, use `Edge` or local `VITS` |
| Open speakers cause false interrupts or cannot interrupt | Default `detect` switches playback to push-to-interrupt when native echo cancellation is unavailable; if speakers are still too loud, set Barge-in mode to `manual` (hold mic or `Ctrl` during playback) or use headphones |
| Voice mode exits after 5 idle minutes | Increase `idleTimeoutMinutes` under Display & interaction (active playback and running agent turns extend the idle timer) |

For bug reports, enter voice mode and click **Copy diagnostics** in the status bar above the composer (enable it under Settings → Voice Mode → Display & interaction). `build=` is the build hash; the installed version is shown in the host's plugin details.

---

## Documentation

| Document | Content |
| --- | --- |
| [Chinese user guide](plugin/dsh-voice-mode/README.md) | Full 37-key settings table, online presets & local model config, API routes, permissions, security, development |
| [English user guide](plugin/dsh-voice-mode/README.en.md) | Full user, configuration, privacy and developer guide |
| [Compatibility contract](docs/compat-contract.md) | Verified `dsh` version matrix, OS/architecture/browser support and known boundaries |
| [Documentation index](docs/README.md) | ADRs (0001–0018), compatibility, QA, maintenance state and discovery-entry audit |
| [CHANGELOG.md](CHANGELOG.md) | Release history |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Build from source, checks, issue reports and release process |
| [SECURITY.md](SECURITY.md) | Security policy, data boundaries and private vulnerability reports |
| [Distribution & discoverability](docs/distribution.md) | Repository-owned entry points: bilingual READMEs, npm keywords and description limit, GitHub metadata, screenshot declarations and guards |

---

## Contributing, license & credits

- **Contributing**: read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening issues or PRs; architecture context is in [CONTEXT.md](CONTEXT.md) and [docs/adr/](docs/adr/README.md).
- **License**: [MIT License](LICENSE) (third-party inline dependencies are listed in [THIRD_PARTY_NOTICES.md](plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md); runtime-downloaded speech models remain under their upstream licenses, see [NOTICE](plugin/dsh-voice-mode/NOTICE)).
- **Credits**:
  - Early upstream: [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice)
  - Core speech stack: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0; local streaming ASR / SenseVoice / VITS / Kokoro), [msedge-tts](https://github.com/Migushthe2nd/MsEdgeTTS) (Edge synthesis)
  - Community: thanks to [@dyguests](https://github.com/dyguests) and other contributors, and to [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) for listing this plugin
