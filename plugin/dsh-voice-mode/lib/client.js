globalThis.__DSHVM_BUILD_TAG__ = "6e1fd61";
window.__ModuleLoader__.load({ id: "dsh-voice-mode", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from2, except, desc) => {
  if (from2 && typeof from2 === "object" || typeof from2 === "function") {
    for (let key of __getOwnPropNames(from2))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from2[key], enumerable: !(desc = __getOwnPropDesc(from2, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  MicButton: () => MicButton,
  VoiceOverlay: () => VoiceOverlay,
  VoiceStatusBar: () => VoiceStatusBar,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var React2 = __toESM(require("react"), 1);
var import_react3 = require("react");

// src/resample.ts
function resampleLinear(src, srcRate, dstRate) {
  if (srcRate === dstRate) return src;
  if (src.length === 0) return src;
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.floor(src.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, src.length - 1);
    const frac = pos - i0;
    out[i] = src[i0] + (src[i1] - src[i0]) * frac;
  }
  return out;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/asr-replacements.js
var REPLACEMENTS_MAX_PAYLOAD_BYTES = 12e3;
var UTF8_ENCODER = new TextEncoder();
function replacementsPayloadBytes(rules) {
  return UTF8_ENCODER.encode(JSON.stringify(rules ?? [])).length;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/redact.js
var PREFIXED = [
  { re: /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /\b(Basic\s+)[A-Za-z0-9+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /\b((?:api[-_]?key|x-api-key)\s*[:=]\s*)[A-Za-z0-9._~+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /(https?:\/\/)([^:@/\s]+:[^@/\s]+)(@)/gi, to: "$1<redacted>$3" },
  { re: /([?&](?:api[_-]?key|access_token|token|key)=)([^&\s#]+)/gi, to: "$1<redacted>" },
  // Matches both complete JSON string values and values truncated before the closing quote.
  {
    re: /("(?:[a-zA-Z0-9_-]*?(?:api[_-]?key|token|secret|password))"\s*:\s*")([^"\\]{6,})("|$)/gi,
    to: "$1<redacted>$3"
  }
];
var BARE = [
  /\bsk-(?:proj|live|test|ant)-[A-Za-z0-9._-]{8,}/g,
  /\bsk[-_][A-Za-z0-9._-]{8,}/g,
  /\bgsk_[A-Za-z0-9._-]{8,}/g,
  /\brk_(?:live|test)_[A-Za-z0-9._-]{8,}/g,
  /\bAIza[A-Za-z0-9._-]{10,}/g,
  /\bgh[pousr]_[A-Za-z0-9_]{10,}/g,
  // Mixed-case + digit high-entropy token (>=20 chars); excludes 64-hex SHA256 digests and '/' paths.
  /\b(?![0-9a-fA-F]{64}\b)(?=[A-Za-z0-9+=_-]*[A-Z])(?=[A-Za-z0-9+=_-]*[a-z])(?=[A-Za-z0-9+=_-]*[0-9])[A-Za-z0-9+=_-]{20,}\b/g,
  // 32-hex keys (MD5-shaped secrets); 64-hex SHA256 digests remain intact.
  /\b[0-9a-f]{32}\b/gi
];
function coerceText(value) {
  if (typeof value === "string")
    return value;
  if (value === null || value === void 0)
    return "";
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (value instanceof Error)
    return value.message;
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}
function redactSecrets(text) {
  let out = coerceText(text);
  for (const { re, to } of PREFIXED)
    out = out.replace(re, to);
  for (const re of BARE)
    out = out.replace(re, "<redacted>");
  return out;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/engine-kind.js
var CLOUD_TTS_ENGINE_KINDS = ["openai-compat", "mimo"];
function isCloudTtsEngine(value) {
  return CLOUD_TTS_ENGINE_KINDS.includes(value);
}
function isThirdPartyTtsEngine(value) {
  return value === "openai-compat" || value === "mimo";
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/voice-catalog.js
var MIMO_VOICES = [
  "mimo_default",
  "\u51B0\u7CD6",
  "\u8309\u8389",
  "\u82CF\u6253",
  "\u767D\u6866",
  "Mia",
  "Chloe",
  "Milo",
  "Dean"
];
var VITS_SPEAKERS = [
  { name: "suyingxue", sid: 0, zh: "\u7D20\u6620\u96EA", en: "Su Yingxue", gender: "F" },
  { name: "gunian", sid: 1, zh: "\u987E\u5FF5", en: "Gu Nian", gender: "M" },
  { name: "fushiyu", sid: 2, zh: "\u5085\u65AF\u9047", en: "Fu Siyu", gender: "F" },
  { name: "bingjiao", sid: 3, zh: "\u51B0\u5A07", en: "Bing Jiao", gender: "M" },
  { name: "bazong", sid: 4, zh: "\u9738\u603B", en: "Ba Zong", gender: "M" }
];
var KOKORO_F0 = [
  224,
  189,
  154,
  261,
  226,
  222,
  220,
  229,
  198,
  186,
  212,
  293,
  233,
  161,
  247,
  207,
  218,
  216,
  220,
  238,
  242,
  229,
  198,
  286,
  211,
  190,
  264,
  261,
  226,
  147,
  216,
  240,
  233,
  188,
  222,
  247,
  253,
  270,
  276,
  276,
  279,
  320,
  247,
  296,
  276,
  235,
  139,
  240,
  282,
  282,
  238,
  226,
  273,
  216,
  286,
  270,
  198,
  179,
  117,
  130,
  114,
  128,
  108,
  106,
  122,
  136,
  190,
  112,
  108,
  128,
  131,
  111,
  110,
  132,
  138,
  189,
  137,
  148,
  151,
  127,
  135,
  111,
  138,
  114,
  125,
  158,
  128,
  156,
  132,
  162,
  131,
  136,
  142,
  124,
  129,
  136,
  126,
  135,
  161,
  150,
  124,
  104,
  124
];
var KOKORO_NAMED = {
  48: { name: "zf_xiaobei", zh: "\u5C0F\u5317", en: "Xiaobei" },
  49: { name: "zf_xiaoni", zh: "\u5C0F\u59AE", en: "Xiaoni" },
  50: { name: "zf_xiaoxiao", zh: "\u5C0F\u5C0F", en: "Xiaoxiao" },
  51: { name: "zf_xiaoyi", zh: "\u5C0F\u827A", en: "Xiaoyi" }
};
var KOKORO_POPULAR_MALE = {
  62: "deep",
  68: "rich",
  75: "clear",
  76: "magnetic"
};
var KOKORO_PINNED = [62, 68, 75, 76];
var KOKORO_VOICES = [
  ...KOKORO_PINNED.map((sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })),
  ...KOKORO_F0.map((_, sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })).filter((v) => !KOKORO_PINNED.includes(v.sid))
];
var SILICONFLOW_SYSTEM_VOICES = [
  "alex",
  "benjamin",
  "charles",
  "david",
  "anna",
  "bella",
  "claire",
  "diana"
];
var OPENAI_API_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "marin",
  "cedar",
  "nova",
  "onyx",
  "sage",
  "shimmer"
];
var TTS_OPENAI_PRESETS = {
  "siliconflow-cosyvoice2": {
    id: "siliconflow-cosyvoice2",
    label: "SiliconFlow \xB7 CosyVoice2",
    region: "cn",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "FunAudioLLM/CosyVoice2-0.5B",
    voice: "FunAudioLLM/CosyVoice2-0.5B:alex",
    voices: SILICONFLOW_SYSTEM_VOICES.map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`),
    requiresKey: true
  },
  "siliconflow-fish": {
    id: "siliconflow-fish",
    label: "SiliconFlow \xB7 Fish Speech 1.5",
    region: "cn",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "fishaudio/fish-speech-1.5",
    voice: "fishaudio/fish-speech-1.5:anna",
    voices: SILICONFLOW_SYSTEM_VOICES.map((v) => `fishaudio/fish-speech-1.5:${v}`),
    requiresKey: true
  },
  "openrouter-openai": {
    id: "openrouter-openai",
    label: "OpenRouter \xB7 GPT-4o Mini TTS",
    region: "global",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini-tts-2025-12-15",
    voice: "alloy",
    voices: [...OPENAI_API_VOICES],
    requiresKey: true
  },
  "openai-official": {
    id: "openai-official",
    label: "OpenAI \xB7 GPT-4o Mini TTS",
    region: "global",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini-tts",
    voice: "marin",
    voices: [...OPENAI_API_VOICES],
    requiresKey: true
  },
  "groq-playai": {
    id: "groq-playai",
    label: "Groq \xB7 PlayAI TTS",
    region: "global",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "playai-tts",
    voice: "Fritz-PlayAI",
    voices: ["Fritz-PlayAI"],
    requiresKey: true
  },
  "selfhosted-kokoro": {
    id: "selfhosted-kokoro",
    label: "Self-hosted \xB7 Kokoro-FastAPI",
    region: "local",
    baseUrl: "http://127.0.0.1:8880/v1",
    model: "kokoro",
    voice: "zf_xiaobei",
    voices: ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi"],
    requiresKey: false
  },
  "selfhosted-vllm": {
    id: "selfhosted-vllm",
    label: "Self-hosted \xB7 vLLM-Omni",
    region: "local",
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "tts-1",
    voice: "default",
    voices: ["default"],
    requiresKey: false
  }
};
var EDGE_COMMON_VOICES = [
  { v: "zh-CN-XiaoxiaoNeural", zh: "\u6653\u6653", en: "Xiaoxiao", gender: "F", accent: "mandarin" },
  { v: "zh-CN-XiaoyiNeural", zh: "\u6653\u4F0A", en: "Xiaoyi", gender: "F", accent: "mandarin" },
  { v: "zh-CN-YunxiNeural", zh: "\u4E91\u5E0C", en: "Yunxi", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunjianNeural", zh: "\u4E91\u5065", en: "Yunjian", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunyangNeural", zh: "\u4E91\u626C", en: "Yunyang", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunxiaNeural", zh: "\u4E91\u590F", en: "Yunxia", gender: "M", accent: "mandarin" },
  { v: "zh-CN-liaoning-XiaobeiNeural", zh: "\u5C0F\u5317", en: "Xiaobei", gender: "F", accent: "northeast" },
  { v: "zh-CN-shaanxi-XiaoniNeural", zh: "\u5C0F\u59AE", en: "Xiaoni", gender: "F", accent: "shaanxi" },
  { v: "zh-HK-HiuMaanNeural", zh: "\u6653\u66FC", en: "HiuMaan", gender: "F", accent: "cantonese" },
  { v: "zh-HK-WanLungNeural", zh: "\u4E91\u9F99", en: "WanLung", gender: "M", accent: "cantonese" },
  { v: "zh-TW-HsiaoYuNeural", zh: "\u5C0F\u96E8", en: "HsiaoYu", gender: "F", accent: "taiwan" },
  { v: "zh-TW-YunJheNeural", zh: "\u4E91\u54F2", en: "YunJhe", gender: "M", accent: "taiwan" },
  { v: "en-US-AriaNeural", zh: "Aria", en: "Aria", gender: "F", accent: "english" },
  { v: "en-US-GuyNeural", zh: "Guy", en: "Guy", gender: "M", accent: "english" }
];

// src/wakeword.ts
var WAKE_LEAD_CHARS = 3;
var WAKE_MAX_EDITS = 1;
function normalizeWake(text) {
  return String(text ?? "").toLowerCase().replace(/^[\s\u3000]*(?:so|um|uh|er|well)(?=[\s\u3000，。！？!?；;、,.]|$)/, "").replace(/[\s\u3000]+/g, "").replace(/[，。！？!?；;、,.]/g, "").replace(/^(嗯+|哎+|呃+|这个+|那个+)[，。！？!?；;、,.\s\u3000]*/, "");
}
function editDistanceWithin(a, b, max) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev = new Array(lb + 1);
  let cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return prev[lb];
}
function wakePrefixLength(text, wakeWord) {
  const w = normalizeWake(wakeWord);
  if (!w || w.length < 2) return 0;
  const raw = String(text ?? "");
  for (let i = 1; i <= raw.length; i++) {
    const p = normalizeWake(raw.slice(0, i));
    if (p.length < w.length) continue;
    if (p.length > w.length + WAKE_MAX_EDITS) break;
    if (editDistanceWithin(p, w, WAKE_MAX_EDITS) <= WAKE_MAX_EDITS) return i;
  }
  return 0;
}
function stripWakePrefix(text, wakeWord) {
  const n = wakePrefixLength(text, wakeWord);
  const raw = String(text ?? "");
  if (n <= 0) return raw;
  return raw.slice(n).replace(/^[\s\u3000，。！？!?；;、,.]+/, "");
}
function matchWakeWord(partial, wakeWord) {
  const w = normalizeWake(wakeWord);
  if (!w) return false;
  const p = normalizeWake(partial);
  if (!p) return false;
  if (p.startsWith(w)) return true;
  if (w.length < 2) return false;
  if (!/[\u3400-\u9fff]/.test(w) && w.length < 5) return false;
  const maxStart = Math.min(WAKE_LEAD_CHARS, p.length - 1);
  for (let start = 0; start <= maxStart; start++) {
    const available = p.length - start;
    const minLen = Math.max(1, w.length - WAKE_MAX_EDITS);
    const maxLen = Math.min(w.length + WAKE_MAX_EDITS, available);
    for (let len = minLen; len <= maxLen; len++) {
      if (len < 2 && w.length >= 2) continue;
      const window2 = p.slice(start, start + len);
      if (editDistanceWithin(window2, w, WAKE_MAX_EDITS) <= WAKE_MAX_EDITS) return true;
    }
  }
  return false;
}

// src/fixture-recorder.ts
var FLAG = "dsh-voice-mode.record";
var MAX_SECONDS = 180;
var SAMPLE_RATE = 16e3;
function recordMode() {
  try {
    const v = localStorage.getItem(FLAG);
    if (v === "full") return "full";
    if (v === "meta" || v === "1") return "meta";
  } catch {
  }
  return "off";
}
var Track = class {
  chunks = [];
  total = 0;
  push(f) {
    const out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const v = Math.max(-1, Math.min(1, f[i]));
      out[i] = v < 0 ? v * 32768 : v * 32767;
    }
    this.chunks.push(out);
    this.total += out.length;
  }
  get length() {
    return this.total;
  }
  toBase64() {
    const all = new Int16Array(this.total);
    let off = 0;
    for (const c of this.chunks) {
      all.set(c, off);
      off += c.length;
    }
    const bytes = new Uint8Array(all.buffer);
    let bin = "";
    const STEP = 32768;
    for (let i = 0; i < bytes.length; i += STEP) {
      bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
    }
    return btoa(bin);
  }
  /** 复制另一轨前 chunks.length - dropLast 块（中段首次分叉时回填前置帧保对齐）。 */
  copyPrefixFrom(other, dropLast = 0) {
    const end = Math.max(0, other.chunks.length - dropLast);
    for (let i = 0; i < end; i++) {
      this.chunks.push(other.chunks[i]);
      this.total += other.chunks[i].length;
    }
  }
  clear() {
    this.chunks = [];
    this.total = 0;
  }
};
var FixtureRecorder = class {
  mode = "off";
  active = false;
  startedAt = 0;
  frames = [];
  marks = [];
  detects = [];
  micTrack = new Track();
  refTrack = new Track();
  resTrack = new Track();
  /** 残差与 mic 是否出现过差异（原生 AEC 失效时自研 NLMS 生效）——决定是否落残差轨。 */
  resDiffers = false;
  env = {};
  badge = null;
  userSpeaking = false;
  keyHandler = null;
  get isActive() {
    return this.active;
  }
  /** 进入语音模式时调用。档位为 off 时什么都不做。 */
  begin(env) {
    const mode = recordMode();
    if (mode === "off") {
      this.mode = "off";
      return;
    }
    if (this.active) this.save("restart");
    this.mode = mode;
    this.active = true;
    this.startedAt = Date.now();
    this.frames = [];
    this.marks = [];
    this.detects = [];
    this.micTrack.clear();
    this.refTrack.clear();
    this.resTrack.clear();
    this.resDiffers = false;
    this.userSpeaking = false;
    this.env = env;
    this.mark("begin", mode);
    this.mountBadge();
    this.bindKeys();
    try {
      ;
      window.__dshvmRec = {
        \u8BF4\u8BDD\u5F00\u59CB: () => this.setUserSpeaking(true),
        \u8BF4\u8BDD\u7ED3\u675F: () => this.setUserSpeaking(false),
        \u4FDD\u5B58: () => this.save("console"),
        \u6807\u6CE8: (kind, note) => this.mark(kind, note),
        \u72B6\u6001: () => ({ mode: this.mode, \u5E27\u6570: this.frames.length, \u6807\u6CE8\u6570: this.marks.length, \u8BF4\u8BDD\u4E2D: this.userSpeaking })
      };
    } catch {
    }
    console.log(
      `[dsh-voice][rec] \u5F00\u59CB\u5F55\u5236\uFF08${mode}\uFF09\xB7 F8=\u6807\u6CE8\u8BF4\u8BDD \xB7 F9=\u4FDD\u5B58\u4E0B\u8F7D
[dsh-voice][rec] \u952E\u76D8\u4E0D\u7075\u65F6\u7528\u63A7\u5236\u53F0\uFF1A__dshvmRec.\u8BF4\u8BDD\u5F00\u59CB() / .\u8BF4\u8BDD\u7ED3\u675F() / .\u4FDD\u5B58() / .\u72B6\u6001()`
    );
  }
  /**
   * 逐帧写入。在 asr.ts handleAudio 里 AEC 与门控统计算完之后调用。
   * micPre = AEC 前（重采样后）；ref = 参考窗；res = AEC 后残差（判定链实际输入）。
   */
  frame(micPre, ref, res, stats) {
    if (!this.active) return;
    const t3 = Date.now() - this.startedAt;
    if (t3 > MAX_SECONDS * 1e3) {
      this.mark("auto-stop", `\u5230\u8FBE ${MAX_SECONDS}s \u4E0A\u9650`);
      this.save("maxlen");
      return;
    }
    this.frames.push({
      t: t3,
      rms: round6(stats.rms),
      mic: round6(rmsOf(micPre)),
      ref: round6(ref ? rmsOf(ref) : 0),
      fl: round6(stats.floorRms),
      pk: round6(stats.peakRms),
      dt: stats.doubleTalk ? 1 : 0,
      pt: stats.playingTail ? 1 : 0
    });
    if (this.mode === "full") {
      this.micTrack.push(micPre);
      this.refTrack.push(ref ?? new Float32Array(micPre.length));
      if (res !== micPre) {
        if (!this.resDiffers) {
          this.resDiffers = true;
          this.resTrack.copyPrefixFrom(this.micTrack, 1);
        }
        this.resTrack.push(res);
      } else if (this.resDiffers) {
        this.resTrack.push(res);
      }
    }
    this.refreshBadge();
  }
  /**
   * 检测通道一次往返（A 档埋点）：分离「请求在途慢」与「客户端没排上」。
   * 停顿归因的唯一依据——回报间隔 = 往返耗时 + 客户端等待，此处记的是前者。
   */
  noteDetect(sentAt, rttMs, ok, samples) {
    if (!this.active) return;
    this.detects.push({ t: sentAt - this.startedAt, rtt: rttMs, ok: ok ? 1 : 0, n: samples });
  }
  /** host 下行 isSpeech：盖在最近一帧上。 */
  noteIsSpeech(speech) {
    if (!this.active || speech === void 0) return;
    const last = this.frames[this.frames.length - 1];
    if (last) last.spk = speech ? 1 : 0;
  }
  /** 播放态（裸口径）变化 / 打断触发 / 句子边界等事件。 */
  mark(kind, note) {
    if (!this.active && kind !== "begin") return;
    this.marks.push({ t: Date.now() - this.startedAt, kind, note });
  }
  /** 保存并触发下载。reason 只用于文件名与日志。 */
  save(reason = "manual") {
    if (!this.active) return;
    this.active = false;
    this.unbindKeys();
    this.unmountBadge();
    const durationMs = Date.now() - this.startedAt;
    const payload = {
      schema: "dsh-voice-mode/fixture@1",
      recordedAt: new Date(this.startedAt).toISOString(),
      reason,
      mode: this.mode,
      sampleRate: SAMPLE_RATE,
      durationMs,
      env: this.env,
      frames: this.frames,
      marks: this.marks,
      detects: this.detects
    };
    if (this.mode === "full" && this.micTrack.length > 0) {
      payload.audio = {
        encoding: "int16le-base64",
        mic: this.micTrack.toBase64(),
        ref: this.refTrack.toBase64(),
        ...this.resDiffers ? { res: this.resTrack.toBase64() } : {}
      };
    }
    const name2 = `dshvm-fixture-${new Date(this.startedAt).toISOString().replace(/[:.]/g, "-")}-${reason}.json`;
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name2;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e4);
      console.log(
        `[dsh-voice][rec] \u5DF2\u4FDD\u5B58 ${name2}\uFF1A${this.frames.length} \u5E27 / ${(durationMs / 1e3).toFixed(1)}s / \u6807\u6CE8 ${this.marks.length} \u6761 / \u68C0\u6D4B\u5F80\u8FD4 ${this.detects.length} \u6B21`
      );
    } catch (e) {
      console.warn("[dsh-voice][rec] \u4FDD\u5B58\u5931\u8D25\uFF1A" + redactSecrets(e));
    }
    this.micTrack.clear();
    this.refTrack.clear();
    this.resTrack.clear();
  }
  /** 说话区间标注（键盘与控制台入口共用；重复置同一状态不产生重复标注）。 */
  setUserSpeaking(on) {
    if (!this.active || this.userSpeaking === on) return;
    this.userSpeaking = on;
    this.mark(on ? "user-speech-start" : "user-speech-end");
    console.log(`[dsh-voice][rec] \u6807\u6CE8\uFF1A${on ? "\u5F00\u59CB\u8BF4\u8BDD" : "\u8BF4\u5B8C\u4E86"}`);
    this.refreshBadge();
  }
  // ── 键盘标注 ──
  bindKeys() {
    this.keyHandler = (e) => {
      if (e.key === "F8") {
        e.preventDefault();
        this.setUserSpeaking(!this.userSpeaking);
      } else if (e.key === "F9") {
        e.preventDefault();
        this.save("hotkey");
      }
    };
    window.addEventListener("keydown", this.keyHandler, true);
  }
  unbindKeys() {
    if (this.keyHandler) window.removeEventListener("keydown", this.keyHandler, true);
    this.keyHandler = null;
  }
  // ── 徽标（自包含 DOM，不接 React）──
  mountBadge() {
    try {
      const el = document.createElement("div");
      el.style.cssText = [
        "position:fixed",
        "top:8px",
        "right:8px",
        "z-index:2147483647",
        "padding:6px 10px",
        "border-radius:6px",
        "background:rgba(180,20,20,.92)",
        "color:#fff",
        "font:12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace",
        "pointer-events:none",
        "white-space:pre"
      ].join(";");
      document.body.appendChild(el);
      this.badge = el;
      this.refreshBadge();
    } catch {
    }
  }
  refreshBadge() {
    if (!this.badge) return;
    const s = ((Date.now() - this.startedAt) / 1e3).toFixed(1);
    const last = this.frames[this.frames.length - 1];
    this.badge.textContent = `\u25CF REC ${this.mode}  ${s}s  ${this.frames.length}\u5E27` + (this.userSpeaking ? "  [\u8BF4\u8BDD\u4E2D]" : "") + (last ? `
resid ${last.rms.toFixed(4)}  floor ${last.fl.toFixed(4)}  peak ${last.pk.toFixed(4)}` : "") + "\nF8 \u6807\u6CE8\u8BF4\u8BDD \xB7 F9 \u4FDD\u5B58";
  }
  unmountBadge() {
    try {
      this.badge?.remove();
    } catch {
    }
    this.badge = null;
  }
};
function rmsOf(x) {
  if (x.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}
var round6 = (v) => Math.round(v * 1e6) / 1e6;
var fixtureRecorder = new FixtureRecorder();

// src/asr.ts
function terminalCustomAsrKey(body) {
  const code = body && typeof body === "object" ? body.code : void 0;
  if (code === "asr_custom_unavailable") return "asrCustomUnavailable";
  if (code === "asr_custom_segment_lost") return "asrCustomSegmentLost";
  return null;
}
var workletBlobUrl = null;
var BACKCHANNEL_WORDS = /* @__PURE__ */ new Set([
  "\u55EF",
  "\u54CE",
  "\u5443",
  "\u54E6",
  "\u5662",
  "\u5BF9",
  "\u597D",
  "\u884C",
  "\u662F",
  "\u55EF\u55EF",
  "\u597D\u597D",
  "so",
  "um",
  "uh",
  "yeah",
  "right",
  "ok"
]);
var EN_BACKCHANNEL_WORDS = /* @__PURE__ */ new Set([...BACKCHANNEL_WORDS, "okay"]);
function normalizeBackchannel(text) {
  return String(text ?? "").replace(/[\s\u3000]+/g, "").toLowerCase().replace(/[，。！？!?；;、,.]/g, "");
}
function matchBackchannel(partial, english = false) {
  const p = normalizeBackchannel(partial);
  if (!p || p.length > (english ? 5 : 4)) return false;
  return (english ? EN_BACKCHANNEL_WORDS : BACKCHANNEL_WORDS).has(p);
}
var SAMPLE_RATE2 = 16e3;
var SPEECH_RMS = 0.015;
var LEVEL_CEILING = 0.25;
var MAX_SEGMENT_MS = 3e4;
var MIN_SPEECH_MS = 250;
var PRE_PAD_MS = 250;
var PRE_ROLL_MS = 2e3;
var PARTIAL_INTERVAL_MS = 100;
var PARTIAL_MIN_S = 0.4;
var PARTIAL_MAX_S = 30;
var HOLD_SECOND_MAX_BYTES = 3 * 1024 * 1024;
var BUFFER_SIZE = 1024;
function createAsrEngine(settings, sessionId) {
  const config = { ...settings, mode: settings.mode ?? "toggle" };
  let segmentEnglish = false;
  let segmentSeq = 0;
  const beginSegment = () => {
    config.silenceMs = settings.silenceMs;
    segmentEnglish = settings.streamingAsrModel?.() === "en";
    segmentTerminalAsr = false;
    segmentSeq++;
  };
  const wakeWord = (config.wakeWord ?? "").trim().toLowerCase().replace(/[\s\u3000]+/g, "");
  let wakeEnabled = wakeWord !== "" && config.mode !== "hold";
  let runtimeBargeInMode = config.bargeInMode ?? "auto";
  let state = "idle";
  const stateListeners = /* @__PURE__ */ new Set();
  const errorListeners = /* @__PURE__ */ new Set();
  const emitError = (msg, meta) => {
    for (const fn of errorListeners) {
      try {
        fn(msg, meta);
      } catch {
      }
    }
  };
  const transcriptListeners = /* @__PURE__ */ new Set();
  const partialListeners = /* @__PURE__ */ new Set();
  const speechStartListeners = /* @__PURE__ */ new Set();
  const emitSpeechStart = (fresh) => {
    for (const fn of speechStartListeners) {
      try {
        fn(fresh);
      } catch {
      }
    }
  };
  const emptyFinalListeners = /* @__PURE__ */ new Set();
  const emitEmptyFinal = (wakeOnly) => {
    for (const fn of emptyFinalListeners) {
      try {
        fn(wakeOnly);
      } catch {
      }
    }
  };
  const noticeListeners = /* @__PURE__ */ new Set();
  const levelListeners = /* @__PURE__ */ new Set();
  const telemetryListeners = /* @__PURE__ */ new Set();
  let utteranceEndAt = null;
  let telemetryRound = 0;
  const emitTelemetry = (stage) => {
    if (stage === "utterance-end") telemetryRound++;
    const ev = { stage, at: Date.now() };
    for (const fn of telemetryListeners) {
      try {
        fn(ev);
      } catch {
      }
    }
  };
  let audioCtx = null;
  let stream = null;
  let processor = null;
  let workletNode = null;
  let active = false;
  let stopRequested = false;
  let startSeq = 0;
  let inFlush = false;
  let ctxRate = SAMPLE_RATE2;
  let speechActive = false;
  let segment = [];
  let segmentMs = 0;
  let speechMs = 0;
  let silenceMs = 0;
  let prePad = [];
  let holdActive = false;
  let holdTrimmed = false;
  const echo = config.echo;
  let lastPollAt = 0;
  let partialInFlight = false;
  let resetGate = Promise.resolve();
  let resettingSession;
  let segmentEpoch = 0;
  let segmentTerminalAsr = false;
  let discardGen = 0;
  let finalizeSeq = 0;
  let suppressAutoSendThroughSeq = 0;
  let nextEmitSeq = 1;
  const pendingFinals = /* @__PURE__ */ new Map();
  const lateFinals = /* @__PURE__ */ new Map();
  let wakeSilenceMs = 0;
  let wakeConsumed = false;
  let forcePending = false;
  let uploadedSamples = 0;
  let detectChunks = [];
  let detectSent = 0;
  let detectInFlight = false;
  let detectGeneration = 0;
  const salvageEnabled = config.bargeInSalvage !== false;
  let preRoll = [];
  let preRollMs = 0;
  let preRollStartWall = 0;
  let preRollSeedWall = null;
  let wasPlaying = false;
  let rawPlayingSinceWall = 0;
  let gateQueryScope = false;
  let partialFailStreak = 0;
  let detectFailStreak = 0;
  let salvagedSegment = false;
  let yieldedSegment = false;
  const asrUrl = (final, offset, epoch) => `${location.origin}${config.basePath.replace(/\/+$/, "")}/asr?sessionId=${encodeURIComponent(sessionId)}&final=${final ? 1 : 0}` + (offset !== void 0 ? `&offset=${offset}` : "") + (epoch !== void 0 ? `&epoch=${epoch}` : "") + // 批 7N（ADR-0006）：manual 模式下上传带 &manual=1，host 服务端据此放行（防御性守卫）。
  // handleAudio 入口已先在 manual + !holdActive 时 early return，所以能到这儿的帧必然
  // holdActive=true；带 manual=1 仅是冗余信号（host 拿不到 holdActive 状态）。
  // 批 7O：detect 经探测落 manual 时同样带 manual=1（runtimeBargeInMode 已解析）。
  (runtimeBargeInMode === "manual" ? "&manual=1" : "");
  const setState = (s) => {
    state = s;
    for (const fn of stateListeners) {
      try {
        fn(s);
      } catch {
      }
    }
  };
  const emit = (listeners2, text, meta) => {
    const t3 = text.trim();
    if (!t3 && !meta?.force) return;
    for (const fn of listeners2) {
      try {
        fn(t3, meta);
      } catch {
      }
    }
  };
  const flushOrderedFinals = () => {
    while (pendingFinals.has(nextEmitSeq)) {
      const item = pendingFinals.get(nextEmitSeq);
      pendingFinals.delete(nextEmitSeq);
      nextEmitSeq++;
      if (item && item.discardGen === discardGen && (active || draining)) {
        const late = item.segmentSeq !== void 0 && item.segmentSeq <= suppressAutoSendThroughSeq;
        const meta = late ? { ...item.meta, noAutoSend: true } : item.meta;
        emit(transcriptListeners, item.text, draining ? { force: false, flushed: true } : meta);
      }
    }
  };
  const settleFinal = (seq, item) => {
    const late = lateFinals.get(seq);
    if (!late && seq < nextEmitSeq) return;
    pendingFinals.set(seq, item);
    if (late) late.drain();
    else flushOrderedFinals();
    wakeDrainWaiters();
  };
  const forgetFinals = () => {
    while (nextEmitSeq <= finalizeSeq) pendingFinals.delete(nextEmitSeq++);
    wakeDrainWaiters();
  };
  const detachFinals = (last, save) => {
    const generation = discardGen;
    let cursor = nextEmitSeq;
    const drain = () => {
      while (cursor <= last && pendingFinals.has(cursor)) {
        const item = pendingFinals.get(cursor);
        pendingFinals.delete(cursor);
        lateFinals.delete(cursor++);
        if (item?.discardGen === generation && item.text) save?.(item.text);
      }
    };
    const batch = { generation, drain };
    while (nextEmitSeq <= last) lateFinals.set(nextEmitSeq++, batch);
    drain();
  };
  const resetFailStreaks = () => {
    partialFailStreak = 0;
    detectFailStreak = 0;
  };
  const sliceChunks = (chunks, from2) => {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Float32Array(Math.max(0, total - from2));
    if (out.length === 0) return out;
    let off = 0;
    let acc = 0;
    for (const c of chunks) {
      if (off >= out.length) break;
      const sub = c.subarray(Math.max(0, from2 - acc));
      const n = Math.min(sub.length, out.length - off);
      out.set(sub.subarray(0, n), off);
      off += n;
      acc += c.length;
    }
    return out;
  };
  const sliceSince = (from2) => sliceChunks(segment, from2);
  const deliverIsSpeech = (speech) => {
    gateQueryScope = true;
    try {
      config.onIsSpeech?.(speech);
    } finally {
      gateQueryScope = false;
    }
  };
  const requestPartial = async () => {
    if (partialInFlight || segment.length === 0) return;
    if (segmentTerminalAsr) return;
    await resetGate;
    if (partialInFlight || segment.length === 0) return;
    const total = segment.reduce((n, c) => n + c.length, 0);
    const seconds = total / SAMPLE_RATE2;
    if (seconds < PARTIAL_MIN_S || seconds > PARTIAL_MAX_S) return;
    const from2 = uploadedSamples;
    if (total - from2 <= 0) return;
    const samples = sliceSince(from2);
    const epoch = segmentEpoch;
    partialInFlight = true;
    try {
      let res = await fetch(asrUrl(false, from2, epoch), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: samples.buffer,
        signal: AbortSignal.timeout(5e3)
      });
      if (epoch !== segmentEpoch || !active) return;
      if (res.status === 202) {
        if (state !== "wake") setState("loading-model");
        const retry = await new Promise((resolve2) => {
          setTimeout(async () => {
            if (!active || epoch !== segmentEpoch) {
              resolve2(new Response(null, { status: 410 }));
              return;
            }
            try {
              const r2 = await fetch(asrUrl(false, from2, epoch), {
                method: "POST",
                headers: { "content-type": "application/octet-stream" },
                body: samples.buffer,
                signal: AbortSignal.timeout(5e3)
                // I1：重试同样要超时（否则重试挂起仍锁死 partialInFlight）
              });
              resolve2(r2);
            } catch {
              resolve2(new Response(null, { status: 503 }));
            }
          }, 5e3);
        });
        res = retry;
        if (res.status === 202) {
          if (epoch === segmentEpoch && active && state !== "wake") setState("loading-model");
          return;
        }
      }
      if (res.status === 403 && config.onSessionExpired) {
        let expireTimer = null;
        const recovered = await Promise.race([
          config.onSessionExpired(),
          new Promise((resolve2) => {
            expireTimer = setTimeout(() => resolve2(false), 5e3);
          })
        ]).finally(() => {
          if (expireTimer) clearTimeout(expireTimer);
        }).catch(() => false);
        if (recovered && active && epoch === segmentEpoch) {
          uploadedSamples = 0;
          try {
            res = await fetch(asrUrl(false, 0, epoch), {
              method: "POST",
              headers: { "content-type": "application/octet-stream" },
              body: sliceSince(0).buffer,
              signal: AbortSignal.timeout(5e3)
              // I1：恢复重发同样要超时（挂起不 reject 会锁死 partialInFlight）
            });
          } catch {
          }
          if (res.status === 202) {
            if (epoch === segmentEpoch && active && state !== "wake") setState("loading-model");
            return;
          }
        }
      }
      if (epoch !== segmentEpoch || !active) return;
      if (!res.ok) {
        let terminalKey = null;
        try {
          terminalKey = terminalCustomAsrKey(await res.json());
        } catch {
        }
        if (epoch !== segmentEpoch || !active) return;
        if (terminalKey) {
          segmentTerminalAsr = true;
          const failedSeq = segmentSeq;
          suppressAutoSendThroughSeq = Math.max(suppressAutoSendThroughSeq, failedSeq);
          emitError(terminalKey, { segmentSeq: failedSeq });
          return;
        }
        if (res.status !== 202 && ++partialFailStreak >= 3) emit(noticeListeners, "partialFail");
        return;
      }
      const out = await res.json();
      if (epoch !== segmentEpoch || !active) return;
      if (out.dropped) return;
      if (out.model) segmentEnglish = out.model === "en";
      if (state === "wake" && wakeEnabled) {
        uploadedSamples = Math.max(uploadedSamples, from2 + samples.length);
        partialFailStreak = 0;
        emit(partialListeners, out.text ?? "");
        if (matchWakeWord(out.text ?? "", wakeWord)) {
          wakeConsumed = true;
          speechActive = true;
          emitSpeechStart(true);
          silenceMs = wakeSilenceMs;
          if (active) setState("listening");
        }
        return;
      }
      uploadedSamples = Math.max(uploadedSamples, from2 + samples.length);
      partialFailStreak = 0;
      if (out.isSpeech !== void 0) deliverIsSpeech(out.isSpeech);
      if (epoch !== segmentEpoch || !active) return;
      if (state === "loading-model") setState("speech");
      emit(partialListeners, wakeConsumed ? stripWakePrefix(out.text ?? "", wakeWord) : out.text ?? "");
      if (config.backchannelYield !== false && // 默认 true（I10 豁免）；显式 false 时跳过
      speechActive && (config.isPlaying?.() ?? false) && matchBackchannel(out.text ?? "", segmentEnglish)) {
        yieldedSegment = true;
        config.onBackchannel?.();
      }
      if (out.endpoint && active && speechActive && !holdActive) finalizeSegment();
    } catch {
      if (++partialFailStreak >= 3) emit(noticeListeners, "partialFail");
    } finally {
      partialInFlight = false;
    }
  };
  const requestDetect = async () => {
    if (detectInFlight) return;
    let total = detectChunks.reduce((n, c) => n + c.length, 0);
    const MAX_DETECT_PENDING = 1 * SAMPLE_RATE2;
    if (total - detectSent > MAX_DETECT_PENDING) {
      detectSent = Math.max(0, total - MAX_DETECT_PENDING);
    }
    while (detectChunks.length > 0 && detectSent >= detectChunks[0].length) {
      detectSent -= detectChunks[0].length;
      detectChunks.shift();
    }
    total = detectChunks.reduce((n, c) => n + c.length, 0);
    if (total - detectSent <= 0) return;
    const samples = sliceChunks(detectChunks, detectSent);
    const epoch = segmentEpoch;
    const gen = detectGeneration;
    detectInFlight = true;
    const sentAt = Date.now();
    const reqBodyStartWall = sentAt - samples.length / SAMPLE_RATE2 * 1e3;
    let rttMs = -1;
    try {
      const res = await fetch(asrUrl(false, detectSent, epoch) + "&vadOnly=1", {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: samples.buffer,
        signal: AbortSignal.timeout(5e3)
        // 防服务端挂起长期锁死 detectInFlight（Important#2）
      });
      rttMs = Date.now() - sentAt;
      if (epoch !== segmentEpoch || gen !== detectGeneration) return;
      if (!res.ok) {
        rttMs = -1;
        if (++detectFailStreak >= 3) emit(noticeListeners, "detectFail");
        return;
      }
      const out = await res.json();
      if (epoch !== segmentEpoch || gen !== detectGeneration) return;
      const rawNow = config.isPlayingRaw ? config.isPlayingRaw() : config.isPlaying?.() ?? false;
      if (out.isSpeech === true && preRollSeedWall === null && rawNow && reqBodyStartWall >= rawPlayingSinceWall) {
        preRollSeedWall = reqBodyStartWall - 250;
      }
      detectFailStreak = 0;
      detectSent += samples.length;
      while (detectChunks.length > 0 && detectSent >= detectChunks[0].length) {
        detectSent -= detectChunks[0].length;
        detectChunks.shift();
      }
      if (out.isSpeech !== void 0) deliverIsSpeech(out.isSpeech);
    } catch {
      if (++detectFailStreak >= 3) emit(noticeListeners, "detectFail");
    } finally {
      detectInFlight = false;
      if (fixtureRecorder.isActive) {
        fixtureRecorder.noteDetect(sentAt, rttMs < 0 ? Date.now() - sentAt : rttMs, rttMs >= 0, samples.length);
      }
    }
  };
  const resetHostStream = (epoch) => {
    const prev = resetGate;
    let release;
    resetGate = new Promise((r) => {
      release = r;
    });
    const gate = resetGate;
    if (epoch === void 0) resettingSession = gate;
    return (async () => {
      await prev;
      try {
        const scope = epoch === void 0 ? "" : "&scope=segment";
        await fetch(`${asrUrl(false, void 0, epoch)}&reset=1${scope}`, { method: "POST", signal: AbortSignal.timeout(5e3) });
      } catch {
      }
      if (resettingSession === gate) resettingSession = void 0;
      release();
    })();
  };
  const trimPrePad = () => {
    let total = 0;
    let cut = 0;
    for (let i = prePad.length - 1; i >= 0; i--) {
      total += prePad[i].length / SAMPLE_RATE2 * 1e3;
      if (total > PRE_PAD_MS) {
        cut = i + 1;
        break;
      }
    }
    if (cut > 0) prePad = prePad.slice(cut);
  };
  const clearWakeSegment = () => {
    partialFailStreak = 0;
    detectFailStreak = 0;
    segmentTerminalAsr = false;
    const wakeEpoch = segmentEpoch++;
    segment = [];
    segmentMs = 0;
    speechMs = 0;
    speechActive = false;
    silenceMs = 0;
    wakeSilenceMs = 0;
    wakeConsumed = false;
    salvagedSegment = false;
    yieldedSegment = false;
    holdTrimmed = false;
    prePad = [];
    uploadedSamples = 0;
    void resetHostStream(wakeEpoch);
  };
  const finalizeSegment = (force = false, flushed = false) => {
    if (segment.length === 0) return;
    if (config.isPlaying?.() && !forcePending && !force) return;
    if (utteranceEndAt === null) {
      utteranceEndAt = Date.now();
      emitTelemetry("utterance-end");
    }
    emitTelemetry("endpoint-fired");
    const myRound = telemetryRound;
    const from2 = uploadedSamples;
    const samples = sliceSince(from2);
    const recoverySegment = segment;
    const mySegmentSeq = segmentSeq;
    const epochSnapshot = segmentEpoch;
    segmentEpoch++;
    const discardSnapshot = discardGen;
    const mySeq = ++finalizeSeq;
    let settled = false;
    const settle = (item) => {
      if (settled) return;
      settled = true;
      settleFinal(mySeq, item ? { ...item, discardGen: discardSnapshot } : null);
    };
    const canSettle = () => (active || draining) && discardGen === discardSnapshot;
    const canRead = (res) => canSettle() || res.status === 200 && lateFinals.get(mySeq)?.generation === discardSnapshot;
    const meta = flushed ? { force: forcePending, flushed: true } : { force: forcePending };
    const consumedWake = wakeConsumed;
    wakeConsumed = false;
    const wasSalvaged = salvagedSegment;
    salvagedSegment = false;
    const wasYielded = yieldedSegment;
    yieldedSegment = false;
    const requestedEnglish = segmentEnglish;
    const wasHoldTrimmed = holdTrimmed;
    holdTrimmed = false;
    const terminalAsrAtEntry = segmentTerminalAsr;
    segmentTerminalAsr = false;
    forcePending = false;
    speechMs = 0;
    uploadedSamples = 0;
    segment = [];
    speechActive = false;
    silenceMs = 0;
    segmentMs = 0;
    prePad = [];
    utteranceEndAt = null;
    setState("transcribing");
    void (async () => {
      if (resettingSession) {
        await resettingSession;
        if (!canSettle()) {
          settle(null);
          return;
        }
      }
      const MAX_FINAL_ATTEMPTS = 3;
      const restoreState = () => setState(active ? speechActive || holdActive ? "speech" : wakeEnabled ? "wake" : "listening" : "idle");
      if (terminalAsrAtEntry) {
        restoreState();
        settle(null);
        return;
      }
      emitTelemetry("submitted");
      for (let attempt = 0; attempt < MAX_FINAL_ATTEMPTS; attempt++) {
        if (attempt > 0) {
          if (!canSettle()) {
            settle(null);
            return;
          }
          await new Promise((r) => setTimeout(r, 500 * attempt));
          if (!canSettle()) {
            settle(null);
            return;
          }
        }
        const useFull = attempt > 0;
        const off = useFull ? 0 : from2;
        const body = useFull ? sliceChunks(recoverySegment, 0).buffer : samples.buffer;
        let res;
        try {
          res = await fetch(asrUrl(true, off, epochSnapshot), {
            signal: AbortSignal.timeout(25e3),
            // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
            method: "POST",
            headers: { "content-type": "application/octet-stream" },
            body
          });
        } catch {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize fetch failed (retries exhausted)");
          continue;
        }
        if (!canRead(res)) {
          settle(null);
          return;
        }
        if (res.status === 202) {
          if (state !== "wake") setState("loading-model");
          res = await new Promise((resolve2) => {
            setTimeout(async () => {
              if (!canSettle()) {
                resolve2(new Response(null, { status: 410 }));
                return;
              }
              try {
                resolve2(
                  await fetch(asrUrl(true, off, epochSnapshot), {
                    signal: AbortSignal.timeout(25e3),
                    // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
                    method: "POST",
                    headers: { "content-type": "application/octet-stream" },
                    body
                  })
                );
              } catch {
                resolve2(new Response(null, { status: 503 }));
              }
            }, 5e3);
          });
          if (!canRead(res)) {
            settle(null);
            return;
          }
        }
        if (res.status === 413) {
          console.warn("[dsh-voice-mode] finalize payload too large (413): utterance exceeded the per-request limit");
          if (canSettle()) {
            emit(noticeListeners, "utteranceTooLong");
            restoreState();
          }
          settle(null);
          return;
        }
        if (res.status === 202) {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize model-load timeout (retries exhausted)");
          continue;
        }
        if (res.status === 403 && config.onSessionExpired) {
          let expireTimer = null;
          const recovered = await Promise.race([
            config.onSessionExpired(),
            new Promise((resolve2) => {
              expireTimer = setTimeout(() => resolve2(false), 5e3);
            })
          ]).finally(() => {
            if (expireTimer) clearTimeout(expireTimer);
          }).catch(() => false);
          if (recovered && canSettle()) {
            try {
              res = await fetch(asrUrl(true, 0, epochSnapshot), {
                signal: AbortSignal.timeout(25e3),
                // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
                method: "POST",
                headers: { "content-type": "application/octet-stream" },
                body: sliceChunks(recoverySegment, 0).buffer
              });
            } catch {
            }
          }
          if (!canRead(res)) {
            settle(null);
            return;
          }
          if (res.status === 413) {
            console.warn("[dsh-voice-mode] finalize payload too large (413): utterance exceeded the per-request limit");
            emit(noticeListeners, "utteranceTooLong");
            restoreState();
            settle(null);
            return;
          }
          if (res.status === 202) {
            if (state !== "wake") setState("loading-model");
            if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize model-load timeout (retries exhausted)");
            continue;
          }
        }
        if (!res.ok) {
          let terminalKey = null;
          try {
            terminalKey = terminalCustomAsrKey(await res.json());
          } catch {
          }
          if (terminalKey) {
            if (canSettle()) {
              suppressAutoSendThroughSeq = Math.max(suppressAutoSendThroughSeq, mySegmentSeq);
              restoreState();
              emitError(terminalKey, { segmentSeq: mySegmentSeq });
            }
            settle(null);
            return;
          }
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize 5xx (retries exhausted)");
          continue;
        }
        let out;
        try {
          out = await res.json();
        } catch {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize response is not JSON (retries exhausted)");
          continue;
        }
        if (out.dropped) {
          if (canSettle()) restoreState();
          settle(null);
          return;
        }
        const rawText = out.text ?? "";
        const finalText = consumedWake ? stripWakePrefix(rawText, wakeWord) : rawText;
        const english = out.model ? out.model === "en" : requestedEnglish;
        const backchannel = (wasSalvaged || wasYielded) && matchBackchannel(finalText, english);
        if (!canSettle()) {
          settle(canRead(res) && finalText && !backchannel ? { text: finalText } : null);
          return;
        }
        if (myRound === telemetryRound) emitTelemetry("final-ready");
        resetFailStreaks();
        restoreState();
        if (finalText) {
          if (backchannel) {
            emit(noticeListeners, "backchannelDropped");
            if (active && wakeEnabled && !speechActive && !holdActive) setState("listening");
            settle(null);
            return;
          }
          if (wasHoldTrimmed) emit(noticeListeners, "holdTrimmedNotice");
          settle({ text: finalText, meta, segmentSeq: mySegmentSeq });
        } else {
          const wakeOnly = consumedWake && !wasSalvaged;
          emitEmptyFinal(wakeOnly);
          settle(meta.force && config.mode === "hold" && !draining ? { text: "", meta, segmentSeq: mySegmentSeq } : null);
          if (consumedWake && active && !speechActive && !holdActive) {
            setState("listening");
          }
        }
        return;
      }
      settle(null);
      if (active && discardGen === discardSnapshot) {
        restoreState();
        emitError("recognitionFail");
      }
    })().catch((err) => {
      const detail = err instanceof Error ? err.stack ?? err.message : String(err);
      console.warn(`[dsh-voice-mode] finalize unexpected error (seq=${mySeq}, settled as no-emit): ${redactSecrets(detail)}`);
      settle(null);
      if (active && discardGen === discardSnapshot) {
        setState(speechActive || holdActive ? "speech" : wakeEnabled ? "wake" : "listening");
        emitError("recognitionFail");
      }
    });
  };
  let latestResidualRms = 0;
  let echoFloorRms = 0;
  let echoPeak = 0;
  const handleAudio = (raw) => {
    if (!active || inFlush) return;
    const playingNow = config.isPlaying?.() ?? false;
    if (runtimeBargeInMode === "manual" && !holdActive && playingNow) {
      if (state === "wake" && segment.length > 0) clearWakeSegment();
      else if (speechActive) finalizeSegment(true);
      prePad = [];
      return;
    }
    let data = ctxRate !== SAMPLE_RATE2 ? resampleLinear(raw, ctxRate, SAMPLE_RATE2) : raw;
    if (data.length === 0) return;
    const recMicPre = data;
    let recRef = null;
    if (echo) {
      const ref = echo.windowAt(performance.now(), data.length);
      recRef = ref;
      data = echo.process(data, ref);
    }
    let sum = 0;
    let nonFinite = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (Number.isFinite(v)) sum += v * v;
      else nonFinite++;
    }
    let rms = Math.sqrt(sum / data.length);
    if (nonFinite > 0) {
      const clean2 = new Float32Array(data);
      for (let i = 0; i < clean2.length; i++) if (!Number.isFinite(clean2[i])) clean2[i] = 0;
      data = clean2;
      if (!Number.isFinite(rms)) rms = 0;
    }
    const frameValid = nonFinite === 0;
    const durationMs = data.length / SAMPLE_RATE2 * 1e3;
    for (const fn of levelListeners) {
      try {
        fn(Math.min(1, rms / LEVEL_CEILING));
      } catch {
      }
    }
    const rawNow = config.isPlayingRaw ? config.isPlayingRaw() : playingNow;
    const gateRatio = Math.pow(10, (config.echoGateDb ?? 6) / 20);
    const peakDecay = Math.pow(0.9, durationMs / 64);
    const floorAlpha = 1 - Math.pow(0.98, durationMs / 64);
    if (!Number.isFinite(echoFloorRms)) echoFloorRms = 0;
    if (!Number.isFinite(echoPeak)) echoPeak = 0;
    if (playingNow && frameValid) {
      latestResidualRms = rms;
      echoPeak = Math.max(echoPeak * peakDecay, rms);
    }
    const doubleTalk = playingNow && echoFloorRms > 0 && rms > echoFloorRms * gateRatio;
    if (playingNow) {
      if (frameValid) {
        if (echoFloorRms === 0) echoFloorRms = rms;
        else if (!doubleTalk) echoFloorRms = echoFloorRms * (1 - floorAlpha) + rms * floorAlpha;
      }
    } else {
      echoPeak = 0;
    }
    if (echo) {
      echo.setFrozen(doubleTalk);
    }
    if (fixtureRecorder.isActive) {
      fixtureRecorder.frame(recMicPre, recRef, data, {
        rms,
        floorRms: echoFloorRms,
        peakRms: echoPeak,
        doubleTalk,
        playingTail: playingNow
      });
    }
    if (playingNow && !holdActive && config.mode !== "hold") {
      detectChunks.push(data);
      if (salvageEnabled && rawNow) {
        if (preRoll.length === 0) preRollStartWall = Date.now();
        preRoll.push(data);
        preRollMs += durationMs;
        while (preRollMs > PRE_ROLL_MS && preRoll.length > 1) {
          const dropped = preRoll.shift();
          const droppedMs = dropped.length / SAMPLE_RATE2 * 1e3;
          preRollMs -= droppedMs;
          preRollStartWall += droppedMs;
        }
      }
    }
    if (rawNow !== wasPlaying) {
      wasPlaying = rawNow;
      if (rawNow) rawPlayingSinceWall = Date.now() - durationMs;
      preRollSeedWall = null;
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
    }
    if (holdActive) {
      if (!speechActive) {
        beginSegment();
        speechActive = true;
        emitSpeechStart(false);
        if (state !== "speech") setState("speech");
      }
      segmentMs += durationMs;
      silenceMs = 0;
      segment.push(data);
      let bytes = segment.reduce((n, c) => n + c.byteLength, 0);
      let trimmed = false;
      while (bytes > HOLD_SECOND_MAX_BYTES && segment.length > 1) {
        bytes -= segment[0].byteLength;
        segment.shift();
        trimmed = true;
      }
      if (trimmed) {
        holdTrimmed = true;
        if (uploadedSamples > 0) {
          const trimmedEpoch = segmentEpoch;
          uploadedSamples = 0;
          segmentEpoch++;
          void resetHostStream(trimmedEpoch);
        }
      }
      if (segmentMs > MAX_SEGMENT_MS) finalizeSegment();
    } else if (config.mode === "hold") {
    } else if (state === "wake") {
      if (config.isPlaying?.()) {
        if (segment.length > 0) clearWakeSegment();
        prePad = [];
      } else if (rms > SPEECH_RMS) {
        if (segment.length === 0) {
          beginSegment();
          for (const p of prePad) segment.push(p);
        }
        prePad = [];
        segmentMs += durationMs;
        speechMs += durationMs;
        segment.push(data);
        wakeSilenceMs = 0;
        if (segmentMs > MAX_SEGMENT_MS) clearWakeSegment();
      } else if (segment.length > 0) {
        segmentMs += durationMs;
        segment.push(data);
        wakeSilenceMs += durationMs;
        if (wakeSilenceMs >= config.silenceMs) clearWakeSegment();
      } else {
        prePad.push(data);
        trimPrePad();
      }
    } else if (rms > SPEECH_RMS) {
      if (config.isPlaying?.()) {
        if (speechActive) finalizeSegment(true);
      } else {
        if (!speechActive) {
          beginSegment();
          speechActive = true;
          emitSpeechStart(true);
          detectChunks = [];
          detectSent = 0;
          detectGeneration++;
          utteranceEndAt = null;
          setState("speech");
          for (const p of prePad) segment.push(p);
          prePad = [];
        }
        speechMs += durationMs;
        segmentMs += durationMs;
        silenceMs = 0;
        segment.push(data);
        if (segmentMs > MAX_SEGMENT_MS) finalizeSegment();
      }
    } else if (speechActive && config.isPlaying?.()) {
      finalizeSegment(true);
    } else if (speechActive) {
      if (utteranceEndAt === null) {
        utteranceEndAt = Date.now();
        emitTelemetry("utterance-end");
      }
      segmentMs += durationMs;
      silenceMs += durationMs;
      segment.push(data);
      if (silenceMs > config.silenceMs) {
        if (speechMs >= MIN_SPEECH_MS) {
          finalizeSegment();
        } else {
          const noiseEpoch = segmentEpoch++;
          segment = [];
          speechActive = false;
          salvagedSegment = false;
          yieldedSegment = false;
          resetFailStreaks();
          speechMs = 0;
          silenceMs = 0;
          segmentMs = 0;
          prePad = [];
          utteranceEndAt = null;
          uploadedSamples = 0;
          void resetHostStream(noiseEpoch);
          setState("listening");
        }
      }
    } else {
      prePad.push(data);
      trimPrePad();
    }
    const nowMs = Date.now();
    if (nowMs - lastPollAt >= PARTIAL_INTERVAL_MS) {
      if (playingNow && !speechActive && !holdActive) {
        if (!detectInFlight) {
          lastPollAt = nowMs;
          void requestDetect();
        }
      } else if (speechActive || holdActive || state === "wake") {
        if (!partialInFlight) {
          lastPollAt = nowMs;
          void requestPartial();
        }
      }
    }
  };
  const abandonStart = async (myStream, myCtx) => {
    try {
      myStream.getTracks().forEach((t3) => {
        t3.onended = null;
        t3.stop();
      });
    } catch {
    }
    if (stream === myStream) stream = null;
    if (!myCtx) return;
    try {
      await myCtx.close();
    } catch {
    }
    if (audioCtx === myCtx) audioCtx = null;
  };
  const startRecorder = async () => {
    const owned = {};
    try {
      await startRecorderInner(owned);
    } catch (error) {
      if (owned.stream) await abandonStart(owned.stream, owned.ctx ?? null);
      throw error;
    }
  };
  const startRecorderInner = async (owned) => {
    const mySeq = startSeq;
    const myStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        // Issue #93：NS 默认开启（真机高底噪环境实测把静音 RMS 从 0.04 降到 0.004 级；
        // 固定门限已足够稳）。L0 研究曾因 AEC 输入非线性而默认禁用 NS；本版按 issue
        // 实测反转默认，并保留 noiseSuppression=false 作为外放/自研 AEC 环境的逃生口。
        // AGC 始终禁用（放大近端语音由残差地板门控的归一化语义替代）。
        noiseSuppression: config.noiseSuppression !== false,
        autoGainControl: false
      }
    });
    owned.stream = myStream;
    if (stopRequested || mySeq !== startSeq) {
      myStream.getTracks().forEach((t3) => t3.stop());
      return;
    }
    stream = myStream;
    const primaryTrack = stream.getAudioTracks()[0];
    if (primaryTrack) {
      primaryTrack.onended = () => {
        if (stream !== myStream || !active) return;
        active = false;
        emitError("micUnavailable");
        void stopRecorder().then(() => setState("idle"));
      };
    }
    const aecOn = primaryTrack?.getSettings().echoCancellation === true;
    if (!aecOn) {
      console.warn("[dsh-voice-mode] native browser echoCancellation is not in effect (speakers may self-interrupt); use headphones or manual barge-in");
    }
    if (config.bargeInMode === "detect") {
      runtimeBargeInMode = aecOn ? "auto" : "manual";
    }
    config.onAecState?.(aecOn);
    const AC = window.AudioContext ?? window.webkitAudioContext;
    const myCtx = new AC({ sampleRate: SAMPLE_RATE2 });
    owned.ctx = myCtx;
    audioCtx = myCtx;
    try {
      const resumeP = audioCtx.resume?.();
      if (resumeP) {
        let resumeTimer = null;
        await Promise.race([
          resumeP,
          new Promise((resolve2) => {
            resumeTimer = setTimeout(resolve2, 3500);
          })
        ]).finally(() => {
          if (resumeTimer) clearTimeout(resumeTimer);
        });
      }
    } catch {
    }
    if (stopRequested || mySeq !== startSeq) {
      await abandonStart(myStream, myCtx);
      return;
    }
    ctxRate = audioCtx.sampleRate;
    const source = audioCtx.createMediaStreamSource(stream);
    if (audioCtx.audioWorklet) {
      let myWorkletNode = null;
      try {
        if (!workletBlobUrl) {
          workletBlobUrl = URL.createObjectURL(new Blob(['"use strict";\n(() => {\n  // src/resample.ts\n  function resampleLinear(src, srcRate, dstRate) {\n    if (srcRate === dstRate) return src;\n    if (src.length === 0) return src;\n    const ratio = srcRate / dstRate;\n    const outLen = Math.max(1, Math.floor(src.length / ratio));\n    const out = new Float32Array(outLen);\n    for (let i = 0; i < outLen; i++) {\n      const pos = i * ratio;\n      const i0 = Math.floor(pos);\n      const i1 = Math.min(i0 + 1, src.length - 1);\n      const frac = pos - i0;\n      out[i] = src[i0] + (src[i1] - src[i0]) * frac;\n    }\n    return out;\n  }\n\n  // src/audio-worklet.ts\n  var TARGET_RATE = 16e3;\n  var CHUNK = 1024;\n  var RATIO = sampleRate / TARGET_RATE;\n  var NEED = Math.ceil(CHUNK * RATIO);\n  var VoiceCaptureProcessor = class extends AudioWorkletProcessor {\n    acc = new Float32Array(0);\n    accLen = 0;\n    process(inputs) {\n      const ch = inputs[0]?.[0];\n      if (ch && ch.length > 0) this.push(ch);\n      this.drain();\n      return true;\n    }\n    push(ch) {\n      if (this.accLen + ch.length > this.acc.length) {\n        let cap = this.acc.length > 0 ? this.acc.length : NEED * 2;\n        while (cap < this.accLen + ch.length) cap *= 2;\n        const next = new Float32Array(cap);\n        next.set(this.acc.subarray(0, this.accLen));\n        this.acc = next;\n      }\n      this.acc.set(ch, this.accLen);\n      this.accLen += ch.length;\n    }\n    drain() {\n      while (this.accLen >= NEED) {\n        const src = sampleRate === TARGET_RATE ? this.acc.subarray(0, CHUNK) : resampleLinear(this.acc.subarray(0, NEED), sampleRate, TARGET_RATE);\n        const chunk = new Float32Array(CHUNK);\n        chunk.set(src.length >= CHUNK ? src.subarray(0, CHUNK) : src);\n        this.port.postMessage(chunk, [chunk.buffer]);\n        this.acc.copyWithin(0, NEED, this.accLen);\n        this.accLen -= NEED;\n      }\n    }\n  };\n  registerProcessor("voice-capture", VoiceCaptureProcessor);\n})();\n'], { type: "text/javascript" }));
        }
        await audioCtx.audioWorklet.addModule(workletBlobUrl);
        if (stopRequested || mySeq !== startSeq) {
          await abandonStart(myStream, myCtx);
          return;
        }
        myWorkletNode = new AudioWorkletNode(audioCtx, "voice-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        myWorkletNode.port.onmessage = (e) => {
          handleAudio(e.data);
        };
        source.connect(myWorkletNode);
        myWorkletNode.connect(audioCtx.destination);
        workletNode = myWorkletNode;
        ctxRate = SAMPLE_RATE2;
        active = true;
        return;
      } catch {
        try {
          myWorkletNode?.disconnect();
        } catch {
        }
        if (stopRequested || mySeq !== startSeq) {
          await abandonStart(myStream, myCtx);
          return;
        }
      }
    }
    processor = audioCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
    processor.onaudioprocess = (e) => {
      handleAudio(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    source.connect(processor);
    processor.connect(audioCtx.destination);
    active = true;
  };
  const stopRecorder = async () => {
    const myCtx = audioCtx;
    inFlush = true;
    segmentEpoch++;
    discardGen++;
    forgetFinals();
    forcePending = false;
    holdActive = false;
    holdTrimmed = false;
    segment = [];
    speechActive = false;
    silenceMs = 0;
    segmentMs = 0;
    speechMs = 0;
    wakeSilenceMs = 0;
    wakeConsumed = false;
    yieldedSegment = false;
    uploadedSamples = 0;
    prePad = [];
    detectChunks = [];
    detectSent = 0;
    detectGeneration++;
    preRoll = [];
    preRollMs = 0;
    preRollStartWall = 0;
    preRollSeedWall = null;
    wasPlaying = false;
    salvagedSegment = false;
    utteranceEndAt = null;
    try {
      processor?.disconnect();
    } catch {
    }
    processor = null;
    try {
      workletNode?.disconnect();
    } catch {
    }
    workletNode = null;
    try {
      stream?.getTracks().forEach((t3) => {
        t3.onended = null;
        t3.stop();
      });
    } catch {
    }
    stream = null;
    try {
      await myCtx?.close();
    } catch {
    }
    if (audioCtx === myCtx) {
      audioCtx = null;
      ctxRate = SAMPLE_RATE2;
    }
    inFlush = false;
  };
  let draining = false;
  let drainWaiters = [];
  const wakeDrainWaiters = () => {
    if (drainWaiters.length === 0) return;
    const list = drainWaiters;
    drainWaiters = [];
    for (const fn of list) fn();
  };
  const engine = {
    hasActiveSpeech() {
      return active && (speechActive || holdActive);
    },
    get state() {
      return state;
    },
    setMode(mode) {
      if (mode === config.mode) return;
      config.mode = mode;
      wakeEnabled = wakeWord !== "" && mode !== "hold";
      if (active) {
        holdActive = false;
        preRoll = [];
        void engine.discardSegment();
      }
      if (active || state === "wake" || state === "listening") setState(wakeEnabled ? "wake" : "listening");
    },
    get holding() {
      return holdActive;
    },
    /** A2.5 回声门控：当前残差是否明显高于回声地板（marginDb 默认 6dB）——判用户人声而非回声。
     *  Issue #15 R15-5：本方法是客户端回声门控的**唯一询问点**——客户端在「本次检测达到
     *  打断确认帧数」的瞬间问本方法，答 false 即「放弃本次检测（判为回声，不打断）」。
     *  引擎据此作废抢救种子：被拒检测的窗口不得成为下次真打断的锚点（种子陈旧会被
     *  Math.max 钳到环起点 → 整环 2s AI 音频并入用户消息）。作用域限定见 gateQueryScope。 */
    aboveEchoFloor(marginDb = 6) {
      const pass = echoFloorRms > 0 && echoPeak > echoFloorRms * Math.pow(10, marginDb / 20);
      if (!pass && gateQueryScope) preRollSeedWall = null;
      return pass;
    },
    /** 已分配序号但尚未发射，包括等待响应和等候前句的两种情况。 */
    hasPendingFinals() {
      return nextEmitSeq <= finalizeSeq;
    },
    /** 作废抢救种子（客户端放弃本次检测时调用——语义见 AsrEngine.invalidateSalvageSeed）。
     *  Issue #15 R15-5：补「从未问过门控」的放弃路径（确认帧数未达门槛 / 迟滞衰减归零）：
     *  这类检测不会触发上面的门控询问点，引擎只能由客户端显式告知。 */
    invalidateSalvageSeed() {
      preRollSeedWall = null;
    },
    echoLevels() {
      return { floorRms: echoFloorRms, residualRms: latestResidualRms, peakRms: echoPeak };
    },
    async start() {
      if (active) return;
      draining = false;
      wakeDrainWaiters();
      stopRequested = false;
      startSeq++;
      const myStartSeq = startSeq;
      segmentEpoch++;
      discardGen++;
      forgetFinals();
      partialFailStreak = 0;
      detectFailStreak = 0;
      lastPollAt = 0;
      holdActive = false;
      holdTrimmed = false;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
      preRollSeedWall = null;
      wasPlaying = false;
      salvagedSegment = false;
      yieldedSegment = false;
      latestResidualRms = 0;
      echoFloorRms = 0;
      echoPeak = 0;
      setState(wakeEnabled ? "wake" : "listening");
      try {
        await startRecorder();
      } catch (error) {
        if (startSeq === myStartSeq) setState("idle");
        throw error;
      }
    },
    async stop() {
      stopRequested = true;
      draining = false;
      wakeDrainWaiters();
      startSeq++;
      const myStopSeq = startSeq;
      const wasActive = active;
      active = false;
      if (!wasActive && !stream && !audioCtx) {
        setState("idle");
        return;
      }
      await stopRecorder();
      if (startSeq === myStopSeq) setState("idle");
    },
    async flushAndStop(timeoutMs = 3e3, saveLate) {
      stopRequested = true;
      inFlush = true;
      const myFlushCtx = audioCtx;
      try {
        processor?.disconnect();
      } catch {
      }
      processor = null;
      try {
        workletNode?.disconnect();
      } catch {
      }
      workletNode = null;
      try {
        stream?.getTracks().forEach((t3) => {
          t3.onended = null;
          t3.stop();
        });
      } catch {
      }
      stream = null;
      void myFlushCtx?.close().catch(() => {
      });
      if (audioCtx === myFlushCtx) {
        audioCtx = null;
        ctxRate = SAMPLE_RATE2;
      }
      const wasActive = active;
      if (wasActive) {
        if (holdActive) {
          holdActive = false;
          if (segment.length > 0 && segmentMs >= MIN_SPEECH_MS) {
            lastPollAt = 0;
            finalizeSegment(true, true);
          }
        } else if (speechActive && state !== "wake" && speechMs >= MIN_SPEECH_MS && !config.isPlaying?.()) {
          lastPollAt = 0;
          finalizeSegment(false, true);
        }
      }
      const targetSeq = finalizeSeq;
      const hasPendingFinal = wasActive && nextEmitSeq <= targetSeq;
      startSeq++;
      const myStopSeq = startSeq;
      active = false;
      if (!wasActive && !hasPendingFinal) {
        inFlush = false;
        setState("idle");
        return false;
      }
      if (hasPendingFinal && timeoutMs > 0) {
        draining = true;
        setState("transcribing");
        await new Promise((resolve2) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve2();
          };
          const check = () => {
            if (nextEmitSeq > targetSeq || !draining || startSeq !== myStopSeq) finish();
            else drainWaiters.push(check);
          };
          const timer = setTimeout(finish, timeoutMs);
          timer?.unref?.();
          drainWaiters.push(check);
          check();
        });
        draining = false;
      }
      if (startSeq === myStopSeq) {
        if (nextEmitSeq <= targetSeq) detachFinals(targetSeq, saveLate);
        await stopRecorder();
        if (startSeq === myStopSeq) setState("idle");
      }
      return hasPendingFinal;
    },
    forceSend() {
      if (speechActive && speechMs >= MIN_SPEECH_MS) {
        forcePending = true;
        lastPollAt = 0;
        finalizeSegment();
      }
    },
    beginHeld() {
      if (!active || holdActive) return;
      holdActive = true;
      holdTrimmed = false;
      segmentTerminalAsr = false;
      const previousEpoch = segmentEpoch++;
      if (segment.length > 0) void resetHostStream(previousEpoch);
      beginSegment();
      wakeConsumed = false;
      salvagedSegment = false;
      yieldedSegment = false;
      resetFailStreaks();
      utteranceEndAt = null;
      segment = [];
      segmentMs = 0;
      speechMs = 0;
      silenceMs = 0;
      prePad = [];
      uploadedSamples = 0;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      speechActive = true;
      emitSpeechStart(true);
      lastPollAt = 0;
      setState("speech");
    },
    discardSegment() {
      segmentEpoch++;
      const myEpoch = segmentEpoch;
      discardGen++;
      segmentTerminalAsr = false;
      forgetFinals();
      holdTrimmed = false;
      partialFailStreak = 0;
      detectFailStreak = 0;
      segment = [];
      segmentMs = 0;
      speechMs = 0;
      silenceMs = 0;
      wakeSilenceMs = 0;
      wakeConsumed = false;
      salvagedSegment = false;
      yieldedSegment = false;
      speechActive = false;
      prePad = [];
      uploadedSamples = 0;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      utteranceEndAt = null;
      forcePending = false;
      lastPollAt = 0;
      let salvaged = false;
      if (salvageEnabled && preRoll.length > 0) {
        const seedFromWall = Math.max(preRollSeedWall ?? preRollStartWall, preRollStartWall);
        let acc = 0;
        let i = 0;
        for (; i < preRoll.length; i++) {
          const frameMs = preRoll[i].length / SAMPLE_RATE2 * 1e3;
          if (preRollStartWall + acc + frameMs > seedFromWall) break;
          acc += frameMs;
        }
        const seeded = preRoll.slice(i);
        const seededMs = seeded.reduce((n, c) => n + c.length / SAMPLE_RATE2 * 1e3, 0);
        if (seeded.length > 0 && seededMs > 0) {
          beginSegment();
          for (const c of seeded) segment.push(c);
          segmentMs = seededMs;
          speechMs = seededMs;
          silenceMs = 0;
          speechActive = true;
          emitSpeechStart(true);
          uploadedSamples = 0;
          salvagedSegment = true;
          salvaged = true;
          if (wakeEnabled) wakeConsumed = true;
        }
      }
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
      preRollSeedWall = null;
      if (salvaged && active) setState("speech");
      return resetHostStream().then(() => {
        if (active && !salvaged && segmentEpoch === myEpoch && !speechActive && !holdActive) {
          setState(wakeEnabled ? "wake" : "listening");
        }
      });
    },
    endHeld(cancel = false) {
      if (!active || !holdActive) return;
      holdActive = false;
      if (cancel) {
        const cancelledEpoch = segmentEpoch;
        segmentEpoch++;
        holdTrimmed = false;
        segment = [];
        uploadedSamples = 0;
        salvagedSegment = false;
        yieldedSegment = false;
        resetFailStreaks();
        segmentMs = 0;
        silenceMs = 0;
        prePad = [];
        speechActive = false;
        utteranceEndAt = null;
        forcePending = false;
        void resetHostStream(cancelledEpoch);
        setState(wakeEnabled ? "wake" : "listening");
        return;
      }
      if (segment.length > 0) {
        forcePending = true;
        lastPollAt = 0;
        finalizeSegment();
      } else {
        forcePending = false;
        speechActive = false;
        setState(wakeEnabled ? "wake" : "listening");
      }
    },
    onSegment(fn) {
      transcriptListeners.add(fn);
      return () => {
        transcriptListeners.delete(fn);
      };
    },
    onNotice(fn) {
      noticeListeners.add(fn);
      return () => {
        noticeListeners.delete(fn);
      };
    },
    onError(fn) {
      errorListeners.add(fn);
      return () => {
        errorListeners.delete(fn);
      };
    },
    onPartial(fn) {
      partialListeners.add(fn);
      return () => {
        partialListeners.delete(fn);
      };
    },
    onSpeechStart(fn) {
      speechStartListeners.add(fn);
      return () => {
        speechStartListeners.delete(fn);
      };
    },
    onEmptyFinal(fn) {
      emptyFinalListeners.add(fn);
      return () => {
        emptyFinalListeners.delete(fn);
      };
    },
    onState(fn) {
      stateListeners.add(fn);
      fn(state);
      return () => {
        stateListeners.delete(fn);
      };
    },
    onLevel(fn) {
      levelListeners.add(fn);
      return () => {
        levelListeners.delete(fn);
      };
    },
    onTelemetry(fn) {
      telemetryListeners.add(fn);
      return () => {
        telemetryListeners.delete(fn);
      };
    }
  };
  return engine;
}

// src/aec.ts
var DEFAULT_FILTER_LENGTH = 256;
var DEFAULT_DELAY = 64;
var DEFAULT_STEP = 0.1;
var DEFAULT_EPSILON = 1e-6;
var MIN_REF_NORM = 1e-6;
var NlmsAec = class {
  w;
  xBuf;
  filterLength;
  delay;
  mu;
  eps;
  /** 参考历史环形游标。 */
  cursor = 0;
  /** 已缓冲参考样本数（预热期）。 */
  filled = 0;
  /** A2.5 双讲冻结：用户说话时暂停权重更新，防滤波器被用户语音带偏。 */
  frozen = false;
  constructor(options = {}) {
    this.filterLength = options.filterLength ?? DEFAULT_FILTER_LENGTH;
    this.delay = options.delay ?? DEFAULT_DELAY;
    this.mu = options.step ?? DEFAULT_STEP;
    this.eps = options.epsilon ?? DEFAULT_EPSILON;
    this.w = new Float32Array(this.filterLength);
    this.xBuf = new Float32Array(this.delay + this.filterLength);
  }
  /** A2.5 双讲冻结：true 时暂停权重更新（回声相减照常，仅停止自适应）。 */
  setFrozen(frozen) {
    this.frozen = frozen;
  }
  /**
   * 送入下一块麦克风/参考；返回去回声后的麦克风样本（与输入等长）。
   * 参考可比麦克风块短（如静音填充）——不足部分补零。
   */
  process(mic, ref) {
    const n = mic.length;
    const out = new Float32Array(n);
    if (n === 0) return out;
    const xBuf = this.xBuf;
    const bufLen = xBuf.length;
    let cursor = this.cursor;
    for (let i = 0; i < n; i++) {
      let r = i < ref.length ? ref[i] : 0;
      if (!Number.isFinite(r) && !Number.isNaN(r)) r = 0;
      xBuf[cursor] = r;
      cursor = (cursor + 1) % bufLen;
      this.filled = Math.min(this.filled + 1, bufLen);
      const d = mic[i];
      if (this.filled >= this.delay + this.filterLength) {
        let y = 0;
        let norm = 0;
        let idx = (cursor - 1 - this.delay + bufLen) % bufLen;
        for (let t3 = 0; t3 < this.filterLength; t3++) {
          const x = xBuf[idx];
          y += this.w[t3] * x;
          norm += x * x;
          idx = (idx - 1 + bufLen) % bufLen;
        }
        const e = d - y;
        const eSafe = Number.isFinite(e) ? e : 0;
        out[i] = eSafe;
        if (norm > MIN_REF_NORM && !this.frozen) {
          const denom = norm + this.eps;
          const gain = this.mu * eSafe / denom;
          idx = (cursor - 1 - this.delay + bufLen) % bufLen;
          for (let t3 = 0; t3 < this.filterLength; t3++) {
            this.w[t3] += gain * xBuf[idx];
            idx = (idx - 1 + bufLen) % bufLen;
          }
        }
      } else {
        out[i] = Number.isFinite(d) ? d : 0;
      }
    }
    this.cursor = cursor;
    for (let t3 = 0; t3 < this.filterLength; t3++) {
      if (!Number.isFinite(this.w[t3])) {
        this.w.fill(0);
        break;
      }
    }
    return out;
  }
};
function estimateBulkDelay(mic, ref, opts = {}) {
  const sr = opts.sampleRate ?? 16e3;
  const ds = Math.max(1, Math.floor(opts.downsample ?? 4));
  const minLag = Math.max(0, opts.minLag ?? 0);
  const maxLag = opts.maxLag ?? Math.floor(300 * sr / 1e3);
  const n = Math.min(mic.length, ref.length);
  if (n < ds * 64) return { lag: 0, peak: 0 };
  const N = Math.floor(n / ds);
  const maxLagD = Math.floor(maxLag / ds);
  const minLagD = Math.floor(minLag / ds);
  if (maxLagD >= N) return { lag: 0, peak: 0 };
  const m = new Float32Array(N);
  const r = new Float32Array(N);
  let mSum = 0;
  let rSum = 0;
  for (let i = 0; i < N; i++) {
    let mv = 0;
    let rv = 0;
    for (let k = 0; k < ds; k++) {
      mv += mic[i * ds + k];
      rv += ref[i * ds + k];
    }
    mv /= ds;
    rv /= ds;
    m[i] = mv;
    r[i] = rv;
    mSum += mv;
    rSum += rv;
  }
  const mMu = mSum / N;
  const rMu = rSum / N;
  let mE = 0;
  let rE = 0;
  for (let i = 0; i < N; i++) {
    m[i] -= mMu;
    r[i] -= rMu;
    mE += m[i] * m[i];
    rE += r[i] * r[i];
  }
  if (mE < 1e-9 || rE < 1e-9) return { lag: 0, peak: 0 };
  const prefM = new Float32Array(N + 1);
  const prefR = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) {
    prefM[i + 1] = prefM[i] + m[i] * m[i];
    prefR[i + 1] = prefR[i] + r[i] * r[i];
  }
  let bestLag = 0;
  let bestPeak = -Infinity;
  for (let d = minLagD; d <= maxLagD; d++) {
    let corr = 0;
    for (let i = d; i < N; i++) corr += m[i] * r[i - d];
    const em = prefM[N] - prefM[d];
    const er = prefR[N - d];
    const peak = em > 1e-12 && er > 1e-12 ? corr / Math.sqrt(em * er) : 0;
    if (peak > bestPeak) {
      bestPeak = peak;
      bestLag = d;
    }
  }
  return { lag: bestLag * ds, peak: bestPeak };
}

// src/version-guard.ts
function isVersionMismatch(clientTag, hostTag) {
  const norm = (v) => typeof v === "string" ? v.trim().toLowerCase() : "";
  const client = norm(clientTag);
  const host = norm(hostTag);
  if (!client || !host) return false;
  if (client === "unknown" || host === "unknown") return false;
  return client !== host;
}
function versionMismatchText(template, clientTag, hostTag) {
  return String(template).replace("{client}", String(clientTag || "?")).replace("{host}", String(hostTag || "?"));
}

// src/errors.ts
var ERROR_I18N_KEY = {
  voice_disabled: "disabled",
  rate_limited: "errRateLimited",
  unknown_session: "errUnknownSession",
  forbidden: "errForbidden",
  bad_request: "errBadRequest",
  method_not_allowed: "errMethodNotAllowed",
  engine_not_active: "errEngineNotActive",
  model_download_failed: "errModelDownload",
  too_many_streams: "errTooManyStreams",
  payload_too_large: "errTooLarge",
  settings_managed: "errForbidden",
  preview_network: "previewNetwork",
  preview_engine: "previewEngine",
  preview_text: "previewText",
  preview_auth: "previewAuth",
  preview_unknown: "previewCheck",
  sense_degraded: "senseDegradedNotice",
  asr_custom_unavailable: "asrCustomUnavailable",
  asr_custom_segment_lost: "asrCustomSegmentLost",
  internal: "errInternal"
};
var isHostErrorCode = (v) => typeof v === "string" && Object.prototype.hasOwnProperty.call(ERROR_I18N_KEY, v);

// src/i18n.ts
var import_react = require("react");

// src/strings.ts
var GROQ_PRESET_NAME = "Groq \xB7 Orpheus (English)";
var zh = {
  stateVoiceMode: "\u8BED\u97F3\u6A21\u5F0F",
  ttsNoticeFail: "\u6717\u8BFB\u8FDE\u63A5\u5931\u8D25\uFF1A\u6B63\u5728\u91CD\u8BD5\u2026",
  ttsSkipNotice: "\u6709\u4E00\u53E5\u6717\u8BFB\u5931\u8D25\uFF0C\u5DF2\u8DF3\u8FC7\uFF08\u53EF\u91CD\u53D1\u8FD9\u6761\u6D88\u606F\uFF09",
  ttsUnavailableNotice: "\u6717\u8BFB\u8FDE\u7EED\u5931\u8D25\uFF1A\u4E91\u7AEF\u6717\u8BFB\u6682\u4E0D\u53EF\u7528\u3002\u53EF\u7A0D\u540E\u518D\u8BD5\uFF0C\u6216\u5728\u8BBE\u7F6E\u91CC\u628A\u6717\u8BFB\u5F15\u64CE\u5207\u6362\u4E3A\u672C\u5730 VITS / Kokoro",
  replayLastLabel: "\u91CD\u64AD\u4E0A\u4E00\u53E5",
  replayTurnLabel: "\u91CD\u64AD\u4E0A\u4E00\u8F6E",
  versionMismatchNotice: "\u754C\u9762\u4E0E\u5BBF\u4E3B\u7248\u672C\u4E0D\u4E00\u81F4\uFF08\u754C\u9762 {client} / \u5BBF\u4E3B {host}\uFF09\uFF1A\u5BBF\u4E3B\u4FA7\u4FEE\u590D\u8981\u91CD\u542F dsh \u624D\u751F\u6548\uFF0C\u8BF7\u5148\u5237\u65B0\u9875\u9762\uFF0C\u4ECD\u63D0\u793A\u5219\u91CD\u542F\u5BBF\u4E3B\u8FDB\u7A0B",
  ttsProbeFail: "\u6717\u8BFB\u5F15\u64CE\u81EA\u68C0\u672A\u901A\u8FC7\uFF1A\u53EF\u80FD\u662F\u4E91\u7AEF\u63A5\u53E3\u53D8\u5316\u6216\u7F51\u7EDC\u95EE\u9898\u3002\u53EF\u5728\u8BBE\u7F6E\u91CC\u5207\u6362\u672C\u5730/\u5176\u5B83\u5F15\u64CE\uFF0C\u518D\u70B9\u300C\u81EA\u6D4B\u300D\u786E\u8BA4",
  enterFail: "\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u5931\u8D25",
  disabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09",
  sendFailKept: "\u53D1\u9001\u5931\u8D25\uFF0C\u5DF2\u4FDD\u7559\u5728\u8349\u7A3F",
  draftNotInserted: "\u8BED\u97F3\u672A\u5199\u5165\uFF0C\u672A\u53D1\u9001\u3002\u53EF\u590D\u5236\u4E0B\u65B9\u6587\u5B57\u6216\u91CD\u8BD5\u3002",
  attachmentsChangedDraft: "\u8BED\u97F3\u5DF2\u586B\u5165\u8349\u7A3F\uFF1B\u8BC6\u522B\u671F\u95F4\u9644\u4EF6\u53D1\u751F\u53D8\u5316\uFF0C\u672A\u81EA\u52A8\u53D1\u9001\uFF0C\u8BF7\u68C0\u67E5\u540E\u624B\u52A8\u53D1\u9001\u3002",
  staleInputDraft: "\u8BED\u97F3\u5DF2\u586B\u5165\u8349\u7A3F\uFF1B\u8F93\u5165\u6846\u5185\u5BB9\u521A\u521A\u53D8\u5316\uFF0C\u672A\u81EA\u52A8\u53D1\u9001\uFF0C\u8BF7\u68C0\u67E5\u540E\u624B\u52A8\u53D1\u9001\u3002",
  recoveryTailUnresolved: "\u4E34\u65F6\u8F6C\u5199\u53EF\u80FD\u4ECD\u5728\u8349\u7A3F\u4E2D\uFF0C\u65E0\u6CD5\u786E\u8BA4\u4F4D\u7F6E\uFF0C\u672A\u81EA\u52A8\u8FFD\u52A0\uFF1B\u8BF7\u5148\u6E05\u7406\u4E34\u65F6\u6587\u5B57\uFF0C\u6216\u590D\u5236/\u4E22\u5F03\u8FD9\u6BB5\u5B9A\u7A3F\u3002",
  retryDraft: "\u91CD\u65B0\u586B\u5165\u8349\u7A3F",
  copyDraft: "\u590D\u5236\u6587\u5B57",
  copyDraftFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u4E0B\u65B9\u6587\u5B57\u3002",
  discardDraft: "\u4E22\u5F03\u8FD9\u6BB5\u8BED\u97F3\u6587\u5B57",
  micDenied: "\u9EA6\u514B\u98CE\u88AB\u62D2\u7EDD\uFF1A\u8BF7\u5728\u6D4F\u89C8\u5668\u5730\u5740\u680F\u5141\u8BB8\u9EA6\u514B\u98CE\u6743\u9650",
  micBusy: "\u9EA6\u514B\u98CE\u88AB\u5176\u4ED6\u7A0B\u5E8F\u5360\u7528\uFF1A\u8BF7\u5173\u95ED\u5360\u7528\u7A0B\u5E8F\u540E\u91CD\u8BD5",
  micUnavailable: "\u9EA6\u514B\u98CE\u4E0D\u53EF\u7528",
  recognizing: "\u8BC6\u522B\u4E2D\u2026",
  // UX-I1 联动态：纠错在途 / 纠错放弃回退 / 附和词忽略 / 语音按钮态文案。
  correctFixing: "\u7EA0\u9519\u4E2D\u2026",
  correctAbandoned: "\u5DF2\u4FDD\u7559\u539F\u6587\u5728\u8349\u7A3F",
  backchannelDropped: "\u5DF2\u5FFD\u7565\u9644\u548C\u8BCD\uFF0C\u4E0D\u53D1\u9001",
  buttonLoading: "\u52A0\u8F7D\u4E2D\u2026",
  buttonListening: "\u8046\u542C\u4E2D",
  holdToTalk: "\u6309\u4F4F\u8BF4\u8BDD",
  releaseToSend: "\u677E\u5F00\u53D1\u9001",
  releaseToDraft: "\u677E\u5F00\u4FDD\u7559\u8349\u7A3F",
  entering: "\u8FDB\u5165\u4E2D\u2026",
  voiceBtn: "\u8BED\u97F3",
  ariaActive: "\u8BED\u97F3\u6A21\u5F0F\u8FDB\u884C\u4E2D",
  ariaEnter: "\u8FDB\u5165\u8BED\u97F3\u5BF9\u8BDD\u6A21\u5F0F",
  ariaPendingCancelHint: "\u518D\u6309\u4E00\u6B21\u53D6\u6D88",
  titleHold: "\u6309\u4F4F\u8BF4\u8BDD\u6A21\u5F0F \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C{release}\uFF1BEsc \u653E\u5F03\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA",
  titleHoldMac: "\u6309\u4F4F\u8BF4\u8BDD\u6A21\u5F0F \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216\u957F\u6309 \u2303 Control \u8BF4\u8BDD\uFF0C{release}\uFF1BEsc \u653E\u5F03\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA",
  titleToggle: "\u6301\u7EED\u8046\u542C\u4E2D \xB7 \u8BF4\u8BDD\u65F6\u6309\u4F4F Ctrl \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB\uFF0C\u70B9\u51FB\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleToggleMac: "\u6301\u7EED\u8046\u542C\u4E2D \xB7 \u8BF4\u8BDD\u65F6\u6309\u4F4F \u2303 Control \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB\uFF0C\u70B9\u51FB\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleOnce: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u8BF4\u5B8C\u81EA\u52A8\u53D1\u9001\uFF0C\u56DE\u590D\u6717\u8BFB\u5B8C\u6BD5\u81EA\u52A8\u9000\u51FA\uFF1B\u5355\u51FB\u9EA6\u514B\u98CE\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleOnceDraft: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u81EA\u52A8\u53D1\u9001\u5DF2\u5173\uFF1A\u8BF4\u5B8C\u4FDD\u7559\u8349\u7A3F\u5E76\u9000\u51FA\uFF1B\u5355\u51FB\u9EA6\u514B\u98CE\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleEnter: "\u8FDB\u5165\u8BED\u97F3\u5BF9\u8BDD\u6A21\u5F0F",
  titleEnterHold: "\u6309\u4F4F\u8BF4\u8BDD\uFF1A\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u5373\u53EF\u8BF4\u8BDD\uFF08{release}\uFF09\uFF0C\u6216\u6309\u5FEB\u6377\u952E\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F",
  titleShortcutSuffix: "\uFF08\u5FEB\u6377\u952E\uFF1A{keys}\uFF09",
  titleShortcutComposerSuffix: "\uFF08\u5FEB\u6377\u952E\uFF1A{keys}\uFF1B\u8F93\u5165\u6846\u5185\uFF1A{composerKeys}\uFF09",
  loadingModel: "\u6B63\u5728\u52A0\u8F7D\u6A21\u578B\u2026",
  listening: "\u8046\u542C\u4E2D\u2026",
  thinking: "\u601D\u8003\u4E2D\u2026",
  barHold: "\u6309\u4F4F\u8BF4\u8BDD \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C{release}\uFF08Esc \u53D6\u6D88\uFF09",
  barHoldMac: "\u6309\u4F4F\u8BF4\u8BDD \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 \u2303 Control \u8BF4\u8BDD\uFF0C{release}\uFF08Esc \u53D6\u6D88\uFF09",
  barHolding: "\u6B63\u5728\u6536\u97F3\uFF0C{release}\uFF08\u4E0A\u6ED1\u6216\u6309 Esc \u53D6\u6D88\uFF09",
  barOnce: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u76F4\u63A5\u8BF4\u51FA\u4E00\u53E5\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF0C\u8BFB\u5B8C\u81EA\u52A8\u9000\u51FA",
  barOnceDraft: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u81EA\u52A8\u53D1\u9001\u5DF2\u5173\uFF1A\u8BF4\u5B8C\u4FDD\u7559\u8349\u7A3F\u5E76\u9000\u51FA",
  holdNotRecorded: "\u9EA6\u514B\u98CE\u5C1A\u672A\u5C31\u7EEA\uFF0C\u672C\u6B21\u6309\u4F4F\u8BF4\u8BDD\u6CA1\u6709\u5F55\u5230\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  barListening: "\u8BED\u97F3\u6A21\u5F0F \xB7 \u8046\u542C\u4E2D\u2026",
  wakeWord: "\u5524\u9192\u8BCD",
  sayWake: "\u8BF4\u300C{wake}\u300D\u5F00\u59CB",
  reading: "\u6717\u8BFB\u4E2D\u2026",
  readingManual: "\u6717\u8BFB\u4E2D \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216 Ctrl \u6253\u65AD",
  readingManualMac: "\u6717\u8BFB\u4E2D \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216 \u2303 Control \u6253\u65AD",
  recognitionFail: "\u8BC6\u522B\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5",
  holdTrimmedNotice: "\u6309\u4F4F\u8BF4\u8BDD\u8D85\u8FC7\u7EA6 48 \u79D2\uFF1A\u53EA\u8BC6\u522B\u4E86\u6700\u540E\u4E00\u6BB5\uFF08\u524D\u9762\u7684\u97F3\u9891\u5DF2\u4E22\u5F03\uFF09",
  utteranceTooLong: "\u8FD9\u6B21\u8BF4\u8BDD\u592A\u957F\uFF08\u8D85\u8FC7\u5355\u6B21\u4E0A\u9650\uFF0C\u7EA6 1 \u5206\u949F\uFF09\uFF1A\u5DF2\u8DF3\u8FC7\uFF0C\u8BF7\u5206\u6BB5\u518D\u8BF4\u4E00\u6B21",
  interruptedNotice: "\u5DF2\u6253\u65AD\u6717\u8BFB\uFF0C\u7B49\u4F60\u7EE7\u7EED\u8BF4",
  senseDegradedNotice: "\u5B9A\u7A3F\u6A21\u578B\u52A0\u8F7D\u5931\u8D25\uFF0C\u5DF2\u4E34\u65F6\u964D\u7EA7\u4E3A\u5907\u7528\u8BC6\u522B\uFF08\u51C6\u786E\u7387\u53EF\u80FD\u7565\u964D\uFF09",
  partialFail: "\u5B9E\u65F6\u5B57\u5E55\u6682\u65F6\u4E0D\u53EF\u7528\uFF08\u8BC6\u522B\u901A\u9053\u5F02\u5E38\uFF0C\u91CD\u8BD5\u4E2D\uFF09",
  detectFail: "\u6253\u65AD\u68C0\u6D4B\u6682\u65F6\u4E0D\u53EF\u7528\uFF08\u68C0\u6D4B\u901A\u9053\u5F02\u5E38\uFF0C\u91CD\u8BD5\u4E2D\uFF09",
  asrCustomUnavailable: "\u672C\u5730\u81EA\u5B9A\u4E49\u8BED\u97F3\u6A21\u578B\u4E0D\u53EF\u7528\uFF0C\u8BF7\u68C0\u67E5\u6A21\u578B\u914D\u7F6E\u6216\u7A0D\u540E\u91CD\u8BD5",
  asrCustomSegmentLost: "\u672C\u5730\u81EA\u5B9A\u4E49\u8BED\u97F3\u8BC6\u522B\u4E2D\u65AD\uFF0C\u672C\u6BB5\u672A\u53D1\u9001\uFF0C\u8BF7\u91CD\u65B0\u8BF4\u4E00\u6B21",
  sseReconnect: "\u72B6\u6001\u540C\u6B65\u65AD\u8FDE\uFF0C\u91CD\u8FDE\u4E2D\u2026",
  diagCopy: "\u590D\u5236\u8BCA\u65AD",
  diagCopied: "\u8BCA\u65AD\u4FE1\u606F\u5DF2\u590D\u5236",
  diagCopyFailed: "\u590D\u5236\u5931\u8D25\uFF08\u6D4F\u89C8\u5668\u62D2\u7EDD\u4E86\u526A\u8D34\u677F\uFF09",
  sessionExpired: "\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u65AD\u5F00\uFF0C\u6B63\u5728\u91CD\u8FDE\u2026",
  sessionExpiredFail: "\u8BED\u97F3\u4F1A\u8BDD\u91CD\u8FDE\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u5F00\u542F\u8BED\u97F3\u6A21\u5F0F",
  modelDownloadFail: "\u8BED\u97F3\u6A21\u578B\u4E0B\u8F7D\u5931\u8D25\uFF08{file}\uFF09\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u65B0\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u91CD\u8BD5",
  startFail: "\u8BED\u97F3\u6A21\u5F0F\u542F\u52A8\u5931\u8D25\uFF1A{err}",
  holdDots: "\u6309\u4F4F\u8BF4\u8BDD\u2026",
  exit: "\u9000\u51FA",
  micMoreMenu: "\u8BED\u97F3\u5FEB\u6377\u8BBE\u7F6E",
  configUnavailableNote: "\uFF08\u8BBE\u7F6E\u6587\u6863\u672A\u5C31\u7EEA\uFF0C\u6B63\u5728\u91CD\u8BD5\uFF1B\u9762\u677F\u5C31\u7EEA\u540E\u4F1A\u81EA\u52A8\u51FA\u73B0\uFF09\u3002",
  // settings-form
  previewNameFirst: "\u8BF7\u5148\u586B\u5199\u97F3\u8272\u540D\uFF08ShortName\uFF09",
  previewDisabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09\uFF0C\u65E0\u6CD5\u8BD5\u542C",
  // 批 G 任务 6：本地 TTS 引擎未下载模型时禁用试听按钮 + 提示。
  previewModelMissing: "\u8BF7\u5148\u5728\u300C\u6717\u8BFB\u5F15\u64CE\u300D\u4E2D\u4E0B\u8F7D\u672C\u5730\u6A21\u578B",
  previewModelLoading: "\u672C\u5730\u6A21\u578B\u6B63\u5728\u4E0B\u8F7D\u4E2D\uFF0C\u8BF7\u7A0D\u5019",
  previewPlayFail: "\u8BD5\u542C\u5931\u8D25\uFF1A\u65E0\u6CD5\u64AD\u653E\u8BE5\u97F3\u8272",
  previewAutoplay: "\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u81EA\u52A8\u64AD\u653E\uFF0C\u8BF7\u518D\u70B9\u4E00\u6B21\u8BD5\u542C",
  previewCheck: "\u8BD5\u542C\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u97F3\u8272\u540D\uFF08ShortName\uFF09\u662F\u5426\u6B63\u786E",
  previewRateLimited: "\u8BD5\u542C\u592A\u9891\u7E41\u4E86\uFF0C\u7A0D\u5019\u51E0\u79D2\u518D\u70B9\uFF08\u6BCF\u5206\u949F\u9650 20 \u6B21\uFF09",
  previewTimeout: "\u5408\u6210\u8D85\u65F6\uFF1A\u6A21\u578B\u4ECD\u5728\u52A0\u8F7D\uFF0C\u8BF7\u7A0D\u5019\u51E0\u79D2\u518D\u8BD5",
  previewBtnTitle: "\u8BD5\u542C\u5F53\u524D\u97F3\u8272\uFF08\u5F53\u524D\u8BED\u901F\uFF09",
  synthesizing: "\u5408\u6210\u4E2D\u2026",
  preview: "\u8BD5\u542C",
  // E1 在线预设。
  openaiPresetLabel: "\u5728\u7EBF\u9884\u8BBE",
  descOpenaiPreset: "\u9009\u9884\u8BBE\u5373\u5E26\u51FA\u5730\u5740\u4E0E\u6A21\u578B\uFF08\u4E00\u822C\u53EA\u9700\u586B key\uFF09\uFF1B\u5217\u8868\u91CC\u6CA1\u6709\u5C31\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u624B\u586B URL/\u6A21\u578B\u3002\u9009\u300C\u8DDF\u968F\u914D\u7F6E\u6587\u4EF6\u300D= \u4E09\u8005\u90FD\u6CBF\u7528 profile \u7684 openaiTts \u914D\u7F6E\u3002\u6539\u5B8C\u70B9\u300C\u6D4B\u8BD5\u6717\u8BFB\u300D\u5C31\u5730\u8BD5\u5408\u6210",
  presetCustom: "\u8DDF\u968F\u914D\u7F6E\u6587\u4EF6",
  presetCustomCustom: "\u81EA\u5B9A\u4E49\uFF08\u624B\u52A8\u586B\u5199\uFF09",
  presetCustomHint: "\u9009\u5B83\u540E\u7528\u300C\u63A5\u53E3\u5730\u5740 / \u6A21\u578B\u540D / API Key\u300D\u4E09\u4E2A\u8F93\u5165\u6846\u76F4\u63A5\u914D\u4EFB\u610F OpenAI \u517C\u5BB9\u670D\u52A1",
  openaiAdvancedShow: "\u9AD8\u7EA7 \xB7 \u63A5\u53E3\u5730\u5740 / \u6A21\u578B / \u5168\u5C40\u5907\u7528\u5BC6\u94A5",
  openaiAdvancedHide: "\u6536\u8D77\u9AD8\u7EA7\u8986\u76D6\u9879",
  voiceServerDefaultOption: "\u670D\u52A1\u7AEF\u9ED8\u8BA4\u97F3\u8272",
  presetCosy: "\u7845\u57FA\u6D41\u52A8 \xB7 CosyVoice2",
  presetFish: "\u7845\u57FA\u6D41\u52A8 \xB7 Fish Speech 1.5",
  presetDafeiyu: "\u5927\u80A5\u9C7C TTS \xB7 Drama 3 \u4E2D\u6587\u60C5\u611F",
  presetCosyNote: "\u7EA6 $7.15/\u767E\u4E07 UTF-8 \u5B57\u8282\uFF0C150ms \u7EA7\uFF1B\u6587\u672C\u53D1\u5F80 api.siliconflow.cn",
  presetFishNote: "\u5982 fish-speech-1.5 \u4E0B\u7EBF\uFF0C\u8BF7\u5207\u6362\u5230 CosyVoice2 \u6216\u5728\u300C\u9AD8\u7EA7\u300D\u4E2D\u66F4\u6362\u6A21\u578B\u5E76\u5339\u914D\u97F3\u8272\u3002\u6587\u672C\u53D1\u5F80 api.siliconflow.cn\uFF0C\u7EA6 $15/\u767E\u4E07 UTF-8 \u5B57\u8282\u3002",
  presetDafeiyuNote: "\u6309\u5957\u9910\u97F3\u9891\u65F6\u957F\u8BA1\u8D39\uFF0C\u652F\u6301\u5B98\u65B9\u4E0E\u514B\u9686\u97F3\u8272\u53CA\u65B9\u62EC\u53F7\u4E2D\u6587\u8BED\u6C14\u6807\u7B7E\uFF1B\u6587\u672C\u53D1\u5F80 tts.licoai.tech",
  presetOpenrouter: "OpenRouter \xB7 OpenAI \u8BED\u97F3",
  presetOpenrouterNote: "OpenRouter \u5DF2\u4E0B\u67B6 openai/gpt-4o-mini-tts-2025-12-15\u3002\u8BF7\u5728\u300C\u9AD8\u7EA7\u300D\u4E2D\u586B\u5199\u53EF\u7528\u6A21\u578B\uFF08\u5982 minimax/speech-2.8-turbo \u6216 qwen/qwen3-tts-1.7b\uFF09\uFF0C\u518D\u9009\u62E9\u5BF9\u5E94\u97F3\u8272\u3002\u6587\u672C\u53D1\u5F80 openrouter.ai\uFF0C\u6309\u6A21\u578B\u8BA1\u8D39\uFF0C\u8BF7\u62AB\u9732\u8BED\u97F3\u7531 AI \u751F\u6210\u3002",
  presetOpenaiOfficial: "OpenAI \u5B98\u65B9 \xB7 gpt-4o-mini-tts",
  presetOpenaiOfficialNote: "OpenAI \u5C06\u4E8E 2027-01-06 \u505C\u670D gpt-4o-mini-tts\u3001tts-1 \u548C tts-1-hd\u3002Realtime API \u4E0D\u517C\u5BB9 /v1/audio/speech\u3002\u8BF7\u6539\u7528\u7845\u57FA\u6D41\u52A8\u3001\u5C0F\u7C73 MiMo\u3001OpenRouter \u5176\u4ED6\u6A21\u578B\u6216\u672C\u5730\u5F15\u64CE\u3002\u6587\u672C\u53D1\u5F80 api.openai.com\uFF0C\u6309\u5B98\u65B9\u4EF7\u683C\u8BA1\u8D39\uFF0C\u987B\u62AB\u9732\u8BED\u97F3\u7531 AI \u751F\u6210\u3002",
  presetGroqNote: "Orpheus \u5DF2\u66FF\u6362\u4E0B\u7EBF\u7684 PlayAI\u3002\u4EC5\u652F\u6301 WAV\uFF0C\u5EFA\u8BAE\u6BCF\u53E5\u4E0D\u8D85\u8FC7 200 \u4E2A\u5B57\u7B26\u3002\u6587\u672C\u53D1\u5F80 api.groq.com\uFF0C\u6309 Groq \u5B9A\u4EF7\u8BA1\u8D39\u3002",
  presetSelfKokoro: "\u81EA\u5EFA \xB7 Kokoro-FastAPI",
  presetSelfKokoroNote: "\u672C\u5730\u670D\u52A1\uFF08\u9ED8\u8BA4 127.0.0.1:8880\uFF09\uFF0C\u65E0\u9010\u6B21\u8D39\u7528\uFF1B\u6587\u672C\u4E0D\u51FA\u672C\u673A\u7F51\u7EDC\u3002\u9996\u6B21\u9700\u81EA\u884C\u90E8\u7F72",
  presetSelfVllm: "\u81EA\u5EFA \xB7 vLLM-Omni",
  presetSelfVllmNote: "\u672C\u5730\u670D\u52A1\uFF08\u9ED8\u8BA4 127.0.0.1:8000\uFF09\uFF0C\u65E0\u9010\u6B21\u8D39\u7528\uFF1B\u6587\u672C\u4E0D\u51FA\u672C\u673A\u7F51\u7EDC\u3002\u9996\u6B21\u9700\u81EA\u884C\u90E8\u7F72",
  presetKeyNote: "\u9009\u597D\u540E\u5728\u300CAPI Key\u300D\u91CC\u586B\u5373\u53EF\uFF08\u4E5F\u53EF\u4EE5\u7EE7\u7EED\u7528 profile \u7684 openaiTts.apiKey/apiKeys\uFF09\u3002key \u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\uFF0C\u4E0D\u56DE\u4F20\u6D4F\u89C8\u5668",
  presetKeySaved: "\u5DF2\u914D\uFF08\u9762\u677F\uFF09",
  presetKeyFromConfig: "\u5DF2\u914D\uFF08\u914D\u7F6E\u6587\u4EF6\uFF09",
  presetKeyMissing: "\u672A\u914D key",
  presetDataMissing: "\u9884\u8BBE\u6570\u636E\u672A\u52A0\u8F7D\uFF08\u5BBF\u4E3B /presets \u4E0D\u53EF\u7528\uFF09\uFF1A\u8BF7\u91CD\u542F\u5BBF\u4E3B\u6216\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5",
  presetReload: "\u91CD\u65B0\u52A0\u8F7D\u9884\u8BBE",
  // 2026-11-19：在线 TTS 可在设置卡片直接配置（URL/模型/key），不必改 profile YAML。
  openaiBaseUrlLabel: "\u63A5\u53E3\u5730\u5740\uFF08Base URL\uFF09",
  descOpenaiBaseUrl: "OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u901A\u5E38\u4EE5 /v1 \u7ED3\u5C3E\uFF08\u63D2\u4EF6\u81EA\u52A8\u62FC /audio/speech\uFF09\u3002\u7559\u7A7A = \u7528\u9884\u8BBE\u6216 profile \u7684 openaiTts.baseUrl",
  openaiModelLabel: "\u6A21\u578B\u540D",
  descOpenaiModel: "\u8BE5\u7AEF\u70B9\u4E0A\u7684 TTS \u6A21\u578B\uFF0C\u4F8B\u5982 gpt-4o-mini-tts\u3001FunAudioLLM/CosyVoice2-0.5B\u3002\u7559\u7A7A = \u7528\u9884\u8BBE\u6216 profile",
  openaiApiKeyLabel: "\u63A5\u53E3\u5BC6\u94A5\uFF08API Key\uFF09",
  descOpenaiApiKey: "\u5BC6\u94A5\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\uFF080600 \u8BBE\u7F6E\u6587\u4EF6\uFF09\uFF0C\u4E0D\u56DE\u4F20\u6D4F\u89C8\u5668\u3001\u4E0D\u8FDB\u65E5\u5FD7\u3002\u7559\u7A7A = \u6CBF\u7528 profile \u91CC\u7684 openaiTts.apiKeys[\u9884\u8BBE]/apiKey\uFF1B\u586B\u4E86\u5219\u8986\u76D6",
  openaiApiKeysLabel: "\u5404\u9884\u8BBE\u5BC6\u94A5\uFF08\u8DDF\u9884\u8BBE\u8D70\uFF09",
  descOpenaiApiKeys: "\u7ED9\u6BCF\u4E2A\u5728\u7EBF\u9884\u8BBE\u5355\u72EC\u914D key\uFF1A\u5207\u5230\u54EA\u4E2A\u9884\u8BBE\u5C31\u7528\u54EA\u628A\uFF0C\u4E92\u4E0D\u5E72\u6270\u3002\u7559\u7A7A\u7684\u9884\u8BBE\u56DE\u843D\u5230\u5168\u5C40\u5BC6\u94A5\uFF0C\u518D\u56DE\u843D profile\u3002\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\u4FA7",
  mimoApiKeyLabel: "\u5C0F\u7C73 MiMo \u5BC6\u94A5",
  descMimoApiKey: "\u5C0F\u7C73 MiMo \u7684 key\uFF08\u8D70 api-key \u5934\uFF0C\u4E0D\u662F Bearer\uFF09\u3002\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\u4FA7\uFF1B\u7559\u7A7A = \u6CBF\u7528 profile \u7684 mimoTts.apiKey",
  secretSaved: "\u5DF2\u4FDD\u5B58",
  secretFromConfig: "\u5DF2\u914D\uFF08\u914D\u7F6E\u6587\u4EF6\uFF09",
  secretSaveFailed: "\u4FDD\u5B58\u5931\u8D25\uFF1A\u5BBF\u4E3B\u672A\u63A5\u53D7\uFF08\u68C0\u67E5\u662F\u5426\u88AB\u7B56\u7565\u62E6\u622A\uFF09",
  secretKeep: "\u5DF2\u4FDD\u5B58\uFF08\u7559\u7A7A\u4FDD\u6301\u4E0D\u53D8\uFF09",
  secretClear: "\u6E05\u9664",
  secretClearing: "\u6E05\u9664\u4E2D\u2026",
  secretHintBrowser: "\u586B\u5199\u540E\u4F1A\u7ACB\u5373\u53D1\u5230\u672C\u673A\u5BBF\u4E3B\u5E76\u843D\u76D8\uFF080600\uFF09\uFF0C\u4E0D\u4F1A\u5199\u8FDB\u804A\u5929\u6216\u65E5\u5FD7",
  secretPlaceholderEmpty: "\u7C98\u8D34 key\uFF08\u4FDD\u5B58\u540E\u53EA\u663E\u793A\u300C\u5DF2\u4FDD\u5B58\u300D\uFF09",
  secretCleared: "\u5DF2\u6E05\u9664",
  secretClearedConfigRemains: "\u5DF2\u6E05\u9664\u8BBE\u7F6E\u91CC\u7684 key\uFF1B\u914D\u7F6E\u6587\u4EF6\uFF08openaiTts/mimoTts\uFF09\u91CC\u4ECD\u914D\u7740 key\uFF0C\u5B9E\u9645\u4ECD\u4F1A\u4F7F\u7528\u5B83",
  // P1-4 只听写预设。
  // P1-3 用户纠错词表。
  replTitle: "\u7EA0\u9519\u8BCD\u8868",
  replFromPh: "\u542C\u9519\u5199\u6CD5\uFF0C\u9017\u53F7\u5206\u9694",
  replToPh: "\u60F3\u8981\u5199\u6CD5",
  replAdd: "\u6DFB\u52A0",
  replDelete: "\u5220",
  replEmpty: "\u6682\u65E0\u89C4\u5219",
  replHits: "\u547D\u4E2D",
  replExport: "\u5BFC\u51FA",
  replImport: "\u5BFC\u5165",
  replInvalid: "\u89C4\u5219\u65E0\u6548\uFF1Afrom \u975E\u7A7A\u3001to \u975E\u7A7A\uFF0C\u9017\u53F7\u5206\u9694\u591A\u4E2A\u5199\u6CD5",
  replBadFile: "\u6587\u4EF6\u4E0D\u662F\u6709\u6548\u8BCD\u8868 JSON\uFF08\u6570\u7EC4 [{from[], to}]\uFF0C\u6700\u591A 200 \u6761\uFF09",
  replUnreadable: "\u73B0\u6709\u8BCD\u8868\u5DF2\u635F\u574F\u6216\u8D85\u51FA\u4E0A\u9650\uFF0C\u4E3A\u907F\u514D\u8986\u76D6\u5DF2\u505C\u6B62\u7F16\u8F91\uFF1A\u8BF7\u5148\u5BFC\u51FA\u5907\u4EFD\uFF0C\u518D\u5BFC\u5165\u4E00\u4EFD\u65B0\u8BCD\u8868",
  replSaveFail: "\u4FDD\u5B58\u5931\u8D25\uFF08\u672A\u5199\u5165\uFF09\uFF0C\u89C4\u5219\u672A\u6539\u52A8\uFF1B\u8BF7\u68C0\u67E5\u63D2\u4EF6\u662F\u5426\u5DF2\u7981\u7528\u6216\u8BBE\u7F6E\u5B58\u50A8\u4E0D\u53EF\u5199",
  replTooLarge: "\u8BCD\u8868\u8FC7\u5927\uFF08\u8D85\u8FC7\u7EA6 12KB\uFF09\uFF1A\u8BF7\u51CF\u5C11\u89C4\u5219\u6570\u91CF\u6216\u7F29\u77ED\u5199\u6CD5",
  // P1-1 一键自测：合成✓/播放✓分离显示。
  selftestTitle: "\u6D4B\u8BD5\u6717\u8BFB",
  selftestHint: "\u5408\u6210 + \u64AD\u653E\u4E00\u6B21\u5B8C\u6210\uFF1A\u6210\u529F\u4F1A\u76F4\u63A5\u51FA\u58F0\uFF0C\u5931\u8D25\u4F1A\u6307\u51FA\u662F\u5F15\u64CE\u3001Key \u8FD8\u662F\u7F51\u7EDC\u95EE\u9898",
  selftestRun: "\u6D4B\u8BD5\u6717\u8BFB",
  selftestRunning: "\u81EA\u6D4B\u4E2D\u2026",
  selftestSynth: "\u5408\u6210",
  selftestPlay: "\u64AD\u653E",
  selftestOk: "\u6B63\u5E38",
  selftestFail: "\u5931\u8D25",
  selftestCheck: "\u81EA\u6D4B\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u3001\u5F15\u64CE\u72B6\u6001\u6216\u97F3\u8272\u540D",
  selftestTimeout: "\u5408\u6210\u8D85\u65F6\uFF1A\u6A21\u578B\u4ECD\u5728\u52A0\u8F7D\u8BF7\u7A0D\u5019\u51E0\u79D2\u518D\u70B9\u81EA\u6D4B",
  selftestAutoplay: "\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u81EA\u52A8\u64AD\u653E\u8BF7\u518D\u70B9\u4E00\u6B21\u81EA\u6D4B",
  selftestRateLimited: "\u81EA\u6D4B\u8BD5\u542C\u592A\u9891\u7E41\uFF08\u4E0E\u300C\u8BD5\u542C\u300D\u5171\u6BCF\u5206\u949F 20 \u6B21\uFF09\uFF1A\u7A0D\u7B49\u51E0\u79D2\u518D\u70B9\u81EA\u6D4B",
  selftestDisabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09\uFF0C\u65E0\u6CD5\u81EA\u6D4B",
  switchToLocalTts: "\u5207\u6362\u4E3A\u672C\u5730 Kokoro\uFF08\u9996\u6B21\u9700\u4E0B\u8F7D\u7EA6 109MB\uFF0C\u4E4B\u540E\u79BB\u7EBF\u53EF\u7528\uFF09",
  custom: "\u81EA\u5B9A\u4E49",
  // settings rows
  voicePrev: "\u4E0A\u4E00\u97F3\u8272",
  voiceNext: "\u4E0B\u4E00\u97F3\u8272",
  descVoice: "Edge \u4E91\u7AEF\u97F3\u8272\uFF08\u8FDB\u5165\u65F6\u81EA\u52A8\u52A0\u8F7D\u5FAE\u8F6F\u5168\u90E8\u97F3\u8272\uFF0C\u5E38\u7528\u4E2D\u6587\u97F3\u8272\u7F6E\u9876\uFF0C\u4E0B\u62C9\u6216 \u25C0\u25B6 \u9009\uFF1B\u4E5F\u53EF\u300C\u81EA\u5B9A\u4E49\u300D\u586B ShortName\uFF09",
  descVoiceLocal: "\u672C\u5730\u97F3\u8272\uFF08vits \u4E94\u4E2A\u8BF4\u8BDD\u4EBA\u5168\u90E8\u5217\u51FA\uFF0C\u4E0B\u62C9\u9009\u6216 \u25C0\u25B6 \u5207\u6362\uFF1B\u65E0\u9700\u81EA\u5B9A\u4E49\uFF09",
  descTtsEngine: "\u672C\u5730 VITS\uFF08\u7EAF\u4E2D\u6587\uFF09/ \u672C\u5730 Kokoro\uFF08\u4E2D\u82F1\u5747\u53EF\uFF09/ Edge \u4E91\u7AEF\uFF08\u97F3\u8D28\u6700\u81EA\u7136\uFF0C\u6587\u672C\u4E0A\u5FAE\u8F6F\uFF09/ OpenAI \u517C\u5BB9\u670D\u52A1\uFF08\u81EA\u5EFA\u6216\u6258\u7BA1\uFF0C\u6587\u672C\u53D1\u5F80\u914D\u7F6E\u7684\u5730\u5740\uFF09/ \u5C0F\u7C73 MiMo\uFF08TTS \u7CFB\u5217\u9650\u65F6\u514D\u8D39\uFF0C\u6587\u672C\u53D1\u5F80\u5C0F\u7C73\uFF09",
  engineVits: "\u672C\u5730 VITS",
  engineKokoro: "\u672C\u5730\u4E2D\u82F1",
  engineEdge: "Edge \u4E91\u7AEF",
  engineOpenai: "OpenAI \u517C\u5BB9",
  engineMimo: "\u5C0F\u7C73 MiMo",
  descVoiceOpenai: "\u9009\u62E9\u5728\u7EBF\u9884\u8BBE\u540E\u5373\u53EF\u67E5\u770B\u8BE5\u670D\u52A1\u7684\u97F3\u8272\uFF1B\u81EA\u5B9A\u4E49\u7AEF\u70B9\u7559\u7A7A = \u7528\u670D\u52A1\u7AEF\u9ED8\u8BA4\u97F3\u8272\u3002\u624B\u586B\u4F1A\u8986\u76D6\u5217\u8868\u9009\u62E9",
  descVoiceMimo: "MiMo \u9884\u7F6E\u97F3\u8272\u540D\uFF08\u7559\u7A7A = \u914D\u7F6E\u91CC\u7684 mimoTts.voice\uFF0C\u9ED8\u8BA4 mimo_default\uFF09\uFF1B\u9884\u7F6E\uFF1Amimo_default\u3001\u51B0\u7CD6\u3001\u8309\u8389\u3001\u82CF\u6253\u3001\u767D\u6866\u3001Mia\u3001Chloe\u3001Milo\u3001Dean",
  engineRemoteDown: "\u670D\u52A1\u4E0D\u53EF\u7528",
  errMimoKeyMissing: "\u672A\u914D\u7F6E\u5C0F\u7C73 MiMo \u7684 API Key\uFF1A\u8BF7\u5728\u672C\u8BBE\u7F6E\u5361\u7247\u586B\u5199\uFF0C\u6216\u5728 profile \u7684 mimoTts.apiKey \u4E2D\u914D\u7F6E",
  engineUnavailableShort: "\u4E0D\u53EF\u7528",
  errOpenaiConfigMissing: "\u8BF7\u5728\u300C\u5728\u7EBF\u9884\u8BBE\u300D\u4E2D\u9009\u62E9\u670D\u52A1\u5E76\u586B\u5199\u5BC6\u94A5\uFF0C\u6216\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u586B\u5199\u63A5\u53E3\u5730\u5740\u548C\u6A21\u578B\u540D",
  engineMissingKey: "\u7F3A API Key",
  rowInfo: "\u8BF4\u660E",
  voiceDefaultOption: "\u9ED8\u8BA4\uFF08{name}\uFF09",
  voiceCurrentOption: "\u5F53\u524D\u503C\uFF08{name}\uFF09",
  segInput: "\u8BED\u97F3\u8F93\u5165",
  segReadAloud: "\u6717\u8BFB",
  segDisplay: "\u663E\u793A\u4E0E\u4EA4\u4E92",
  segAdvanced: "\u9AD8\u7EA7",
  segListLabel: "\u8BBE\u7F6E\u5206\u6BB5",
  segTuning: "\u8C03\u97F3\u4E0E\u6392\u969C",
  segReplacements: "\u7EA0\u9519\u8BCD\u8868",
  errApiKeyMissingHint: "\u6717\u8BFB\u670D\u52A1\u9700\u8981 API Key\uFF1A\u8BF7\u586B\u5199\u5BC6\u94A5\u540E\u518D\u70B9\u300C\u6D4B\u8BD5\u6717\u8BFB\u300D\uFF0C\u6216\u5207\u6362\u4E3A\u672C\u5730\u5F15\u64CE",
  ttsKeyMissingNotice: "\u5728\u7EBF\u6717\u8BFB\u7F3A\u5C11 API Key\uFF1A\u8BC6\u522B\u4E0E\u5B57\u5E55\u53EF\u7528\uFF0C\u6717\u8BFB\u4F1A\u5931\u8D25\uFF1B\u8BF7\u5230\u300C\u8BBE\u7F6E \u2192 \u8BED\u97F3\u6A21\u5F0F\u300D\u586B Key\uFF0C\u6216\u5207\u6362\u4E3A Edge / \u672C\u5730 VITS / Kokoro",
  ttsProbeAuthFail: "\u6717\u8BFB\u88AB\u670D\u52A1\u7AEF\u62D2\u7EDD\uFF08\u591A\u4E3A API Key \u7F3A\u5931\u6216\u65E0\u6548\uFF09\uFF1A\u8BF7\u5230\u300C\u8BBE\u7F6E \u2192 \u8BED\u97F3\u6A21\u5F0F\u300D\u586B\u5199\u6216\u66F4\u65B0 Key\uFF0C\u6216\u5207\u6362\u4E3A\u672C\u5730\u5F15\u64CE",
  previewAuth: "\u670D\u52A1\u7AEF\u62D2\u7EDD\u9274\u6743\uFF1AAPI Key \u7F3A\u5931\u6216\u65E0\u6548",
  errRemoteTts: "\u6717\u8BFB\u670D\u52A1\u8FDE\u4E0D\u4E0A\u3001\u62A5\u9519\u6216\u592A\u6162\uFF1B\u914D\u7F6E\u4E86\u56DE\u9000\u65F6\u8FD9\u671F\u95F4\u7528\u672C\u5730\u5F15\u64CE\u6717\u8BFB",
  descVoiceKokoro: "Kokoro \u4E2D\u82F1\u97F3\u8272\uFF08103 \u4E2A\u5168\u90E8\u5217\u51FA\uFF0C\u4E0B\u62C9\u9009\u6216 \u25C0\u25B6 \u5207\u6362\uFF1B48-51 \u4E2D\u6587\u540D\uFF0C\u5176\u4F59\u6309\u7F16\u53F7+\u5B9E\u6D4B\u6027\u522B\u6807\u6CE8\uFF0C\u4E2D\u82F1\u6DF7\u8BFB\u5747\u53EF\uFF09",
  descRate: "\u6717\u8BFB\u8BED\u901F\u500D\u7387\uFF080.5 \u6162\u901F \uFF5E 2.0 \u5FEB\u901F\uFF0C1.1 \u9ED8\u8BA4\uFF1B\u8BA9\u56DE\u590D\u66F4\u7D27\u51D1\uFF09",
  descInterrupt: "\u53D1\u58F0\u6253\u65AD\u7075\u654F\u5EA6\uFF080 \u9AD8\u95E8\u69DB \u22480.3s \u786E\u8BA4 / 1 \u4E2D\u95E8\u69DB \u22480.2s / 2 \u4F4E\u95E8\u69DB \u22480.1s\uFF0C\u6700\u7075\u654F\uFF09\uFF1B\u503C\u8D8A\u4F4E\u95E8\u69DB\u8D8A\u9AD8\uFF0C\u8D8A\u96BE\u6253\u65AD",
  descBargeIn: "\u6253\u65AD\u65B9\u5F0F\uFF08detect \u81EA\u52A8\u63A2\u6D4B\u672C\u673A\u56DE\u58F0\u6D88\u9664\u72B6\u6001\u3001\u672A\u751F\u6548\u65F6\u5207\u4E3A\u6717\u8BFB\u671F\u957F\u6309\u6253\u65AD\uFF0C\u9ED8\u8BA4\uFF1Bauto \u5F3A\u5236\u81EA\u52A8\u6253\u65AD\uFF1A\u5F00\u53E3\u5373\u6253\u65AD\uFF0C\u8033\u673A/\u5B89\u9759\u73AF\u5883\u63A8\u8350\uFF1Bmanual \u624B\u52A8\u6253\u65AD\uFF1A\u5916\u653E\u63A8\u8350\u2014\u2014\u7A7A\u95F2\u65F6\u53EF\u76F4\u63A5\u8BF4\u8BDD\u6216\u8BF4\u5524\u9192\u8BCD\uFF0CAI \u6717\u8BFB\u4E2D\u4EC5\u6309\u4F4F\u9EA6\u514B\u98CE/Ctrl \u624D\u6253\u65AD\u5E76\u6536\u97F3\uFF0C\u56DE\u58F0\u4E0D\u4F1A\u8BEF\u89E6\u53D1\u81EA\u6253\u65AD\uFF09",
  bargeInDetect: "\u81EA\u52A8\u63A2\u6D4B",
  bargeInAuto: "\u81EA\u52A8",
  bargeInManual: "\u624B\u52A8",
  descEchoGate: "\u56DE\u58F0\u95E8\u63A7\u9608\u503C\uFF08dB\uFF0C\u9ED8\u8BA4 6\uFF09\uFF1A\u81EA\u52A8\u6253\u65AD\u8981\u6C42\u6B8B\u5DEE\u9AD8\u4E8E\u56DE\u58F0\u5730\u677F\u6B64\u503C\u3002\u5F53\u524D ASR \u6A21\u578B\u9ED8\u8BA4\u539F\u751F AEC \u751F\u6548\u65F6\u6B64\u95E8\u63A7\u95F2\u7F6E\uFF1BSafari / \u8033\u673A\u7B49\u65E0\u539F\u751F AEC \u73AF\u5883\u4F1A\u515C\u5E95\u751F\u6548\u3002\u5916\u653E\u4ECD\u8BEF\u6253\u65AD\u8C03\u5927\uFF088~10\uFF09\uFF0C\u592A\u96BE\u6253\u65AD\u8C03\u5C0F\uFF083~4\uFF09",
  descShortcut: "\u8FDB\u5165/\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\u7684\u5FEB\u6377\u952E\uFF08\u5F62\u5982 Ctrl+Shift+V\uFF1B\u7559\u7A7A\u7981\u7528\u5FEB\u6377\u952E\uFF0C\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\uFF1B\u907F\u514D\u6D4F\u89C8\u5668\u4FDD\u7559\u7EC4\u5408\u5982 Ctrl+W/N/T\uFF09",
  vadDetected: "VAD \u68C0\u6D4B\u5230\u8BED\u97F3",
  aecOff: "\u539F\u751F\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548",
  aecOffHint: "\u6D4F\u89C8\u5668\u539F\u751F\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548\uFF08\u5916\u653E\u53EF\u80FD\u81EA\u6253\u65AD\uFF09\uFF0C\u5EFA\u8BAE\u7528\u8033\u673A\u6216\u5207\u6362\u300C\u624B\u52A8\u6253\u65AD\u300D",
  // 批 7O（ADR-0006）：detect 模式第一级探测降级提示（状态条）。
  bargeInDetectFallback: "\u672C\u673A\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548\uFF1A\u7A7A\u95F2\u53EF\u76F4\u63A5\u8BF4\uFF0C\u6717\u8BFB\u4E2D\u957F\u6309\u6253\u65AD",
  // R1 收尾（fix-client 直连 tk() 调用）：连续 3 次回声拒断的解释出口 + 快捷键非法停用提示。
  echoRejectHint: "\u56DE\u58F0\u8F83\u5F3A\uFF0C\u6253\u65AD\u53EF\u80FD\u4E0D\u7075\u654F\u2014\u2014\u8FD9\u662F\u56DE\u58F0\u9632\u62A4\u5728\u751F\u6548\uFF0C\u53EF\u6234\u8033\u673A\u6216\u6539\u7528\u300C\u624B\u52A8\u6253\u65AD\u300D",
  shortcutInvalid: "\u5FEB\u6377\u952E\u65E0\u6548\uFF0C\u5DF2\u505C\u7528\uFF08\u53EF\u5728\u8BBE\u7F6E\u91CC\u6539\u4E3A\u5982 Ctrl+Shift+V\uFF1B\u7559\u7A7A\u8868\u793A\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\uFF09",
  descComposerShortcut: "\u8F93\u5165\u6846\u6709\u7126\u70B9\u65F6\u7684\u5207\u6362\u5FEB\u6377\u952E\uFF08\u9ED8\u8BA4 Alt/Option+Enter\uFF1B\u7559\u7A7A\u5219\u53EA\u5728\u8F93\u5165\u6846\u5916\u751F\u6548\uFF09",
  composerShortcutLabel: "\u8FDB\u5165 / \u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\uFF08\u8F93\u5165\u6846\u5185\uFF09",
  shortcutRecord: "\u5F55\u5236",
  shortcutRecording: "\u6309\u4E0B\u7EC4\u5408\u952E\u2026",
  shortcutCancel: "\u53D6\u6D88",
  shortcutNeedModifier: "\u9700\u8981\u81F3\u5C11\u4E00\u4E2A\u4FEE\u9970\u952E",
  shortcutUnsupportedKey: "\u53EA\u652F\u6301\u5B57\u6BCD\u3001\u6570\u5B57\u3001Enter\u3001Space\u3001Tab",
  shortcutPlaceholder: "\u70B9\u5F55\u5236\u540E\u6309\u7EC4\u5408\u952E",
  shortcutReset: "\u6062\u590D\u9ED8\u8BA4\u5FEB\u6377\u952E",
  shortcutNote: "\u8F93\u5165\u6846\u5185\u53EF\u7528 Alt/Option+Enter \u5207\u6362\uFF1B\u652F\u6301 Cmd / Ctrl / Alt / Shift \u7EC4\u5408\uFF1B\u7559\u7A7A\u8868\u793A\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\u3002\u5F55\u5236\u65F6 Backspace \u6E05\u7A7A\u3001Esc \u53D6\u6D88\uFF1B\u907F\u514D\u6D4F\u89C8\u5668\u5360\u7528\u7684\u7EC4\u5408\uFF08\u5982 Cmd+W / T / N / L\uFF09\u3002\u4FEE\u6539\u540E\u7ACB\u5373\u751F\u6548\uFF0C\u65E0\u9700\u5237\u65B0\u3002",
  secShortcut: "\u5FEB\u6377\u952E",
  elapsedHint: "\u5F53\u524D\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u7528\u65F6\u957F",
  botLevelsHint: "AI \u6717\u8BFB\u97F3\u91CF\uFF08\u84DD\u8272\u6761 = \u6717\u8BFB\uFF0C\u7EFF\u8272\u6761 = \u9EA6\u514B\u98CE\uFF09",
  interruptConfirm: "\u6253\u65AD\u786E\u8BA4",
  sev0: "0 \u9AD8\u95E8\u69DB",
  sev1: "1 \u4E2D",
  sev2: "2 \u4F4E",
  // 数值单位（设置卡片「当前生效值」用：中文汉字单位、英文国际缩写，避免「1500 ms」直出）
  unitMs: "\u6BEB\u79D2",
  unitMin: "\u5206\u949F",
  unitDb: "\u5206\u8D1D",
  descSilence: "\u8BF4\u5B8C\u6574\u4E00\u53E5\u7684\u9759\u97F3\u505C\u987F\u6BEB\u79D2\u6570\uFF08\u9ED8\u8BA4 1500 \u6BEB\u79D2\uFF0C\u7ED9\u601D\u8003\u505C\u987F\u7559\u7A7A\u95F4\uFF1B\u81F3\u5C11 250ms \u8BED\u97F3\u624D\u5224\u53E5\uFF0C\u9632\u77ED\u4FC3\u566A\u58F0\u8BEF\u89E6\u53D1\uFF09",
  descIdle: "\u65E0\u6D3B\u52A8\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\u7684\u5206\u949F\u6570\uFF08\u9ED8\u8BA4 5\uFF1B\u9000\u51FA\u524D 30 \u79D2\u4F1A\u6709\u5012\u6570\u9884\u8B66\uFF09",
  descModelHost: "ASR \u6A21\u578B\u4E0B\u8F7D\u6E90\uFF08\u5B98\u65B9\u6E90 / \u56FD\u5185\u955C\u50CF\uFF0C\u6216\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u586B\u4EFB\u610F\u955C\u50CF\uFF09",
  descAutoSend: "\u5F00\u542F\u540E\uFF0C\u505C\u987F\u6216\u6309\u4F4F\u8BF4\u8BDD\u540E\u677E\u624B\u4F1A\u53D1\u9001\u3002\u5173\u95ED\u540E\u53EA\u5199\u8349\u7A3F\u3002\u6301\u7EED\u8046\u542C\u6A21\u5F0F\u4E0B\uFF0C\u8BF4\u8BDD\u8FC7\u7A0B\u4E2D\u6309\u4F4F Ctrl \u53EF\u7ACB\u5373\u53D1\u9001\u3002",
  // 批 7N 重做 5/5：明确「开启后下次进入语音会话即生效」——消除「点完为何不立即恢复」的预期差。
  descAutoResume: "\u5207\u6362\u56DE\u4E0A\u6B21\u8BED\u97F3\u4F1A\u8BDD\u65F6\u81EA\u52A8\u6062\u590D\u8BED\u97F3\u6A21\u5F0F\uFF08\u9ED8\u8BA4\u5173\uFF1B\u5F00\u542F\u540E\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u4F1A\u8BDD\u5373\u751F\u6548\u2014\u2014\u81EA\u52A8\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F + \u6062\u590D\u4E0A\u6B21\u4F1A\u8BDD\uFF1B\u5173\u95ED\u5219\u9700\u624B\u52A8\u6309 Ctrl+Shift+V \u91CD\u65B0\u8FDB\u5165\uFF09",
  descSpokenFormat: "\u8BED\u97F3\u4F1A\u8BDD\u6CE8\u5165\u53E3\u8BED\u5316\u63D0\u793A\u8BCD\uFF08\u56DE\u590D\u53E3\u8BED\u5316\u3001\u77ED\u53E5\u3001\u4E0D\u7528 Markdown \u6392\u7248\u7B26\u53F7\uFF0C\u6717\u8BFB\u66F4\u987A\u66F4\u5FEB\uFF1B\u9ED8\u8BA4\u5F00\uFF0C\u6539\u52A8\u5373\u65F6\u751F\u6548\uFF09",
  descSenseVoice: "\u8BC6\u522B\u6A21\u5F0F\uFF1A\u5F00 = \u51C6\u786E\u6A21\u5F0F\uFF08SenseVoice \u5B9A\u7A3F\uFF0C\u5E26\u6807\u70B9+\u6570\u5B57\u5F52\u4E00\u5316\uFF0C\u957F\u53E5\u5728 CPU \u4E0A\u53EF\u80FD\u7B49\u6570\u79D2\uFF09\uFF1B\u5173 = \u5FEB\u901F\u6A21\u5F0F\uFF08\u6D41\u5F0F\u7ED3\u679C\u76F4\u63A5\u5B9A\u7A3F\uFF0C\u4E0D\u7B49 228MB \u91CD\u8BD1\u6A21\u578B\uFF0C\u51C6\u786E\u5EA6\u7565\u964D\uFF09\u3002\u5173\u95ED\u540E\u82E5\u8981\u8BF4\u82F1\u6587\uFF0C\u8BF7\u5148\u628A\u300C\u6D41\u5F0F\u8BC6\u522B\u8BED\u8A00\u300D\u8BBE\u4E3A English\uFF0C\u5426\u5219\u5B9A\u7A3F\u4E5F\u4F1A\u6CBF\u7528\u4E2D\u6587\u6D41\u5F0F\u6A21\u578B",
  descStreamingAsrModel: "\u5B9E\u65F6\u5B57\u5E55\u3001\u5524\u9192\u8BCD\u4E0E\u77ED\u5E94\u7B54\u8BA9\u4F4D\u4F7F\u7528\u7684\u8BC6\u522B\u8BED\u8A00\u3002\u4E2D\u6587\uFF08\u9ED8\u8BA4\uFF09/ English\uFF08\u7EA6 71MB\uFF1B\u672A\u4E0B\u8F7D\u65F6\u9996\u6B21\u82F1\u6587\u8BC6\u522B\u4F1A\u81EA\u52A8\u4E0B\u8F7D\uFF1B\u5B57\u5E55\u7EA6\u6BCF 1.3 \u79D2\u5237\u65B0\u4E00\u6B21\uFF09\u3002\u53EA\u5F71\u54CD\u6D41\u5F0F\u9636\u6BB5\uFF1ASenseVoice \u5B9A\u7A3F\u4ECD\u81EA\u52A8\u8BC6\u522B\u8BED\u8A00\uFF1B\u5173\u95ED SenseVoice \u65F6\u5B9A\u7A3F\u4E5F\u4F7F\u7528\u8FD9\u91CC\u7684\u6A21\u578B\u3002\u4E2D\u82F1\u6DF7\u8BF4\u8BF7\u9009\u4E3B\u8981\u8BED\u8A00\uFF1B\u82F1\u6587\u9996\u6B21\u4E0B\u8F7D\u5B8C\u6210\u540E\u4ECE\u4E0B\u6B21\u8BC6\u522B\u751F\u6548\uFF08\u5F53\u524D\u8FD9\u53E5\u8BF4\u5B8C\u540E\u5207\u6362\uFF09\u3002",
  recognizingSec: "\u8BC6\u522B\u4E2D\u2026 {sec}s",
  descToolBeep: '\u5DE5\u5177\u8C03\u7528\u63D0\u793A\u97F3\uFF08\u9ED8\u8BA4\u5173\uFF09\uFF1AAI \u601D\u8003/\u8C03\u7528\u5DE5\u5177\u65F6"\u6EF4"\u4E00\u58F0\uFF1B\u5ACC\u5435\u5C31\u4FDD\u6301\u5173\u95ED',
  descSenseITN: "SenseVoice \u6570\u5B57/\u65E5\u671F/\u683C\u5F0F\u89C4\u8303\u5316\uFF08\u9ED8\u8BA4\u5F00\uFF1B\u5173\u95ED\u540E\u8F93\u51FA\u66F4\u63A5\u8FD1\u53E3\u8BED\u539F\u6587\uFF09",
  descCaptionFontSize: "\u6D6E\u5C42\u5B57\u5E55\u5B57\u53F7\u6863\u4F4D\uFF08\u5C0F 12 / \u6807\u51C6 14 / \u5927 18 / \u7279\u5927 24 px\uFF1B\u9ED8\u8BA4\u5C0F\u4E0E\u73B0\u72B6\u5B57\u8282\u7B49\u4EF7\uFF09",
  descCaptionMaxWidth: "\u6D6E\u5C42\u5B57\u5E55\u5BBD\u5EA6\u6863\u4F4D\uFF0850vw / 70vw / 90vw\uFF1B\u9ED8\u8BA4 70vw\uFF1B24px \u591A\u884C\u65F6\u53D7 30vh \u9AD8\u5EA6\u7EA6\u675F\u4E0D\u76D6\u8F93\u5165\u6846\uFF09",
  captionSizeS: "\u5C0F",
  captionSizeM: "\u6807\u51C6",
  captionSizeL: "\u5927",
  captionSizeXL: "\u7279\u5927",
  captionWidth50: "\u7A84",
  captionWidth70: "\u4E2D",
  captionWidth90: "\u5BBD",
  // 跳过按钮：只跳当前 TTS 句（非整段朗读）——UX 审查歧义修正。
  skipReading: "\u8DF3\u8FC7\u672C\u53E5",
  captionHistoryOpen: "\u56DE\u770B ({count})",
  captionHistoryHide: "\u6536\u8D77",
  captionDismiss: "\u5173\u95ED\u5B57\u5E55",
  tabSwitchFlushedNotice: "\u5207\u9875\u524D\u8BED\u97F3\u5DF2\u5B9A\u7A3F\u586B\u5165\u8349\u7A3F",
  sessionSwitchFlushedNotice: "\u4E0A\u4E00\u4F1A\u8BDD\u8BED\u97F3\u5DF2\u6682\u5B58\uFF0C\u5207\u56DE\u540E\u81EA\u52A8\u586B\u5165\u8349\u7A3F",
  ttsRetryingNotice: "\u6717\u8BFB\u91CD\u8BD5\u4E2D\uFF08{attempt}/{max}\uFF09\u2026",
  tabPreemptedNotice: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u88AB\u53E6\u4E00\u6807\u7B7E\u9875\u63A5\u7BA1",
  firstUseToggle: "\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u586B\u5165\u5E76\u53D1\u9001\uFF1BAI \u6717\u8BFB\u65F6\u5F00\u53E3\u6216\u957F\u6309\u9EA6\u514B\u98CE\u5373\u53EF\u6253\u65AD",
  firstUseHold: "\u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C{release}\uFF1B\u6309 Esc \u6216\u4E0A\u6ED1\u53EF\u53D6\u6D88\u672C\u53E5",
  firstUseHoldMac: "\u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\uFF0C\u6216\u957F\u6309\u952E\u76D8\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08Ctrl\uFF0C\u975E \u2318 Command\uFF09\u8BF4\u8BDD\uFF0C{release}\uFF1BEsc \u53D6\u6D88",
  firstUseOnce: "\u76F4\u63A5\u8BF4\u51FA\u4E00\u53E5\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF0CAI \u6717\u8BFB\u5B8C\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F",
  firstUseOnceDraft: "\u76F4\u63A5\u8BF4\u51FA\u4E00\u53E5\uFF0C\u505C\u987F\u540E\u4FDD\u7559\u8349\u7A3F\u5E76\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\uFF08\u81EA\u52A8\u53D1\u9001\u5DF2\u5173\u95ED\uFF09",
  firstUseWake: "\u5148\u8BF4\u5524\u9192\u8BCD\u300C{wake}\u300D\u5F00\u542F\u8BC6\u522B\uFF08\u4E5F\u53EF\u8FDE\u7740\u6307\u4EE4\u4E00\u8D77\u8BF4\uFF09",
  modeInlineToggle: "\u8FDB\u5165\u540E\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF1B\u8BF4\u8BDD\u65F6\u6309\u4F4F Ctrl \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001",
  modeInlineToggleMac: "\u8FDB\u5165\u540E\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF1B\u8BF4\u8BDD\u65F6\u6309\u4F4F \u2303 Control \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001",
  modeInlineHold: "\u672A\u5F00\u542F\u65F6\u53EF\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u8BF4\u8BDD\uFF1B\u5F00\u542F\u540E\u4E5F\u53EF\u957F\u6309\u952E\u76D8 Ctrl \u8BF4\u8BDD\u3001{release}\uFF0CEsc \u53D6\u6D88",
  modeInlineHoldMac: "\u672A\u5F00\u542F\u65F6\u53EF\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u8BF4\u8BDD\uFF1B\u5F00\u542F\u540E\u4E5F\u53EF\u957F\u6309\u952E\u76D8\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08\u975E \u2318 Command\uFF09\u8BF4\u8BDD\u3001{release}\uFF0CEsc \u53D6\u6D88",
  modeInlineOnce: "\u8FDB\u5165\u540E\u8BF4\u51FA\u4E00\u53E5\u5373\u81EA\u52A8\u53D1\u9001\uFF0C\u7B49\u672C\u8F6E\u56DE\u590D\u6717\u8BFB\u5B8C\u6BD5\u540E\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F",
  bargeInInlineDetect: "\u81EA\u52A8\u68C0\u6D4B\u672C\u673A\u6D88\u56DE\u58F0\uFF1A\u8033\u673A/\u539F\u751F\u6D88\u56DE\u58F0\u6B63\u5E38\u65F6\u5F00\u53E3\u5373\u6253\u65AD\uFF0C\u5916\u653E\u65E0\u6D88\u56DE\u58F0\u65F6\u81EA\u52A8\u5207\u4E3A\u957F\u6309\u6253\u65AD",
  bargeInInlineAuto: "\u64AD\u653E\u56DE\u590D\u65F6\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\u5373\u53EF\u6253\u65AD\uFF08\u63A8\u8350\u4F69\u6234\u8033\u673A\u6216\u5B89\u9759\u73AF\u5883\u4F7F\u7528\uFF09",
  bargeInInlineManual: "\u5916\u653E\u63A8\u8350\uFF1A\u5E73\u65F6\u76F4\u63A5\u8BF4\u8BDD\uFF0CAI \u6717\u8BFB\u671F\u95F4\u9700\u6309\u4F4F\u9EA6\u514B\u98CE\u6216 Ctrl \u624D\u6253\u65AD\uFF0C\u907F\u514D\u626C\u58F0\u5668\u56DE\u58F0\u81EA\u6253\u65AD",
  bargeInInlineManualMac: "\u5916\u653E\u63A8\u8350\uFF1A\u5E73\u65F6\u76F4\u63A5\u8BF4\u8BDD\uFF0CAI \u6717\u8BFB\u671F\u95F4\u9700\u6309\u4F4F\u9EA6\u514B\u98CE\u6216 \u2303 Control \u624D\u6253\u65AD\uFF0C\u907F\u514D\u626C\u58F0\u5668\u56DE\u58F0\u81EA\u6253\u65AD",
  shortcutBuiltInNote: "\u5185\u7F6E\u6309\u952E\uFF1A\u6309\u4F4F\u8BF4\u8BDD\u4E0B\u957F\u6309 Ctrl \u8BF4\u8BDD\u3001{release}\uFF1B\u6301\u7EED\u8046\u542C\u4E0B\u6309\u4F4F Ctrl \u677E\u5F00\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u6B62\u6717\u8BFB/\u53D6\u6D88\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA\u3002",
  shortcutBuiltInNoteMac: "\u5185\u7F6E\u6309\u952E\uFF08Mac\uFF09\uFF1A\u6309\u4F4F\u8BF4\u8BDD\u4E0B\u957F\u6309\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08\u975E \u2318 Command\uFF09\u8BF4\u8BDD\u3001{release}\uFF1B\u6301\u7EED\u8046\u542C\u4E0B\u6309\u4F4F \u2303 Control \u677E\u5F00\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB/\u53D6\u6D88\uFF0C\u53CC\u51FB Esc \u9000\u51FA\u3002",
  descBackchannelYield: "\u6717\u8BFB\u671F\u7528\u6237\u8BF4\u300C\u55EF/\u5BF9\u300D\u7B49\u77ED\u5E94\u7B54\u65F6\u81EA\u52A8\u8BA9\u4F4D\uFF08\u8DF3\u8FC7\u5F53\u524D TTS \u53E5 + \u77ED\u6682\u4E22\u5E27 1.5s\uFF1B\u771F\u8981\u8BF4\u5219\u539F hardBreak \u63A5\u7BA1\uFF1B\u5173 = \u4E0D\u8BA9\u4F4D\uFF0C\u884C\u4E3A\u7B49\u540C\u6539\u9020\u524D\uFF09\u3002\u4EC5\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u53EF\u89E6\u53D1\uFF1A\u300C\u6301\u7EED\u8046\u542C\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u4E0D\u8BC6\u522B\u8BED\u97F3\uFF0C\u5F00\u53E3\u8BF4\u8BDD\u6309\u6253\u65AD\u5904\u7406",
  // Issue #15 批 1 / ADR-0012：打断语音抢救。
  descBargeInSalvage: "AI \u6717\u8BFB\u65F6\u4F60\u5F00\u53E3\u6253\u65AD\uFF1A\u81EA\u52A8\u4FDD\u7559\u4ECE\u5F00\u53E3\u5230\u6253\u65AD\u751F\u6548\u4E4B\u95F4\u4F60\u8BF4\u7684\u8BDD\uFF0C\u5E76\u5165\u8BC6\u522B\u7EE7\u7EED\u53D1\u9001\uFF08\u4FEE\u300C\u6253\u65AD\u5403\u53E5\u300D\uFF1B\u5173 = \u4E22\u5F03\u6253\u65AD\u524D\u8BED\u97F3\u2014\u2014\u4EC5\u5916\u653E\u4E14\u65E0\u56DE\u58F0\u6D88\u9664\u7684\u73AF\u5883\u5EFA\u8BAE\u5173\uFF09",
  descAsrReplacements: '\u7528\u6237\u7EA0\u9519\u8BCD\u8868\uFF08JSON \u6570\u7EC4 [{from:["\u542C\u9519\u5199\u6CD5"],to:"\u60F3\u8981\u5199\u6CD5"}]\uFF0C\u8F6C\u5199\u540E\u7EDF\u4E00\u6539\u5199\uFF1B\u8BBE\u7F6E\u5361\u7247\u53EF\u89C6\u5316\u589E\u5220\u4E0E\u5BFC\u5165\u5BFC\u51FA\uFF0C\u89C4\u5219\u540E\u65B9\u6570\u5B57\u4E3A\u300C\u672C\u6B21\u751F\u6548\u4EE5\u6765\u300D\u547D\u4E2D\u6B21\u6570\uFF09',
  descLlmCorrect: "\u53D1\u9001\u524D\u7528\u5927\u6A21\u578B\u5BF9\u6574\u6761\u8BED\u97F3\u6587\u672C\u505A\u4E00\u6B21\u7EA0\u9519\uFF08\u53EA\u6539\u9519\u522B\u5B57/\u540C\u97F3\u5B57/\u6807\u70B9\uFF0C\u4FDD\u6301\u539F\u610F\uFF1B\u9ED8\u8BA4\u4F7F\u7528\u5BBF\u4E3B\u4E3B\u6A21\u578B\uFF0C\u4E5F\u53EF\u5728\u4E0B\u65B9\u5355\u72EC\u6307\u5B9A\u6A21\u578B\uFF1B\u5747\u4E0D\u53EF\u7528\u5219\u81EA\u52A8\u7528\u539F\u6587\uFF09\u3002\u5F00 = \u6BCF\u6761\u6D88\u606F\u591A\u4E00\u6B21\u7EA0\u9519\u7B49\u5F85\uFF1A\u901A\u5E38 1 \u79D2\u5185\uFF0C\u6700\u957F\u7EA6 10 \u79D2\uFF1B\u6BCF\u5206\u949F\u6700\u591A 10 \u6B21\uFF0C\u8BED\u97F3\u6A21\u5F0F\u5173\u95ED\u6216\u89E6\u53D1\u9650\u6D41\u65F6\u6309\u539F\u6587\u53D1\u9001\u3002\u7EA0\u9519\u5931\u8D25\u6216\u8F93\u51FA\u5F02\u5E38\u540C\u6837\u81EA\u52A8\u7528\u539F\u6587",
  descLlmCorrectProvider: "llmCorrect \u4E13\u7528 provider\uFF08\u4E0E model \u540C\u65F6\u586B\u5199\u624D\u751F\u6548\uFF1B\u90FD\u7559\u7A7A\u5219\u6CBF\u7528\u5BBF\u4E3B\u9ED8\u8BA4\u6A21\u578B\uFF09\u3002\u53EA\u5F71\u54CD\u8BED\u97F3\u7EA0\u9519\uFF0C\u4E0D\u6539\u4E3B\u5BF9\u8BDD\u6A21\u578B",
  descLlmCorrectModel: "llmCorrect \u4E13\u7528\u6A21\u578B id\uFF08\u4E0E provider \u540C\u65F6\u586B\u5199\u624D\u751F\u6548\uFF1B\u53EF\u586B\u8F7B\u91CF\u5FEB\u901F\u6A21\u578B\u4EE5\u7F29\u77ED\u53D1\u9001\u524D\u7B49\u5F85\uFF09",
  descLlmCorrectReasoningEffort: "\u7EA0\u9519\u4E13\u7528\u63A8\u7406\u5F3A\u5EA6\uFF08provider \u5B9A\u4E49\uFF0C\u5982 low/medium/high/max\uFF1B\u7559\u7A7A\u7528\u6A21\u578B\u9ED8\u8BA4\uFF1B\u5355\u72EC\u586B\u5199\u4E5F\u4F1A\u7528\u4E8E\u7EA0\u9519\uFF09",
  descNoiseSuppression: "\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u65F6\u5411\u6D4F\u89C8\u5668\u8BF7\u6C42\u566A\u58F0\u6291\u5236\uFF08\u9ED8\u8BA4\u5F00\u542F\uFF1B\u9AD8\u5E95\u566A\u73AF\u5883\u5B9E\u6D4B\u53EF\u628A\u5E95\u566A\u964D\u4F4E\u4E00\u4E2A\u6570\u91CF\u7EA7\uFF09\u3002\u5F00\u542F\u4F1A\u6539\u53D8\u91C7\u96C6\u94FE\u8DEF\u7EBF\u6027\u56DE\u58F0\u8DEF\u5F84\uFF1B\u5916\u653E/\u81EA\u7814 AEC \u73AF\u5883\u5982\u51FA\u73B0\u81EA\u6253\u65AD\u6216\u56DE\u58F0\u95EE\u9898\u8BF7\u5173\u95ED\u3002\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u751F\u6548",
  descYieldMs: "\u8BA9\u4F4D\u8BED\u4E49\u89E6\u53D1\u540E\u7B49\u5F85\u65F6\u957F\uFF08\u6BEB\u79D2\uFF0C500-3000\uFF0C\u9ED8\u8BA4 1500\uFF1B\u7A97\u53E3\u5185\u7528\u6237\u771F\u8981\u8BF4\u5219\u539F hardBreak \u63A5\u7BA1\uFF0C\u7A97\u53E3\u5230\u70B9\u81EA\u52A8\u6062\u590D\u64AD\u653E\uFF09\u3002\u4EC5\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u53EF\u89E6\u53D1",
  descMode: "\u4EA4\u4E92\u6A21\u5F0F\uFF08toggle \u6301\u7EED\u8046\u542C+\u9759\u97F3\u65AD\u53E5 / hold \u6309\u4F4F\u8BF4\u8BDD / once \u8BF4\u5B8C\u4E00\u6BB5\u3001\u7B49\u56DE\u590D\u6717\u8BFB\u5B8C\u518D\u81EA\u52A8\u9000\u51FA\uFF09",
  modeToggle: "\u6301\u7EED\u8046\u542C",
  modeHold: "\u6309\u4F4F\u8BF4\u8BDD",
  modeOnce: "\u8BF4\u5B8C\u5C31\u5173",
  stopReading: "\u505C\u6B62\u6717\u8BFB",
  readAloudLabel: "\u6717\u8BFB\u56DE\u590D",
  readAloudVoice: "\u8BED\u97F3\u6A21\u5F0F",
  readAloudAlways: "\u603B\u662F",
  readAloudOff: "\u5173\u95ED",
  descReadAloud: "\u8BED\u97F3\u6A21\u5F0F=\u53EA\u5728\u8BED\u97F3\u6A21\u5F0F\u91CC\u6717\u8BFB\uFF08\u9ED8\u8BA4\uFF09\uFF1B\u603B\u662F=\u5F53\u524D\u4F1A\u8BDD\u7684\u6BCF\u6761\u56DE\u590D\u90FD\u6717\u8BFB\uFF08\u542B\u6253\u5B57\u53D1\u9001\u7684\uFF09\uFF1B\u5173\u95ED=\u4ECE\u4E0D\u6717\u8BFB",
  showCaptionsLabel: "\u5B57\u5E55\u6D6E\u5C42",
  descShowCaptions: "\u6717\u8BFB\u65F6\u5728\u53F3\u4E0B\u89D2\u663E\u793A\u5F53\u524D\u53E5\u5B50\u7684\u5B57\u5E55\u6D6E\u5C42",
  showStatusBarLabel: "\u72B6\u6001\u6761",
  descShowStatusBar: "\u5728\u8F93\u5165\u6846\u4E0A\u65B9\u663E\u793A\u8BED\u97F3\u72B6\u6001\u6761\uFF08\u6CE2\u5F62\u3001\u8BC6\u522B\u6587\u5B57\u3001\u8BA1\u65F6\u3001\u63D0\u793A\u3001\u9000\u51FA\uFF09\uFF1B\u5173\u95ED\u540E\u72B6\u6001\u53EA\u5728\u9EA6\u514B\u98CE\u6309\u94AE\u4E0A\u663E\u793A",
  descWakeWord: "\u5524\u9192\u8BCD\uFF08\u9ED8\u8BA4\u5173\uFF1B\u5982\u300C\u4F60\u597D\u5C0FD\u300D\uFF09\uFF1A\u8BF4\u51FA\u8BCD\u5934\u624D\u8FDB\u5165\u8BC6\u522B\uFF0C\u907F\u514D\u8BEF\u89E6\u3002\u53EF\u4E0E\u547D\u4EE4\u8FDE\u8BF4\uFF08\u300C\u4F60\u597D\u5C0FD\uFF0C\u5E2E\u6211\u67E5\u5929\u6C14\u300D\u2014\u2014\u8BCD\u5934\u4F1A\u81EA\u52A8\u5265\u6389\u3001\u4E0D\u8FDB\u6D88\u606F\uFF09\uFF1B\u6BCF\u53E5\u65AD\u53E5\u6216\u6253\u65AD\u540E\u9700\u91CD\u8BF4\uFF1B\u4EC5\u6301\u7EED\u8046\u542C/\u8BF4\u5B8C\u5C31\u5173\u6A21\u5F0F\u751F\u6548\uFF08\u6309\u4F4F\u8BF4\u8BDD hold \u6A21\u5F0F\u4E0B\u4E0D\u751F\u6548\uFF1Bmanual \u624B\u52A8\u6253\u65AD\u6216 detect \u56DE\u843D manual \u65F6\uFF0C\u7A7A\u95F2\u671F\u5524\u9192\u8BCD\u7167\u5E38\u751F\u6548\uFF0C\u6717\u8BFB\u671F\u6309\u4F4F\u9EA6\u514B\u98CE/Ctrl \u6253\u65AD\uFF09\u3002\u5339\u914D\u5E26\u5BB9\u9519\uFF08\u540C\u97F3\u5B57 / \u524D\u5BFC\u8BED\u6C14\u8BCD\uFF09\uFF0C\u5EFA\u8BAE 3-4 \u5B57\uFF1B\u975E\u4E13\u7528 KWS \u5F15\u64CE\uFF0C\u5608\u6742\u73AF\u5883\u53EF\u80FD\u5EF6\u8FDF\u6216\u8BEF\u6FC0\u6D3B",
  wakePlaceholder: "\u5982\uFF1A\u4F60\u597D\u5C0FD",
  settingsCardDesc: "\u672C\u5730\u8BC6\u522B\u3001\u9010\u53E5\u6717\u8BFB\u3001\u5F00\u53E3\u5373\u53EF\u6253\u65AD\uFF1B\u56DB\u6BB5\u8BBE\u7F6E\uFF0C\u6539\u5B8C\u81EA\u52A8\u4FDD\u5B58\u3002",
  settingsEffectiveNote: "\u751F\u6548\u65F6\u673A\u5206\u56DB\u6863\uFF1A\u2460 \u5373\u65F6\u2014\u2014\u6717\u8BFB\u5F15\u64CE / \u97F3\u8272 / \u8BED\u901F / Kokoro \u6A21\u578B\u7CBE\u5EA6\uFF08\u5DF2\u7F13\u5B58\u5219\u5373\u65F6\uFF0C\u5426\u5219\u4E0B\u6B21\u4E0B\u8F7D\uFF09/ \u53E3\u8BED\u5316\u63D0\u793A\u8BCD\uFF08\u5BF9\u540E\u7EED\u56DE\u590D\u751F\u6548\uFF09/ \u6717\u8BFB\u56DE\u590D / \u72B6\u6001\u6761 / \u5B57\u5E55\u6D6E\u5C42 / \u4EA4\u4E92\u6A21\u5F0F / \u81EA\u52A8\u53D1\u9001 / \u5FEB\u6377\u952E / \u6A21\u578B\u955C\u50CF\uFF08\u4E0B\u6B21\u4E0B\u8F7D\u5C1D\u8BD5\u5373\u751F\u6548\uFF09/ \u7EA0\u9519\u4E13\u7528\u6A21\u578B\uFF08provider / \u6A21\u578B / \u63A8\u7406\u5F3A\u5EA6\uFF09\uFF1B\u2461 \u4E0B\u6B21\u8BC6\u522B\u65F6\u2014\u2014\u6D41\u5F0F\u8BC6\u522B\u8BED\u8A00 / \u5B9A\u7A3F\u91CD\u8BD1\uFF08SenseVoice\uFF09/ \u9006\u6587\u672C\u5F52\u4E00\u5316\uFF1B\u2462 \u4E0B\u4E00\u6BB5\u8BDD\u2014\u2014\u9759\u97F3\u5224\u5B9A\u65F6\u957F\uFF08\u65AD\u53E5\u7AEF\u70B9\uFF1B\u53D1\u9001\u7B49\u5F85\u56FA\u5B9A 1.2 \u79D2\u4E0D\u53D7\u5F71\u54CD\uFF09\uFF1B\u2463 \u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u2014\u2014\u6253\u65AD\u7075\u654F\u5EA6 / \u6253\u65AD\u65B9\u5F0F / \u56DE\u58F0\u95E8\u63A7 / \u81EA\u52A8\u6062\u590D / \u5524\u9192\u8BCD / \u5DE5\u5177\u63D0\u793A\u97F3 / \u5B57\u5E55\u5B57\u53F7 / \u5B57\u5E55\u5BBD\u5EA6 / \u77ED\u5E94\u7B54\u8BA9\u4F4D / \u8BA9\u4F4D\u7A97\u53E3 / \u6253\u65AD\u8BED\u97F3\u62A2\u6551 / LLM \u7EA0\u9519 / \u91C7\u96C6\u7AEF\u964D\u566A / \u7A7A\u95F2\u65F6\u957F\u3002\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u624D\u751F\u6548\u7684\u9879\u4F1A\u5217\u5728\u5361\u7247\u9876\u90E8\uFF08\u542B\u5F53\u524D\u751F\u6548\u503C\uFF09\u3002",
  effectivePending: "\u6709 {count} \u9879\u4FEE\u6539\u5C06\u5728\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u65F6\u751F\u6548\uFF1A{items}",
  valueOn: "\u5F00",
  valueOff: "\u5173",
  valueQuoted: "\u300C{value}\u300D",
  effectiveItem: "{label}\uFF08\u5F53\u524D\u751F\u6548 {value}\uFF09",
  effectiveItemSep: "\u3001",
  configUnavailable: "\u914D\u7F6E\u6682\u4E0D\u53EF\u7528",
  // telemetry（P1-5 开发模式延迟埋点状态条：各段耗时标签）
  telUtteranceEnd: "\u8BF4\u5B8C",
  telEndpoint: "\u7AEF\u70B9",
  // 「提交」= 定稿上传发起；「定稿就绪」= 定稿文本可用。两者之间是宿主定稿耗时
  // （SenseVoice 整段重译），故不得都叫「定稿」——2026-11-03 补 final-ready 时改名。
  telSubmitted: "\u63D0\u4EA4",
  telFinalReady: "\u5B9A\u7A3F\u5C31\u7EEA",
  telFirstTokenLabel: "\u9996Token",
  telFirstSentence: "\u9996\u53E5",
  telFirstChunk: "\u9996chunk",
  telFirstPlayed: "\u9996\u97F3",
  // 模型管理（设置面板实时状态/重试）
  modelsTitle: "\u8BED\u97F3\u6A21\u578B",
  modelsDisabled: "\u5DF2\u5173\u95ED\uFF08\u8BBE\u7F6E\u4E2D\u5F00\u542F\uFF09",
  modelStreamingAsr: "\u6D41\u5F0F\u8BC6\u522B",
  modelAsrSourceBuiltin: "\u5185\u7F6E\u6A21\u578B",
  modelAsrSourceCustom: "\u672C\u5730\u81EA\u5B9A\u4E49\u6A21\u578B",
  modelAsrActive: "\u5B9E\u9645\u6765\u6E90",
  modelAsrCustomIdle: "\u5F85\u52A0\u8F7D",
  modelAsrCustomLoading: "\u52A0\u8F7D\u4E2D\u2026",
  modelAsrCustomFailed: "\u4E0D\u53EF\u7528\uFF0C\u8BF7\u68C0\u67E5\u6A21\u578B\u914D\u7F6E",
  modelAsrNoSource: "\u65E0\u53EF\u7528\u6765\u6E90",
  modelVad: "\u7AEF\u70B9 VAD",
  modelSense: "\u5B9A\u7A3F\u91CD\u8BD1",
  modelsReady: "\u5C31\u7EEA",
  modelsDownloading: "{file} {percent}%",
  modelsFail: "\u4E0B\u8F7D\u5931\u8D25\uFF08{sec} \u79D2\u540E\u81EA\u52A8\u91CD\u8BD5\uFF09",
  modelsMissing: "\u672A\u4E0B\u8F7D",
  modelsRetry: "\u4E0B\u8F7D / \u91CD\u8BD5",
  modelsRetrying: "\u91CD\u8BD5\u4E2D\u2026",
  modelsRetryHint: "\u672A\u4E0B\u8F7D\u65F6\u70B9\u51FB\u4E0B\u8F7D\uFF1B\u955C\u50CF\u5207\u6362\u6216\u4E0B\u8F7D\u5931\u8D25\u540E\u70B9\u51FB\u7ACB\u5373\u91CD\u8BD5",
  modelsHint: "\u4E0B\u8F7D/\u8FDB\u5EA6\u5B9E\u65F6\u8DDF\u8FDB\uFF1B\u5931\u8D25\u81EA\u52A8\u9000\u907F 60s \u91CD\u8BD5\u3002\u955C\u50CF\u6E90\u5207\u6362\u540E\u70B9\u300C\u91CD\u8BD5\u4E0B\u8F7D\u300D\u7ACB\u5373\u751F\u6548\uFF1B\u4E5F\u53EF\u7528 npm run prefetch \u9884\u4E0B\u8F7D\u3002",
  modelActionFailed: "\u64CD\u4F5C\u6CA1\u6709\u751F\u6548\uFF1A\u5BBF\u4E3B\u672A\u63A5\u53D7\uFF08\u7A0D\u540E\u91CD\u8BD5\uFF0C\u6216\u67E5\u770B\u5BBF\u4E3B\u65E5\u5FD7\uFF09",
  // 朗读引擎状态（设置面板内联展示）
  engineLoading: "\u52A0\u8F7D\u4E2D\u2026",
  engineReady: "\u5C31\u7EEA",
  engineError: "\u52A0\u8F7D\u5931\u8D25",
  errKokoroNeedsNode: "\u672C\u5730 Kokoro \u65E0\u6CD5\u5728\u5B98\u65B9\u684C\u9762\u7AEF\uFF08Electron\uFF09\u5185\u76F4\u63A5\u8FD0\u884C\uFF1A\u8BF7\u5728\u7CFB\u7EDF PATH \u4E0A\u5B89\u88C5 Node.js \u226518\uFF08\u6216\u8BBE\u73AF\u5883\u53D8\u91CF DSHVM_NODE \u6307\u5411\u5B83\uFF09\uFF0C\u6216\u628A\u6717\u8BFB\u5F15\u64CE\u5207\u6362\u4E3A Edge / \u672C\u5730 VITS\u3002",
  ttsModelsMissing: "\u672C\u5730\u6A21\u578B\u672A\u5C31\u7EEA",
  ttsDownload: "\u4E0B\u8F7D",
  ttsDelete: "\u5220\u9664",
  ttsDownloading: "\u4E0B\u8F7D\u4E2D\u2026",
  ttsDeleting: "\u5220\u9664\u4E2D\u2026",
  ttsDownloadHint: "\u4E0B\u8F7D\u8BE5\u5F15\u64CE\u7684\u672C\u5730\u6A21\u578B\uFF1B\u4E0B\u8F7D\u5B8C\u6210\u540E\u7ACB\u5373\u5C31\u7EEA\uFF0C\u53EF\u8BD5\u542C/\u6717\u8BFB",
  ttsDeleteHint: "\u5220\u9664\u672C\u5730\u6A21\u578B\uFF08\u91CA\u653E\u7A7A\u95F4\uFF1B\u4E0B\u6B21\u4F7F\u7528\u4F1A\u81EA\u52A8\u91CD\u65B0\u4E0B\u8F7D\uFF09",
  dataFlowHint: "\u6570\u636E\u6D41\u5411\uFF1AASR \u8BC6\u522B\uFF08zipformer2+SenseVoice\uFF09\u59CB\u7EC8\u672C\u5730\uFF1BTTS \u6717\u8BFB\u53D6\u51B3\u4E8E\u5F15\u64CE\uFF08edge=\u5FAE\u8F6F\u4E91\u7AEF\uFF0Copenai/mimo=\u7B2C\u4E09\u65B9\u4E91\u7AEF\uFF0Cvits/kokoro=\u672C\u5730\uFF09",
  kokoroModelInt8: "int8\uFF08\u9ED8\u8BA4\uFF09",
  kokoroModelFp32: "fp32\uFF08\u97F3\u8D28\u66F4\u597D\uFF09",
  descKokoroModel: "Kokoro \u6A21\u578B\u7CBE\u5EA6\uFF1Aint8 \u4F53\u79EF\u5C0F/\u52A0\u8F7D\u5FEB\uFF08\u7EAF CPU \u670D\u52A1\u5668\u6216\u4F4E\u5E26\u5BBD\u63A8\u8350\uFF0C\u9ED8\u8BA4\uFF09\uFF1Bfp32 \u97F3\u8D28\u66F4\u597D\u4F46\u7EA6 311MB\u3001\u66F4\u6162\uFF08\u6709\u72EC\u7ACB\u663E\u5361\u6216\u5927\u5185\u5B58\u673A\u5668\u63A8\u8350\uFF09\u3002\u4E24\u6863\u5171\u7528\u540C\u4E00\u5957 103 \u97F3\u8272\uFF0C\u5207\u6362\u5373\u65F6\u751F\u6548\u3002",
  // 设置分组标题
  secRead: "\u6717\u8BFB\u4E0E\u97F3\u8272",
  secInterrupt: "\u6253\u65AD\u4E0E\u9759\u97F3",
  secInteraction: "\u4EA4\u4E92\u4E0E\u8F93\u5165",
  secRecognition: "\u8BC6\u522B\u4E0E\u53E3\u8BED",
  secModel: "\u6A21\u578B\u4E0E\u955C\u50CF",
  telTotal: "\u5408\u8BA1",
  // 字段标题镜像键（*Label 后缀）：设置行标题经 settings-form 的 tr(`${name}Label`) 取值。
  // 批 C 曾与 settings-form 的 FIELD_LABELS 中文双轨并行；整合批已删 FIELD_LABELS，
  // *Label 键现在是行标题唯一真源（R1 M-2：孪生 base 键已删，防双轨漂移复发）。
  senseITNLabel: "\u9006\u6587\u672C\u5F52\u4E00\u5316",
  captionFontSizeLabel: "\u5B57\u5E55\u5B57\u53F7",
  captionMaxWidthLabel: "\u5B57\u5E55\u5BBD\u5EA6",
  backchannelYieldLabel: "\u77ED\u5E94\u7B54\u8BA9\u4F4D",
  // Issue #15 批 1 / ADR-0012：打断语音抢救（行标题键）。
  bargeInSalvageLabel: "\u6253\u65AD\u8BED\u97F3\u62A2\u6551",
  llmCorrectLabel: "LLM \u7EA0\u9519",
  llmCorrectProviderLabel: "\u7EA0\u9519\u6A21\u578B Provider",
  llmCorrectModelLabel: "\u7EA0\u9519\u6A21\u578B",
  llmCorrectReasoningEffortLabel: "\u7EA0\u9519\u63A8\u7406\u5F3A\u5EA6",
  noiseSuppressionLabel: "\u91C7\u96C6\u7AEF\u964D\u566A",
  llmCorrectProviderPlaceholder: "\u4F8B\u5982 provider \u540D\u79F0\uFF08\u7559\u7A7A\u7528\u9ED8\u8BA4\uFF09",
  llmCorrectModelPlaceholder: "\u4F8B\u5982 \u6A21\u578B id\uFF08\u7559\u7A7A\u7528\u9ED8\u8BA4\uFF09",
  llmCorrectReasoningEffortPlaceholder: "\u4F8B\u5982 low / high / max\uFF08\u7559\u7A7A\u7528\u9ED8\u8BA4\uFF09",
  // 让位窗口（行标题键）。
  yieldMsLabel: "\u8BA9\u4F4D\u7A97\u53E3",
  // 批 G 任务 2：空闲预警 + 退出提示文案。
  idleWarn30s: "30 \u79D2\u540E\u81EA\u52A8\u9000\u51FA\uFF08\u8BBE\u7F6E\u91CC\u53EF\u8C03\u7A7A\u95F2\u65F6\u957F\uFF09",
  idleTimeoutQuit: "\u7A7A\u95F2\u8D85\u65F6\u5DF2\u81EA\u52A8\u9000\u51FA\uFF08\u8BBE\u7F6E\u91CC\u53EF\u8C03\u65F6\u957F\uFF09",
  // 批 G 任务 1：Number 校验红框 + clamp 提示。
  numberInvalid: "\u6570\u503C\u975E\u6CD5",
  numberClamped: "\u5DF2\u81EA\u52A8\u8C03\u6574\u4E3A {value}",
  // 批 H 任务 4：autoResume 关 + 切回上次语音会话时的引导提示（5s 后自动清）。
  // 批 7N 重做 2/5：明确「自动恢复」=「自动进入语音模式 + 恢复上次会话」。
  autoResumeHint: "\u300C\u81EA\u52A8\u6062\u590D\u300D= \u5F00\u542F\u540E\u5207\u6362\u56DE\u4E0A\u6B21\u8BED\u97F3\u4F1A\u8BDD\u4F1A\u81EA\u52A8\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u5E76\u6062\u590D\u4E0A\u6B21\u4F1A\u8BDD\uFF1B\u5173\u95ED\u5219\u9700\u624B\u52A8\u6309 Ctrl+Shift+V",
  // —— 国际化补全（字段标题/音色描述词/错误码文案/试听分类）——
  ttsEngineLabel: "\u6717\u8BFB\u5F15\u64CE",
  kokoroModelLabel: "Kokoro \u6A21\u578B\u7CBE\u5EA6",
  voiceLabel: "\u97F3\u8272",
  rateLabel: "\u8BED\u901F",
  interruptLevelLabel: "\u6253\u65AD\u7075\u654F\u5EA6",
  bargeInModeLabel: "\u6253\u65AD\u65B9\u5F0F",
  echoGateDbLabel: "\u56DE\u58F0\u95E8\u63A7",
  modeLabel: "\u4EA4\u4E92\u6A21\u5F0F",
  shortcutLabel: "\u8FDB\u5165 / \u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\uFF08\u5E94\u7528\u5185\uFF09",
  wakeWordLabel: "\u5524\u9192\u8BCD",
  toolBeepLabel: "\u5DE5\u5177\u63D0\u793A\u97F3",
  autoSendLabel: "\u81EA\u52A8\u53D1\u9001",
  autoResumeLabel: "\u81EA\u52A8\u6062\u590D",
  senseVoiceLabel: "\u5B9A\u7A3F\u91CD\u8BD1",
  streamingAsrModelLabel: "\u6D41\u5F0F\u8BC6\u522B\u8BED\u8A00",
  streamingAsrZh: "\u4E2D\u6587",
  streamingAsrEn: "English",
  spokenFormatLabel: "\u53E3\u8BED\u5316\u63D0\u793A\u8BCD",
  silenceMsLabel: "\u9759\u97F3\u505C\u987F",
  idleTimeoutMinutesLabel: "\u7A7A\u95F2\u8D85\u65F6",
  modelHostLabel: "\u6A21\u578B\u955C\u50CF",
  genderFemale: "\u5973",
  genderMale: "\u7537",
  genderNeutral: "\u4E2D\u6027",
  accentMandarin: "\u7B80\u4F53\u4E2D\u6587",
  accentNortheast: "\u4E1C\u5317\u8BDD",
  accentShaanxi: "\u9655\u897F\u8BDD",
  accentCantonese: "\u7CA4\u8BED",
  accentTaiwan: "\u53F0\u6E7E\u8154",
  accentEnglish: "English",
  styleDeep: "\u6DF1\u6C89",
  styleRich: "\u6D51\u539A",
  styleClear: "\u6E05\u4EAE",
  styleMagnetic: "\u78C1\u6027",
  voiceKokoroPopularMale: "\u5E38\u7528\u7537\u58F0",
  voiceKokoroChineseFemale: "\u4E2D\u6587\u5973",
  voiceKokoroMale: "\u7537\u58F0",
  voiceKokoroFemale: "\u5973\u58F0",
  voiceKokoroGeneric: "\u97F3\u8272",
  hostDefault: "\u9ED8\u8BA4\u6E90",
  settingsLoading: "\u6B63\u5728\u52A0\u8F7D\u8BED\u97F3\u8BBE\u7F6E\u2026",
  hostOfficial: "\u5B98\u65B9\u6E90",
  hostMirror: "\u56FD\u5185\u955C\u50CF",
  engineBadgeCloud: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u4E91\u7AEF",
  engineBadgeRemote: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u8D70\u914D\u7F6E\u7684\u670D\u52A1",
  engineBadgeLocal: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u672C\u5730",
  errRateLimited: "\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5",
  errUnknownSession: "\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u5F00\u542F\u8BED\u97F3\u6A21\u5F0F",
  errForbidden: "\u8BF7\u6C42\u88AB\u62D2\u7EDD\uFF08\u4EC5\u9650\u672C\u673A\u8BBF\u95EE\uFF0C\u6216\u6765\u6E90\u4E0D\u7B26\uFF09",
  errBadRequest: "\u8BF7\u6C42\u65E0\u6548",
  errMethodNotAllowed: "\u8BF7\u6C42\u65B9\u6CD5\u4E0D\u88AB\u652F\u6301",
  errEngineNotActive: "\u8BE5\u6717\u8BFB\u5F15\u64CE\u5F53\u524D\u672A\u542F\u7528",
  errModelDownload: "\u6A21\u578B\u4E0B\u8F7D\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC",
  errTooManyStreams: "\u8BED\u97F3\u8FDE\u63A5\u8FC7\u591A\uFF0C\u8BF7\u5173\u95ED\u5176\u5B83\u8BED\u97F3\u9875\u9762\u540E\u91CD\u8BD5",
  errTooLarge: "\u8BF7\u6C42\u5185\u5BB9\u8FC7\u5927",
  errInternal: "\u670D\u52A1\u51FA\u9519\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  previewNetwork: "\u8BD5\u542C\u5931\u8D25\uFF1A\u7F51\u7EDC\u4E0D\u53EF\u8FBE\uFF08Edge \u4E91\u7AEF\u9700\u8BBF\u95EE\u5FAE\u8F6F\u8BED\u97F3\u670D\u52A1\uFF09\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u4EE3\u7406",
  previewEngine: "\u8BD5\u542C\u5931\u8D25\uFF1A\u5F15\u64CE\u672A\u5C31\u7EEA\uFF08\u672C\u5730\u6A21\u578B\u4E0B\u8F7D\u4E2D\u3001\u521D\u59CB\u5316\u5931\u8D25\u6216\u5B50\u8FDB\u7A0B\u5F02\u5E38\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u6216\u5728\u8BBE\u7F6E\u9762\u677F\u67E5\u770B TTS \u72B6\u6001",
  previewText: "\u8BD5\u542C\u5931\u8D25\uFF1A\u5408\u6210\u5F15\u64CE\u4EA7\u51FA\u7A7A\u97F3\u9891\uFF08\u97F3\u8272\u4E0E\u8BED\u79CD\u53EF\u80FD\u4E0D\u5339\u914D\uFF09\uFF0C\u8BF7\u66F4\u6362\u97F3\u8272\u6216\u68C0\u67E5\u8BED\u8A00\u8BBE\u7F6E",
  voiceHintChineseVoice: "\u63D0\u793A\uFF1A\u5F53\u524D\u662F\u4E2D\u6587\u97F3\u8272\uFF1B\u82E5\u4E3B\u8981\u7528\u82F1\u6587\u5BF9\u8BDD\uFF0C\u5EFA\u8BAE\u5728\u5217\u8868\u4E2D\u9009\u62E9\u82F1\u6587\u97F3\u8272\uFF08en-\u2026\uFF09\u3002",
  voiceHintEnglishVoice: "\u63D0\u793A\uFF1A\u5F53\u524D\u662F\u82F1\u6587\u97F3\u8272\uFF0C\u6717\u8BFB\u4E2D\u6587\u56DE\u590D\u6548\u679C\u4E0D\u4F73\uFF1B\u4E2D\u6587\u5BF9\u8BDD\u5EFA\u8BAE\u9009\u62E9\u4E2D\u6587\u97F3\u8272\uFF08zh-\u2026\uFF09\u3002"
};
var en = {
  stateVoiceMode: "Voice Mode",
  ttsNoticeFail: "Read-aloud connection failed: retrying\u2026",
  ttsSkipNotice: "One sentence failed to read and was skipped (resend the message to retry)",
  ttsUnavailableNotice: "Read-aloud keeps failing: cloud TTS is unavailable. Try again later, or switch the read-aloud engine to local VITS / Kokoro in settings",
  replayLastLabel: "Replay last sentence",
  replayTurnLabel: "Replay last reply",
  versionMismatchNotice: "UI and host builds differ (UI {client} / host {host}): host-side fixes only apply after restarting dsh. Refresh the page first; if this persists, restart the host process",
  ttsProbeFail: "Read-aloud self-check failed: the cloud endpoint may have changed, or the network is down. Switch to local/another engine in settings, then run Self-test",
  enterFail: "Failed to enter voice mode",
  disabled: "Voice mode disabled (plugin enabled=false)",
  sendFailKept: "Send failed; text kept in draft",
  draftNotInserted: "Speech could not be inserted. Nothing was sent. Copy the text below or try again.",
  attachmentsChangedDraft: "Speech was inserted into the draft, but attachments changed while speaking, so it was not sent automatically. Review it and send it manually.",
  staleInputDraft: "Speech was inserted into the draft, but the input changed during recognition, so it was not sent automatically. Review it and send it manually.",
  recoveryTailUnresolved: "The interim transcript may still be in the draft and its position could not be verified, so the final was not appended automatically. Clear the interim text first, or copy/discard this final.",
  retryDraft: "Insert into draft",
  copyDraft: "Copy text",
  copyDraftFailed: "Copy failed \u2014 select the text below manually.",
  discardDraft: "Discard transcript",
  micDenied: "Microphone denied: allow mic access for this site",
  micBusy: "Microphone is in use by another program \u2014 close it and retry",
  micUnavailable: "Microphone unavailable",
  recognizing: "Recognizing\u2026",
  // UX-I1 联动态：纠错在途 / 纠错放弃回退 / 附和词忽略 / 语音按钮态文案。
  correctFixing: "Correcting\u2026",
  correctAbandoned: "Original text kept in draft",
  backchannelDropped: "Backchannel ignored, not sent",
  buttonLoading: "Loading\u2026",
  buttonListening: "Listening",
  holdToTalk: "Hold to talk",
  releaseToSend: "Release to send",
  releaseToDraft: "Release to keep draft",
  entering: "Entering\u2026",
  voiceBtn: "Voice",
  ariaActive: "Voice mode active",
  ariaEnter: "Enter voice mode",
  ariaPendingCancelHint: "activate again to cancel",
  titleHold: "Hold-to-talk mode \xB7 hold mic or Ctrl to speak, {release}; Esc cancels, double-Esc exits",
  titleHoldMac: "Hold-to-talk mode \xB7 hold mic or \u2303 Control to speak, {release}; Esc cancels, double-Esc exits",
  titleToggle: "Continuous listening \xB7 hold and release Ctrl while speaking to send now; Esc stops playback, click or double-Esc exits",
  titleToggleMac: "Continuous listening \xB7 hold and release \u2303 Control while speaking to send now; Esc stops playback, click or double-Esc exits",
  titleOnce: "One-shot mode \xB7 speak once to auto-send, exits after the reply finishes reading; click or double-Esc to exit",
  titleOnceDraft: "One-shot mode \xB7 auto-send is off: keeps your draft and exits after speech; click or double-Esc to exit",
  titleEnter: "Enter voice mode",
  titleEnterHold: "Hold to talk: press and hold the mic directly to speak ({release}), or use the shortcut to enter",
  titleShortcutSuffix: " (shortcut: {keys})",
  titleShortcutComposerSuffix: " (shortcut: {keys}; in composer: {composerKeys})",
  loadingModel: "Loading model\u2026",
  listening: "Listening\u2026",
  thinking: "Thinking\u2026",
  barHold: "Hold to talk \xB7 hold the mic button or Ctrl to speak, {release} (Esc cancels)",
  barHoldMac: "Hold to talk \xB7 hold the mic button or \u2303 Control to speak, {release} (Esc cancels)",
  barHolding: "Recording \u2014 {release} (slide up or press Esc to cancel)",
  barOnce: "One-shot \xB7 speak your request; sends on pause and exits after reading",
  barOnceDraft: "One-shot \xB7 auto-send is off: keeps your draft and exits after speech",
  holdNotRecorded: "The microphone was not ready yet \u2014 this hold-to-talk attempt was not recorded. Please try again.",
  barListening: "Voice mode \xB7 listening\u2026",
  wakeWord: "Wake word",
  sayWake: 'Say "{wake}" to start',
  reading: "Reading aloud\u2026",
  readingManual: "Reading aloud \xB7 hold mic or Ctrl to interrupt",
  readingManualMac: "Reading aloud \xB7 hold mic or \u2303 Control to interrupt",
  recognitionFail: "Recognition failed, try again",
  holdTrimmedNotice: "Hold-to-talk exceeded about 48 s: only the last part was recognised (earlier audio was dropped)",
  utteranceTooLong: "That utterance was too long (over the per-utterance limit, about a minute): skipped \u2014 please speak it again in shorter parts",
  interruptedNotice: "Playback interrupted \u2014 go ahead",
  senseDegradedNotice: "Final-pass model failed to load; temporarily using the backup recogniser (accuracy may drop slightly)",
  partialFail: "Live captions temporarily unavailable (recognition channel error, retrying)",
  detectFail: "Break-in detection temporarily unavailable (detect channel error, retrying)",
  asrCustomUnavailable: "Custom local speech model is unavailable \u2014 check its configuration or try again",
  asrCustomSegmentLost: "Custom local speech recognition was interrupted \u2014 this utterance was not sent; please speak again",
  sseReconnect: "State sync disconnected, reconnecting\u2026",
  diagCopy: "Copy diagnostics",
  diagCopied: "Diagnostics copied",
  diagCopyFailed: "Copy failed (clipboard rejected by browser)",
  sessionExpired: "Voice session expired, reconnecting\u2026",
  sessionExpiredFail: "Voice session reconnect failed; please re-enter voice mode",
  modelDownloadFail: "Model download failed ({file}): check network and re-enter voice mode",
  startFail: "Voice mode failed to start: {err}",
  holdDots: "Hold to talk\u2026",
  exit: "Exit",
  micMoreMenu: "Voice quick settings",
  configUnavailableNote: " (settings document not ready; retrying \u2014 the panel will appear when it is).",
  previewNameFirst: "Enter a voice ShortName first",
  previewDisabled: "Voice mode disabled (plugin enabled=false); preview unavailable",
  // 批 G 任务 6：本地 TTS 引擎未下载模型时禁用试听按钮 + 提示。
  previewModelMissing: "Download the local model in Read-aloud engine before previewing.",
  previewModelLoading: "Local model is downloading \u2014 please wait",
  previewPlayFail: "Preview failed: cannot play this voice",
  previewAutoplay: "Autoplay blocked \u2014 click preview again",
  previewCheck: "Preview failed: check network or ShortName",
  previewRateLimited: "Preview too frequent \u2014 wait a few seconds (20/min limit)",
  previewTimeout: "Synthesis timed out: model still loading, retry in a few seconds",
  previewBtnTitle: "Preview voice (current rate)",
  synthesizing: "Synthesizing\u2026",
  preview: "Preview",
  // E1 online presets.
  openaiPresetLabel: "Online preset",
  descOpenaiPreset: "Pick a preset to auto-fill base URL and model (usually just enter the API key); choose Custom to enter your own URL/model, or Follow config file to use profile openaiTts values. Click Test read-aloud to test inline",
  presetCustom: "Follow the config file",
  presetCustomCustom: "Custom (manual entry)",
  presetCustomHint: "With this selected, configure any OpenAI-compatible service in the Endpoint / Model / API key fields",
  openaiAdvancedShow: "Advanced \xB7 Endpoint / model / fallback API key",
  openaiAdvancedHide: "Hide advanced overrides",
  voiceServerDefaultOption: "Server default voice",
  presetCosy: "SiliconFlow \xB7 CosyVoice2",
  presetFish: "SiliconFlow \xB7 Fish Speech 1.5",
  presetDafeiyu: "DaFeiYu TTS \xB7 Drama 3 Chinese Expressive",
  presetCosyNote: "About $7.15 per million UTF-8 bytes, ~150ms; text goes to api.siliconflow.cn",
  presetFishNote: "If fish-speech-1.5 is retired, switch to CosyVoice2 or override the model in Advanced and choose a matching voice. Text goes to api.siliconflow.cn at about $15 per million UTF-8 bytes.",
  presetDafeiyuNote: "Billed by subscription audio hours; supports official/cloned voices and bracketed Chinese emotion tags; text goes to tts.licoai.tech",
  presetOpenrouter: "OpenRouter \xB7 OpenAI TTS",
  presetOpenrouterNote: "OpenRouter delisted openai/gpt-4o-mini-tts-2025-12-15. In Advanced, enter an available model such as minimax/speech-2.8-turbo or qwen/qwen3-tts-1.7b, then select a matching voice. Text goes to openrouter.ai at model rates. Disclose AI-generated speech.",
  presetOpenaiOfficial: "OpenAI official \xB7 gpt-4o-mini-tts",
  presetOpenaiOfficialNote: "OpenAI retires gpt-4o-mini-tts, tts-1 and tts-1-hd on 2027-01-06. The Realtime API is incompatible with /v1/audio/speech. Switch to SiliconFlow, Xiaomi MiMo, another OpenRouter model or a local engine. Text goes to api.openai.com at OpenAI rates. Disclose AI-generated speech.",
  presetGroqNote: "Orpheus replaces the retired PlayAI model. WAV only. Keep each sentence to 200 characters or fewer. Text goes to api.groq.com at Groq rates.",
  presetSelfKokoro: "Self-hosted \xB7 Kokoro-FastAPI",
  presetSelfKokoroNote: "Local server (default 127.0.0.1:8880); no per-call fee; text stays on your network. You must deploy it first",
  presetSelfVllm: "Self-hosted \xB7 vLLM-Omni",
  presetSelfVllmNote: "Local server (default 127.0.0.1:8000); no per-call fee; text stays on your network. You must deploy it first",
  presetKeyNote: "After picking one, fill the API Key field (the profile openaiTts.apiKey/apiKeys still work). The key stays on the host and is never sent back to the browser",
  presetKeySaved: "Saved (panel)",
  presetKeyFromConfig: "Configured (profile)",
  presetKeyMissing: "No key",
  presetDataMissing: "Preset data not loaded (host /presets unavailable): restart the host or reload the page",
  presetReload: "Reload presets",
  // 2026-11-19: online TTS is configurable from the settings card (URL/model/key), no profile YAML edit needed.
  openaiBaseUrlLabel: "Endpoint (base URL)",
  descOpenaiBaseUrl: "OpenAI-compatible endpoint, usually ending in /v1 (the plugin appends /audio/speech). Empty = use the preset or the profile openaiTts.baseUrl",
  openaiModelLabel: "Model",
  descOpenaiModel: "TTS model on that endpoint, e.g. gpt-4o-mini-tts or FunAudioLLM/CosyVoice2-0.5B. Empty = use the preset or the profile",
  openaiApiKeyLabel: "API key",
  descOpenaiApiKey: "The key stays on the host (0600 settings file); it is never sent back to the browser and never logged. Empty = use the profile openaiTts.apiKeys[preset]/apiKey; a value here overrides it",
  openaiApiKeysLabel: "Per-preset keys (follow the preset)",
  descOpenaiApiKeys: "One key per online preset: whichever preset is selected uses its own key. Empty entries fall back to the global key, then the profile. Host-side only",
  mimoApiKeyLabel: "MiMo API key",
  descMimoApiKey: "Xiaomi MiMo key (sent as the api-key header, not Bearer). Host-side only; empty = use the profile mimoTts.apiKey",
  secretSaved: "Saved",
  secretFromConfig: "Configured (config file)",
  secretSaveFailed: "Save failed: the host did not accept it (check for policy restrictions)",
  secretKeep: "Saved (leave empty to keep)",
  secretClear: "Clear",
  secretClearing: "Clearing\u2026",
  secretHintBrowser: "Typed values go straight to the local host and are stored with 0600; never written to chat or logs",
  secretPlaceholderEmpty: "Paste the key (after saving only Saved is shown)",
  secretCleared: "Cleared",
  secretClearedConfigRemains: "Removed the key from settings; the config file (openaiTts/mimoTts) still has one and will keep using it",
  // P1-4 dictation-only preset.
  // P1-3 correction wordlist.
  replTitle: "Correction wordlist",
  replFromPh: "Misheard spellings, comma-separated",
  replToPh: "Wanted spelling",
  replAdd: "Add",
  replDelete: "Del",
  replEmpty: "No rules yet",
  replHits: "hits",
  replExport: "Export",
  replImport: "Import",
  replInvalid: "Invalid rule: non-empty from and to, comma-separate multiple spellings",
  replBadFile: "File is not a valid wordlist JSON (array [{from[], to}], max 200 rules)",
  replUnreadable: "The stored wordlist is unreadable or over the limit; editing is disabled to avoid overwriting it. Export a backup first, then import a new wordlist",
  replSaveFail: "Save failed (nothing was written); rules unchanged. Check whether the plugin is disabled or the settings store is read-only",
  replTooLarge: "Wordlist is too large (over ~12KB): reduce the number of rules or shorten the spellings",
  // P1-1 self-test: separate synthesis / playback verdicts.
  selftestTitle: "Test read-aloud",
  selftestHint: "Synthesize and play once: it speaks on success, and points to the engine, key or network on failure",
  selftestRun: "Test read-aloud",
  selftestRunning: "Testing\u2026",
  selftestSynth: "Synthesis",
  selftestPlay: "Playback",
  selftestOk: "OK",
  selftestFail: "Failed",
  selftestCheck: "Self-test failed: check network, engine status, or voice name",
  selftestTimeout: "Synthesis timed out: model still loading, retry self-test in a few seconds",
  selftestAutoplay: "Browser blocked autoplay \u2014 run self-test again",
  selftestRateLimited: "Preview requests are rate limited (20/min shared with Preview): wait a few seconds and run self-test again",
  selftestDisabled: "Voice mode is disabled (plugin enabled=false), so the self-test cannot run",
  switchToLocalTts: "Switch to local Kokoro (first use downloads ~109MB, then works offline)",
  custom: "Custom",
  voicePrev: "Previous voice",
  voiceNext: "Next voice",
  descVoice: "Edge cloud voices (auto-loads all Microsoft voices; common Chinese voices pinned on top; \u25C0\u25B6 or dropdown; custom ShortName allowed)",
  descVoiceLocal: "Local voice (vits, all 5 speakers listed; dropdown or \u25C0\u25B6; no custom needed)",
  descTtsEngine: "Local VITS (Chinese only) / Local Kokoro (Chinese + English) / Edge cloud (most natural, text sent to Microsoft) / OpenAI-compatible server (self-hosted or hosted, text sent to the configured URL) / Xiaomi MiMo (TTS series free for a limited time, text sent to Xiaomi)",
  engineVits: "Local VITS",
  engineKokoro: "Local Kokoro",
  engineEdge: "Edge cloud",
  engineOpenai: "OpenAI-compatible",
  engineMimo: "Xiaomi MiMo",
  descVoiceOpenai: "Pick the online preset first, then pick a voice from its list; for a custom endpoint, empty means the server default voice. A typed value overrides the list",
  descVoiceMimo: "MiMo preset voice id (empty = mimoTts.voice from the config, default mimo_default). Presets: mimo_default, Mia, Chloe, Milo, Dean, plus four Chinese-named voices (Bingtang/Moli/Suda/Baihua) \u2014 enter them by their native Chinese names as listed on the MiMo docs",
  engineRemoteDown: "server unavailable",
  errMimoKeyMissing: "MiMo API key is not configured: enter it in this settings card or set mimoTts.apiKey in the profile",
  engineUnavailableShort: "Unavailable",
  errOpenaiConfigMissing: "Select a provider in Online preset and enter its API key, or choose Custom and enter the endpoint and model.",
  engineMissingKey: "API key missing",
  rowInfo: "Details",
  voiceDefaultOption: "Default ({name})",
  voiceCurrentOption: "Current ({name})",
  segInput: "Voice input",
  segReadAloud: "Read aloud",
  segDisplay: "Display & interaction",
  segAdvanced: "Advanced",
  segListLabel: "Settings sections",
  segTuning: "Tuning & troubleshooting",
  segReplacements: "Corrections",
  errApiKeyMissingHint: "Read-aloud requires an API key: enter the key and click Test read-aloud, or switch to a local engine",
  ttsKeyMissingNotice: "Online read-aloud has no API key: recognition and captions work, but speech will fail. Fill the key under Settings \u2192 Voice mode, or switch to Edge / local VITS / Kokoro",
  ttsProbeAuthFail: "The service rejected read-aloud (usually a missing or invalid API key): fill or update the key under Settings \u2192 Voice mode, or switch to a local engine",
  previewAuth: "The server rejected authentication: API key missing or invalid",
  errRemoteTts: "The TTS server is unreachable, failing or too slow; the local fallback reads aloud meanwhile if one is configured",
  descVoiceKokoro: "Kokoro zh-en voices (103; \u25C0\u25B6 to cycle; 48-51 named Chinese, others numbered with measured gender; mixed zh-en supported)",
  descRate: "Speech rate (0.5 slow \u2013 2.0 fast, 1.1 default; more compact replies)",
  descInterrupt: "Interrupt sensitivity (0 high \u22480.3 s confirm / 1 medium \u22480.2 s / 2 low \u22480.1 s, most responsive); lower = higher barrier = harder to interrupt",
  descBargeIn: "Barge-in mode (detect: auto-probe native echo cancellation and switch playback to hold-to-interrupt when inactive \u2014 default; auto: force interrupt by speaking \u2014 headphones/quiet; manual: recommended for speakers \u2014 speak directly or say the wake word when idle, and hold mic/Ctrl to interrupt while the agent is playing so speaker echo never self-interrupts)",
  bargeInDetect: "Auto-detect",
  bargeInAuto: "Auto",
  bargeInManual: "Manual",
  descEchoGate: "Echo gate threshold (dB, default 6): auto barge-in requires the residual to exceed the echo floor by this value. With the native browser AEC active, this gate is idle; it kicks in as a fallback in Safari or environments without native AEC (e.g. some headphones). Raise (8-10) if speaker echo still interrupts, lower (3-4) if hard to interrupt",
  descShortcut: "Shortcut to enter/exit voice mode (e.g. Ctrl+Shift+V; empty disables it, mic button only; avoid browser-reserved combos like Ctrl+W/N/T)",
  vadDetected: "VAD speech",
  aecOff: "Native AEC off",
  aecOffHint: "Native echo cancellation is not active (speaker echo may self-interrupt); use headphones or Manual barge-in",
  // 批 7O（ADR-0006）：detect 模式第一级探测降级提示（英文）。
  bargeInDetectFallback: "Native echo cancellation is off: speak directly when idle, hold to interrupt playback",
  // R1 收尾（fix-client 直连 tk() 调用）：连续 3 次回声拒断的解释出口 + 快捷键非法停用提示。
  echoRejectHint: "Strong echo detected \u2014 barge-in is limited by echo protection. Use headphones or switch to manual barge-in",
  shortcutInvalid: "Invalid shortcut, disabled. Fix it in settings (e.g. Ctrl+Shift+V); leave empty to use the mic button only",
  descComposerShortcut: "Shortcut to toggle voice mode while the composer has focus (default Alt/Option+Enter)",
  composerShortcutLabel: "Enter / exit voice mode (in composer)",
  shortcutRecord: "Record",
  shortcutRecording: "Press a key combo\u2026",
  shortcutCancel: "Cancel",
  shortcutNeedModifier: "At least one modifier is required",
  shortcutUnsupportedKey: "Only letters, digits, Enter, Space and Tab are supported",
  shortcutPlaceholder: "Click Record, then press a combo",
  shortcutReset: "Reset shortcuts",
  shortcutNote: "Alt/Option+Enter toggles inside the composer; Cmd / Ctrl / Alt / Shift combos are supported; leaving it empty means mic button only. While recording, Backspace clears and Esc cancels; avoid browser-reserved combos (Cmd+W / T / N / L). Changes apply immediately.",
  secShortcut: "Shortcut",
  elapsedHint: "Current voice session duration",
  botLevelsHint: "AI playback level (blue bar = TTS playback, green bar = microphone)",
  interruptConfirm: "interrupt confirm",
  sev0: "0 high",
  sev1: "1 medium",
  sev2: "2 low",
  // 数值单位（设置卡片「当前生效值」用：中文汉字单位、英文国际缩写，避免「1500 ms」直出）
  unitMs: "ms",
  unitMin: "min",
  unitDb: "dB",
  descSilence: "Silence pause before a sentence is committed (default 1500 ms; at least 250 ms of speech required, guards against noise triggers)",
  descIdle: "Auto-exit voice mode after idle minutes (default 5; a 30-second countdown warning appears before exit)",
  descModelHost: "ASR model download source (official source / mirror, or any custom URL)",
  descAutoSend: "Send after a pause or when you release push-to-talk. Turn off to keep a draft. In continuous mode, hold Ctrl while speaking to send immediately.",
  // 批 7N 重做 5/5：clarify that toggling takes effect on next session entry (not the current one).
  descAutoResume: "Auto-resume voice mode when switching back to the last voice session (default off; takes effect on next session entry \u2014 auto-enters voice mode and restores the last session; when disabled, you must press Ctrl+Shift+V to re-enter)",
  descSpokenFormat: "Inject spoken-format prompt into voice replies (colloquial, short sentences, no Markdown; default on, live)",
  descSenseVoice: "Recognition mode: on = accurate mode (SenseVoice finalization with punctuation + ITN; long utterances may take seconds on CPU); off = fast mode (streaming result finalized directly, skips the 228 MB re-transcription model, slightly less accurate). If you turn this off and speak English, set Streaming recognition language to English first; otherwise English speech is finalized by the Chinese streaming model",
  descStreamingAsrModel: "Recognition language for live captions, wake word and short-reply yielding. Chinese (default) / English (~71 MB; downloads automatically on the first English recognition if missing; captions refresh about every 1.3 s). Streaming stage only: SenseVoice finalization still auto-detects language; with SenseVoice off, the final also uses this model. For mixed Chinese/English speech, choose your main language; applies on the next recognition after the English model is ready (switches after the current utterance finishes).",
  recognizingSec: "Recognizing\u2026 {sec}s",
  descToolBeep: "Tool-call beep (default off): beep when the agent is thinking/calling tools; keep off if it annoys you",
  descSenseITN: "SenseVoice number/date/format normalization (default on; turn off to keep raw spoken form)",
  descCaptionFontSize: "Caption font size (Small 12 / Standard 14 / Large 18 / X-Large 24 px; default Small matches current behavior)",
  descCaptionMaxWidth: "Caption width (50vw / 70vw / 90vw; default 70vw; capped at 30vh height so multi-line 24px never overlaps the input box)",
  captionSizeS: "S",
  captionSizeM: "M",
  captionSizeL: "L",
  captionSizeXL: "XL",
  captionWidth50: "Narrow",
  captionWidth70: "Medium",
  captionWidth90: "Wide",
  skipReading: "Skip this sentence",
  captionHistoryOpen: "History ({count})",
  captionHistoryHide: "Collapse",
  captionDismiss: "Close captions",
  tabSwitchFlushedNotice: "Speech before tab switch was finalized into draft",
  sessionSwitchFlushedNotice: "Speech from previous session saved; restores to draft on return",
  ttsRetryingNotice: "Retrying read-aloud ({attempt}/{max})\u2026",
  tabPreemptedNotice: "Voice mode was taken over by another tab",
  firstUseToggle: "Speak directly \u2014 pauses commit and send; speak or hold the mic to interrupt replies",
  firstUseHold: "Hold the mic button or Ctrl to speak, {release}; press Esc or slide up to cancel",
  firstUseHoldMac: "Hold the mic button or \u2303 Control (Ctrl, not \u2318 Command) to speak, {release}; Esc cancels",
  firstUseOnce: "Speak one request \u2014 it sends after a pause and exits once the reply finishes reading",
  firstUseOnceDraft: "Speak one request \u2014 it keeps your draft and exits after speech (auto-send is off)",
  firstUseWake: 'Say the wake word "{wake}" to start speaking (or say it together with your request)',
  modeInlineToggle: "Speak directly after entering \u2014 pauses auto-send; hold and release Ctrl while speaking to send now",
  modeInlineToggleMac: "Speak directly after entering \u2014 pauses auto-send; hold and release \u2303 Control while speaking to send now",
  modeInlineHold: "Hold the mic directly from idle, or enter voice mode and hold Ctrl to speak, {release}, Esc to cancel",
  modeInlineHoldMac: "Hold the mic directly from idle, or enter voice mode and hold \u2303 Control (not \u2318 Command) to speak, {release}, Esc to cancel",
  modeInlineOnce: "Speak one request to auto-send; exits voice mode automatically once the reply finishes reading",
  bargeInInlineDetect: "Probes native echo cancellation: speak to interrupt when active; switches to hold-to-interrupt on open speakers",
  bargeInInlineAuto: "Speak directly to interrupt playback (recommended with headphones or in quiet rooms)",
  bargeInInlineManual: "Best for speakers: speak normally when idle; hold mic or Ctrl during playback to interrupt without echo false triggers",
  bargeInInlineManualMac: "Best for speakers: speak normally when idle; hold mic or \u2303 Control during playback to interrupt without echo false triggers",
  shortcutBuiltInNote: "Built-in keys: hold Ctrl to speak in Hold-to-talk ({release}); hold and release Ctrl in Continuous mode to send now; Esc stops playback/cancels, double-Esc exits.",
  shortcutBuiltInNoteMac: "Built-in keys (Mac): hold \u2303 Control (not \u2318 Command) to speak in Hold-to-talk ({release}); hold and release \u2303 Control in Continuous mode to send now; Esc stops/cancels, double-Esc exits.",
  descBackchannelYield: 'When the user says a short answer like "mm-hmm/right" while the agent is reading aloud, yield automatically (skip the current TTS sentence + drop frames for 1.5s; if the user really wants to speak, the existing hardBreak takes over; off = no yielding, behavior matches before this change). Only triggers in hold-to-talk mode: in continuous-listening mode speech is not recognized during playback (speaking is treated as an interrupt)',
  // Issue #15 batch 1 / ADR-0012: barge-in speech salvage.
  descBargeInSalvage: "When you speak to interrupt while the agent is reading aloud, keep what you said from speech onset to break confirmation and merge it into recognition (fixes swallowed break-in speech; off = discard pre-break audio; recommended off only on speakers without echo cancellation)",
  descAsrReplacements: 'User correction wordlist (JSON array [{from:["misheard"],to:"wanted"}], rewritten after transcription; add/remove and import/export in the settings card. The number after each rule is its hit count since the last apply)',
  descLlmCorrect: "Before sending, run one LLM pass over the whole transcribed text (typos/homophones/punctuation only, meaning preserved; uses the host default model unless a dedicated correction model is set below \u2014 otherwise the original text is sent as-is). On = one extra correction round trip per message: usually under 1 second, at most ~10 seconds; at most 10 times per minute \u2014 when voice mode is off or the limit is hit, the original text is sent. Failed or abnormal output also falls back to the original text",
  descLlmCorrectProvider: "Provider dedicated to llmCorrect (used only when both provider and model are filled; leave both empty to use the host default model). Does not change the main conversation model",
  descLlmCorrectModel: "Model id dedicated to llmCorrect (used only with a provider; a fast lightweight model shortens the pre-send wait)",
  descLlmCorrectReasoningEffort: "Optional reasoning effort for correction (provider-defined, e.g. low/medium/high/max; empty uses the model default; also applies when set alone)",
  descNoiseSuppression: "Request browser noise suppression (getUserMedia noiseSuppression) when entering voice mode (on by default; real-device data shows an order-of-magnitude lower noise floor). It changes the capture chain linear echo path; turn it off if you use speakers or custom AEC and see self-interrupts/echo. Applies on the next voice-mode entry",
  descYieldMs: "How long (ms) to drop frames after a yield trigger (500-3000, default 1500; within the window the existing hardBreak takes over if the user really wants to speak; auto-resume after the window expires). Hold-to-talk mode only, during playback",
  descMode: "Interaction mode (toggle: continuous listen + auto-send / hold: press to talk / once: one utterance, then exit after the reply is read aloud)",
  modeToggle: "Continuous listening",
  modeHold: "Hold to talk",
  modeOnce: "One-shot",
  stopReading: "Stop reading",
  readAloudLabel: "Read replies",
  readAloudVoice: "Voice mode",
  readAloudAlways: "Always",
  readAloudOff: "Off",
  descReadAloud: "Voice mode = read replies only in voice mode (default); Always = read every reply in the current session, typed ones included; Off = never read aloud",
  showCaptionsLabel: "Caption overlay",
  descShowCaptions: "Show a floating caption of the current sentence while reading aloud",
  showStatusBarLabel: "Status bar",
  descShowStatusBar: "Show the voice status bar above the composer (waveform, transcript, timer, notices, exit); when off, state shows only on the mic button",
  descWakeWord: 'Wake word (default off; e.g. "Hey D"): recognition starts only after you say it, to avoid accidental triggers. You may say it together with your command ("Hey D, check the weather" \u2014 the wake word is stripped and never sent); it must be repeated after each utterance split or barge-in; inactive in hold-to-talk mode (in manual barge-in or when detect falls back to manual, the wake word still works when idle while playback requires holding mic/Ctrl to interrupt). Fault-tolerant matching (homophones / leading fillers); 3-4 characters recommended; not a dedicated KWS engine \u2014 noisy environments may delay or falsely trigger',
  wakePlaceholder: "e.g. Hey D",
  settingsCardDesc: "Local recognition, sentence-by-sentence read-aloud, and barge-in; four settings sections, saved automatically.",
  settingsEffectiveNote: "When settings apply, in four tiers: \u2460 immediately \u2014 engine / voice / rate / Kokoro model precision (immediate when cached, else next download) / spoken format (applies to later replies) / read replies / status bar / caption overlay / interaction mode / auto-send / shortcuts / model mirror (next download attempt) / dedicated correction model (provider / model / reasoning effort); \u2461 next recognition \u2014 streaming recognition language / finalization re-transcription (SenseVoice) / ITN; \u2462 next utterance \u2014 silence threshold (endpoint; the send wait stays a fixed 1.2s); \u2463 next time you enter voice mode \u2014 interrupt sensitivity / barge-in mode / echo gate / auto-resume / wake word / tool beep / caption font / caption width / backchannel yielding / yield window / barge-in salvage / LLM correction / capture noise suppression / idle timeout. Items that take effect next time you enter voice mode are listed at the top of this card with their current effective values.",
  effectivePending: "{count} change(s) will apply next time you enter voice mode: {items}",
  valueOn: "On",
  valueOff: "Off",
  valueQuoted: '"{value}"',
  effectiveItem: "{label} (currently effective: {value})",
  effectiveItemSep: ", ",
  configUnavailable: "Configuration unavailable",
  telUtteranceEnd: "end",
  telEndpoint: "endpoint",
  telSubmitted: "submit",
  telFinalReady: "final ready",
  telFirstTokenLabel: "1st token",
  telFirstSentence: "1st sentence",
  telFirstChunk: "1st chunk",
  telFirstPlayed: "1st audio",
  modelsTitle: "Voice models",
  modelsDisabled: "off (enable in settings)",
  modelStreamingAsr: "Streaming ASR",
  modelAsrSourceBuiltin: "Built-in model",
  modelAsrSourceCustom: "Custom local model",
  modelAsrActive: "Active source",
  modelAsrCustomIdle: "Idle",
  modelAsrCustomLoading: "Loading\u2026",
  modelAsrCustomFailed: "Unavailable \u2014 check the model configuration",
  modelAsrNoSource: "No available source",
  modelVad: "Endpoint VAD",
  modelSense: "Finalize",
  modelsReady: "Ready",
  modelsDownloading: "{file} {percent}%",
  modelsFail: "Download failed (auto-retry in {sec}s)",
  modelsMissing: "not downloaded",
  modelsRetry: "Download / Retry",
  modelsRetrying: "Retrying\u2026",
  modelsRetryHint: "Click to download when missing, or retry after switching mirror or a failure",
  modelsHint: "Live download state; failures auto-backoff 60s. After switching the mirror, click Retry to take effect immediately; npm run prefetch pre-downloads.",
  modelActionFailed: "Action did not take effect: the host rejected it (retry later or check host logs)",
  engineLoading: "loading\u2026",
  engineReady: "ready",
  engineError: "failed",
  errKokoroNeedsNode: "Local Kokoro cannot run directly inside the official desktop app (Electron): install Node.js >= 18 on PATH (or set DSHVM_NODE to its path), or switch the read-aloud engine to Edge / local VITS.",
  ttsModelsMissing: "local models missing",
  ttsDownload: "Download",
  ttsDelete: "Delete",
  ttsDownloading: "Downloading\u2026",
  ttsDeleting: "Deleting\u2026",
  ttsDownloadHint: "Download this engine's local model; becomes ready immediately after",
  dataFlowHint: "Data flow: ASR recognition (zipformer2+SenseVoice) is always local; TTS playback depends on engine (edge=Microsoft cloud, openai/mimo=third-party cloud, vits/kokoro=local)",
  ttsDeleteHint: "Delete local models (frees space; auto re-downloads on next use)",
  kokoroModelInt8: "int8 (default)",
  kokoroModelFp32: "fp32 (better quality)",
  descKokoroModel: "Kokoro model precision: int8 is smaller/faster (CPU server or low bandwidth; default); fp32 sounds better but ~311MB and slower (GPU or large memory). Both share the same 103 voices; switches live.",
  secRead: "Reading & voice",
  secInterrupt: "Interrupt & silence",
  secInteraction: "Interaction",
  secRecognition: "Recognition & speech",
  secModel: "Model & mirror",
  telTotal: "total",
  // 字段标题（Row 标题）：settings-form 经 tr(`${name}Label`) 取值，zh/en 均为正式文案。
  senseITNLabel: "Inverse text normalization",
  captionFontSizeLabel: "Caption size",
  captionMaxWidthLabel: "Caption width",
  backchannelYieldLabel: "Short-reply yielding",
  // Issue #15 batch 1 / ADR-0012: barge-in speech salvage (row title key).
  bargeInSalvageLabel: "Barge-in speech salvage",
  llmCorrectLabel: "LLM correction",
  llmCorrectProviderLabel: "Correction model provider",
  llmCorrectModelLabel: "Correction model",
  llmCorrectReasoningEffortLabel: "Correction reasoning effort",
  noiseSuppressionLabel: "Capture noise suppression",
  llmCorrectProviderPlaceholder: "e.g. provider-name (empty = default)",
  llmCorrectModelPlaceholder: "e.g. model-id (empty = default)",
  llmCorrectReasoningEffortPlaceholder: "e.g. low / high / max (empty = default)",
  // Yield window (row title key).
  yieldMsLabel: "Yield window",
  // 批 G 任务 2：空闲预警 + 退出提示文案。
  idleWarn30s: "Auto-exit in 30 seconds (adjustable in settings)",
  idleTimeoutQuit: "Idle timeout \u2014 voice mode auto-exited (adjustable in settings)",
  // 批 G 任务 1：Number 校验红框 + clamp 提示。
  numberInvalid: "Invalid number",
  numberClamped: "Auto-clamped to {value}",
  // 批 H 任务 4：autoResume 关 + 切回上次语音会话时的引导提示（5s 后自动清）。
  // 批 7N 重做 2/5：明确「自动恢复」=「自动进入语音模式 + 恢复上次会话」。
  autoResumeHint: '"Auto-resume" = when enabled, switching back to your last voice session auto-enters voice mode and restores the session; when disabled, press Ctrl+Shift+V to re-enter',
  // —— i18n completion (field labels / voice descriptors / error-code copy / preview categories) ——
  ttsEngineLabel: "Read-aloud engine",
  kokoroModelLabel: "Kokoro model precision",
  voiceLabel: "Voice",
  rateLabel: "Speed",
  interruptLevelLabel: "Interrupt sensitivity",
  bargeInModeLabel: "Interrupt mode",
  echoGateDbLabel: "Echo gate",
  modeLabel: "Interaction mode",
  shortcutLabel: "Enter / exit voice mode (app-wide)",
  wakeWordLabel: "Wake word",
  toolBeepLabel: "Tool-call beep",
  autoSendLabel: "Auto-send",
  autoResumeLabel: "Auto-resume",
  senseVoiceLabel: "Re-transcribe on finalize",
  streamingAsrModelLabel: "Streaming recognition language",
  streamingAsrZh: "Chinese",
  streamingAsrEn: "English",
  spokenFormatLabel: "Spoken-style prompt",
  silenceMsLabel: "Silence pause",
  idleTimeoutMinutesLabel: "Idle timeout",
  modelHostLabel: "Model mirror",
  genderFemale: "Female",
  genderMale: "Male",
  genderNeutral: "Neutral",
  accentMandarin: "Mandarin",
  accentNortheast: "Northeastern",
  accentShaanxi: "Shaanxi",
  accentCantonese: "Cantonese",
  accentTaiwan: "Taiwanese Mandarin",
  accentEnglish: "English",
  styleDeep: "Deep",
  styleRich: "Rich",
  styleClear: "Clear",
  styleMagnetic: "Magnetic",
  voiceKokoroPopularMale: "Popular male",
  voiceKokoroChineseFemale: "Chinese female",
  voiceKokoroMale: "Male",
  voiceKokoroFemale: "Female",
  voiceKokoroGeneric: "Voice",
  hostDefault: "Default source",
  settingsLoading: "Loading voice settings\u2026",
  hostOfficial: "Official",
  hostMirror: "Mirror (CN)",
  engineBadgeCloud: "ASR local \xB7 TTS cloud",
  engineBadgeRemote: "ASR local \xB7 TTS on your configured server",
  engineBadgeLocal: "ASR local \xB7 TTS local",
  errRateLimited: "Too many requests \u2014 try again shortly",
  errUnknownSession: "Voice session expired \u2014 re-enter voice mode",
  errForbidden: "Request denied (local access only, or origin mismatch)",
  errBadRequest: "Invalid request",
  errMethodNotAllowed: "Request method not allowed",
  errEngineNotActive: "That read-aloud engine is not active",
  errModelDownload: "Model download failed \u2014 check your network",
  errTooManyStreams: "Too many voice connections \u2014 close other voice tabs and retry",
  errTooLarge: "Request too large",
  errInternal: "Server error \u2014 please retry shortly",
  previewNetwork: "Preview failed: network unreachable (Edge cloud needs the Microsoft speech service) \u2014 check your network or proxy",
  previewEngine: "Preview failed: engine not ready (local model downloading, init failed, or worker crashed) \u2014 retry later or check TTS status in settings",
  previewText: "Preview failed: the engine produced empty audio (voice and language may not match) \u2014 pick another voice",
  voiceHintChineseVoice: "Note: this is a Chinese voice. For English replies, pick an English voice (en-\u2026) from the list.",
  voiceHintEnglishVoice: "Note: this is an English voice and reads Chinese replies poorly. For Chinese conversations, pick a Chinese voice (zh-\u2026)."
};
var htmlLangIsZh = () => /^zh\b/i.test(
  typeof document !== "undefined" && document.documentElement.lang || (typeof navigator !== "undefined" ? navigator.language : "") || ""
);
var translateLocal = (key, isZh) => {
  const dict = isZh ? zh : en;
  const enDict = en;
  return (Object.hasOwn(dict, key) ? dict[key] : void 0) ?? (Object.hasOwn(enDict, key) ? enDict[key] : void 0) ?? key;
};

// src/i18n.ts
var LOCALE_NAMESPACE = "voice-mode";
var service = null;
var translate = null;
function bindLocale(locale) {
  service = null;
  translate = null;
  const l = locale;
  if (!l || typeof l.register !== "function" || typeof l.bind !== "function") return () => void 0;
  const disposers = [];
  try {
    disposers.push(l.register(LOCALE_NAMESPACE, "zh", zh));
    disposers.push(l.register(LOCALE_NAMESPACE, "en", en));
    translate = l.bind(LOCALE_NAMESPACE);
    service = l;
  } catch {
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    service = null;
    translate = null;
    return () => void 0;
  }
  return () => {
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    if (service === l) {
      service = null;
      translate = null;
    }
  };
}
function activeLocale() {
  try {
    const a = service?.getSnapshot?.().active ?? service?.getLocale?.().active;
    if (a) return a;
  } catch {
  }
  return htmlLangIsZh() ? "zh" : "en";
}
function lang() {
  return /^zh\b/i.test(activeLocale()) ? "zh" : "en";
}
var interpolate = (template, params) => params ? template.replace(/\{(\w+)\}/g, (m, name2) => Object.hasOwn(params, name2) ? String(params[name2]) : m) : template;
function t(key, params) {
  if (translate) {
    try {
      const v = translate(key, params);
      if (v && v !== key) return v;
    } catch {
    }
  }
  return interpolate(translateLocal(key, lang() === "zh"), params);
}
var noop = () => void 0;
var subscribe = (cb) => {
  try {
    return service?.subscribe?.(cb) ?? noop;
  } catch {
    return noop;
  }
};
function useLang() {
  return (0, import_react.useSyncExternalStore)(subscribe, activeLocale, activeLocale);
}

// src/error-text.ts
function errorText(body, fallback) {
  const code = body && typeof body === "object" ? body.code : void 0;
  return t(isHostErrorCode(code) ? ERROR_I18N_KEY[code] : fallback);
}

// src/steer-submit.ts
function shouldSteerSubmit(running, draft) {
  return running === true && !draft.trim().startsWith("/");
}
async function trySteerSubmit(session, text) {
  if (typeof session?.prompt !== "function") return false;
  try {
    const r = await session.prompt([{ type: "text", text }], "steer");
    return !(r && r.ok === false);
  } catch (e) {
    throw e;
  }
}

// src/draft-compose.ts
function composeDraft(current, tail, addition) {
  const cur = String(current ?? "");
  const t3 = String(tail ?? "");
  const base = t3 && cur.endsWith(t3) ? cur.slice(0, cur.length - t3.length).replace(/\s+$/, "") : cur.trim();
  const add = String(addition ?? "").trim();
  if (!add) return base;
  return base ? `${base} ${add}` : add;
}
function shouldWritePartial(state) {
  return state !== "wake";
}
function needsInsert(input) {
  return !!(input?.quotes?.length || input?.occurrences?.length || input?.claim || input?.draft?.includes("> "));
}
function tailSpanFor(current, written, occurrences = [], hasCommandChip = false) {
  if (!written?.tail || !written.draft.endsWith(written.tail)) return null;
  if (hasCommandChip) return null;
  if (!current.startsWith(written.draft)) return null;
  const end = written.draft.length;
  const start = end - written.tail.length;
  const suffix = current.slice(end);
  if (suffix) {
    const quote = suffix.startsWith("> ");
    const chip = occurrences.some((o) => o && o.offset === end && typeof o.clipboardText === "string" && suffix.startsWith(o.clipboardText));
    if (!quote && !chip) return null;
  }
  if (occurrences.some((o) => o && typeof o.offset === "number" && o.offset < end)) return null;
  return { start, end };
}
function replaceTail(actions, span, text, attachments) {
  if (!actions?.captureInsertion || !actions.insertText) return null;
  try {
    const current = actions.captureInsertion();
    if (!actions.insertText(text, { start: span.start, end: span.end, draftRev: current.draftRev })) return null;
    return { text, revision: draftRevision(actions), attachments };
  } catch {
    return null;
  }
}
function draftRevision(actions) {
  try {
    return actions?.captureInsertion?.().draftRev;
  } catch {
    return void 0;
  }
}
function insertFinal(actions, text, attachments) {
  if (!actions?.captureInsertion || !actions.insertText) return null;
  try {
    const span = actions.captureInsertion();
    if (!actions.insertText(text, { ...span, start: span.end })) return null;
    return { text, revision: draftRevision(actions), attachments };
  } catch {
    return null;
  }
}

// src/effective-pending.ts
var NEXT_ENTRY_FIELD_SPECS = [
  { key: "interruptLevel", label: "interruptLevelLabel" },
  { key: "bargeInMode", label: "bargeInModeLabel" },
  { key: "echoGateDb", label: "echoGateDbLabel" },
  { key: "autoResume", label: "autoResumeLabel" },
  { key: "wakeWord", label: "wakeWordLabel" },
  { key: "toolBeep", label: "toolBeepLabel" },
  { key: "captionFontSize", label: "captionFontSizeLabel" },
  { key: "captionMaxWidth", label: "captionMaxWidthLabel" },
  { key: "backchannelYield", label: "backchannelYieldLabel" },
  { key: "yieldMs", label: "yieldMsLabel" },
  { key: "bargeInSalvage", label: "bargeInSalvageLabel" },
  { key: "llmCorrect", label: "llmCorrectLabel" },
  { key: "noiseSuppression", label: "noiseSuppressionLabel" },
  { key: "idleTimeoutMinutes", label: "idleTimeoutMinutesLabel" }
];
function computePendingFields(effective, value, ready, specs = NEXT_ENTRY_FIELD_SPECS) {
  if (!ready || !effective) return [];
  return specs.filter((f) => effective[f.key] !== void 0 && effective[f.key] !== value[f.key]);
}

// src/mic-gesture.ts
function isEditingShortcut(combo, mac) {
  const primary = mac ? combo.meta && !combo.ctrl : combo.ctrl && !combo.meta;
  return primary && !combo.alt && combo.key.length === 1 && "acvxzy".includes(combo.key);
}
function takeToggleSlot(history, now) {
  while (history.length > 0 && now - history[0] >= 2e3) history.shift();
  if (history.length >= 2) return false;
  if (history.length > 0 && now - history[history.length - 1] < 250) return false;
  history.push(now);
  return true;
}
function onceFinished(o, running, ttsDrained, playing) {
  return o.sawRun && !running && ttsDrained && !playing;
}
function isPrimaryPress(button, opts) {
  if (button !== 0) return false;
  if (opts.mac && opts.ctrlKey) return false;
  return true;
}
function eqPaintMode(reducedMotion) {
  return reducedMotion ? "static-full" : "animated";
}
function menuFocusIndex(i, len, dir) {
  if (len <= 0) return -1;
  if (i < 0) return dir === 1 ? 0 : len - 1;
  return (i + dir + len) % len;
}
function handleReplaced(o) {
  if (o.staleBus) {
    o.retire();
    return;
  }
  o.reconnect(o.renewTabId());
}
function decayConfirmCount(count, abandon) {
  const next = Math.max(0, count - 1);
  if (next === 0) abandon();
  return next;
}
function shouldReleaseStopLine(o) {
  if (!o.hasStopLine) return false;
  if (o.untilNextRun) return false;
  if (o.turn !== void 0 && o.lastTurn !== void 0) return o.turn !== o.lastTurn;
  if (o.sameRoundContinuation) return false;
  return true;
}
function applyTurnEvent(o) {
  const release = shouldReleaseStopLine({
    hasStopLine: o.hasStopLine,
    untilNextRun: o.untilNextRun,
    turn: o.turn,
    lastTurn: o.identity.lastTurn,
    sameRoundContinuation: o.sameRoundContinuation
  });
  return {
    identity: o.turn !== void 0 ? { lastTurn: o.turn } : o.identity,
    release
  };
}
function cancelPayload(o) {
  return JSON.stringify({ sessionId: o.sessionId, keepAsr: o.keepAsr, reason: o.reason, turn: o.turn });
}
function auxClickPending(button, opts) {
  return button === 0 && opts.mac && opts.ctrlKey;
}
function isAuxClickToIgnore(pending, clickDetail) {
  return pending && clickDetail !== 0;
}
function isGestureEnd(armed, up) {
  if (!armed) return false;
  return armed.id === up.id && armed.button === up.button;
}
function pointerUpAction(armed, up) {
  if (!armed) return "unarmed";
  if (!isGestureEnd(armed, up)) return "ignore";
  return "finish";
}
var FOCUS_DELAYS = [400, 800, 1600, 3200];
function waitForFocus(ms, signal) {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve2) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve2();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });
}
async function reportFocus(o) {
  const stale = () => !!o.signal?.aborted || o.stillRelevant?.() === false;
  let attempts = 0;
  const result = (ok, reported = false) => ({ ok, reported, attempts, skipped: stale() });
  while (!stale()) {
    let response;
    try {
      attempts++;
      response = await o.fetchImpl();
    } catch {
      return result(false);
    }
    if (stale()) return result(false);
    const { status, code } = response;
    if (status !== 403 || code !== "unknown_session" || o.sessionId === null) {
      return result(status >= 200 && status < 300);
    }
    const delay = FOCUS_DELAYS[attempts - 1];
    if (delay === void 0) {
      o.warn?.({ sessionId: o.sessionId, status });
      return result(false, true);
    }
    await (o.wait ?? waitForFocus)(delay, o.signal);
  }
  return result(false);
}
var FOCUS_OWNER_DEFAULT = "default";
function focusSession(owners) {
  let last = null;
  for (const sessionId of owners.values()) last = sessionId;
  return last;
}
function focusClaim(owners, owner, sessionId) {
  owners.delete(owner);
  owners.set(owner, sessionId);
}
function focusRelease(owners, owner) {
  const before = focusSession(owners);
  owners.delete(owner);
  const focused = focusSession(owners);
  return { changed: before !== focused, focused };
}
function registerScopeDispose(host, raw) {
  host.effect(() => raw.dispose);
}
function createScopeBridge(raw) {
  const listeners2 = [];
  let off = null;
  function resubscribe() {
    off?.();
    off = raw.subscribe(forward);
  }
  function forward() {
    for (const entry of [...listeners2]) entry.fn();
  }
  const scope = {
    getSnapshot: () => raw.getSnapshot(),
    subscribe(fn) {
      const entry = { fn };
      listeners2.push(entry);
      if (listeners2.length === 1) off = raw.subscribe(forward);
      return () => {
        const i = listeners2.indexOf(entry);
        if (i >= 0) listeners2.splice(i, 1);
        if (listeners2.length === 0 && off !== null) {
          off();
          off = null;
        }
      };
    },
    set: (field, value) => raw.set(field, value)
  };
  return {
    scope,
    invalidate() {
      if (typeof raw.invalidate === "function") {
        raw.invalidate();
        return;
      }
      if (listeners2.length === 0) return;
      resubscribe();
    }
  };
}
var RENEW_WHILE_HIDDEN = true;
var IDLE_USER_ACTIVITY_CAP_MS = 2 * 60 * 60 * 1e3;
function idleBusy(input) {
  if (input.hidden && !RENEW_WHILE_HIDDEN) return false;
  return input.playing || input.turn === "agent-speaking" || input.running;
}
function idleAction(input) {
  if (input.busy && input.sinceUserActivityMs <= IDLE_USER_ACTIVITY_CAP_MS) return "renew";
  return input.warn ? "warn" : "exit";
}
function clampMenuRect(input) {
  const { menuW, menuH, left, top, right, bottom, vw, vh } = input;
  if (!(menuW > 0)) return { dx: 0, dy: 0, w: 0 };
  let dx = 0;
  let dy = 0;
  let w = 0;
  if (right > vw - 8) dx = vw - 8 - right;
  if (left + dx < 8) dx = 8 - left;
  if (vw < menuW + 16) w = Math.max(120, vw - 16);
  if (menuH > 0) {
    if (bottom > vh - 8) dy = vh - 8 - bottom;
    if (top + dy < 8) dy = 8 - top;
  }
  return { dx, dy, w };
}
var TOUCH_MENU_HOLD_MS = 450;
function canTouchLongPressMenu(input) {
  if (input.pointerType !== "touch" && input.pointerType !== "pen") return false;
  if (!input.hasScope || input.local !== "off") return false;
  if (input.mode === "hold" || input.playing || input.readingOutside) return false;
  return true;
}
var CAPTION_HISTORY_MAX = 8;
var CAPTION_LINGER_MS = 3500;
function pushCaptionHistory(history, text, max = CAPTION_HISTORY_MAX) {
  const clean2 = text.trim();
  if (!clean2) return [...history];
  if (history.length > 0 && history[history.length - 1] === clean2) return [...history];
  const next = [...history, clean2];
  return next.length > max ? next.slice(next.length - max) : next;
}
function shouldSkipDraftWriteback(quoteCount, attachCount) {
  return quoteCount > 0 || attachCount > 0;
}
var FIRST_USE_HINT_BASE = "dshvm-first-use-hint-seen";
function firstUseHintKey(mode, base = FIRST_USE_HINT_BASE) {
  if (mode === "hold") return `${base}:hold`;
  if (mode === "once") return `${base}:once`;
  return base;
}
function formatShortcutForDisplay(raw, isMac) {
  const clean2 = String(raw ?? "").trim();
  if (!clean2) return "";
  const parts = clean2.split("+").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const mapped = parts.map((p) => {
    const low = p.toLowerCase();
    if (isMac) {
      if (low === "ctrl" || low === "control") return "\u2303 Control";
      if (low === "alt" || low === "option") return "\u2325 Option";
      if (low === "shift") return "\u21E7 Shift";
      if (low === "cmd" || low === "meta" || low === "command") return "\u2318 Command";
      if (low === "enter" || low === "return") return "Return";
      if (low === "space") return "Space";
      if (low === "tab") return "Tab";
      return p.length === 1 ? p.toUpperCase() : p;
    }
    if (low === "ctrl" || low === "control") return "Ctrl";
    if (low === "alt" || low === "option") return "Alt";
    if (low === "shift") return "Shift";
    if (low === "cmd" || low === "meta" || low === "command") return "Win/Super";
    if (low === "enter" || low === "return") return "Enter";
    if (low === "space") return "Space";
    if (low === "tab") return "Tab";
    return p.length === 1 ? p.toUpperCase() : p;
  });
  return mapped.join(isMac ? " + " : "+");
}

// src/engine-kind.ts
var TTS_ENGINE_KINDS2 = ["vits", "kokoro", "edge", "openai", "mimo"];
var DSH_TO_CORE_TTS = {
  vits: "vits-wasm",
  kokoro: "kokoro-daemon",
  openai: "openai-compat",
  mimo: "mimo"
};
function toCoreTtsKind(value) {
  return typeof value === "string" && Object.hasOwn(DSH_TO_CORE_TTS, value) ? DSH_TO_CORE_TTS[value] : void 0;
}
function asTtsEngineKind2(value) {
  return TTS_ENGINE_KINDS2.includes(value) ? value : "vits";
}
function isCloudEngine(value) {
  return value === "edge" || isCloudTtsEngine(toCoreTtsKind(value));
}
function isThirdPartyEngine(value) {
  return isThirdPartyTtsEngine(toCoreTtsKind(value));
}

// src/voice-resolution.ts
function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}
function resolvePresetVoice(settingVoice, presetVoice) {
  return clean(settingVoice) || clean(presetVoice);
}

// src/runtime-boot.ts
var runtimeBoot = null;
var listeners = /* @__PURE__ */ new Set();
function setRuntimeBoot(boot) {
  if (runtimeBoot === boot) return;
  runtimeBoot = boot;
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
    }
  }
}
function getRuntimeBoot() {
  return runtimeBoot;
}
function subscribeRuntimeBoot(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// src/settings-form.tsx
var React = __toESM(require("react"), 1);
var import_react2 = require("react");

// src/voice-labels.ts
var SEP = " \xB7 ";
var name = (n) => lang() === "zh" ? n.zh : n.en;
var genderWord = (g) => t(g === "F" ? "genderFemale" : "genderMale");
var ACCENT_KEY = {
  mandarin: "accentMandarin",
  northeast: "accentNortheast",
  shaanxi: "accentShaanxi",
  cantonese: "accentCantonese",
  taiwan: "accentTaiwan",
  english: "accentEnglish"
};
var STYLE_KEY = {
  deep: "styleDeep",
  rich: "styleRich",
  clear: "styleClear",
  magnetic: "styleMagnetic"
};
function edgeCommonOptions() {
  return EDGE_COMMON_VOICES.map((o) => ({
    v: o.v,
    label: [name(o), genderWord(o.gender), t(ACCENT_KEY[o.accent])].join(SEP)
  }));
}
function vitsOptions() {
  return VITS_SPEAKERS.map((s) => ({ v: s.name, label: [name(s), genderWord(s.gender)].join(SEP) }));
}
function kokoroOption(sid) {
  const style = KOKORO_POPULAR_MALE[sid];
  if (style) return { v: String(sid), label: [String(sid), t(STYLE_KEY[style]), t("voiceKokoroPopularMale")].join(SEP) };
  const named = KOKORO_NAMED[sid];
  if (named) return { v: named.name, label: [name(named), t("voiceKokoroChineseFemale")].join(SEP) };
  const hz = KOKORO_F0[sid] ?? null;
  if (hz === null) return { v: String(sid), label: [String(sid), t("voiceKokoroGeneric")].join(SEP) };
  return { v: String(sid), label: [String(sid), t(hz < 180 ? "voiceKokoroMale" : "voiceKokoroFemale"), `${hz}Hz`].join(SEP) };
}
function kokoroOptions() {
  return [
    ...KOKORO_PINNED.map((sid) => kokoroOption(sid)),
    ...KOKORO_F0.map((_, sid) => kokoroOption(sid)).filter((o) => !KOKORO_PINNED.includes(Number(o.v)))
  ];
}
function genderFromEdge(g) {
  return g === "Female" ? t("genderFemale") : g === "Male" ? t("genderMale") : g === "Neutral" ? t("genderNeutral") : g;
}
function hostOptions() {
  return [
    { v: "", label: t("hostDefault") },
    { v: "https://huggingface.co", label: `${t("hostOfficial")} huggingface.co` },
    { v: "https://hf-mirror.com", label: `${t("hostMirror")} hf-mirror.com` }
  ];
}
var edgeCleanName = (fn) => fn.replace(/^Microsoft\s+/, "").replace(/\s+Online\s+\(Natural\)/, "").split(/\s*-\s*/)[0].trim();
function edgeAllOptions(raw, locale) {
  const all = raw.map((r) => ({ v: r.ShortName, label: `${edgeCleanName(r.FriendlyName) || r.ShortName}${SEP}${genderFromEdge(r.Gender)}` })).sort((a, b) => a.label.localeCompare(b.label, locale || void 0));
  const common = edgeCommonOptions();
  const commonKeys = new Set(common.map((o) => o.v));
  const pinned = common.filter((o) => all.some((a) => a.v === o.v));
  return [...pinned, ...all.filter((a) => !commonKeys.has(a.v))];
}
function voiceLangHint(engine, voice) {
  if (engine !== "edge") return "";
  const v = voice || "zh-CN-XiaoxiaoNeural";
  if (lang() === "en" && /^zh-/i.test(v)) return " " + t("voiceHintChineseVoice");
  if (lang() === "zh" && /^en-/i.test(v)) return " " + t("voiceHintEnglishVoice");
  return "";
}

// node_modules/.pnpm/@deepseek-ai+cosmokit@1.11.0/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key, value]) => filter(key, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key of keys) if (forced || source[key] !== void 0) result[key] = source[key];
  return result;
}
var write = /* @__PURE__ */ Symbol.for("cosmokit.volatile.write");
function snapshot(value, ancestors = /* @__PURE__ */ new Set()) {
  if (typeof value === "function") throw new TypeError("volatile config cannot contain functions");
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value)) throw new TypeError("volatile config cannot contain cycles");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return Object.freeze(value.map((item) => snapshot(item, ancestors)));
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError("volatile config objects must be plain objects or arrays");
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)])));
  } finally {
    ancestors.delete(value);
  }
}
function createVolatile(value) {
  let current = snapshot(value);
  return Object.freeze({
    get: () => current,
    [write]: (value2) => {
      current = value2;
    }
  });
}
function isVolatile(value) {
  return typeof value === "object" && value !== null && write in value;
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
(function(Binary2) {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    else return source;
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("base64");
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
function clone(source, refs = /* @__PURE__ */ new Map()) {
  if (!source || typeof source !== "object") return source;
  if (is("Date", source)) return new Date(source.valueOf());
  if (is("RegExp", source)) return new RegExp(source.source, source.flags);
  if (isArrayBufferLike(source)) return source.slice(0);
  if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const cached = refs.get(source);
  if (cached) return cached;
  if (Array.isArray(source)) {
    const result2 = [];
    refs.set(source, result2);
    source.forEach((value, index) => {
      result2[index] = Reflect.apply(clone, null, [value, refs]);
    });
    return result2;
  }
  const result = Object.create(Object.getPrototypeOf(source));
  refs.set(source, result);
  for (const key of Reflect.ownKeys(source)) {
    const descriptor = { ...Reflect.getOwnPropertyDescriptor(source, key) };
    if ("value" in descriptor) descriptor.value = Reflect.apply(clone, null, [descriptor.value, refs]);
    Reflect.defineProperty(result, key, descriptor);
  }
  return result;
}
function deepEqual(a, b, strict) {
  const ancestors = /* @__PURE__ */ new Set();
  function compare(a2, b2) {
    if (a2 === b2) return true;
    if (isVolatile(a2) || isVolatile(b2)) return isVolatile(a2) && isVolatile(b2);
    if (!strict && isNullable(a2) && isNullable(b2)) return true;
    if (typeof a2 !== typeof b2 || typeof a2 !== "object" || !a2 || !b2) return false;
    if (ancestors.has(a2)) return false;
    function check(test, then) {
      return test(a2) ? test(b2) ? then(a2, b2) : false : test(b2) ? false : void 0;
    }
    ancestors.add(a2);
    try {
      return check(Array.isArray, (a3, b3) => {
        if (a3.length !== b3.length) return false;
        for (let index = 0; index < a3.length; index++) if (!compare(a3[index], b3[index])) return false;
        return true;
      }) ?? check(is("Date"), (a3, b3) => a3.valueOf() === b3.valueOf()) ?? check(is("URL"), (a3, b3) => a3.href === b3.href) ?? check(is("RegExp"), (a3, b3) => a3.source === b3.source && a3.flags === b3.flags) ?? check(isArrayBufferLike, (a3, b3) => {
        if (a3.byteLength !== b3.byteLength) return false;
        const viewA = new Uint8Array(a3);
        const viewB = new Uint8Array(b3);
        for (let i = 0; i < viewA.length; i++) if (viewA[i] !== viewB[i]) return false;
        return true;
      }) ?? ((!strict || [a2, b2].every((value) => Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) && Object.keys({
        ...a2,
        ...b2
      }).every((key) => compare(a2[key], b2[key])));
    } finally {
      ancestors.delete(a2);
    }
  }
  return compare(a, b);
}
var Time;
(function(Time2) {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date2 = /* @__PURE__ */ new Date(), offset) {
    if (typeof date2 === "number") date2 = new Date(date2);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date2.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date2 = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date2 + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date2) {
    const parsed = parseTime(date2);
    if (parsed) date2 = Date.now() + parsed;
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date2}`;
    else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date2}`;
    return date2 ? new Date(date2) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms) {
    const abs = Math.abs(ms);
    if (abs >= Time2.day - Time2.hour / 2) return Math.round(ms / Time2.day) + "d";
    else if (abs >= Time2.hour - Time2.minute / 2) return Math.round(ms / Time2.hour) + "h";
    else if (abs >= Time2.minute - Time2.second / 2) return Math.round(ms / Time2.minute) + "m";
    else if (abs >= Time2.second) return Math.round(ms / Time2.second) + "s";
    return ms + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// node_modules/.pnpm/@deepseek-ai+schemastery@3.21.0/node_modules/@deepseek-ai/schemastery/lib/index.mjs
var kSchema = /* @__PURE__ */ Symbol.for("schemastery");
var kValidationError = /* @__PURE__ */ Symbol.for("ValidationError");
globalThis.__schemastery_index__ ??= 0;
globalThis.__schemastery_refs__ = void 0;
var ValidationError = class extends TypeError {
  options;
  name = "ValidationError";
  constructor(message, options) {
    let prefix = "$";
    for (const segment of options.path || []) if (typeof segment === "string") prefix += "." + segment;
    else if (typeof segment === "number") prefix += "[" + segment + "]";
    else if (typeof segment === "symbol") prefix += `[Symbol(${segment.toString()})]`;
    if (prefix.startsWith(".")) prefix = prefix.slice(1);
    super((prefix === "$" ? "" : `${prefix} `) + message);
    this.options = options;
  }
  static is(error) {
    return !!error?.[kValidationError];
  }
};
Object.defineProperty(ValidationError.prototype, kValidationError, { value: true });
var Schema = function(options) {
  const schema = function(data, options2 = {}) {
    return Schema.resolve(data, schema, options2)[0];
  };
  if (options.refs) {
    const refs = mapValues(options.refs, (options2) => new Schema(options2));
    const getRef = (uid) => refs[uid];
    for (const key in refs) {
      const options2 = refs[key];
      options2.sKey = getRef(options2.sKey);
      options2.inner = getRef(options2.inner);
      options2.list = options2.list && options2.list.map(getRef);
      options2.dict = options2.dict && mapValues(options2.dict, getRef);
    }
    return refs[options.uid];
  }
  Object.assign(schema, options);
  if (typeof schema.callback === "string") try {
    schema.callback = new Function("return " + schema.callback)();
  } catch {
  }
  Object.defineProperty(schema, "uid", { value: globalThis.__schemastery_index__++ });
  Object.setPrototypeOf(schema, Schema.prototype);
  schema.meta ||= {};
  schema.toString = schema.toString.bind(schema);
  return schema;
};
Schema.prototype = Object.create(Function.prototype);
Schema.prototype[kSchema] = true;
Object.defineProperty(Schema.prototype, "~standard", { get() {
  return {
    version: 1,
    vendor: "schemastery",
    validate: (value) => {
      try {
        return { value: Schema.resolve(value, this, {})[0] };
      } catch (error) {
        if (ValidationError.is(error)) return { issues: [{
          message: error.message,
          path: error.options.path
        }] };
        throw error;
      }
    }
  };
} });
Schema.ValidationError = ValidationError;
Schema.prototype.toJSON = function toJSON() {
  if (globalThis.__schemastery_refs__) {
    globalThis.__schemastery_refs__[this.uid] ??= JSON.parse(JSON.stringify({ ...this }));
    return this.uid;
  }
  globalThis.__schemastery_refs__ = { [this.uid]: { ...this } };
  globalThis.__schemastery_refs__[this.uid] = JSON.parse(JSON.stringify({ ...this }));
  const result = {
    uid: this.uid,
    refs: globalThis.__schemastery_refs__
  };
  globalThis.__schemastery_refs__ = void 0;
  return result;
};
Schema.prototype.set = function set(key, value) {
  this.dict[key] = value;
  return this;
};
Schema.prototype.push = function push(value) {
  this.list.push(value);
  return this;
};
function mergeDesc(original, messages) {
  const result = typeof original === "string" ? { "": original } : { ...original };
  for (const locale in messages) {
    const value = messages[locale];
    if (value?.$description || value?.$desc) result[locale] = value.$description || value.$desc;
    else if (typeof value === "string") result[locale] = value;
  }
  return result;
}
function getInner(value) {
  return value?.$value ?? value?.$inner;
}
function extractKeys(data) {
  return filterKeys(data ?? {}, (key) => !key.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key] ?? data?.[key]));
  });
  if (schema.list) schema.list = schema.list.map((inner, index) => {
    return inner.i18n(mapValues(messages, (data = {}) => {
      if (Array.isArray(getInner(data))) return getInner(data)[index];
      if (Array.isArray(data)) return data[index];
      return extractKeys(data);
    }));
  });
  if (schema.inner) schema.inner = schema.inner.i18n(mapValues(messages, (data) => {
    if (getInner(data)) return getInner(data);
    return extractKeys(data);
  }));
  if (schema.sKey) schema.sKey = schema.sKey.i18n(mapValues(messages, (data) => data?.$key));
  return schema;
};
Schema.prototype.extra = function extra(key, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
};
for (const key of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.deprecated = function deprecated() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "deprecated",
    type: "danger"
  });
  return schema;
};
Schema.prototype.experimental = function experimental() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "experimental",
    type: "warning"
  });
  return schema;
};
Schema.prototype.pattern = function pattern(regexp) {
  const schema = Schema(this);
  const pattern2 = pick(regexp, ["source", "flags"]);
  schema.meta = {
    ...schema.meta,
    pattern: pattern2
  };
  return schema;
};
Schema.prototype.simplify = function simplify(value) {
  if (isVolatile(value)) value = value.get();
  if (deepEqual(value, this.meta.default, this.type === "dict")) return null;
  if (isNullable(value)) return value;
  if (this.type === "object" || this.type === "dict") {
    const result = {};
    for (const key in value) {
      const item = (this.type === "object" ? this.dict[key] : this.inner)?.simplify(value[key]);
      if (this.type === "dict" || !isNullable(item)) result[key] = item;
    }
    if (deepEqual(result, this.meta.default, this.type === "dict")) return null;
    return result;
  } else if (this.type === "array" || this.type === "tuple") {
    const result = [];
    value.forEach((value2, index) => {
      const schema = this.type === "array" ? this.inner : this.list[index];
      const item = schema ? schema.simplify(value2) : value2;
      result.push(item);
    });
    return result;
  } else if (this.type === "intersect") {
    const result = {};
    for (const item of this.list) Object.assign(result, item.simplify(value));
    return result;
  } else if (this.type === "union") for (const schema of this.list) try {
    Schema.resolve(value, schema, {});
    return schema.simplify(value);
  } catch {
  }
  return value;
};
Schema.prototype.toString = function toString(inline) {
  return formatters[this.type]?.(this, inline) ?? `Schema<${this.type}>`;
};
Schema.prototype.role = function role(role, extra2) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    role,
    extra: extra2
  };
  return schema;
};
for (const key of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.volatile = function volatile() {
  if (this.meta.volatile) throw new TypeError("volatile schema is already wrapped");
  return this.extra("volatile", true);
};
var resolvers = {};
var checkedVolatile = /* @__PURE__ */ Symbol("checked-volatile-schema");
function validateVolatileSchema(schema, path = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path, String(index)], true, seen);
}
Schema.extend = function extend(type, resolve2) {
  resolvers[type] = resolve2;
};
Schema.resolve = function resolve(data, schema, options = {}, strict = false) {
  if (!schema) return [data];
  if (!options[checkedVolatile]) {
    validateVolatileSchema(schema, options.path);
    options = {
      ...options,
      [checkedVolatile]: true
    };
  }
  if (schema.meta?.volatile) {
    const inner = Schema(schema);
    inner.meta = {
      ...schema.meta,
      volatile: false
    };
    const [value, adapted] = Schema.resolve(data, inner, options, strict);
    try {
      return [createVolatile(value), adapted];
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error), options);
    }
  }
  if (options.ignore?.(data, schema)) return [data];
  if (isNullable(data) && schema.type !== "lazy") {
    if (schema.meta.required) throw new ValidationError(`missing required value`, options);
    let current = schema;
    let fallback = schema.meta.default;
    while (current?.type === "intersect" && isNullable(fallback)) {
      current = current.list[0];
      fallback = current?.meta.default;
    }
    if (isNullable(fallback)) return [data];
    data = clone(fallback);
  }
  const callback = resolvers[schema.type];
  if (!callback) throw new ValidationError(`unsupported type "${schema.type}"`, options);
  try {
    return callback(data, schema, options, strict);
  } catch (error) {
    if (!schema.meta.loose) throw error;
    return [schema.meta.default];
  }
};
Schema.from = function from(source) {
  if (isNullable(source)) return Schema.any();
  else if ([
    "string",
    "number",
    "boolean"
  ].includes(typeof source)) return Schema.const(source).required();
  else if (source[kSchema]) return source;
  else if (typeof source === "function") switch (source) {
    case String:
      return Schema.string().required();
    case Number:
      return Schema.number().required();
    case Boolean:
      return Schema.boolean().required();
    case Function:
      return Schema.function().required();
    default:
      return Schema.is(source).required();
  }
  else throw new TypeError(`cannot infer schema from ${source}`);
};
Schema.lazy = function lazy(builder) {
  const toJSON2 = () => {
    if (!schema.inner[kSchema]) {
      schema.inner = schema.builder();
      schema.inner.meta = {
        ...schema.meta,
        ...schema.inner.meta
      };
    }
    return schema.inner.toJSON();
  };
  const schema = new Schema({
    type: "lazy",
    builder,
    inner: { toJSON: toJSON2 }
  });
  return schema;
};
Schema.natural = function natural() {
  return Schema.number().step(1).min(0);
};
Schema.percent = function percent() {
  return Schema.number().step(0.01).min(0).max(1).role("slider");
};
Schema.date = function date() {
  return Schema.union([Schema.is(Date), Schema.transform(Schema.string().role("datetime"), (value, options) => {
    const date2 = new Date(value);
    if (isNaN(+date2)) throw new ValidationError(`invalid date "${value}"`, options);
    return date2;
  }, true)]);
};
Schema.regExp = function regExp(flag = "") {
  return Schema.union([Schema.is(RegExp), Schema.transform(Schema.string().role("regexp", { flag }), (value, options) => {
    try {
      return new RegExp(value, flag);
    } catch (e) {
      throw new ValidationError(e.message, options);
    }
  }, true)]);
};
Schema.arrayBuffer = function arrayBuffer(encoding) {
  return Schema.union([
    Schema.is(ArrayBuffer),
    Schema.is(SharedArrayBuffer),
    Schema.transform(Schema.any(), (value, options) => {
      if (Binary.isSource(value)) return Binary.fromSource(value);
      throw new ValidationError(`expected ArrayBufferSource but got ${value}`, options);
    }, true),
    ...encoding ? [Schema.transform(Schema.string(), (value, options) => {
      try {
        return encoding === "base64" ? Binary.fromBase64(value) : Binary.fromHex(value);
      } catch (e) {
        throw new ValidationError(e.message, options);
      }
    }, true)] : []
  ]);
};
Schema.extend("lazy", (data, schema, options, strict) => {
  if (!schema.inner[kSchema]) {
    schema.inner = schema.builder();
    schema.inner.meta = {
      ...schema.meta,
      ...schema.inner.meta
    };
    validateVolatileSchema(schema.inner, options.path, true);
  }
  return Schema.resolve(data, schema.inner, options, strict);
});
Schema.extend("any", (data) => {
  return [data];
});
Schema.extend("never", (data, _, options) => {
  throw new ValidationError(`expected nullable but got ${data}`, options);
});
Schema.extend("const", (data, { value }, options) => {
  if (deepEqual(data, value)) return [value];
  throw new ValidationError(`expected ${value} but got ${data}`, options);
});
function checkWithinRange(data, meta, description, options, skipMin = false) {
  const { max = Infinity, min = -Infinity } = meta;
  if (data > max) throw new ValidationError(`expected ${description} <= ${max} but got ${data}`, options);
  if (data < min && !skipMin) throw new ValidationError(`expected ${description} >= ${min} but got ${data}`, options);
}
Schema.extend("string", (data, { meta }, options) => {
  if (typeof data !== "string") throw new ValidationError(`expected string but got ${data}`, options);
  if (meta.pattern) {
    const regexp = new RegExp(meta.pattern.source, meta.pattern.flags);
    if (!regexp.test(data)) throw new ValidationError(`expect string to match regexp ${regexp}`, options);
  }
  checkWithinRange(data.length, meta, "string length", options);
  return [data];
});
function decimalShift(data, digits) {
  const str = data.toString();
  if (str.includes("e")) return data * Math.pow(10, digits);
  const index = str.indexOf(".");
  if (index === -1) return data * Math.pow(10, digits);
  const frac = str.slice(index + 1);
  const integer = str.slice(0, index);
  if (frac.length <= digits) return +(integer + frac.padEnd(digits, "0"));
  return +(integer + frac.slice(0, digits) + "." + frac.slice(digits));
}
function isMultipleOf(data, min, step) {
  step = Math.abs(step);
  if (!/^\d+\.\d+$/.test(step.toString())) return (data - min) % step === 0;
  const index = step.toString().indexOf(".");
  const digits = step.toString().slice(index + 1).length;
  return Math.abs(decimalShift(data, digits) - decimalShift(min, digits)) % decimalShift(step, digits) === 0;
}
Schema.extend("number", (data, { meta }, options) => {
  if (typeof data !== "number") throw new ValidationError(`expected number but got ${data}`, options);
  checkWithinRange(data, meta, "number", options);
  const { step } = meta;
  if (step && !isMultipleOf(data, meta.min ?? 0, step)) throw new ValidationError(`expected number multiple of ${step} but got ${data}`, options);
  return [data];
});
Schema.extend("boolean", (data, _, options) => {
  if (typeof data === "boolean") return [data];
  throw new ValidationError(`expected boolean but got ${data}`, options);
});
Schema.extend("bitset", (data, { bits, meta }, options) => {
  let value = 0, keys = [];
  if (typeof data === "number") {
    value = data;
    for (const key in bits) if (data & bits[key]) keys.push(key);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key of keys) {
      if (typeof key !== "string") throw new ValidationError(`expected string but got ${key}`, options);
      if (key in bits) value |= bits[key];
    }
  } else throw new ValidationError(`expected number or array but got ${data}`, options);
  if (value === meta.default) return [value];
  return [value, keys];
});
Schema.extend("function", (data, _, options) => {
  if (typeof data === "function") return [data];
  throw new ValidationError(`expected function but got ${data}`, options);
});
Schema.extend("is", (data, { constructor }, options) => {
  if (typeof constructor === "function") {
    if (data instanceof constructor) return [data];
    throw new ValidationError(`expected ${constructor.name} but got ${data}`, options);
  } else {
    if (isNullable(data)) throw new ValidationError(`expected ${constructor} but got ${data}`, options);
    let prototype = Object.getPrototypeOf(data);
    while (prototype) {
      if (prototype.constructor?.name === constructor) return [data];
      prototype = Object.getPrototypeOf(prototype);
    }
    throw new ValidationError(`expected ${constructor} but got ${data}`, options);
  }
});
function property(data, key, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key], schema, {
      ...options,
      path: [...options.path || [], key]
    });
    if (adapted !== void 0) data[key] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key];
    return schema.meta.volatile ? createVolatile(schema.meta.default) : schema.meta.default;
  }
}
Schema.extend("array", (data, { inner, meta }, options) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  checkWithinRange(data.length, meta, "array length", options, !isNullable(inner.meta.default));
  return [data.map((_, index) => property(data, index, inner, options))];
});
Schema.extend("dict", (data, { inner, sKey }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key, inner, options);
    data[rKey] = data[key];
    if (key !== rKey) delete data[key];
  }
  return [result];
});
Schema.extend("tuple", (data, { list }, options, strict) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  const result = list.map((inner, index) => property(data, index, inner, options));
  if (strict) return [result];
  result.push(...data.slice(list.length));
  return [result];
});
function merge(result, data) {
  for (const key in data) {
    if (key in result) continue;
    result[key] = data[key];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in dict) {
    const value = property(data, key, dict[key], options);
    if (!isNullable(value) || key in data) result[key] = value;
  }
  if (!strict) merge(result, data);
  return [result];
});
Schema.extend("union", (data, { list, toString: toString2 }, options, strict) => {
  const messages = [];
  for (const inner of list) try {
    return Schema.resolve(data, inner, options, strict);
  } catch (error) {
    messages.push(error);
  }
  throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
});
Schema.extend("intersect", (data, { list, toString: toString2 }, options, strict) => {
  if (!list.length) return [data];
  let result;
  for (const inner of list) {
    const value = Schema.resolve(data, inner, options, true)[0];
    if (isNullable(value)) continue;
    if (isNullable(result)) result = value;
    else if (typeof result !== typeof value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
    else if (typeof value === "object") merge(result ??= {}, value);
    else if (result !== value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
  }
  if (!strict && isPlainObject(data)) merge(result, data);
  return [result];
});
Schema.extend("transform", (data, { inner, callback, preserve }, options) => {
  const [result, adapted = data] = Schema.resolve(data, inner, options, true);
  if (preserve) return [callback(result)];
  else return [callback(result), callback(adapted)];
});
var formatters = {};
function defineMethod(name2, keys, format) {
  formatters[name2] = format;
  Object.assign(Schema, { [name2](...args) {
    const schema = new Schema({ type: name2 });
    keys.forEach((key, index) => {
      switch (key) {
        case "sKey":
          schema.sKey = args[index] ?? Schema.string();
          break;
        case "inner":
          schema.inner = Schema.from(args[index]);
          break;
        case "list":
          schema.list = args[index].map(Schema.from);
          break;
        case "dict":
          schema.dict = mapValues(args[index], Schema.from);
          break;
        case "bits":
          schema.bits = {};
          for (const key2 in args[index]) {
            if (typeof args[index][key2] !== "number") continue;
            schema.bits[key2] = args[index][key2];
          }
          break;
        case "callback": {
          const callback = schema.callback = args[index];
          callback["toJSON"] ||= () => callback.toString();
          break;
        }
        case "constructor": {
          const constructor = schema.constructor = args[index];
          if (typeof constructor === "function") constructor["toJSON"] ||= () => constructor["name"];
          break;
        }
        default:
          schema[key] = args[index];
      }
    });
    if (name2 === "object" || name2 === "dict") schema.meta.default = {};
    else if (name2 === "array" || name2 === "tuple") schema.meta.default = [];
    else if (name2 === "bitset") schema.meta.default = 0;
    return schema;
  } });
}
defineMethod("is", ["constructor"], ({ constructor }) => {
  if (typeof constructor === "function") return constructor.name;
  else return constructor;
});
defineMethod("any", [], () => "any");
defineMethod("never", [], () => "never");
defineMethod("const", ["value"], ({ value }) => typeof value === "string" ? JSON.stringify(value) : value);
defineMethod("string", [], () => "string");
defineMethod("number", [], () => "number");
defineMethod("boolean", [], () => "boolean");
defineMethod("bitset", ["bits"], () => "bitset");
defineMethod("function", [], () => "function");
defineMethod("array", ["inner"], ({ inner }) => `${inner.toString(true)}[]`);
defineMethod("dict", ["inner", "sKey"], ({ inner, sKey }) => `{ [key: ${sKey.toString()}]: ${inner.toString()} }`);
defineMethod("tuple", ["list"], ({ list }) => `[${list.map((inner) => inner.toString()).join(", ")}]`);
defineMethod("object", ["dict"], ({ dict }) => {
  if (Object.keys(dict).length === 0) return "{}";
  return `{ ${Object.entries(dict).map(([key, inner]) => {
    return `${key}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
  }).join(", ")} }`;
});
defineMethod("union", ["list"], ({ list }, inline) => {
  const result = list.map(({ toString: format }) => format()).join(" | ");
  return inline ? `(${result})` : result;
});
defineMethod("intersect", ["list"], ({ list }) => {
  return `${list.map((inner) => inner.toString(true)).join(" & ")}`;
});
defineMethod("transform", [
  "inner",
  "callback",
  "preserve"
], ({ inner }, isInner) => inner.toString(isInner));

// src/asr-replacements.ts
var AsrReplacementSchema = Schema.object({
  from: Schema.array(Schema.string()).description('Spellings the recognizer produces, e.g. ["sakeena"]; case-insensitive, whitespace between Latin and CJK text ignored.'),
  to: Schema.string().description('The spelling you want, e.g. "Sakina".')
});

// src/settings-form.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function presetVoiceLabel(full) {
  const i = full.lastIndexOf(":");
  return i >= 0 ? full.slice(i + 1) || full : full;
}
var IS_MAC_UI = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
var t2 = {
  bg: "var(--dsw-alias-bg-layer-3)",
  bgOpen: "var(--dsw-alias-bg-layer-2)",
  border: "var(--dsw-alias-border-l2)",
  label: "var(--dsw-alias-label-primary)",
  term: "var(--dsw-alias-label-tertiary)",
  brand: "var(--dsw-alias-brand-primary)"
};
var BASE_PATH = "/voice-mode";
var LIVE_CLIENT_FIELDS = /* @__PURE__ */ new Set(["mode", "autoSend", "silenceMs", "streamingAsrModel"]);
function notifySettingsChanged(field, ok) {
  if (ok === false || !LIVE_CLIENT_FIELDS.has(field)) return;
  try {
    window.dispatchEvent(new Event("dshvm-settings-changed"));
  } catch {
  }
}
var cardStyle = {
  border: `1px solid ${t2.border}`,
  background: t2.bg,
  borderRadius: 12,
  overflow: "hidden",
  // 2026-11-20：卡片必须适配所在容器（设置弹窗内容区实测只有 ~800px，旧实现被内容撑到 904px
  // 直接溢出弹窗 192px、右侧文字被裁）。minWidth:0 是 flex/grid 子项能收缩的前提。
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
  minWidth: 0
};
var setHeader = {
  appearance: "none",
  width: "100%",
  font: "inherit",
  color: "inherit",
  textAlign: "left",
  cursor: "pointer",
  background: "transparent",
  border: 0,
  borderRadius: 0,
  alignItems: "center",
  gap: 12,
  padding: "14px 18px",
  display: "flex",
  transition: "background .15s ease"
};
var setHeadText = { flexDirection: "column", flex: 1, gap: 3, minWidth: 0, display: "flex" };
var setName = { color: t2.label, fontSize: 15, fontWeight: 600, lineHeight: 1.35, display: "inline-flex", alignItems: "center", gap: 8 };
var setDesc = { color: t2.term, fontSize: 12.5, lineHeight: 1.45 };
var setChevron = { color: t2.term, flex: "none", transition: "transform .18s ease", display: "inline-flex", padding: 4, borderRadius: 6 };
var setBody = { borderTop: `1px solid ${t2.border}`, padding: "4px 18px 16px", display: "flex", flexDirection: "column", minWidth: 0 };
var setRow = {
  display: "grid",
  gridTemplateColumns: "minmax(116px, 160px) minmax(0, 1fr)",
  columnGap: 14,
  rowGap: 6,
  alignItems: "center",
  padding: "10px 0",
  borderTop: "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 65%, transparent)",
  minWidth: 0
};
var setLabel = { fontSize: 13, fontWeight: 500, color: t2.label, lineHeight: "20px", display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 5 };
var setHint = {
  color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
  fontSize: 12,
  lineHeight: "18px",
  padding: "7px 11px",
  borderRadius: "0 8px 8px 0",
  background: "color-mix(in srgb, var(--dsw-alias-label-tertiary) 9%, transparent)",
  borderLeft: "2.5px solid #2563eb",
  marginTop: 2
};
var setSeg = {
  border: `1px solid ${t2.border}`,
  background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.07))",
  borderRadius: 9,
  gap: 2,
  padding: 3,
  display: "inline-flex",
  flexWrap: "wrap",
  maxWidth: "100%",
  minWidth: 0
};
var setSegBtn = (on) => ({
  flex: "0 0 auto",
  font: "inherit",
  color: on ? t2.label : "var(--dsw-alias-label-secondary)",
  cursor: "pointer",
  background: on ? "var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2))" : "transparent",
  boxShadow: on ? "0 1px 2px rgba(0, 0, 0, 0.12)" : "none",
  border: on ? "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent)" : "1px solid transparent",
  borderRadius: 6,
  padding: "5px 12px",
  fontSize: 12,
  lineHeight: "18px",
  fontWeight: on ? 600 : 400,
  transition: "background .14s ease, color .14s ease, box-shadow .14s ease"
});
var inputStyle = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: 420,
  minHeight: 34,
  padding: "6px 11px",
  borderRadius: 8,
  border: `1px solid ${t2.border}`,
  background: "var(--dsw-alias-bg-layer-2)",
  color: t2.label,
  fontSize: 13,
  lineHeight: "20px",
  fontFamily: "inherit",
  outline: "none",
  transition: "border-color .14s ease, box-shadow .14s ease"
};
var selectChevronBg = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;
var selectBaseStyle = {
  ...inputStyle,
  appearance: "none",
  cursor: "pointer",
  backgroundImage: selectChevronBg,
  backgroundPosition: "right 11px center",
  backgroundRepeat: "no-repeat",
  backgroundSize: "12px 12px",
  paddingRight: 32
};
var focusVisibleCss = `
[data-dshvm-settings="card"] { container-type: inline-size; }
[data-dshvm-settings="card"] [data-dshvm-row]:first-of-type { border-top: none; }
[data-dshvm-settings="card"] .dshvm-tab-bar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  margin: 8px 0 6px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent);
}
@container (max-width: 420px) {
  [data-dshvm-row] { grid-template-columns: minmax(0, 1fr) !important; align-items: start !important; row-gap: 6px !important; }
  [data-dshvm-row]:has(.dshvm-switch) { grid-template-columns: minmax(0, 1fr) auto !important; align-items: center !important; }
}
@container (max-width: 400px) {
  [data-dshvm-settings="card"] .dshvm-tab-bar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
[data-dshvm-settings="card"] input:not([type="checkbox"]):hover,
[data-dshvm-settings="card"] select:hover {
  border-color: var(--dsw-alias-border-l3, var(--dsw-alias-label-tertiary));
}
[data-dshvm-settings="card"] input:not([type="checkbox"]):focus-visible,
[data-dshvm-settings="card"] select:focus-visible,
[data-dshvm-settings="card"] button:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}
[data-dshvm-settings="card"] .dshvm-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 38px;
  height: 24px;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
  align-self: flex-start;
  justify-self: start;
}
[data-dshvm-settings="card"] .dshvm-switch-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
  z-index: 1;
}
[data-dshvm-settings="card"] .dshvm-switch-track {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 32%, var(--dsw-alias-bg-layer-1, transparent));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 90%, transparent);
  box-sizing: border-box;
  transition: background .16s ease, border-color .16s ease;
}
[data-dshvm-settings="card"] .dshvm-switch[data-checked="1"] .dshvm-switch-track {
  background: #2563eb;
  border-color: #2563eb;
}
[data-dshvm-settings="card"] .dshvm-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
  transition: transform .16s ease;
}
[data-dshvm-settings="card"] .dshvm-switch[data-checked="1"] .dshvm-switch-thumb {
  transform: translateX(16px);
}
[data-dshvm-settings="card"] .dshvm-switch:has(.dshvm-switch-input:focus-visible) .dshvm-switch-track {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
@media (pointer: coarse) {
  [data-dshvm-settings="card"] input:not([type="checkbox"]),
  [data-dshvm-settings="card"] select {
    font-size: 16px !important;
    min-height: 38px !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-dshvm-settings="card"], [data-dshvm-settings="card"] * { transition: none !important; }
}`;
function CheckRow({
  field,
  checked,
  score
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dshvm-switch", "data-checked": checked ? "1" : "0", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        className: "dshvm-switch-input",
        type: "checkbox",
        "aria-label": t(`${field}Label`),
        checked,
        onChange: (e) => {
          const next = e.target.checked;
          void Promise.resolve(score.set(field, next)).then((ok) => notifySettingsChanged(field, ok));
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dshvm-switch-track", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dshvm-switch-thumb" }) })
  ] });
}
var ENGINE_DEFAULT_VOICE = {
  // 与 host 侧引擎 defaultVoice 对齐（VITS suyingxue / Kokoro zf_xiaobei），
  // 避免「config 直连」与「面板切引擎」落到不同默认音色。
  vits: "suyingxue",
  kokoro: "zf_xiaobei",
  edge: "zh-CN-XiaoxiaoNeural",
  // 空 = 用配置里的 openaiTts.voice（服务端音色名各家不同，没有通用默认）。
  openai: "",
  mimo: "mimo_default"
};
var PRESET_NOTE = {
  "siliconflow-cosyvoice2": () => t("presetCosyNote"),
  "siliconflow-fish": () => t("presetFishNote"),
  "dafeiyu-tts": () => t("presetDafeiyuNote"),
  "openrouter-openai": () => t("presetOpenrouterNote"),
  "openai-official": () => t("presetOpenaiOfficialNote"),
  "groq-playai": () => t("presetGroqNote"),
  "selfhosted-kokoro": () => t("presetSelfKokoroNote"),
  "selfhosted-vllm": () => t("presetSelfVllmNote")
};
function NumberField({
  score,
  field,
  value,
  min,
  max,
  step
}) {
  const [draft, setDraft] = (0, import_react2.useState)(String(value ?? ""));
  const [hint, setHint2] = (0, import_react2.useState)(null);
  const [invalid, setInvalid] = (0, import_react2.useState)(false);
  const selfClampedRef = (0, import_react2.useRef)(null);
  (0, import_react2.useEffect)(() => {
    const nextStr = String(value ?? "");
    setDraft((d) => d === nextStr ? d : nextStr);
    if (selfClampedRef.current !== null && selfClampedRef.current === nextStr) {
      selfClampedRef.current = null;
    } else {
      setInvalid(false);
      setHint2(null);
    }
  }, [value]);
  const commit = () => {
    const raw = draft.trim();
    if (raw === "") {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    if (raw.endsWith(".") || raw.split(".").length > 2) {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    if (n < min || n > max) {
      const clamped = Math.min(max, Math.max(min, n));
      selfClampedRef.current = String(clamped);
      setInvalid(false);
      setHint2(t("numberClamped").replace("{value}", String(clamped)));
      setDraft(String(clamped));
      void Promise.resolve(score.set(field, clamped)).then((ok) => notifySettingsChanged(field, ok));
      return;
    }
    selfClampedRef.current = null;
    setInvalid(false);
    setHint2(null);
    void Promise.resolve(score.set(field, n)).then((ok) => notifySettingsChanged(field, ok));
  };
  const invalidStyle = invalid ? {
    ...inputStyle,
    border: "1px solid var(--dsw-alias-state-error-primary)",
    background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent)"
  } : inputStyle;
  const hintId = `${field}-number-hint`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", flexDirection: "column", gap: 3, flexShrink: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: invalidStyle,
        "aria-label": t(`${field}Label`),
        "aria-invalid": invalid ? true : void 0,
        "aria-describedby": hint ? hintId : void 0,
        type: "number",
        step,
        min,
        max,
        value: draft,
        onChange: (e) => {
          setDraft(e.target.value);
          if (hint) setHint2(null);
          if (invalid) setInvalid(false);
        },
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    hint && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "span",
      {
        id: hintId,
        role: "status",
        "aria-live": "polite",
        style: {
          color: invalid ? "var(--dsw-alias-state-error-primary)" : t2.term,
          fontSize: 11,
          lineHeight: "14px"
        },
        children: hint
      }
    )
  ] });
}
function TextField({
  score,
  field,
  value,
  placeholder,
  type = "text"
}) {
  const [draft, setDraft] = (0, import_react2.useState)(String(value ?? ""));
  (0, import_react2.useEffect)(() => {
    setDraft((d) => d === String(value ?? "") ? d : String(value ?? ""));
  }, [value]);
  const commit = () => {
    void score.set(field, draft);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "input",
    {
      style: inputStyle,
      "aria-label": t(`${field}Label`),
      type,
      autoComplete: type === "password" ? "new-password" : void 0,
      value: draft,
      placeholder,
      onChange: (e) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: (e) => {
        if (e.key === "Enter") commit();
      }
    }
  );
}
function SecretField({
  score,
  field,
  saved,
  configOnly = false,
  onChanged
}) {
  const [draft, setDraft] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [note, setNote] = (0, import_react2.useState)(null);
  const [failed, setFailed] = (0, import_react2.useState)(false);
  const commit = () => {
    const value = draft.trim();
    if (!value || busy) return;
    setBusy(true);
    void Promise.resolve(score.set(field, value)).then((ok) => {
      if (ok === false) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setDraft("");
      setNote("saved");
      onChanged();
    }).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const clear = () => {
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH + "/settings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ clearSecrets: [field] }),
          signal: AbortSignal.timeout(8e3)
        });
        if (res.ok) {
          setFailed(false);
          setNote("cleared");
          onChanged();
          return;
        }
        if (res.status === 409) {
          const ok = await Promise.resolve(score.set(field, ""));
          if (ok === false) {
            setFailed(true);
            return;
          }
          setFailed(false);
          setNote("cleared");
          onChanged();
          return;
        }
        setFailed(true);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: inputStyle,
        type: "password",
        autoComplete: "new-password",
        value: draft,
        placeholder: saved ? t("secretKeep") : t("secretPlaceholderEmpty"),
        "aria-label": t(`${field}Label`),
        onChange: (e) => setDraft(e.target.value),
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    saved && (!configOnly || note === "saved") ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        onClick: clear,
        "aria-busy": busy || void 0,
        style: {
          font: "inherit",
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.6 : 1,
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 6,
          padding: "4px 8px",
          fontSize: 12,
          lineHeight: "16px"
        },
        children: busy ? t("secretClearing") : t("secretClear")
      }
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: { fontSize: 11, color: failed ? "var(--dsw-alias-state-error-primary)" : note === "cleared" ? t2.term : "var(--dsw-alias-state-success-primary)" },
        children: failed ? t("secretSaveFailed") : note === "saved" ? t("secretSaved") : note === "cleared" ? t(configOnly ? "secretClearedConfigRemains" : "secretCleared") : saved ? t(configOnly ? "secretFromConfig" : "secretSaved") : t("secretHintBrowser")
      }
    )
  ] });
}
function PresetKeyField({
  score,
  presetId,
  map,
  saved,
  fromConfig,
  requiresKey,
  onChanged
}) {
  const [draft, setDraft] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [note, setNote] = (0, import_react2.useState)(null);
  const [failed, setFailed] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    setDraft("");
    setNote(null);
    setFailed(false);
  }, [presetId]);
  const commit = () => {
    const value = draft.trim();
    if (!value || busy) return;
    setBusy(true);
    const next = { ...map, [presetId]: value };
    void Promise.resolve(score.set("openaiApiKeys", next)).then((ok) => {
      if (ok === false) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setDraft("");
      setNote("saved");
      onChanged();
    }).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const clear = () => {
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH + "/settings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ openaiApiKeys: { [presetId]: "" } }),
          signal: AbortSignal.timeout(8e3)
        });
        if (res.ok) {
          setFailed(false);
          setDraft("");
          setNote("cleared");
          onChanged();
          return;
        }
        if (res.status === 409) {
          const next = { ...map };
          delete next[presetId];
          const ok = await Promise.resolve(score.set("openaiApiKeys", next));
          if (ok === false) {
            setFailed(true);
            return;
          }
          setFailed(false);
          setDraft("");
          setNote("cleared");
          onChanged();
          return;
        }
        setFailed(true);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    })();
  };
  const canClearPanelKey = saved && (!fromConfig || note === "saved");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", width: "100%" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: { ...inputStyle, maxWidth: 320 },
        type: "password",
        autoComplete: "new-password",
        value: draft,
        placeholder: saved ? t("secretKeep") : t("secretPlaceholderEmpty"),
        "aria-label": `${t("openaiApiKeysLabel")} (${presetId})`,
        onChange: (e) => {
          setDraft(e.target.value);
          if (failed) setFailed(false);
        },
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    canClearPanelKey ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        onClick: clear,
        "aria-busy": busy || void 0,
        style: {
          font: "inherit",
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.6 : 1,
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 7,
          padding: "5px 10px",
          fontSize: 12,
          lineHeight: "18px"
        },
        children: busy ? t("secretClearing") : t("secretClear")
      }
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: {
          fontSize: 11.5,
          fontWeight: saved || requiresKey && !fromConfig ? 500 : 400,
          color: failed ? "var(--dsw-alias-state-error-primary)" : note === "saved" || note === null && saved ? "var(--dsw-alias-state-success-primary)" : note === "cleared" || fromConfig || !requiresKey ? t2.term : "var(--dsw-alias-state-warn-primary, #d29922)"
        },
        children: failed ? t("secretSaveFailed") : note === "saved" ? t("secretSaved") : note === "cleared" ? t(fromConfig ? "secretClearedConfigRemains" : "secretCleared") : saved ? t(fromConfig ? "presetKeyFromConfig" : "presetKeySaved") : fromConfig ? t("presetKeyFromConfig") : requiresKey ? t("presetKeyMissing") : t("secretHintBrowser")
      }
    )
  ] });
}
function ShortcutField({
  score,
  field,
  value
}) {
  const [draft, setDraft] = (0, import_react2.useState)(String(value ?? ""));
  const [recording, setRecording] = (0, import_react2.useState)(false);
  const [err, setErr] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
    setDraft((d) => d === String(value ?? "") ? d : String(value ?? ""));
  }, [value]);
  const notify = () => {
    try {
      window.dispatchEvent(new Event("dshvm-settings-changed"));
    } catch {
    }
  };
  const saveAndNotify = (nextVal) => {
    void Promise.resolve(score.set(field, nextVal)).finally(() => notify());
  };
  const commit = () => {
    saveAndNotify(draft.trim());
  };
  (0, import_react2.useEffect)(() => {
    if (!recording) return;
    const onBlur = () => {
      setRecording(false);
      setErr("");
    };
    const onKey = (e) => {
      if (e.key === "Tab") {
        setRecording(false);
        setErr("");
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        setErr("");
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        setDraft("");
        saveAndNotify("");
        setRecording(false);
        setErr("");
        return;
      }
      if (e.key === "Control" || e.key === "Alt" || e.key === "Shift" || e.key === "Meta") return;
      const mods = [];
      if (e.metaKey) mods.push("Cmd");
      else if (e.ctrlKey) mods.push("Ctrl");
      if (e.altKey) mods.push("Alt");
      if (e.shiftKey) mods.push("Shift");
      if (mods.length === 0) {
        setErr(t("shortcutNeedModifier"));
        return;
      }
      const named = e.key === "Enter" ? "Enter" : e.key === " " ? "Space" : e.key === "Tab" ? "Tab" : "";
      const codeKey = (e.code || "").replace(/^Key/, "").replace(/^Digit/, "");
      const k = named || (/^[A-Za-z0-9]$/.test(codeKey) ? codeKey.toUpperCase() : /^[A-Za-z0-9]$/.test(e.key) ? e.key.toUpperCase() : "");
      if (!k) {
        setErr(t("shortcutUnsupportedKey"));
        return;
      }
      const combo = [...mods, k].join("+");
      setDraft(combo);
      saveAndNotify(combo);
      setRecording(false);
      setErr("");
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [recording, score, field]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          style: {
            ...inputStyle,
            width: 176,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12.5,
            borderColor: recording ? "var(--dsw-alias-brand-primary)" : t2.border
          },
          "aria-label": t(`${field}Label`),
          value: draft,
          placeholder: t("shortcutPlaceholder"),
          onChange: (e) => {
            setDraft(e.target.value);
            if (err) setErr("");
          },
          onBlur: commit,
          onKeyDown: (e) => {
            if (e.key === "Enter") commit();
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          onClick: () => {
            setRecording((r) => !r);
            setErr("");
          },
          style: {
            height: 34,
            padding: "0 12px",
            borderRadius: 8,
            border: `1px solid ${recording ? "var(--dsw-alias-brand-primary)" : t2.border}`,
            background: recording ? "color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent)" : "var(--dsw-alias-bg-layer-2)",
            color: recording ? "var(--dsw-alias-brand-primary)" : t2.label,
            fontSize: 12,
            fontWeight: recording ? 600 : 400,
            cursor: "pointer"
          },
          children: recording ? t("shortcutCancel") : t("shortcutRecord")
        }
      ),
      IS_MAC_UI && draft.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "kbd",
        {
          style: {
            fontSize: 11,
            lineHeight: "20px",
            padding: "2px 7px",
            borderRadius: 6,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
            background: "color-mix(in srgb, var(--dsw-alias-label-tertiary) 10%, transparent)",
            border: `1px solid ${t2.border}`
          },
          children: formatShortcutForDisplay(draft, true)
        }
      ) : null
    ] }),
    err || recording ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: { fontSize: 11.5, lineHeight: "16px", color: err ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-brand-primary)" },
        children: err || (recording ? t("shortcutRecording") : "")
      }
    ) : null
  ] });
}
function SelectField({
  score,
  field,
  value,
  options,
  placeholder,
  footer
}) {
  const cur = String(value ?? "");
  const inOptions = options.some((o) => o.v === cur);
  const [forceCustom, setForceCustom] = (0, import_react2.useState)(false);
  const [custom, setCustom] = (0, import_react2.useState)(inOptions ? "" : cur);
  (0, import_react2.useEffect)(() => {
    if (inOptions) setForceCustom(false);
    else setCustom(cur);
  }, [cur]);
  const commitCustom = () => {
    const next = custom.trim();
    if (next.length === 0 || next === cur) return;
    void score.set(field, next);
  };
  const showCustomInput = !inOptions || forceCustom;
  const selectStyle = {
    ...inputStyle,
    appearance: "none",
    cursor: "pointer",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
    backgroundPosition: "right 12px center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "12px 12px",
    paddingRight: 32
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, width: "100%", maxWidth: 420, alignItems: "stretch" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "select",
      {
        style: selectStyle,
        "aria-label": t(`${field}Label`),
        value: showCustomInput ? "__custom__" : cur,
        onChange: (e) => {
          const v = e.target.value;
          if (v === "__custom__") {
            setForceCustom(true);
            setCustom(inOptions ? cur : custom);
          } else {
            setForceCustom(false);
            void score.set(field, v);
          }
        },
        children: [
          options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.v, children: o.label }, o.v)),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: "__custom__", children: [
            t("custom"),
            "\u2026"
          ] })
        ]
      }
    ),
    showCustomInput && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: inputStyle,
        "aria-label": t(`${field}Label`),
        value: custom,
        placeholder,
        onChange: (e) => setCustom(e.target.value),
        onBlur: () => commitCustom(),
        onKeyDown: (e) => {
          if (e.key === "Enter") commitCustom();
        }
      }
    ),
    footer?.(showCustomInput ? custom : cur)
  ] });
}
var stepBtn = {
  boxSizing: "border-box",
  width: 36,
  flex: "0 0 auto",
  cursor: "pointer",
  border: `1px solid ${t2.border}`,
  borderRadius: 8,
  background: "var(--dsw-alias-bg-layer-2)",
  color: t2.label,
  fontSize: 16,
  lineHeight: "28px",
  textAlign: "center",
  padding: 0,
  fontFamily: "inherit"
};
function VoiceSelect({
  score,
  field,
  value,
  options,
  placeholder,
  emptyDefaultLabel,
  footer,
  showCustom = true
}) {
  const cur = String(value ?? "");
  const defaultOptLabel = placeholder ? t("voiceDefaultOption").replace("{name}", presetVoiceLabel(placeholder)) : emptyDefaultLabel ?? "";
  const baseOpts = defaultOptLabel && showCustom && !options.some((o) => o.v === "") ? [{ v: "", label: defaultOptLabel }, ...options] : options;
  const withDefault = showCustom && cur.trim() !== "" && !baseOpts.some((o) => o.v === cur) ? [{ v: cur, label: t("voiceCurrentOption").replace("{name}", cur) }, ...baseOpts] : baseOpts;
  const inOptions = withDefault.some((o) => o.v === cur);
  const idx = withDefault.findIndex((o) => o.v === cur);
  const [forceCustom, setForceCustom] = (0, import_react2.useState)(false);
  const [custom, setCustom] = (0, import_react2.useState)(inOptions ? "" : cur);
  (0, import_react2.useEffect)(() => {
    if (inOptions) setForceCustom(false);
    else setCustom(cur);
  }, [cur]);
  const commitCustom = () => {
    const next = custom.trim();
    if (next.length === 0 || next === cur) return;
    void score.set(field, next);
  };
  const move = (delta) => {
    if (withDefault.length === 0) return;
    setForceCustom(false);
    if (inOptions) {
      const n = withDefault.length;
      const next = withDefault[((idx + delta) % n + n) % n];
      void score.set(field, next.v);
    } else {
      void score.set(field, withDefault[0].v);
    }
  };
  const selectStyle = {
    ...inputStyle,
    // 下拉主控件占满剩余宽度（覆盖 inputStyle 固定 280，避免与 ‹› 并排时被压窄导致长名截断）。
    width: "auto",
    minWidth: 0,
    flex: "1 1 auto",
    appearance: "none",
    cursor: "pointer",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
    backgroundPosition: "right 12px center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "12px 12px",
    paddingRight: 32
  };
  const currentValueLabel = inOptions && !forceCustom ? withDefault[idx].label : custom || placeholder || "";
  const showCustomInput = showCustom && (!inOptions || forceCustom);
  const selectValue = showCustomInput ? "__custom__" : inOptions ? cur : withDefault[0]?.v ?? "";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, width: "100%", maxWidth: "100%", alignItems: "stretch" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-label": t("voicePrev"), onClick: () => move(-1), style: stepBtn, children: "\u2039" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "select",
        {
          style: selectStyle,
          value: selectValue,
          "aria-label": t(`${field}Label`),
          onChange: (e) => {
            const v = e.target.value;
            if (v === "__custom__") {
              setForceCustom(true);
              setCustom(inOptions ? cur : custom);
            } else {
              setForceCustom(false);
              void score.set(field, v);
            }
          },
          children: [
            withDefault.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.v, children: o.label }, o.v)),
            showCustom && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: "__custom__", children: [
              t("custom"),
              "\u2026"
            ] })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-label": t("voiceNext"), onClick: () => move(1), style: stepBtn, children: "\u203A" })
    ] }),
    showCustomInput && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: inputStyle,
        value: custom,
        placeholder: placeholder || emptyDefaultLabel,
        "aria-label": currentValueLabel || t(`${field}Label`),
        onChange: (e) => setCustom(e.target.value),
        onBlur: () => commitCustom(),
        onKeyDown: (e) => {
          if (e.key === "Enter") commitCustom();
        }
      }
    ),
    footer?.(showCustomInput ? custom : cur)
  ] });
}
function VoicePreviewButton({ voice, rate, allowEmptyVoice = false }) {
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [note, setNote] = (0, import_react2.useState)(null);
  const audioRef = (0, import_react2.useRef)(null);
  const abortRef = (0, import_react2.useRef)(null);
  const mountedRef = (0, import_react2.useRef)(true);
  const status = useModelsStatus();
  const stTts = status?.tts;
  const localReady = stTts ? isCloudEngine(stTts.engine) ? true : !!stTts.local?.ready : null;
  const ttsLoading = !!stTts?.loading;
  const disabledByModel = localReady === false;
  const play = () => {
    if (busy) return;
    if (disabledByModel) {
      setNote(t("previewModelMissing"));
      return;
    }
    if (ttsLoading) {
      setNote(t("previewModelLoading"));
      return;
    }
    const v = voice.trim();
    if (!v && !allowEmptyVoice) {
      setNote(t("previewNameFirst"));
      return;
    }
    setBusy(true);
    setNote(null);
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const timeoutId = setTimeout(() => ac.abort(new DOMException("timeout", "TimeoutError")), 9e4);
    const audio = new Audio();
    const prev = audioRef.current;
    if (prev) {
      prev.pause();
      if (prev.src.startsWith("blob:")) URL.revokeObjectURL(prev.src);
    }
    audioRef.current = audio;
    void (async () => {
      try {
        const res = await fetch(`${BASE_PATH}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voice: v, rate }),
          signal: ac.signal
        });
        if (ac.signal.aborted || !mountedRef.current) return;
        if (!res.ok) {
          let body = null;
          try {
            body = await res.json();
          } catch {
          }
          if (ac.signal.aborted || !mountedRef.current) return;
          const code = body?.code;
          setNote(
            code === "voice_disabled" || res.status === 403 ? t("previewDisabled") : code === "rate_limited" || res.status === 429 ? t("previewRateLimited") : errorText(body, "previewCheck")
          );
          return;
        }
        const blob = await res.blob();
        if (ac.signal.aborted || !mountedRef.current) return;
        const url = URL.createObjectURL(blob);
        audio.src = url;
        audio.onended = () => URL.revokeObjectURL(url);
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) setNote(t("previewPlayFail"));
        };
        try {
          await audio.play();
        } catch (e) {
          URL.revokeObjectURL(url);
          if (ac.signal.aborted || !mountedRef.current) return;
          setNote(
            e instanceof DOMException && e.name === "NotAllowedError" ? t("previewAutoplay") : t("previewPlayFail")
          );
        }
      } catch (e) {
        if (!mountedRef.current) return;
        const isTimeout = e instanceof DOMException && e.name === "TimeoutError" || ac.signal.reason instanceof DOMException && ac.signal.reason.name === "TimeoutError";
        if (ac.signal.aborted && !isTimeout) return;
        setNote(isTimeout ? t("previewTimeout") : t("previewCheck"));
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === ac) abortRef.current = null;
        if (mountedRef.current) setBusy(false);
      }
    })();
  };
  (0, import_react2.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      const a = audioRef.current;
      if (a) {
        a.pause();
        if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
      }
    };
  }, []);
  const btnStyle = {
    font: "inherit",
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    cursor: busy ? "default" : "pointer",
    color: t2.label,
    background: "var(--dsw-alias-bg-layer-2)",
    border: `1px solid ${t2.border}`,
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    lineHeight: "18px"
  };
  const btnDisabledStyle = disabledByModel ? { ...btnStyle, opacity: 0.5, cursor: "default" } : btnStyle;
  const btnTitle = disabledByModel ? t("previewModelMissing") : t("previewBtnTitle");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        type: "button",
        onClick: play,
        disabled: busy || disabledByModel,
        style: btnDisabledStyle,
        title: btnTitle,
        "aria-describedby": disabledByModel ? "dshvm-preview-hint" : void 0,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: 11, height: 11, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { fill: "currentColor", d: "M4 3l9 5-9 5z" }) }),
          busy ? t("synthesizing") : t("preview")
        ]
      }
    ),
    disabledByModel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { id: "dshvm-preview-hint", style: { fontSize: 11, color: t2.term }, children: t("previewModelMissing") }) : null,
    note && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px" }, children: note })
  ] });
}
function SelfTestSection({
  voice,
  rate,
  engine,
  onSwitchLocal
}) {
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [synth, setSynth] = (0, import_react2.useState)(null);
  const [synthMs, setSynthMs] = (0, import_react2.useState)(0);
  const [play, setPlay] = (0, import_react2.useState)(null);
  const [note, setNote] = (0, import_react2.useState)(null);
  const audioRef = (0, import_react2.useRef)(null);
  const abortRef = (0, import_react2.useRef)(null);
  const mountedRef = (0, import_react2.useRef)(true);
  const run = () => {
    if (busy) return;
    const v = voice.trim();
    if (!v && engine !== "openai") {
      setNote(t("previewNameFirst"));
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const timeoutId = setTimeout(() => ac.abort(new DOMException("timeout", "TimeoutError")), 9e4);
    const prev = audioRef.current;
    if (prev) {
      prev.pause();
      if (prev.src.startsWith("blob:")) URL.revokeObjectURL(prev.src);
    }
    audioRef.current = null;
    setBusy(true);
    setSynth(null);
    setPlay(null);
    setNote(null);
    const t0 = Date.now();
    const audio = new Audio();
    audioRef.current = audio;
    void (async () => {
      try {
        const res = await fetch(`${BASE_PATH}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voice: v, rate }),
          signal: ac.signal
        });
        if (ac.signal.aborted || !mountedRef.current) return;
        if (!res.ok) {
          let body = null;
          try {
            body = await res.json();
          } catch {
          }
          if (ac.signal.aborted || !mountedRef.current) return;
          const code = body?.code;
          if (code === "rate_limited" || res.status === 429) {
            setNote(t("selftestRateLimited"));
            return;
          }
          if (code === "voice_disabled" || res.status === 403) {
            setNote(t("selftestDisabled"));
            return;
          }
          setSynth("fail");
          setNote(code === "preview_engine" ? t("previewModelMissing") : errorText(body, "selftestCheck"));
          return;
        }
        const blob = await res.blob();
        if (ac.signal.aborted || !mountedRef.current) return;
        if (blob.size === 0) {
          setSynth("fail");
          setNote(t("selftestCheck"));
          return;
        }
        setSynth("ok");
        setSynthMs(Date.now() - t0);
        const url = URL.createObjectURL(blob);
        audio.src = url;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) setPlay("ok");
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) {
            setPlay("fail");
            setNote(t("previewPlayFail"));
          }
        };
        try {
          await audio.play();
        } catch (e) {
          URL.revokeObjectURL(url);
          if (ac.signal.aborted || !mountedRef.current) return;
          if (e instanceof DOMException && e.name === "NotAllowedError") {
            setPlay("autoplay");
            setNote(t("selftestAutoplay"));
          } else {
            setPlay("fail");
            setNote(t("previewPlayFail"));
          }
        }
      } catch (e) {
        if (!mountedRef.current) return;
        const isTimeout = e instanceof DOMException && e.name === "TimeoutError" || ac.signal.reason instanceof DOMException && ac.signal.reason.name === "TimeoutError";
        if (ac.signal.aborted && !isTimeout) return;
        setSynth("fail");
        setNote(isTimeout ? t("selftestTimeout") : t("selftestCheck"));
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === ac) abortRef.current = null;
        if (mountedRef.current) setBusy(false);
      }
    })();
  };
  (0, import_react2.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      const a = audioRef.current;
      if (a) {
        a.pause();
        if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
      }
    };
  }, []);
  const chip = (st) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "span",
    {
      style: {
        fontSize: 11,
        fontWeight: 600,
        color: st === "ok" ? "var(--dsw-alias-state-success-primary)" : st === null ? t2.term : "var(--dsw-alias-state-error-primary)"
      },
      children: st === "ok" ? t("selftestOk") : st === null ? "\u2013" : st === "autoplay" ? t("selftestAutoplay") : t("selftestFail")
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "span",
    {
      role: "group",
      "aria-label": t("selftestTitle"),
      title: t("selftestHint"),
      style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "2px 0 6px" },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            onClick: run,
            disabled: busy,
            style: {
              font: "inherit",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              cursor: busy ? "default" : "pointer",
              // 2026-11-20 Slice4（自审计实测）：主行动按钮走品牌主色；成功绿只留给「已配/正常」状态文案。
              // 原 success 绿底白字在浅色下对比约 2.5:1，且把「动作」与「状态」混成一种颜色。
              color: "var(--dsw-alias-bg-base, #fff)",
              background: "var(--dsw-alias-brand-primary)",
              border: "1px solid transparent",
              borderRadius: 6,
              padding: "4px 12px",
              fontSize: 12,
              fontWeight: 600,
              lineHeight: "18px"
            },
            children: busy ? t("selftestRunning") : t("selftestRun")
          }
        ),
        synth !== null || play !== null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "span",
          {
            role: "status",
            "aria-live": "polite",
            style: { display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 11, color: t2.term },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                t("selftestSynth"),
                " ",
                chip(synth),
                synth === "ok" ? ` ${synthMs} ${t("unitMs")}` : ""
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                t("selftestPlay"),
                " ",
                chip(play)
              ] })
            ]
          }
        ) : null,
        synth === "fail" && isCloudEngine(engine) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            onClick: onSwitchLocal,
            style: {
              font: "inherit",
              cursor: "pointer",
              color: t2.label,
              background: "transparent",
              border: `1px solid ${t2.border}`,
              borderRadius: 6,
              padding: "3px 10px",
              fontSize: 11,
              lineHeight: "18px"
            },
            children: t("switchToLocalTts")
          }
        ) : null,
        note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px", flexBasis: "100%" }, children: note }) : null
      ]
    }
  );
}
function normalizeRules(input) {
  if (!Array.isArray(input) || input.length > 200) return null;
  const out = [];
  for (const r of input) {
    if (typeof r !== "object" || r === null) return null;
    const rec = r;
    if (typeof rec.to !== "string" || !rec.to.trim()) return null;
    if (!Array.isArray(rec.from)) return null;
    const from2 = rec.from.filter((s) => typeof s === "string" && !!s.trim()).map((s) => s.trim());
    if (from2.length === 0) return null;
    out.push({ from: from2, to: rec.to.trim() });
  }
  return out;
}
function ReplacementsSection({
  rules,
  onChange
}) {
  const parsed = rules === void 0 ? [] : normalizeRules(rules);
  const unreadable = parsed === null;
  const list = parsed ?? [];
  const [fromText, setFromText] = (0, import_react2.useState)("");
  const [toText, setToText] = (0, import_react2.useState)("");
  const [note, setNote] = (0, import_react2.useState)(null);
  const fileRef = (0, import_react2.useRef)(null);
  const status = useModelsStatus();
  const rawHits = status?.replacements?.hits?.filter((n) => typeof n === "number") ?? [];
  const hits = rawHits.length === list.length ? rawHits : [];
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const commit = async (next) => {
    if (busy) return false;
    setBusy(true);
    try {
      return await commitUnlocked(next);
    } finally {
      setBusy(false);
    }
  };
  const commitUnlocked = async (next) => {
    if (replacementsPayloadBytes(next) > REPLACEMENTS_MAX_PAYLOAD_BYTES) {
      setNote(t("replTooLarge"));
      return false;
    }
    const ok = await onChange(next);
    if (ok === false) {
      setNote(t("replSaveFail"));
      return false;
    }
    setNote(null);
    return true;
  };
  const add = () => {
    if (unreadable) {
      setNote(t("replUnreadable"));
      return;
    }
    const from2 = fromText.split(/[,，、]/).map((s) => s.trim()).filter((s) => s.length > 0);
    const to = toText.trim();
    if (from2.length === 0 || !to || list.length >= 200) {
      setNote(t("replInvalid"));
      return;
    }
    void (async () => {
      if (await commit([...list, { from: from2, to }])) {
        setFromText("");
        setToText("");
      }
    })();
  };
  const exportFile = () => {
    const payload = unreadable ? rules : list;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voice-replacements.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  };
  const importFile = (f) => {
    if (!f) return;
    if (f.size > 1048576) {
      setNote(t("replBadFile"));
      return;
    }
    void (async () => {
      try {
        const parsed2 = JSON.parse(await f.text());
        const next = normalizeRules(parsed2);
        if (!next) {
          setNote(t("replBadFile"));
          return;
        }
        await commit(next);
      } catch {
        setNote(t("replBadFile"));
      }
    })();
  };
  const btnStyle = {
    font: "inherit",
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    cursor: "pointer",
    color: t2.label,
    background: "var(--dsw-alias-bg-layer-2)",
    border: `1px solid ${t2.border}`,
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    lineHeight: "18px"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 8, alignItems: "stretch", padding: "4px 0 10px", minWidth: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, color: t2.label, fontWeight: 600 }, children: t("replTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: t2.term, lineHeight: "18px" }, children: t("descAsrReplacements") })
    ] }),
    unreadable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "alert", style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)" }, children: t("replUnreadable") }) : list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: t2.term, padding: "2px 0" }, children: t("replEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: list.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "span",
      {
        style: {
          fontSize: 12,
          color: t2.label,
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          padding: "6px 10px",
          borderRadius: 8,
          border: `1px solid ${t2.border}`,
          background: "var(--dsw-alias-bg-layer-2)"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { flex: 1, minWidth: 0, wordBreak: "break-word" }, children: [
            r.from.join(" / "),
            " ",
            "\u2192",
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.to })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "span",
            {
              style: {
                fontSize: 11,
                color: t2.term,
                padding: "1px 6px",
                borderRadius: 999,
                background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.1))"
              },
              children: [
                t("replHits"),
                " ",
                hits[i] ?? 0
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              "aria-label": `${t("replDelete")}: ${r.from.join(" / ")} \u2192 ${r.to}`,
              disabled: busy,
              onClick: () => void commit(list.filter((_, j) => j !== i)),
              style: { ...btnStyle, padding: "2px 8px", alignSelf: "center" },
              children: t("replDelete")
            }
          )
        ]
      },
      i
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          value: fromText,
          onChange: (e) => setFromText(e.target.value),
          placeholder: t("replFromPh"),
          "aria-label": t("replFromPh"),
          style: { ...inputStyle, width: "auto", flex: "1 1 160px", fontSize: 12.5, padding: "5px 10px", maxWidth: 240 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          value: toText,
          onChange: (e) => setToText(e.target.value),
          onKeyDown: (e) => {
            if (e.key === "Enter") add();
          },
          placeholder: t("replToPh"),
          "aria-label": t("replToPh"),
          style: { ...inputStyle, width: "auto", flex: "1 1 110px", fontSize: 12.5, padding: "5px 10px", maxWidth: 160 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: add, disabled: busy, style: { ...btnStyle, minHeight: 34, padding: "5px 12px" }, children: t("replAdd") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: exportFile, style: btnStyle, children: t("replExport") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => fileRef.current?.click(), disabled: busy, style: btnStyle, children: t("replImport") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          ref: fileRef,
          type: "file",
          accept: "application/json,.json",
          style: { display: "none" },
          onChange: (e) => {
            importFile(e.target.files?.[0]);
            e.target.value = "";
          }
        }
      )
    ] }),
    note && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px" }, children: note })
  ] });
}
var modelsStatusSubs = /* @__PURE__ */ new Set();
var modelsStatusTimer = null;
var modelsStatusLast = null;
var modelsStatusRaw = "";
var modelsStatusInflight = false;
var MODELS_STATUS_INTERVAL_MS = 3e3;
async function pollModelsStatusOnce() {
  if (modelsStatusInflight) return;
  modelsStatusInflight = true;
  try {
    const res = await fetch(location.origin + BASE_PATH + "/models/status", { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) return;
    const text = await res.text();
    if (text === modelsStatusRaw && modelsStatusLast !== null) return;
    modelsStatusRaw = text;
    modelsStatusLast = JSON.parse(text);
    for (const fn of [...modelsStatusSubs]) fn(modelsStatusLast);
  } catch {
  } finally {
    modelsStatusInflight = false;
  }
}
function subscribeModelsStatus(fn) {
  modelsStatusSubs.add(fn);
  if (modelsStatusLast) fn(modelsStatusLast);
  if (!modelsStatusTimer) {
    void pollModelsStatusOnce();
    modelsStatusTimer = setInterval(() => void pollModelsStatusOnce(), MODELS_STATUS_INTERVAL_MS);
  }
  return () => {
    modelsStatusSubs.delete(fn);
    if (modelsStatusSubs.size === 0 && modelsStatusTimer) {
      clearInterval(modelsStatusTimer);
      modelsStatusTimer = null;
    }
  };
}
function useModelsStatus() {
  const [st, setSt] = (0, import_react2.useState)(modelsStatusLast);
  (0, import_react2.useEffect)(() => subscribeModelsStatus(setSt), []);
  return st;
}
var PRESET_LABEL = {
  "siliconflow-cosyvoice2": () => t("presetCosy"),
  "siliconflow-fish": () => t("presetFish"),
  "dafeiyu-tts": () => t("presetDafeiyu"),
  "openrouter-openai": () => t("presetOpenrouter"),
  "openai-official": () => t("presetOpenaiOfficial"),
  "groq-playai": () => GROQ_PRESET_NAME,
  "selfhosted-kokoro": () => t("presetSelfKokoro"),
  "selfhosted-vllm": () => t("presetSelfVllm")
};
function OpenAiPresetSection({
  score,
  value,
  presets,
  onReloadPresets,
  onSwitch
}) {
  const cur = typeof value === "string" ? value : "";
  const known = Object.keys(presets ?? {});
  const CUSTOM = "custom";
  const ids = ["", CUSTOM, ...known, ...cur && cur !== CUSTOM && !known.includes(cur) ? [cur] : []];
  const options = ids.map((id) => ({
    v: id,
    label: id === CUSTOM ? t("presetCustomCustom") : id ? PRESET_LABEL[id]?.() ?? id : t("presetCustom")
  }));
  const data = presets?.[cur];
  let hostLabel = "";
  if (data?.baseUrl) {
    try {
      hostLabel = new URL(data.baseUrl).host;
    } catch {
      hostLabel = data.baseUrl;
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch", width: "100%", maxWidth: 420 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "select",
      {
        value: cur,
        "aria-label": t("openaiPresetLabel"),
        onChange: (e) => onSwitch(e.target.value),
        style: selectBaseStyle,
        children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.v, children: o.label }, o.v))
      }
    ),
    data ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", flexWrap: "wrap", gap: 6, alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "span",
        {
          style: {
            fontSize: 11,
            color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            padding: "2px 7px",
            borderRadius: 5,
            background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08))"
          },
          children: hostLabel
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "span",
        {
          style: {
            fontSize: 11,
            color: t2.term,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            padding: "2px 7px",
            borderRadius: 5,
            background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08))"
          },
          children: data.model
        }
      )
    ] }) : null,
    !presets ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11.5, color: t2.term }, children: [
      t("presetDataMissing"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          onClick: onReloadPresets,
          style: { font: "inherit", cursor: "pointer", background: "none", border: "none", padding: 0, color: "var(--dsw-alias-brand-primary)", textDecoration: "underline" },
          children: t("presetReload")
        }
      )
    ] }) : null,
    PRESET_NOTE[cur] ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px" }, children: PRESET_NOTE[cur]() }) : null,
    cur === CUSTOM ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px" }, children: t("presetCustomHint") }) : null
  ] });
}
function useHostPresets() {
  const [presets, setPresets] = (0, import_react2.useState)(null);
  const [nonce, setNonce] = (0, import_react2.useState)(0);
  (0, import_react2.useEffect)(() => {
    let alive = true;
    void fetch(location.origin + BASE_PATH + "/presets").then((res) => res.ok ? res.json() : null).then((data) => {
      if (alive && data?.presets) setPresets(data.presets);
    }).catch(() => void 0);
    return () => {
      alive = false;
    };
  }, [nonce]);
  return { presets, reload: () => setNonce((n) => n + 1) };
}
function Row({ name: name2, desc, children }) {
  const label = t(`${name2}Label`);
  const [showDesc, setShowDesc] = (0, import_react2.useState)(false);
  const descId = `dshvm-desc-${name2}`;
  const hasDesc = desc.length > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: setRow, "data-dshvm-row": name2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: setLabel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label }),
      hasDesc ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          "aria-label": `${t("rowInfo")}: ${label}`,
          "aria-expanded": showDesc,
          "aria-controls": descId,
          onClick: () => setShowDesc((v) => !v),
          style: {
            appearance: "none",
            border: `1px solid ${showDesc ? "#2563eb" : "color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent)"}`,
            background: showDesc ? "rgba(37, 99, 235, 0.12)" : "transparent",
            cursor: "pointer",
            font: "inherit",
            fontSize: 10.5,
            fontWeight: 600,
            lineHeight: 1,
            width: 24,
            height: 24,
            padding: 0,
            borderRadius: 999,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: showDesc ? "#2563eb" : "var(--dsw-alias-label-tertiary)",
            flexShrink: 0
          },
          children: "?"
        }
      ) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { minWidth: 0, display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }, children }),
    showDesc && hasDesc ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { id: descId, style: { ...setHint, gridColumn: "1 / -1", minWidth: 0 }, children: desc }) : null
  ] });
}
var NEXT_ENTRY_FMT = {
  interruptLevel: (v) => t(v === 1 ? "sev1" : v === 2 ? "sev2" : "sev0"),
  bargeInMode: (v) => t(v === "auto" ? "bargeInAuto" : v === "manual" ? "bargeInManual" : "bargeInDetect"),
  echoGateDb: (v) => `${v} ${t("unitDb")}`,
  autoResume: (v) => v ? t("valueOn") : t("valueOff"),
  wakeWord: (v) => v ? t("valueQuoted").replace("{value}", String(v)) : t("valueOff"),
  toolBeep: (v) => v ? t("valueOn") : t("valueOff"),
  captionFontSize: (v) => t(v === 1 ? "captionSizeM" : v === 2 ? "captionSizeL" : v === 3 ? "captionSizeXL" : "captionSizeS"),
  captionMaxWidth: (v) => t(v === 0 ? "captionWidth50" : v === 2 ? "captionWidth90" : "captionWidth70"),
  backchannelYield: (v) => v ? t("valueOn") : t("valueOff"),
  yieldMs: (v) => `${v} ${t("unitMs")}`,
  bargeInSalvage: (v) => v ? t("valueOn") : t("valueOff"),
  llmCorrect: (v) => v ? t("valueOn") : t("valueOff"),
  noiseSuppression: (v) => v ? t("valueOn") : t("valueOff"),
  idleTimeoutMinutes: (v) => `${v} ${t("unitMin")}`
};
function EffectivePending({ effective, value, ready }) {
  const pending = computePendingFields(effective, value, ready === true);
  if (pending.length === 0) return null;
  const effMap = effective;
  const items = pending.map((f) => {
    const fmt = NEXT_ENTRY_FMT[f.key];
    const eff = fmt ? fmt(effMap[f.key]) : String(effMap[f.key]);
    return t("effectiveItem").replace("{label}", t(f.label)).replace("{value}", eff);
  }).join(t("effectiveItemSep"));
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      "data-dshvm-settings": "effective-pending",
      style: {
        fontSize: 12,
        color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
        padding: "8px 12px",
        marginTop: 8,
        borderRadius: 8,
        background: "color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2))",
        border: "1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent)",
        lineHeight: 1.55
      },
      children: t("effectivePending").replace("{count}", String(pending.length)).replace("{items}", items)
    }
  );
}
function SegmentTabs({ active, onChange }) {
  const tabs = [
    { k: "input", label: t("segInput") },
    { k: "read", label: t("segReadAloud") },
    { k: "display", label: t("segDisplay") },
    { k: "advanced", label: t("segAdvanced") }
  ];
  const move = (delta) => {
    const i = tabs.findIndex((tb) => tb.k === active);
    const next = tabs[((i + delta) % tabs.length + tabs.length) % tabs.length];
    onChange(next.k);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      role: "tablist",
      "aria-label": t("segListLabel"),
      className: "dshvm-tab-bar",
      onKeyDown: (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      },
      children: tabs.map((tb) => {
        const on = tb.k === active;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            role: "tab",
            "aria-selected": on,
            "data-dshvm-tab": tb.k,
            onClick: () => onChange(tb.k),
            style: {
              appearance: "none",
              font: "inherit",
              fontSize: 12.5,
              cursor: "pointer",
              padding: "6px 10px",
              borderRadius: 7,
              border: on ? "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent)" : "1px solid transparent",
              background: on ? "var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2))" : "transparent",
              boxShadow: on ? "0 1px 3px rgba(0, 0, 0, 0.12)" : "none",
              color: on ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
              fontWeight: on ? 600 : 500,
              textAlign: "center",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              transition: "background .14s ease, color .14s ease, box-shadow .14s ease"
            },
            children: tb.label
          },
          tb.k
        );
      })
    }
  );
}
function GroupTitle({ children, first }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      style: {
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: ".03em",
        color: "var(--dsw-alias-label-tertiary)",
        padding: first ? "8px 0 2px" : "16px 0 4px",
        borderTop: first ? "none" : `1px solid ${t2.border}`,
        marginTop: first ? 2 : 8
      },
      children
    }
  );
}
function SegGroup({
  score,
  field,
  value,
  options,
  onSelect
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "group", "aria-label": t(`${field}Label`), style: setSeg, children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      style: setSegBtn(value === o.v),
      "aria-pressed": value === o.v,
      onClick: () => {
        void Promise.resolve(score.set(field, o.v)).then((ok) => {
          if (ok !== false) {
            onSelect?.(o.v);
            notifySettingsChanged(field, ok);
          }
        });
      },
      children: o.label
    },
    String(o.v)
  )) });
}
var ENGINE_NAME = {
  vits: () => t("engineVits"),
  kokoro: () => t("engineKokoro"),
  edge: () => t("engineEdge"),
  openai: () => t("engineOpenai"),
  mimo: () => t("engineMimo")
};
function engineBadge(engine) {
  if (engine === "edge") return t("engineBadgeCloud");
  if (isThirdPartyEngine(engine)) return t("engineBadgeRemote");
  return t("engineBadgeLocal");
}
function engineDownText(errorCode, engine) {
  if (errorCode === "mimo_not_configured") return t("errMimoKeyMissing");
  if (errorCode === "openai_not_configured") return t("errOpenaiConfigMissing");
  if (isThirdPartyEngine(engine)) return t("engineRemoteDown");
  return t("engineError");
}
var fmtMB = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(0)}MB` : b > 0 ? `${Math.round(b / 1024)}KB` : "\u2013";
function EngineStatusInline({ onSwitchLocal }) {
  const st = useModelsStatus();
  const [acting, setActing] = (0, import_react2.useState)(null);
  const [actError, setActError] = (0, import_react2.useState)(null);
  const tts = st?.tts;
  if (!tts) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, {});
  const engineName = ENGINE_NAME[tts.engine]();
  const isLocal = !!tts.local;
  const localReady = isLocal ? !!tts.local?.ready : false;
  let statusText;
  let statusColor;
  if (tts.loading) {
    statusText = t("engineLoading");
    statusColor = t2.term;
  } else if (tts.keyRequired && tts.keyPresent === false) {
    statusText = t("engineMissingKey");
    statusColor = "var(--dsw-alias-state-warn-primary, #d29922)";
  } else if (tts.error) {
    statusText = engineDownText(tts.errorCode, tts.engine);
    statusColor = "var(--dsw-alias-state-error-primary)";
  } else if (isLocal && !localReady) {
    statusText = t("ttsModelsMissing");
    statusColor = "var(--dsw-alias-state-error-primary)";
  } else {
    statusText = t("engineReady");
    statusColor = "var(--dsw-alias-state-success-primary)";
  }
  const act = (kind) => {
    setActing(kind);
    setActError(null);
    void fetch(location.origin + BASE_PATH + (kind === "clean" ? "/models/clean" : "/models/download"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ engine: tts.engine }),
      signal: AbortSignal.timeout(15e3)
    }).then((res) => {
      setActError(res.ok ? null : t("modelActionFailed"));
    }).catch(() => setActError(t("modelActionFailed"))).finally(() => setTimeout(() => setActing(null), 1500));
  };
  const action = localReady ? "clean" : "download";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "2px 0 10px" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: t2.term }, children: engineName }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "span",
      {
        title: t("dataFlowHint"),
        style: {
          fontSize: 11,
          color: t2.term,
          padding: "0 6px",
          borderRadius: 6,
          background: "var(--dsw-alias-bg-layer-1)"
        },
        children: engineBadge(tts.engine)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, fontWeight: 600, color: statusColor }, children: tts.keyRequired && tts.keyPresent === false ? t("engineMissingKey") : tts.error ? t("engineUnavailableShort") : statusText }),
    tts.loading && tts.progress?.file && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      tts.progress.file,
      " ",
      tts.progress.percent,
      "%"
    ] }),
    isLocal && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        onClick: () => act(action),
        disabled: !!acting || tts.loading,
        style: {
          font: "inherit",
          fontSize: 12,
          cursor: tts.loading ? "default" : "pointer",
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 8,
          padding: "3px 10px",
          flexShrink: 0
        },
        title: action === "clean" ? t("ttsDeleteHint") : t("ttsDownloadHint"),
        children: acting ? acting === "clean" ? t("ttsDeleting") : t("ttsDownloading") : action === "clean" ? t("ttsDelete") : t("ttsDownload")
      }
    ),
    actError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", "aria-live": "polite", style: { fontSize: 11, color: "var(--dsw-alias-state-error-primary)", flexBasis: "100%" }, children: actError }) : null,
    tts.error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-state-error-primary)", flexBasis: "100%" }, children: tts.keyRequired && tts.keyPresent === false ? t("errApiKeyMissingHint") : tts.errorCode === "kokoro_needs_node" ? t("errKokoroNeedsNode") : tts.errorCode === "mimo_not_configured" ? t("errMimoKeyMissing") : tts.errorCode === "openai_not_configured" ? t("errOpenaiConfigMissing") : isThirdPartyEngine(tts.engine) ? t("errRemoteTts") : t("engineError") }),
      !isLocal && onSwitchLocal ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          onClick: onSwitchLocal,
          style: {
            font: "inherit",
            cursor: "pointer",
            color: t2.label,
            background: "var(--dsw-alias-bg-layer-2)",
            border: `1px solid ${t2.border}`,
            borderRadius: 8,
            padding: "3px 10px",
            flexShrink: 0
          },
          children: t("switchToLocalTts")
        }
      ) : null
    ] })
  ] });
}
function ModelStatusView() {
  const st = useModelsStatus();
  const [retrying, setRetrying] = (0, import_react2.useState)(null);
  const [actionError, setActionError] = (0, import_react2.useState)(null);
  const postModelAction = (path, body) => {
    void fetch(`${location.origin}${BASE_PATH}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15e3)
    }).then((res) => {
      setActionError(res.ok ? null : t("modelActionFailed"));
    }).catch(() => setActionError(t("modelActionFailed")));
  };
  const retry = (kind) => {
    setRetrying(kind);
    setActionError(null);
    postModelAction("/models/retry", { kind });
    setTimeout(() => setRetrying(null), 2e3);
  };
  const mkRow = (label, info, key, progressFor) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { width: 92, flexShrink: 0, fontSize: 12, color: t2.label }, children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0 }, children: info.disabledText ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: t2.term }, children: info.disabledText }) : info.ready ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-state-success-primary)", fontWeight: 600 }, children: t("modelsReady") }) : info.statusText ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: info.statusError ? "var(--dsw-alias-state-error-primary)" : t2.term }, children: info.statusText }) : progressFor && progressFor.file ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      t("modelsDownloading").replace("{file}", progressFor.file).replace("{percent}", String(progressFor.percent)),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { display: "block", height: 4, borderRadius: 99, background: t2.border, marginTop: 4, overflow: "hidden" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { display: "block", height: "100%", width: `${progressFor.percent}%`, background: "var(--dsw-alias-brand-primary)", transition: "width .3s" } }) })
    ] }) : info.failLatchMs !== void 0 && info.failLatchMs > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)" }, children: t("modelsFail").replace("{sec}", String(Math.ceil(info.failLatchMs / 1e3))) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      fmtMB(info.size),
      t("modelsMissing")
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        disabled: retrying === key || info.ready || !!info.disabledText || !!info.retryDisabled,
        onClick: () => retry(key),
        style: {
          font: "inherit",
          fontSize: 12,
          cursor: info.ready || info.retryDisabled ? "default" : "pointer",
          color: info.ready || info.retryDisabled ? t2.term : t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 8,
          padding: "3px 10px",
          opacity: info.ready || info.disabledText || info.retryDisabled ? 0.5 : 1,
          flexShrink: 0
        },
        title: t("modelsRetryHint"),
        children: retrying === key ? t("modelsRetrying") : t("modelsRetry")
      }
    )
  ] });
  const anyDownloading = !!st?.progress;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      style: {
        marginTop: 6,
        padding: "10px 14px",
        borderRadius: 10,
        border: `1px solid ${t2.border}`,
        background: "var(--dsw-alias-bg-layer-2)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, paddingBottom: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, fontWeight: 600, color: t2.label }, children: t("modelsTitle") }),
          anyDownloading && st?.progress && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
            st.progress.file,
            " ",
            st.progress.percent,
            "%"
          ] })
        ] }),
        (() => {
          const custom = st?.asr?.custom;
          const useCustom = custom?.target === "custom" || st?.asr?.source === "custom";
          if (!useCustom) {
            return mkRow(
              t("modelStreamingAsr") + (st?.asr?.lang ? ` \xB7 ${t(st.asr.lang === "en" ? "streamingAsrEn" : "streamingAsrZh")}` : ""),
              { ready: !!st?.asr?.ready, size: st?.asr?.files?.reduce((a, f) => a + f.size, 0) ?? 0, failLatchMs: st?.asr?.failLatchMs ?? 0 },
              "asr",
              anyDownloading ? st.progress : null
            );
          }
          const activeLabel = custom?.active === "custom" ? t("modelAsrSourceCustom") : custom?.active === "builtin" ? t("modelAsrSourceBuiltin") : t("modelAsrNoSource");
          const label = t("modelStreamingAsr") + " \xB7 " + t("modelAsrSourceCustom") + (custom?.active !== "custom" ? " (" + t("modelAsrActive") + ": " + activeLabel + ")" : "");
          if (custom?.state === "ready") {
            return mkRow(label, { ready: true, size: 0 }, "asr", null);
          }
          if (custom?.state === "loading") {
            return mkRow(label, { ready: false, size: 0, statusText: t("modelAsrCustomLoading"), retryDisabled: true }, "asr", null);
          }
          if (custom?.state === "failed") {
            return mkRow(label, { ready: false, size: 0, statusText: t("modelAsrCustomFailed"), statusError: true }, "asr", null);
          }
          if (custom?.state === "idle") {
            return mkRow(label, { ready: false, size: 0, statusText: t("modelAsrCustomIdle"), retryDisabled: true }, "asr", null);
          }
          return mkRow(label, { ready: false, size: 0, statusText: t("modelAsrNoSource") }, "asr", null);
        })(),
        mkRow(t("modelVad"), { ready: !!st?.vad?.ready, size: st?.vad?.size ?? 0, failLatchMs: st?.vad?.failLatchMs ?? 0 }, "vad", anyDownloading ? st.progress : null),
        mkRow(
          t("modelSense"),
          {
            ready: !!st?.sense?.ready,
            size: st?.sense?.size ?? 0,
            failLatchMs: st?.sense?.enabled ? st?.sense?.failLatchMs ?? 0 : 0,
            disabledText: st?.sense?.enabled ? void 0 : t("modelsDisabled")
          },
          "sense",
          anyDownloading ? st.progress : null
        ),
        actionError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { role: "status", "aria-live": "polite", style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)", lineHeight: "18px", padding: "2px 0" }, children: actionError }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px", paddingTop: 6 }, children: t("modelsHint") })
      ]
    }
  );
}
function VoiceSettingsCard({
  scope,
  defaultOpen = false
}) {
  const cardBodyId = React.useId();
  useLang();
  const runtimeBoot2 = React.useSyncExternalStore(subscribeRuntimeBoot, getRuntimeBoot, getRuntimeBoot);
  const [snap, setSnap] = (0, import_react2.useState)(() => scope.getSnapshot());
  const [collapsed, setCollapsed] = (0, import_react2.useState)(!defaultOpen);
  (0, import_react2.useEffect)(() => {
    const sync = () => setSnap({ ...scope.getSnapshot() });
    const unsubscribe = scope.subscribe(sync);
    sync();
    return unsubscribe;
  }, [scope]);
  const value = snap?.value ?? {};
  const unavailable = snap?.status === "unavailable" || snap?.status === "error";
  const [secretKeys, setSecretKeys] = (0, import_react2.useState)({ openaiApiKey: false, mimoApiKey: false, openaiApiKeys: {}, fromConfig: { openaiApiKey: false, mimoApiKey: false, openaiApiKeys: {} } });
  const boolMap = (v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
    const out = {};
    for (const k of Object.keys(v)) out[k] = Boolean(v[k]);
    return out;
  };
  const refreshSecretKeys = () => {
    void fetch(location.origin + BASE_PATH + "/settings", { signal: AbortSignal.timeout(8e3) }).then(
      (res) => res.ok ? res.json() : null
    ).then((data) => {
      if (data?.keys) {
        setSecretKeys({
          openaiApiKey: Boolean(data.keys.openaiApiKey),
          mimoApiKey: Boolean(data.keys.mimoApiKey),
          openaiApiKeys: boolMap(data.keys.openaiApiKeys),
          fromConfig: {
            openaiApiKey: Boolean(data.keysFromConfig?.openaiApiKey),
            mimoApiKey: Boolean(data.keysFromConfig?.mimoApiKey),
            openaiApiKeys: boolMap(data.keysFromConfig?.openaiApiKeys)
          }
        });
      }
    }).catch(() => void 0);
  };
  const hostPresetState = useHostPresets();
  const hostPresets = hostPresetState.presets;
  const [tab, setTab] = (0, import_react2.useState)("read");
  const [openaiAdvOpen, setOpenaiAdvOpen] = (0, import_react2.useState)(null);
  const headStatus = useModelsStatus();
  const effectiveVoice = () => {
    const pid = typeof value.openaiPreset === "string" ? value.openaiPreset : "";
    return resolvePresetVoice(value.voice, pid ? hostPresets?.[pid]?.voice : "");
  };
  (0, import_react2.useEffect)(() => {
    refreshSecretKeys();
  }, [value.ttsEngine]);
  const engine = asTtsEngineKind2(value.ttsEngine);
  const [edgeRaw, setEdgeRaw] = (0, import_react2.useState)(null);
  (0, import_react2.useEffect)(() => {
    if (engine !== "edge") return;
    let alive = true;
    void fetch(location.origin + BASE_PATH + "/voices").then((res) => res.ok ? res.json() : null).then((data) => {
      if (alive && Array.isArray(data?.voices) && data.voices.length > 0) setEdgeRaw(data.voices);
    }).catch(() => void 0);
    return () => {
      alive = false;
    };
  }, [engine]);
  const presetVoiceList = engine === "openai" && typeof value.openaiPreset === "string" && value.openaiPreset ? hostPresets?.[value.openaiPreset]?.voices ?? [] : [];
  const voiceOptions = engine === "edge" ? edgeRaw ? edgeAllOptions(edgeRaw, activeLocale()) : edgeCommonOptions() : engine === "kokoro" ? kokoroOptions() : engine === "openai" ? presetVoiceList.map((v) => ({ v, label: presetVoiceLabel(v) })) : engine === "mimo" ? [...MIMO_VOICES].map((v) => ({ v, label: v })) : vitsOptions();
  const switchPreset = (next) => {
    const list = hostPresets?.[next]?.voices;
    const cur = String(value.voice ?? "").trim();
    void Promise.resolve(scope.set("openaiPreset", next)).then((ok) => {
      if (ok === false) return;
      if (Array.isArray(list) && cur !== "" && !list.includes(cur)) void scope.set("voice", "");
    });
  };
  const switchToLocalKokoro = () => {
    void Promise.resolve(scope.set("ttsEngine", "kokoro")).then((ok) => {
      if (ok !== false) void scope.set("voice", ENGINE_DEFAULT_VOICE["kokoro"] ?? "zf_xiaobei");
    });
  };
  const curPresetId = typeof value.openaiPreset === "string" ? value.openaiPreset : "";
  const isKnownOpenaiPreset = hostPresets !== null && curPresetId !== "" && curPresetId !== "custom" && Object.hasOwn(hostPresets, curPresetId);
  const hasOpenaiOverrides = Boolean(String(value.openaiBaseUrl ?? "").trim() || String(value.openaiModel ?? "").trim());
  (0, import_react2.useEffect)(() => setOpenaiAdvOpen(null), [curPresetId]);
  const showOpenaiAdv = !isKnownOpenaiPreset || (openaiAdvOpen ?? hasOpenaiOverrides);
  if (snap?.status === "loading") {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dshvm-settings": "card", role: "status", "aria-busy": "true", style: { ...cardStyle, padding: "14px 18px" }, children: t("settingsLoading") });
  }
  if (unavailable) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { "data-dshvm-settings": "card", style: { color: t2.term, fontSize: 12, padding: "14px 18px", ...cardStyle }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)" }, children: t("configUnavailable") }),
      t("configUnavailableNote")
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { "data-dshvm-settings": "card", style: cardStyle, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: focusVisibleCss }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-expanded": !collapsed, "aria-controls": cardBodyId, onClick: () => setCollapsed((c) => !c), style: { ...setHeader, background: collapsed ? "transparent" : t2.bgOpen }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "span",
        {
          "aria-hidden": "true",
          style: {
            width: 30,
            height: 30,
            borderRadius: 8,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            background: "color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent)",
            color: "var(--dsw-alias-brand-primary)"
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: 15, height: 15, fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "5.5", y: "1.8", width: "5", height: "8.2", rx: "2.5" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.2 7.5a4.8 4.8 0 0 0 9.6 0M8 12.3v2" })
          ] })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: setHeadText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: setName, children: t("stateVoiceMode") }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "span",
          {
            style: { ...setDesc, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" },
            title: t("settingsCardDesc"),
            children: collapsed ? `${ENGINE_NAME[engine]()} \xB7 ${(String(value.voice ?? "").trim() || (engine === "openai" ? effectiveVoice() : "")).trim() || "\u2014"} \xB7 ${!headStatus?.tts ? "\u2026" : headStatus.tts.loading ? t("engineLoading") : headStatus.tts.keyRequired && headStatus.tts.keyPresent === false ? t("engineMissingKey") : headStatus.tts.error ? engineDownText(headStatus.tts.errorCode, headStatus.tts.engine) : headStatus.tts.local && !headStatus.tts.local.ready ? t("ttsModelsMissing") : t("engineReady")}` : t("settingsCardDesc")
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { ...setChevron, transform: collapsed ? "rotate(0deg)" : "rotate(180deg)" }, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: 14, height: 14, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { fill: "currentColor", d: "M4 6l4 4 4-4z" }) }) })
    ] }),
    !collapsed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { id: cardBodyId, style: setBody, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EffectivePending, { effective: runtimeBoot2, value, ready: snap?.status === "ready" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 4 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SegmentTabs, { active: tab, onChange: setTab }),
        tab === "input" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "tabpanel", "aria-label": t("segInput"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { first: true, children: t("secInteraction") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Row, { name: "mode", desc: t("descMode"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              SegGroup,
              {
                score: scope,
                field: "mode",
                value: value.mode,
                options: [
                  { v: "toggle", label: t("modeToggle") },
                  { v: "hold", label: t("modeHold") },
                  { v: "once", label: t("modeOnce") }
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11.5, lineHeight: "17px", color: t2.term }, children: value.mode === "hold" ? t(IS_MAC_UI ? "modeInlineHoldMac" : "modeInlineHold", {
              release: t(value.autoSend === false ? "releaseToDraft" : "releaseToSend")
            }) : value.mode === "once" ? t("modeInlineOnce") : IS_MAC_UI ? t("modeInlineToggleMac") : t("modeInlineToggle") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "wakeWord", desc: t("descWakeWord"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TextField, { score: scope, field: "wakeWord", value: value.wakeWord ?? "", placeholder: t("wakePlaceholder") }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "autoSend", desc: t("descAutoSend"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "autoSend", checked: value.autoSend !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("secInterrupt") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "interruptLevel", desc: t("descInterrupt"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "interruptLevel",
              value: value.interruptLevel,
              options: [
                { v: 0, label: t("sev0") },
                { v: 1, label: t("sev1") },
                { v: 2, label: t("sev2") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Row, { name: "bargeInMode", desc: t("descBargeIn"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              SegGroup,
              {
                score: scope,
                field: "bargeInMode",
                value: value.bargeInMode,
                options: [
                  { v: "detect", label: t("bargeInDetect") },
                  { v: "auto", label: t("bargeInAuto") },
                  { v: "manual", label: t("bargeInManual") }
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11.5, lineHeight: "17px", color: t2.term }, children: value.bargeInMode === "auto" ? t("bargeInInlineAuto") : value.bargeInMode === "manual" ? IS_MAC_UI ? t("bargeInInlineManualMac") : t("bargeInInlineManual") : t("bargeInInlineDetect") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "silenceMs", desc: t("descSilence"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(NumberField, { score: scope, field: "silenceMs", value: value.silenceMs ?? 1500, min: 500, max: 3e4, step: 100 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("secShortcut") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "shortcut", desc: t("descShortcut"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShortcutField, { score: scope, field: "shortcut", value: value.shortcut ?? "" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "composerShortcut", desc: t("descComposerShortcut"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShortcutField, { score: scope, field: "composerShortcut", value: value.composerShortcut ?? "Alt+Enter" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0 6px" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { flex: 1, fontSize: 11, lineHeight: "17px", color: "var(--dsw-alias-label-tertiary)", display: "flex", flexDirection: "column", gap: 3 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t("shortcutNote") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(IS_MAC_UI ? "shortcutBuiltInNoteMac" : "shortcutBuiltInNote", {
                release: t(value.autoSend === false ? "releaseToDraft" : "releaseToSend")
              }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                onClick: () => {
                  void Promise.all([
                    Promise.resolve(scope.set("shortcut", "Ctrl+Shift+V")),
                    Promise.resolve(scope.set("composerShortcut", "Alt+Enter"))
                  ]).finally(() => {
                    try {
                      window.dispatchEvent(new Event("dshvm-settings-changed"));
                    } catch {
                    }
                  });
                },
                style: {
                  flexShrink: 0,
                  height: 26,
                  padding: "0 10px",
                  borderRadius: 6,
                  border: "1px solid var(--dsw-alias-border-l3)",
                  background: "transparent",
                  color: "var(--dsw-alias-label-secondary)",
                  fontSize: 12,
                  cursor: "pointer"
                },
                children: t("shortcutReset")
              }
            )
          ] })
        ] }) : null,
        tab === "read" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "tabpanel", "aria-label": t("segReadAloud"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "readAloud", desc: t("descReadAloud"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "readAloud",
              value: value.readAloud ?? "voice",
              options: [
                { v: "voice", label: t("readAloudVoice") },
                { v: "always", label: t("readAloudAlways") },
                { v: "off", label: t("readAloudOff") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("secRead") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "ttsEngine", desc: t("descTtsEngine"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "ttsEngine",
              value: engine,
              options: TTS_ENGINE_KINDS2.map((k) => ({ v: k, label: ENGINE_NAME[k]() })),
              onSelect: (v) => {
                if (v !== engine) {
                  void scope.set("voice", ENGINE_DEFAULT_VOICE[String(v)] ?? "zh-CN-XiaoxiaoNeural");
                }
              }
            }
          ) }),
          engine === "kokoro" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "kokoroModel", desc: t("descKokoroModel"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "kokoroModel",
              value: value.kokoroModel,
              options: [
                { v: "int8", label: t("kokoroModelInt8") },
                { v: "fp32", label: t("kokoroModelFp32") }
              ]
            }
          ) }),
          engine === "mimo" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "mimoApiKey", desc: t("descMimoApiKey"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SecretField,
            {
              score: scope,
              field: "mimoApiKey",
              saved: secretKeys.mimoApiKey,
              configOnly: secretKeys.fromConfig.mimoApiKey,
              onChanged: refreshSecretKeys
            }
          ) }),
          engine === "openai" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "openaiPreset", desc: `${t("descOpenaiPreset")} ${t("presetKeyNote")}`, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              OpenAiPresetSection,
              {
                score: scope,
                value: value.openaiPreset,
                presets: hostPresets,
                onReloadPresets: hostPresetState.reload,
                onSwitch: switchPreset
              }
            ) }),
            isKnownOpenaiPreset ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "openaiApiKeys", desc: t("descOpenaiApiKeys"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              PresetKeyField,
              {
                score: scope,
                presetId: curPresetId,
                map: value.openaiApiKeys !== null && typeof value.openaiApiKeys === "object" && !Array.isArray(value.openaiApiKeys) ? value.openaiApiKeys : {},
                saved: Boolean(secretKeys.openaiApiKeys[curPresetId]),
                fromConfig: Boolean(secretKeys.fromConfig.openaiApiKeys[curPresetId]),
                requiresKey: !curPresetId.startsWith("selfhosted-"),
                onChanged: refreshSecretKeys
              }
            ) }) : null,
            isKnownOpenaiPreset ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { padding: "4px 0 6px" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                type: "button",
                "aria-expanded": showOpenaiAdv,
                onClick: () => setOpenaiAdvOpen(!showOpenaiAdv),
                style: {
                  appearance: "none",
                  border: "none",
                  background: "transparent",
                  padding: "2px 0",
                  font: "inherit",
                  fontSize: 12,
                  color: "var(--dsw-alias-label-secondary)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", style: { fontSize: 10, display: "inline-block", transform: showOpenaiAdv ? "rotate(90deg)" : "rotate(0deg)", transition: "transform .14s ease" }, children: "\u25B6" }),
                  t(showOpenaiAdv ? "openaiAdvancedHide" : "openaiAdvancedShow")
                ]
              }
            ) }) : null,
            showOpenaiAdv ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "openaiBaseUrl", desc: t("descOpenaiBaseUrl"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                TextField,
                {
                  score: scope,
                  field: "openaiBaseUrl",
                  value: value.openaiBaseUrl,
                  placeholder: curPresetId && hostPresets?.[curPresetId]?.baseUrl || "https://api.openai.com/v1"
                }
              ) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "openaiModel", desc: t("descOpenaiModel"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                TextField,
                {
                  score: scope,
                  field: "openaiModel",
                  value: value.openaiModel,
                  placeholder: curPresetId && hostPresets?.[curPresetId]?.model || "gpt-4o-mini-tts"
                }
              ) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "openaiApiKey", desc: t("descOpenaiApiKey"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                SecretField,
                {
                  score: scope,
                  field: "openaiApiKey",
                  saved: secretKeys.openaiApiKey,
                  configOnly: secretKeys.fromConfig.openaiApiKey,
                  onChanged: refreshSecretKeys
                }
              ) })
            ] }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            Row,
            {
              name: "voice",
              desc: (engine === "edge" ? t("descVoice") : engine === "kokoro" ? t("descVoiceKokoro") : engine === "openai" ? t("descVoiceOpenai") : engine === "mimo" ? t("descVoiceMimo") : t("descVoiceLocal")) + voiceLangHint(engine, String(value.voice ?? "")),
              children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                VoiceSelect,
                {
                  score: scope,
                  field: "voice",
                  value: value.voice ?? "",
                  options: voiceOptions,
                  placeholder: engine === "openai" ? effectiveVoice() : ENGINE_DEFAULT_VOICE[engine] || "zh-CN-XiaoxiaoNeural",
                  emptyDefaultLabel: engine === "openai" ? t("voiceServerDefaultOption") : void 0,
                  showCustom: isCloudEngine(engine),
                  footer: (v) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                    VoicePreviewButton,
                    {
                      voice: v || effectiveVoice() || ENGINE_DEFAULT_VOICE[engine] || "",
                      rate: Number(value.rate ?? 1.1),
                      allowEmptyVoice: engine === "openai"
                    }
                  )
                }
              )
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "rate", desc: t("descRate"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(NumberField, { score: scope, field: "rate", value: value.rate ?? 1.1, min: 0.5, max: 2, step: 0.1 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "div",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: 8,
                margin: "8px 0 4px",
                padding: "12px 14px",
                border: `1px solid ${t2.border}`,
                borderRadius: 10,
                background: "var(--dsw-alias-bg-layer-2)",
                minWidth: 0
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EngineStatusInline, { onSwitchLocal: switchToLocalKokoro }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  SelfTestSection,
                  {
                    voice: effectiveVoice() || ENGINE_DEFAULT_VOICE[engine] || "",
                    rate: Number(value.rate ?? 1.1),
                    engine,
                    onSwitchLocal: switchToLocalKokoro
                  }
                )
              ]
            }
          )
        ] }) : null,
        tab === "display" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "tabpanel", "aria-label": t("segDisplay"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "showCaptions", desc: t("descShowCaptions"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "showCaptions", checked: value.showCaptions !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "captionFontSize", desc: t("descCaptionFontSize"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "captionFontSize",
              value: value.captionFontSize ?? 0,
              options: [
                { v: 0, label: t("captionSizeS") },
                { v: 1, label: t("captionSizeM") },
                { v: 2, label: t("captionSizeL") },
                { v: 3, label: t("captionSizeXL") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "captionMaxWidth", desc: t("descCaptionMaxWidth"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "captionMaxWidth",
              value: value.captionMaxWidth ?? 1,
              options: [
                { v: 0, label: t("captionWidth50") },
                { v: 1, label: t("captionWidth70") },
                { v: 2, label: t("captionWidth90") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "showStatusBar", desc: t("descShowStatusBar"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "showStatusBar", checked: value.showStatusBar !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "autoResume", desc: t("descAutoResume"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "autoResume", checked: Boolean(value.autoResume), score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "toolBeep", desc: t("descToolBeep"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "toolBeep", checked: Boolean(value.toolBeep), score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "idleTimeoutMinutes", desc: t("descIdle"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(NumberField, { score: scope, field: "idleTimeoutMinutes", value: value.idleTimeoutMinutes ?? 5, min: 1, max: 120, step: 1 }) })
        ] }) : null,
        tab === "advanced" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "tabpanel", "aria-label": t("segAdvanced"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { first: true, children: t("secRecognition") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "streamingAsrModel", desc: t("descStreamingAsrModel"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            SegGroup,
            {
              score: scope,
              field: "streamingAsrModel",
              value: value.streamingAsrModel === "en" ? "en" : "zh",
              options: [
                { v: "zh", label: t("streamingAsrZh") },
                { v: "en", label: t("streamingAsrEn") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "senseVoice", desc: t("descSenseVoice"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "senseVoice", checked: value.senseVoice !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "senseITN", desc: t("descSenseITN"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "senseITN", checked: value.senseITN !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "noiseSuppression", desc: t("descNoiseSuppression"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "noiseSuppression", checked: value.noiseSuppression !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "spokenFormat", desc: t("descSpokenFormat"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "spokenFormat", checked: value.spokenFormat !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "llmCorrect", desc: t("descLlmCorrect"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "llmCorrect", checked: value.llmCorrect === true, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "llmCorrectProvider", desc: t("descLlmCorrectProvider"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            TextField,
            {
              score: scope,
              field: "llmCorrectProvider",
              value: value.llmCorrectProvider ?? "",
              placeholder: t("llmCorrectProviderPlaceholder")
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "llmCorrectModel", desc: t("descLlmCorrectModel"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            TextField,
            {
              score: scope,
              field: "llmCorrectModel",
              value: value.llmCorrectModel ?? "",
              placeholder: t("llmCorrectModelPlaceholder")
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "llmCorrectReasoningEffort", desc: t("descLlmCorrectReasoningEffort"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            TextField,
            {
              score: scope,
              field: "llmCorrectReasoningEffort",
              value: value.llmCorrectReasoningEffort ?? "",
              placeholder: t("llmCorrectReasoningEffortPlaceholder")
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("segTuning") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "echoGateDb", desc: t("descEchoGate"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(NumberField, { score: scope, field: "echoGateDb", value: value.echoGateDb ?? 6, min: 3, max: 12, step: 1 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "backchannelYield", desc: t("descBackchannelYield"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "backchannelYield", checked: value.backchannelYield !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "bargeInSalvage", desc: t("descBargeInSalvage"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckRow, { field: "bargeInSalvage", checked: value.bargeInSalvage !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "yieldMs", desc: t("descYieldMs"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(NumberField, { score: scope, field: "yieldMs", value: value.yieldMs ?? 1500, min: 500, max: 3e3, step: 100 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("segReplacements") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            ReplacementsSection,
            {
              rules: value.asrReplacements,
              onChange: (next) => scope.set("asrReplacements", next)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GroupTitle, { children: t("secModel") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Row, { name: "modelHost", desc: t("descModelHost"), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectField, { score: scope, field: "modelHost", value: value.modelHost ?? "", options: hostOptions(), placeholder: "https://..." }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: t2.term, lineHeight: "18px", padding: "4px 0 8px" }, children: t("settingsEffectiveNote") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ModelStatusView, {})
        ] }) : null
      ] })
    ] })
  ] });
}

// src/settings-http-scope.ts
var SETTINGS_URL = "/voice-mode/settings";
var RETRY_BASE_MS = 500;
var RETRY_MAX_MS = 1e4;
var REQUEST_TIMEOUT_MS = 8e3;
function createHttpScope(origin = location.origin, fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS) {
  let snap = { status: "loading", value: {} };
  const subs = /* @__PURE__ */ new Set();
  let inFlight = false;
  let writing = 0;
  let writeGen = 0;
  let writeSeq = 0;
  let writeChain = Promise.resolve();
  let pendingReload = false;
  let disposed = false;
  let retryTimer = null;
  let retryDelay = 0;
  const emit = (next) => {
    snap = next;
    for (const fn of [...subs]) {
      try {
        fn();
      } catch (e) {
        console.warn("[dsh-voice-mode] settings scope subscriber failed: " + redactSecrets(e));
      }
    }
  };
  const clearRetry = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };
  const load = async () => {
    if (disposed) return;
    if (inFlight) {
      pendingReload = true;
      return;
    }
    inFlight = true;
    clearRetry();
    const myGen = writeGen;
    try {
      const res = await fetchImpl(origin + SETTINGS_URL, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      retryDelay = 0;
      if (!disposed && writing === 0 && myGen === writeGen) emit({ status: "ready", value: data.value ?? {} });
    } catch {
      if (!disposed && writing === 0 && myGen === writeGen) emit({ status: "unavailable", value: snap.value });
      scheduleRetry();
    } finally {
      inFlight = false;
      if (pendingReload) {
        pendingReload = false;
        if (!disposed && subs.size > 0) void load();
      }
    }
  };
  const scheduleRetry = () => {
    if (disposed || subs.size === 0 || retryTimer !== null) return;
    retryDelay = retryDelay === 0 ? RETRY_BASE_MS : Math.min(retryDelay * 2, RETRY_MAX_MS);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void load();
    }, retryDelay);
  };
  const onFocus = () => {
    if (subs.size > 0) void load();
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", onFocus);
  }
  const scope = {
    getSnapshot: () => snap,
    subscribe(fn) {
      const first = subs.size === 0;
      subs.add(fn);
      if (first) {
        retryDelay = 0;
        void load();
      }
      return () => {
        subs.delete(fn);
        if (subs.size === 0) clearRetry();
      };
    },
    async set(field, value) {
      if (disposed) return false;
      const before = snap;
      const mySeq = ++writeSeq;
      writing++;
      emit({ status: "ready", value: { ...snap.value, [field]: value } });
      const runPost = async () => {
        let ok = false;
        try {
          if (disposed) return false;
          const res = await fetchImpl(origin + SETTINGS_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ [field]: value }),
            signal: AbortSignal.timeout(timeoutMs)
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (!disposed && mySeq === writeSeq) emit({ status: "ready", value: data.value ?? before.value });
          ok = true;
        } catch {
          if (!disposed && mySeq === writeSeq) emit(before);
        } finally {
          writing--;
          writeGen++;
        }
        if (!ok && !disposed && writing === 0) await load();
        return ok;
      };
      const p = writeChain.then(runPost, runPost);
      writeChain = p.then(() => void 0, () => void 0);
      return p;
    },
    dispose: () => {
      disposed = true;
      pendingReload = false;
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("focus", onFocus);
      }
      clearRetry();
    }
  };
  return scope;
}

// src/once-hint.ts
var shownInMemory = /* @__PURE__ */ new Set();
function takeOnceHint(key, storage) {
  if (shownInMemory.has(key)) return false;
  shownInMemory.add(key);
  try {
    const store = storage ?? localStorage;
    if (store.getItem(key) === "1") return false;
    store.setItem(key, "1");
  } catch {
  }
  return true;
}

// src/client.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var isSpeechTrueCount = 0;
var interruptFirstAt = 0;
var isSpeechFalseRun = 0;
var lastReenterAt = 0;
var MAX_STASHED_DRAFTS = 16;
function containsOwnedDraftCandidate(draft, candidate) {
  const needle = candidate.trim().normalize("NFC");
  if (!needle) return false;
  const text = draft.trim().normalize("NFC");
  if (!text) return false;
  const isWord = (ch) => !!ch && /[\p{L}\p{M}\p{N}_]/u.test(ch);
  const isCJK = (ch) => !!ch && /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u.test(ch);
  const isMark = (ch) => !!ch && /\p{M}/u.test(ch);
  const charAt = (index) => {
    if (index < 0 || index >= text.length) return void 0;
    let start = index;
    const code = text.charCodeAt(index);
    if (code >= 56320 && code <= 57343 && index > 0) start--;
    const cp = text.codePointAt(start);
    return cp === void 0 ? void 0 : String.fromCodePoint(cp);
  };
  const stepBack = (index) => {
    if (index <= 0) return -1;
    let i = index - 1;
    const code = text.charCodeAt(i);
    if (code >= 56320 && code <= 57343 && i > 0) i--;
    return i;
  };
  const graphemeBaseBefore = (index) => {
    let i = index;
    while (i > 0) {
      const start = stepBack(i);
      if (start < 0) return void 0;
      const ch = charAt(start);
      if (!ch) return void 0;
      if (!isMark(ch)) return ch;
      i = start;
    }
    return void 0;
  };
  const needleChars = Array.from(needle);
  const needleFirst = needleChars[0];
  const needleLast = needleChars[needleChars.length - 1];
  const segmenter = Intl?.Segmenter ? new Intl.Segmenter(void 0, { granularity: "grapheme" }) : null;
  if (!segmenter) return text.includes(needle);
  const boundaries = /* @__PURE__ */ new Set();
  for (const part of segmenter.segment(text)) boundaries.add(part.index);
  boundaries.add(text.length);
  let at = text.indexOf(needle);
  while (at >= 0) {
    if (!boundaries.has(at) || !boundaries.has(at + needle.length)) {
      at = text.indexOf(needle, at + 1);
      continue;
    }
    const atEnd = at + needle.length === text.length;
    const before = graphemeBaseBefore(at);
    const after = atEnd ? void 0 : charAt(at + needle.length);
    const leftOk = at === 0 || !isWord(before) || !isWord(needleFirst) || isCJK(before);
    const rightOk = !isMark(after) && (atEnd || !isWord(after) || !isWord(needleLast) || isCJK(after) || isCJK(needleLast));
    if (leftOk && rightOk) return true;
    at = text.indexOf(needle, at + 1);
  }
  return false;
}
var stashedSessionDrafts = /* @__PURE__ */ new Map();
var stashedTailCleanups = /* @__PURE__ */ new Map();
function rememberTailCleanup(sessionId, preview) {
  if (!sessionId || !preview?.tail) return;
  stashedTailCleanups.delete(sessionId);
  stashedTailCleanups.set(sessionId, preview);
  while (stashedTailCleanups.size > MAX_STASHED_DRAFTS) {
    const oldest = stashedTailCleanups.keys().next().value;
    if (oldest === void 0) break;
    stashedTailCleanups.delete(oldest);
  }
}
var EMPTY_OCCURRENCES = [];
var draftListeners = /* @__PURE__ */ new Set();
function stashSessionDraft(sessionId, text, manual = false, preview) {
  const clean2 = text.trim();
  if (!sessionId || !clean2) return;
  const prev = stashedSessionDrafts.get(sessionId);
  stashedSessionDrafts.delete(sessionId);
  stashedSessionDrafts.set(sessionId, {
    text: composeDraft(prev?.text ?? "", "", clean2),
    manual: manual || !!prev?.manual,
    preview: prev?.preview ?? preview
  });
  while (stashedSessionDrafts.size > MAX_STASHED_DRAFTS) {
    const oldest = stashedSessionDrafts.keys().next().value;
    if (oldest === void 0) break;
    stashedSessionDrafts.delete(oldest);
  }
  for (const notify of draftListeners) notify(sessionId);
}
function retainFinal(sid, text) {
  stashSessionDraft(sid, text, true);
}
var INT_CONFIRM_FRAMES = { 0: 3, 1: 2, 2: 1 };
var presetVoiceCache = null;
async function fetchPresetVoice(presetId) {
  if (!presetVoiceCache) {
    try {
      const res = await fetch(`${BASE_PATH2}/presets`);
      if (!res.ok) return null;
      const data = await res.json();
      const next = {};
      for (const [id, p] of Object.entries(data.presets ?? {})) {
        if (typeof p?.voice === "string") next[id] = p.voice;
      }
      presetVoiceCache = next;
    } catch {
      return null;
    }
  }
  return presetVoiceCache[presetId] ?? null;
}
var inject = ["slots", "sessions"];
var TELEMETRY_VIEW = [
  { stage: "utterance-end", key: "telUtteranceEnd" },
  { stage: "endpoint-fired", key: "telEndpoint" },
  { stage: "submitted", key: "telSubmitted" },
  { stage: "final-ready", key: "telFinalReady" },
  { stage: "first-llm-token", key: "telFirstTokenLabel" },
  { stage: "first-sentence-text", key: "telFirstSentence" },
  { stage: "first-tts-chunk", key: "telFirstChunk" },
  { stage: "first-audio-played", key: "telFirstPlayed" }
];
function telemetryDeltas(tel) {
  const out = [];
  let prev;
  for (const { stage } of TELEMETRY_VIEW) {
    const at = tel[stage];
    if (typeof at !== "number") {
      prev = void 0;
      continue;
    }
    if (prev !== void 0) out.push(`${stage}=${Math.round(at - prev)}ms`);
    prev = at;
  }
  return out;
}
var BUILD_TAG = (() => {
  const v = globalThis.__DSHVM_BUILD_TAG__;
  return typeof v === "string" && v ? v : "unknown";
})();
var TELEMETRY_FLAG = "dsh-voice-mode.telemetry";
var telemetryEnabled = (() => {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(TELEMETRY_FLAG) === "1";
  } catch {
    return false;
  }
})();
console.log("[dsh-voice] build=" + BUILD_TAG);
var debugLog = (event, fields = {}) => {
  if (!telemetryEnabled) return;
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(4)) : v;
  }
  console.log("[dsh-voice]", event, JSON.stringify(out));
};
var tk = (key) => t(key);
var beepCtx = null;
function playToolBeep() {
  try {
    if (!beepCtx) beepCtx = new AudioContext();
    void beepCtx.resume?.();
    const ctx = beepCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {
  }
}
var exitModeExternal = null;
var SAMPLE_RATE_16K = 16e3;
var ECHO_DELAY_MS = 0;
var AUTO_SEND_EXTRA_MS = 1200;
var ECHO_TAIL_MS = 400;
var TOGGLE_TIMEOUT_MS = 8e3;
var WAVE_BARS = 14;
var BASE_PATH2 = "/voice-mode";
function displaySettings(c) {
  return {
    readAloud: c.readAloud === "always" || c.readAloud === "off" ? c.readAloud : "voice",
    showCaptions: c.showCaptions !== false,
    showStatusBar: c.showStatusBar !== false
  };
}
var STOP_READING_LINE = Number.MAX_SAFE_INTEGER;
var REPLAY_HISTORY_MAX = 12;
var REPLAY_HISTORY_BYTES_MAX = 4 * 1024 * 1024;
var REPLAY_SEQ_BASE = 1e9;
function getTabId(fresh = false) {
  const KEY = "dshvm-tabId";
  const make = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    let id = fresh ? null : sessionStorage.getItem(KEY);
    if (!id) {
      id = make();
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return make();
  }
}
var TAB_ID = getTabId();
var BUS_GEN_KEY = "__dshvmBusGen";
var focusOwnerSeq = 0;
var settingsScopeInvalidate = null;
function parseShortcut(s) {
  const parts = (s || "").split("+");
  const mods = { ctrl: false, shift: false, alt: false, meta: false };
  let key = "";
  for (const raw of parts) {
    const t3 = raw.trim().toLowerCase();
    if (t3 === "ctrl" || t3 === "control") mods.ctrl = true;
    else if (t3 === "shift") mods.shift = true;
    else if (t3 === "alt" || t3 === "option") mods.alt = true;
    else if (t3 === "meta" || t3 === "cmd" || t3 === "command") mods.meta = true;
    else if (t3.length === 1 && /^[a-z0-9]$/.test(t3)) {
      if (key) return null;
      key = t3;
    } else if (t3 === "enter" || t3 === "space" || t3 === "tab") {
      if (key) return null;
      key = t3;
    } else return null;
  }
  if (!key) return null;
  if (!mods.ctrl && !mods.shift && !mods.alt && !mods.meta) return null;
  return { ...mods, key };
}
var AUTO_RESUME_HINT_KEY = "dshvm-autoresume-hint-seen";
var FIRST_USE_HINT_KEY = "dshvm-first-use-hint-seen";
function getLastVoiceSession() {
  try {
    return localStorage.getItem("dshvm-last-voice");
  } catch {
    return null;
  }
}
function setLastVoiceSession(id) {
  try {
    if (id) localStorage.setItem("dshvm-last-voice", id);
    else localStorage.removeItem("dshvm-last-voice");
  } catch {
  }
}
function apply(ctx) {
  ctx.effect(() => bindLocale(ctx.get?.("locale")), "dsh-voice-mode: locale dictionaries");
  const bus = createVoiceBus(void 0, ctx);
  ctx.effect(() => () => bus.dispose(), "dsh-voice-mode: voice bus");
  if (typeof document !== "undefined") {
    ctx.effect(() => {
      const resumeAudio = () => bus.warmAudio();
      document.addEventListener("pointerdown", resumeAudio, { passive: true });
      document.addEventListener("keydown", resumeAudio, { passive: true });
      return () => {
        document.removeEventListener("pointerdown", resumeAudio);
        document.removeEventListener("keydown", resumeAudio);
      };
    }, "dsh-voice-mode: audio gesture resume");
  }
  const SLOT_ACTIVITY_PRIORITY = -10;
  const injectSlot = (key, setup) => {
    const slots = ctx.slots;
    if (!slots?.inject) return;
    try {
      slots.inject(key, () => {
        try {
          return setup();
        } catch (error) {
          console.warn(`[dsh-voice-mode] slot ${key} registration failed (isolated; other slots unaffected)`, redactSecrets(String(error)));
          return void 0;
        }
      });
    } catch (error) {
      console.warn(`[dsh-voice-mode] slot ${key} inject failed (isolated; other slots unaffected)`, redactSecrets(String(error)));
    }
  };
  const activity = { declared: false, mounted: 0, listeners: /* @__PURE__ */ new Set() };
  const activityChanged = () => activity.listeners.forEach((fn) => fn());
  const ActivityMic = (props) => {
    (0, import_react3.useEffect)(() => {
      activity.mounted++;
      activityChanged();
      return () => {
        activity.mounted--;
        activityChanged();
      };
    }, []);
    return React2.createElement(MicButton, props);
  };
  const RightMic = (props) => {
    const [show, setShow] = (0, import_react3.useState)(() => !activity.declared);
    (0, import_react3.useEffect)(() => {
      let timer;
      const evaluate = () => {
        clearTimeout(timer);
        if (!activity.declared) setShow(true);
        else if (activity.mounted > 0) setShow(false);
        else timer = setTimeout(() => setShow(!activity.declared || activity.mounted === 0), 1500);
      };
      activity.listeners.add(evaluate);
      evaluate();
      return () => {
        activity.listeners.delete(evaluate);
        clearTimeout(timer);
      };
    }, []);
    return show ? React2.createElement(MicButton, props) : null;
  };
  injectSlot("conversation.input.activity", () => {
    let dispose;
    try {
      dispose = ctx.slots.register(
        {
          name: "conversation.input.activity",
          id: "voice-mode",
          priority: SLOT_ACTIVITY_PRIORITY,
          inject: () => ({ bus, scope })
        },
        ActivityMic
      );
    } catch (error) {
      activity.declared = false;
      activityChanged();
      throw error;
    }
    activity.declared = true;
    activityChanged();
    return () => {
      activity.declared = false;
      activityChanged();
      dispose?.();
    };
  });
  injectSlot(
    "conversation.input.right",
    () => ctx.slots.register(
      {
        name: "conversation.input.right",
        id: "voice-mode",
        order: 80,
        inject: () => ({ bus, scope })
      },
      RightMic
    )
  );
  injectSlot(
    "conversation.input.dock",
    () => ctx.slots.register(
      {
        name: "conversation.input.dock",
        id: "voice-mode-status",
        order: 10,
        inject: () => ({ bus })
      },
      VoiceStatusBar
    )
  );
  injectSlot(
    "shell.overlay",
    () => ctx.slots.register(
      {
        name: "shell.overlay",
        id: "voice-mode-overlay",
        order: 100,
        inject: () => ({ bus })
      },
      VoiceOverlay
    )
  );
  const settingsScope = ctx.get?.("settingsScope");
  let scope;
  if (settingsScope) {
    scope = settingsScope.bind({ namespace: "voice-mode" });
    settingsScopeInvalidate = null;
  } else {
    const raw = createHttpScope();
    const bridge = createScopeBridge(raw);
    scope = bridge.scope;
    settingsScopeInvalidate = bridge.invalidate;
    registerScopeDispose(ctx, raw);
  }
  injectSlot(
    "settings.plugin.item",
    () => ctx.slots.register(
      {
        name: "settings.plugin.item",
        id: "voice-mode",
        key: "voice-mode",
        order: 100,
        // M13：函数形式（与下方 settings.section 注册一致）——注册时求值会把
        // 切换语言前的旧文案冻在菜单里；函数形式每次渲染读当前语言。
        label: () => t("stateVoiceMode")
      },
      () => React2.createElement(VoiceSettingsCard, { scope })
    )
  );
  injectSlot(
    "settings.section",
    () => ctx.slots.register(
      { name: "settings.section", id: "voice-mode", order: 100, label: () => t("stateVoiceMode") },
      () => React2.createElement(VoiceSettingsCard, { scope, defaultOpen: true })
    )
  );
  injectSlot(
    "plugins.bundle.config",
    () => ctx.slots.register(
      { name: "plugins.bundle.config", key: "dsh-voice-mode" },
      (props) => props?.view === "summary" ? React2.createElement("span", null, t("settingsCardDesc")) : React2.createElement(VoiceSettingsCard, { scope })
    )
  );
}
function createAudioEngine(setUi, onPlayed, onPlaybackRef, onAllPlayed) {
  const pending = [];
  const fallbackAudio = new Audio();
  let fallback = false;
  let decodeFailStreak = 0;
  let fallbackBusy = false;
  let activeFallbackUrl = null;
  let fallbackGen = 0;
  const revokeFallbackUrl = () => {
    if (activeFallbackUrl) {
      URL.revokeObjectURL(activeFallbackUrl);
      activeFallbackUrl = null;
    }
  };
  let ctx = null;
  let duckGain = null;
  let analyser = null;
  let levelBuf = null;
  let nextEndAt = 0;
  const activeSrcs = /* @__PURE__ */ new Map();
  const currentCaption = () => activeSrcs.values().next().value?.frame.text ?? null;
  let decoder = null;
  const warm = () => {
    if (ctx) {
      void ctx.resume?.();
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AC();
      duckGain = ctx.createGain();
      duckGain.gain.value = 1;
      try {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        duckGain.connect(analyser);
        analyser.connect(ctx.destination);
      } catch {
        analyser = null;
        duckGain.connect(ctx.destination);
      }
      try {
        ctx.addEventListener?.("statechange", () => {
          if (ctx && ctx.state !== "running" && (activeSrcs.size > 0 || pending.length > 0)) armResumeWatchdog();
        });
      } catch {
      }
      void ctx.resume?.();
    } catch {
      ctx = null;
    }
  };
  let resumeWatchdog = null;
  const armResumeWatchdog = () => {
    if (!ctx || ctx.state === "running" || resumeWatchdog !== null) return;
    const startedAt = Date.now();
    resumeWatchdog = setInterval(() => {
      if (!ctx || ctx.state === "running" || Date.now() - startedAt > 5e3) {
        if (resumeWatchdog !== null) clearInterval(resumeWatchdog);
        resumeWatchdog = null;
        return;
      }
      void ctx.resume?.();
    }, 200);
  };
  let fallbackGuardTimer = null;
  const clearFallbackGuard = () => {
    if (fallbackGuardTimer !== null) {
      clearTimeout(fallbackGuardTimer);
      fallbackGuardTimer = null;
    }
  };
  const armFallbackStallGuard = (myGen, advance) => {
    clearFallbackGuard();
    const dur = Number.isFinite(fallbackAudio.duration) && fallbackAudio.duration > 0 ? fallbackAudio.duration : 0;
    const waitMs = Math.min(3e4, Math.round((dur > 0 ? dur * 1e3 : 8e3) + 3e3));
    fallbackGuardTimer = setTimeout(() => {
      fallbackGuardTimer = null;
      if (myGen !== fallbackGen || !fallbackBusy) return;
      try {
        fallbackAudio.pause();
      } catch {
      }
      debugLog("tts-fallback-stall", { dur, waitMs });
      advance();
    }, waitMs);
  };
  const playFallback = () => {
    const frame = pending.shift() ?? null;
    if (!frame) {
      revokeFallbackUrl();
      fallbackBusy = false;
      setUi({ playing: false, playingCaption: null });
      onAllPlayed?.();
      return;
    }
    fallbackBusy = true;
    const myGen = ++fallbackGen;
    revokeFallbackUrl();
    const blobMime = typeof frame.mime === "string" && frame.mime.toLowerCase().startsWith("audio/") ? frame.mime : "audio/mpeg";
    const url = URL.createObjectURL(new Blob([frame.audio], { type: blobMime }));
    activeFallbackUrl = url;
    fallbackAudio.src = url;
    const next = () => {
      if (myGen !== fallbackGen) return;
      fallbackGen++;
      clearFallbackGuard();
      revokeFallbackUrl();
      fallbackBusy = false;
      if (!fallback && ctx) {
        if (pending.length > 0) drainPending();
        else {
          setUi({ playing: false, playingCaption: null });
          onAllPlayed?.();
        }
      } else playFallback();
    };
    fallbackAudio.onended = next;
    fallbackAudio.onerror = next;
    fallbackAudio.onplaying = () => {
      if (myGen !== fallbackGen) return;
      try {
        onPlayed?.();
      } catch {
      }
      try {
        if (ctx && frame.audio.length) {
          void ctx.decodeAudioData(frame.audio.buffer.slice(0)).then((buf) => {
            if (myGen !== fallbackGen) return;
            onPlaybackRef?.(buf.getChannelData(0), buf.sampleRate, performance.now());
          }).catch(() => {
          });
        }
      } catch {
      }
    };
    setUi({ playing: true, playingCaption: frame.text, ttsNotice: null });
    fixtureRecorder.mark("tts-sentence", frame.text);
    armFallbackStallGuard(myGen, next);
    void fallbackAudio.play().catch((err) => {
      if (myGen !== fallbackGen || err?.name === "AbortError") return;
      next();
    });
  };
  const decode = async (frame) => {
    const buf = await ctx.decodeAudioData(frame.audio.buffer.slice(0));
    decodeFailStreak = 0;
    return buf;
  };
  const drainPending = () => {
    if (decoder || fallbackBusy || !ctx || !duckGain || pending.length === 0) return;
    const ticket = {};
    decoder = ticket;
    void (async () => {
      try {
        while (pending.length > 0) {
          const frame = pending[0];
          const buf = frame.decoded ?? await decode(frame);
          if (decoder !== ticket || pending[0] !== frame) return;
          const t0 = ctx.currentTime;
          const at = Math.max(t0 + 0.02, nextEndAt);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(duckGain);
          src.onended = () => {
            if (!activeSrcs.delete(src)) return;
            if (activeSrcs.size === 0 && fallbackBusy) {
              playFallback();
              return;
            }
            if (activeSrcs.size === 0 && pending.length === 0) {
              setUi({ playing: false, playingCaption: null });
              onAllPlayed?.();
            } else if (activeSrcs.size > 0) {
              setUi({ playingCaption: currentCaption() });
            }
          };
          src.start(at);
          activeSrcs.set(src, { frame, at });
          pending.shift();
          nextEndAt = at + buf.duration;
          armResumeWatchdog();
          try {
            const outLat = ctx.outputLatency ?? 0;
            const wallMs = performance.now() + (at + outLat - ctx.currentTime) * 1e3;
            onPlaybackRef?.(buf.getChannelData(0), buf.sampleRate, wallMs);
          } catch {
          }
          try {
            onPlayed?.();
          } catch {
          }
          setUi({ playing: true, playingCaption: currentCaption(), ttsNotice: null });
          fixtureRecorder.mark("tts-sentence", frame.text);
        }
      } catch {
        if (decoder !== ticket) return;
        if (++decodeFailStreak >= 2) fallback = true;
        if (activeSrcs.size > 0) fallbackBusy = true;
        else playFallback();
      } finally {
        if (decoder === ticket) decoder = null;
      }
    })();
  };
  return {
    push(frame) {
      warm();
      if (fallback || !ctx) {
        pending.push(frame);
        if (fallbackAudio.paused && !fallbackBusy) playFallback();
        return;
      }
      pending.push(frame);
      drainPending();
    },
    hasPending: () => pending.length > 0,
    afterCurrent() {
      const remaining = [];
      const now = ctx?.currentTime ?? 0;
      let first = true;
      for (const [src, { frame, at }] of activeSrcs) {
        if (!first && at > now) remaining.push({ ...frame, decoded: src.buffer ?? void 0 });
        first = false;
      }
      return remaining.concat(pending);
    },
    skip() {
      decoder = null;
      pending.length = 0;
      fallbackGen++;
      clearFallbackGuard();
      fallbackBusy = false;
      revokeFallbackUrl();
      nextEndAt = 0;
      fallbackAudio.onended = null;
      fallbackAudio.onerror = null;
      fallbackAudio.onplaying = null;
      fallbackAudio.pause();
      for (const src of activeSrcs.keys()) {
        src.onended = null;
        try {
          src.stop();
        } catch {
        }
      }
      activeSrcs.clear();
      setUi({ playing: false, playingCaption: null });
    },
    warm,
    /** Issue #78：停掉挂起兜底重试（skip/dispose 时调用，避免卸载后仍在 resume）。 */
    stopResumeWatchdog() {
      if (resumeWatchdog !== null) {
        clearInterval(resumeWatchdog);
        resumeWatchdog = null;
      }
    },
    /** Issue #78：上下文被挂起且有在途音频时主动恢复（可见性恢复等时机调用）。 */
    recoverIfSuspended() {
      if (ctx && ctx.state !== "running" && (activeSrcs.size > 0 || pending.length > 0)) {
        void ctx.resume?.();
        armResumeWatchdog();
      }
    },
    resetFallback() {
      fallback = false;
      decodeFailStreak = 0;
    },
    unduck() {
      if (!ctx || !duckGain) return;
      const now = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(now);
      duckGain.gain.setTargetAtTime(1, now, 0.035);
    },
    level() {
      if (!analyser) return 0;
      if (!levelBuf || levelBuf.length !== analyser.fftSize) levelBuf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(levelBuf);
      let sum = 0;
      for (const v of levelBuf) sum += v * v;
      return Math.min(1, Math.sqrt(sum / levelBuf.length) / 0.2);
    }
  };
}
function createVoiceBus(basePath = BASE_PATH2, ctx, replayLimits) {
  let activeSessionId = null;
  const draftAutoSendGuards = /* @__PURE__ */ new Map();
  const liveHostInput = (sessionId) => {
    if (!sessionId) return void 0;
    try {
      const c = ctx;
      const scoped = c?.sessions?.scope?.(sessionId) ?? c?.sessions?.binding?.(sessionId)?.ctx;
      if (!scoped) return void 0;
      const conversation = scoped?.get?.("conversation") ?? scoped?.conversation ?? c?.get?.("conversation") ?? c?.conversation;
      if (!conversation?.input?.for) return void 0;
      const input = conversation.input.for(scoped);
      const snap = input?.state?.getSnapshot?.();
      return { snapshot: snap && typeof snap === "object" ? snap : void 0, input };
    } catch {
      return void 0;
    }
  };
  const readHostInput = (sessionId) => liveHostInput(sessionId)?.snapshot;
  const readHostToken = (sessionId) => liveHostInput(sessionId)?.input;
  const clearDraftAutoSendGuard = (sessionId) => {
    const guard = draftAutoSendGuards.get(sessionId);
    if (!guard) return;
    draftAutoSendGuards.delete(sessionId);
    try {
      guard.unsubscribe?.();
    } catch {
    }
  };
  const ensureDraftGuardSubscription = (sessionId, guard) => {
    const live = liveHostInput(sessionId);
    if (!live?.input) return;
    if (guard.token !== void 0 && guard.token !== live.input) {
      try {
        guard.unsubscribe?.();
      } catch {
      }
      guard.unsubscribe = void 0;
      guard.pendingRebase = true;
    }
    guard.token = live.input;
    if (guard.unsubscribe) return;
    const state = live.input?.state;
    if (typeof state?.subscribe !== "function") return;
    const subscribedInput = live.input;
    try {
      const off = state.subscribe(() => {
        const entry = draftAutoSendGuards.get(sessionId);
        if (entry !== guard) return;
        const current = liveHostInput(sessionId);
        if (!current || current.input !== subscribedInput || guard.token !== subscribedInput) return;
        let snap;
        try {
          snap = state.getSnapshot?.();
        } catch {
          return;
        }
        if (!snap || typeof snap.draft !== "string" || typeof snap.draftRev !== "number") return;
        if (guard.pendingRebase) {
          if (snap.draft.trim() === "") {
            clearDraftAutoSendGuard(sessionId);
            return;
          }
          guard.revision = snap.draftRev;
          guard.pendingRebase = false;
          return;
        }
        if (snap.draft.trim() === "" && guard.revision !== void 0 && snap.draftRev > guard.revision) {
          clearDraftAutoSendGuard(sessionId);
        }
      });
      if (typeof off === "function") guard.unsubscribe = off;
    } catch {
    }
  };
  const armDraftAutoSendGuard = (sessionId, revision) => {
    if (!sessionId) return;
    const existing = draftAutoSendGuards.get(sessionId);
    if (existing) {
      if (revision !== void 0 && revision >= 0) {
        existing.revision = existing.revision === void 0 || existing.revision < 0 ? revision : Math.max(existing.revision, revision);
      } else if (existing.revision === void 0) {
        existing.revision = revision;
      }
      ensureDraftGuardSubscription(sessionId, existing);
    } else {
      const guard = { revision };
      draftAutoSendGuards.set(sessionId, guard);
      ensureDraftGuardSubscription(sessionId, guard);
    }
  };
  const draftCandidateWatches = /* @__PURE__ */ new Map();
  const clearDraftCandidateWatch = (sessionId, watch) => {
    const current = draftCandidateWatches.get(sessionId);
    if (!current || watch && current !== watch) return;
    draftCandidateWatches.delete(sessionId);
    try {
      current.unsubscribe?.();
    } catch {
    }
  };
  const evaluateDraftCandidate = (sessionId, watch) => {
    if (draftCandidateWatches.get(sessionId) !== watch) return;
    const live = liveHostInput(sessionId);
    if (!live) return;
    if (watch.token !== void 0 && live.input !== void 0 && watch.token !== live.input) {
      try {
        watch.unsubscribe?.();
      } catch {
      }
      watch.unsubscribe = void 0;
      watch.token = live.input;
      ensureCandidateSubscription(sessionId, watch);
      return;
    }
    if (watch.token === void 0 && live.input !== void 0) watch.token = live.input;
    const snap = live.snapshot;
    if (!snap || typeof snap.draft !== "string") return;
    const ids = Array.isArray(snap.attachmentIds) ? snap.attachmentIds : Array.isArray(snap.imageIds) ? snap.imageIds : void 0;
    if (!ids) return;
    const draft = snap.draft;
    const owns = watch.draft !== "" && containsOwnedDraftCandidate(draft, watch.draft);
    if (draft.trim() === "" || !owns) {
      clearDraftCandidateWatch(sessionId, watch);
      return;
    }
    if (JSON.stringify(ids) !== watch.attachments) watch.blocked = true;
  };
  const ensureCandidateSubscription = (sessionId, watch) => {
    const live = liveHostInput(sessionId);
    if (!live?.input) return;
    if (watch.token !== void 0 && watch.token !== live.input) {
      try {
        watch.unsubscribe?.();
      } catch {
      }
      watch.unsubscribe = void 0;
      watch.token = live.input;
    }
    watch.token = live.input;
    if (watch.unsubscribe) return;
    const state = live.input?.state;
    if (typeof state?.subscribe !== "function") return;
    try {
      const off = state.subscribe(() => {
        const entry = draftCandidateWatches.get(sessionId);
        if (entry !== watch) return;
        let snap;
        try {
          snap = state.getSnapshot?.();
        } catch {
          return;
        }
        if (!snap || typeof snap.draft !== "string") return;
        if (!Array.isArray(snap.attachmentIds) && !Array.isArray(snap.imageIds)) return;
        evaluateDraftCandidate(sessionId, watch);
      });
      if (typeof off === "function") watch.unsubscribe = off;
    } catch {
    }
  };
  const watchDraftCandidate = (sessionId, candidate) => {
    if (!sessionId || !candidate.draft) return;
    clearDraftCandidateWatch(sessionId);
    const watch = { ...candidate, blocked: false };
    draftCandidateWatches.set(sessionId, watch);
    ensureCandidateSubscription(sessionId, watch);
    evaluateDraftCandidate(sessionId, watch);
  };
  const candidateAutoSendBlocked = (sessionId) => {
    const watch = draftCandidateWatches.get(sessionId);
    if (!watch) return false;
    ensureCandidateSubscription(sessionId, watch);
    evaluateDraftCandidate(sessionId, watch);
    return draftCandidateWatches.get(sessionId)?.blocked === true;
  };
  const explicitDraftGuardBlocked = (sessionId) => {
    const guard = draftAutoSendGuards.get(sessionId);
    if (!guard) return false;
    const live = liveHostInput(sessionId);
    if (live) {
      const snap = live.snapshot;
      const draft = snap && typeof snap.draft === "string" ? snap.draft : void 0;
      const rev = snap && typeof snap.draftRev === "number" ? snap.draftRev : void 0;
      const tokenChanged = guard.token !== void 0 && live.input !== void 0 && guard.token !== live.input;
      if (tokenChanged || guard.pendingRebase) {
        if (draft === void 0 || rev === void 0) {
          guard.pendingRebase = true;
          ensureDraftGuardSubscription(sessionId, guard);
          return true;
        }
        if (draft.trim() === "") {
          clearDraftAutoSendGuard(sessionId);
          return false;
        }
        guard.revision = rev;
        guard.pendingRebase = false;
        if (guard.token !== live.input) {
          try {
            guard.unsubscribe?.();
          } catch {
          }
          guard.unsubscribe = void 0;
          guard.token = live.input;
        }
        ensureDraftGuardSubscription(sessionId, guard);
      } else {
        ensureDraftGuardSubscription(sessionId, guard);
      }
      if (draft !== void 0 && draft.trim() === "" && guard.revision !== void 0 && rev !== void 0 && rev > guard.revision) {
        clearDraftAutoSendGuard(sessionId);
        return false;
      }
    }
    return true;
  };
  const draftAutoSendBlocked = (sessionId) => {
    const explicit = explicitDraftGuardBlocked(sessionId);
    const candidate = candidateAutoSendBlocked(sessionId);
    return explicit || candidate;
  };
  const steerRequests = /* @__PURE__ */ new Map();
  let steerRequestSeq = 0;
  const beginSteer = (sessionId, token) => {
    if (!sessionId || steerRequests.has(sessionId)) return void 0;
    const id = ++steerRequestSeq;
    steerRequests.set(sessionId, { id, token });
    return id;
  };
  const endSteer = (sessionId, requestId) => {
    const current = steerRequests.get(sessionId);
    if (!current || requestId === void 0 || current.id !== requestId) return false;
    steerRequests.delete(sessionId);
    return true;
  };
  const steerPending = (sessionId) => steerRequests.has(sessionId);
  let focusedSessionId = null;
  const focusOwners = /* @__PURE__ */ new Map();
  let focusOwnerTab = null;
  let voiceActive = null;
  let voiceOwnerTab = null;
  const busGen = globalThis[BUS_GEN_KEY] = (globalThis[BUS_GEN_KEY] ?? 0) + 1;
  const focusWarned = /* @__PURE__ */ new Set();
  let focusGeneration = 0;
  let focusController;
  let focusDisposed = false;
  const cancelFocus = () => {
    focusGeneration++;
    focusController?.abort();
    focusController = void 0;
  };
  const postFocus = (sessionId) => {
    if (focusDisposed) return;
    cancelFocus();
    const generation = focusGeneration;
    const controller = new AbortController();
    focusController = controller;
    const { signal } = controller;
    void reportFocus({
      sessionId,
      signal,
      stillRelevant: () => generation === focusGeneration && focusedSessionId === sessionId,
      fetchImpl: async () => {
        const timeout = setTimeout(() => controller.abort(), 3e3);
        const clear = () => clearTimeout(timeout);
        signal.addEventListener("abort", clear, { once: true });
        try {
          const r = await fetch(`${location.origin}${basePath}/focus`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ sessionId, tabId: TAB_ID }),
            signal
          });
          const code = r.status === 403 ? (await r.json().catch(() => null))?.code : void 0;
          return { status: r.status, code };
        } finally {
          clear();
          signal.removeEventListener("abort", clear);
        }
      },
      warn: ({ sessionId: warnedSession, status }) => {
        if (warnedSession !== null) {
          if (focusWarned.has(warnedSession)) return;
          focusWarned.add(warnedSession);
        }
        console.warn(
          "[dsh-voice-mode] /focus rejected by host (" + status + " unknown_session): session " + String(warnedSession) + " is not in the host session table -> focus silently failed, readAloud=always may not play at all"
        );
      }
    });
  };
  const DEFAULT_BOOT = {
    basePath: BASE_PATH2,
    silenceMs: 1500,
    interruptLevel: 0,
    idleTimeoutMinutes: 5,
    autoSend: true,
    autoResume: false,
    mode: "toggle",
    readAloud: "voice",
    showCaptions: true,
    showStatusBar: true,
    // 批 7O（ADR-0006）：默认 detect（与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐）。
    bargeInMode: "detect",
    echoGateDb: 6,
    shortcut: "Ctrl+Shift+V",
    composerShortcut: "Alt+Enter",
    wakeWord: "",
    toolBeep: false,
    captionFontSize: 0,
    captionMaxWidth: 1,
    backchannelYield: true,
    // Issue #15 批 1 / ADR-0012：打断语音抢救默认 true（与 VOICE_SETTINGS_DEFAULTS 对齐）。
    bargeInSalvage: true,
    llmCorrect: false,
    // Issue #93：采集端降噪（默认开；下次进入语音模式生效）。
    noiseSuppression: true,
    yieldMs: 1500,
    // 批 B：5 ASR 字段默认值，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
    senseITN: true,
    senseVoice: true
  };
  let noticeTimer = null;
  let captionLingerTimer = null;
  let captionPinned = false;
  let skippingAudio = false;
  let captionSessionId = null;
  const clearCaptionLinger = () => {
    if (captionLingerTimer) {
      clearTimeout(captionLingerTimer);
      captionLingerTimer = null;
    }
  };
  const ui = {
    state: "idle",
    partial: "",
    levels: [],
    botLevels: [],
    error: null,
    playingCaption: null,
    captionHistory: [],
    captionLinger: false,
    playing: false,
    model: null,
    ttsNotice: null,
    boot: DEFAULT_BOOT,
    mode: "toggle",
    telemetry: null,
    turn: "idle",
    wakeWord: "",
    // 批 H 任务 4：autoResume 引导提示（一次会话内一次）。
    notice: null,
    sseDown: false
  };
  const listeners2 = /* @__PURE__ */ new Set();
  const audioListeners = /* @__PURE__ */ new Set();
  let source = null;
  let playingEndAt = 0;
  let backchannelHoldUntil = 0;
  const telemetryStages = {};
  const stampTelemetry = (stage, at) => {
    if (!telemetryEnabled) return;
    if (stage === "utterance-end") {
      for (const k of Object.keys(telemetryStages)) delete telemetryStages[k];
    }
    if (telemetryStages[stage] === void 0) {
      telemetryStages[stage] = at ?? Date.now();
      ui.telemetry = { ...telemetryStages };
      notify();
    }
  };
  const resetTelemetry = () => {
    for (const k of Object.keys(telemetryStages)) delete telemetryStages[k];
    ui.telemetry = null;
    ui.interruptConfirmMs = void 0;
    notify();
  };
  const refChunks = [];
  let refTotal = 0;
  let refStartWall = 0;
  let refActive = false;
  const pushBotLevels = (pcmSrc, srcRate) => {
    const pcm = srcRate === SAMPLE_RATE_16K ? pcmSrc : resampleLinear(pcmSrc, srcRate, SAMPLE_RATE_16K);
    const FRAME = 256;
    const total = Math.floor(pcm.length / FRAME);
    if (total === 0) return;
    const start = Math.max(0, WAVE_BARS - total);
    const merged = ui.botLevels.slice(0, start);
    for (let i = 0; i < total; i++) {
      let s = 0;
      for (let j = 0; j < FRAME; j++) s += pcm[i * FRAME + j] * pcm[i * FRAME + j];
      const rms = Math.sqrt(s / FRAME) / 0.25;
      merged.push(Math.max(0, Math.min(1, rms)));
    }
    Object.assign(ui, { botLevels: merged });
    notify();
  };
  const pushRef = (pcmSrc, srcRate, startWallMs) => {
    const pcm = resampleLinear(pcmSrc, srcRate, SAMPLE_RATE_16K);
    if (!refActive) {
      refActive = true;
      refStartWall = startWallMs;
      refChunks.length = 0;
      refTotal = 0;
    }
    const tailWall = refStartWall + refTotal / SAMPLE_RATE_16K * 1e3;
    const gapMs = startWallMs - tailWall;
    if (gapMs > 250) {
      refChunks.length = 0;
      refTotal = 0;
      refStartWall = startWallMs;
    } else if (gapMs > 1) {
      const padN = Math.floor(gapMs / 1e3 * SAMPLE_RATE_16K);
      refChunks.push(new Float32Array(padN));
      refTotal += padN;
    }
    refChunks.push(pcm);
    refTotal += pcm.length;
    const maxTotal = SAMPLE_RATE_16K * 60;
    while (refTotal - (refChunks[0]?.length ?? 0) > maxTotal) {
      refTotal -= refChunks.shift().length;
    }
  };
  const refWindowAt = (tWallMs, n) => {
    const out = new Float32Array(n);
    if (!refActive || refTotal === 0) return out;
    const idx = Math.floor((tWallMs - ECHO_DELAY_MS - refStartWall) / 1e3 * SAMPLE_RATE_16K);
    if (idx < 0 || idx >= refTotal) return out;
    let acc = 0;
    let outOff = 0;
    for (const c of refChunks) {
      if (outOff >= n) break;
      if (idx >= acc + c.length) {
        acc += c.length;
        continue;
      }
      const start = Math.max(0, idx - acc);
      const cnt = Math.min(c.length - start, n - outOff);
      out.set(c.subarray(start, start + cnt), outOff);
      outOff += cnt;
      acc += c.length;
    }
    return out;
  };
  const aec = new NlmsAec({ filterLength: 1024, delay: 0 });
  let refDelaySamples = 0;
  let estMic = [];
  let estRef = [];
  const EST_CAP = SAMPLE_RATE_16K;
  let lastEstimateAt = 0;
  let echoBypass = false;
  const echoSource = {
    process: (mic, ref) => {
      if (echoBypass) return mic;
      const now = performance.now();
      if (ui.playing) {
        for (let i = 0; i < mic.length; i++) estMic.push(mic[i]);
        for (let i = 0; i < ref.length; i++) estRef.push(ref[i]);
        if (estMic.length > EST_CAP) {
          const drop = estMic.length - EST_CAP;
          estMic.splice(0, drop);
          estRef.splice(0, drop);
        }
        if (now - lastEstimateAt > 2e3 && estMic.length > SAMPLE_RATE_16K * 0.5) {
          lastEstimateAt = now;
          const est = estimateBulkDelay(
            Float32Array.from(estMic),
            Float32Array.from(estRef),
            { sampleRate: SAMPLE_RATE_16K, maxLag: Math.floor(0.25 * SAMPLE_RATE_16K) }
          );
          if (est.peak > 0.5) {
            refDelaySamples = refDelaySamples === 0 ? est.lag : Math.round(refDelaySamples * 0.8 + est.lag * 0.2);
          }
          estMic.length = 0;
          estRef.length = 0;
        }
      }
      let refForAec = ref;
      if (refDelaySamples > 0 && refActive && refTotal > refDelaySamples) {
        const shiftMs = refDelaySamples / SAMPLE_RATE_16K * 1e3;
        refForAec = refWindowAt(now - shiftMs, ref.length);
      }
      return aec.process(mic, refForAec);
    },
    windowAt: refWindowAt,
    // A2.5 双讲冻结：用户说话时暂停 NLMS 自适应。
    setFrozen: (frozen) => aec.setFrozen(frozen)
  };
  const setUi = (patch) => {
    const curSid = activeSessionId ?? focusedSessionId;
    if (curSid && captionSessionId && curSid !== captionSessionId) {
      ui.captionHistory = [];
      ui.captionLinger = false;
      clearCaptionLinger();
    }
    if (curSid) captionSessionId = curSid;
    if (typeof patch.playingCaption === "string" && patch.playingCaption.trim()) {
      ui.captionHistory = pushCaptionHistory(ui.captionHistory, patch.playingCaption);
    }
    if (patch.playing === true) {
      clearCaptionLinger();
      ui.captionLinger = false;
    }
    if (patch.playing === false && ui.playing === true) {
      playingEndAt = Date.now();
      if (!skippingAudio && ui.captionHistory.length > 0) {
        ui.captionLinger = true;
        patch = { ...patch, playingCaption: ui.playingCaption ?? ui.captionHistory[ui.captionHistory.length - 1] ?? null };
        clearCaptionLinger();
        if (!captionPinned) {
          captionLingerTimer = setTimeout(() => {
            captionLingerTimer = null;
            if (!ui.playing && !captionPinned) {
              ui.captionLinger = false;
              ui.playingCaption = null;
              notify();
            }
          }, CAPTION_LINGER_MS);
          captionLingerTimer?.unref?.();
        }
      } else {
        ui.captionLinger = false;
      }
    }
    const previousScope = ui.boot.readAloud;
    Object.assign(ui, patch);
    if (ui.boot.readAloud !== previousScope && (ui.boot.readAloud === "off" || previousScope === "always" && !activeSessionId)) {
      ui.ttsNotice = null;
      doSkipAudio();
      return;
    }
    notify();
  };
  const engine = createAudioEngine(
    setUi,
    () => stampTelemetry("first-audio-played"),
    (pcm, sampleRate, wallMs) => {
      pushRef(pcm, sampleRate, wallMs);
      pushBotLevels(pcm, sampleRate);
    },
    // Fix：自然播完（无 TTS 在播）即清参考池——AEC 不再拿旧回合参考适配新语音。
    () => {
      refActive = false;
      refChunks.length = 0;
      refTotal = 0;
    }
  );
  const notify = () => {
    for (const fn of listeners2) {
      try {
        fn({ active: activeSessionId, ui: { ...ui, levels: [...ui.levels], botLevels: [...ui.botLevels] } });
      } catch {
      }
    }
  };
  const connect = () => {
    if (source) return;
    source = new EventSource(`${location.origin}${basePath}/stream?tabId=${encodeURIComponent(TAB_ID)}`);
    source.addEventListener("open", () => {
      engine.resetFallback();
      rejectSeqUpTo.clear();
      lastFinalSeq.clear();
      currentTurn.clear();
      mutedThrough = null;
      curSentenceId = null;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
      if (ui.sseDown) {
        ui.sseDown = false;
        notify();
      }
      if (focusedSessionId && (typeof document === "undefined" || document.visibilityState === "visible")) {
        postFocus(focusedSessionId);
      }
    });
    source.addEventListener("replaced", () => {
      source?.close();
      source = null;
      handleReplaced({
        staleBus: globalThis[BUS_GEN_KEY] !== busGen,
        renewTabId: () => {
          TAB_ID = getTabId(true);
          return TAB_ID;
        },
        reconnect: () => connect(),
        retire: () => {
          ui.sseDown = true;
          notify();
        }
      });
    });
    source.addEventListener("display", (e) => {
      try {
        const boot = { ...ui.boot, ...displaySettings(JSON.parse(e.data)) };
        if (boot.readAloud === "off" && ui.notice === t("ttsKeyMissingNotice")) ui.notice = null;
        setUi({ boot });
      } catch {
      }
      settingsScopeInvalidate?.();
    });
    source.addEventListener("focus", (e) => {
      try {
        const tabId = JSON.parse(e.data).tabId ?? null;
        if (focusOwnerTab === TAB_ID && tabId !== null && tabId !== TAB_ID && focusedSessionId !== null && (activeSessionId === null || activeSessionId === focusedSessionId)) doSkipAudio(focusedSessionId);
        focusOwnerTab = tabId;
      } catch {
      }
    });
    source.addEventListener("error", () => {
      if (!ui.sseDown) {
        ui.sseDown = true;
        notify();
      }
    });
    source.addEventListener("mode", (e) => {
      try {
        const data = JSON.parse(e.data);
        const active = data.active ?? null;
        const ownerTabId = data.ownerTabId ?? null;
        voiceActive = active;
        voiceOwnerTab = ownerTabId;
        const preempted = active !== activeSessionId || ownerTabId !== null && activeSessionId !== null && ownerTabId !== TAB_ID;
        if (activeSessionId !== null && preempted) {
          const prev = activeSessionId;
          activeSessionId = null;
          if (ui.turn !== "idle") ui.turn = "idle";
          doSkipAudio(prev);
          resetTelemetry();
          if (active !== null) busApi.setNotice(t("tabPreemptedNotice"));
          else notify();
        }
      } catch {
      }
    });
    source.addEventListener("audio", (e) => {
      try {
        const frame = JSON.parse(e.data);
        frame.sessionId = frame.sessionId ?? "";
        for (const fn of audioListeners) {
          try {
            fn(frame);
          } catch {
          }
        }
      } catch {
      }
    });
    source.addEventListener("turn", (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.state === "agent-speaking" && ev.sessionId) {
          const sameRoundContinuation = toolPending.has(ev.sessionId);
          toolPending.delete(ev.sessionId);
          const turn = typeof ev.turn === "number" ? ev.turn : void 0;
          const r = applyTurnEvent({
            turn,
            identity: { lastTurn: currentTurn.get(ev.sessionId) },
            hasStopLine: rejectSeqUpTo.get(ev.sessionId) === STOP_READING_LINE,
            untilNextRun: stopUntilRun.has(ev.sessionId),
            sameRoundContinuation
          });
          if (r.identity.lastTurn !== void 0) currentTurn.set(ev.sessionId, r.identity.lastTurn);
          if (r.release) rejectSeqUpTo.delete(ev.sessionId);
        }
        if (ev.sessionId === activeSessionId && ev.state) {
          ui.turn = ev.state;
          if (ev.state === "agent-speaking") {
            ui.ttsDrained = false;
            ui.ttsBusy = false;
          }
          notify();
        }
      } catch {
      }
    });
    let ttsRetryActive = false;
    const onQueueState = (busy) => (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.sessionId && ev.turn !== void 0 && ev.turn < (currentTurn.get(ev.sessionId) ?? ev.turn)) return;
        if (!ev.sessionId || ev.sessionId !== activeSessionId) return;
        if (busy) {
          if (ui.ttsDrained || ui.ttsBusy || ui.boot.readAloud === "off" || rejectSeqUpTo.get(ev.sessionId) === STOP_READING_LINE) return;
          setUi({ ttsBusy: true });
          return;
        }
        if (!ttsRetryActive && ui.ttsDrained && !ui.ttsBusy) return;
        if (ttsRetryActive) ui.ttsNotice = null;
        ttsRetryActive = false;
        setUi({ ttsDrained: true, ttsBusy: false });
      } catch {
      }
    };
    source.addEventListener("tts-idle", onQueueState(false));
    source.addEventListener("tts-busy", onQueueState(true));
    source.addEventListener("latency", (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.sessionId === activeSessionId && ev.stage) stampTelemetry(ev.stage);
      } catch {
      }
    });
    source.addEventListener("asr-progress", (e) => {
      try {
        const p = JSON.parse(e.data);
        ui.model = { file: p.file ?? "", percent: p.percent ?? 0 };
        notify();
      } catch {
      }
    });
    source.addEventListener("asr-ready", () => {
      if (ui.model) {
        ui.model = null;
        notify();
      }
    });
    source.addEventListener("asr-notice", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (!activeSessionId) return;
        if (p.code === "sense_degraded") {
          busApi.setNotice(t("senseDegradedNotice"));
        }
      } catch {
      }
    });
    source.addEventListener("asr-error", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (!activeSessionId) return;
        ui.error = t("modelDownloadFail").replace("{file}", p.file ?? "");
        ui.model = null;
        notify();
      } catch {
      }
    });
    source.addEventListener("tts-retry", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId !== activeSessionId) return;
        ttsRetryActive = true;
        ui.ttsNotice = t("ttsRetryingNotice", { attempt: p.attempt ?? 2, max: p.maxAttempts ?? 3 });
        notify();
      } catch {
      }
    });
    source.addEventListener("tts-skip", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId !== activeSessionId) return;
        ttsRetryActive = false;
        const down = (p.streak ?? 1) >= 2;
        const msg = down ? t("ttsUnavailableNotice") : t("ttsSkipNotice");
        ui.ttsNotice = msg;
        if (down && p.streak === 2) {
          ui.error = msg;
          setTimeout(() => {
            if (ui.error === msg) {
              ui.error = null;
              notify();
            }
          }, 8e3);
        }
        notify();
        debugLog("tts-skip", { text: (p.text ?? "").slice(0, 40), streak: p.streak });
      } catch {
      }
    });
    source.addEventListener("tts-error", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId === activeSessionId) {
          const failMsg = t("ttsNoticeFail");
          ui.ttsNotice = failMsg;
          ui.error = failMsg;
          notify();
          setTimeout(() => {
            if (ui.error === failMsg) {
              ui.error = null;
              notify();
            }
          }, 3e3);
        }
      } catch {
      }
    });
    source.addEventListener("tool", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId) toolPending.add(p.sessionId);
        if (p.sessionId === activeSessionId && ui.boot.toolBeep === true) playToolBeep();
      } catch {
      }
    });
  };
  connect();
  const rejectSeqUpTo = /* @__PURE__ */ new Map();
  const stopUntilRun = /* @__PURE__ */ new Set();
  const toolPending = /* @__PURE__ */ new Set();
  const currentTurn = /* @__PURE__ */ new Map();
  let mutedThrough = null;
  const lastFinalSeq = /* @__PURE__ */ new Map();
  let curSentenceId = null;
  let curChunks = [];
  let curBytes = 0;
  let curChunkCount = 0;
  const replayHistory = [];
  let replayBytes = 0;
  let replaySeq = 0;
  const replayMaxCount = replayLimits?.replayMax ?? REPLAY_HISTORY_MAX;
  const replayMaxBytes = replayLimits?.replayBytesMax ?? REPLAY_HISTORY_BYTES_MAX;
  const rememberSpokenLine = (sessionId, entry) => {
    replayHistory.push({ sessionId, ...entry });
    replayBytes += entry.bytes.length;
    while (replayHistory.length > replayMaxCount || replayBytes > replayMaxBytes) {
      const dropped = replayHistory.shift();
      if (!dropped) break;
      replayBytes -= dropped.bytes.length;
    }
  };
  const replayStats = () => ({
    count: replayHistory.length,
    bytes: replayBytes,
    maxCount: replayMaxCount,
    maxBytes: replayMaxBytes
  });
  const replaySession = () => {
    if (activeSessionId) return activeSessionId;
    if ((ui.boot.readAloud ?? "voice") === "always" && focusOwnerTab === TAB_ID) return focusedSessionId;
    return null;
  };
  const lastSpokenFor = (sessionId) => {
    for (let i = replayHistory.length - 1; i >= 0; i--) {
      const item = replayHistory[i];
      if (item && item.sessionId === sessionId) return item;
    }
    return null;
  };
  const replayTarget = (readAloudHint) => {
    const sid = replaySession();
    if (sid === null) return null;
    if ((readAloudHint ?? ui.boot.readAloud ?? "voice") === "off") return null;
    return lastSpokenFor(sid);
  };
  const lastTurnLines = (readAloudHint) => {
    const latest = replayTarget(readAloudHint);
    if (!latest) return [];
    if (latest.turn === void 0) return replayHistory.filter((l) => l.sessionId === latest.sessionId);
    return replayHistory.filter((l) => l.sessionId === latest.sessionId && l.turn === latest.turn);
  };
  const queuePlayback = (frame) => {
    engine.push(frame);
    if (!ui.playing && engine.hasPending()) notify();
  };
  const replayLineIntoEngine = (item) => {
    const frame = { sessionId: item.sessionId, seq: REPLAY_SEQ_BASE + ++replaySeq, text: item.text, audio: item.bytes };
    if (item.mime) frame.mime = item.mime;
    queuePlayback(frame);
  };
  const processAudioFrame = (frame) => {
    const readAloud = ui.boot.readAloud ?? "voice";
    if (readAloud === "off") return;
    const alwaysHere = readAloud === "always" && frame.sessionId === focusedSessionId && focusOwnerTab === TAB_ID && !(voiceActive === frame.sessionId && voiceOwnerTab !== null && voiceOwnerTab !== TAB_ID);
    if (frame.sessionId !== activeSessionId && !alwaysHere) return;
    const rejectLine = rejectSeqUpTo.get(frame.sessionId);
    if (rejectLine !== void 0 && frame.sentenceId <= rejectLine) return;
    if (mutedThrough?.sessionId === frame.sessionId && frame.turn !== void 0 && frame.turn <= mutedThrough.turn) return;
    if (frame.turn !== void 0 && frame.turn > (currentTurn.get(frame.sessionId) ?? -1)) {
      currentTurn.set(frame.sessionId, frame.turn);
    }
    if (frame.sessionId === activeSessionId && ui.ttsDrained) {
      ui.ttsDrained = false;
      notify();
    }
    stampTelemetry("first-tts-chunk");
    if (frame.sentenceId !== curSentenceId) {
      curSentenceId = frame.sentenceId;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
    }
    if (frame.final) {
      if (frame.chunkId !== curChunkCount) {
        debugLog("tts-drop-sentence", { got: frame.chunkId, have: curChunkCount, sentenceId: frame.sentenceId });
        curSentenceId = null;
        curChunks = [];
        curBytes = 0;
        curChunkCount = 0;
        return;
      }
      const buf = new Uint8Array(curBytes);
      let off = 0;
      for (const c of curChunks) {
        buf.set(c, off);
        off += c.length;
      }
      curSentenceId = null;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
      if (buf.length === 0) return;
      const isMp3 = buf[0] === 255 || buf.length >= 3 && buf[0] === 73 && buf[1] === 68 && buf[2] === 51;
      const isWav = buf.length >= 4 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70;
      const isOgg = buf.length >= 4 && buf[0] === 79 && buf[1] === 103 && buf[2] === 103 && buf[3] === 83;
      const isFlac = buf.length >= 4 && buf[0] === 102 && buf[1] === 76 && buf[2] === 97 && buf[3] === 67;
      const isAudioMime = typeof frame.mime === "string" && frame.mime.toLowerCase().startsWith("audio/");
      if (!isMp3 && !isWav && !isOgg && !isFlac && !isAudioMime) {
        debugLog("tts-drop-container", { bytes: buf.length, head: buf[0], mime: frame.mime ?? null, sentenceId: frame.sentenceId });
        return;
      }
      queuePlayback({
        sessionId: frame.sessionId,
        seq: frame.sentenceId,
        text: frame.text ?? "",
        audio: buf,
        mime: frame.mime
      });
      lastFinalSeq.set(frame.sessionId, frame.sentenceId);
      rememberSpokenLine(frame.sessionId, {
        turn: frame.turn ?? currentTurn.get(frame.sessionId),
        bytes: buf,
        mime: frame.mime,
        text: frame.text ?? ""
      });
      return;
    }
    const bin = atob(frame.audio);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    curChunks.push(bytes);
    curBytes += bytes.length;
    curChunkCount += 1;
  };
  let heldFrames = [];
  let heldSentences = [];
  const hasHeldAudio = () => heldSentences.length > 0 || heldFrames.length > 0;
  let holdFlushTimer = null;
  const MAX_HELD_FRAMES = 240;
  const flushHeldFrames = (play) => {
    if (holdFlushTimer !== null) {
      clearTimeout(holdFlushTimer);
      holdFlushTimer = null;
    }
    const frames = heldFrames;
    heldFrames = [];
    const sentences = heldSentences;
    heldSentences = [];
    if (!play) return;
    const drainedBefore = ui.ttsDrained === true;
    debugLog("backchannel-hold-flush", { frames: frames.length, play });
    for (const sentence of sentences) queuePlayback(sentence);
    for (const f of frames) processAudioFrame(f);
    if (drainedBefore && !hasHeldAudio()) {
      ui.ttsDrained = true;
      notify();
    }
  };
  const flushBeforeReplay = (lines) => {
    if (!hasHeldAudio()) return;
    const covered = new Set(lines.map((line) => line.bytes));
    heldSentences = heldSentences.filter((sentence) => !covered.has(sentence.audio));
    flushHeldFrames(true);
  };
  const armHoldFlush = () => {
    if (holdFlushTimer !== null) clearTimeout(holdFlushTimer);
    holdFlushTimer = setTimeout(() => flushHeldFrames(true), Math.max(0, backchannelHoldUntil - Date.now()) + 10);
  };
  audioListeners.add((frame) => {
    if (backchannelHoldUntil && Date.now() < backchannelHoldUntil) {
      heldFrames.push(frame);
      if (heldFrames.length > MAX_HELD_FRAMES) heldFrames.shift();
      if (holdFlushTimer === null) armHoldFlush();
      return;
    }
    if (hasHeldAudio()) flushHeldFrames(true);
    processAudioFrame(frame);
  });
  const onVisibilityChange = () => {
    if (document.hidden || document.visibilityState === "hidden") {
      cancelFocus();
      return;
    }
    if (hasHeldAudio() && Date.now() >= backchannelHoldUntil) flushHeldFrames(true);
    engine.recoverIfSuspended();
  };
  try {
    document.addEventListener?.("visibilitychange", onVisibilityChange);
  } catch {
  }
  const doSkipAudio = (sidArg) => {
    const sid = sidArg ?? activeSessionId ?? focusedSessionId;
    ui.ttsBusy = false;
    if (sid) {
      const prevLine = rejectSeqUpTo.get(sid) ?? -1;
      rejectSeqUpTo.set(sid, Math.max(prevLine, lastFinalSeq.get(sid) ?? -1, curSentenceId ?? -1));
    }
    curSentenceId = null;
    curChunks = [];
    curBytes = 0;
    curChunkCount = 0;
    backchannelHoldUntil = 0;
    flushHeldFrames(false);
    stopPlayback();
  };
  const muteReading = (untilNextRun) => {
    const sid = activeSessionId ?? focusedSessionId;
    const turn = sid ? currentTurn.get(sid) : void 0;
    if (sid) {
      rejectSeqUpTo.set(sid, STOP_READING_LINE);
      if (untilNextRun) stopUntilRun.add(sid);
      else stopUntilRun.delete(sid);
      if (turn !== void 0) mutedThrough = { sessionId: sid, turn };
    }
    doSkipAudio(sid);
    return turn;
  };
  const stopPlayback = () => {
    refActive = false;
    refChunks.length = 0;
    refTotal = 0;
    clearCaptionLinger();
    captionPinned = false;
    ui.captionLinger = false;
    engine.stopResumeWatchdog();
    skippingAudio = true;
    try {
      engine.skip();
    } finally {
      skippingAudio = false;
    }
    playingEndAt = 0;
  };
  const busApi = {
    get activeSessionId() {
      return activeSessionId;
    },
    readLiveInput(sessionId) {
      return readHostInput(sessionId);
    },
    readLiveInputToken(sessionId) {
      return readHostToken(sessionId);
    },
    setDraftAutoSendGuard(sessionId, revision) {
      armDraftAutoSendGuard(sessionId, revision);
    },
    watchDraftCandidate(sessionId, candidate) {
      watchDraftCandidate(sessionId, candidate);
    },
    beginSteer(sessionId, token, draft) {
      return beginSteer(sessionId, token);
    },
    endSteer(sessionId, requestId) {
      return endSteer(sessionId, requestId);
    },
    steerPending(sessionId) {
      return !!sessionId && steerPending(sessionId);
    },
    draftAutoSendBlocked(sessionId) {
      return !!sessionId && draftAutoSendBlocked(sessionId);
    },
    ui,
    subscribe(fn) {
      listeners2.add(fn);
      fn({ active: activeSessionId, ui: { ...ui, levels: [...ui.levels], botLevels: [...ui.botLevels] } });
      return () => {
        listeners2.delete(fn);
      };
    },
    setNotice(hint) {
      ui.notice = hint;
      notify();
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        noticeTimer = null;
        if (ui.notice === hint) {
          ui.notice = null;
          notify();
        }
      }, 5e3);
      noticeTimer?.unref?.();
    },
    setUi,
    dismissCaption() {
      clearCaptionLinger();
      captionPinned = false;
      if (ui.captionLinger || !ui.playing && ui.playingCaption !== null) {
        ui.captionLinger = false;
        ui.playingCaption = null;
        notify();
      }
    },
    holdCaptionLinger(pinned) {
      captionPinned = pinned;
      if (pinned) {
        clearCaptionLinger();
      } else if (!ui.playing && ui.captionLinger) {
        clearCaptionLinger();
        captionLingerTimer = setTimeout(() => {
          captionLingerTimer = null;
          if (!ui.playing && !captionPinned) {
            ui.captionLinger = false;
            ui.playingCaption = null;
            notify();
          }
        }, CAPTION_LINGER_MS);
        captionLingerTimer?.unref?.();
      }
    },
    /** isPlaying 尾音截止墙钟：playing 或尾音宽限期内均视为「AI 正在朗读」。 */
    playingTailUntil() {
      return playingEndAt + ECHO_TAIL_MS + refDelaySamples / SAMPLE_RATE_16K * 1e3;
    },
    isPreemptedByOther(sessionId) {
      if (voiceActive !== null && voiceActive !== sessionId) return true;
      if (voiceOwnerTab !== null && voiceOwnerTab !== TAB_ID) return true;
      return false;
    },
    async enter(sessionId) {
      engine.resetFallback();
      try {
        const res = await fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: true, tabId: TAB_ID, lang: activeLocale() }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
          // I-7：宿主无响应不再让按钮永久 pending
        });
        const out = await res.json();
        const owned = out.stale ? null : out.active === sessionId ? sessionId : null;
        activeSessionId = owned;
        playingEndAt = 0;
        notify();
        if (!res.ok) return { ok: false, error: errorText(out, "enterFail") };
        return {
          ok: owned === sessionId,
          preempted: !out.stale && out.active !== null && out.active !== sessionId,
          error: owned === sessionId ? void 0 : t("enterFail")
        };
      } catch {
        void fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: false, tabId: TAB_ID }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
        }).catch(() => {
        });
        return { ok: false, error: t("enterFail") };
      }
    },
    async exit(sessionId, keepAudio) {
      engine.resetFallback();
      resetTelemetry();
      ui.turn = "idle";
      if (ui.notice === t("ttsKeyMissingNotice")) {
        ui.notice = null;
        notify();
      }
      if (!keepAudio) {
        doSkipAudio();
      }
      try {
        const res = await fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: false, tabId: TAB_ID }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
          // I-7
        });
        await res.json();
        if (activeSessionId === sessionId) {
          activeSessionId = null;
          notify();
        }
      } catch {
      }
    },
    onAudioFrame(fn) {
      audioListeners.add(fn);
      return () => {
        audioListeners.delete(fn);
      };
    },
    hasHeldAudio,
    hasPendingAudio: engine.hasPending,
    muteReading,
    setBackchannelHold(untilMs) {
      if (!untilMs || untilMs <= Date.now()) {
        backchannelHoldUntil = 0;
        flushHeldFrames(false);
        return;
      }
      backchannelHoldUntil = untilMs;
      if (ui.playing) {
        heldSentences = engine.afterCurrent();
        stopPlayback();
      }
      debugLog("backchannel-hold", { untilMs, held: heldFrames.length });
      if (hasHeldAudio()) armHoldFlush();
    },
    skipAudio() {
      doSkipAudio();
    },
    skipSentence() {
      if (!ui.playing) return;
      const remaining = engine.afterCurrent();
      stopPlayback();
      for (const sentence of remaining) queuePlayback(sentence);
    },
    canReplay(readAloudHint) {
      return replayTarget(readAloudHint) !== null;
    },
    replayLast(readAloudHint) {
      const item = replayTarget(readAloudHint);
      if (!item) return false;
      stopPlayback();
      flushBeforeReplay([item]);
      replayLineIntoEngine(item);
      debugLog("tts-replay", { scope: "sentence", bytes: item.bytes.length, textLen: item.text.length });
      return true;
    },
    canReplayTurn(readAloudHint) {
      return lastTurnLines(readAloudHint).length > 0;
    },
    replayLastTurn(readAloudHint) {
      const lines = lastTurnLines(readAloudHint);
      if (lines.length === 0) return false;
      stopPlayback();
      flushBeforeReplay(lines);
      for (const line of lines) replayLineIntoEngine(line);
      debugLog("tts-replay", { scope: "turn", lines: lines.length });
      return true;
    },
    replayStats() {
      return replayStats();
    },
    echoForAsr() {
      return echoSource;
    },
    setEchoBypass(on) {
      echoBypass = on;
    },
    echoDelayMs() {
      return refDelaySamples / SAMPLE_RATE_16K * 1e3;
    },
    unduckAudio() {
      engine.unduck();
    },
    cancelTurn(sessionId) {
      try {
        ctx?.sessions?.binding?.(sessionId)?.session.cancel?.();
      } catch {
      }
    },
    steerSubmit(sessionId, text) {
      try {
        const session = ctx?.sessions?.binding?.(sessionId)?.session;
        return trySteerSubmit(session, text);
      } catch {
        return Promise.resolve(false);
      }
    },
    stampTelemetry,
    resetTelemetry,
    warmAudio() {
      engine.warm();
    },
    playbackLevel() {
      return engine.level();
    },
    runStarted(sessionId) {
      if (rejectSeqUpTo.get(sessionId) === STOP_READING_LINE) rejectSeqUpTo.delete(sessionId);
      stopUntilRun.delete(sessionId);
    },
    setFocusedSession(sessionId, owner = FOCUS_OWNER_DEFAULT) {
      if (sessionId === null) {
        const { changed, focused } = focusRelease(focusOwners, owner);
        if (!changed) return;
        cancelFocus();
        if (focusedSessionId !== focused) doSkipAudio(focusedSessionId);
        focusedSessionId = focused;
        if (focused !== null) {
          if (typeof document === "undefined" || document.visibilityState === "visible") postFocus(focused);
          return;
        }
        if (focusOwnerTab === TAB_ID) postFocus(null);
        return;
      }
      focusClaim(focusOwners, owner, sessionId);
      if (focusedSessionId !== null && focusedSessionId !== sessionId) doSkipAudio(focusedSessionId);
      focusedSessionId = sessionId;
      if (typeof document === "undefined" || document.visibilityState === "visible") postFocus(sessionId);
      else cancelFocus();
    },
    stopReading(untilNextRun = false) {
      const sid = activeSessionId ?? focusedSessionId;
      const turn = muteReading(untilNextRun);
      if (!sid) return;
      void fetch(`${location.origin}${basePath}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // reason=stop-reading：host 据此**不**动回合闸门（否则「停止朗读」后的排空分支
        // 会补发 tts-idle → mode:once 提前退出，R15 Important-1 回归）。
        body: cancelPayload({ sessionId: sid, keepAsr: true, reason: "stop-reading", turn }),
        signal: AbortSignal.timeout(3e3)
      }).catch(() => {
      });
    },
    dispose() {
      focusDisposed = true;
      cancelFocus();
      if (noticeTimer) {
        clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      clearCaptionLinger();
      captionPinned = false;
      ui.captionLinger = false;
      source?.close();
      source = null;
      try {
        document.removeEventListener?.("visibilitychange", onVisibilityChange);
      } catch {
      }
      flushHeldFrames(false);
      stopPlayback();
      listeners2.clear();
      audioListeners.clear();
      for (const sessionId of [...draftAutoSendGuards.keys()]) clearDraftAutoSendGuard(sessionId);
      for (const sessionId of [...draftCandidateWatches.keys()]) clearDraftCandidateWatch(sessionId);
      steerRequests.clear();
    }
  };
  return busApi;
}
var styleRefCount = 0;
var styleEl = null;
var VOICE_CSS_ATTR = "data-dshvm-css";
function useVoiceCss() {
  (0, import_react3.useEffect)(() => {
    styleRefCount++;
    if (!styleEl) {
      document.head.querySelectorAll?.(`style[${VOICE_CSS_ATTR}]`).forEach?.((n) => n.remove());
      const el = document.createElement("style");
      el.setAttribute?.(VOICE_CSS_ATTR, "");
      el.textContent = `
@keyframes dshvm-fadein { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
@keyframes dshvm-eq { 0%, 100% { transform: scaleY(0.35) } 50% { transform: scaleY(1) } }
@keyframes dshvm-spin { to { transform: rotate(360deg) } }
.dshvm-bar, .dshvm-bar-bot { width: 3px; border-radius: 99px; transition: height 0.08s linear, opacity 0.08s linear }
/* \u9EA6\u514B\u98CE\u6309\u94AE\u6240\u5728\u7684\u5BBF\u4E3B\u5BB9\u5668\u4E5F\u7981\u9009\uFF1A\u624B\u6307\u504F\u5927\u65F6\u957F\u6309\u53EF\u80FD\u547D\u4E2D\u6309\u94AE\u5916\u4FA7\u7684\u5BB9\u5668\u7559\u767D\uFF0C
   \u6D4F\u89C8\u5668\u5C31\u8FD1\u9009\u4E2D\u300C\u8BED\u97F3\u300D\u6807\u7B7E\u6587\u5B57\u3002 */
:has(> [data-dshvm="mic"]), :has(> [data-dshvm="mic-group"]) { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none }
/* \u6309\u4F4F\u8BF4\u8BDD\u671F\u95F4\u6574\u9875\u7981\u9009\uFF08!important \u538B\u8FC7\u5BBF\u4E3B\u6837\u5F0F\uFF09\uFF1A\u5B89\u5353/\u684C\u9762\u5728\u957F\u6309\u6216\u6309\u4F4F\u5FAE\u62D6\u65F6
   \u4F1A\u4ECE\u6309\u94AE\u9644\u8FD1\u5F00\u59CB\u9009\u533A\uFF0C\u51FA\u73B0\u84DD\u8272\u9AD8\u4EAE\u548C\u9009\u62E9\u624B\u67C4\uFF0C\u5BFC\u81F4\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u4E0D\u53EF\u7528\u3002 */
html.dshvm-holding, html.dshvm-holding * {
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-touch-callout: none !important;
}
/* \u6279 3\uFF1A\u5B57\u5E55\u4E2D\u6587\u957F\u8BCD/URL \u6362\u884C + \u5B89\u5168\u533A\u4E0E\u77EE\u5C4F\u52A8\u6001\u89C6\u53E3\u9002\u914D\u3002 */
.dshvm-caption { word-break: break-word; overflow-wrap: anywhere; }
.dshvm-caption-overlay {
  right: max(16px, calc(env(safe-area-inset-right, 0px) + 12px)) !important;
  bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important;
}
@supports (height: 100dvh) {
  .dshvm-caption-overlay { max-height: 30dvh !important; }
}
@media (max-width: 520px) {
  .dshvm-caption-overlay {
    left: max(12px, env(safe-area-inset-left, 0px)) !important;
    right: max(12px, env(safe-area-inset-right, 0px)) !important;
    bottom: calc(88px + env(safe-area-inset-bottom, 0px)) !important;
    max-width: calc(100vw - 24px) !important;
  }
}
/* \u9EA6\u514B\u98CE\u6309\u94AE\uFF08PR #16 by dyguests\uFF09\uFF1A\u72B6\u6001\u5168\u5728\u6309\u94AE\u4E0A\u2014\u2014\u989C\u8272\u533A\u5206\u6A21\u5F0F\uFF0C\u7AD6\u6761\u8DDF\u968F\u7535\u5E73\uFF0C
   \u7B49\u5F85\u8F6C\u5708\u3001\u6536\u5C3E\u5BF9\u52FE\u3001\u53F3\u4E0A\u6A59\u70B9=\u68C0\u6D4B\u5230\u8BF4\u8BDD\u3001\u5DE6\u4E0A\u7EA2\u70B9=\u51FA\u9519\u3002\u989C\u8272\u8D70 dsw \u53D8\u91CF\uFF0C\u65E7\u5BBF\u4E3B\u65E0\u53D8\u91CF\u65F6\u7528\u515C\u5E95\u8272\u3002 */
.dshvm-mic {
  position: relative; flex: none; width: 34px; height: 34px; padding: 0;
  display: grid; place-items: center; border: none; border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-secondary, #8b949e); cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
}
.dshvm-mic:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); }
.dshvm-mic:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -2px; }
.dshvm-mic svg { display: block; }
.dshvm-mic[data-state="pending"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="on"] { --c: var(--dsw-alias-state-success-primary, #2ea043); }
.dshvm-mic[data-state="hold"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="holding"] { --c: var(--dsw-alias-state-error-primary, #f85149); }
.dshvm-mic[data-state="reading"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="waiting"], .dshvm-mic[data-state="ending"] { --c: var(--dsw-alias-label-tertiary, #8b949e); }
.dshvm-mic[data-state]:not([data-state="off"]) { color: var(--c); background: color-mix(in srgb, var(--c) 13%, transparent); }
.dshvm-mic[data-state="on"], .dshvm-mic[data-state="reading"] { box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 10%, transparent); }
.dshvm-mic[data-state]:not([data-state="off"]):hover { background: color-mix(in srgb, var(--c) 20%, transparent); }
.dshvm-eq { display: inline-flex; align-items: center; justify-content: center; gap: 2px; width: 16px; height: 16px; pointer-events: none; }
.dshvm-eq i { display: block; width: 3px; border-radius: 2px; background: currentColor; }
.dshvm-eq-out { gap: 1.5px; }
.dshvm-eq-out i { width: 2px; }
.dshvm-mic-dot { position: absolute; top: 0; width: 7px; height: 7px; border-radius: 999px; pointer-events: none;
  box-shadow: 0 0 0 2px var(--dsw-specific-input-major, transparent); }
.dshvm-mic-dot[data-kind="vad"] { right: 0; background: var(--dsw-alias-state-warn-primary, #d29922); }
.dshvm-mic-dot[data-kind="error"] { left: 0; background: var(--dsw-alias-state-error-primary, #f85149); }
.dshvm-mic-timer { position: absolute; left: 50%; top: calc(100% + 2px); transform: translateX(-50%); padding: 0 3px; border-radius: 4px;
  background: var(--dsw-specific-input-major, transparent); font-size: 9.5px; line-height: 12px; color: var(--dsw-alias-label-tertiary, #8b949e);
  font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
.dshvm-recovery { position:absolute; right:0; bottom:calc(100% + 6px); z-index:5; width:min(300px, 68vw); border-radius:10px; padding:10px; background:var(--dsw-alias-bg-layer-3, Canvas); color:var(--dsw-alias-label-primary, CanvasText); box-shadow:0 3px 16px #0002; font-size:13px; white-space:normal; }
.dshvm-recovery > span { display:block; max-height:20vh; overflow:auto; overflow-wrap:anywhere; user-select:text; margin:6px 0; }
.dshvm-recovery > button { margin-inline-end:8px; cursor:pointer; color:inherit; }
.dshvm-mic-group { display: inline-flex; align-items: center; gap: 2px; position: relative; flex: none; }
.dshvm-mic-more {
  display: none; width: 26px; height: 34px; padding: 0; border: none; border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-tertiary, #8b949e); cursor: pointer;
  place-items: center; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.dshvm-mic-more:hover, .dshvm-mic-more[aria-expanded="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14));
  color: var(--dsw-alias-label-primary, inherit);
}
.dshvm-mic-more:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -2px; }
@media (pointer: coarse), (hover: none) { .dshvm-mic-more { display: inline-grid; } }
.dshvm-spin { animation: dshvm-spin 0.9s linear infinite; }
.dshvm-menu { display: flex; flex-direction: column; gap: 2px; padding: 6px; border-radius: 10px;
  max-height: calc(100vh - 16px); max-height: calc(100dvh - 16px); overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-3, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(139,148,158,.35));
  box-shadow: 0 8px 24px rgba(15, 17, 21, 0.14); color: var(--dsw-alias-label-primary, #1f2328);
  font-family: inherit; font-size: 12px; animation: dshvm-fadein 0.12s ease; }
.dshvm-menu-label { padding: 2px 8px 4px; font-size: 11px; color: var(--dsw-alias-label-tertiary, #8b949e); }
.dshvm-menu-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 5px 8px;
  border: none; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font: inherit; font-size: 12px; text-align: left; }
.dshvm-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); }
.dshvm-menu-item:focus-visible { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); outline: 1.5px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -1.5px; }
.dshvm-menu-item:disabled { opacity: .45; cursor: default; }
.dshvm-menu-item:disabled:hover { background: transparent; }
@media (pointer: coarse) { .dshvm-menu-item { padding: 9px 10px; font-size: 13px; } }
.dshvm-menu-check { color: var(--dsw-alias-state-business-primary, #58a6ff); font-size: 11px; }
.dshvm-menu-sep { height: 1px; margin: 4px 2px; background: var(--dsw-alias-border-l1, rgba(139,148,158,.25)); }
.dshvm-statusbar-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 120px; min-width: 0; line-height: 18px; }
@media (max-width: 520px) {
  .dshvm-statusbar-text { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
}
@media (prefers-reduced-motion: reduce) { .dshvm-spin, .dshvm-menu, .dshvm-eq-bar { animation: none !important; } }
`;
      document.head.appendChild(el);
      styleEl = el;
    }
    return () => {
      styleRefCount = Math.max(0, styleRefCount - 1);
      if (styleRefCount === 0 && styleEl) {
        styleEl.remove();
        styleEl = null;
      }
    };
  }, []);
}
var noopSelectorHook = (_sel) => void 0;
var IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
var ONCE_SETTLE_MS = 1200;
var ONCE_NO_START_MS = 3e4;
var ONCE_STALL_MS = 1e4;
var ONCE_SYNTH_STALL_MS = 12e4 + ONCE_STALL_MS;
function MicMenu({
  scope,
  anchor,
  ignoreTarget,
  onClose,
  onReplayLast,
  onReplayTurn,
  canReplay,
  canReplayTurn
}) {
  const modeGroupId = React2.useId();
  const readGroupId = React2.useId();
  const [snap, setSnap] = (0, import_react3.useState)(() => scope.getSnapshot());
  (0, import_react3.useEffect)(() => scope.subscribe(() => setSnap({ ...scope.getSnapshot() })), [scope]);
  const menuRef = (0, import_react3.useRef)(null);
  const [adj, setAdj] = (0, import_react3.useState)(null);
  (0, import_react3.useEffect)(() => {
    const id = requestAnimationFrame(() => {
      const el = menuRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw2 = window.visualViewport?.width ?? window.innerWidth;
      const vh2 = window.visualViewport?.height ?? window.innerHeight;
      const next = clampMenuRect({
        menuW: el.offsetWidth || 208,
        menuH: el.offsetHeight || 0,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        vw: vw2,
        vh: vh2
      });
      if (next.dx !== 0 || next.dy !== 0 || next.w !== 0) setAdj(next);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  (0, import_react3.useEffect)(() => {
    menuRef.current?.querySelector("button")?.focus();
    const onDown = (e) => {
      if (e.target instanceof Node) {
        if (menuRef.current?.contains(e.target)) return;
        if (ignoreTarget?.contains(e.target)) return;
      }
      onClose(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose(true);
        return;
      }
      if (e.key === "Tab") {
        onClose(false);
        return;
      }
      if (e.key === "Home" || e.key === "End") {
        const items2 = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
        if (items2.length > 0) {
          e.preventDefault();
          items2[e.key === "Home" ? 0 : items2.length - 1]?.focus();
        }
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
      const i = items.indexOf(document.activeElement);
      const next = menuFocusIndex(i, items.length, e.key === "ArrowDown" ? 1 : -1);
      if (next >= 0) items[next]?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [onClose, ignoreTarget]);
  const v = snap.value ?? {};
  const width = 208;
  const vw = typeof window !== "undefined" ? window.visualViewport?.width ?? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.visualViewport?.height ?? window.innerHeight : 768;
  const r = anchor?.getBoundingClientRect();
  const below = !r || r.top < 340;
  const pos = {
    position: "fixed",
    zIndex: 9999,
    width: adj?.w || width,
    left: r ? Math.max(8, Math.min(vw - width - 8, Math.round(r.right - width))) : 8,
    ...below ? { top: r ? Math.round(r.bottom + 8) : 96 } : { bottom: Math.round(vh - r.top + 8) },
    ...adj && (adj.dx !== 0 || adj.dy !== 0) ? { transform: `translate(${adj.dx}px, ${adj.dy}px)` } : null
  };
  const item = (role2, checked, label, onPick) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", role: role2, "aria-checked": checked, className: "dshvm-menu-item", onClick: onPick, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dshvm-menu-check", "aria-hidden": "true", children: checked ? "\u2713" : "" })
  ] }, label);
  const action = (key, label, onPick, disabled = false) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", role: "menuitem", className: "dshvm-menu-item", disabled, onClick: onPick, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: label }) }, key);
  const set2 = (field, value) => {
    void Promise.resolve(scope.set(field, value)).then((ok) => {
      if (ok !== false && (field === "mode" || field === "autoSend")) {
        try {
          window.dispatchEvent(new Event("dshvm-settings-changed"));
        } catch {
        }
      }
    });
  };
  const mode = v.mode === "hold" || v.mode === "once" ? v.mode : "toggle";
  const read = v.readAloud === "always" || v.readAloud === "off" ? v.readAloud : "voice";
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { ref: menuRef, className: "dshvm-menu", role: "menu", "aria-label": t("stateVoiceMode"), style: pos, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { role: "group", "aria-labelledby": modeGroupId, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { id: modeGroupId, className: "dshvm-menu-label", children: t("modeLabel") }),
      ["toggle", "hold", "once"].map(
        (m) => item("menuitemradio", mode === m, t(m === "toggle" ? "modeToggle" : m === "hold" ? "modeHold" : "modeOnce"), () => set2("mode", m))
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { role: "group", "aria-labelledby": readGroupId, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { id: readGroupId, className: "dshvm-menu-label", children: t("readAloudLabel") }),
      ["voice", "always", "off"].map(
        (m) => item("menuitemradio", read === m, t(m === "voice" ? "readAloudVoice" : m === "always" ? "readAloudAlways" : "readAloudOff"), () => set2("readAloud", m))
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    item("menuitemcheckbox", v.showCaptions !== false, t("showCaptionsLabel"), () => set2("showCaptions", v.showCaptions === false)),
    item("menuitemcheckbox", v.showStatusBar !== false, t("showStatusBarLabel"), () => set2("showStatusBar", v.showStatusBar === false)),
    item("menuitemcheckbox", v.autoSend !== false, t("autoSendLabel"), () => set2("autoSend", v.autoSend === false)),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    action("replay-last", t("replayLastLabel"), onReplayLast, !canReplay || read === "off"),
    action("replay-turn", t("replayTurnLabel"), onReplayTurn, !canReplayTurn || read === "off")
  ] });
}
function MicButton({
  bus,
  scope,
  sessionId,
  useSession,
  useInput,
  inputActions
}) {
  useLang();
  const [local, setLocal] = (0, import_react3.useState)("off");
  const localRef = (0, import_react3.useRef)("off");
  const sidRef = (0, import_react3.useRef)(sessionId);
  const prevSidRef = (0, import_react3.useRef)(sessionId);
  const engineRef = (0, import_react3.useRef)(null);
  const micReadyRef = (0, import_react3.useRef)(false);
  const hostEnteredRef = (0, import_react3.useRef)(false);
  const enterEpochRef = (0, import_react3.useRef)(0);
  const actionsRef = (0, import_react3.useRef)(inputActions);
  const submitTimerRef = (0, import_react3.useRef)(null);
  const autoSendTimerRef = (0, import_react3.useRef)(null);
  const autoSendPendingRef = (0, import_react3.useRef)(null);
  const autoSendPendingIdentityRef = (0, import_react3.useRef)(void 0);
  const ownDraftRevisionRef = (0, import_react3.useRef)(void 0);
  const inflightCandidateRef = (0, import_react3.useRef)(void 0);
  const steerPendingRef = (0, import_react3.useRef)(void 0);
  const speechOpenSeqRef = (0, import_react3.useRef)(0);
  const autoSendBlockedRef = (0, import_react3.useRef)(/* @__PURE__ */ new Map());
  const pendingSuppressedExitRef = (0, import_react3.useRef)(false);
  const expectedDraftRevRef = (0, import_react3.useRef)(void 0);
  const expectedDraftRevSessionRef = (0, import_react3.useRef)(void 0);
  const expectedDraftRevActionsRef = (0, import_react3.useRef)(void 0);
  const [unwritten, setUnwritten] = (0, import_react3.useState)(null);
  const configRequest = (0, import_react3.useRef)(0);
  const idleTimerRef = (0, import_react3.useRef)(null);
  const idleWarnTimerRef = (0, import_react3.useRef)(null);
  const idleWarnActiveRef = (0, import_react3.useRef)(false);
  const idleClearErrorRef = (0, import_react3.useRef)(null);
  const idleUserActivityAtRef = (0, import_react3.useRef)(Date.now());
  const runningRef = (0, import_react3.useRef)(false);
  const mountedRef = (0, import_react3.useRef)(true);
  const holdCtrlRef = (0, import_react3.useRef)(false);
  const manualHoldRef = (0, import_react3.useRef)(false);
  const breakRef = (0, import_react3.useRef)(null);
  const pausedForHiddenRef = (0, import_react3.useRef)(false);
  const hiddenFlushRef = (0, import_react3.useRef)(null);
  const focusOwnerRef = (0, import_react3.useRef)(null);
  if (focusOwnerRef.current === null) focusOwnerRef.current = `mic-${++focusOwnerSeq}`;
  const focusOwner = focusOwnerRef.current;
  const onceRef = (0, import_react3.useRef)(null);
  const [onceWaiting, setOnceWaiting] = (0, import_react3.useState)(false);
  const [onceEnding, setOnceEnding] = (0, import_react3.useState)(false);
  const toggleHistRef = (0, import_react3.useRef)([]);
  const bootNow = () => bus.ui.boot ?? {
    basePath: "/voice-mode",
    silenceMs: 1500,
    interruptLevel: 0,
    idleTimeoutMinutes: 5,
    autoSend: true,
    autoResume: false,
    mode: "toggle",
    readAloud: "voice",
    showCaptions: true,
    showStatusBar: true,
    // 批 7O（ADR-0006）：bootNow 兜底默认与 VOICE_SETTINGS_DEFAULTS 对齐为 detect。
    bargeInMode: "detect",
    echoGateDb: 6,
    shortcut: "Ctrl+Shift+V",
    composerShortcut: "Alt+Enter",
    wakeWord: "",
    streamingAsrModel: "zh",
    toolBeep: false,
    captionFontSize: 0,
    captionMaxWidth: 1,
    backchannelYield: true,
    // Issue #15 批 1 / ADR-0012：打断语音抢救默认 true。
    bargeInSalvage: true,
    llmCorrect: false,
    // Issue #93：采集端降噪（默认开）。
    noiseSuppression: true,
    yieldMs: 1500,
    // 批 B：5 ASR 字段默认值，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
    senseITN: true,
    senseVoice: true
  };
  useVoiceCss();
  const [, bumpUi] = (0, import_react3.useState)(0);
  const uiKeyRef = (0, import_react3.useRef)("");
  (0, import_react3.useEffect)(
    () => bus.subscribe(({ active, ui: u }) => {
      const key = `${active}|${u.state}|${u.error ?? ""}|${u.notice ?? ""}|${u.mode}|${u.wakeWord}|${u.ttsNotice ?? ""}|${u.playing}|${u.turn}|${u.sseDown}|${u.idleWarn}|${u.isSpeech}|${u.boot?.showStatusBar}`;
      if (key === uiKeyRef.current) return;
      uiKeyRef.current = key;
      bumpUi((t3) => t3 + 1);
    }),
    [bus]
  );
  const setLocalMode = (m) => {
    localRef.current = m;
    setLocal(m);
  };
  const versionNoticeShown = (0, import_react3.useRef)(false);
  const fetchConfig = async (refresh = false) => {
    const request = ++configRequest.current;
    try {
      const res = await fetch(`${location.origin}${BASE_PATH2}/config`, { signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS) });
      if (!res.ok) return bootNow();
      const c = await res.json();
      if (!mountedRef.current || request !== configRequest.current) return bootNow();
      try {
        const clientTag = String(BUILD_TAG);
        const hostTag = typeof c.buildTag === "string" ? c.buildTag : "";
        if (!versionNoticeShown.current && isVersionMismatch(clientTag, hostTag)) {
          versionNoticeShown.current = true;
          const msg = versionMismatchText(t("versionMismatchNotice"), clientTag, hostTag);
          bus.setNotice(msg);
          debugLog("version-mismatch", { client: clientTag, host: hostTag });
          console.warn(`[dsh-voice-mode] ${msg}`);
        }
      } catch {
      }
      const cur = bootNow();
      const next = {
        basePath: c.basePath ?? cur.basePath,
        silenceMs: c.silenceMs ?? cur.silenceMs,
        interruptLevel: c.interruptLevel ?? cur.interruptLevel,
        idleTimeoutMinutes: c.idleTimeoutMinutes ?? cur.idleTimeoutMinutes,
        autoSend: c.autoSend ?? cur.autoSend,
        autoResume: c.autoResume === true,
        mode: c.mode === "hold" || c.mode === "once" ? c.mode : "toggle",
        ...displaySettings(c),
        bargeInMode: c.bargeInMode === "manual" ? "manual" : c.bargeInMode === "detect" ? "detect" : "auto",
        echoGateDb: typeof c.echoGateDb === "number" ? Math.min(12, Math.max(3, c.echoGateDb)) : cur.echoGateDb,
        shortcut: typeof c.shortcut === "string" ? c.shortcut : cur.shortcut,
        composerShortcut: typeof c.composerShortcut === "string" ? c.composerShortcut : cur.composerShortcut,
        wakeWord: typeof c.wakeWord === "string" ? c.wakeWord : cur.wakeWord,
        streamingAsrModel: c.streamingAsrModel === "en" ? "en" : "zh",
        toolBeep: c.toolBeep === true,
        // 批 3：fetchConfig 是白名单拼接（plan §5.2 措辞「通用透传」与此处源码不符——见 commit message）
        captionFontSize: c.captionFontSize === 1 || c.captionFontSize === 2 || c.captionFontSize === 3 ? c.captionFontSize : 0,
        captionMaxWidth: c.captionMaxWidth === 0 || c.captionMaxWidth === 2 ? c.captionMaxWidth : 1,
        // 批 5：同模式（plan §7.2 表漏列 fetchConfig 字段透传，类批 3 captionFontSize 集成层补丁）
        backchannelYield: c.backchannelYield !== false,
        // Issue #15 批 1 / ADR-0012：打断语音抢救透传（同 backchannelYield 模式）。
        bargeInSalvage: c.bargeInSalvage !== false,
        llmCorrect: c.llmCorrect === true,
        // Issue #93：默认开；仅显式 false 才关闭（恢复 AEC 线性路径）。
        noiseSuppression: c.noiseSuppression !== false,
        // 批 G 任务 3：让位窗口时长（500-3000ms）；类型校验严格 + 默认值兜底。
        yieldMs: typeof c.yieldMs === "number" && c.yieldMs >= 500 && c.yieldMs <= 3e3 ? c.yieldMs : 1500,
        // 批 B：5 ASR 字段透传（host /config handler 在 c2120d9 已透传 4 字段，本批补 senseVoice + 客户端白名单对齐）。
        // 类型校验严格 + 默认值兜底，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
        senseITN: c.senseITN === false ? false : true,
        senseVoice: c.senseVoice === false ? false : true,
        // P1-2：引擎/预设透传（探针用；不改既有行为，缺省 undefined 时探针退回设置快照）。
        ttsEngine: c.ttsEngine,
        openaiPreset: typeof c.openaiPreset === "string" ? c.openaiPreset : "",
        voice: typeof c.voice === "string" ? c.voice : cur.voice,
        rate: typeof c.rate === "number" ? c.rate : cur.rate,
        // 2026-11-20 UX：云朗读鉴权状态（缺 Key 时进模式常驻提示，不必等一轮无声）。
        ttsNeedsKey: c.ttsNeedsKey === true,
        ttsKeyPresent: c.ttsKeyPresent === true
      };
      if (refresh && bus.activeSessionId && bus.ui.boot) {
        for (const { key } of NEXT_ENTRY_FIELD_SPECS) {
          if (key in cur) Object.assign(next, { [key]: cur[key] });
        }
      }
      if (next.shortcut && !parseShortcut(next.shortcut)) bus.setNotice(tk("shortcutInvalid"));
      bus.setUi({ boot: next, mode: next.mode, wakeWord: next.wakeWord });
      setRuntimeBoot(next);
      return next;
    } catch {
      return bootNow();
    }
  };
  const idleBusyNow = () => idleBusy({
    playing: bus.ui.playing,
    turn: bus.ui.turn,
    running: runningRef.current,
    hidden: document.hidden
  });
  const clearIdle = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (idleWarnTimerRef.current) {
      clearTimeout(idleWarnTimerRef.current);
      idleWarnTimerRef.current = null;
    }
    if (idleClearErrorRef.current) {
      clearTimeout(idleClearErrorRef.current);
      idleClearErrorRef.current = null;
    }
    if (idleWarnActiveRef.current) {
      idleWarnActiveRef.current = false;
      bus.setUi({ idleWarn: false });
    }
  };
  const resetIdle = (userActivity = true) => {
    clearIdle();
    if (userActivity) idleUserActivityAtRef.current = Date.now();
    const idleMs = (bootNow().idleTimeoutMinutes > 0 ? bootNow().idleTimeoutMinutes : 10) * 60 * 1e3;
    if (idleMs > 3e4) {
      idleWarnTimerRef.current = setTimeout(() => {
        idleWarnTimerRef.current = null;
        const action = idleAction({
          busy: idleBusyNow(),
          warn: true,
          sinceUserActivityMs: Date.now() - idleUserActivityAtRef.current
        });
        if (action === "renew") {
          resetIdle(false);
          return;
        }
        idleWarnActiveRef.current = true;
        bus.setUi({ idleWarn: true });
      }, idleMs - 3e4);
    }
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      const sid = sidRef.current;
      if (localRef.current === "on" && sid) {
        const action = idleAction({
          busy: idleBusyNow(),
          warn: false,
          sinceUserActivityMs: Date.now() - idleUserActivityAtRef.current
        });
        if (action === "renew") {
          resetIdle(false);
          return;
        }
        const quitMsg = t("idleTimeoutQuit");
        void exitModeRef.current("idle").then(() => {
          bus.setUi({ error: bus.ui.error ?? quitMsg });
          const prevClearError = idleClearErrorRef.current;
          if (prevClearError) clearTimeout(prevClearError);
          idleClearErrorRef.current = setTimeout(() => {
            idleClearErrorRef.current = null;
            if (bus.ui.error === quitMsg) bus.setUi({ error: null });
          }, 3e3);
        }).catch(() => {
        });
      }
    }, idleMs);
  };
  (0, import_react3.useEffect)(() => {
    return bus.subscribe(() => {
      const sid = sidRef.current;
      if (localRef.current !== "on") return;
      if (bus.activeSessionId !== sid) {
        setLocalMode("off");
        clearIdle();
        cancelPendingSubmit();
        cancelAutoSend();
        clearBreakTimer();
        if (breakDotsTimerRef.current) {
          clearTimeout(breakDotsTimerRef.current);
          breakDotsTimerRef.current = null;
        }
        setHolding(false);
        isSpeechTrueCount = 0;
        isSpeechFalseRun = 0;
        submitInFlightRef.current = false;
        correctCycleRef.current++;
        clearOnce();
        breakRef.current = null;
        manualHoldRef.current = false;
        holdCtrlRef.current = false;
        const engine = engineRef.current;
        engineRef.current = null;
        micReadyRef.current = false;
        hostEnteredRef.current = false;
        if (engine) void engine.stop();
        bus.resetTelemetry();
        bus.setUi({ state: "idle", partial: "", levels: [], botLevels: [], error: null, model: null, ttsNotice: null, isSpeech: void 0 });
      }
    });
  }, [bus]);
  const cancelPendingSubmit = () => {
    if (submitTimerRef.current) {
      clearInterval(submitTimerRef.current);
      submitTimerRef.current = null;
    }
  };
  const cancelAutoSend = (opts) => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    if (!opts?.keepPending) {
      autoSendPendingRef.current = null;
      autoSendPendingIdentityRef.current = void 0;
    }
  };
  const correctDraft = async (text) => {
    const hint = t("correctFixing");
    bus.setUi({ notice: hint });
    try {
      const r = await fetch(`${location.origin}${BASE_PATH2}/correct`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, lang: activeLocale() === "en" ? "en" : "zh" }),
        signal: AbortSignal.timeout(12e3)
        // 上限 12s——超时按原文发，不等纠错
      });
      if (bus.ui.notice === hint) bus.setUi({ notice: null });
      if (!r.ok) return text;
      const out = await r.json();
      const corrected = typeof out.text === "string" ? out.text.trim() : "";
      return corrected || text;
    } catch (e) {
      if (bus.ui.notice === hint) bus.setUi({ notice: null });
      if (e instanceof DOMException && e.name === "TimeoutError") bus.setNotice(t("correctAbandoned"));
      return text;
    }
  };
  const readLiveInput = () => {
    const session = sidRef.current;
    if (!session) return void 0;
    let raw;
    try {
      raw = bus.readLiveInput?.(session);
    } catch {
      return void 0;
    }
    if (!raw || typeof raw !== "object") return void 0;
    if (typeof raw.draft !== "string" || typeof raw.draftRev !== "number" || typeof raw.phase !== "string" || raw.phase === "" || !Array.isArray(raw.attachmentIds) && !Array.isArray(raw.imageIds) || !Array.isArray(raw.occurrences)) return void 0;
    const rawIds = Array.isArray(raw.attachmentIds) ? raw.attachmentIds : Array.isArray(raw.imageIds) ? raw.imageIds : [];
    let token;
    try {
      token = bus.readLiveInputToken?.(session);
    } catch {
      token = void 0;
    }
    return {
      draft: typeof raw.draft === "string" ? raw.draft : "",
      attachments: JSON.stringify(rawIds),
      attachmentsCount: rawIds.length,
      occurrences: Array.isArray(raw.occurrences) ? raw.occurrences : EMPTY_OCCURRENCES,
      hasCommand: raw.claim !== void 0 && raw.claim !== null,
      hasStructure: needsInsert(raw),
      phase: typeof raw.phase === "string" ? raw.phase : "",
      rev: typeof raw.draftRev === "number" ? raw.draftRev : void 0,
      token
    };
  };
  const adoptLiveInput = (live) => {
    draftRef.current = live.draft;
    occurrencesRef.current = live.occurrences;
    claimRef.current = live.hasCommand;
    quoteRef.current = live.hasStructure ? 1 : 0;
    attachmentsRef.current = live.attachments;
    attachRef.current = live.attachmentsCount > 0 ? 1 : 0;
    phaseRef.current = live.phase;
    if (live.rev !== void 0) expectedDraftRevRef.current = live.rev;
  };
  const refreshLiveInput = () => {
    const live = readLiveInput();
    if (!live) return false;
    adoptLiveInput(live);
    return true;
  };
  const protectedInput = () => {
    const live = readLiveInput();
    if (live) return shouldSkipDraftWriteback(live.hasStructure ? 1 : 0, live.attachmentsCount > 0 ? 1 : 0);
    return shouldSkipDraftWriteback(quoteRef.current, attachRef.current);
  };
  const liveDraftRevision = () => {
    const live = readLiveInput();
    if (live) return live.rev;
    try {
      return actionsRef.current?.captureInsertion?.().draftRev;
    } catch {
      return void 0;
    }
  };
  const noteDraftRevision = (rev) => {
    const value = rev ?? liveDraftRevision();
    if (typeof value === "number") {
      expectedDraftRevRef.current = Math.max(expectedDraftRevRef.current ?? value, value);
    }
  };
  const draftInputStale = () => {
    const live = liveDraftRevision();
    const expected = expectedDraftRevRef.current;
    return live !== void 0 && expected !== void 0 && live !== expected;
  };
  const autoSendBlockedFor = (session) => {
    if (!session) return false;
    if (bus.draftAutoSendBlocked?.(session)) return true;
    return autoSendBlockedRef.current.has(session);
  };
  const markAutoSendBlocked = (session) => {
    if (!session) return;
    const live = readLiveInput();
    if (bus.setDraftAutoSendGuard) {
      let targetRev;
      try {
        const raw = bus.readLiveInput?.(session);
        if (raw && typeof raw.draftRev === "number") targetRev = raw.draftRev;
      } catch {
      }
      if (targetRev === void 0 && session === sidRef.current && live) targetRev = live.rev;
      bus.setDraftAutoSendGuard(session, targetRev ?? -1);
      autoSendBlockedRef.current.delete(session);
    } else {
      autoSendBlockedRef.current.set(session, true);
    }
  };
  const maybeExitSuppressed = () => {
    if (!pendingSuppressedExitRef.current) return false;
    const eng = engineRef.current;
    if (!eng) {
      pendingSuppressedExitRef.current = false;
      return false;
    }
    if (eng.holding || eng.hasPendingFinals?.() || eng.hasActiveSpeech?.()) return false;
    pendingSuppressedExitRef.current = false;
    clearHoldExit();
    void exitModeRef.current("manual");
    return true;
  };
  const noteSubmissionGaveUp = () => {
    const eng = engineRef.current;
    if (eng && (eng.state === "speech" || eng.holding || eng.hasPendingFinals?.() || eng.hasActiveSpeech?.())) {
      return;
    }
    if (bootNow().mode === "once" || holdReleaseExitRef.current) {
      pendingSuppressedExitRef.current = true;
      maybeExitSuppressed();
    }
  };
  const writeFinal = (text, tailToReplace = "") => {
    const actions = actionsRef.current;
    const hasLive = refreshLiveInput();
    if (editingLocked()) return null;
    if (!hasLive) {
      if (!text.trim()) return null;
      return insertFinal(actions, text, attachmentsRef.current);
    }
    if (protectedInput()) {
      const inserted = insertFinal(actions, text, attachmentsRef.current);
      if (inserted) {
        refreshLiveInput();
        const liveNow = readLiveInput();
        if (liveNow?.rev !== void 0) inserted.revision = liveNow.rev;
        else noteDraftRevision(inserted.revision);
        inserted.attachments = attachmentsRef.current;
      }
      return inserted;
    }
    if (!actions?.setDraft) return null;
    try {
      const composed = composeDraft(draftRef.current, tailToReplace, text);
      actions.setDraft(composed);
      if (!refreshLiveInput()) {
        draftRef.current = composed;
        noteDraftRevision();
      }
      return composed;
    } catch {
      return null;
    }
  };
  const editingLocked = () => {
    const live = readLiveInput();
    return ["submitting", "adjudicating", "sending"].includes(live?.phase || phaseRef.current);
  };
  const stillCurrent = (saved, identity) => {
    refreshLiveInput();
    const live = readLiveInput();
    if (!live) return false;
    if (editingLocked()) return false;
    if (identity) {
      const sid = sidRef.current;
      if (!sid) return false;
      if (identity.sid !== sid) return false;
      if (identity.token !== void 0) {
        let tokenNow;
        try {
          tokenNow = bus.readLiveInputToken?.(sid);
        } catch {
          tokenNow = void 0;
        }
        if (tokenNow !== identity.token) return false;
      }
      if (identity.rev !== void 0 && live.rev !== void 0 && live.rev !== identity.rev) return false;
      if (identity.attachments !== attachmentsRef.current) return false;
    }
    if (typeof saved === "string") return !protectedInput() && draftRef.current.trim() === saved.trim();
    return saved.revision !== void 0 && saved.revision === draftRevision(actionsRef.current) && saved.attachments === attachmentsRef.current;
  };
  const submissionStillValid = (saved, expectedDraft, expectedRev, expectedSession, expectedToken) => {
    refreshLiveInput();
    const live = readLiveInput();
    if (!live) return false;
    if (editingLocked() || autoSendBlockedFor(sidRef.current)) return false;
    const sid = sidRef.current;
    if (!sid) return false;
    if (expectedSession !== void 0 && sid !== expectedSession) return false;
    if (expectedToken !== void 0) {
      let tokenNow;
      try {
        tokenNow = bus.readLiveInputToken?.(sid);
      } catch {
        tokenNow = void 0;
      }
      if (tokenNow !== expectedToken) return false;
    }
    if (saved && typeof saved === "object") return stillCurrent(saved);
    if (protectedInput() || draftRef.current.trim() !== expectedDraft.trim()) return false;
    if (expectedRev !== void 0 && live.rev !== expectedRev) return false;
    return true;
  };
  const guardPendingAttachmentMismatch = () => {
    const pending = autoSendPendingRef.current;
    const identity = autoSendPendingIdentityRef.current;
    if (!pending || !identity) return false;
    const live = readLiveInput();
    if (!live) return false;
    const draftNow = live.draft.trim();
    const candidateDraft = identity.draft.trim();
    const revMatches = identity.rev === void 0 || live.rev === void 0 || live.rev === identity.rev;
    if (draftNow === "" || !revMatches) {
      autoSendPendingRef.current = null;
      autoSendPendingIdentityRef.current = void 0;
      return false;
    }
    if (candidateDraft === "" || !containsOwnedDraftCandidate(draftNow, candidateDraft)) {
      autoSendPendingRef.current = null;
      autoSendPendingIdentityRef.current = void 0;
      return false;
    }
    if (live.attachments === identity.attachments) return false;
    autoSendPendingRef.current = null;
    autoSendPendingIdentityRef.current = void 0;
    markAutoSendBlocked(identity.sid);
    return true;
  };
  const watchCurrentDraftCandidate = (sessionId2) => {
    const sid = sessionId2 ?? sidRef.current;
    if (!sid) return;
    refreshLiveInput();
    const live = readLiveInput();
    if (!live || !live.draft.trim()) return;
    bus.watchDraftCandidate?.(sid, { draft: live.draft, attachments: live.attachments, token: live.token });
  };
  const syncPendingIdentityRevision = () => {
    const identity = autoSendPendingIdentityRef.current;
    if (!identity) return;
    const live = readLiveInput();
    if (!live || identity.sid !== sidRef.current) return;
    if (identity.token !== void 0 && live.token !== void 0 && identity.token !== live.token) return;
    identity.rev = live.rev;
  };
  const recordOwnDraftRevision = () => {
    const live = readLiveInput();
    if (!live || live.rev === void 0) return;
    ownDraftRevisionRef.current = { sid: sidRef.current, token: live.token, rev: live.rev };
  };
  const pauseSubmissionCandidate = (snapshot2, original) => {
    if (!refreshLiveInput()) return;
    const live = readLiveInput();
    if (!live) return;
    if (original?.token !== void 0 && live.token !== void 0 && original.token !== live.token) {
      return;
    }
    if (original?.invalidated) return;
    if (protectedInput() || editingLocked()) return;
    const current = draftRef.current;
    const stripped = lastPartialRef.current ? composeDraft(current, lastPartialRef.current, "").trim() : current.trim();
    if (stripped === snapshot2.trim()) {
      const sid = sidRef.current ?? original?.sid ?? "";
      const own = ownDraftRevisionRef.current;
      const revTrusted = original === void 0 || original.rev === void 0 || live.rev === original.rev || own !== void 0 && own.sid === sid && own.token === live.token && own.rev === live.rev;
      if (!revTrusted) return;
      const attachments = original?.attachments ?? live?.attachments ?? attachmentsRef.current;
      const token = original?.token ?? live?.token;
      autoSendPendingRef.current = snapshot2;
      autoSendPendingIdentityRef.current = {
        sid,
        token,
        rev: live?.rev,
        attachments,
        draft: snapshot2
      };
      if (sid) {
        bus.watchDraftCandidate?.(sid, {
          draft: snapshot2,
          attachments,
          token
        });
      }
    }
  };
  const liveTailSpanFor = (written) => {
    if (!written?.tail) return null;
    if (!refreshLiveInput()) return null;
    const live = readLiveInput();
    if (!live) return null;
    if (written.rev === void 0 || written.token === void 0) return null;
    if (live.token === void 0 || live.token !== written.token) return null;
    if (live.rev !== written.rev) {
      return null;
    }
    return tailSpanFor(draftRef.current, written, occurrencesRef.current, claimRef.current);
  };
  const removeWrittenTail = (written) => {
    const hasLive = refreshLiveInput();
    if (!hasLive || !written?.tail || editingLocked()) return false;
    const span = liveTailSpanFor(written);
    if (!span) return false;
    const actions = actionsRef.current;
    if (actions?.captureInsertion && actions.insertText) {
      const start = span.start > 0 && draftRef.current[span.start - 1] === " " ? span.start - 1 : span.start;
      if (!replaceTail(actions, { start, end: span.end }, "", attachmentsRef.current)) return false;
      if (!refreshLiveInput()) {
        draftRef.current = draftRef.current.slice(0, start) + draftRef.current.slice(span.end);
        noteDraftRevision();
      }
      syncPendingIdentityRevision();
      recordOwnDraftRevision();
      return true;
    }
    if (protectedInput() || typeof actions?.setDraft !== "function") return false;
    try {
      const next = composeDraft(draftRef.current, written.tail, "");
      actions.setDraft(next);
      if (!refreshLiveInput()) {
        draftRef.current = next;
        noteDraftRevision();
      }
      syncPendingIdentityRevision();
      recordOwnDraftRevision();
      return true;
    } catch {
      return false;
    }
  };
  const replaceWrittenTail = (written, text) => {
    const hasLive = refreshLiveInput();
    if (!hasLive || !written?.tail || editingLocked()) return null;
    const span = liveTailSpanFor(written);
    if (!span) return null;
    const out = replaceTail(actionsRef.current, span, text, attachmentsRef.current);
    if (!out) return null;
    if (!refreshLiveInput()) {
      draftRef.current = draftRef.current.slice(0, span.start) + text + draftRef.current.slice(span.end);
      noteDraftRevision(out.revision);
    } else {
      const liveNow = readLiveInput();
      if (liveNow?.rev !== void 0) out.revision = liveNow.rev;
    }
    out.attachments = attachmentsRef.current;
    return out;
  };
  const submitDraftNow = (expectedText) => {
    cancelPendingSubmit();
    refreshLiveInput();
    const submitEpoch = speechOpenSeqRef.current;
    const submitSid = sidRef.current;
    const submitEngine = engineRef.current;
    let submitToken;
    try {
      submitToken = submitSid ? bus.readLiveInputToken?.(submitSid) : void 0;
    } catch {
      submitToken = void 0;
    }
    const steerRegistry = !!(bus.beginSteer && bus.endSteer && bus.steerPending);
    const steerBusy = submitSid ? steerRegistry ? bus.steerPending(submitSid) === true : steerPendingRef.current?.sid === submitSid : false;
    if (steerBusy) {
      markAutoSendBlocked(submitSid);
      return;
    }
    const baseRev = liveDraftRevision();
    if (autoSendBlockedFor(sidRef.current)) {
      cancelAutoSend();
      return;
    }
    const actions = actionsRef.current;
    const submitFn = actions?.submit;
    if (typeof submitFn !== "function") {
      submitInFlightRef.current = false;
      return;
    }
    const inserted = typeof expectedText === "object";
    const draftSnapshot = (inserted ? expectedText.text : expectedText ?? draftRef.current).trim();
    if (!draftSnapshot) {
      submitInFlightRef.current = false;
      return;
    }
    if (!submissionStillValid(expectedText, draftSnapshot, baseRev, submitSid, submitToken)) {
      noteSubmissionGaveUp();
      return;
    }
    const liveAtSubmit = readLiveInput();
    const candidateIdentity = {
      sid: submitSid ?? sidRef.current ?? "",
      token: submitToken,
      rev: baseRev,
      attachments: liveAtSubmit?.attachments ?? attachmentsRef.current,
      draft: liveAtSubmit?.draft ?? draftRef.current
    };
    inflightCandidateRef.current = candidateIdentity;
    watchCurrentDraftCandidate(submitSid);
    const runSubmit = (submitText) => {
      const snapshot2 = submitText.trim() || draftSnapshot;
      if (!submissionStillValid(expectedText, draftSnapshot, baseRev, submitSid, submitToken)) {
        if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
        noteSubmissionGaveUp();
        return;
      }
      submitInFlightRef.current = true;
      if (bootNow().mode === "once") beginOnceWait();
      if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
      let wroteBack = false;
      let expectedRev = baseRev;
      if (snapshot2 !== draftSnapshot && typeof actions?.setDraft === "function") {
        try {
          actions.setDraft(snapshot2);
          wroteBack = true;
          noteDraftRevision();
          refreshLiveInput();
          expectedRev = liveDraftRevision();
          const liveAfterWrite = readLiveInput();
          if (liveAfterWrite) {
            candidateIdentity.draft = liveAfterWrite.draft;
            candidateIdentity.rev = liveAfterWrite.rev;
            candidateIdentity.attachments = liveAfterWrite.attachments;
            candidateIdentity.token = liveAfterWrite.token ?? candidateIdentity.token;
          }
          watchCurrentDraftCandidate(submitSid);
        } catch {
        }
      }
      const submitViaQueue = () => {
        const doSubmit = () => {
          try {
            const r = submitFn();
            if (r && typeof r.then === "function") {
              r.catch(() => {
                bus.setUi({ error: t("sendFailKept") });
              });
            }
          } catch {
            bus.setUi({ error: t("sendFailKept") });
          }
        };
        doSubmit();
        if (inserted) return;
        let retryCount = 0;
        submitTimerRef.current = setInterval(() => {
          retryCount++;
          if (retryCount > 3 || speechOpenSeqRef.current !== submitEpoch || !submissionStillValid(void 0, wroteBack ? snapshot2 : draftSnapshot, expectedRev, submitSid, submitToken)) {
            cancelPendingSubmit();
            return;
          }
          doSubmit();
        }, 500);
      };
      const sid = inserted ? null : sidRef.current;
      if (sid && shouldSteerSubmit(runningRef.current, snapshot2)) {
        const cycle = correctCycleRef.current;
        const baseline = wroteBack ? snapshot2 : draftSnapshot;
        const unchanged = () => {
          if (!refreshLiveInput()) return false;
          return cycle === correctCycleRef.current && sid === sidRef.current && (submitToken === void 0 || (() => {
            try {
              return bus.readLiveInputToken?.(sid) === submitToken;
            } catch {
              return false;
            }
          })()) && (expectedRev === void 0 || liveDraftRevision() === expectedRev) && !autoSendBlockedFor(sid) && !protectedInput() && !editingLocked() && draftRef.current.trim() === baseline;
        };
        const steerRegistry2 = !!(bus.beginSteer && bus.endSteer && bus.steerPending);
        const requestId = steerRegistry2 ? bus.beginSteer(sid, submitToken, baseline) : void 0;
        if (steerRegistry2 && requestId === void 0) {
          markAutoSendBlocked(sid);
          return;
        }
        steerPendingRef.current = { sid };
        void bus.steerSubmit(sid, snapshot2).then((delivered) => {
          const requestOwned = steerRegistry2 ? bus.endSteer(sid, requestId) : true;
          if (!requestOwned) return;
          if (!steerRegistry2) steerPendingRef.current = void 0;
          if (speechOpenSeqRef.current !== submitEpoch) {
            markAutoSendBlocked(sid);
            return;
          }
          if (delivered) {
            if (unchanged()) {
              try {
                actions?.setDraft?.("");
                noteDraftRevision();
              } catch {
              }
            }
            const liveOk = refreshLiveInput();
            const liveNow = readLiveInput();
            const sameToken = submitToken === void 0 || liveNow?.token === submitToken;
            if (!(liveOk && liveNow && sameToken && liveNow.draft.trim() === "")) {
              markAutoSendBlocked(sid);
            }
            return;
          }
          if (!unchanged()) return;
          submitViaQueue();
        }).catch(() => {
          const requestOwned = steerRegistry2 ? bus.endSteer(sid, requestId) : true;
          if (!requestOwned) return;
          if (!steerRegistry2) steerPendingRef.current = void 0;
          if (speechOpenSeqRef.current !== submitEpoch) {
            markAutoSendBlocked(sid);
            return;
          }
          markAutoSendBlocked(sid);
        });
        return;
      }
      submitViaQueue();
    };
    if (!inserted && bootNow().llmCorrect === true && !draftSnapshot.startsWith("/")) {
      const myCycle = ++correctCycleRef.current;
      void correctDraft(draftSnapshot).then((finalText) => {
        refreshLiveInput();
        if (correctCycleRef.current !== myCycle) {
          if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
          if (bootNow().autoSend === false && submitSid === sidRef.current && engineRef.current === submitEngine && speechOpenSeqRef.current === submitEpoch) noteSubmissionGaveUp();
          return;
        }
        if (speechOpenSeqRef.current !== submitEpoch) {
          pauseSubmissionCandidate(draftSnapshot, candidateIdentity);
          resumePausedCandidateIfIdle();
          if ((!autoSendPendingRef.current || bootNow().autoSend === false) && !autoSendTimerRef.current) {
            noteSubmissionGaveUp();
          }
          if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
          return;
        }
        if (autoSendBlockedFor(sidRef.current) || protectedInput() || editingLocked() || bootNow().autoSend === false) {
          if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
          noteSubmissionGaveUp();
          return;
        }
        if (submitInFlightRef.current) {
          if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
          return;
        }
        if (draftRef.current.trim() !== draftSnapshot) {
          const stripped = lastPartialRef.current ? composeDraft(draftRef.current, lastPartialRef.current, "").trim() : draftRef.current.trim();
          if (stripped === draftSnapshot) {
            pauseSubmissionCandidate(draftSnapshot, candidateIdentity);
            resumePausedCandidateIfIdle();
          } else {
            noteSubmissionGaveUp();
          }
          if (inflightCandidateRef.current === candidateIdentity) inflightCandidateRef.current = void 0;
          return;
        }
        runSubmit(finalText);
      });
      return;
    }
    runSubmit(draftSnapshot);
  };
  const scheduleAutoSend = (snapshot2) => {
    cancelAutoSend();
    const targetSid = sidRef.current;
    if (!targetSid) return;
    if (autoSendBlockedFor(targetSid)) return;
    pendingSuppressedExitRef.current = false;
    refreshLiveInput();
    const liveAtSchedule = readLiveInput();
    const identity = {
      sid: targetSid,
      token: liveAtSchedule?.token,
      rev: liveAtSchedule?.rev,
      attachments: typeof snapshot2 === "object" ? snapshot2.attachments : attachmentsRef.current,
      draft: liveAtSchedule?.draft ?? draftRef.current
    };
    autoSendPendingRef.current = snapshot2;
    autoSendPendingIdentityRef.current = identity;
    bus.watchDraftCandidate?.(targetSid, {
      draft: identity.draft,
      attachments: identity.attachments,
      token: identity.token
    });
    autoSendTimerRef.current = setTimeout(() => {
      autoSendTimerRef.current = null;
      refreshLiveInput();
      if (guardPendingAttachmentMismatch()) {
        if (bootNow().mode === "once" || holdReleaseExitRef.current) pendingSuppressedExitRef.current = true;
        maybeExitSuppressed();
        return;
      }
      if (autoSendBlockedFor(targetSid)) {
        autoSendPendingRef.current = null;
        autoSendPendingIdentityRef.current = void 0;
        if (bootNow().mode === "once" || holdReleaseExitRef.current) {
          pendingSuppressedExitRef.current = true;
          maybeExitSuppressed();
        }
        return;
      }
      const eng = engineRef.current;
      if (eng?.hasPendingFinals?.()) return;
      autoSendPendingRef.current = null;
      autoSendPendingIdentityRef.current = void 0;
      if (eng && eng.holding) return;
      if (bus.ui.playing) return;
      if (bootNow().autoSend === false) {
        if (bootNow().mode === "once") void exitModeRef.current("manual");
        return;
      }
      if (!refreshLiveInput()) {
        if (bootNow().mode === "once" || holdReleaseExitRef.current) {
          pendingSuppressedExitRef.current = true;
          maybeExitSuppressed();
        }
        return;
      }
      if (!stillCurrent(snapshot2, identity)) {
        if (bootNow().mode === "once" || holdReleaseExitRef.current) {
          pendingSuppressedExitRef.current = true;
          maybeExitSuppressed();
        }
        return;
      }
      submitDraftNow(snapshot2);
    }, AUTO_SEND_EXTRA_MS);
  };
  const resumePausedCandidateIfIdle = () => {
    const pending = autoSendPendingRef.current;
    if (!pending) return;
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.state !== "listening" && eng.state !== "wake") return;
    if (eng.hasPendingFinals?.() || eng.hasActiveSpeech?.()) return;
    if (lastPartialRef.current) return;
    if (autoSendTimerRef.current) return;
    if (bootNow().autoSend === false) return;
    scheduleAutoSend(pending);
  };
  const clearOnce = () => {
    const o = onceRef.current;
    if (!o) return;
    onceRef.current = null;
    clearTimeout(o.noStart);
    if (o.settle) clearTimeout(o.settle);
    if (o.stall) clearTimeout(o.stall);
    setOnceWaiting(false);
    setOnceEnding(false);
  };
  const checkOnce = () => {
    const o = onceRef.current;
    if (!o) return;
    const running = useSession ? runningRef.current : bus.ui.turn === "agent-speaking";
    if (running) o.sawRun = true;
    const quiet = o.sawRun && !running && !bus.ui.playing;
    const pending = bus.hasHeldAudio() || bus.hasPendingAudio();
    const done = onceFinished(o, running, bus.ui.ttsDrained === true && !pending, bus.ui.playing);
    if (done && !o.settle) {
      setOnceEnding(true);
      o.settle = setTimeout(() => {
        if (onceRef.current === o) void exitModeRef.current("manual");
      }, ONCE_SETTLE_MS);
    } else if (!done && o.settle) {
      setOnceEnding(false);
      clearTimeout(o.settle);
      o.settle = null;
    }
    const stallMs = bus.ui.ttsBusy || pending ? ONCE_SYNTH_STALL_MS : ONCE_STALL_MS;
    if (quiet && (!o.stall || o.stallMs !== stallMs)) {
      if (o.stall) clearTimeout(o.stall);
      o.stallMs = stallMs;
      o.stall = setTimeout(() => {
        if (onceRef.current === o) void exitModeRef.current("manual");
      }, stallMs);
    } else if (!quiet && o.stall) {
      clearTimeout(o.stall);
      o.stall = null;
    }
  };
  const beginOnceWait = () => {
    if (onceRef.current || localRef.current !== "on") return;
    cancelAutoSend();
    clearIdle();
    const o = {
      sawRun: false,
      settle: null,
      stall: null,
      noStart: setTimeout(() => {
        if (onceRef.current === o && !o.sawRun) void exitModeRef.current("manual");
      }, ONCE_NO_START_MS)
    };
    onceRef.current = o;
    setOnceWaiting(true);
    void engineRef.current?.stop();
    bus.setUi({ partial: "", levels: [], isSpeech: void 0, ttsDrained: false, ttsBusy: false });
    checkOnce();
  };
  const exitMode = async (reason, overrideSid) => {
    if (localRef.current === "off") return;
    enterEpochRef.current++;
    pendingSuppressedExitRef.current = false;
    const sid = overrideSid ?? sidRef.current;
    pendingHoldRef.current = false;
    pendingHoldReleaseRef.current = false;
    clearHoldExit();
    setLocalMode("off");
    hostEnteredRef.current = false;
    clearOnce();
    clearIdle();
    cancelPendingSubmit();
    cancelAutoSend();
    submitInFlightRef.current = false;
    correctCycleRef.current++;
    isSpeechTrueCount = 0;
    isSpeechFalseRun = 0;
    if (breakDotsTimerRef.current) {
      clearTimeout(breakDotsTimerRef.current);
      breakDotsTimerRef.current = null;
    }
    fixtureRecorder.save("exit");
    breakRef.current = null;
    manualHoldRef.current = false;
    clearBreakTimer();
    setHolding(false);
    const engine = engineRef.current;
    engineRef.current = null;
    micReadyRef.current = false;
    const isSessionSwitch = overrideSid && overrideSid !== sidRef.current;
    if (engine) {
      if (isSessionSwitch && typeof engine.flushAndStop === "function") {
        await engine.flushAndStop(2500, (text) => retainFinal(overrideSid, text));
      } else {
        await engine.stop();
      }
    }
    bus.resetTelemetry();
    bus.setUi({ state: "idle", partial: "", levels: [], error: null, model: null, ttsNotice: null, isSpeech: void 0 });
    if (sid) await bus.exit(sid, reason === "typing");
  };
  const cancelPending = () => {
    void exitModeRef.current("manual");
  };
  const enterMode = async () => {
    const sid = sidRef.current;
    if (!sid || localRef.current !== "off" || document.hidden) return;
    pendingSuppressedExitRef.current = false;
    isSpeechTrueCount = 0;
    isSpeechFalseRun = 0;
    micReadyRef.current = false;
    hostEnteredRef.current = false;
    setLocalMode("pending");
    const myEnter = ++enterEpochRef.current;
    try {
      const entered = await bus.enter(sid);
      if (!mountedRef.current || enterEpochRef.current !== myEnter) {
        if (entered.ok && localRef.current === "off") void bus.exit(sid);
        return;
      }
      if (!entered.ok) {
        setLocalMode("off");
        if (!entered.preempted) {
          bus.setUi({
            error: entered.error ?? t("enterFail")
          });
        }
        return;
      }
      hostEnteredRef.current = true;
      const cfg = await fetchConfig();
      if (!mountedRef.current || enterEpochRef.current !== myEnter || sidRef.current !== sid) {
        if (localRef.current === "off") void bus.exit(sid);
        return;
      }
      const basePath = cfg.basePath;
      if (cfg.readAloud !== "off" && cfg.ttsNeedsKey === true && cfg.ttsKeyPresent === false) {
        bus.setUi({ notice: t("ttsKeyMissingNotice") });
      } else if (bus.ui.notice === t("ttsKeyMissingNotice")) {
        bus.setUi({ notice: null });
      }
      const silenceMs = cfg.silenceMs;
      const interruptLevel = cfg.interruptLevel;
      const confirmFrames = INT_CONFIRM_FRAMES[interruptLevel] ?? 2;
      try {
        const snap = scope?.getSnapshot?.();
        const sv = snap && snap.status === "ready" && snap.value ? snap.value : {};
        const eng = typeof cfg.ttsEngine === "string" ? cfg.ttsEngine : typeof sv.ttsEngine === "string" ? sv.ttsEngine : "";
        let pv = resolvePresetVoice(cfg.voice, null);
        if (!pv && typeof sv.voice === "string") pv = sv.voice.trim();
        const presetId = typeof cfg.openaiPreset === "string" && cfg.openaiPreset ? cfg.openaiPreset : typeof sv.openaiPreset === "string" ? sv.openaiPreset : "";
        const readAloudOff = (typeof cfg.readAloud === "string" ? cfg.readAloud : sv.readAloud) === "off";
        const probeTtlMs = 10 * 60 * 1e3;
        if (!readAloudOff && isCloudEngine(eng)) {
          if (eng === "openai") {
            pv = resolvePresetVoice(pv, presetId ? await fetchPresetVoice(presetId) : null);
          }
        }
        const probeKey = `dshvm:ttsProbeAt:${eng}:${presetId}:${pv}`;
        let recentProbe = false;
        try {
          const at = Number(sessionStorage.getItem(probeKey) ?? "0");
          recentProbe = Number.isFinite(at) && at > 0 && Date.now() - at < probeTtlMs;
        } catch {
        }
        if (!readAloudOff && !recentProbe && isCloudEngine(eng) && !pv) {
          debugLog("tts-probe-skip", { reason: "no-voice", engine: eng });
        } else if (!readAloudOff && recentProbe && isCloudEngine(eng)) {
          debugLog("tts-probe-skip", { reason: "throttled", engine: eng });
        }
        if (!readAloudOff && !recentProbe && isCloudEngine(eng) && pv) {
          const markProbe = (ok) => {
            try {
              sessionStorage.setItem(probeKey, String(ok ? Date.now() : Date.now() - probeTtlMs + 2 * 60 * 1e3));
            } catch {
            }
          };
          const rawRate = typeof cfg.rate === "number" ? cfg.rate : typeof sv.rate === "number" ? sv.rate : 1.1;
          const pr = Math.min(2, Math.max(0.5, rawRate));
          const myProbe = enterEpochRef.current;
          const markDown = (msg) => {
            if (enterEpochRef.current !== myProbe || localRef.current === "off") return;
            bus.setUi({ ttsNotice: msg });
          };
          void fetch(`${location.origin}${basePath}/preview`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ voice: pv, rate: pr }),
            signal: AbortSignal.timeout(3e4)
          }).then(async (res) => {
            const skipped = res.status === 429 || res.status === 403;
            if (!res.ok && !skipped) {
              let code = "";
              try {
                const body = await res.json();
                code = typeof body?.code === "string" ? body.code : "";
              } catch {
              }
              markDown(code === "preview_auth" ? t("ttsProbeAuthFail") : t("ttsProbeFail"));
            }
            markProbe(res.ok);
            debugLog("tts-probe", { ok: res.ok, status: res.status, skipped, engine: eng });
          }).catch((e) => {
            markProbe(false);
            debugLog("tts-probe", { ok: false, error: String(e).slice(0, 80), engine: eng });
            markDown(t("ttsProbeFail"));
          });
        }
      } catch {
      }
      let bargeInMode = cfg.bargeInMode;
      let echoRejectStreak = 0;
      debugLog("enter", {
        build: BUILD_TAG,
        mode: cfg.mode,
        bargeInMode,
        echoGateDb: cfg.echoGateDb,
        interruptLevel,
        silenceMs,
        sessionId: sid
      });
      let segmentSeen = false;
      const hardBreak = async () => {
        const resumeOnce = (bootNow().mode === "once" || bootNow().mode === "hold") && onceRef.current !== null;
        if (resumeOnce) {
          segmentSeen = false;
          speechOpenSeqRef.current++;
          clearOnce();
          resetIdle();
        }
        const turn = bus.muteReading(!!useSession);
        bus.unduckAudio();
        cancelAutoSend();
        submitInFlightRef.current = false;
        correctCycleRef.current++;
        bus.setBackchannelHold(0);
        if (runningRef.current && sidRef.current) {
          bus.cancelTurn(sidRef.current);
        }
        const cancelP = fetch(`${location.origin}${BASE_PATH2}/cancel`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          // hold 按压中保留 host ASR 段（松手定稿续传前半句，防吃句）。
          // reason=interrupt：host 据此可收口回合闸门（abandonTurn）——用户打断与
          // 「停止朗读」靠它区分（两者 keepAsr 都可能是 true，载荷本身区分不了）。
          body: cancelPayload({
            sessionId: sidRef.current,
            keepAsr: engineRef.current?.holding === true,
            reason: "interrupt",
            turn
          }),
          signal: AbortSignal.timeout(3e3)
        }).catch(() => {
        });
        if (resumeOnce) {
          const eng = engineRef.current;
          void eng?.start().then(() => {
            if (engineRef.current !== eng || localRef.current !== "on" || !mountedRef.current) return;
            if (manualHoldRef.current || toggleHoldRef.current || holdPtrRef.current || holdCtrlRef.current) eng.beginHeld();
          }).catch(() => bus.setUi({ error: t("micUnavailable") }));
        } else if (engineRef.current && !engineRef.current.holding) await engineRef.current.discardSegment();
        await cancelP;
        bus.setUi({ partial: "\u2026" });
        bus.setNotice(t("interruptedNotice"));
        if (breakDotsTimerRef.current) clearTimeout(breakDotsTimerRef.current);
        breakDotsTimerRef.current = setTimeout(() => {
          breakDotsTimerRef.current = null;
          if (bus.ui.partial === "\u2026") bus.setUi({ partial: "" });
        }, 3e3);
      };
      breakRef.current = hardBreak;
      const engine = createAsrEngine(
        {
          get silenceMs() {
            return bootNow().silenceMs;
          },
          basePath,
          // once 的采音/断句/唤醒词与 toggle 完全一致，区别只在定稿后的收尾（见 onSegment）
          mode: cfg.mode === "hold" ? "hold" : "toggle",
          wakeWord: cfg.wakeWord,
          // 实时读取最新 boot：设置页保存后 fetchConfig 会刷新 bus.ui.boot。
          streamingAsrModel: () => bus.ui.boot?.streamingAsrModel === "en" ? "en" : "zh",
          echoGateDb: cfg.echoGateDb,
          // 批 7N（ADR-0006）：打断方式透传——manual 时 handleAudio 仅在 holdActive 期间入流。
          bargeInMode: cfg.bargeInMode,
          echo: bus.echoForAsr(),
          // 回声尾音宽限：playing 或尾音窗口内均视为朗读中，防句播完瞬间的残响漏入 ASR。
          isPlaying: () => bus.ui.playing || Date.now() < bus.playingTailUntil(),
          // I-18：裸播放态（不含尾窗），预录环/抢救种子以它划句边界。
          isPlayingRaw: () => bus.ui.playing,
          // Issue #93：采集端降噪配置（宿主默认 true；透传到 getUserMedia）。
          noiseSuppression: cfg.noiseSuppression !== false,
          // 打断根治阶段二：服务端 Silero VAD 帧级检测下行 → 驱动打断（替代 RMS 能量快
          // 路径）。连续 confirmFrames 次 true（墙钟节拍 100ms/拍，三档确认约 0.3/0.2/0.1s）
          // 判真实人声前沿；仅 AI 朗读中（bus.ui.playing）触发 hardBreak，
          // 防 TTS 回声被 VAD 误判为语音而自打断。
          onIsSpeech: (speech) => {
            fixtureRecorder.noteIsSpeech(speech);
            if (bargeInMode === "manual") return;
            if (!bus.ui.playing) {
              isSpeechTrueCount = 0;
              interruptFirstAt = 0;
              echoRejectStreak = 0;
              bus.setUi({ isSpeech: speech, echoDelayMs: bus.echoDelayMs(), echoLevels: engineRef.current?.echoLevels() });
              return;
            }
            if (speech === true && isSpeechTrueCount === 0) {
              const lv = engineRef.current?.echoLevels();
              debugLog("vad-speech-start", {
                playing: bus.ui.playing,
                delayMs: Math.round(bus.echoDelayMs()),
                floor: lv?.floorRms,
                resid: lv?.residualRms,
                peak: lv?.peakRms
              });
            }
            if (speech === true) {
              isSpeechFalseRun = 0;
              isSpeechTrueCount++;
              if (isSpeechTrueCount === 1) interruptFirstAt = Date.now();
              if (isSpeechTrueCount >= confirmFrames) {
                if (engineRef.current && !engineRef.current.aboveEchoFloor(cfg.echoGateDb ?? 6)) {
                  const lv2 = engineRef.current?.echoLevels();
                  debugLog("echo-gate-reject", {
                    gateDb: cfg.echoGateDb ?? 6,
                    floor: lv2?.floorRms,
                    resid: lv2?.residualRms,
                    peak: lv2?.peakRms,
                    confirmFrames
                  });
                  isSpeechTrueCount = 0;
                  interruptFirstAt = 0;
                  if (++echoRejectStreak === 3) bus.setNotice(tk("echoRejectHint"));
                  return;
                }
                const confirmMs = interruptFirstAt > 0 ? Date.now() - interruptFirstAt : 0;
                const lv = engineRef.current?.echoLevels();
                debugLog("interrupt-trigger", {
                  confirmMs,
                  floor: lv?.floorRms,
                  resid: lv?.residualRms,
                  peak: lv?.peakRms,
                  delayMs: Math.round(bus.echoDelayMs())
                });
                interruptFirstAt = 0;
                isSpeechTrueCount = 0;
                echoRejectStreak = 0;
                fixtureRecorder.mark("interrupt", `confirmMs=${confirmMs}`);
                resetIdle();
                bus.resetTelemetry();
                bus.setUi({ interruptConfirmMs: confirmMs });
                void hardBreak();
              }
            } else {
              isSpeechFalseRun++;
              if (isSpeechFalseRun >= 2) {
                isSpeechFalseRun = 0;
                isSpeechTrueCount = decayConfirmCount(
                  isSpeechTrueCount,
                  () => engineRef.current?.invalidateSalvageSeed()
                );
                if (isSpeechTrueCount === 0) interruptFirstAt = 0;
              }
            }
            bus.setUi({ isSpeech: speech, echoDelayMs: bus.echoDelayMs(), echoLevels: engineRef.current?.echoLevels() });
          },
          onSessionExpired: async () => {
            if (localRef.current !== "on") return false;
            if (bus.isPreemptedByOther?.(sid)) return false;
            if (Date.now() - lastReenterAt < 2e3) return false;
            lastReenterAt = Date.now();
            bus.setUi({ error: t("sessionExpired") });
            const reentered = await bus.enter(sid);
            if (!reentered.ok) {
              bus.setUi({ error: t("sessionExpiredFail") });
            } else {
              bus.setUi({ error: null });
            }
            return reentered.ok;
          },
          // A1：原生 AEC 生效状态 → 状态条提示（外放且原生 AEC 失效时引导用耳机/手动打断）。
          onAecState: (on2) => {
            debugLog("aec-state", { nativeEchoCancellation: on2 });
            bus.setEchoBypass(on2);
            bus.setUi({ aecOff: !on2 });
            fixtureRecorder.mark("native-aec", on2 ? "on\uFF08\u81EA\u7814 NLMS \u65C1\u8DEF\uFF09" : "off\uFF08\u81EA\u7814 NLMS \u751F\u6548\uFF09");
            if (cfg.bargeInMode === "detect") {
              bargeInMode = on2 ? "auto" : "manual";
              bus.setUi({ boot: { ...bus.ui.boot, bargeInMode }, bargeInDetectFallback: !on2 });
            }
          },
          // TODO（Issue #15 UX M10，产品决策待 PM 登记）：待机期（非播放期）附和词
          //   无护栏——matchBackchannel 只在朗读期让位路径消费，待机期用户说「嗯/对」
          //   会正常入段累积发送。是否加待机期短应答护栏需产品决策，此处只登记不改行为。
          // 批 5 / ADR-0008 Phase 1：backchannel 命中回调——
          //   只跳过当前句，后续预调度的句子和窗口内新到的帧按原顺序续播。
          //   关 backchannelYield = 不挂回调，行为等同改造前（I10 豁免由 §7.0 ADR-0008 接受）。
          onBackchannel: cfg.backchannelYield ? () => {
            bus.setBackchannelHold(Date.now() + (cfg.yieldMs ?? 1500));
          } : void 0,
          // 批 F：传 backchannelYield 给 ASR 引擎，让 asr.ts:379 守卫短路 matchBackchannel。
          backchannelYield: cfg.backchannelYield,
          // Issue #15 批 1 / ADR-0012：打断语音抢救透传给 ASR 引擎（预录环+hardBreak 并入）。
          bargeInSalvage: cfg.bargeInSalvage
        },
        sid
      );
      bus.setUi({ mode: cfg.mode });
      engineRef.current = engine;
      fixtureRecorder.begin({
        build: BUILD_TAG,
        mode: cfg.mode,
        bargeInMode,
        echoGateDb: cfg.echoGateDb,
        interruptLevel
      });
      engine.onTelemetry((e) => {
        if (engineRef.current === engine) bus.stampTelemetry(e.stage, e.at);
      });
      bus.warmAudio();
      try {
        if (!beepCtx) beepCtx = new AudioContext();
        void beepCtx.resume?.();
      } catch {
      }
      let spokenAttachments;
      let speechStartSeen = false;
      let preview;
      let heldDraft = null;
      let heldDraftIdentity;
      const syncHeldDraftRevision = () => {
        if (!heldDraftIdentity) return;
        const live = readLiveInput();
        if (!live || heldDraftIdentity.sid !== sid) return;
        if (heldDraftIdentity.token !== void 0 && live.token !== void 0 && heldDraftIdentity.token !== live.token) return;
        heldDraftIdentity.rev = live.rev;
      };
      engine.onSpeechStart?.((fresh) => {
        if (engineRef.current !== engine) return;
        speechOpenSeqRef.current++;
        refreshLiveInput();
        autoSendBlockedFor(sid);
        if (guardPendingAttachmentMismatch() && (bootNow().mode === "once" || holdReleaseExitRef.current)) {
          pendingSuppressedExitRef.current = true;
        }
        cancelAutoSend({ keepPending: true });
        speechStartSeen = true;
        if (!engine.hasPendingFinals?.() && (fresh || !engine.holding)) spokenAttachments = attachmentsRef.current;
      });
      engine.onEmptyFinal?.((wakeOnly) => {
        if (engineRef.current !== engine) return;
        if (!wakeOnly) segmentSeen = true;
      });
      engine.onState((s) => {
        if (engineRef.current !== engine) return;
        refreshLiveInput();
        bus.setUi({ state: s });
        if (s === "speech") {
          if (!speechStartSeen && !engine.holding && !engine.hasPendingFinals?.()) {
            spokenAttachments = attachmentsRef.current;
          } else {
            spokenAttachments ??= attachmentsRef.current;
          }
          cancelAutoSend({ keepPending: true });
        }
        if (s === "listening" || s === "wake") {
          if (engine.hasActiveSpeech?.() && spokenAttachments === void 0) {
            spokenAttachments = attachmentsRef.current;
          }
          setTimeout(() => {
            const current = engineRef.current;
            if (current !== engine) return;
            refreshLiveInput();
            const pendingFinals = current.hasPendingFinals?.() === true;
            const activeSpeech = current.hasActiveSpeech?.() === true;
            if (current.state !== "speech" && !pendingFinals && !activeSpeech) spokenAttachments = void 0;
            if (activeSpeech && spokenAttachments === void 0) spokenAttachments = attachmentsRef.current;
            if (activeSpeech) return;
            if (localRef.current !== "on" || onceRef.current) {
              autoSendPendingRef.current = null;
              autoSendPendingIdentityRef.current = void 0;
              return;
            }
            if (typeof document !== "undefined" && document.hidden) {
              autoSendPendingRef.current = null;
              autoSendPendingIdentityRef.current = void 0;
              return;
            }
            if (current.state === "speech") return;
            if (pendingFinals) return;
            if (lastPartialRef.current) {
              const written = preview;
              lastPartialRef.current = "";
              preview = void 0;
              if (currentPreviewRef.current?.sid === sid) currentPreviewRef.current = null;
              let cleaned = true;
              if (!written || !removeWrittenTail(written)) {
                cancelAutoSend();
                cleaned = false;
                heldDraft = null;
                heldDraftIdentity = void 0;
              } else {
                syncHeldDraftRevision();
              }
              if (cleaned) bus.setUi({ partial: "" });
            }
            if (maybeExitSuppressed()) return;
            if (guardPendingAttachmentMismatch()) {
              if (bootNow().mode === "once" || holdReleaseExitRef.current) pendingSuppressedExitRef.current = true;
              if (maybeExitSuppressed()) return;
            }
            if (autoSendBlockedFor(sidRef.current)) {
              autoSendPendingRef.current = null;
              autoSendPendingIdentityRef.current = void 0;
              if (bootNow().mode === "once" && segmentSeen || holdReleaseExitRef.current) {
                pendingSuppressedExitRef.current = true;
                maybeExitSuppressed();
              }
              return;
            }
            const pending = autoSendPendingRef.current;
            if (!pending) {
              if (bootNow().mode === "once" && segmentSeen && !inflightCandidateRef.current && !autoSendTimerRef.current && !pendingFinals && !activeSpeech) {
                pendingSuppressedExitRef.current = true;
                maybeExitSuppressed();
              }
              return;
            }
            if (autoSendTimerRef.current) return;
            if (!stillCurrent(pending, autoSendPendingIdentityRef.current)) {
              autoSendPendingRef.current = null;
              autoSendPendingIdentityRef.current = void 0;
              if (bootNow().mode === "once" || holdReleaseExitRef.current) {
                pendingSuppressedExitRef.current = true;
                maybeExitSuppressed();
              }
              return;
            }
            scheduleAutoSend(pending);
          }, 0);
        }
        if (s === "idle") {
          if (!engine.hasPendingFinals?.() && !engine.hasActiveSpeech?.()) spokenAttachments = void 0;
          cancelAutoSend();
          if (!onceRef.current) resetIdle();
        }
      });
      engine.onError((key) => {
        if (engineRef.current !== engine) return;
        if (key === "asrCustomUnavailable" || key === "asrCustomSegmentLost") {
          cancelAutoSend();
          correctCycleRef.current++;
          inflightCandidateRef.current = void 0;
          heldDraft = null;
          heldDraftIdentity = void 0;
        }
        bus.setUi({ error: t(key) });
      });
      engine.onNotice((key) => {
        if (engineRef.current !== engine) return;
        if (key === "backchannelDropped") {
          if (lastPartialRef.current) {
            const written = preview;
            lastPartialRef.current = "";
            preview = void 0;
            if (currentPreviewRef.current?.sid === sid) currentPreviewRef.current = null;
            if (written) removeWrittenTail(written);
          }
          bus.setUi({ partial: "" });
        }
        bus.setNotice(t(key));
      });
      engine.onLevel((l) => {
        if (engineRef.current !== engine) return;
        const cur = bus.ui.levels;
        const next = cur.length < WAVE_BARS ? [...cur, l] : [...cur.slice(1), l];
        bus.setUi({ levels: next });
      });
      engine.onPartial((text) => {
        if (engineRef.current !== engine || onceRef.current) return;
        const hasLivePartial = refreshLiveInput();
        autoSendBlockedFor(sidRef.current);
        if (!spokenAttachments && engineRef.current?.state !== "wake") spokenAttachments = attachmentsRef.current;
        bus.setUi({ partial: text });
        if (!text) {
          if (engineRef.current?.state === "speech") cancelAutoSend({ keepPending: true });
          return;
        }
        if (submitInFlightRef.current) {
          if (draftRef.current === "") submitInFlightRef.current = false;
          else return;
        }
        if (!shouldWritePartial(engineRef.current?.state ?? "")) return;
        cancelAutoSend({ keepPending: true });
        const partialActions = actionsRef.current;
        if (typeof partialActions?.setDraft !== "function") return;
        if (lastPartialRef.current) {
          const oldSpan = liveTailSpanFor(preview);
          if (!oldSpan) return;
        }
        if (!hasLivePartial) return;
        const liveBefore = readLiveInput();
        const priorOwn = ownDraftRevisionRef.current;
        if (liveBefore) {
          const ownMatches = priorOwn !== void 0 && priorOwn.sid === sid && priorOwn.token === liveBefore.token && priorOwn.rev === liveBefore.rev;
          if (!ownMatches) {
            const inflight = inflightCandidateRef.current;
            if (inflight && inflight.sid === sid && liveBefore.rev !== inflight.rev) inflight.invalidated = true;
            if (heldDraftIdentity && heldDraftIdentity.rev !== void 0 && liveBefore.rev !== heldDraftIdentity.rev) {
              heldDraft = null;
              heldDraftIdentity = void 0;
            }
            const pendingIdentity = autoSendPendingIdentityRef.current;
            if (pendingIdentity && pendingIdentity.rev !== void 0 && liveBefore.rev !== pendingIdentity.rev) {
              autoSendPendingRef.current = null;
              autoSendPendingIdentityRef.current = void 0;
            }
          }
        }
        const composed = composeDraft(draftRef.current, lastPartialRef.current, text);
        if (!composed) return;
        if (shouldSkipDraftWriteback(quoteRef.current, attachRef.current) || editingLocked() || stashedSessionDrafts.has(sid)) return;
        try {
          partialActions.setDraft(composed);
          const liveRefreshed = refreshLiveInput();
          const liveAfter = readLiveInput();
          if (!liveRefreshed) {
            draftRef.current = composed;
            noteDraftRevision();
          }
          const writtenDraft = draftRef.current;
          if (liveRefreshed) recordOwnDraftRevision();
          const tail = text.trim();
          if (liveRefreshed && liveAfter && writtenDraft.endsWith(tail)) {
            lastPartialRef.current = tail;
            preview = { draft: writtenDraft, tail, rev: liveAfter.rev, token: liveAfter.token };
            currentPreviewRef.current = { sid, preview };
            syncPendingIdentityRevision();
            syncHeldDraftRevision();
          } else {
            lastPartialRef.current = "";
            preview = void 0;
            if (currentPreviewRef.current?.sid === sid) currentPreviewRef.current = null;
          }
        } catch {
        }
      });
      engine.onSegment((text, meta) => {
        const trimmed = text.trim();
        if (!mountedRef.current || sidRef.current !== sid || engineRef.current !== engine) {
          if (trimmed && meta?.flushed) {
            stashSessionDraft(sid, trimmed, false, preview);
            preview = void 0;
            bus.setNotice(t("sessionSwitchFlushedNotice"));
          }
          return;
        }
        segmentSeen = true;
        if (onceRef.current) return;
        const written = preview;
        resetIdle();
        submitInFlightRef.current = false;
        const hasLiveInput = refreshLiveInput();
        const guardAtEntry = autoSendBlockedFor(sid);
        bus.setUi({ partial: "" });
        if (!trimmed) {
          if (meta?.noAutoSend) {
            heldDraft = null;
            heldDraftIdentity = void 0;
          }
          if (written && meta?.force) {
            if (!removeWrittenTail(written)) {
              cancelAutoSend();
              heldDraft = null;
              heldDraftIdentity = void 0;
            } else {
              syncHeldDraftRevision();
            }
            lastPartialRef.current = "";
            preview = void 0;
            if (currentPreviewRef.current?.sid === sid) currentPreviewRef.current = null;
          }
          if (autoSendBlockedFor(sid)) {
            heldDraft = null;
            heldDraftIdentity = void 0;
            if (bootNow().mode === "once" || holdReleaseExitRef.current) pendingSuppressedExitRef.current = true;
          }
          if (!meta?.noAutoSend && meta?.force && heldDraft && !engine.holding && !engine.hasPendingFinals?.()) {
            const saved = heldDraft;
            const savedIdentity = heldDraftIdentity;
            heldDraft = null;
            heldDraftIdentity = void 0;
            if (!document.hidden && bootNow().mode === "hold" && bootNow().autoSend !== false && !stashedSessionDrafts.has(sid) && stillCurrent(saved, savedIdentity)) {
              if (holdReleaseExitRef.current) {
                clearHoldExit();
                beginOnceWait();
              }
              submitDraftNow(saved);
              return;
            }
          }
          if (holdReleaseExitRef.current && meta?.force && !pendingSuppressedExitRef.current) {
            clearHoldExit();
            setTimeout(() => {
              if (!holdPtrRef.current) void exitModeRef.current("manual");
            }, 300);
          }
          maybeExitSuppressed();
          return;
        }
        heldDraft = null;
        heldDraftIdentity = void 0;
        preview = void 0;
        if (currentPreviewRef.current?.sid === sid) currentPreviewRef.current = null;
        if (guardPendingAttachmentMismatch() && (bootNow().mode === "once" || holdReleaseExitRef.current)) {
          pendingSuppressedExitRef.current = true;
        }
        cancelAutoSend();
        cancelPendingSubmit();
        correctCycleRef.current++;
        const staleInput = !hasLiveInput && draftInputStale();
        const attachmentsChanged = spokenAttachments !== void 0 && spokenAttachments !== attachmentsRef.current;
        const steerOverlap = bus.beginSteer && bus.endSteer && bus.steerPending ? bus.steerPending(sid) === true : steerPendingRef.current?.sid === sid;
        const activeSpeech = engine.hasActiveSpeech?.() === true;
        if (!engine.holding && !engine.hasPendingFinals?.() && !activeSpeech) spokenAttachments = void 0;
        const tailPending = lastPartialRef.current !== "";
        lastPartialRef.current = "";
        let nextDraft = null;
        let suppressAutoSend = staleInput || !hasLiveInput || steerOverlap;
        let tailUnresolved = false;
        if (staleInput && tailPending) {
          tailUnresolved = true;
        } else if (stashedSessionDrafts.has(sid)) {
          if (tailPending) tailUnresolved = !removeWrittenTail(written);
          nextDraft = null;
        } else if (tailPending) {
          const span = liveTailSpanFor(written);
          if (span) {
            nextDraft = replaceWrittenTail(written, trimmed);
            if (nextDraft && !protectedInput()) nextDraft = draftRef.current;
            if (nextDraft === null && !actionsRef.current?.insertText && !protectedInput()) {
              nextDraft = writeFinal(trimmed, written?.tail ?? "");
            }
          }
          if (nextDraft === null) tailUnresolved = true;
          if (attachmentsChanged) suppressAutoSend = true;
        } else if (attachmentsChanged) {
          suppressAutoSend = true;
          nextDraft = writeFinal(trimmed);
        } else {
          nextDraft = writeFinal(trimmed);
        }
        if (nextDraft === null) {
          stashSessionDraft(sid, trimmed, true, tailUnresolved ? written : void 0);
          if (holdReleaseExitRef.current || bootNow().mode === "once") pendingSuppressedExitRef.current = true;
          maybeExitSuppressed();
          return;
        }
        const hadGuard = guardAtEntry || autoSendBlockedFor(sid);
        if (suppressAutoSend || hadGuard) markAutoSendBlocked(sid);
        if (suppressAutoSend || hadGuard || autoSendBlockedFor(sid)) {
          if (suppressAutoSend && bootNow().autoSend !== false && !steerOverlap) {
            bus.setNotice(t(staleInput && !attachmentsChanged ? "staleInputDraft" : "attachmentsChangedDraft"));
          }
          if (holdReleaseExitRef.current || bootNow().mode === "once") pendingSuppressedExitRef.current = true;
          maybeExitSuppressed();
          return;
        }
        if (meta?.noAutoSend) {
          cancelAutoSend();
          cancelPendingSubmit();
          return;
        }
        watchCurrentDraftCandidate(sid);
        if (meta?.force && bootNow().mode === "hold" && (engine.holding || engine.hasPendingFinals?.())) {
          if (bootNow().autoSend !== false) {
            heldDraft = nextDraft;
            const liveNow = readLiveInput();
            heldDraftIdentity = liveNow ? {
              sid,
              token: liveNow.token,
              rev: liveNow.rev,
              attachments: liveNow.attachments,
              draft: liveNow.draft
            } : void 0;
          }
          return;
        }
        if (holdReleaseExitRef.current && meta?.force) {
          clearHoldExit();
          if (bootNow().autoSend === false) {
            setTimeout(() => {
              if (!holdPtrRef.current) void exitModeRef.current("manual");
            }, 300);
          } else {
            beginOnceWait();
          }
        }
        if (meta?.flushed || typeof document !== "undefined" && document.hidden) {
          cancelAutoSend();
          bus.setNotice(t("tabSwitchFlushedNotice"));
          return;
        }
        if (meta?.force) {
          cancelAutoSend();
          if (bootNow().mode === "hold" && bootNow().autoSend === false) return;
          submitDraftNow(nextDraft);
          return;
        }
        if (bootNow().mode === "hold") return;
        if (bus.ui.playing) return;
        if (bootNow().autoSend === false && bootNow().mode !== "once") return;
        scheduleAutoSend(nextDraft);
      });
      bus.setUi({ state: "idle", partial: "", levels: [], botLevels: [], error: null, model: null, ttsNotice: null });
      if (!mountedRef.current) {
        engineRef.current = null;
        void bus.exit(sid);
        return;
      }
      await engine.start();
      if (!mountedRef.current || enterEpochRef.current !== myEnter) {
        if (engineRef.current === engine) engineRef.current = null;
        await engine.stop();
        if (!mountedRef.current || localRef.current === "off") void bus.exit(sid);
        return;
      }
      if (bus.activeSessionId !== sid) {
        engineRef.current = null;
        micReadyRef.current = false;
        await engine.stop();
        return;
      }
      micReadyRef.current = true;
      setLastVoiceSession(sid);
      setLocalMode("on");
      resetIdle();
      if (!bus.ui.error && !bus.ui.notice && takeOnceHint(firstUseHintKey(cfg.mode, FIRST_USE_HINT_KEY))) {
        const wake = cfg.wakeWord.trim();
        const guide = cfg.mode === "hold" ? t(IS_MAC ? "firstUseHoldMac" : "firstUseHold", {
          release: t(cfg.autoSend === false ? "releaseToDraft" : "releaseToSend")
        }) : wake ? t("firstUseWake", { wake }) : cfg.mode === "once" ? cfg.autoSend === false ? t("firstUseOnceDraft") : t("firstUseOnce") : t("firstUseToggle");
        bus.setNotice(guide);
      }
      if (pendingHoldRef.current) {
        pendingHoldRef.current = false;
        if (holdPtrRef.current) {
          setHolding(true);
          engineRef.current?.beginHeld();
        } else if (pendingHoldReleaseRef.current) {
          pendingHoldReleaseRef.current = false;
          engineRef.current?.endHeld(true);
          if (holdReleaseExitRef.current) {
            clearHoldExit();
            void exitModeRef.current("manual").then(() => bus.setNotice(t("holdNotRecorded")));
          }
        }
      }
    } catch (e) {
      if (enterEpochRef.current !== myEnter) return;
      engineRef.current = null;
      pendingHoldRef.current = false;
      pendingHoldReleaseRef.current = false;
      clearHoldExit();
      setLocalMode("off");
      const msg = e instanceof DOMException ? e.name === "NotAllowedError" ? t("micDenied") : (
        // UX：NotReadableError = 麦克风被占用（其他程序/标签页）——与「不可用」
        // 混同时用户无从下手，分原因给可行动文案。
        e.name === "NotReadableError" ? t("micBusy") : t("micUnavailable")
      ) : t("startFail").replace("{err}", String(e instanceof Error ? e.message : e));
      bus.setUi({ error: msg });
      const sid2 = sidRef.current;
      if (sid2) void bus.exit(sid2);
    }
  };
  const readingOutside = () => localRef.current === "off" && bus.ui.playing;
  const toggle = () => {
    if (readingOutside()) {
      bus.stopReading(!!useSession);
      return;
    }
    if (!takeToggleSlot(toggleHistRef.current, Date.now())) return;
    if (localRef.current === "on") void exitModeRef.current("manual");
    else if (localRef.current === "off") void enterMode();
    else if (localRef.current === "pending") cancelPending();
  };
  const toggleRef = (0, import_react3.useRef)(toggle);
  toggleRef.current = toggle;
  const exitModeRef = (0, import_react3.useRef)(exitMode);
  exitModeRef.current = exitMode;
  (0, import_react3.useEffect)(() => {
    const fn = () => {
      void exitModeRef.current("manual");
    };
    exitModeExternal = fn;
    return () => {
      if (exitModeExternal === fn) exitModeExternal = null;
    };
  }, []);
  (0, import_react3.useEffect)(() => {
    actionsRef.current = inputActions;
  }, [inputActions]);
  (0, import_react3.useEffect)(() => {
    const prevSid = prevSidRef.current;
    prevSidRef.current = sessionId;
    sidRef.current = sessionId;
    if (prevSid && prevSid !== sessionId) {
      if (currentPreviewRef.current?.sid === prevSid) {
        rememberTailCleanup(prevSid, currentPreviewRef.current.preview);
      }
      currentPreviewRef.current = null;
      enterEpochRef.current++;
      lastPartialRef.current = "";
      if (localRef.current !== "off") void exitModeRef.current("manual", prevSid);
    }
    setUnwritten(null);
    if (!sessionId) return;
    const saved = stashedSessionDrafts.get(sessionId);
    const staleTail = stashedTailCleanups.get(sessionId);
    if (staleTail) {
      const fastRestore = saved && !saved.manual && saved.preview && !protectedInput() && draftRef.current === saved.preview.draft;
      if (!fastRestore) removeWrittenTail(staleTail);
      stashedTailCleanups.delete(sessionId);
    }
    const showPending = (sid) => {
      if (sid !== sessionId) return;
      const saved2 = stashedSessionDrafts.get(sid);
      if (!saved2) return;
      saved2.manual = true;
      cancelAutoSend();
      cancelPendingSubmit();
      correctCycleRef.current++;
      setUnwritten({ sid, text: saved2.text });
    };
    if (saved) {
      refreshLiveInput();
      const preview = saved.preview;
      const modified = preview && (protectedInput() || draftRef.current !== preview.draft);
      if (saved.manual || modified) {
        showPending(sessionId);
      } else if (preview?.tail) {
        const span = liveTailSpanFor(preview);
        if (!span) showPending(sessionId);
        else if (replaceWrittenTail(preview, saved.text)) stashedSessionDrafts.delete(sessionId);
        else if (!actionsRef.current?.insertText && !protectedInput() && writeFinal(saved.text, preview.tail) !== null) {
          stashedSessionDrafts.delete(sessionId);
        } else showPending(sessionId);
      } else if (writeFinal(saved.text) === null) {
        showPending(sessionId);
      } else stashedSessionDrafts.delete(sessionId);
    }
    draftListeners.add(showPending);
    return () => {
      draftListeners.delete(showPending);
    };
  }, [sessionId]);
  (0, import_react3.useEffect)(() => {
    const onChanged = () => {
      const engine = engineRef.current;
      const previous = bootNow().mode;
      void fetchConfig(true).then((next) => {
        if (!engine || engineRef.current !== engine) return;
        if (next.mode === "once" && next.autoSend === false && autoSendTimerRef.current) {
          void exitModeRef.current("manual");
          return;
        }
        if (next.autoSend === false || previous !== next.mode) {
          cancelAutoSend();
          cancelPendingSubmit();
          correctCycleRef.current++;
        }
        if (previous === "hold" === (next.mode === "hold")) return;
        clearBreakTimer();
        clearHoldExit();
        holdPtrRef.current = null;
        holdCtrlRef.current = manualHoldRef.current = pendingHoldRef.current = pendingHoldReleaseRef.current = false;
        setHolding(false);
        const currentPreview = currentPreviewRef.current;
        const written = currentPreview && currentPreview.sid === sessionId ? currentPreview.preview : void 0;
        if (written) removeWrittenTail(written);
        lastPartialRef.current = "";
        if (currentPreviewRef.current?.sid === sessionId) currentPreviewRef.current = null;
        engine.setMode?.(next.mode === "hold" ? "hold" : "toggle");
        bus.setUi({ partial: "" });
      });
    };
    window.addEventListener("dshvm-settings-changed", onChanged);
    return () => window.removeEventListener("dshvm-settings-changed", onChanged);
  }, []);
  (0, import_react3.useEffect)(() => {
    const onComposerKey = (e) => {
      const el = e.target;
      const editable = el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
      if (!editable || e.isComposing) return;
      if (el.closest("[data-dshvm-settings]")) return;
      const combo = parseShortcut(bootNow().composerShortcut);
      if (!combo) return;
      const key = e.key.toLowerCase();
      const codeKey = (e.code || "").replace(/^Key/, "").replace(/^Digit/, "").toLowerCase();
      if (key !== combo.key && codeKey !== combo.key) return;
      if (e.ctrlKey !== combo.ctrl || e.shiftKey !== combo.shift || e.altKey !== combo.alt || e.metaKey !== combo.meta) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) toggleRef.current();
    };
    window.addEventListener("keydown", onComposerKey, true);
    return () => window.removeEventListener("keydown", onComposerKey, true);
  }, []);
  const autoResumeTriedForRef = (0, import_react3.useRef)(null);
  const autoResumeHintTimerRef = (0, import_react3.useRef)(null);
  (0, import_react3.useEffect)(() => {
    const sid = sessionId;
    if (!sid || sid === autoResumeTriedForRef.current) return;
    autoResumeTriedForRef.current = sid;
    const epoch = enterEpochRef.current;
    void (async () => {
      const cfg = await fetchConfig();
      if (!mountedRef.current || sidRef.current !== sid || enterEpochRef.current !== epoch || document.hidden) return;
      if (!cfg.autoResume) {
        if (getLastVoiceSession() === sid && takeOnceHint(AUTO_RESUME_HINT_KEY)) {
          const hint = t("autoResumeHint");
          if (autoResumeHintTimerRef.current) clearTimeout(autoResumeHintTimerRef.current);
          bus.setUi({ notice: hint });
          autoResumeHintTimerRef.current = setTimeout(() => {
            autoResumeHintTimerRef.current = null;
            if (bus.ui.notice === hint) bus.setUi({ notice: null });
          }, 5e3);
        }
        return;
      }
      if (getLastVoiceSession() !== sid) return;
      if (bus.activeSessionId !== null) return;
      if (localRef.current !== "off") return;
      await enterMode().catch(() => {
        setLocalMode("off");
      });
    })();
  }, [sessionId]);
  const useSessionHook = useSession ?? noopSelectorHook;
  const useInputHook = useInput ?? noopSelectorHook;
  const runningSel = useSessionHook((s) => s === void 0 ? void 0 : s.running);
  const prevRunningRef = (0, import_react3.useRef)(false);
  (0, import_react3.useEffect)(() => {
    runningRef.current = runningSel === true;
    if (runningSel === true && !prevRunningRef.current && sessionId) bus.runStarted(sessionId);
    prevRunningRef.current = runningSel === true;
    checkOnce();
  }, [runningSel]);
  (0, import_react3.useEffect)(() => bus.subscribe(() => checkOnce()), [bus]);
  (0, import_react3.useEffect)(() => {
    if (!sessionId) return;
    bus.setFocusedSession(sessionId, focusOwner);
    const onVis = () => {
      if (document.visibilityState === "visible") bus.setFocusedSession(sessionId, focusOwner);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      bus.setFocusedSession(null, focusOwner);
    };
  }, [bus, sessionId]);
  (0, import_react3.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      enterEpochRef.current++;
      clearOnce();
      clearIdle();
      cancelPendingSubmit();
      cancelAutoSend();
      submitInFlightRef.current = false;
      correctCycleRef.current++;
      micReadyRef.current = false;
      isSpeechTrueCount = 0;
      isSpeechFalseRun = 0;
      clearBreakTimer();
      breakRef.current = null;
      if (breakDotsTimerRef.current) {
        clearTimeout(breakDotsTimerRef.current);
        breakDotsTimerRef.current = null;
      }
      if (autoResumeHintTimerRef.current) {
        clearTimeout(autoResumeHintTimerRef.current);
        autoResumeHintTimerRef.current = null;
      }
      const sid = sidRef.current;
      if ((localRef.current === "on" || localRef.current === "pending") && sid) {
        const wasOn = localRef.current === "on";
        const eng = engineRef.current;
        engineRef.current = null;
        const sendToggleOff = () => {
          void fetch(`${location.origin}${BASE_PATH2}/toggle`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ sessionId: sid, on: false, tabId: TAB_ID }),
            keepalive: true
          }).catch(() => {
          });
        };
        if (wasOn && eng && typeof eng.flushAndStop === "function") {
          void eng.flushAndStop(2500, (text) => retainFinal(sid, text)).finally(sendToggleOff);
        } else {
          void eng?.stop();
          sendToggleOff();
        }
      }
    };
  }, []);
  (0, import_react3.useEffect)(() => {
    let ctrlTimer = null;
    let ctrlHoldStart = 0;
    let otherKeyDuringCtrl = false;
    const cancelCtrl = (discard = true) => {
      if (ctrlTimer) {
        clearTimeout(ctrlTimer);
        ctrlTimer = null;
      }
      if (holdCtrlRef.current || manualHoldRef.current) {
        holdCtrlRef.current = manualHoldRef.current = false;
        setHolding(false);
        engineRef.current?.endHeld(discard);
        if (discard) bus.setUi({ partial: "" });
      }
    };
    const onKeyDown = (e) => {
      const combo = parseShortcut(bootNow().shortcut);
      const codeKey = e.code.replace("Key", "").replace("Digit", "").toLowerCase();
      if (combo && !e.repeat && (e.key.toLowerCase() === combo.key || codeKey === combo.key) && e.ctrlKey === combo.ctrl && e.shiftKey === combo.shift && e.altKey === combo.alt && e.metaKey === combo.meta) {
        const el = e.target;
        const editable = el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
        if (!e.isComposing && !(editable && isEditingShortcut(combo, IS_MAC))) {
          e.preventDefault();
          cancelCtrl();
          toggleRef.current();
        }
        return;
      }
      const eng = engineRef.current;
      if (e.key === "Control" && !e.shiftKey && !e.altKey && !e.metaKey && !e.repeat && eng && (!onceRef.current || bootNow().mode === "once")) {
        ctrlHoldStart = Date.now();
        otherKeyDuringCtrl = false;
        if (bootNow().mode === "hold") {
          ctrlTimer = setTimeout(() => {
            ctrlTimer = null;
            if (bootNow().mode !== "hold" || eng !== engineRef.current || document.hidden) {
              ctrlHoldStart = 0;
              return;
            }
            holdCtrlRef.current = true;
            setHolding(true);
            eng.beginHeld();
          }, 220);
        } else if (bootNow().bargeInMode === "manual" && bus.ui.playing || bootNow().mode === "once" && onceRef.current) {
          manualHoldRef.current = true;
          setHolding(true);
          eng.beginHeld();
          void breakRef.current?.();
        }
        return;
      }
      if (ctrlHoldStart > 0 && e.key !== "Control") {
        otherKeyDuringCtrl = true;
        if (ctrlTimer) {
          clearTimeout(ctrlTimer);
          ctrlTimer = null;
        }
        if (holdCtrlRef.current) {
          holdCtrlRef.current = false;
          setHolding(false);
          engineRef.current?.endHeld(true);
          bus.setUi({ partial: "" });
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.key !== "Control") return;
      if (bootNow().mode !== "hold" && !manualHoldRef.current && !otherKeyDuringCtrl && ctrlHoldStart > 0 && Date.now() - ctrlHoldStart >= 250) {
        engineRef.current?.forceSend();
      }
      cancelCtrl(false);
      ctrlHoldStart = 0;
      otherKeyDuringCtrl = false;
    };
    const onBlur = () => {
      cancelCtrl();
      ctrlHoldStart = 0;
      otherKeyDuringCtrl = false;
      if (localRef.current === "on" && bootNow().mode === "hold") engineRef.current?.endHeld(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      cancelCtrl();
    };
  }, []);
  (0, import_react3.useEffect)(() => {
    const onInput = (e) => {
      const target = e.target;
      if (!target) return;
      if (!(target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
      if (target.closest?.("[data-dshvm-settings]")) return;
      if (localRef.current !== "on") return;
      void exitModeRef.current("typing");
    };
    window.addEventListener("input", onInput, true);
    return () => window.removeEventListener("input", onInput, true);
  }, []);
  const escAtRef = (0, import_react3.useRef)(0);
  (0, import_react3.useEffect)(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (localRef.current !== "on") return;
      const el = e.target;
      if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)) return;
      e.preventDefault();
      if (e.repeat) return;
      bus.stopReading(!!useSession);
      if (bootNow().mode === "hold") {
        engineRef.current?.endHeld(true);
        holdCtrlRef.current = false;
        setHolding(false);
        bus.setUi({ partial: "" });
      }
      const now = Date.now();
      if (now - escAtRef.current < 600) {
        escAtRef.current = 0;
        void exitModeRef.current("manual");
        return;
      }
      escAtRef.current = now;
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (localRef.current === "pending") {
          cancelPending();
          return;
        }
        if (localRef.current === "on" && engineRef.current && !onceRef.current) {
          holdCtrlRef.current = false;
          setHolding(false);
          cancelAutoSend();
          pausedForHiddenRef.current = true;
          const eng = engineRef.current;
          const flushSid = sidRef.current;
          const p = typeof eng.flushAndStop === "function" ? eng.flushAndStop(3e3, (text) => {
            if (flushSid) retainFinal(flushSid, text);
          }) : eng.stop().then(() => false);
          hiddenFlushRef.current = p;
          void p.then((flushed) => {
            if (!flushed && lastPartialRef.current && sidRef.current === flushSid) {
              const currentPreview = currentPreviewRef.current;
              const written = currentPreview && currentPreview.sid === flushSid ? currentPreview.preview : void 0;
              lastPartialRef.current = "";
              if (currentPreviewRef.current?.sid === flushSid) currentPreviewRef.current = null;
              if (written) removeWrittenTail(written);
            }
            if (pausedForHiddenRef.current) bus.setUi({ partial: "", levels: [] });
          }).finally(() => {
            if (hiddenFlushRef.current === p) hiddenFlushRef.current = null;
          });
        }
      } else if (pausedForHiddenRef.current && localRef.current === "on") {
        const waitFlush = hiddenFlushRef.current;
        const resumeMic = () => {
          if (typeof document !== "undefined" && document.hidden || !pausedForHiddenRef.current || localRef.current !== "on") return;
          pausedForHiddenRef.current = false;
          void engineRef.current?.start().catch(() => {
            void exitModeRef.current("manual");
          });
        };
        if (waitFlush) void waitFlush.finally(resumeMic);
        else resumeMic();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [bus]);
  (0, import_react3.useEffect)(() => {
    return bus.subscribe(() => {
      const sid = sidRef.current;
      if (localRef.current === "pending" || localRef.current === "on") {
        if (bus.activeSessionId === sid) {
          if (localRef.current === "on" || micReadyRef.current) setLocalMode("on");
        } else if (localRef.current === "pending" && hostEnteredRef.current) {
          hostEnteredRef.current = false;
          setLocalMode("off");
        }
      }
    });
  }, [bus]);
  const on = local === "on";
  const busy = bus.ui.state === "transcribing" || bus.ui.state === "loading-model";
  const holdMode = bootNow().mode === "hold";
  const release = t(bootNow().autoSend === false ? "releaseToDraft" : "releaseToSend");
  const liveDraft = useInputHook((s) => s?.draft ?? "") ?? "";
  const draftRef = (0, import_react3.useRef)("");
  draftRef.current = liveDraft;
  const liveDraftRev = useInputHook((s) => typeof s?.draftRev === "number" ? s.draftRev : void 0) ?? void 0;
  if (expectedDraftRevSessionRef.current !== sessionId || expectedDraftRevActionsRef.current !== inputActions) {
    expectedDraftRevRef.current = liveDraftRev;
    expectedDraftRevSessionRef.current = sessionId;
    expectedDraftRevActionsRef.current = inputActions;
  } else if (liveDraftRev !== void 0) {
    const known = expectedDraftRevRef.current;
    expectedDraftRevRef.current = known === void 0 ? liveDraftRev : Math.max(known, liveDraftRev);
  }
  if (sessionId && autoSendBlockedRef.current.has(sessionId)) {
    if (liveDraft.trim() !== "") autoSendBlockedRef.current.set(sessionId, true);
    else if (autoSendBlockedRef.current.get(sessionId) === true) autoSendBlockedRef.current.delete(sessionId);
  }
  if (sessionId) autoSendBlockedFor(sessionId);
  const liveQuoteCount = useInputHook((s) => needsInsert(s) ? 1 : 0) ?? 0;
  const liveOccurrences = useInputHook((s) => Array.isArray(s?.occurrences) ? s.occurrences : EMPTY_OCCURRENCES) ?? EMPTY_OCCURRENCES;
  const occurrencesRef = (0, import_react3.useRef)(liveOccurrences);
  occurrencesRef.current = liveOccurrences;
  const liveClaim = useInputHook((s) => s?.claim !== void 0 && s?.claim !== null) ?? false;
  const claimRef = (0, import_react3.useRef)(false);
  claimRef.current = liveClaim;
  const attachmentIds = useInputHook((s) => JSON.stringify(s?.attachmentIds ?? s?.imageIds ?? [])) ?? "[]";
  const attachmentsRef = (0, import_react3.useRef)(attachmentIds);
  attachmentsRef.current = attachmentIds;
  const quoteRef = (0, import_react3.useRef)(0);
  quoteRef.current = liveQuoteCount;
  const attachRef = (0, import_react3.useRef)(0);
  attachRef.current = attachmentIds === "[]" ? 0 : 1;
  const lastPartialRef = (0, import_react3.useRef)("");
  const currentPreviewRef = (0, import_react3.useRef)(null);
  const submitInFlightRef = (0, import_react3.useRef)(false);
  const correctCycleRef = (0, import_react3.useRef)(0);
  const livePhase = useInputHook((s) => s?.phase ?? "") ?? "";
  const phaseRef = (0, import_react3.useRef)("");
  phaseRef.current = livePhase;
  const [holding, setHolding] = (0, import_react3.useState)(false);
  (0, import_react3.useEffect)(() => {
    bus.setUi({ holding });
    return () => {
      bus.setUi({ holding: false });
    };
  }, [bus, holding]);
  const reading = local === "off" && bus.ui.playing;
  const showTurn = onceWaiting || bootNow().showStatusBar === false && bus.ui.state !== "speech" && (bus.ui.playing || bus.ui.turn === "agent-speaking");
  const label = on && showTurn ? bus.ui.playing ? t("reading") : t("thinking") : reading ? t("stopReading") : on ? busy ? (
    // UX：loading-model 是加载/下载模型而非识别——「识别中…」与状态不符。
    bus.ui.state === "loading-model" ? t("buttonLoading") : t("recognizing")
  ) : holdMode ? holding ? release : t("holdToTalk") : bus.ui.state === "wake" ? t("sayWake").replace("{wake}", bus.ui.wakeWord || t("wakeWord")) : (
    // UX：纯聆听态「语音中」与状态不符（并未在说话）→「聆听中」。
    t("buttonListening")
  ) : local === "pending" ? t("entering") : t("voiceBtn");
  const holdPtrRef = (0, import_react3.useRef)(null);
  const auxClickRef = (0, import_react3.useRef)(false);
  const toggleHoldRef = (0, import_react3.useRef)(false);
  const suppressClickUntilRef = (0, import_react3.useRef)(0);
  const pendingHoldRef = (0, import_react3.useRef)(false);
  const pendingHoldReleaseRef = (0, import_react3.useRef)(false);
  const holdReleaseExitRef = (0, import_react3.useRef)(false);
  const pressFromOffRef = (0, import_react3.useRef)(false);
  const holdExitFallbackRef = (0, import_react3.useRef)(null);
  function clearHoldExit() {
    holdReleaseExitRef.current = false;
    if (holdExitFallbackRef.current) clearTimeout(holdExitFallbackRef.current);
    holdExitFallbackRef.current = null;
  }
  function armHoldExit() {
    clearHoldExit();
    holdReleaseExitRef.current = true;
    holdExitFallbackRef.current = setTimeout(() => {
      holdExitFallbackRef.current = null;
      if (holdReleaseExitRef.current && !holdPtrRef.current && !onceRef.current) {
        holdReleaseExitRef.current = false;
        void exitModeRef.current("manual");
      }
    }, 25e3);
  }
  const breakTimerRef = (0, import_react3.useRef)(null);
  const breakDotsTimerRef = (0, import_react3.useRef)(null);
  const clearBreakTimer = () => {
    if (breakTimerRef.current !== null) {
      clearTimeout(breakTimerRef.current);
      breakTimerRef.current = null;
    }
  };
  const selectGuardRef = (0, import_react3.useRef)(null);
  const unlockSelection = () => {
    const off = selectGuardRef.current;
    if (!off) return;
    selectGuardRef.current = null;
    off();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
    }
  };
  const lockSelection = () => {
    if (selectGuardRef.current) return;
    const root = document.documentElement;
    root.classList.add("dshvm-holding");
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
    }
    const stopSelect = (ev) => ev.preventDefault();
    const release2 = () => unlockSelection();
    document.addEventListener("selectstart", stopSelect, true);
    document.addEventListener("contextmenu", stopSelect, true);
    window.addEventListener("pointerup", release2, true);
    window.addEventListener("pointercancel", release2, true);
    selectGuardRef.current = () => {
      root.classList.remove("dshvm-holding");
      document.removeEventListener("selectstart", stopSelect, true);
      document.removeEventListener("contextmenu", stopSelect, true);
      window.removeEventListener("pointerup", release2, true);
      window.removeEventListener("pointercancel", release2, true);
    };
  };
  (0, import_react3.useEffect)(() => unlockSelection, []);
  const btnRef = (0, import_react3.useRef)(null);
  const moreBtnRef = (0, import_react3.useRef)(null);
  const menuTriggerRef = (0, import_react3.useRef)(null);
  const touchMenuTimerRef = (0, import_react3.useRef)(null);
  const touchMenuOpenedRef = (0, import_react3.useRef)(false);
  const clearTouchMenuTimer = () => {
    if (touchMenuTimerRef.current !== null) {
      clearTimeout(touchMenuTimerRef.current);
      touchMenuTimerRef.current = null;
    }
  };
  (0, import_react3.useEffect)(() => clearTouchMenuTimer, []);
  (0, import_react3.useEffect)(() => {
    const el = btnRef.current;
    if (!el) return;
    const onTouchStart = (ev) => {
      if (bootNow().mode !== "hold") return;
      if (ev.cancelable) ev.preventDefault();
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => el.removeEventListener("touchstart", onTouchStart);
  }, []);
  const onPointerDown = (e) => {
    auxClickRef.current = auxClickPending(e.button, { mac: IS_MAC, ctrlKey: e.ctrlKey });
    if (!isPrimaryPress(e.button, { mac: IS_MAC, ctrlKey: e.ctrlKey })) return;
    lockSelection();
    holdPtrRef.current = { t: Date.now(), y: e.clientY, id: e.pointerId, button: e.button };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (bootNow().mode === "hold") {
      pressFromOffRef.current = localRef.current === "off";
      clearHoldExit();
      if (localRef.current === "off" && !readingOutside()) {
        pendingHoldRef.current = true;
        pendingHoldReleaseRef.current = false;
        void enterMode().finally(() => {
          pendingHoldRef.current = false;
          pendingHoldReleaseRef.current = false;
          if (localRef.current !== "on") clearHoldExit();
        });
        return;
      }
      if (localRef.current === "on") {
        setHolding(true);
        const eng = engineRef.current;
        if (onceRef.current) {
          breakTimerRef.current = setTimeout(() => {
            breakTimerRef.current = null;
            if (holdPtrRef.current && onceRef.current) void breakRef.current?.();
          }, 250);
        } else {
          eng?.beginHeld();
          if (eng && bootNow().bargeInMode === "manual" && bus.ui.playing) {
            breakTimerRef.current = setTimeout(() => {
              breakTimerRef.current = null;
              if (holdPtrRef.current && bus.ui.playing) void breakRef.current?.();
            }, 250);
          }
        }
      }
    } else if (localRef.current === "on" && (bus.ui.playing && !onceRef.current || bootNow().mode === "once" && onceRef.current)) {
      toggleHoldRef.current = true;
      setHolding(true);
      const eng = engineRef.current;
      eng?.beginHeld();
      breakTimerRef.current = setTimeout(() => {
        breakTimerRef.current = null;
        if (holdPtrRef.current && (bus.ui.playing || onceRef.current)) void breakRef.current?.();
      }, 250);
    } else if (canTouchLongPressMenu({
      pointerType: e.pointerType,
      hasScope: Boolean(scope),
      local: localRef.current,
      mode: bootNow().mode,
      playing: bus.ui.playing,
      readingOutside: readingOutside()
    })) {
      clearTouchMenuTimer();
      touchMenuTimerRef.current = setTimeout(() => {
        touchMenuTimerRef.current = null;
        if (!holdPtrRef.current || localRef.current !== "off") return;
        touchMenuOpenedRef.current = true;
        suppressClickUntilRef.current = Date.now() + 2e3;
        menuTriggerRef.current = btnRef.current;
        setMenuOpen(true);
      }, TOUCH_MENU_HOLD_MS);
    }
  };
  const onPointerMove = (e) => {
    const p = holdPtrRef.current;
    if (!p || p.id !== e.pointerId) return;
    if (touchMenuTimerRef.current !== null && Math.abs(e.clientY - p.y) >= 12) {
      clearTouchMenuTimer();
    }
    if (p.y - e.clientY >= 40) {
      holdPtrRef.current = null;
      toggleHoldRef.current = false;
      clearBreakTimer();
      setHolding(false);
      engineRef.current?.endHeld(true);
      bus.setUi({ partial: "" });
      suppressClickUntilRef.current = Date.now() + 500;
    }
  };
  const onPointerUp = (e) => {
    const p = holdPtrRef.current;
    const action = pointerUpAction(p, { id: e.pointerId, button: e.button });
    if (action === "ignore") return;
    holdPtrRef.current = null;
    clearTouchMenuTimer();
    clearBreakTimer();
    if (action === "unarmed" || !p) return;
    setHolding(false);
    const ms = Date.now() - p.t;
    if (pendingHoldRef.current) {
      pendingHoldReleaseRef.current = true;
      if (ms >= 250) {
        armHoldExit();
        suppressClickUntilRef.current = Date.now() + 500;
      }
      return;
    }
    if (bootNow().mode !== "hold") {
      if (toggleHoldRef.current) {
        toggleHoldRef.current = false;
        if (ms >= 250) {
          suppressClickUntilRef.current = Date.now() + 500;
          engineRef.current?.endHeld(false);
        } else {
          engineRef.current?.endHeld(true);
        }
      }
      return;
    }
    if (ms < 250) {
      if (readingOutside()) {
        bus.stopReading(!!useSession);
        return;
      }
      if (localRef.current === "on" && pressFromOffRef.current) {
        engineRef.current?.endHeld(true);
        return;
      }
      if (!takeToggleSlot(toggleHistRef.current, Date.now())) return;
      if (localRef.current === "on") {
        engineRef.current?.endHeld(true);
        void exitModeRef.current("manual");
      } else if (localRef.current === "pending") {
        cancelPending();
      } else {
        void enterMode();
      }
      return;
    }
    if (localRef.current === "on") {
      engineRef.current?.endHeld(false);
      armHoldExit();
      suppressClickUntilRef.current = Date.now() + 500;
    }
  };
  const onPointerCancel = () => {
    clearTouchMenuTimer();
    if (!holdPtrRef.current && !toggleHoldRef.current) return;
    holdPtrRef.current = null;
    toggleHoldRef.current = false;
    clearBreakTimer();
    setHolding(false);
    engineRef.current?.endHeld(true);
  };
  const statusBarShown = bootNow().showStatusBar !== false;
  const micHint = bus.activeSessionId !== sessionId ? bus.ui.error ?? bus.ui.notice ?? "" : statusBarShown ? "" : bus.ui.error ?? (bus.ui.sseDown ? t("sseReconnect") : null) ?? bus.ui.notice ?? (bus.ui.idleWarn ? t("idleWarn30s") : null) ?? bus.ui.ttsNotice ?? "";
  const micHintInfo = !bus.ui.error && micHint !== "";
  const visual = holding ? "holding" : bus.ui.playing ? "reading" : on && onceEnding ? "ending" : on && onceWaiting ? "waiting" : on ? holdMode ? "hold" : "on" : local === "pending" ? "pending" : "off";
  const eqKind = visual === "reading" ? "out" : visual === "on" || visual === "holding" ? "in" : null;
  (0, import_react3.useEffect)(() => {
    const el = btnRef.current;
    if (!el || !eqKind) return;
    const bars = Array.from(el.querySelectorAll(".dshvm-eq i"));
    const base = eqKind === "out" ? [6, 10, 14, 10, 6] : [6, 12, 8];
    const paint = (lv) => bars.forEach((b, i) => b.style.height = `${Math.max(3, base[i] * (0.35 + 0.65 * lv)).toFixed(1)}px`);
    const mq = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    let smooth = 0;
    let raf = 0;
    const tick = () => {
      const raw = eqKind === "out" ? bus.playbackLevel() : bus.ui.levels[bus.ui.levels.length - 1] ?? 0;
      smooth = Math.max(Math.min(1, Math.max(0, raw)), smooth * 0.82);
      paint(smooth);
      raf = requestAnimationFrame(tick);
    };
    const apply2 = () => {
      if (eqPaintMode(mq?.matches === true) === "static-full") {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        paint(1);
        return;
      }
      if (!raf) {
        smooth = 0;
        tick();
      }
    };
    apply2();
    let detach = null;
    if (mq && typeof mq.addEventListener === "function") {
      mq.addEventListener("change", apply2);
      detach = () => mq.removeEventListener("change", apply2);
    } else if (mq && typeof mq.addListener === "function") {
      mq.addListener(apply2);
      detach = () => mq.removeListener(apply2);
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      detach?.();
    };
  }, [eqKind, bus]);
  const showTimer = on && !statusBarShown && !onceWaiting;
  const [elapsed, setElapsed] = (0, import_react3.useState)(0);
  (0, import_react3.useEffect)(() => {
    setElapsed(0);
    if (!showTimer) return;
    const id = setInterval(() => setElapsed((n) => n + 1), 1e3);
    return () => clearInterval(id);
  }, [showTimer]);
  const [menuOpen, setMenuOpen] = (0, import_react3.useState)(false);
  const closeMenu = React2.useCallback((refocus) => {
    setMenuOpen(false);
    if (refocus) (menuTriggerRef.current ?? btnRef.current)?.focus();
  }, []);
  const shortcutDisp = formatShortcutForDisplay(bootNow().shortcut, IS_MAC);
  const composerDisp = formatShortcutForDisplay(bootNow().composerShortcut, IS_MAC);
  const shortcutSuffix = shortcutDisp && composerDisp ? t("titleShortcutComposerSuffix", { keys: shortcutDisp, composerKeys: composerDisp }) : shortcutDisp ? t("titleShortcutSuffix", { keys: shortcutDisp }) : composerDisp ? t("titleShortcutSuffix", { keys: composerDisp }) : "";
  const title = bus.ui.error ? String(bus.ui.error) : reading ? t("stopReading") : on ? `${holdMode ? IS_MAC ? t("titleHoldMac", { release }) : t("titleHold", { release }) : bootNow().mode === "once" ? bootNow().autoSend === false ? t("titleOnceDraft") : t("titleOnce") : IS_MAC ? t("titleToggleMac") : t("titleToggle")}${shortcutDisp ? t("titleShortcutSuffix", { keys: shortcutDisp }) : ""}` : `${holdMode ? t("titleEnterHold", { release }) : t("titleEnter")}${shortcutSuffix}`;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dshvm-mic-group", "data-dshvm": "mic-group", children: [
      unwritten && unwritten.sid === sessionId && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dshvm-recovery", role: "status", "aria-live": "polite", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: t("draftNotInserted") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: unwritten.text }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", onClick: () => {
          const saved = stashedSessionDrafts.get(unwritten.sid);
          const preview = saved?.preview;
          let applied = false;
          if (preview?.tail) {
            const span = liveTailSpanFor(preview);
            const replaced = span ? replaceWrittenTail(preview, unwritten.text) : null;
            if (replaced) {
              applied = true;
            } else if (span && !actionsRef.current?.insertText && !protectedInput() && writeFinal(unwritten.text, preview.tail) !== null) {
              applied = true;
            } else {
              bus.setNotice(t("recoveryTailUnresolved"));
              return;
            }
          } else {
            applied = writeFinal(unwritten.text) !== null;
          }
          if (!applied) {
            bus.setNotice(t("draftNotInserted"));
            return;
          }
          stashedSessionDrafts.delete(unwritten.sid);
          setUnwritten(null);
        }, children: t("retryDraft") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", onClick: () => {
          const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : void 0;
          if (!clipboard?.writeText) {
            bus.setNotice(t("copyDraftFailed"));
            return;
          }
          void clipboard.writeText(unwritten.text).catch(() => bus.setNotice(t("copyDraftFailed")));
        }, children: t("copyDraft") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", onClick: () => {
          stashedSessionDrafts.delete(unwritten.sid);
          setUnwritten(null);
        }, children: t("discardDraft") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: "dshvm-mic",
          "data-state": visual,
          onClick: (e) => {
            if (isAuxClickToIgnore(auxClickRef.current, e.detail)) {
              auxClickRef.current = false;
              return;
            }
            if (touchMenuOpenedRef.current) {
              touchMenuOpenedRef.current = false;
              return;
            }
            if (Date.now() < suppressClickUntilRef.current) return;
            if (localRef.current === "on" && (bus.ui.playing || onceRef.current)) {
              bus.stopReading(!!useSession);
              void exitModeRef.current("manual");
              return;
            }
            if (holdMode && !readingOutside()) {
              if (e.detail !== 0) return;
            }
            toggle();
          },
          onMouseDown: (e) => {
            e.preventDefault();
          },
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel,
          onContextMenu: (e) => {
            e.preventDefault();
            const pt = e.nativeEvent.pointerType;
            if (scope && pt !== "touch" && pt !== "pen") {
              menuTriggerRef.current = btnRef.current;
              setMenuOpen(true);
            }
          },
          ref: btnRef,
          "data-dshvm": "mic",
          "aria-label": reading ? t("stopReading") : on ? `${t("ariaActive")} \xB7 ${label}` : local === "pending" ? `${label} \xB7 ${t("ariaPendingCancelHint")}` : t("ariaEnter"),
          "aria-pressed": on,
          "aria-haspopup": scope ? "menu" : void 0,
          "aria-expanded": scope ? menuOpen : void 0,
          title,
          children: [
            visual !== "waiting" && bus.ui.isSpeech === true && on && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dshvm-mic-dot", "data-kind": "vad", title: t("vadDetected") }),
            bus.ui.error && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dshvm-mic-dot", "data-kind": "error" }),
            visual === "waiting" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", className: "dshvm-spin", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("circle", { cx: 12, cy: 12, r: 8, fill: "none", stroke: "currentColor", strokeWidth: 2, opacity: 0.25 }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M12 4a8 8 0 0 1 8 8", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" })
            ] }) : visual === "ending" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M5.5 12.5l4.2 4.2 8.8-8.8", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }) }) : eqKind ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: eqKind === "out" ? "dshvm-eq dshvm-eq-out" : "dshvm-eq", "aria-hidden": "true", children: (eqKind === "out" ? [6, 10, 14, 10, 6] : [6, 12, 8]).map((h, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("i", { style: { height: h } }, i)) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { fill: "currentColor", d: "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "path",
                {
                  fill: "currentColor",
                  d: "M17.3 11a.9.9 0 0 0-1.8 0 3.5 3.5 0 0 1-7 0 .9.9 0 0 0-1.8 0 5.3 5.3 0 0 0 4.4 5.2v1.9h-1.7a.9.9 0 0 0 0 1.8h5.2a.9.9 0 0 0 0-1.8h-1.7v-1.9A5.3 5.3 0 0 0 17.3 11Z"
                }
              )
            ] }),
            showTimer && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dshvm-mic-timer", "aria-hidden": "true", children: [
              String(Math.floor(elapsed / 60)).padStart(2, "0"),
              ":",
              String(elapsed % 60).padStart(2, "0")
            ] })
          ]
        }
      ),
      scope && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          ref: moreBtnRef,
          type: "button",
          className: "dshvm-mic-more",
          "data-dshvm": "mic-more",
          "aria-label": t("micMoreMenu"),
          "aria-haspopup": "menu",
          "aria-expanded": menuOpen,
          title: t("micMoreMenu"),
          onMouseDown: (e) => e.preventDefault(),
          onClick: () => {
            menuTriggerRef.current = moreBtnRef.current;
            setMenuOpen((o) => !o);
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("svg", { viewBox: "0 0 16 16", width: 14, height: 14, "aria-hidden": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("circle", { cx: 3.5, cy: 8, r: 1.3, fill: "currentColor" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("circle", { cx: 8, cy: 8, r: 1.3, fill: "currentColor" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("circle", { cx: 12.5, cy: 8, r: 1.3, fill: "currentColor" })
          ] })
        }
      )
    ] }),
    menuOpen && scope && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      MicMenu,
      {
        scope,
        anchor: menuTriggerRef.current ?? btnRef.current,
        ignoreTarget: moreBtnRef.current,
        onClose: closeMenu,
        onReplayLast: () => {
          closeMenu(false);
          bus.replayLast();
        },
        onReplayTurn: () => {
          closeMenu(false);
          bus.replayLastTurn();
        },
        canReplay: bus.canReplay(),
        canReplayTurn: bus.canReplayTurn()
      }
    ),
    micHint && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "span",
      {
        "data-dshvm": "mic-hint",
        role: "status",
        "aria-live": "polite",
        title: micHint,
        style: {
          fontSize: 11,
          color: micHintInfo ? "var(--dsw-alias-label-tertiary, #8b949e)" : "var(--dsw-alias-state-error-primary, #f85149)",
          // A4 审计 Minor：原来 nowrap+ellipsis+固定 240px，长错误被截断且挤压同排输入控件。
          maxWidth: "min(320px, 42vw)",
          overflow: "hidden",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          whiteSpace: "normal",
          overflowWrap: "anywhere"
        },
        children: micHint
      }
    )
  ] });
}
function VoiceStatusBar({ bus, sessionId }) {
  useLang();
  const [b, setB] = (0, import_react3.useState)(() => ({ active: bus.activeSessionId, ui: bus.ui }));
  const [elapsedSec, setElapsedSec] = (0, import_react3.useState)(0);
  (0, import_react3.useEffect)(() => {
    return bus.subscribe(setB);
  }, [bus]);
  (0, import_react3.useEffect)(() => {
    if (b.active !== sessionId) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1e3);
    return () => clearInterval(id);
  }, [b.active, sessionId]);
  const copyDiagnostics = async () => {
    const tel2 = b.ui.telemetry ?? {};
    const boot = b.ui.boot;
    const lines = [
      `dsh-voice-mode build=${BUILD_TAG}`,
      `state=${b.ui.state}${b.ui.error ? " error=" + b.ui.error : ""}${b.ui.sseDown ? " sse=down" : ""}`,
      boot ? `settings silenceMs=${boot.silenceMs} senseVoice=${boot.senseVoice} noiseSuppression=${boot.noiseSuppression} llmCorrect=${boot.llmCorrect} bargeInSalvage=${boot.bargeInSalvage} mode=${boot.mode} wakeWord=${boot.wakeWord ? "set" : "none"}` : "settings=unavailable",
      // telemetry 存的是各阶段绝对时刻（Date.now()）——输出**相邻阶段差值**（与状态条同算法），
      // 不把绝对 epoch 当「ms 耗时」输出（审查 M1）。
      ...telemetryDeltas(tel2)
    ];
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      bus.setNotice(t("diagCopied"));
    } catch {
      bus.setNotice(t("diagCopyFailed"));
    }
  };
  const [transcribingSec, setTranscribingSec] = (0, import_react3.useState)(0);
  (0, import_react3.useEffect)(() => {
    if (b.ui.state !== "transcribing") {
      setTranscribingSec(0);
      return;
    }
    const id = setInterval(() => setTranscribingSec((s) => s + 1), 1e3);
    return () => clearInterval(id);
  }, [b.ui.state]);
  const isActive = b.active === sessionId;
  if (!isActive || b.ui.boot?.showStatusBar === false) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_jsx_runtime2.Fragment, {});
  const manualBargeIn = b.ui.boot?.bargeInMode === "manual" || b.ui.bargeInDetectFallback === true;
  const release = t(b.ui.mode === "hold" && b.ui.boot?.autoSend === false ? "releaseToDraft" : "releaseToSend");
  const stateText = b.ui.state === "loading-model" ? t("loadingModel") : b.ui.state === "transcribing" ? transcribingSec >= 2 ? t("recognizingSec").replace("{sec}", String(transcribingSec)) : t("recognizing") : b.ui.holding ? t("barHolding", { release }) : b.ui.state === "wake" ? t("sayWake").replace("{wake}", b.ui.wakeWord || t("wakeWord")) : b.ui.state === "speech" ? b.ui.mode === "hold" ? t("holdDots") : t("listening") : b.ui.playing ? manualBargeIn ? IS_MAC ? t("readingManualMac") : t("readingManual") : t("reading") : b.ui.turn === "agent-speaking" ? b.ui.ttsNotice || t("thinking") : b.ui.mode === "hold" ? IS_MAC ? t("barHoldMac", { release }) : t("barHold", { release }) : b.ui.mode === "once" ? b.ui.boot.autoSend === false ? t("barOnceDraft") : t("barOnce") : t("barListening");
  const bars = Array.from({ length: WAVE_BARS }, (_, i) => b.ui.levels[i] ?? 0);
  const botBars = Array.from({ length: WAVE_BARS }, (_, i) => b.ui.botLevels[i] ?? 0);
  const telParts = [];
  const fmt = (ms) => ms >= 1e3 ? `${(ms / 1e3).toFixed(2)}s` : `${Math.round(ms)}ms`;
  const tel = b.ui.telemetry;
  if (tel) {
    for (let i = 1; i < TELEMETRY_VIEW.length; i++) {
      const cur = tel[TELEMETRY_VIEW[i].stage];
      const prev = tel[TELEMETRY_VIEW[i - 1].stage];
      if (cur === void 0 || prev === void 0) continue;
      telParts.push(`${t(TELEMETRY_VIEW[i].key)} ${fmt(cur - prev)}`);
    }
    const begin = tel["utterance-end"];
    const end = tel["first-audio-played"];
    if (begin !== void 0 && end !== void 0) telParts.push(`${t("telTotal")} ${fmt(end - begin)}`);
  }
  if (telemetryEnabled && b.ui.interruptConfirmMs !== void 0) {
    telParts.push(`${t("interruptConfirm")} ${fmt(b.ui.interruptConfirmMs)}`);
  }
  if (telemetryEnabled && b.ui.echoLevels) {
    const el = b.ui.echoLevels;
    telParts.push(
      `AEC delay=${Math.round(b.ui.echoDelayMs ?? 0)}ms floor=${el.floorRms.toFixed(4)} resid=${el.residualRms.toFixed(4)}`
    );
  }
  const displayText = b.ui.error ? b.ui.error : b.ui.sseDown ? t("sseReconnect") : b.ui.state === "loading-model" || b.ui.model ? b.ui.model ? `${t("loadingModel")} ${b.ui.model.file} ${b.ui.model.percent}%` : stateText : b.ui.holding ? b.ui.partial || stateText : b.ui.notice ? b.ui.notice : b.ui.idleWarn ? t("idleWarn30s") : b.ui.playing || b.ui.turn === "agent-speaking" ? stateText : b.ui.state === "wake" && b.ui.partial ? `${stateText} \xB7 ${b.ui.partial}` : b.ui.partial ? b.ui.partial : b.ui.ttsNotice ? b.ui.ttsNotice : stateText;
  const showAecBadge = b.ui.aecOff === true && b.ui.boot?.bargeInMode !== "manual";
  const hasBadges = b.ui.isSpeech === true || Boolean(b.ui.ttsNotice) || showAecBadge;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "div",
    {
      "data-dshvm": "statusbar",
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 4,
        padding: "6px 12px",
        borderRadius: 10,
        fontSize: 12,
        fontFamily: "system-ui, sans-serif",
        // 正常态正文走高对比度主文本色（解决浅色主题下 #3fb950 仅 ~2.1:1 对比度不可读问题），
        // 语音激活氛围由浅绿底色与左侧声波表达；错误态在下方文本节点用 error token 覆盖。
        color: "var(--dsw-alias-label-primary, #1f2328)",
        background: "color-mix(in srgb, var(--dsw-alias-state-success-primary, #2ea043) 9%, var(--dsw-alias-bg-layer-2, transparent))",
        border: "1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, #2ea043) 28%, var(--dsw-alias-border-l2, rgba(46, 160, 67, 0.3)))",
        animation: "dshvm-fadein 0.2s ease",
        minWidth: 0
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, minWidth: 0, flexWrap: "nowrap" }, children: [
          botBars.some((v) => v > 0) && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "aria-hidden": "true",
              title: t("botLevelsHint"),
              style: {
                display: "inline-flex",
                alignItems: "flex-end",
                gap: 2,
                height: 14,
                flexShrink: 0
              },
              children: botBars.map((v, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "span",
                {
                  className: "dshvm-bar-bot",
                  style: {
                    height: `${3 + v * 12}px`,
                    background: "#58a6ff",
                    opacity: 0.4 + v * 0.6
                  }
                },
                i
              ))
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true", style: { display: "inline-flex", alignItems: "flex-end", gap: 2, height: 14, flexShrink: 0 }, children: bars.map((v, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              className: "dshvm-bar",
              style: {
                height: `${3 + v * 12}px`,
                background: "var(--dsw-alias-state-success-primary, #2ea043)",
                opacity: 0.45 + v * 0.55
              }
            },
            i
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "data-dshvm": "status-text",
              role: "status",
              "aria-live": "polite",
              "aria-atomic": "true",
              style: {
                position: "absolute",
                width: 1,
                height: 1,
                overflow: "hidden",
                clip: "rect(0 0 0 0)",
                whiteSpace: "nowrap"
              },
              children: b.ui.error || (b.ui.sseDown ? t("sseReconnect") : "") || b.ui.notice || (b.ui.idleWarn ? t("idleWarn30s") : "") || (b.ui.state === "transcribing" ? t("recognizing") : stateText)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "aria-hidden": "true",
              className: "dshvm-statusbar-text",
              title: displayText,
              style: {
                color: b.ui.error ? "var(--dsw-alias-state-error-primary, #cf222e)" : void 0,
                fontWeight: b.ui.error ? 500 : 400
              },
              children: displayText
            }
          ),
          elapsedSec > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "span",
            {
              "aria-hidden": "true",
              title: t("elapsedHint"),
              style: {
                flexShrink: 0,
                padding: "0 4px",
                borderRadius: 6,
                fontSize: 10.5,
                lineHeight: "16px",
                color: "var(--dsw-alias-label-tertiary, #57606a)",
                fontVariantNumeric: "tabular-nums",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
              },
              children: [
                String(Math.floor(elapsedSec / 60)).padStart(2, "0"),
                ":",
                String(elapsedSec % 60).padStart(2, "0")
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              "data-dshvm": "diag",
              title: t("diagCopy"),
              "aria-label": t("diagCopy"),
              onClick: () => void copyDiagnostics(),
              style: {
                flexShrink: 0,
                border: "none",
                background: "transparent",
                color: "var(--dsw-alias-label-tertiary, #57606a)",
                cursor: "pointer",
                padding: "2px 4px",
                borderRadius: 4,
                fontSize: 11
              },
              children: t("diagCopy")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              onClick: () => {
                if (exitModeExternal) exitModeExternal();
                else void bus.exit(sessionId);
              },
              style: {
                border: "none",
                background: "transparent",
                color: "var(--dsw-alias-label-secondary, #57606a)",
                cursor: "pointer",
                padding: "2px 4px",
                borderRadius: 4,
                fontSize: 12,
                fontWeight: 500,
                flexShrink: 0
              },
              children: t("exit")
            }
          )
        ] }),
        hasBadges && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, minWidth: 0 }, children: [
          b.ui.isSpeech === true && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "aria-hidden": "true",
              title: t("vadDetected"),
              style: {
                flexShrink: 0,
                padding: "0 6px",
                borderRadius: 8,
                fontSize: 10.5,
                lineHeight: "16px",
                color: "var(--dsw-alias-state-warn-primary, #9a6700)",
                background: "color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 35%, transparent)"
              },
              children: t("vadDetected")
            }
          ),
          b.ui.ttsNotice && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "aria-hidden": "true",
              title: b.ui.ttsNotice,
              style: {
                maxWidth: "100%",
                padding: "0 6px",
                borderRadius: 8,
                fontSize: 10.5,
                lineHeight: "16px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                color: "var(--dsw-alias-state-warn-primary, #9a6700)",
                background: "color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 35%, transparent)"
              },
              children: b.ui.ttsNotice
            }
          ),
          showAecBadge && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              "aria-hidden": "true",
              title: b.ui.bargeInDetectFallback ? t("bargeInDetectFallback") : t("aecOffHint"),
              style: {
                maxWidth: "100%",
                padding: "0 6px",
                borderRadius: 8,
                fontSize: 10.5,
                lineHeight: "16px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                color: "var(--dsw-alias-state-warn-primary, #9a6700)",
                background: "color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 35%, transparent)"
              },
              children: b.ui.bargeInDetectFallback ? t("bargeInDetectFallback") : t("aecOff")
            }
          )
        ] }),
        telParts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "div",
          {
            "aria-hidden": "true",
            style: {
              fontSize: 11,
              color: "var(--dsw-alias-label-tertiary, #57606a)",
              fontVariantNumeric: "tabular-nums",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
              whiteSpace: "nowrap",
              overflowX: "auto"
            },
            children: telParts.join(" \xB7 ")
          }
        )
      ]
    }
  );
}
function VoiceOverlay({ bus }) {
  useLang();
  const [b, setB] = (0, import_react3.useState)(() => ({ active: bus.activeSessionId, ui: bus.ui }));
  const [expanded, setExpanded] = (0, import_react3.useState)(false);
  (0, import_react3.useEffect)(() => {
    return bus.subscribe(setB);
  }, [bus]);
  const visible = (b.ui.playing || b.ui.captionLinger === true) && b.ui.boot?.showCaptions !== false;
  (0, import_react3.useEffect)(() => {
    if (!visible && expanded) {
      setExpanded(false);
      bus.holdCaptionLinger(false);
    }
  }, [visible, expanded, bus]);
  if (!visible) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_jsx_runtime2.Fragment, {});
  const history = b.ui.captionHistory ?? [];
  const pastItems = history.length > 1 ? history.slice(0, -1) : [];
  const currentText = b.ui.playingCaption ?? history[history.length - 1] ?? t("reading");
  const pillBtnStyle = {
    border: "1px solid var(--dsw-alias-border-l2)",
    background: "var(--dsw-alias-bg-layer-2)",
    color: "var(--dsw-alias-label-primary)",
    borderRadius: 999,
    padding: "3px 10px",
    fontSize: 11,
    cursor: "pointer",
    flexShrink: 0,
    pointerEvents: "auto"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "div",
    {
      "data-dshvm": "caption-overlay",
      className: "dshvm-caption-overlay",
      style: {
        position: "fixed",
        right: 16,
        bottom: 96,
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: "8px 14px",
        borderRadius: 16,
        // 批 3：4 档字号（0/1/2/3 → 12/14/18/24 px）。默认 0=12px 与现状字节等价。
        fontSize: [12, 14, 18, 24][b.ui.boot?.captionFontSize ?? 0],
        fontFamily: "system-ui, sans-serif",
        pointerEvents: "auto",
        touchAction: "manipulation",
        cursor: "default",
        background: "var(--dsw-alias-bg-layer-3)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        border: "1px solid var(--dsw-alias-border-l2, rgba(139, 148, 158, 0.28))",
        boxShadow: "0 8px 24px rgba(15, 17, 21, 0.18)",
        color: "var(--dsw-alias-label-primary)",
        // 批 3：3 档宽度（0/1/2 → 50vw/70vw/90vw）。默认 1=70vw。
        maxWidth: ["50vw", "70vw", "90vw"][b.ui.boot?.captionMaxWidth ?? 1],
        // 批 3：浮层最大高度（24px 多行时不盖输入框）。maxHeight 30vh + overflow hidden。
        maxHeight: "30vh",
        overflow: "hidden",
        animation: "dshvm-fadein 0.25s ease"
      },
      children: [
        expanded && pastItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "div",
          {
            "data-dshvm": "caption-history",
            style: {
              display: "flex",
              flexDirection: "column",
              gap: 4,
              maxHeight: "14vh",
              overflowY: "auto",
              overscrollBehavior: "contain",
              paddingBottom: 6,
              borderBottom: "1px solid var(--dsw-alias-border-l1, rgba(139, 148, 158, 0.2))",
              fontSize: "0.92em",
              color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))"
            },
            children: pastItems.map((line, idx) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { overflowWrap: "anywhere", wordBreak: "break-word", lineHeight: 1.45 }, children: line }, idx))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0, overflowY: "auto", overscrollBehavior: "contain" }, children: [
          b.ui.playing && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true", style: { display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12, flexShrink: 0 }, children: [0, 1, 2].map((i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              className: "dshvm-eq-bar",
              style: {
                width: 3,
                height: "100%",
                borderRadius: 99,
                background: "#2ea043",
                transformOrigin: "bottom",
                animation: `dshvm-eq 0.85s ease-in-out ${i * 0.18}s infinite`
              }
            },
            i
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "span",
            {
              role: "status",
              "aria-live": "polite",
              className: "dshvm-caption",
              style: {
                whiteSpace: "normal",
                overflowWrap: "anywhere",
                wordBreak: "break-word",
                flex: 1,
                minWidth: 0,
                lineHeight: 1.45
              },
              children: currentText
            },
            currentText
          ),
          pastItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              "data-dshvm": "caption-history-toggle",
              "aria-expanded": expanded,
              onClick: () => {
                const next = !expanded;
                setExpanded(next);
                bus.holdCaptionLinger(next);
              },
              style: { ...pillBtnStyle, color: "var(--dsw-alias-label-secondary)" },
              children: expanded ? t("captionHistoryHide") : t("captionHistoryOpen", { count: pastItems.length })
            }
          ),
          b.ui.playing ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              onClick: () => bus.skipSentence(),
              "aria-label": t("skipReading"),
              style: pillBtnStyle,
              children: t("skipReading")
            }
          ) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              onClick: () => bus.dismissCaption(),
              "aria-label": t("captionDismiss"),
              style: pillBtnStyle,
              children: t("captionDismiss")
            }
          )
        ] })
      ]
    }
  );
}
return module.exports; } });
