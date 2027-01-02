globalThis.__DSHVM_BUILD_TAG__ = "6e1fd61";

// src/index.ts
import z2 from "@deepseek-ai/schemastery";
import { dirname as dirname2, join as join7 } from "node:path";
import { homedir as homedir2 } from "node:os";
import { rm } from "node:fs/promises";

// src/asr-host.ts
import { statSync as statSync2 } from "node:fs";

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/segmenter.js
var DEFAULT_TABLE_PLACEHOLDER = "\u6B64\u5904\u7701\u7565\u4E00\u4E2A\u8868\u683C\u3002";
var SKIP_PREFIX = /^[\s.,，、:：;；!?！？)\]）"'”’〉》】]+$/;
var INLINE_SENTENCE_END_RE = /[。！？!?；;…]/;
var TABLE_DELIM_CELL_RE = /^:?-+:?$/;
var TABLE_DELIM_CHARS_RE = /^[\s|:-]*$/;
var UNESCAPED_PIPE_RE = /(?:^|[^\\])\|/;
var FENCE_LANG_PREFIX_RE = /^[ \t]*[A-Za-z0-9_+.#-]{1,32}[ \t]*\r?\n/;
var MAX_FRONTMATTER_KEY_CHARS = 120;
var YAML_CLOSE = /^(?:---|\.\.\.)[ \t]*$/;
var YAML_HEADER = /^[ \t]*(?:-[ \t]+)?(?:[\p{L}\p{N}_.-]+|"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')[ \t]*:/u;
var YAML_KEY_PREFIX = /^[ \t]*(?:-[ \t]+)?(?:[\p{L}\p{N}_.-]+[ \t]*|"(?:[^"\\]|\\.)*(?:\\|"[ \t]*)?|'(?:[^']|'')*(?:'[ \t]*)?)$/u;
function classifyFirstLine(line, complete) {
  if (/^[ \t]*#/.test(line))
    return "metadata";
  if (/^[ \t]*$/.test(line))
    return "pending";
  const header = YAML_HEADER.exec(line.slice(0, MAX_FRONTMATTER_KEY_CHARS + 1));
  if (header) {
    const next = line[header[0].length];
    if (next === void 0)
      return complete ? "metadata" : "pending";
    return next === " " || next === "	" ? "metadata" : "body";
  }
  if (!complete && YAML_CLOSE.test(line))
    return "pending";
  if (!complete && line.length <= MAX_FRONTMATTER_KEY_CHARS) {
    if (isHighSurrogate(line.charCodeAt(line.length - 1)) || YAML_KEY_PREFIX.test(line))
      return "pending";
  }
  return "body";
}
var LeadingFrontmatter = class {
  phase = "opening";
  partial = "";
  held = "";
  release(body) {
    this.phase = "body";
    this.partial = "";
    this.held = "";
    return body;
  }
  read(chunk, final = false) {
    if (this.phase === "body")
      return chunk;
    let start = 0;
    for (; ; ) {
      const nl = chunk.indexOf("\n", start);
      const complete = nl !== -1 || final;
      this.partial += nl === -1 ? chunk.slice(start) : chunk.slice(start, nl);
      if (!complete && this.phase === "metadata")
        return "";
      const line = this.partial.endsWith("\r") ? this.partial.slice(0, -1) : this.partial;
      const rest = nl === -1 ? "" : chunk.slice(nl + 1);
      if (this.phase === "opening") {
        if (!complete && /^\uFEFF?(?:-{0,2}|---[ \t]*)$/.test(line))
          return "";
        if (nl === -1 || !/^\uFEFF?---[ \t]*$/.test(line)) {
          return this.release(this.partial + (nl === -1 ? "" : "\n" + rest));
        }
        this.phase = "first";
      } else {
        if (complete && YAML_CLOSE.test(line))
          return this.release(rest);
        if (this.phase === "first") {
          const kind = classifyFirstLine(line, complete);
          if (kind === "body") {
            return this.release(this.held + this.partial + (nl === -1 ? "" : "\n" + rest));
          }
          if (kind === "metadata")
            this.phase = "metadata";
        }
        if (nl === -1)
          return final ? this.release(this.held + this.partial) : "";
        this.held += this.partial + "\n";
      }
      this.partial = "";
      start = nl + 1;
      if (start === chunk.length && !final)
        return "";
    }
  }
};
function hasNonDecimalPeriodEnd(text) {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) !== 46)
      continue;
    const prev = i > 0 ? text.charCodeAt(i - 1) : -1;
    if (prev >= 48 && prev <= 57)
      continue;
    if (i + 1 === text.length || /\s/.test(text[i + 1]))
      return true;
  }
  return false;
}
function hasOpenInlineConstruct(text, maxOpenWindow) {
  const limit = Math.max(16, Math.min(maxOpenWindow, 160));
  const openWiki = text.lastIndexOf("[[");
  if (openWiki !== -1 && text.indexOf("]]", openWiki + 2) === -1 && text.length - openWiki < limit && !/[。！？\n]/.test(text.slice(openWiki + 2))) {
    return true;
  }
  const openLinkParen = text.lastIndexOf("](");
  if (openLinkParen !== -1 && text.indexOf(")", openLinkParen + 2) === -1 && text.length - openLinkParen < limit && !/[\s\n]/.test(text.slice(openLinkParen + 2))) {
    return true;
  }
  const openBracket = text.lastIndexOf("[");
  if (openBracket !== -1 && text.indexOf("]", openBracket + 1) === -1 && text.length - openBracket < limit && !/[。！？\n]/.test(text.slice(openBracket + 1)) && !hasNonDecimalPeriodEnd(text.slice(openBracket + 1))) {
    return true;
  }
  const openAngleUrl = text.lastIndexOf("<http");
  if (openAngleUrl !== -1 && text.indexOf(">", openAngleUrl + 5) === -1 && text.length - openAngleUrl < limit && !/[\s\n]/.test(text.slice(openAngleUrl + 5))) {
    return true;
  }
  const bareUrlMatch = /https?:\/\/[^\s<>()[\]"'”’），。！？、；：]*$/.exec(text);
  if (bareUrlMatch && bareUrlMatch[0].length < limit)
    return true;
  return false;
}
function isTableDelimiterLine(line) {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|"))
    return false;
  const stripped = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  const cells = stripped.split("|").map((c) => c.trim());
  if (cells.length === 0)
    return false;
  return cells.every((cell) => TABLE_DELIM_CELL_RE.test(cell));
}
function isTableRowLine(line) {
  const trimmed = line.trim();
  if (!trimmed)
    return false;
  const withoutWikilinks = trimmed.replace(/\[\[[^\]]*\]\]/g, "");
  return UNESCAPED_PIPE_RE.test(withoutWikilinks);
}
function stripMarkdownTables(text, options = {}) {
  const policy = options.policy ?? "skip";
  const placeholder = options.placeholder ?? DEFAULT_TABLE_PLACEHOLDER;
  const lines = String(text).split(/\r?\n/);
  const out = [];
  let fenceChar = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (fenceChar === null)
        fenceChar = ch;
      else if (fenceChar === ch)
        fenceChar = null;
      out.push(line);
      continue;
    }
    if (fenceChar !== null) {
      out.push(line);
      continue;
    }
    if (isTableRowLine(line) && i + 1 < lines.length && isTableDelimiterLine(lines[i + 1])) {
      i += 1;
      while (i + 1 < lines.length && isTableRowLine(lines[i + 1])) {
        i += 1;
      }
      if (policy === "placeholder" && placeholder.trim()) {
        out.push(placeholder);
      } else {
        out.push("");
      }
      continue;
    }
    if (isTableDelimiterLine(line)) {
      out.push("");
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}
function cleanMarkdownBody(text, options) {
  const withoutFences = text.replace(/`{3,}[\s\S]*?`{3,}/g, " ").replace(/~{3,}[\s\S]*?~{3,}/g, " ");
  const withoutMath = withoutFences.replace(/\$\$[\s\S]*?\$\$/g, " ");
  const withoutTables = stripMarkdownTables(withoutMath, options);
  return withoutTables.replace(/`([^`]*)`/g, "$1").replace(/!\[\[[^\]]*\]\]/g, " ").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<https?:\/\/[^\s<>]+>/gi, " ").replace(/https?:\/\/[^\s<>()[\]"'”’），。！？、；：]+/gi, " ").replace(/^[ \t]*>[ \t]*\[![A-Za-z0-9_-]+\][+-]?(?:[ \t]+(.*))?$/gm, "$1").replace(/^#{1,6}\s+/gm, "").replace(/^(?:[ \t]*>[ \t]?)+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/^[-*+]\s+/gm, "").replace(/^\d+\.\s+/gm, "").replace(/^[-*_]{3,}\s*$/gm, " ").replace(/<\/?(?:b|i|u|br|p|span|div|strong|em|s|sub|sup|h[1-6]|ul|ol|li|a|img|code|pre|blockquote|hr|table|tr|td|th)\b[^>]*>/gi, " ");
}
function sanitizeForTts(text) {
  return String(text).replace(/[*_#|^=+~`]/g, " ").replace(/\s{2,}/g, " ").replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, "$1").trim();
}
function splitSentences(chunk) {
  const sentences = [];
  let start = 0;
  const re = /[。！？!?；;…\n]+|\.(?=\s|$)/g;
  let m;
  let lastEnd = 0;
  while ((m = re.exec(chunk)) !== null) {
    const end = m.index + m[0].length;
    if (m[0] === "." && end === chunk.length && /\d/.test(chunk[m.index - 1] ?? ""))
      continue;
    sentences.push(chunk.slice(start, end));
    start = end;
    lastEnd = end;
  }
  return { sentences, tail: chunk.slice(lastEnd) };
}
function isHighSurrogate(code) {
  return code >= 55296 && code <= 56319;
}
function isLowSurrogate(code) {
  return code >= 56320 && code <= 57343;
}
function cutHead(text, max) {
  if (!text || !Number.isFinite(max) || max <= 0)
    return ["", text];
  if (text.length <= max)
    return [text, ""];
  let idx = -1;
  for (let i = Math.min(Math.floor(max), text.length) - 1; i > 0; i--) {
    if (/[，,、\s]/.test(text[i])) {
      idx = i + 1;
      break;
    }
  }
  if (idx <= 0)
    idx = Math.max(1, Math.floor(max / 2));
  if (idx > 0 && idx < text.length && isHighSurrogate(text.charCodeAt(idx - 1)) && isLowSurrogate(text.charCodeAt(idx))) {
    idx = idx > 1 ? idx - 1 : Math.min(2, text.length);
  }
  return [text.slice(0, idx), text.slice(idx)];
}
var SentenceSegmenter = class {
  rawBuffer = "";
  maxChars;
  tablePolicy;
  tablePlaceholder;
  // YAML frontmatter state (document start only)
  frontmatter = new LeadingFrontmatter();
  // Cross-delta code fence state (` ``` ` and `~~~`)
  fenceChar = null;
  hangChars = "";
  fenced = "";
  // Cross-delta block math state (`$$...$$`)
  inMath = false;
  hangDollar = "";
  mathBuf = "";
  // Cross-delta Markdown pipe table state
  inTable = false;
  tableHintEmitted = false;
  pendingHeader = null;
  lineBuf = "";
  lineCommitted = false;
  constructor(options = {}) {
    const requested = options.maxSentenceChars ?? 200;
    this.maxChars = Number.isFinite(requested) ? Math.max(2, Math.floor(requested)) : 200;
    this.tablePolicy = options.tablePolicy ?? "skip";
    this.tablePlaceholder = options.tablePlaceholder ?? DEFAULT_TABLE_PLACEHOLDER;
  }
  emitTableBoundary() {
    if (this.tablePolicy === "placeholder" && !this.tableHintEmitted && this.tablePlaceholder.trim()) {
      this.tableHintEmitted = true;
      return `${this.tablePlaceholder}
`;
    }
    return "\n";
  }
  /** Cross-delta fenced code block filter supporting both ` ``` ` and `~~~`. */
  dropFences(chunk) {
    let s = this.hangChars + chunk;
    this.hangChars = "";
    const trail = /(`+|~+)$/.exec(s);
    const hang = trail ? trail[0] : "";
    if (hang.length > 0 && hang.length <= 2) {
      this.hangChars = hang;
      s = s.slice(0, -hang.length);
    }
    let out = "";
    for (; ; ) {
      const m = this.fenceChar === null ? /(`{3,}|~{3,})/.exec(s) : this.fenceChar === "`" ? /`{3,}/.exec(s) : /~{3,}/.exec(s);
      if (!m) {
        if (this.fenceChar !== null)
          this.fenced += s;
        else
          out += s;
        return out;
      }
      if (this.fenceChar !== null) {
        this.fenced += s.slice(0, m.index);
        this.fenceChar = null;
        this.fenced = "";
      } else {
        out += s.slice(0, m.index) + "\n";
        this.fenceChar = m[0][0];
      }
      s = s.slice(m.index + m[0].length);
    }
  }
  /** Cross-delta block math (`$$...$$`) filter. */
  dropBlockMath(chunk) {
    let s = this.hangDollar + chunk;
    this.hangDollar = "";
    if (s.endsWith("$") && !s.endsWith("$$")) {
      this.hangDollar = "$";
      s = s.slice(0, -1);
    }
    let out = "";
    for (; ; ) {
      const idx = s.indexOf("$$");
      if (idx === -1) {
        if (this.inMath)
          this.mathBuf += s;
        else
          out += s;
        return out;
      }
      if (this.inMath) {
        this.mathBuf = "";
        this.inMath = false;
        out += " ";
      } else {
        out += s.slice(0, idx) + " ";
        this.inMath = true;
      }
      s = s.slice(idx + 2);
    }
  }
  /** Cross-delta Markdown pipe table filter with zero latency for regular prose lines. */
  filterTables(chunk) {
    const normalized = chunk.replace(/\r\n/g, "\n");
    let out = "";
    let pos = 0;
    while (pos < normalized.length) {
      const nl = normalized.indexOf("\n", pos);
      if (nl !== -1) {
        const segment = normalized.slice(pos, nl);
        pos = nl + 1;
        if (this.lineCommitted) {
          out += segment + "\n";
          this.lineCommitted = false;
          continue;
        }
        const line = this.lineBuf + segment;
        this.lineBuf = "";
        out += this.handleCompleteLine(line);
      } else {
        const rest = normalized.slice(pos);
        pos = normalized.length;
        if (this.lineCommitted) {
          out += rest;
          continue;
        }
        this.lineBuf += rest;
        if (this.inTable) {
          continue;
        }
        if (this.pendingHeader !== null) {
          if (!TABLE_DELIM_CHARS_RE.test(this.lineBuf)) {
            const releasedHeader = this.pendingHeader;
            this.pendingHeader = null;
            out += releasedHeader + "\n";
            this.tryFlushRegularLineBuf((chunkOut) => {
              out += chunkOut;
            });
          }
          continue;
        }
        this.tryFlushRegularLineBuf((chunkOut) => {
          out += chunkOut;
        });
      }
    }
    return out;
  }
  tryFlushRegularLineBuf(emit) {
    if (hasOpenInlineConstruct(this.lineBuf, this.maxChars))
      return;
    if (isTableRowLine(this.lineBuf))
      return;
    const shouldFlush = INLINE_SENTENCE_END_RE.test(this.lineBuf) || hasNonDecimalPeriodEnd(this.lineBuf) || this.lineBuf.length >= this.maxChars;
    if (shouldFlush) {
      emit(this.lineBuf);
      this.lineBuf = "";
      this.lineCommitted = true;
    }
  }
  handleCompleteLine(line) {
    if (this.inTable) {
      if (isTableRowLine(line) || isTableDelimiterLine(line)) {
        return "";
      }
      this.inTable = false;
      this.tableHintEmitted = false;
      if (!line.trim())
        return "\n";
      return line + "\n";
    }
    if (this.pendingHeader !== null) {
      const header = this.pendingHeader;
      this.pendingHeader = null;
      if (isTableDelimiterLine(line)) {
        this.inTable = true;
        this.tableHintEmitted = false;
        return this.emitTableBoundary();
      }
      const emitted = header + "\n";
      if (isTableRowLine(line)) {
        this.pendingHeader = line;
        return emitted;
      }
      return emitted + line + "\n";
    }
    if (isTableDelimiterLine(line)) {
      return "\n";
    }
    if (isTableRowLine(line)) {
      this.pendingHeader = line;
      return "";
    }
    return line + "\n";
  }
  flushTableState() {
    let out = "";
    if (this.inTable) {
      if (this.lineBuf && !isTableRowLine(this.lineBuf) && !isTableDelimiterLine(this.lineBuf)) {
        out += this.lineBuf;
      }
    } else if (this.pendingHeader !== null) {
      if (this.lineBuf && isTableDelimiterLine(this.lineBuf)) {
        out += this.emitTableBoundary();
      } else {
        out += this.pendingHeader + "\n";
        if (this.lineBuf && !isTableDelimiterLine(this.lineBuf)) {
          out += this.lineBuf;
        }
      }
    } else if (this.lineBuf && !isTableDelimiterLine(this.lineBuf)) {
      out += this.lineBuf;
    }
    this.inTable = false;
    this.tableHintEmitted = false;
    this.pendingHeader = null;
    this.lineBuf = "";
    this.lineCommitted = false;
    return out;
  }
  cleanCompleteText(raw) {
    return cleanMarkdownBody(raw, {
      policy: this.tablePolicy,
      placeholder: this.tablePlaceholder
    });
  }
  capSentence(s, out) {
    let rest = s;
    while (rest.length > this.maxChars) {
      const [head, tail] = cutHead(rest, this.maxChars);
      if (!head)
        break;
      rest = tail;
      const t2 = sanitizeForTts(head).trim();
      if (t2 && !SKIP_PREFIX.test(t2))
        out.push(t2);
    }
    const t = sanitizeForTts(rest).trim();
    if (t && !SKIP_PREFIX.test(t))
      out.push(t);
  }
  /** Split `rawBuffer` at complete sentence boundaries, running `plainText()` per complete sentence. */
  drainRawBuffer(out, isFinal) {
    if (!this.rawBuffer)
      return;
    if (!isFinal && hasOpenInlineConstruct(this.rawBuffer, this.maxChars)) {
      const lastNl = this.rawBuffer.lastIndexOf("\n");
      if (lastNl === -1)
        return;
      const readyPrefix = this.rawBuffer.slice(0, lastNl + 1);
      this.rawBuffer = this.rawBuffer.slice(lastNl + 1);
      const cleaned = this.cleanCompleteText(readyPrefix);
      const { sentences: sentences2, tail: tail2 } = splitSentences(cleaned);
      for (const s of sentences2)
        this.capSentence(s, out);
      if (tail2.trim())
        this.capSentence(tail2, out);
      return;
    }
    const { sentences, tail } = splitSentences(this.rawBuffer);
    this.rawBuffer = tail;
    for (const rawSentence of sentences) {
      const cleaned = this.cleanCompleteText(rawSentence);
      if (!cleaned)
        continue;
      const sub = splitSentences(cleaned);
      for (const s of sub.sentences)
        this.capSentence(s, out);
      if (sub.tail.trim())
        this.capSentence(sub.tail, out);
    }
    if (!isFinal) {
      while (this.rawBuffer.length > this.maxChars && !hasOpenInlineConstruct(this.rawBuffer, this.maxChars)) {
        const cleaned = this.cleanCompleteText(this.rawBuffer);
        if (cleaned.length <= this.maxChars) {
          this.rawBuffer = cleaned;
          break;
        }
        const [head, rest] = cutHead(cleaned, this.maxChars);
        if (!head)
          break;
        this.rawBuffer = rest;
        const t = sanitizeForTts(head).trim();
        if (t && !SKIP_PREFIX.test(t))
          out.push(t);
      }
      return;
    }
    if (this.rawBuffer) {
      const cleaned = this.cleanCompleteText(this.rawBuffer);
      this.rawBuffer = "";
      if (cleaned) {
        const sub = splitSentences(cleaned);
        for (const s of sub.sentences)
          this.capSentence(s, out);
        if (sub.tail.trim())
          this.capSentence(sub.tail, out);
      }
    }
  }
  /** Feed a raw streaming delta and return all completed sentences. */
  feed(chunk) {
    if (!chunk)
      return [];
    const noFrontmatter = this.frontmatter.read(chunk);
    const noFence = noFrontmatter ? this.dropFences(noFrontmatter) : "";
    const noMath = noFence ? this.dropBlockMath(noFence) : "";
    const noTable = noMath ? this.filterTables(noMath) : "";
    if (!noTable)
      return [];
    this.rawBuffer += noTable;
    const out = [];
    this.drainRawBuffer(out, false);
    return out;
  }
  /** Flush remaining buffered text at end-of-stream and reset internal state. */
  flush() {
    let tailRaw = this.frontmatter.read("", true);
    this.frontmatter = new LeadingFrontmatter();
    if (this.hangChars) {
      if (this.fenceChar !== null)
        this.fenced += this.hangChars;
      else
        tailRaw += this.hangChars;
      this.hangChars = "";
    }
    if (this.hangDollar) {
      if (this.inMath)
        this.mathBuf += this.hangDollar;
      else
        tailRaw += this.hangDollar;
      this.hangDollar = "";
    }
    if (this.inMath) {
      tailRaw += this.mathBuf;
      this.inMath = false;
      this.mathBuf = "";
    }
    if (tailRaw) {
      const filtered = this.filterTables(tailRaw);
      if (filtered)
        this.rawBuffer += filtered;
    }
    const trailingTable = this.flushTableState();
    if (trailingTable)
      this.rawBuffer += trailingTable;
    if (this.fenceChar !== null) {
      const restored = this.fenced.replace(FENCE_LANG_PREFIX_RE, "");
      this.rawBuffer += restored;
      this.fenceChar = null;
      this.fenced = "";
    }
    const out = [];
    this.drainRawBuffer(out, true);
    this.rawBuffer = "";
    return out;
  }
};

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/asr-replacements.js
var UTF8_ENCODER = new TextEncoder();
var ASCII_WORD = /[A-Za-z0-9]/;
var escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compilePattern(heard) {
  const trimmedStr = heard.replace(/\s+/g, " ").trim();
  const chars = [...trimmedStr];
  if (chars.length === 0)
    return null;
  let body = "";
  let prev = "";
  let spaced = false;
  for (const ch of chars) {
    if (ch === " ") {
      spaced = true;
      continue;
    }
    if (prev && (spaced || ASCII_WORD.test(prev) !== ASCII_WORD.test(ch)))
      body += "\\s*";
    body += escapeRegExp(ch);
    prev = ch;
    spaced = false;
  }
  const first = chars[0];
  const last = chars[chars.length - 1];
  const requireLeftBound = ASCII_WORD.test(first);
  const tail = ASCII_WORD.test(last) ? "(?![A-Za-z0-9])" : "";
  return { pattern: `${body}${tail}`, requireLeftBound };
}
function createAsrReplacer(rules, onHit) {
  const entries = [];
  rules.forEach((rule, ruleIndex) => {
    if (!rule.to)
      return;
    for (const heard of rule.from) {
      const compiled = compilePattern(heard);
      if (!compiled)
        continue;
      const compact = heard.replace(/\s+/g, "");
      entries.push({
        pattern: compiled.pattern,
        key: compact.toLowerCase(),
        to: rule.to,
        length: [...compact].length,
        ruleIndex,
        requireLeftBound: compiled.requireLeftBound
      });
    }
  });
  if (entries.length === 0)
    return (text) => text;
  entries.sort((a, b) => b.length - a.length);
  const targets = /* @__PURE__ */ new Map();
  for (const e of entries) {
    if (!targets.has(e.key)) {
      targets.set(e.key, {
        to: e.to,
        ruleIndex: e.ruleIndex,
        requireLeftBound: e.requireLeftBound
      });
    }
  }
  const source = entries.map((e) => `(?:${e.pattern})`).join("|");
  return (text, countHit = true) => {
    if (!text)
      return text;
    const regex = new RegExp(source, "giu");
    let out = "";
    let cursor = 0;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const match = m[0];
      const offset = m.index;
      if (match.length === 0) {
        regex.lastIndex = offset + 1;
        continue;
      }
      const hit = targets.get(match.replace(/\s+/g, "").toLowerCase());
      if (!hit) {
        regex.lastIndex = offset + 1;
        continue;
      }
      if (hit.requireLeftBound && offset > 0 && ASCII_WORD.test(text[offset - 1])) {
        regex.lastIndex = offset + 1;
        continue;
      }
      out += text.slice(cursor, offset) + hit.to;
      if (onHit && countHit)
        onHit(hit.ruleIndex);
      cursor = offset + match.length;
      regex.lastIndex = cursor;
    }
    return cursor === 0 ? text : out + text.slice(cursor);
  };
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/emotion.js
var EMOTION_TAG_PATTERN = "<\\s*(break\\s+(?<ms>\\d+)\\s*ms|whisper|\\/whisper|laugh|sigh|emphasis)\\s*>";
var TAG_RE = new RegExp(EMOTION_TAG_PATTERN, "gi");
var STRIP_RE = new RegExp(EMOTION_TAG_PATTERN, "gi");
var MAX_BREAK_MS = 5e3;
var MAX_TOTAL_BREAK_MS = 1e4;
function stripEmotionTags(raw) {
  return String(raw).replace(STRIP_RE, " ");
}
function parseEmotionTags(raw) {
  const input = String(raw);
  const out = [];
  let buf = "";
  let whisper = false;
  let pendingBreakMs = 0;
  let totalBreakMs = 0;
  let sawInlineTag = false;
  const appendText = (chunk) => {
    if (chunk.length === 0)
      return;
    if (sawInlineTag && /[A-Za-z0-9]$/.test(buf) && /^[A-Za-z0-9]/.test(chunk)) {
      buf += " ";
    }
    sawInlineTag = false;
    buf += chunk;
  };
  const flush = () => {
    const text = buf.trim();
    buf = "";
    sawInlineTag = false;
    if (text.length === 0)
      return;
    out.push({ text, whisper });
  };
  let lastEnd = 0;
  for (const m of input.matchAll(TAG_RE)) {
    const idx = m.index ?? 0;
    appendText(input.slice(lastEnd, idx));
    lastEnd = idx + m[0].length;
    const tag = (m[1] ?? "").toLowerCase().trim();
    if (tag.startsWith("break")) {
      const rawMs = Number(m.groups?.ms ?? 0);
      if (!Number.isFinite(rawMs) || rawMs <= 0) {
        sawInlineTag = true;
        continue;
      }
      const remaining = Math.max(0, MAX_TOTAL_BREAK_MS - totalBreakMs);
      const ms = Math.min(rawMs, MAX_BREAK_MS, remaining);
      if (ms <= 0) {
        if (buf.trim().length > 0)
          flush();
        continue;
      }
      totalBreakMs += ms;
      if (buf.trim().length > 0) {
        flush();
      }
      const last = out[out.length - 1];
      if (last) {
        last.preBreakMs = (last.preBreakMs ?? 0) + ms;
      } else {
        pendingBreakMs += ms;
      }
    } else if (tag === "whisper") {
      flush();
      whisper = true;
    } else if (tag === "/whisper") {
      flush();
      whisper = false;
    } else {
      sawInlineTag = true;
    }
  }
  appendText(input.slice(lastEnd));
  flush();
  if (pendingBreakMs > 0) {
    const first = out[0];
    if (first) {
      first.preBreakMs = (first.preBreakMs ?? 0) + pendingBreakMs;
    }
    pendingBreakMs = 0;
  }
  if (whisper) {
    for (const seg of out)
      seg.whisper = false;
  }
  return out;
}
var ANY_EMOTION_CUE_RE = new RegExp(EMOTION_TAG_PATTERN, "i");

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
function redactBodySnippet(body, maxLength = 200) {
  const raw = coerceText(body);
  if (maxLength <= 0)
    return "";
  const preWindow = Math.max(maxLength * 4, 2048);
  return redactSecrets(raw.slice(0, preWindow)).slice(0, maxLength);
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/engine-kind.js
var LOCAL_TTS_ENGINE_KINDS = ["system", "vits-wasm", "kokoro-daemon"];
function isLocalTtsEngine(value) {
  return LOCAL_TTS_ENGINE_KINDS.includes(value);
}
function usesBilingualSample(value) {
  return value === "kokoro-daemon" || value === "openai-compat" || value === "mimo";
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/voice-catalog.js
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

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/llm-router.js
var p = (id, label, protocol, defaultBaseUrl, defaultModel, requiresKey) => ({ id, label, protocol, defaultBaseUrl, defaultModel, requiresKey });
var LLM_PRESETS = {
  deepseek: p("deepseek", "DeepSeek", "openai-compat", "https://api.deepseek.com/v1", "deepseek-chat", true),
  "dashscope-qwen": p("dashscope-qwen", "DashScope (Qwen)", "openai-compat", "https://dashscope.aliyuncs.com/compatible-mode/v1", "qwen-plus", true),
  "volcengine-doubao": p("volcengine-doubao", "Volcengine Ark (Doubao)", "openai-compat", "https://ark.cn-beijing.volces.com/api/v3", "doubao-seed-1-6-250615", true),
  "moonshot-kimi": p("moonshot-kimi", "Moonshot (Kimi)", "openai-compat", "https://api.moonshot.cn/v1", "moonshot-v1-8k", true),
  siliconflow: p("siliconflow", "SiliconFlow", "openai-compat", "https://api.siliconflow.cn/v1", "Qwen/Qwen2.5-7B-Instruct", true),
  openrouter: p("openrouter", "OpenRouter", "openai-compat", "https://openrouter.ai/api/v1", "openai/gpt-4o-mini", true),
  openai: p("openai", "OpenAI", "openai-compat", "https://api.openai.com/v1", "gpt-4o-mini", true),
  anthropic: p("anthropic", "Anthropic", "anthropic-messages", "https://api.anthropic.com/v1", "claude-sonnet-4-5", true),
  ollama: p("ollama", "Ollama (Local)", "openai-compat", "http://127.0.0.1:11434/v1", "qwen2.5:7b", false),
  lmstudio: p("lmstudio", "LM Studio (Local)", "openai-compat", "http://127.0.0.1:1234/v1", "local-model", false),
  custom: p("custom", "Custom", "openai-compat", "", "", false)
};
var MAX_ERROR_BYTES = 8 * 1024;
var MAX_FALLBACK_CONTENT_LENGTH = 1024 * 1024;
var CORRECTION_PREAMBLE_RE = /^(?:以下是|这是|已|文本)?(?:修正|纠正|更正|纠错)|^(?:here(?:'s| is) (?:the |an |a )?|i have |text after )?(?:corrected|correction)\b/i;
var CORRECTION_FILLER_WORDS = "\u5F53\u7136\u53EF\u4EE5|\u5F53\u7136|\u597D\u5427|\u597D\u7684?|\u884C\u5427|\u884C|\u662F\u7684|\u55EF|\u6536\u5230|\u660E\u767D\u4E86|\u77E5\u9053\u4E86|Thank you|Of course|Got it|OK|Okay|Sure|Certainly|Alright|Understood|Hello|Hi|Yes|Thanks";
var CORRECTION_FILLER_PREFIX_RE = new RegExp(`^(?:(?:${CORRECTION_FILLER_WORDS})(?:\\s*[,\uFF0C\u3001:\uFF1A.\u3002!\uFF01?\uFF1F)\uFF09]|\\s))+`, "i");
var CORRECTION_PURE_FILLER_RE = new RegExp(`^(?:(?:${CORRECTION_FILLER_WORDS})(?:\\s*[,\uFF0C\u3001:\uFF1A.\u3002!\uFF01?\uFF1F)\uFF09]\\s*|\\s+))*(?:${CORRECTION_FILLER_WORDS})\\s*$`, "i");
var CORRECTION_MIN_SIMILARITY = 0.45;
var SIMILARITY_MAX_CHARS = 1500;
function normalizedSimilarity(a, b) {
  const norm = (s) => Array.from(s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ""));
  const x = norm(a);
  const y = norm(b);
  const n = Math.max(x.length, y.length);
  if (n === 0 || n > SIMILARITY_MAX_CHARS)
    return 1;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[y.length] / n;
}
function correctionSystem(lang) {
  return lang === "en" ? "You are a speech-recognition corrector. Make only minimal fixes: correct typos/homophones and punctuation, preserving original meaning and style. Do not rewrite, add content, or answer questions. Output only the corrected text." : "\u4F60\u662F\u4E2D\u6587\u8BED\u97F3\u8BC6\u522B\u7EA0\u9519\u5668\u3002\u8BF7\u53EA\u505A\u6700\u5C0F\u4FEE\u6B63\uFF1A\u6539\u9519\u522B\u5B57/\u540C\u97F3\u5B57\u3001\u8865\u6807\u70B9\uFF0C\u4FDD\u6301\u539F\u610F\u4E0E\u53E3\u8BED\u98CE\u683C\uFF1B\u4E0D\u8981\u6539\u5199\u3001\u8865\u5145\u6216\u56DE\u7B54\u95EE\u9898\u3002\u53EA\u8F93\u51FA\u4FEE\u6B63\u540E\u7684\u6587\u672C\uFF0C\u4E0D\u8981\u4EFB\u4F55\u89E3\u91CA\u3002";
}
function applyCorrectionGuards(original, candidate) {
  const trimmed = String(original ?? "").trim();
  if (!trimmed)
    return original;
  const corrected = String(candidate ?? "").trim();
  if (!corrected)
    return original;
  if (corrected.length > Math.max(trimmed.length * 3, trimmed.length + 24))
    return original;
  if (normalizedSimilarity(trimmed, corrected) < CORRECTION_MIN_SIMILARITY)
    return original;
  if (CORRECTION_PREAMBLE_RE.test(corrected))
    return original;
  let noFiller = corrected;
  for (; ; ) {
    const next = noFiller.replace(CORRECTION_FILLER_PREFIX_RE, "").trimStart();
    const after = CORRECTION_PURE_FILLER_RE.test(next) ? "" : next;
    if (after === noFiller)
      break;
    noFiller = after;
  }
  if (noFiller !== corrected && (noFiller === "" || CORRECTION_PREAMBLE_RE.test(noFiller)))
    return original;
  return corrected;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/tts-engines.js
var MAX_AUDIO_BYTES = 16 * 1024 * 1024;
var MAX_MIMO_JSON_BYTES = 24 * 1024 * 1024;
var MAX_TTS_ERROR_BYTES = 8 * 1024;
var UTF8_DECODER = new TextDecoder("utf-8");
function sniffAudioMime(bytes, contentTypeHeader) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0)
    return null;
  if (bytes.byteLength >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 65 && bytes[10] === 86 && bytes[11] === 69) {
    return "audio/wav";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    return "audio/mpeg";
  }
  if (bytes.byteLength >= 2 && bytes[0] === 255) {
    const b1 = bytes[1];
    if ((b1 & 224) === 224 && (b1 & 24) !== 8 && (b1 & 6) !== 0) {
      return "audio/mpeg";
    }
  }
  if (bytes.byteLength >= 4 && bytes[0] === 79 && bytes[1] === 103 && bytes[2] === 103 && bytes[3] === 83) {
    return "audio/ogg";
  }
  if (bytes.byteLength >= 4 && bytes[0] === 102 && bytes[1] === 76 && bytes[2] === 97 && bytes[3] === 67) {
    return "audio/flac";
  }
  if (bytes.byteLength >= 4 && bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163) {
    return "audio/webm";
  }
  if (bytes.byteLength >= 8 && bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112) {
    return "audio/mp4";
  }
  if (!contentTypeHeader || typeof contentTypeHeader !== "string")
    return null;
  const mediaType = (contentTypeHeader.split(";")[0] ?? "").trim().toLowerCase();
  if (!/^audio\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(mediaType))
    return null;
  const prefix = UTF8_DECODER.decode(bytes.subarray(0, 64)).trimStart();
  if (prefix.startsWith("<") || prefix.startsWith("{") || prefix.startsWith("[")) {
    return null;
  }
  return mediaType;
}
var B64_TABLE = (() => {
  const table = new Int8Array(128).fill(-1);
  const std = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < std.length; i += 1) {
    table[std.charCodeAt(i)] = i;
  }
  table[45] = 62;
  table[95] = 63;
  return table;
})();

// src/asr-host.ts
import { join as join4 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
import { Worker } from "node:worker_threads";

// src/sense-worker.ts
import { parentPort, workerData } from "node:worker_threads";
function createSenseWorkerClient(worker) {
  let counter = 0;
  const pending = /* @__PURE__ */ new Map();
  let dead = false;
  const deathFns = /* @__PURE__ */ new Set();
  const die = () => {
    if (dead) return;
    dead = true;
    for (const fn of deathFns) {
      try {
        fn();
      } catch {
      }
    }
  };
  worker.on?.("message", (msg) => {
    const p2 = pending.get(msg?.id);
    if (!p2) return;
    pending.delete(msg.id);
    if (!msg.ok) {
      if (p2.op === "create") {
        p2.reject(new Error(msg.error ?? "sense worker create failed"));
      } else {
        p2.resolve(null);
      }
      return;
    }
    p2.resolve(p2.op === "create" ? true : msg.text ?? "");
  });
  worker.on?.("error", (e) => {
    die();
    const err = new Error("sense worker error: " + String(e?.message ?? e));
    for (const [, p2] of pending) p2.reject(err);
    pending.clear();
  });
  worker.on?.("exit", () => {
    die();
    const err = new Error("sense worker exited");
    for (const [, p2] of pending) p2.reject(err);
    pending.clear();
  });
  const request = (op, samples) => {
    if (dead) return Promise.reject(new Error("sense worker dead"));
    const id = counter++;
    return new Promise((resolve, reject) => {
      pending.set(id, { op, resolve, reject });
      const msg = { id, op };
      if (samples) msg.samples = samples;
      try {
        worker.postMessage(msg);
      } catch (e) {
        pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };
  return {
    request,
    onDeath(fn) {
      deathFns.add(fn);
    },
    terminate: async () => {
      dead = true;
      const err = new Error("sense worker terminated");
      for (const [, p2] of pending) p2.reject(err);
      pending.clear();
      try {
        await worker.terminate?.();
      } catch {
      }
    }
  };
}
function startSenseWorker(data) {
  const port = parentPort;
  if (!port) return;
  let recognizer = null;
  let sherpa = null;
  port.on("message", async (msg) => {
    try {
      if (msg.op === "create" || msg.op === "decode") {
        if (!sherpa) {
          sherpa = await import(data.sherpaModule);
        }
        if (!recognizer) {
          recognizer = sherpa.createOfflineRecognizer({
            featConfig: { sampleRate: 16e3, featureDim: 80 },
            modelConfig: {
              senseVoice: {
                model: data.modelDir + "/model.int8.onnx",
                language: data.language,
                useInverseTextNormalization: data.useITN
              },
              tokens: data.modelDir + "/tokens.txt",
              provider: "cpu",
              debug: 0
            }
          });
        }
        if (msg.op === "decode" && msg.samples) {
          const stream = recognizer.createStream();
          try {
            stream.acceptWaveform(16e3, msg.samples);
            recognizer.decode(stream);
            const text = recognizer.getResult(stream).text.trim();
            port.postMessage({ id: msg.id, ok: true, text });
          } finally {
            try {
              stream.free();
            } catch {
            }
          }
          return;
        }
        port.postMessage({ id: msg.id, ok: true, text: "" });
        return;
      }
      port.postMessage({ id: msg.id, ok: false, error: "unknown op: " + msg.op });
    } catch (e) {
      port.postMessage({ id: msg.id, ok: false, error: String(e) });
    }
  });
}
if (parentPort) {
  startSenseWorker(workerData);
}

// src/asr-child-client.ts
import { fork } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
var ASR_CHILD_DEFAULT_TIMEOUTS = {
  initMs: 3e4,
  finalMs: 2e4,
  partialMs: 4e3,
  resetMs: 1e3,
  shutdownMs: 1e3
};
var ASR_CHILD_MAX_PENDING_REQUESTS = 2;
var ASR_CHILD_MAX_QUEUED_PCM_BYTES = 8 * 1024 * 1024;
var ASR_CHILD_MAX_TEXT_BYTES = 64 * 1024;
var ASR_CHILD_MAX_MESSAGE_BYTES = 12 * 1024 * 1024;
var ASR_CHILD_MAX_SEGMENT_SAMPLES = 60 * 16e3;
var AsrChildError = class extends Error {
  code;
  exitCode;
  constructor(code, info) {
    super(code);
    this.name = "AsrChildError";
    this.code = code;
    if (info?.exitCode !== void 0) this.exitCode = info.exitCode;
  }
};
var CHILD_ENV_KEYS = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "SystemRoot",
  "SystemDrive",
  "TEMP",
  "TMP",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "ELECTRON_RUN_AS_NODE"
];
var buildChildEnv = (source) => {
  const lower = /* @__PURE__ */ new Map();
  for (const [k, v] of Object.entries(source)) {
    if (typeof v === "string") lower.set(k.toLowerCase(), v);
  }
  const out = {};
  for (const key of CHILD_ENV_KEYS) {
    const value = lower.get(key.toLowerCase());
    if (value !== void 0) out[key] = value;
  }
  const cgroup = source.DSHVM_ASR_CGROUP;
  if (cgroup !== void 0) {
    if (process.platform !== "linux") throw new Error("asr_child_error");
    out.DSHVM_ASR_CGROUP = cgroup;
  }
  return out;
};
var validTimeout = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
var isErrorCode = (value) => typeof value === "string" && /^[a-z][a-z0-9_]{1,63}$/.test(value);
var float32ToBase64 = (samples) => {
  if (samples.length === 0) return "";
  const buf = Buffer.allocUnsafe(samples.length * 4);
  for (let i = 0; i < samples.length; i++) buf.writeFloatLE(samples[i], i * 4);
  return buf.toString("base64");
};
var AsrChildClient = class {
  childPath;
  execPath;
  timeouts;
  maxPendingRequests;
  maxQueuedPcmBytes;
  maxTextBytes;
  maxMessageBytes;
  maxSegmentSamples;
  onStderrLine;
  onPendingChange;
  child = null;
  nextId = 1;
  pending = /* @__PURE__ */ new Map();
  queuedPcmBytes = 0;
  /** 每段按代际（SegmentState 对象身份）隔离；旧段边界回执不得清理新段计数。 */
  segments = /* @__PURE__ */ new Map();
  nextSegmentId = 1;
  initialized = false;
  exitedFlag = false;
  disposed = false;
  fatalCode = null;
  exitCodeValue = null;
  exitSignalValue = null;
  initPromise = null;
  shutdownPromise = null;
  disposePromise = null;
  terminationRun = null;
  stderrTail = "";
  diagnostics = [];
  constructor(options = {}) {
    this.childPath = options.childPath ?? fileURLToPath(new URL("./asr-child.mjs", import.meta.url));
    this.execPath = options.execPath;
    const t = options.timeouts ?? {};
    this.timeouts = {
      initMs: validTimeout(t.initMs, ASR_CHILD_DEFAULT_TIMEOUTS.initMs),
      finalMs: validTimeout(t.finalMs, ASR_CHILD_DEFAULT_TIMEOUTS.finalMs),
      partialMs: validTimeout(t.partialMs, ASR_CHILD_DEFAULT_TIMEOUTS.partialMs),
      resetMs: validTimeout(t.resetMs, ASR_CHILD_DEFAULT_TIMEOUTS.resetMs),
      shutdownMs: validTimeout(t.shutdownMs, ASR_CHILD_DEFAULT_TIMEOUTS.shutdownMs)
    };
    const maxPending = options.maxPendingRequests;
    this.maxPendingRequests = typeof maxPending === "number" && Number.isFinite(maxPending) && maxPending >= 1 ? Math.min(ASR_CHILD_MAX_PENDING_REQUESTS, Math.floor(maxPending)) : ASR_CHILD_MAX_PENDING_REQUESTS;
    const maxBytes = options.maxQueuedPcmBytes;
    this.maxQueuedPcmBytes = typeof maxBytes === "number" && Number.isFinite(maxBytes) && maxBytes >= 0 ? Math.floor(maxBytes) : ASR_CHILD_MAX_QUEUED_PCM_BYTES;
    const maxText = options.maxTextBytes;
    this.maxTextBytes = typeof maxText === "number" && Number.isFinite(maxText) && maxText >= 0 ? Math.floor(maxText) : ASR_CHILD_MAX_TEXT_BYTES;
    const maxMessage = options.maxMessageBytes;
    this.maxMessageBytes = typeof maxMessage === "number" && Number.isFinite(maxMessage) && maxMessage >= 1 ? Math.floor(maxMessage) : ASR_CHILD_MAX_MESSAGE_BYTES;
    const maxSegment = options.maxSegmentSamples;
    this.maxSegmentSamples = typeof maxSegment === "number" && Number.isFinite(maxSegment) && maxSegment >= 1 ? Math.floor(maxSegment) : ASR_CHILD_MAX_SEGMENT_SAMPLES;
    this.onStderrLine = options.onStderrLine;
    this.onPendingChange = options.onPendingChange;
  }
  /** 当前子进程 PID；未启动或已退出时为 undefined。 */
  get childPid() {
    return this.child?.pid ?? void 0;
  }
  get exited() {
    return this.exitedFlag;
  }
  get lastExitCode() {
    return this.exitCodeValue;
  }
  get lastExitSignal() {
    return this.exitSignalValue;
  }
  /** 少量诊断行（最多 20 行，每行截断 500 字符）；不用于错误回传。 */
  get diagnosticsLines() {
    return this.diagnostics;
  }
  /** 仅供 B1 测试/诊断：当前跟踪的段状态数量（含 closing/failed），成功后应为 0 或无残留。 */
  get trackedSegmentCount() {
    return this.segments.size;
  }
  /** 可等待的终止流程：致命错误/超时/协议错误/显式 dispose 触发，确认子进程退出后 resolve。 */
  get termination() {
    return this.terminationRun ?? Promise.resolve();
  }
  spawnChild() {
    if (this.child) return this.child;
    const child = fork(this.childPath, ["--dsh-asr-parent-watch"], {
      stdio: ["ignore", "ignore", "pipe", "ipc", "pipe"],
      execArgv: [],
      env: buildChildEnv(process.env),
      ...this.execPath ? { execPath: this.execPath } : {}
    });
    this.child = child;
    this.exitedFlag = false;
    child.stdio[4]?.on("error", () => {
    });
    child.on("message", (msg) => this.onChildMessage(child, msg));
    child.on("error", () => this.onChildError(child));
    child.on("exit", (code, signal) => this.onChildExit(child, code, signal));
    child.on("disconnect", () => this.onChildDisconnect(child));
    child.stderr?.on("data", (chunk) => this.consumeStderr(child, chunk));
    return child;
  }
  consumeStderr(me, chunk) {
    if (me !== this.child) return;
    const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
    this.stderrTail += text;
    let idx = this.stderrTail.indexOf("\n");
    while (idx >= 0) {
      const line = this.stderrTail.slice(0, idx).replace(/\r$/, "").trim();
      this.stderrTail = this.stderrTail.slice(idx + 1);
      if (line) {
        const clipped = line.slice(0, 500);
        this.diagnostics.push(clipped);
        if (this.diagnostics.length > 20) this.diagnostics.shift();
        this.onStderrLine?.(clipped);
      }
      idx = this.stderrTail.indexOf("\n");
    }
    if (this.stderrTail.length > 8192) this.stderrTail = this.stderrTail.slice(-8192);
  }
  onChildMessage(me, raw) {
    if (me !== this.child) return;
    if (!raw || typeof raw !== "object") return;
    const msg = raw;
    const id = msg.id;
    if (typeof id !== "number" || !Number.isSafeInteger(id)) return;
    const p2 = this.pending.get(id);
    if (!p2) return;
    let responseBytes;
    try {
      responseBytes = Buffer.byteLength(JSON.stringify(raw), "utf8");
    } catch {
      this.failFatal("asr_child_protocol_error");
      return;
    }
    if (responseBytes > this.maxMessageBytes) {
      this.failFatal("asr_child_protocol_error");
      return;
    }
    const ok = msg.ok;
    if (typeof ok !== "boolean") {
      this.failFatal("asr_child_protocol_error");
      return;
    }
    if (ok) {
      if (p2.op === "feed") {
        if (typeof msg.text !== "string") {
          this.failFatal("asr_child_protocol_error");
          return;
        }
        if (Buffer.byteLength(msg.text, "utf8") > this.maxTextBytes) {
          this.failFatal("asr_child_protocol_error");
          return;
        }
      }
      this.settlePending(id, p2);
      p2.onSettledOk?.();
      if (p2.op === "feed") p2.resolve(msg.text);
      else p2.resolve(void 0);
      return;
    }
    if (!isErrorCode(msg.error)) {
      this.failFatal("asr_child_protocol_error");
      return;
    }
    this.settlePending(id, p2);
    if (p2.op === "feed" && typeof p2.streamId === "string") {
      this.failStreamAndQueued(p2.streamId);
    } else {
      p2.onSettledError?.();
    }
    p2.reject(new AsrChildError(msg.error));
  }
  failStreamAndQueued(streamId) {
    const state = this.segments.get(streamId);
    if (state) {
      state.failed = true;
      state.closing = true;
    } else {
      this.segments.set(streamId, {
        id: this.nextSegmentId++,
        samples: 0,
        closing: true,
        failed: true
      });
    }
    for (const [pendingId, other] of [...this.pending]) {
      if (other.op !== "feed" || other.streamId !== streamId) continue;
      this.pending.delete(pendingId);
      clearTimeout(other.timer);
      this.queuedPcmBytes = Math.max(0, this.queuedPcmBytes - other.rawBytes);
      other.onSettledError?.();
      other.reject(new AsrChildError("asr_child_stream_failed"));
    }
    this.notifyPending();
  }
  settlePending(id, p2) {
    this.pending.delete(id);
    clearTimeout(p2.timer);
    if (p2.op === "feed") this.queuedPcmBytes = Math.max(0, this.queuedPcmBytes - p2.rawBytes);
    this.notifyPending();
  }
  rejectAll(error) {
    for (const p2 of this.pending.values()) {
      clearTimeout(p2.timer);
      p2.onSettledError?.();
      p2.reject(error);
    }
    this.pending.clear();
    this.queuedPcmBytes = 0;
    this.notifyPending();
  }
  notifyPending() {
    try {
      this.onPendingChange?.(this.pending.size);
    } catch {
    }
  }
  failFatal(code) {
    if (this.fatalCode === null) this.fatalCode = code;
    this.rejectAll(new AsrChildError(code));
    void this.startTermination();
  }
  onChildDisconnect(me) {
    if (me !== this.child || this.exitedFlag) return;
    this.failFatal("asr_child_exited");
  }
  onChildError(me) {
    if (me !== this.child) return;
    if (this.fatalCode === null) this.fatalCode = "asr_child_error";
    this.rejectAll(new AsrChildError("asr_child_error"));
    if (typeof me.pid === "number") {
      void this.startTermination();
      return;
    }
    this.child = null;
    this.exitedFlag = true;
  }
  startTermination() {
    if (this.terminationRun) return this.terminationRun;
    const run = this.terminateChild();
    this.terminationRun = run;
    run.catch(() => {
    });
    return run;
  }
  /** 有界升级终止：SIGTERM → 等待 → SIGKILL → 等待 → 确认退出。 */
  async terminateChild() {
    const child = this.child;
    if (!child || this.isGone(child)) return;
    try {
      child.kill("SIGTERM");
    } catch {
    }
    await this.waitForExit(child, this.timeouts.shutdownMs);
    if (!this.isGone(child)) {
      try {
        child.kill("SIGKILL");
      } catch {
      }
      await this.waitForExit(child, Math.max(200, Math.min(this.timeouts.shutdownMs, 1e3)));
    }
    if (!this.isGone(child)) throw new AsrChildError("asr_child_kill_failed");
  }
  onChildExit(me, code, signal) {
    this.exitCodeValue = code;
    this.exitSignalValue = signal;
    if (me !== this.child) return;
    this.child = null;
    this.exitedFlag = true;
    if (this.fatalCode === null) this.fatalCode = "asr_child_exited";
    this.rejectAll(new AsrChildError("asr_child_exited", { exitCode: code }));
  }
  sendRequest(op, payload, timeoutMs, rawBytes = 0, hooks = {}) {
    const child = this.child;
    if (!child || this.exitedFlag || this.fatalCode !== null) {
      const code = this.fatalCode ?? (this.initialized ? "asr_child_exited" : "asr_child_not_ready");
      return Promise.reject(new AsrChildError(code));
    }
    if (op !== "shutdown" && this.pending.size >= this.maxPendingRequests) {
      return Promise.reject(new AsrChildError("asr_child_busy"));
    }
    const id = this.nextId;
    const message = { id, op, ...payload };
    let encodedBytes;
    try {
      encodedBytes = Buffer.byteLength(JSON.stringify(message), "utf8");
    } catch {
      return Promise.reject(new AsrChildError("asr_child_invalid_request"));
    }
    if (encodedBytes > this.maxMessageBytes) {
      return Promise.reject(new AsrChildError("asr_child_message_limit"));
    }
    this.nextId++;
    hooks.beforeQueue?.();
    let effectiveTimeout = timeoutMs;
    const queuedAt = performance.now();
    if (op === "reset") {
      for (const pending of this.pending.values()) {
        const remaining = pending.deadline - queuedAt;
        if (remaining > 0) effectiveTimeout = Math.max(effectiveTimeout, remaining + timeoutMs);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.failFatal("asr_child_timeout");
      }, effectiveTimeout);
      const p2 = {
        resolve: (value) => resolve(value),
        reject,
        timer,
        deadline: queuedAt + effectiveTimeout,
        op,
        rawBytes,
        streamId: hooks.streamId,
        onSettledOk: hooks.onSettledOk,
        onSettledError: hooks.onSettledError
      };
      this.pending.set(id, p2);
      if (op === "feed") this.queuedPcmBytes += rawBytes;
      this.notifyPending();
      try {
        child.send(message, (err) => {
          if (err && this.pending.has(id)) this.failFatal("asr_child_send_failed");
        });
      } catch {
        if (this.pending.has(id)) this.failFatal("asr_child_send_failed");
      }
    });
  }
  /** 启动子进程（若未启动）并执行 init（校验、加载、短解码探针）；成功才 resolve。 */
  init(config) {
    if (this.disposed) return Promise.reject(new AsrChildError("asr_child_disposed"));
    if (this.initialized) return Promise.reject(new AsrChildError("asr_child_already_initialized"));
    if (this.initPromise) return this.initPromise;
    if (this.fatalCode !== null || this.exitedFlag) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? "asr_child_exited"));
    }
    const p2 = this.doInit(config);
    this.initPromise = p2;
    return p2;
  }
  async doInit(config) {
    if (!config || typeof config !== "object") throw new AsrChildError("asr_child_invalid_request");
    const payload = {
      dir: config.dir,
      encoder: config.encoder,
      decoder: config.decoder,
      joiner: config.joiner,
      tokens: config.tokens
    };
    if (typeof config.cacheDir === "string") payload.cacheDir = config.cacheDir;
    if (Array.isArray(config.managedPaths)) payload.managedPaths = config.managedPaths;
    if (typeof config.padSec === "number") payload.padSec = config.padSec;
    if (this.pending.size >= this.maxPendingRequests) throw new AsrChildError("asr_child_busy");
    this.assertMessageFits("init", payload);
    try {
      if (!this.child) this.spawnChild();
    } catch {
      throw new AsrChildError("asr_child_error");
    }
    await this.sendRequest("init", payload, this.timeouts.initMs);
    this.initialized = true;
  }
  assertMessageFits(op, payload) {
    const message = { id: this.nextId, op, ...payload };
    let encodedBytes;
    try {
      encodedBytes = Buffer.byteLength(JSON.stringify(message), "utf8");
    } catch {
      throw new AsrChildError("asr_child_invalid_request");
    }
    if (encodedBytes > this.maxMessageBytes) throw new AsrChildError("asr_child_message_limit");
  }
  /**
   * 增量 PCM（16kHz Float32 单声道）识别。final=true 时子进程补尾、inputFinished、排空并释放流。
   * 发送前检查 pending 数与排队原始 PCM 总量；超限直接拒绝，不影响已有请求。
   */
  feed(streamId, samples, options = {}) {
    if (!this.initialized) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? "asr_child_not_ready"));
    }
    if (!this.child || this.exitedFlag || this.fatalCode !== null) {
      return Promise.reject(new AsrChildError(this.fatalCode ?? "asr_child_exited"));
    }
    if (typeof streamId !== "string" || streamId.length === 0 || !(samples instanceof Float32Array)) {
      return Promise.reject(new AsrChildError("asr_child_invalid_request"));
    }
    const current = this.segments.get(streamId);
    if (current?.failed) {
      return Promise.reject(new AsrChildError("asr_child_stream_failed"));
    }
    if (this.pending.size >= this.maxPendingRequests) {
      return Promise.reject(new AsrChildError("asr_child_busy"));
    }
    const rawBytes = samples.byteLength;
    if (this.queuedPcmBytes + rawBytes > this.maxQueuedPcmBytes) {
      return Promise.reject(new AsrChildError("asr_child_pcm_limit"));
    }
    const baseSamples = current && !current.closing ? current.samples : 0;
    if (baseSamples + samples.length > this.maxSegmentSamples) {
      return Promise.reject(new AsrChildError("asr_child_segment_limit"));
    }
    const final = options.final === true;
    const payload = {
      streamId,
      samples: float32ToBase64(samples),
      final
    };
    if (typeof options.offset === "number" && Number.isFinite(options.offset)) payload.offset = options.offset;
    let segment;
    return this.sendRequest(
      "feed",
      payload,
      final ? this.timeouts.finalMs : this.timeouts.partialMs,
      rawBytes,
      {
        streamId,
        beforeQueue: () => {
          let state = this.segments.get(streamId);
          if (!state || state.closing) {
            state = { id: this.nextSegmentId++, samples: 0, closing: false, failed: false };
            this.segments.set(streamId, state);
          }
          state.samples += samples.length;
          if (final) state.closing = true;
          segment = state;
        },
        onSettledOk: () => {
          if (final && segment && this.segments.get(streamId) === segment) this.segments.delete(streamId);
        },
        onSettledError: () => {
          if (segment && this.segments.get(streamId) === segment) {
            segment.failed = true;
            segment.closing = true;
          }
        }
      }
    );
  }
  /** 释放指定流（无 streamId 释放全部）；子进程幂等回 ok。未启动/已退出时直接 resolve。 */
  reset(streamId) {
    if (!this.child || this.exitedFlag || this.fatalCode !== null) return Promise.resolve();
    const payload = {};
    if (typeof streamId === "string") payload.streamId = streamId;
    let capturedSingle;
    let capturedMany = [];
    const p2 = this.sendRequest("reset", payload, this.timeouts.resetMs, 0, {
      // 边界请求真正入队时捕获当次要关闭的段；成功回执只删除仍为当前对象的旧段。
      beforeQueue: () => {
        if (typeof streamId === "string") {
          const current = this.segments.get(streamId);
          if (current) {
            capturedSingle = current;
            if (!current.failed) current.closing = true;
          }
        } else {
          capturedMany = [...this.segments.entries()];
          for (const [, current] of capturedMany) {
            if (!current.failed) current.closing = true;
          }
        }
      }
    });
    return p2.then(() => {
      if (typeof streamId === "string") {
        if (capturedSingle && this.segments.get(streamId) === capturedSingle) this.segments.delete(streamId);
      } else {
        for (const [sid, state] of capturedMany) {
          if (this.segments.get(sid) === state) this.segments.delete(sid);
        }
      }
    });
  }
  /** 请求子进程释放资源并退出；不负责等待进程真正退出（dispose 负责）。 */
  shutdown() {
    if (this.shutdownPromise) return this.shutdownPromise;
    if (!this.child || this.exitedFlag || this.fatalCode !== null) return Promise.resolve();
    const p2 = this.sendRequest("shutdown", {}, this.timeouts.shutdownMs).then(() => {
      this.initialized = false;
    });
    this.shutdownPromise = p2;
    return p2;
  }
  /** 优雅 shutdown → 有限等待 → SIGTERM → 有限等待 → SIGKILL → 确认退出；全程有界。 */
  dispose() {
    if (this.disposePromise) return this.disposePromise;
    this.disposed = true;
    const p2 = (async () => {
      const child = this.child;
      if (!child || this.exitedFlag) return;
      let graceful = false;
      try {
        await this.shutdown();
        graceful = true;
      } catch {
      }
      if (graceful) await this.waitForExit(child, this.timeouts.shutdownMs);
      if (!this.isGone(child)) {
        await this.startTermination();
      } else if (this.terminationRun) {
        await this.terminationRun;
      }
    })();
    this.disposePromise = p2;
    return p2;
  }
  isGone(child) {
    return this.exitedFlag || child.exitCode !== null || child.signalCode !== null;
  }
  waitForExit(child, ms) {
    if (this.isGone(child)) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        child.off("exit", finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      child.once("exit", finish);
    });
  }
};
var createAsrChildClient = (options = {}) => new AsrChildClient(options);

// src/asr-host.ts
import sherpa_onnx from "sherpa-onnx";

// src/model-integrity.ts
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { join } from "node:path";
var verifiedCache = /* @__PURE__ */ new Map();
var cacheKey = (st) => `${st.size}:${st.ino}:${st.ctimeMs}`;
async function sha256OfFile(path) {
  const hash = createHash("sha256");
  const { createReadStream } = await import("node:fs");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (c) => hash.update(c));
    stream.on("error", reject);
    stream.on("end", () => resolve());
  });
  return hash.digest("hex");
}
function rememberFile(path, st, expected) {
  verifiedCache.set(path, `${cacheKey(st)}:${expected}`);
}
async function verifyFile(path, st, expected) {
  if (verifiedCache.get(path) === `${cacheKey(st)}:${expected}`) return true;
  if (await sha256OfFile(path).catch(() => "") !== expected) return false;
  rememberFile(path, st, expected);
  return true;
}
function localModelStatus(dir, specs) {
  let signature = "";
  let valid;
  let checking;
  const read = (name2) => {
    try {
      const st = statSync(join(dir, name2));
      return st.isFile() ? st : void 0;
    } catch {
      return void 0;
    }
  };
  return (canScan = true) => {
    const stats = specs.map((f) => read(f.file));
    const files = specs.map(({ file: name2 }, i) => ({ name: name2, exists: !!stats[i], size: stats[i]?.size ?? 0 }));
    const key = stats.map((st) => st ? cacheKey(st) : "-").join("/");
    if (signature !== key) {
      signature = key;
      valid = checking = void 0;
    }
    const complete = files.every((f) => f.size > 0);
    if (!complete) {
      checking = void 0;
      return { files, ready: false, loading: false };
    }
    if (canScan && !checking && valid === void 0) {
      const check = (async () => {
        for (const [i, spec] of specs.entries()) {
          const st = stats[i];
          if (!st || !await verifyFile(join(dir, spec.file), st, spec.sha256)) return false;
        }
        return true;
      })();
      checking = check;
      void check.then((ok) => {
        if (checking !== check) return;
        valid = ok;
        checking = void 0;
      });
    }
    return { files, ready: valid === true, loading: !!checking };
  };
}

// src/models.ts
import { createWriteStream } from "node:fs";
import { mkdir, rename as rename2, stat as stat2, unlink as unlink2 } from "node:fs/promises";
import { join as join3 } from "node:path";

// scripts/model-tree.mjs
import { randomUUID } from "node:crypto";
import { readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join as join2 } from "node:path";
var KOKORO_TREE = {
  subdir: "espeak-ng-data",
  sentinel: "espeak-ng-data/phontab",
  minFiles: 355,
  requiredFiles: ["phonindex", "phondata", "intonations"].map((name2) => "espeak-ng-data/" + name2)
};

// src/models.ts
var HOST_PRIMARY = "https://huggingface.co";
var HOST_FALLBACK = "https://hf-mirror.com";
var ALLOWED_MODEL_HOSTNAMES = ["huggingface.co", "hf.co", "hf-mirror.com"];
function validateModelHost(raw, allowCustomHost) {
  if (!raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const hostname = u.hostname.toLowerCase();
  if (!ALLOWED_MODEL_HOSTNAMES.includes(hostname) && !allowCustomHost) {
    return null;
  }
  return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}`;
}
function redirectHostAllowed(finalUrl, allowCustomHost) {
  try {
    const u = new URL(finalUrl);
    if (u.protocol !== "https:") return false;
    const hostname = u.hostname.toLowerCase();
    if (allowCustomHost) return true;
    return hostname === "huggingface.co" || hostname.endsWith(".huggingface.co") || hostname === "hf.co" || hostname.endsWith(".hf.co") || hostname === "hf-mirror.com" || hostname.endsWith(".hf-mirror.com");
  } catch {
    return false;
  }
}
var MODEL_FETCH_HEADERS_TIMEOUT_MS = 6e4;
var MODEL_BODY_IDLE_TIMEOUT_MS = 12e4;
function makeIdleWatch(ac, ms) {
  let t;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(t);
    t = void 0;
  };
  const kick = () => {
    if (stopped) return;
    clearTimeout(t);
    t = setTimeout(() => ac.abort(new Error("model download idle timeout")), ms);
  };
  return { kick, stop };
}
async function fetchWithHeadersTimeout(url, init, ac = new AbortController()) {
  const timer = setTimeout(() => ac.abort(new Error("model fetch headers timeout")), MODEL_FETCH_HEADERS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(timer);
  }
}
async function ensureModelFile(opts) {
  const { repoDir, spec, primaryHost, broadcast } = opts;
  const localPath = join3(repoDir, spec.file);
  const partPath = `${localPath}.part`;
  const existing = await stat2(localPath).catch(() => null);
  if (existing?.isFile()) {
    if (await verifyFile(localPath, existing, spec.sha256)) return true;
    await unlink2(localPath).catch(() => void 0);
  }
  await mkdir(join3(repoDir, spec.file.includes("/") ? spec.file.slice(0, spec.file.lastIndexOf("/")) : ""), {
    recursive: true
  }).catch(() => void 0);
  const hosts = [...new Set([primaryHost, HOST_PRIMARY, HOST_FALLBACK].filter(Boolean))];
  let lastError = "no upstream reachable";
  for (const host of hosts) {
    if (opts.signal?.aborted) break;
    try {
      const done = await downloadVerified({ ...opts, host, partPath, localPath });
      if (done) return true;
    } catch (e) {
      lastError = String(e);
    }
  }
  if (opts.signal?.aborted) return false;
  if (lastError) console.warn(`[dsh-voice-mode] model download failed: ${spec.file}: ${lastError}`);
  broadcast("asr-error", { file: spec.file, reason: "checksum_or_download_failed" });
  return false;
}
async function downloadVerified(opts) {
  const { repo, spec, host, allowCustomHost, partPath, localPath, broadcast } = opts;
  const ac = new AbortController();
  const onAbort = () => ac.abort(opts.signal?.reason);
  if (opts.signal?.aborted) onAbort();
  else opts.signal?.addEventListener("abort", onAbort, { once: true });
  const idle = makeIdleWatch(ac, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS);
  try {
    return await downloadBody();
  } finally {
    idle.stop();
    opts.signal?.removeEventListener("abort", onAbort);
  }
  async function downloadBody() {
    const url = `${host}/${repo}/resolve/${spec.revision ?? "main"}/${spec.file}`;
    const partSt = await stat2(partPath).catch(() => null);
    const resumeFrom = partSt?.isFile() ? partSt.size : 0;
    const headers = { "user-agent": "dsh-voice-mode" };
    if (resumeFrom > 0) headers.range = `bytes=${resumeFrom}-`;
    const res = await fetchWithHeadersTimeout(url, { headers, redirect: "follow" }, ac);
    idle.kick();
    if (!redirectHostAllowed(res.url, allowCustomHost)) {
      await res.body?.cancel().catch(() => void 0);
      return false;
    }
    if (res.status === 416) {
      await res.body?.cancel().catch(() => void 0);
      if (await sha256OfFile(partPath).catch(() => "") === spec.sha256) {
        await rename2(partPath, localPath);
        return true;
      }
      await unlink2(partPath).catch(() => void 0);
      return false;
    }
    if (res.status !== 200 && res.status !== 206) {
      await res.body?.cancel().catch(() => void 0);
      return false;
    }
    const resume = res.status === 206 ? resumeFrom : 0;
    const total = Number(res.headers.get("content-length") ?? 0) + resume;
    const src = res.body;
    if (!src) return false;
    const sink = createWriteStream(partPath, resume > 0 ? { flags: "a" } : {});
    const reader = src.getReader();
    let received = resume;
    await new Promise((resolve, reject) => {
      let failed = false;
      let wakeDrain = null;
      sink.on("error", (e) => {
        if (failed) return;
        failed = true;
        ac.abort(e);
        wakeDrain?.();
        wakeDrain = null;
        void reader.cancel(e).catch(() => void 0);
        reject(e);
      });
      sink.on("finish", () => resolve());
      void (async () => {
        try {
          for (; ; ) {
            if (failed) return;
            const { done, value } = await reader.read();
            if (done || failed) break;
            idle.kick();
            received += value.byteLength;
            if (!sink.write(value)) {
              await new Promise((r) => {
                if (failed) {
                  r();
                  return;
                }
                wakeDrain = r;
                sink.once("drain", () => {
                  wakeDrain = null;
                  r();
                });
              });
              if (failed) return;
              idle.kick();
            }
            if (total > 0) {
              broadcast("asr-progress", {
                file: spec.file,
                percent: Math.min(100, Math.round(received / total * 100))
              });
            }
          }
          if (!failed) sink.end();
        } catch (e) {
          if (!failed) {
            failed = true;
            sink.destroy(e);
            void reader.cancel(e).catch(() => void 0);
            reject(e);
          }
        }
      })();
    });
    idle.stop();
    const actual = await sha256OfFile(partPath).catch(() => "");
    if (actual !== spec.sha256) {
      await unlink2(partPath).catch(() => void 0);
      return false;
    }
    await rename2(partPath, localPath);
    const st = await stat2(localPath).catch(() => null);
    if (st) rememberFile(localPath, st, spec.sha256);
    return true;
  }
}

// src/asr-host.ts
var { createOnlineRecognizer, createVad } = sherpa_onnx;
var MODEL_REPO = "csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30";
var MODEL_FILES = [
  { file: "encoder.int8.onnx", sha256: "5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f" },
  { file: "decoder.onnx", sha256: "06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e" },
  { file: "joiner.int8.onnx", sha256: "b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b" },
  { file: "tokens.txt", sha256: "6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652" }
];
var EN_MODEL_REPO = "csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06";
var EN_MODEL_REVISION = "572aaf4e2e0c603c3fc2a574d096e755a178faa1";
var EN_MODEL_FILES = [
  { file: "encoder.onnx", revision: EN_MODEL_REVISION, sha256: "d4881c57449d581e0770fd53fa66c2fdc6cd167d92ece7c715e603defc96d9d4" },
  { file: "decoder.onnx", revision: EN_MODEL_REVISION, sha256: "455ba38466fce8d5a57e7db68a323b684079ca4d9e1dd93a740d9b2429aae3b1" },
  { file: "joiner.onnx", revision: EN_MODEL_REVISION, sha256: "d406f616736350e2a7df3e39398b78eb2fc1a2ca6973a19d3853fa3227e25b52" },
  { file: "tokens.txt", revision: EN_MODEL_REVISION, sha256: "396dbeb5f4858875690716084f54e90d339679d0ba3e6b5b584f3d7589254d2d" }
];
var STREAMING_MODELS = {
  zh: {
    repo: MODEL_REPO,
    files: MODEL_FILES,
    encoder: "encoder.int8.onnx",
    decoder: "decoder.onnx",
    joiner: "joiner.int8.onnx",
    tokens: "tokens.txt",
    finalizePadSec: 0.5
  },
  en: {
    repo: EN_MODEL_REPO,
    files: EN_MODEL_FILES,
    encoder: "encoder.onnx",
    decoder: "decoder.onnx",
    joiner: "joiner.onnx",
    tokens: "tokens.txt",
    finalizePadSec: 1.5
  }
};
function resolveStreamingAsrModel(raw) {
  return raw === "en" ? "en" : "zh";
}
var VAD_REPO = "csukuangfj/vad";
var VAD_FILES = [
  { file: "silero_vad.onnx", sha256: "a35ebf52fd3ce5f1469b2a36158dba761bc47b973ea3382b3186ca15b1f5af28" }
];
var SENSE_REPO = "csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17";
var SENSE_FILES = [
  { file: "model.int8.onnx", sha256: "c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51" },
  { file: "tokens.txt", sha256: "f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc" }
];
var DECODE_YIELD_EVERY = 8;
var yieldToLoop = () => new Promise((resolve) => setImmediate(resolve));
function pcmToSamples(buf) {
  if (buf.length % 4 !== 0) return null;
  const len = buf.length / 4;
  const out = new Float32Array(len);
  if (buf.byteOffset % 4 === 0) {
    out.set(new Float32Array(buf.buffer, buf.byteOffset, len));
  } else {
    const aligned = Buffer.from(buf);
    out.set(new Float32Array(aligned.buffer, aligned.byteOffset, len));
  }
  let bad = 0;
  for (let i = 0; i < out.length; i++) {
    if (!Number.isFinite(out[i])) {
      out[i] = 0;
      bad++;
    }
  }
  if (bad > 0) console.warn(`[dsh-voice-mode] pcm contained ${bad} non-finite sample(s); coerced to 0`);
  return out;
}
var MAX_ASR_BYTES = 4 * 1024 * 1024;
var SEGMENT_IDLE_MS = 9e4;
var VAD_CONTINUE_RMS = 0.02;
var CONFIRM_CONJUNCTION_MS = 800;
var CONFIRM_LONG_SENTENCE_MS = 350;
var CONFIRM_LONG_SENTENCE_S = 8;
var CONFIRM_MIN_MS = 200;
var CONJUNCTION_TAIL = /(然后|还有|以及|并且|而且|此外|再说|接着|然后呢|比方说|比如说|比如|例如|等等|或者|或是|还有呢)$/;
var EN_CONJUNCTION_TAIL = /\b(?:and|but|or|so|because|then|also|plus)$/i;
function endpointConfirmMs(text, spokenMs, english = false) {
  const tail = text.trimEnd();
  if (CONJUNCTION_TAIL.test(tail)) return CONFIRM_CONJUNCTION_MS;
  if (english && EN_CONJUNCTION_TAIL.test(tail.replace(/[.,!?;:]+$/, ""))) return CONFIRM_CONJUNCTION_MS;
  if (spokenMs > CONFIRM_LONG_SENTENCE_S * 1e3) return CONFIRM_LONG_SENTENCE_MS;
  return CONFIRM_MIN_MS;
}
function rmsOf(samples) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}
function createAsrRuntime(options) {
  const { cacheDir, modelHost, streamingAsrModel, broadcast, senseVoice, silenceMs, senseITN, allowCustomHost, bargeInMode } = options;
  let lastProgress = null;
  const localBroadcast = (event, payload) => {
    if (event === "asr-progress") lastProgress = payload;
    broadcast(event, payload);
  };
  const vadDir = join4(cacheDir, VAD_REPO);
  const senseDir = join4(cacheDir, SENSE_REPO);
  const normalizedModelHost = () => validateModelHost(modelHost(), allowCustomHost) ?? HOST_PRIMARY;
  const desiredStreamingModel = () => resolveStreamingAsrModel(streamingAsrModel?.() ?? "zh");
  const modelDir = (spec) => join4(cacheDir, spec.repo);
  const freeSegment = (s) => {
    if (s.freed) return;
    s.freed = true;
    try {
      s.vad?.free?.();
    } catch {
    }
    if (s.sourceKind === "custom") {
      scheduleCustomStreamReset(s.customInstance, s.streamId);
      s.streamId = null;
      if (s.customInstance) {
        const inst = s.customInstance;
        s.customInstance = null;
        releaseCustomInstance(inst);
      }
    } else if (s.stream) {
      try {
        s.stream.free();
      } catch {
      }
    }
  };
  const dlAbort = new AbortController();
  const segChains = /* @__PURE__ */ new Map();
  const withSegLock = async (key, fn) => {
    const prev = segChains.get(key) ?? Promise.resolve();
    let release;
    const next = new Promise((r) => {
      release = r;
    });
    const tail = prev.then(() => next);
    segChains.set(key, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (segChains.get(key) === tail) segChains.delete(key);
    }
  };
  const segments = /* @__PURE__ */ new Map();
  const finalized = /* @__PURE__ */ new Map();
  const finalizing = /* @__PURE__ */ new Map();
  const finalizingSegments = /* @__PURE__ */ new Map();
  const cacheFinal = (sessionId, epoch, result) => {
    const fm = finalized.get(sessionId)?.results ?? /* @__PURE__ */ new Map();
    fm.set(epoch, result);
    finalized.set(sessionId, { results: fm, updated: Date.now() });
    if (fm.size > 32) {
      const busy = finalizing.get(sessionId);
      for (const [k] of fm) {
        if (busy?.has(k)) continue;
        fm.delete(k);
        break;
      }
    }
  };
  const resetGen = /* @__PURE__ */ new Map();
  const customSnapshot = options.customStreamingAsr ?? { kind: "unconfigured" };
  const customInstances = /* @__PURE__ */ new Set();
  let customCurrent = null;
  let customCandidate = null;
  const customWaiters = /* @__PURE__ */ new Map();
  let customState = customSnapshot.kind === "unconfigured" ? "off" : "idle";
  let customReason = null;
  let customAutoRetry = true;
  let customGeneration = 0;
  let customDisposed = false;
  let customStreamSeq = 0;
  let currentSource = null;
  const customChildOptions = options.customAsrChildOptions ?? {};
  const customManagedPaths = () => [
    join4(cacheDir, MODEL_REPO),
    join4(cacheDir, EN_MODEL_REPO),
    join4(cacheDir, VAD_REPO),
    join4(cacheDir, SENSE_REPO),
    ...(options.extraManagedPaths ?? []).filter((p2) => typeof p2 === "string" && p2.length > 0)
  ];
  const errorCodeOf = (e) => {
    if (e instanceof AsrChildError) return e.code;
    if (e && typeof e === "object") {
      const code = e.code;
      if (typeof code === "string") return code;
    }
    return "asr_child_error";
  };
  const CUSTOM_FATAL_CHILD_CODES = /* @__PURE__ */ new Set([
    "asr_child_exited",
    "asr_child_error",
    "asr_child_timeout",
    "asr_child_protocol_error",
    "asr_child_send_failed",
    "asr_child_kill_failed",
    "asr_child_disposed"
  ]);
  const classifyInitFailure = (e) => {
    const code = errorCodeOf(e);
    switch (code) {
      case "local_model_path_invalid":
        return { reason: "custom_model_path_invalid", transient: false };
      case "local_model_file_missing":
        return { reason: "custom_model_missing", transient: false };
      case "local_model_file_changed":
        return { reason: "custom_model_changed", transient: false };
      case "local_model_overlap":
        return { reason: "custom_model_overlap", transient: false };
      case "local_model_too_large":
        return { reason: "custom_model_too_large", transient: false };
      case "local_model_invalid_onnx":
        return { reason: "custom_model_invalid_onnx", transient: false };
      case "local_model_external_data":
        return { reason: "custom_model_external_data", transient: false };
      case "local_model_metadata_invalid":
        return { reason: "custom_model_metadata_invalid", transient: false };
      case "local_model_unsupported":
        return { reason: "custom_model_unsupported", transient: false };
      case "local_model_config_invalid":
        return { reason: "custom_config_invalid", transient: false };
      case "local_model_init_failed":
        return { reason: "custom_model_init_failed", transient: false };
      case "asr_child_timeout":
        return { reason: "custom_child_timeout", transient: true };
      case "asr_child_exited":
      case "asr_child_disposed":
        return { reason: "custom_child_exited", transient: true };
      case "asr_child_protocol_error":
        return { reason: "custom_child_protocol_error", transient: true };
      case "asr_child_error":
        return { reason: "custom_child_start_failed", transient: true };
      default:
        return { reason: "custom_model_init_failed", transient: false };
    }
  };
  const classifyFeedFailure = (e) => {
    const code = errorCodeOf(e);
    if (code === "asr_child_timeout") {
      return {
        failure: { errorCode: "asr_custom_segment_lost", status: 504 },
        fatal: true,
        reason: "custom_child_timeout"
      };
    }
    if (CUSTOM_FATAL_CHILD_CODES.has(code)) {
      return {
        failure: { errorCode: "asr_custom_segment_lost", status: 503 },
        fatal: true,
        reason: code === "asr_child_exited" || code === "asr_child_disposed" ? "custom_child_exited" : "custom_child_lost"
      };
    }
    return {
      failure: { errorCode: "asr_custom_segment_lost", status: 503 },
      fatal: false,
      reason: "custom_segment_lost"
    };
  };
  const maybeDisposeCustomInstance = (inst) => {
    if (customDisposed) return;
    if (inst === customCurrent) return;
    if (inst.refs > 0 || inst.disposing) return;
    inst.disposing = true;
    inst.pendingResets.clear();
    customInstances.delete(inst);
    void inst.client.dispose().catch(() => void 0);
  };
  const retainCustomInstance = (inst) => {
    inst.refs++;
  };
  const releaseCustomInstance = (inst) => {
    inst.refs = Math.max(0, inst.refs - 1);
    maybeDisposeCustomInstance(inst);
  };
  const markCustomInstanceDead = (inst, reason) => {
    if (inst.dead) return;
    inst.dead = true;
    inst.pendingResets.clear();
    if (customCurrent === inst) {
      customCurrent = null;
      if (!customDisposed) {
        customState = "failed";
        customReason = reason;
        customAutoRetry = true;
      }
    }
    maybeDisposeCustomInstance(inst);
  };
  const customInstanceAlive = (inst) => {
    if (inst.dead || inst.disposing) return false;
    if (inst.client.exited) {
      markCustomInstanceDead(inst, "custom_child_exited");
      return false;
    }
    return true;
  };
  const drainCustomStreamResets = (inst) => {
    if (inst.resetDraining) return;
    if (customDisposed || inst.dead || inst.disposing) {
      inst.pendingResets.clear();
      return;
    }
    if (inst.pendingResets.size === 0) return;
    inst.resetDraining = true;
    inst.resetWake = false;
    void (async () => {
      try {
        while (inst.pendingResets.size > 0 && !customDisposed && !inst.dead && !inst.disposing) {
          const streamId = inst.pendingResets.values().next().value;
          if (streamId === void 0) break;
          try {
            await inst.client.reset(streamId);
            inst.pendingResets.delete(streamId);
          } catch (e) {
            const code = errorCodeOf(e);
            if (code === "asr_child_busy") {
              return;
            }
            if (CUSTOM_FATAL_CHILD_CODES.has(code) || inst.client.exited) {
              inst.pendingResets.clear();
              return;
            }
            inst.pendingResets.delete(streamId);
          }
        }
      } finally {
        inst.resetDraining = false;
        if (inst.resetWake) {
          inst.resetWake = false;
          if (inst.pendingResets.size > 0 && !customDisposed && !inst.dead && !inst.disposing) {
            queueMicrotask(() => drainCustomStreamResets(inst));
          }
        }
      }
    })();
  };
  const scheduleCustomStreamReset = (inst, streamId) => {
    if (!inst || !streamId || customDisposed) return;
    if (inst.dead || inst.disposing) return;
    inst.pendingResets.add(streamId);
    drainCustomStreamResets(inst);
  };
  const startCustomCandidate = () => {
    if (customCandidate) return customCandidate;
    if (customDisposed) return Promise.resolve(null);
    if (customSnapshot.kind === "invalid") {
      customState = "failed";
      customReason = "custom_config_invalid";
      customAutoRetry = false;
      return Promise.resolve(null);
    }
    if (customSnapshot.kind !== "configured") return Promise.resolve(null);
    const config = customSnapshot.config;
    customState = "loading";
    customReason = null;
    const run = (async () => {
      const gen = ++customGeneration;
      let inst = null;
      const client = createAsrChildClient({
        ...customChildOptions,
        onPendingChange: (pending) => {
          customChildOptions.onPendingChange?.(pending);
          if (inst) {
            inst.resetWake = true;
            drainCustomStreamResets(inst);
          }
        }
      });
      inst = {
        generation: gen,
        client,
        refs: 0,
        dead: false,
        disposing: false,
        pendingResets: /* @__PURE__ */ new Set(),
        resetDraining: false,
        resetWake: false
      };
      const created = inst;
      customInstances.add(created);
      try {
        await client.init({
          dir: config.dir,
          encoder: config.encoder,
          decoder: config.decoder,
          joiner: config.joiner,
          tokens: config.tokens,
          cacheDir,
          managedPaths: customManagedPaths(),
          // 自定义 zh 的尾垫与当前内置 zh 一致（0.5s）。
          padSec: STREAMING_MODELS.zh.finalizePadSec
        });
        if (customDisposed) {
          created.dead = true;
          created.pendingResets.clear();
          void client.dispose().catch(() => void 0);
          return null;
        }
        if (client.exited) throw new AsrChildError("asr_child_exited");
        const old = customCurrent;
        customCurrent = created;
        customState = "ready";
        customReason = null;
        customAutoRetry = true;
        customWaiters.clear();
        if (old && old !== created) maybeDisposeCustomInstance(old);
        return created;
      } catch (e) {
        created.dead = true;
        created.pendingResets.clear();
        const info = classifyInitFailure(e);
        const demoted = customCurrent;
        if (demoted) customCurrent = null;
        if (!customDisposed) {
          customState = "failed";
          customReason = info.reason;
          customAutoRetry = info.transient;
        }
        if (demoted) maybeDisposeCustomInstance(demoted);
        for (const waiter of customWaiters.values()) {
          if (customDisposed) continue;
          if ((resetGen.get(waiter.sessionId) ?? 0) !== waiter.gen) continue;
          if (finalized.get(waiter.sessionId)?.results.get(waiter.epoch) !== void 0) continue;
          if (finalizing.get(waiter.sessionId)?.has(waiter.epoch)) continue;
          if (segments.get(waiter.sessionId)?.has(waiter.epoch)) continue;
          if (finalizingSegments.get(waiter.sessionId)?.has(waiter.epoch)) continue;
          cacheFinal(waiter.sessionId, waiter.epoch, {
            text: "",
            model: "zh",
            failure: { errorCode: "asr_custom_unavailable", status: 503 }
          });
        }
        customWaiters.clear();
        customInstances.delete(created);
        void client.dispose().catch(() => void 0);
        return null;
      }
    })();
    customCandidate = run;
    run.finally(() => {
      if (customCandidate === run) customCandidate = null;
    }).catch(() => void 0);
    return run;
  };
  const acquireCustomSource = async (finalRequest, waiter) => {
    if (customCurrent) {
      if (customInstanceAlive(customCurrent)) {
        const inst2 = customCurrent;
        retainCustomInstance(inst2);
        return { kind: "custom", instance: inst2, release: () => releaseCustomInstance(inst2) };
      }
    }
    if (customDisposed) return { kind: "loading" };
    if (customSnapshot.kind === "invalid") {
      customState = "failed";
      customReason = "custom_config_invalid";
      customAutoRetry = false;
      return { kind: "unavailable", reason: "custom_config_invalid" };
    }
    if (customSnapshot.kind !== "configured") return { kind: "unavailable", reason: "custom_config_invalid" };
    if (customState === "failed" && !customAutoRetry) {
      return { kind: "unavailable", reason: customReason ?? "custom_model_init_failed" };
    }
    const candidate = customCandidate ?? startCustomCandidate();
    if (!finalRequest) {
      if (waiter) customWaiters.set(`${waiter.sessionId}\0${waiter.epoch}`, waiter);
      return { kind: "loading" };
    }
    const inst = await candidate;
    if (customDisposed) return { kind: "loading" };
    if (inst && customInstanceAlive(inst)) {
      retainCustomInstance(inst);
      return { kind: "custom", instance: inst, release: () => releaseCustomInstance(inst) };
    }
    return { kind: "unavailable", reason: customReason ?? "custom_model_init_failed" };
  };
  let recognizer = null;
  let recognizerDisposed = false;
  let recognizerModel = null;
  let recognizerRefs = 0;
  let recognizerChain = Promise.resolve();
  const readyModels = /* @__PURE__ */ new Set();
  const failUntil = /* @__PURE__ */ new Map();
  let modelLoadChain = Promise.resolve();
  const ensureInFlight = /* @__PURE__ */ new Map();
  const ensureModels = (model) => {
    const inflight = ensureInFlight.get(model);
    if (inflight) return inflight;
    const run = modelLoadChain.then(async () => {
      if (readyModels.has(model)) return true;
      if (Date.now() < (failUntil.get(model) ?? 0)) return false;
      const spec = STREAMING_MODELS[model];
      const specDir = modelDir(spec);
      for (const f of spec.files) {
        if (!await ensureModelFile({ repo: spec.repo, repoDir: specDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
          failUntil.set(model, Date.now() + 6e4);
          broadcast("asr-error", { file: f.file });
          return false;
        }
      }
      readyModels.add(model);
      broadcast("asr-ready", { model });
      return true;
    });
    modelLoadChain = run.then(() => void 0, () => void 0);
    const result = run.finally(() => {
      lastProgress = null;
    });
    ensureInFlight.set(model, result);
    const clear = () => {
      if (ensureInFlight.get(model) === result) ensureInFlight.delete(model);
    };
    result.then(clear, clear);
    return result;
  };
  const modelFilesPresent = (model) => {
    const spec = STREAMING_MODELS[model];
    const dir = modelDir(spec);
    return spec.files.every((f) => {
      try {
        const st = statSync2(join4(dir, f.file));
        return st.isFile() && st.size > 0;
      } catch {
        return false;
      }
    });
  };
  const getRecognizer = (target) => {
    const run = recognizerChain.then(async () => {
      if (recognizerDisposed) return null;
      const wanted = target;
      if (wanted === "zh" && customSnapshot.kind !== "unconfigured") return null;
      if (recognizer && recognizerModel === wanted) {
        recognizerRefs++;
        return recognizer;
      }
      if (recognizer && (recognizerRefs > 0 || segments.size > 0)) {
        recognizerRefs++;
        return recognizer;
      }
      const old = recognizer;
      const alreadyReady = readyModels.has(wanted);
      if (old && !alreadyReady && !modelFilesPresent(wanted)) {
        void ensureModels(wanted).catch(() => void 0);
        recognizerRefs++;
        return old;
      }
      if (!alreadyReady && !await ensureModels(wanted)) {
        if (recognizerDisposed) return null;
        if (old) {
          recognizerRefs++;
          return old;
        }
        return null;
      }
      if (recognizerDisposed) return null;
      const spec = STREAMING_MODELS[wanted];
      const dir = modelDir(spec);
      const created = createOnlineRecognizer({
        modelConfig: {
          transducer: {
            encoder: join4(dir, spec.encoder),
            decoder: join4(dir, spec.decoder),
            joiner: join4(dir, spec.joiner)
          },
          tokens: join4(dir, spec.tokens),
          numThreads: 4,
          provider: "cpu",
          debug: 0
        }
      });
      if (old) {
        try {
          old.free();
        } catch {
        }
        recognizer = null;
        recognizerModel = null;
      }
      recognizer = created;
      recognizerModel = wanted;
      recognizerRefs++;
      return created;
    });
    recognizerChain = run.then(() => void 0, () => void 0);
    return run;
  };
  const releaseRecognizer = () => {
    if (recognizerRefs > 0) recognizerRefs--;
  };
  const acquireRecognitionSource = async (finalRequest, waiter) => {
    if (recognizerDisposed) return { kind: "loading" };
    const wanted = desiredStreamingModel();
    const customTarget = wanted === "zh" && customSnapshot.kind !== "unconfigured";
    if (!customTarget) {
      const rec = await getRecognizer(wanted);
      if (!rec) {
        if (recognizerDisposed) return { kind: "loading" };
        return { kind: "loading" };
      }
      currentSource = "builtin";
      return { kind: "builtin", rec, release: releaseRecognizer };
    }
    const acquired = await acquireCustomSource(finalRequest, waiter);
    if (acquired.kind === "loading") return acquired;
    if (acquired.kind === "unavailable") return acquired;
    currentSource = "custom";
    return acquired;
  };
  let vadModelReady = false;
  let vadLoading = null;
  let vadFailAt = 0;
  const ensureVadModel = async () => {
    if (vadModelReady) return join4(vadDir, VAD_FILES[0].file);
    if (Date.now() < vadFailAt) return null;
    if (!vadLoading) {
      vadLoading = (async () => {
        for (const f of VAD_FILES) {
          if (!await ensureModelFile({ repo: VAD_REPO, repoDir: vadDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
            vadFailAt = Date.now() + 6e4;
            return null;
          }
        }
        vadModelReady = true;
        return join4(vadDir, VAD_FILES[0].file);
      })().finally(() => {
        vadLoading = null;
        lastProgress = null;
      });
    }
    return vadLoading;
  };
  const newVad = (vadPath, threshold = 0.5, minSilenceDuration = 0.5) => createVad({
    sileroVad: {
      model: vadPath,
      threshold,
      minSilenceDuration,
      minSpeechDuration: 0.25,
      maxSpeechDuration: 20,
      windowSize: 512
    },
    sampleRate: 16e3,
    numThreads: 1,
    provider: "cpu",
    debug: 0,
    bufferSizeInSeconds: 30
  });
  const ensureSessionVad = async (seg) => {
    if (seg.freed || recognizerDisposed) return null;
    if (seg.vad) return seg.vad;
    const vadPath = await ensureVadModel();
    if (!vadPath || seg.freed || recognizerDisposed) return null;
    if (seg.vad) return seg.vad;
    seg.vad = newVad(vadPath, 0.5, seg.silenceMs / 1e3);
    return seg.vad;
  };
  const detectVads = /* @__PURE__ */ new Map();
  const detectVadLastUse = /* @__PURE__ */ new Map();
  const ensureDetectVad = async (sessionId) => {
    if (recognizerDisposed) return null;
    const existing = detectVads.get(sessionId);
    if (existing) return existing;
    const vadPath = await ensureVadModel();
    if (!vadPath || recognizerDisposed) return null;
    const existingAfter = detectVads.get(sessionId);
    if (existingAfter) return existingAfter;
    const vad = newVad(vadPath, 0.35);
    detectVads.set(sessionId, vad);
    return vad;
  };
  let senseModelReady = false;
  let senseLoading = null;
  let senseFailAt = 0;
  let senseWorkerFailAt = 0;
  const ensureSenseModel = async () => {
    if (senseModelReady) return join4(senseDir, SENSE_FILES[0].file);
    if (Date.now() < senseFailAt) return null;
    if (!senseLoading) {
      senseLoading = (async () => {
        for (const f of SENSE_FILES) {
          if (!await ensureModelFile({ repo: SENSE_REPO, repoDir: senseDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
            senseFailAt = Date.now() + 6e4;
            return null;
          }
        }
        senseModelReady = true;
        return join4(senseDir, SENSE_FILES[0].file);
      })().finally(() => {
        senseLoading = null;
        lastProgress = null;
      });
    }
    return senseLoading;
  };
  let senseWorker = null;
  let senseWorkerSyncing = null;
  let senseWorkerLangKey = "";
  let senseDisposed = false;
  const getSenseWorker = async () => {
    if (!senseVoice()) return null;
    if (senseDisposed) return null;
    const langKey = `auto\0${senseITN() ? "1" : "0"}`;
    if (senseWorker && langKey !== senseWorkerLangKey) {
      void senseWorker.terminate();
      senseWorker = null;
      senseWorkerSyncing = null;
    }
    if (senseWorker) return senseWorker;
    if (Date.now() < senseWorkerFailAt) return null;
    if (senseWorkerSyncing && langKey === senseWorkerLangKey) return senseWorkerSyncing;
    const myLangKey = langKey;
    senseWorkerLangKey = myLangKey;
    const syncP = (async () => {
      if (senseDisposed) return null;
      const sensePath = await ensureSenseModel();
      if (!sensePath || senseDisposed || senseWorkerLangKey !== myLangKey) return null;
      try {
        const workerPath = fileURLToPath2(new URL("./sense-worker.mjs", import.meta.url));
        const w = new Worker(workerPath, {
          workerData: {
            sherpaModule: "sherpa-onnx",
            modelDir: senseDir,
            language: "auto",
            useITN: myLangKey.endsWith("1") ? 1 : 0
          }
        });
        const client = createSenseWorkerClient(w);
        client.onDeath(() => {
          if (senseWorker === client) {
            senseWorker = null;
            senseWorkerSyncing = null;
            senseWorkerLangKey = "";
          }
        });
        if (!await client.request("create")) {
          await client.terminate();
          throw new Error("sense worker create returned false");
        }
        if (senseDisposed || senseWorkerLangKey !== myLangKey) {
          await client.terminate();
          return null;
        }
        senseWorker = client;
        return client;
      } catch (e) {
        senseWorkerFailAt = Date.now() + 6e4;
        console.warn("[dsh-voice-mode] SenseVoice worker init failed: " + redactSecrets(e));
        broadcast?.("asr-notice", { code: "sense_degraded" });
        return null;
      }
    })().finally(() => {
      if (senseWorkerSyncing === syncP && (!senseWorker || senseDisposed)) senseWorkerSyncing = null;
    });
    senseWorkerSyncing = syncP;
    return syncP;
  };
  const senseTranscribe = async (allSamples) => {
    try {
      const worker = await getSenseWorker();
      if (!worker) return null;
      const total = allSamples.reduce((acc, c) => acc + c.length, 0);
      if (total === 0) return null;
      const buf = new Float32Array(total);
      let off = 0;
      for (const c of allSamples) {
        buf.set(c, off);
        off += c.length;
      }
      return await worker.request("decode", buf);
    } catch (e) {
      console.warn("[dsh-voice-mode] SenseVoice re-transcribe failed: " + redactSecrets(e));
      return null;
    }
  };
  const feedRaw = async (sessionId, samples, final, offset = 0, epoch = 0, manualPressed = false) => {
    if (bargeInMode() === "manual" && !manualPressed) {
      return { text: "" };
    }
    const myGen = resetGen.get(sessionId) ?? 0;
    const segmentSilence = silenceMs();
    const stale = () => recognizerDisposed || (resetGen.get(sessionId) ?? 0) !== myGen;
    if (!recognizerDisposed) {
      const earlyCached = finalized.get(sessionId)?.results.get(epoch);
      if (earlyCached !== void 0) {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return { text: "", dropped: true };
        return earlyCached;
      }
      const earlyInflight = finalizing.get(sessionId)?.get(epoch);
      if (earlyInflight) {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return { text: "", dropped: true };
        return await earlyInflight;
      }
    }
    const sourceForSegment = (seg) => {
      if (seg.sourceKind === "custom" && seg.customInstance) {
        const inst = seg.customInstance;
        retainCustomInstance(inst);
        return { kind: "custom", instance: inst, release: () => releaseCustomInstance(inst) };
      }
      if (seg.sourceKind === "builtin" && seg.rec) {
        recognizerRefs++;
        const rec = seg.rec;
        return { kind: "builtin", rec, release: releaseRecognizer };
      }
      return null;
    };
    const peekSeg = segments.get(sessionId)?.get(epoch);
    let acquired = peekSeg ? sourceForSegment(peekSeg) : null;
    if (!acquired) acquired = await acquireRecognitionSource(final, { sessionId, epoch, gen: myGen });
    const releaseAcquired = () => {
      if (acquired && (acquired.kind === "builtin" || acquired.kind === "custom")) acquired.release();
    };
    if (recognizerDisposed || (resetGen.get(sessionId) ?? 0) !== myGen) {
      releaseAcquired();
      return { text: "", dropped: true };
    }
    {
      const cachedNow = finalized.get(sessionId)?.results.get(epoch);
      if (cachedNow !== void 0) {
        releaseAcquired();
        return cachedNow;
      }
      const inflightNow = finalizing.get(sessionId)?.get(epoch);
      if (inflightNow) {
        releaseAcquired();
        return await inflightNow;
      }
    }
    if (acquired.kind === "loading" || acquired.kind === "unavailable") {
      const segNow = segments.get(sessionId)?.get(epoch);
      const segSource = segNow ? sourceForSegment(segNow) : null;
      if (segSource) {
        releaseAcquired();
        acquired = segSource;
      }
    }
    if (acquired.kind === "loading") return { text: "", loading: true };
    if (acquired.kind === "unavailable") {
      const failureResult = {
        text: "",
        model: "zh",
        failure: { errorCode: "asr_custom_unavailable", status: 503 }
      };
      if (!stale() && !recognizerDisposed && finalized.get(sessionId)?.results.get(epoch) === void 0 && !finalizing.get(sessionId)?.has(epoch) && !segments.get(sessionId)?.has(epoch) && !finalizingSegments.get(sessionId)?.has(epoch)) {
        cacheFinal(sessionId, epoch, failureResult);
      }
      return failureResult;
    }
    let releaseSource = acquired.release;
    let builtinRec = acquired.kind === "builtin" ? acquired.rec : null;
    let customInst = acquired.kind === "custom" ? acquired.instance : null;
    const dropAcquired = () => {
      releaseSource?.();
      releaseSource = null;
    };
    try {
      if (stale()) return { text: "", dropped: true };
      if (!final && senseVoice()) {
        void getSenseWorker().catch(() => {
        });
      }
      return await withSegLock(`${sessionId}\0${epoch}`, async () => {
        if (stale()) return { text: "", dropped: true };
        const cached2 = finalized.get(sessionId)?.results.get(epoch);
        if (cached2 !== void 0) return cached2;
        const existingInflight = finalizing.get(sessionId)?.get(epoch);
        if (final && existingInflight) return await existingInflight;
        let sessSegs = segments.get(sessionId);
        if (!sessSegs) {
          sessSegs = /* @__PURE__ */ new Map();
          segments.set(sessionId, sessSegs);
        }
        let seg = sessSegs.get(epoch);
        if (!seg) {
          if (samples.length === 0 && final) {
            if (sessSegs.size === 0) segments.delete(sessionId);
            return { text: "", dropped: true };
          }
          if (customInst) {
            seg = {
              sourceKind: "custom",
              stream: null,
              rec: null,
              customInstance: customInst,
              streamId: `c${++customStreamSeq}`,
              fed: 0,
              model: "zh",
              padSec: STREAMING_MODELS.zh.finalizePadSec,
              vad: null,
              silenceMs: segmentSilence,
              pendingEndpoint: null,
              lastText: "",
              allSamples: [],
              lastActivity: Date.now(),
              freed: false
            };
            retainCustomInstance(customInst);
            sessSegs.set(epoch, seg);
          } else if (builtinRec) {
            const segModel = recognizerModel ?? "zh";
            seg = {
              sourceKind: "builtin",
              stream: builtinRec.createStream(),
              rec: builtinRec,
              customInstance: null,
              streamId: null,
              fed: 0,
              model: segModel,
              padSec: STREAMING_MODELS[segModel].finalizePadSec,
              vad: null,
              silenceMs: segmentSilence,
              pendingEndpoint: null,
              lastText: "",
              allSamples: [],
              lastActivity: Date.now(),
              freed: false
            };
            sessSegs.set(epoch, seg);
          } else {
            return { text: "", loading: true };
          }
        } else {
          if (seg.sourceKind === "custom" && seg.customInstance) {
            if (customInst !== seg.customInstance) {
              dropAcquired();
              builtinRec = null;
              const inst = seg.customInstance;
              retainCustomInstance(inst);
              customInst = inst;
              releaseSource = () => releaseCustomInstance(inst);
            }
          } else if (seg.sourceKind === "builtin" && seg.rec) {
            if (builtinRec !== seg.rec) {
              dropAcquired();
              customInst = null;
              recognizerRefs++;
              builtinRec = seg.rec;
              releaseSource = releaseRecognizer;
            }
          }
        }
        seg.lastActivity = Date.now();
        let endpoint = false;
        let text = "";
        let isSpeech;
        let customFinalSamples = null;
        const segRate = seg.sourceKind === "builtin" && builtinRec ? builtinRec.config.featConfig.sampleRate : 16e3;
        if (offset + samples.length > seg.fed) {
          const skip = Math.max(seg.fed - offset, 0);
          const inc = samples.subarray(skip);
          if (seg.freed || recognizerDisposed) return { text: "", dropped: true };
          if (seg.sourceKind === "custom" && customInst && seg.streamId) {
            seg.fed = offset + samples.length;
            if (seg.fed <= segRate * 60) seg.allSamples.push(inc);
            if (final) {
              customFinalSamples = inc;
            } else {
              let childText;
              try {
                childText = await customInst.client.feed(seg.streamId, inc, { final: false });
              } catch (e) {
                const info = classifyFeedFailure(e);
                if (info.fatal) markCustomInstanceDead(customInst, info.reason);
                if (stale() || seg.freed) return { text: "", dropped: true };
                const failureResult = { text: "", model: seg.model, failure: info.failure };
                sessSegs.delete(epoch);
                if (sessSegs.size === 0) segments.delete(sessionId);
                freeSegment(seg);
                cacheFinal(sessionId, epoch, failureResult);
                return failureResult;
              }
              if (stale() || seg.freed || seg.epochCancelled) return { text: "", dropped: true };
              text = childText;
              seg.lastText = text;
            }
          } else if (builtinRec && seg.stream) {
            seg.stream.acceptWaveform(segRate, inc);
            seg.fed = offset + samples.length;
            if (seg.fed <= segRate * 60) seg.allSamples.push(inc);
            {
              let n = 0;
              while (!seg.freed && !recognizerDisposed && builtinRec.isReady(seg.stream)) {
                builtinRec.decode(seg.stream);
                if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop();
              }
            }
            if (seg.freed || recognizerDisposed) return { text: "", dropped: true };
            text = builtinRec.getResult(seg.stream).text;
            seg.lastText = text;
          }
          if (!final) {
            const vad = await ensureSessionVad(seg);
            if (seg.freed || recognizerDisposed) return { text: "", dropped: true };
            if (vad) {
              if (seg.pendingEndpoint) {
                const now = Date.now();
                const rms = rmsOf(inc);
                if (rms > VAD_CONTINUE_RMS) {
                  seg.pendingEndpoint = null;
                } else if (now - seg.pendingEndpoint.at >= seg.pendingEndpoint.confirmMs) {
                  seg.pendingEndpoint = null;
                  endpoint = true;
                }
              }
              vad.acceptWaveform(inc);
              isSpeech = vad.isDetected();
              if (!vad.isEmpty()) {
                let spokenMs = 0;
                while (!vad.isEmpty()) {
                  const sp = vad.front();
                  spokenMs = sp.samples.length / 16e3 * 1e3;
                  vad.pop();
                }
                const confirmMs = endpointConfirmMs(seg.lastText, spokenMs, seg.model === "en");
                if (confirmMs <= 0) {
                  endpoint = true;
                } else {
                  seg.pendingEndpoint = { at: Date.now(), confirmMs, textAtPending: seg.lastText };
                }
              }
            }
          }
        }
        if (!final) return { text, model: seg.model, endpoint, isSpeech };
        if (seg.freed || recognizerDisposed) return { text: "", dropped: true };
        const inflightMap = finalizing.get(sessionId);
        const inflightP = inflightMap?.get(epoch);
        if (inflightP) return await inflightP;
        sessSegs.delete(epoch);
        if (sessSegs.size === 0) segments.delete(sessionId);
        let inflightSegs = finalizingSegments.get(sessionId);
        if (!inflightSegs) {
          inflightSegs = /* @__PURE__ */ new Map();
          finalizingSegments.set(sessionId, inflightSegs);
        }
        inflightSegs.set(epoch, seg);
        const evictWedgedSenseWorker = () => {
          const wedged = senseWorker;
          if (wedged) {
            senseWorker = null;
            senseWorkerSyncing = null;
            void wedged.terminate().catch(() => void 0);
          }
        };
        let finalizeP;
        const cleanupFinalizing = () => {
          const ff = finalizing.get(sessionId);
          if (ff?.get(epoch) === finalizeP) {
            ff.delete(epoch);
            if (ff.size === 0) finalizing.delete(sessionId);
          }
          const fs = finalizingSegments.get(sessionId);
          if (fs?.get(epoch) === seg) {
            fs.delete(epoch);
            if (fs.size === 0) finalizingSegments.delete(sessionId);
          }
        };
        finalizeP = (async () => {
          const all = seg.allSamples;
          let senseTimer = null;
          const senseP = all.length > 0 ? Promise.race([
            senseTranscribe(all),
            new Promise((resolve) => {
              senseTimer = setTimeout(() => {
                evictWedgedSenseWorker();
                resolve(null);
              }, 2e4);
            })
          ]).finally(() => {
            if (senseTimer) clearTimeout(senseTimer);
          }) : Promise.resolve(null);
          let settled = seg.lastText;
          let failure = null;
          try {
            if (seg.sourceKind === "custom" && customInst) {
              try {
                if (!seg.freed && !recognizerDisposed && seg.streamId) {
                  const input = customFinalSamples ?? new Float32Array(0);
                  settled = await customInst.client.feed(seg.streamId, input, { final: true });
                  seg.lastText = settled;
                  seg.streamId = null;
                }
              } catch (e) {
                if (!stale() && !seg.freed && !seg.epochCancelled) {
                  const info = classifyFeedFailure(e);
                  if (info.fatal) {
                    markCustomInstanceDead(customInst, info.reason);
                    seg.streamId = null;
                  }
                  failure = info.failure;
                }
              } finally {
                freeSegment(seg);
              }
            } else if (builtinRec) {
              try {
                if (!seg.freed && !recognizerDisposed && seg.stream) {
                  const pad = new Float32Array(Math.round(builtinRec.config.featConfig.sampleRate * seg.padSec));
                  seg.stream.acceptWaveform(builtinRec.config.featConfig.sampleRate, pad);
                  let n = 0;
                  while (!seg.freed && !recognizerDisposed && builtinRec.isReady(seg.stream)) {
                    builtinRec.decode(seg.stream);
                    if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop();
                  }
                  if (!seg.freed && !recognizerDisposed) {
                    settled = builtinRec.getResult(seg.stream).text;
                  }
                }
              } finally {
                freeSegment(seg);
              }
            } else {
              freeSegment(seg);
            }
          } catch {
            freeSegment(seg);
          }
          if (failure) {
            if (senseTimer) clearTimeout(senseTimer);
            void senseP.catch(() => void 0);
            return { text: "", failure };
          }
          const sense = await senseP;
          return { text: (sense && sense.trim() ? sense : settled) || "" };
        })().then((outcome) => {
          const finalText = outcome.failure ? { text: "", model: seg.model, failure: outcome.failure } : { text: outcome.text, model: seg.model };
          const dropped = () => {
            cleanupFinalizing();
            return { text: "", model: seg.model, dropped: true };
          };
          if (recognizerDisposed || seg.epochCancelled) return dropped();
          if ((resetGen.get(sessionId) ?? 0) !== myGen) {
            if (outcome.failure || !outcome.text.trim()) return dropped();
            cleanupFinalizing();
            return finalText;
          }
          const cachedNow = finalized.get(sessionId)?.results.get(epoch);
          if (cachedNow?.dropped) return dropped();
          cacheFinal(sessionId, epoch, finalText);
          cleanupFinalizing();
          return finalText;
        }).catch((e) => {
          if (recognizerDisposed || seg.epochCancelled || (resetGen.get(sessionId) ?? 0) !== myGen || finalized.get(sessionId)?.results.get(epoch)?.dropped) {
            cleanupFinalizing();
            return { text: "", dropped: true };
          }
          cleanupFinalizing();
          console.warn("[dsh-voice-mode] finalize failed: " + redactSecrets(e));
          return { text: "", dropped: true };
        });
        if (!inflightMap) {
          finalizing.set(sessionId, /* @__PURE__ */ new Map());
        }
        finalizing.get(sessionId).set(epoch, finalizeP);
        return await finalizeP;
      });
    } finally {
      releaseSource?.();
    }
  };
  const sweep = () => {
    const now = Date.now();
    for (const [sid, sessSegs] of segments) {
      for (const [epoch, s] of sessSegs) {
        if (now - s.lastActivity > SEGMENT_IDLE_MS) {
          freeSegment(s);
          sessSegs.delete(epoch);
        }
      }
      if (sessSegs.size === 0) segments.delete(sid);
    }
    for (const [sid, cache] of finalized) {
      if (segments.has(sid) || finalizing.has(sid)) continue;
      if (now - cache.updated > SEGMENT_IDLE_MS) finalized.delete(sid);
    }
    for (const [sid, at] of detectVadLastUse) {
      if (now - at > SEGMENT_IDLE_MS) {
        try {
          detectVads.get(sid)?.free?.();
        } catch {
        }
        detectVads.delete(sid);
        detectVadLastUse.delete(sid);
      }
    }
  };
  const sweepTimer = setInterval(sweep, 3e4);
  const feed = async (...args) => {
    const out = await feedRaw(...args);
    if (out.dropped || out.failure) return out;
    const isFinal = Boolean(args[2]);
    return options.replaceText && out.text ? { ...out, text: options.replaceText(out.text, isFinal) } : out;
  };
  const customTargetActive = () => desiredStreamingModel() === "zh" && customSnapshot.kind !== "unconfigured";
  const warmupCustomTarget = () => {
    if (customDisposed) return;
    if (customSnapshot.kind === "invalid") {
      customState = "failed";
      customReason = "custom_config_invalid";
      customAutoRetry = false;
      return;
    }
    if (customSnapshot.kind !== "configured") return;
    if (customCurrent && customInstanceAlive(customCurrent)) return;
    if (customCandidate) return;
    if (customState === "failed" && !customAutoRetry) return;
    void startCustomCandidate();
  };
  const effectiveSourceLabel = () => {
    const targetCustom = customTargetActive();
    if (targetCustom) {
      return customCurrent && customInstanceAlive(customCurrent) ? "custom" : "none";
    }
    if (currentSource === "custom" && !recognizer && [...customInstances].some((inst) => customInstanceAlive(inst) && inst.refs > 0)) {
      return "custom";
    }
    return "builtin";
  };
  return {
    feed,
    generation: (sessionId) => resetGen.get(sessionId) ?? 0,
    detect: async (sessionId, samples) => {
      const vad = await ensureDetectVad(sessionId);
      if (!vad) return { isSpeech: false };
      detectVadLastUse.set(sessionId, Date.now());
      if (samples.length > 0) vad.acceptWaveform(samples);
      const speech = vad.isDetected();
      while (!vad.isEmpty()) vad.pop();
      return { isSpeech: speech };
    },
    reset: (sessionId, epoch) => {
      const sessSegs = segments.get(sessionId);
      if (epoch !== void 0) {
        const seg = sessSegs?.get(epoch);
        if (seg) {
          seg.epochCancelled = true;
          freeSegment(seg);
        }
        const inflight = finalizingSegments.get(sessionId)?.get(epoch);
        if (inflight) {
          inflight.epochCancelled = true;
          if (inflight.sourceKind === "custom") {
            scheduleCustomStreamReset(inflight.customInstance, inflight.streamId);
          }
        }
        sessSegs?.delete(epoch);
        if (sessSegs?.size === 0) segments.delete(sessionId);
        cacheFinal(sessionId, epoch, { text: "", dropped: true });
        return;
      }
      if (sessSegs) {
        for (const [, s] of sessSegs) {
          freeSegment(s);
        }
        segments.delete(sessionId);
      }
      finalized.delete(sessionId);
      resetGen.set(sessionId, (resetGen.get(sessionId) ?? 0) + 1);
      finalizing.delete(sessionId);
      finalizingSegments.delete(sessionId);
      const dv = detectVads.get(sessionId);
      if (dv) {
        try {
          dv.free?.();
        } catch {
        }
        detectVads.delete(sessionId);
      }
      detectVadLastUse.delete(sessionId);
    },
    dispose: () => {
      clearInterval(sweepTimer);
      dlAbort.abort(new Error("asr runtime disposed"));
      senseDisposed = true;
      recognizerDisposed = true;
      customDisposed = true;
      const customToDispose = [...customInstances];
      customInstances.clear();
      customCurrent = null;
      customCandidate = null;
      customWaiters.clear();
      for (const inst of customToDispose) {
        inst.dead = true;
        inst.disposing = true;
        inst.pendingResets.clear();
        void inst.client.dispose().catch(() => void 0);
      }
      if (customSnapshot.kind !== "unconfigured") {
        customState = "failed";
        customReason = "custom_child_exited";
      }
      let w = senseWorker;
      senseWorker = null;
      senseWorkerSyncing = null;
      if (w) void w.terminate();
      for (const [, sessSegs] of segments) {
        for (const [, s] of sessSegs) {
          freeSegment(s);
        }
      }
      segments.clear();
      finalized.clear();
      finalizing.clear();
      finalizingSegments.clear();
      resetGen.clear();
      try {
        recognizer?.free?.();
      } catch {
      }
      recognizer = null;
      recognizerModel = null;
      for (const [, dv] of detectVads) {
        try {
          dv.free?.();
        } catch {
        }
      }
      detectVads.clear();
      detectVadLastUse.clear();
    },
    warmup: () => {
      const wanted = desiredStreamingModel();
      if (wanted === "zh" && customSnapshot.kind !== "unconfigured") {
        warmupCustomTarget();
        return;
      }
      void getRecognizer(wanted).then((rec) => {
        if (rec) releaseRecognizer();
      }).catch(() => void 0);
      void ensureVadModel().catch(() => void 0);
      if (senseVoice()) void getSenseWorker().catch(() => void 0);
    },
    // 批 E：SenseVoice 预热前置 enterMode——返回 Promise 让 /toggle on=true await，
    // 内部 5s 上限防止慢模型下载 hang 住 enterMode（失败/超时静默降级走 finalize 时 race）。
    warmupSense: async () => {
      if (!senseVoice()) return;
      let warmupTimer = null;
      await Promise.race([
        getSenseWorker().then(() => void 0).catch(() => void 0),
        new Promise((resolve) => {
          warmupTimer = setTimeout(resolve, 5e3);
        })
      ]).finally(() => {
        if (warmupTimer) clearTimeout(warmupTimer);
      });
    },
    // 批 A：仅清缓存键——不 dispose recognizer/senseWorker，避免破坏 I1（in-flight
    // finalize 拿到的旧 recognizer 引用被 free 会丢句）。让现有 fingerprint-gated 路径
    // （getSenseWorker:396-401）下次自然触发重建。
    markStale: () => {
      senseWorkerLangKey = "";
      senseWorkerFailAt = 0;
    },
    modelStatus: () => {
      const lang = desiredStreamingModel();
      if (customCurrent && !customInstanceAlive(customCurrent)) {
      }
      const targetCustom = lang === "zh" && customSnapshot.kind !== "unconfigured";
      const active = effectiveSourceLabel();
      const customStateView = customSnapshot.kind === "unconfigured" ? "off" : customSnapshot.kind === "invalid" ? "failed" : customState;
      const customReasonView = customSnapshot.kind === "invalid" ? "custom_config_invalid" : customReason;
      const spec = STREAMING_MODELS[lang];
      const specDir = modelDir(spec);
      const asrFiles = spec.files.map((n) => ({
        name: n.file,
        exists: (() => {
          try {
            return statSync2(join4(specDir, n.file)).isFile();
          } catch {
            return false;
          }
        })(),
        size: (() => {
          try {
            return statSync2(join4(specDir, n.file)).size;
          } catch {
            return 0;
          }
        })()
      }));
      const vadSize = (() => {
        try {
          return statSync2(join4(vadDir, VAD_FILES[0].file)).size;
        } catch {
          return 0;
        }
      })();
      const senseSize = (() => {
        try {
          return statSync2(join4(senseDir, SENSE_FILES[0].file)).size;
        } catch {
          return 0;
        }
      })();
      const senseAllExist = SENSE_FILES.every((f) => {
        try {
          const st = statSync2(join4(senseDir, f.file));
          return st.isFile() && st.size > 0;
        } catch {
          return false;
        }
      });
      return {
        // ready 语义 = 文件可用（exists），而非进程内是否已实例化——
        // 重启后文件齐全却显示「未下载」会误导用户（体验修复）。
        asr: {
          repo: spec.repo,
          lang,
          ready: asrFiles.every((f) => f.exists && f.size > 0),
          files: asrFiles,
          failLatchMs: Math.max(0, (failUntil.get(lang) ?? 0) - Date.now()),
          // B2：source 为当前语言目标来源；custom.active 为实际可用来源（固定标签，无路径）。
          source: targetCustom ? "custom" : "builtin",
          custom: {
            target: targetCustom ? "custom" : "builtin",
            active,
            state: customStateView,
            reason: customReasonView
          }
        },
        vad: {
          repo: VAD_REPO,
          ready: vadSize > 0,
          size: vadSize,
          failLatchMs: Math.max(0, vadFailAt - Date.now())
        },
        sense: {
          repo: SENSE_REPO,
          ready: senseAllExist,
          size: senseSize,
          failLatchMs: Math.max(0, Math.max(senseFailAt, senseWorkerFailAt) - Date.now()),
          enabled: senseVoice()
        },
        progress: lastProgress
      };
    },
    retryModel: async (kind) => {
      if (kind === "vad") {
        vadFailAt = 0;
        return !!await ensureVadModel();
      }
      if (kind === "sense") {
        if (!senseVoice()) return false;
        senseFailAt = 0;
        senseWorkerFailAt = 0;
        return !!await ensureSenseModel();
      }
      if (customTargetActive()) {
        if (customDisposed) return false;
        if (customSnapshot.kind === "invalid") {
          customState = "failed";
          customReason = "custom_config_invalid";
          customAutoRetry = false;
          return false;
        }
        if (customCandidate) return "pending";
        const inst = await startCustomCandidate();
        return !!(inst && customInstanceAlive(inst));
      }
      const model = desiredStreamingModel();
      failUntil.delete(model);
      return await ensureModels(model);
    }
  };
}
var respondJson = (res, status, payload) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
};
function handleAsrRequest(asr, activeSessionId, req, res) {
  const generation = activeSessionId ? asr.generation?.(activeSessionId) : void 0;
  const chunks = [];
  let received = 0;
  let tooLarge = false;
  req.on("error", () => {
    if (!res.writableEnded && !res.destroyed) res.destroy();
  });
  req.on("data", (c) => {
    if (tooLarge) return;
    received += c.length;
    if (received > MAX_ASR_BYTES) {
      tooLarge = true;
      req.pause?.();
      respondJson(res, 413, { code: "payload_too_large", error: "pcm payload too large" });
      req.resume?.();
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (tooLarge) return;
    let url;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      respondJson(res, 400, { code: "bad_request", error: "invalid url" });
      return;
    }
    const sessionId = url.searchParams.get("sessionId") ?? "";
    const final = url.searchParams.get("final") === "1";
    const reset = url.searchParams.get("reset") === "1";
    const epochParam = url.searchParams.get("epoch");
    const epochN = Number(epochParam);
    const epochOK = epochParam === null || Number.isFinite(epochN) && epochN >= 0 && Number.isInteger(epochN);
    const offsetParam = url.searchParams.get("offset");
    const offsetOK = offsetParam === null || Number.isFinite(Number(offsetParam)) && Number(offsetParam) >= 0 && Number(offsetParam) <= MAX_ASR_BYTES / 4;
    if (!offsetOK) {
      respondJson(res, 400, { code: "bad_request", error: "invalid offset" });
      return;
    }
    if (!epochOK) {
      respondJson(res, 400, { code: "bad_request", error: "invalid epoch" });
      return;
    }
    const epoch = epochParam === null ? 0 : Math.floor(epochN);
    const offset = offsetParam === null ? 0 : Math.floor(Number(offsetParam));
    if (!sessionId || sessionId !== activeSessionId) {
      respondJson(res, 403, { code: "unknown_session", error: "not the active voice session" });
      return;
    }
    if (generation !== asr.generation?.(sessionId)) {
      respondJson(res, 200, { text: "", dropped: true });
      return;
    }
    if (reset) {
      if (url.searchParams.get("scope") === "segment") {
        if (!epochParam?.trim()) {
          respondJson(res, 400, { code: "bad_request", error: "missing epoch" });
          return;
        }
        asr.reset(sessionId, epoch);
      } else {
        asr.reset(sessionId);
      }
      respondJson(res, 200, { ok: true });
      return;
    }
    const raw = Buffer.concat(chunks);
    const samples = raw.length === 0 ? final ? new Float32Array(0) : null : pcmToSamples(raw);
    if (!samples) {
      respondJson(res, 400, { code: "bad_request", error: "invalid pcm payload" });
      return;
    }
    if (url.searchParams.get("vadOnly") === "1") {
      void asr.detect(sessionId, samples).then((out) => {
        respondJson(res, 200, { isSpeech: out.isSpeech });
      }).catch((e) => {
        console.warn(`[dsh-voice-mode] asr detect failed: ${redactSecrets(e)}`);
        respondJson(res, 500, { code: "internal", error: "internal error" });
      });
      return;
    }
    void asr.feed(sessionId, samples, final, offset, epoch, url.searchParams.get("manual") === "1").then((out) => {
      if (out.failure) {
        respondJson(res, out.failure.status, {
          code: out.failure.errorCode === "asr_custom_unavailable" ? "asr_custom_unavailable" : "asr_custom_segment_lost",
          error: out.failure.errorCode === "asr_custom_unavailable" ? "custom streaming ASR unavailable" : "custom streaming ASR segment lost"
        });
        return;
      }
      if (out.loading) {
        respondJson(res, 202, { loading: true });
        return;
      }
      const body = { text: out.text };
      if (out.model) body.model = out.model;
      if (out.dropped) body.dropped = true;
      if (out.endpoint) body.endpoint = true;
      if (out.isSpeech !== void 0) body.isSpeech = out.isSpeech;
      respondJson(res, 200, body);
    }).catch((e) => {
      console.warn(`[dsh-voice-mode] asr decode failed: ${redactSecrets(e)}`);
      respondJson(res, 500, { code: "internal", error: "internal error" });
    });
  });
}

// src/asr-replacements.ts
import z from "@deepseek-ai/schemastery";
var AsrReplacementSchema = z.object({
  from: z.array(z.string()).description('Spellings the recognizer produces, e.g. ["sakeena"]; case-insensitive, whitespace between Latin and CJK text ignored.'),
  to: z.string().description('The spelling you want, e.g. "Sakina".')
});
function createAsrReplacer2(rules, onHit) {
  return createAsrReplacer(rules, onHit);
}

// src/tts-queue.ts
import { MsEdgeTTS, OUTPUT_FORMAT } from "./msedge-tts.cjs";
var MP3_MAGIC = 255;
var TTS_METADATA = { wordBoundaryEnabled: false, sentenceBoundaryEnabled: false };
var EDGE_VOICES_TIMEOUT_MS = 3e4;
function prosodyFromRate(rate) {
  if (rate !== void 0 && rate > 0 && rate !== 1) return { rate };
  return void 0;
}
function isValidMp3(buf) {
  return buf.length > 0 && buf[0] === MP3_MAGIC;
}
function escapeXmlText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function isEmptyAudio(buf) {
  if (buf.length === 0) return true;
  if (buf.length !== 44) return false;
  if (buf.toString("latin1", 0, 4) !== "RIFF") return false;
  if (buf.toString("latin1", 8, 12) !== "WAVE") return false;
  if (buf.toString("latin1", 36, 40) !== "data") return false;
  return buf.readUInt32LE(40) === 0;
}
var EdgeTtsEngine = class {
  voice;
  rate;
  /** 在途连接→每调用独立中止态：并发试听与朗读不互相清零 aborted，interrupt/close 即时生效（I9）。 */
  active = /* @__PURE__ */ new Map();
  /** 便于单测注入打桩（默认真实 msedge-tts）。 */
  createTts;
  constructor(voice = "zh-CN-XiaoxiaoNeural", rate, createTts) {
    this.voice = voice;
    this.rate = rate;
    this.createTts = createTts ?? (() => new MsEdgeTTS());
  }
  /**
   * 立刻中止在途合成：关闭底层连接并置位每调用中止标志 → audioStream 结束 → synthesize 必以错误返回。
   * 此前该引擎没有 interrupt，cancel 只能等库超时（连接 10s / 合成无活动 60s），
   * 「停止朗读」后最长 60s 仍在合成。
   */
  interrupt() {
    for (const [t, state] of this.active) {
      state.aborted = true;
      try {
        void t.close();
      } catch {
      }
    }
    this.active.clear();
  }
  mime = "audio/mpeg";
  updateVoice(voice, rate) {
    this.voice = voice;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  async synthesize(text, options = {}) {
    const spoken = escapeXmlText(stripEmotionTags(text));
    if (spoken.trim() === "") return Buffer.alloc(0);
    const tts = this.createTts();
    const state = { aborted: false };
    this.active.set(tts, state);
    try {
      await tts.setMetadata(
        options.voice ?? this.voice,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
        TTS_METADATA
      );
      if (state.aborted) throw new Error("tts interrupted");
      const { audioStream } = tts.toStream(spoken, prosodyFromRate(options.rate ?? this.rate));
      const chunks = [];
      for await (const chunk of audioStream) {
        if (state.aborted) throw new Error("tts interrupted");
        chunks.push(chunk);
      }
      if (state.aborted) throw new Error("tts interrupted");
      const buf = Buffer.concat(chunks);
      if (!isValidMp3(buf)) throw new Error("empty or invalid audio");
      return buf;
    } finally {
      this.active.delete(tts);
      try {
        await tts.close();
      } catch {
      }
    }
  }
  async close() {
    this.interrupt();
  }
};
var edgeVoicesCache = null;
async function listEdgeVoices(force = false) {
  if (edgeVoicesCache && !force) return edgeVoicesCache;
  const tts = new MsEdgeTTS();
  try {
    let voicesTimer = null;
    const voices = await Promise.race([
      tts.getVoices(),
      new Promise((_, reject) => {
        voicesTimer = setTimeout(() => reject(new Error("edge voices request timed out")), EDGE_VOICES_TIMEOUT_MS);
      })
    ]).finally(() => {
      if (voicesTimer) clearTimeout(voicesTimer);
    });
    edgeVoicesCache = voices.map((v) => ({
      ShortName: v.ShortName,
      Locale: v.Locale,
      Gender: v.Gender,
      FriendlyName: v.FriendlyName
    }));
    return edgeVoicesCache;
  } finally {
    try {
      await tts.close();
    } catch {
    }
  }
}
var TtsQueue = class {
  /**
   * 各会话队列：只在**有活**时存在（见 pump finally 的退休处置），不再随历史会话数增长。
   *
   * R15（Issue #15 T-3）：本表原先每会话留一个空 SessionQueue 且永不回收，而所有对外
   * 清理入口都是 cancel()（index.ts:1007/1376/1390/1409/1665）——cancel 按设计必须保留
   * 队列对象，故 turn 退出路径下这张表只增不减（量级 = 历史会话数，非本次回归）。
   * 真正的回收点只能是「队列已排空、泵已收工」的那一刻。
   *
   * 【不变式：seq 单调】回收绝不能让某会话的 sentenceId 归零或回退——client 的
   * rejectSeqUpTo（client.tsx:1359/1385，`frame.sentenceId <= rejectLine` 即丢弃）记的是
   * 「本会话已见过的最大句号」，新句必须**大于**它，否则新回复前 N 句被静默丢弃（静音）。
   * 这正是 index.ts:1376/1409 与 setEngine B1 都写明「用 cancel 而非 prune 保 seq 连续」
   * 的同一条理由，也是不用 prune() 回收的直接原因。
   * 故 seq 已上移为本类的全局计数器（见下方 seq），会话维度不再持有任何 seq 状态——
   * 这样「回收」与「seq 不归零」不再互相排斥：会话回来时拿到的必然是一个比它历史上
   * 任何一句都大的句号（全局单调在会话上的投影必然严格递增）。
   */
  queues = /* @__PURE__ */ new Map();
  /**
   * 句序号发号器（**全局**，非每会话）。
   *
   * 为什么不是每会话：每会话 seq 必须活到会话彻底消失，可任何「活到会话消失」的形态
   * （墓碑表、有界 LRU 淘汰）都只是把同一张永不回收的表换个名字——LRU 淘汰后该会话再回来
   * 仍会 seq 归零，仍撞 rejectSeqUpTo。全局计数器则让「会话维度 seq 状态」根本不存在，
   * 回收得以无条件成立。
   *
   * 只在成功广播时自增（pump 的 `const sentenceId = this.seq++` 位于成功分支内），
   * 与改动前逐字等价。client 只把 sentenceId 用于**比较**（`> rejectLine` 放行、
   * `!== curSentenceId` 重建拼帧缓冲），从不假设连续或小值——见 client.tsx:1354
   * 「host 的 sentenceId 跨回合单调递增，新回合必然 > 线」。
   */
  seq = 0;
  listeners = /* @__PURE__ */ new Set();
  engine;
  /** TTS 全体不可达通知（每会话去重，成功后复位）。 */
  onError;
  /** 单句合成重试耗尽被跳过通知；onRetry 为单句重试进度通知，synthBudgetMs 为单句重试总预算。 */
  onSkip;
  onRetry;
  synthBudgetMs;
  /** 某会话队列跑空（无在途、无积压）：「说完就关」据此判定朗读真正结束；口径见 openTurns。 */
  onIdle;
  /**
   * R15（Issue #15 Important-2）：回合闸门——「队列排空」≠「回合结束」。
   *
   * 缺陷（逐行核对 8c0368a）：onIdle 原义「排空一次即发」，无「回合是否真正结束」约束。
   * 而 host 在**每一条** llm/stream 的 finally 都把 turn 打回 listening（index.ts:1875，
   * 于是一条流结束 = 回合结束）。带工具调用的 agent 在第一轮流结束与第二轮开始之间存在
   * 秒级到分钟级的空档：第一段文本排空 → tts-idle → 客户端 ttsDrained=true；播完、playing
   * =false → mic-gesture.onceFinished（sawRun && !running && ttsDrained && !playing）成立
   * → 维持 ONCE_SETTLE_MS=1.2s 后 exitMode('manual') → /toggle off → queue.cancel；第二轮
   * llm/stream 因 activeVoiceSession 已空不再被 tap（index.ts:957）→ **后半段回复永不朗读**，
   * 麦克风在 AI 还在干活时熄灭。非工具场景的等价触发是句间停顿 >1.2s。
   *
   * 修法：onIdle 降级为「候选空闲」，真正的结束信号由 host 在**回合真正结束**时确认——
   * 即宿主 dsh 的 `agent/turn-stopping`（契约原文「the model owes no response: no live
   * tool calls, no fresh steering」，正是工具空档与真回合结束的判别式），在那儿调
   * noteTurnEnd(sessionId)。队列侧：enqueue 视为「新回合在途」标记，pump finally 的排空
   * 回调在该标记存在时**不发**（那只是句间空档）；回合结束标记被清且队列已排空时补发。
   *
   * awaitTurnEnd 缺省 false = 闸门关闭，保持原语义（排空即发），供尚未接回合结束钩子的
   * 宿主零行为变化地兼容；置 true 后本集合才被 enqueue 填充。
   */
  awaitTurnEnd;
  /** awaitTurnEnd 开启时：某会话当前有一轮可能仍在进行（已入队过文本、回合尚未确认结束）。 */
  openTurns = /* @__PURE__ */ new Set();
  /**
   * M7②（Issue #15 R11）：退避重启计时器句柄集。
   *
   * 漏洞：pump 失败退避路径的 `setTimeout(() => void this.pump(...), delay)` 不持句柄，
   * close() 无从取消。close 后计时器仍触发 pump → 若该会话还有 pending，就会调
   * engine.synthesize → 本地引擎 ensureReady() **重新 fork 合成子进程**——插件已卸载、
   * 引擎已 close，却留下一个孤儿子进程（热重载每代泄漏一个，CPU/内存常驻）。
   * 修法：句柄入集，触发即自摘；close() 时全量 clearTimeout（与 asr-host senseP、
   * listEdgeVoices 的 timer 修法同构）。
   */
  backoffTimers = /* @__PURE__ */ new Set();
  /**
   * R13（Issue #15 Important-1）：重试 sleep 计时器句柄集。
   *
   * 与 backoffTimers 分开而非合并：语义不同（一个是「失败退避后重启泵」，一个是
   * 「单句合成重试间的 sleep」），且 sleep 由 retrySleep 统一创建、落定即自摘。
   * 不持句柄的后果：close 落进 400/800ms sleep 窗口时，该 timer 仍会走完——
   * 残留一个 ref'd Timeout 拖住事件循环 ≤800ms（同型反模式家族第 5 处，
   * 前三处：asr-host senseP、listEdgeVoices、warmupSense；第四处 backoffTimers）。
   */
  retryTimers = /* @__PURE__ */ new Set();
  clearBackoff(q) {
    if (q.backoffTimer !== void 0) {
      clearTimeout(q.backoffTimer);
      this.backoffTimers.delete(q.backoffTimer);
      q.backoffTimer = void 0;
    }
  }
  /** R13 + I8：可取消的重试 sleep——句柄入集供 close() 取消并立刻 resolve，防止 pump 永久挂死。 */
  retrySleep(ms) {
    if (this.closed) return Promise.resolve();
    return new Promise((resolve) => {
      const entry = {
        timer: setTimeout(() => {
          this.retryTimers.delete(entry);
          resolve();
        }, ms),
        resolve
      };
      this.retryTimers.add(entry);
    });
  }
  constructor(options) {
    this.engine = options.engine;
    this.onError = options.onError;
    this.onSkip = options.onSkip;
    this.onRetry = options.onRetry;
    this.synthBudgetMs = options.synthBudgetMs ?? 6e3;
    this.onIdle = options.onIdle;
    this.awaitTurnEnd = options.awaitTurnEnd === true;
  }
  /**
   * R15（Issue #15 Important-2）：host 确认该会话的一轮作答**真正结束**（不会再有新的
   * llm/stream）时调用，接线点为宿主 dsh 的 `agent/turn-stopping`。
   *
   * 置 awaitTurnEnd 后：关闭该会话的在途标记；若队列此刻已排空则立即补发一次 onIdle
   * ——回合结束时 pump 的 finally 可能早已过去（最后一句播完时就发过「候选空闲」被
   * 闸门拦下），此时没有后续回调可等，必须在此补发。
   * 幂等/重复调用无害：重复触发时消费侧有 `!ttsDrained` 去重护栏（client.tsx:1189）。
   */
  noteTurnEnd(sessionId) {
    if (this.closed) return;
    this.openTurns.delete(sessionId);
    if (this.isIdle(sessionId)) this.queues.delete(sessionId);
    if (!this.awaitTurnEnd || !this.isIdle(sessionId)) return;
    try {
      this.onIdle?.(sessionId);
    } catch {
    }
  }
  /** 该会话当前无在途合成、无积压（未建队列也算空闲）。 */
  isIdle(sessionId) {
    const q = this.queues.get(sessionId);
    return !q || !q.busy && q.pending.length === 0;
  }
  /**
   * R15（Issue #15 T-4）：回合作废——本轮**不会再有任何后续文本**，但与「回合正常结束」
   * （noteTurnEnd）不同的一点是：**不补发 onIdle**。
   *
   * 为何队列侧无法自行判断 abort（宿主侧实测 + 本文件调用点实测）：
   *  · 回合 abort 时宿主是 `catch → 直接重抛`：不派发 `agent/turn-stopping`、不派发
   *    `agent/error`、不经本插件的任何入口——队列侧**收不到任何信号**，无法自愈；
   *  · 唯一在队列侧与 abort「沾边」的入口是 cancel()，但它是五处语义完全不同的出口的
   *    共同出口，对队列可见的输入**只有 sessionId 一个**：/cancel「停止朗读」与用户打断
   *    (index.ts:1665)、进模式 (:1376)、退模式 (:1409)、会话让出 (:1007/:1390)。
   *    在 cancel() 里清 openTurns，「停止朗读」后队列排空就会补发一条 tts-idle → 把
   *    R15 Important-1（回合间空档误发致 mode:once 提前退出、后半段永不朗读）**重新
   *    引进来**。故这里刻意不挂 cancel()，宁可把区分权交回 host。
   *
   * 语义（与 noteTurnEnd 唯一的差别就是不发 onIdle）：
   *  · 只合闸门（清 openTurns）：此后该会话若还有句子读尽，pump finally 会正常补发；
   *    下一回合的 enqueue 也照常重开闸门，语义与 noteTurnEnd 之后完全一致。
   *  · 不主动补发：abort 时队列可能已空，此时该不该让 mode:once 立即收尾取决于 host
   *    的上下文（用户是否马上又要开口），队列无从判断。若 host 判定「abort 前已读尽」，
   *    在其后紧接一次 noteTurnEnd(sessionId) 即可补发（两次调用对 openTurns 幂等）。
   *
   * 接线点：宿主侧在判定回合被 abort / blocked / 空首步时调用（这三类路径都不派发
   * agent/turn-stopping——error 半边已由 ctx.on('agent/error') 覆盖，见 index.ts:1112）。
   */
  abandonTurn(sessionId) {
    this.openTurns.delete(sessionId);
    if (this.isIdle(sessionId)) this.queues.delete(sessionId);
  }
  /** 当前引擎音频 MIME（/preview 的 Content-Type 也用它）。 */
  get mime() {
    return this.engine.mime;
  }
  /**
   * 运行时切换引擎（设置面板「朗读引擎」即时生效 / Kokoro 精度切换 / 清理模型缓存后重建）：
   * 关闭旧引擎、作废所有会话的在途与积压；新句子用新引擎合成。
   *
   * B1（Issue #15 审查 Blocker）：早年实现只 `this.queues.clear()`——不升各队列的
   * epoch，也不保留队列本身，两处都错：
   *  1) 孤儿泵不停播：在途 synthesize 完成后 `item.epoch === q.epoch` 恒真，旧引擎的
   *     帧继续下行，与新引擎的帧双轨广播（prune() 已修同一反模式，setEngine 漏修）；
   *  2) seq 归零撞拒绝线：删队列后重入的新 SessionQueue seq 从 0 起算，而 client 的
   *     sentenceId 拒绝线（rejectSeqUpTo）是「旧会话遗留的最大句号」，新回复前 N 句
   *     全部 ≤ 线被静默丢弃——正是 /toggle 用 cancel 而非 prune 保 seq 连续的同一条
   *     不变式（index.ts:1177 进模式 cancel / :1191 让出旧会话 cancel(previous) / :1210 退出 cancel）。
   * 故此处与 cancel() 同构：逐队列 epoch++ + 清积压，但保留 SessionQueue 对象本身。
   * R15 T-3 后这条顾虑的一半已由构造消除：seq 是**全局**发号器（不再随队列存亡），
   * 故即便队列对象事后被回收，重入的会话拿到的句号仍必然 > 旧线；但 epoch 仍必须
   * 逐队列提升才能压住孤儿泵，那部分保留原样。
   */
  setEngine(engine) {
    const old = this.engine;
    this.engine = engine;
    for (const q of this.queues.values()) {
      this.clearBackoff(q);
      q.epoch++;
      q.pending.length = 0;
      q.failStreak = 0;
      q.errorNotified = false;
      q.backoff = 0;
    }
    void old.close().catch(() => {
    });
  }
  /** 动态更换音色/语速（设置即时生效；正在合成的句子不受影响）。 */
  updateVoice(voice, rate) {
    this.engine.updateVoice(voice, rate);
  }
  /** 当前引擎/模型现状（设置面板状态区轮询）。 */
  status() {
    const s = this.engine.status?.();
    if (s) return s;
    return { engine: "edge", ready: true, loading: false };
  }
  /** 触发当前引擎预热/下载模型并初始化（设置面板「下载」按钮；Edge 为无操作）。 */
  async prepare() {
    if (this.closed) return;
    await this.engine.prepare?.();
  }
  /**
   * 一次性合成（设置卡「试听」用）：委托当前引擎；不干扰朗读队列的在途合成。
   * 失败（含非法音色）抛错。
   */
  async synthesize(text, options = {}) {
    if (this.closed) throw new Error("tts queue closed");
    return this.engine.synthesize(text, options);
  }
  /**
   * 一次性合成并返回 MIME（试听/自测用）。
   * A2 审计 Important：不能 await 之后再读 engine.mime——引擎级「最近一次」状态在
   * 试听与朗读并发时会串味，客户端按错容器解码，整句无声。
   */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new Error("tts queue closed");
    const withMime = this.engine.synthesizeWithMime;
    if (withMime) return withMime.call(this.engine, text, options);
    return { buf: await this.engine.synthesize(text, options), mime: this.engine.mime };
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  /**
   * I-1（Issue #15 R12）：关闭闸门。close() 最早期置位，此后：
   *  · enqueue 不再入队/起泵；
   *  · pump 入口直接返回；
   *  · pump while 不再取新句（在途那句已发出的 synthesize 允许自然结束——无法取消，
   *    但其结果不再广播，因为客户端已断开、广播无接收方）；
   *  · finally 的 pending>0 分支不再重排（即时重启与 backoff timer 都不排）。
   * 缺此闸门时 close 后仍会触达 engine.synthesize，而 tts-local 的 close() 已把
   * child/childInit/ready 全置 null → ensureReady 首行守卫失效 → 重走模型校验 + fork
   * 新子进程（热重载每代泄漏一个孤儿子进程）。详见 close() 处注释。
   */
  closed = false;
  /** 为某会话入队一句；若泵空闲则启动。 */
  enqueue(sessionId, text, turn) {
    if (this.closed) return;
    if (this.awaitTurnEnd) this.openTurns.add(sessionId);
    let q = this.queues.get(sessionId);
    if (!q) {
      q = { pending: [], busy: false, epoch: 0, errorNotified: false, backoff: 0, failStreak: 0 };
      this.queues.set(sessionId, q);
    }
    if (q.pending.length >= 500) {
      console.warn("[dsh-voice-mode] TTS queue overflow, dropping oldest sentence");
      q.pending.shift();
    }
    q.pending.push({ text, epoch: q.epoch, turn });
    void this.pump(sessionId, q);
  }
  /**
   * 弃掉某会话的积压并作废正在合成的句子。onlyTurn 指定时仅撤销匹配回合。之后入队的句子
   * 获得新 epoch 正常播放。同时立刻中止在途合成（本地引擎杀子进程释放 CPU）。
   */
  cancel(sessionId, onlyTurn) {
    const q = this.queues.get(sessionId);
    const wasBusy = Boolean(q?.busy);
    if (q) {
      if (onlyTurn !== void 0) {
        q.pending = q.pending.filter((item) => item.turn !== onlyTurn);
        if (q.activeTurn !== onlyTurn) return;
        q.epoch++;
        for (const item of q.pending) item.epoch = q.epoch;
      } else {
        this.clearBackoff(q);
        q.epoch++;
        q.pending.length = 0;
      }
    }
    const othersBusy = [...this.queues].some(([sid, other]) => sid !== sessionId && other.busy);
    if (wasBusy && !othersBusy) this.engine.interrupt?.();
  }
  /** 会话退出/被抢占时彻底清理其队列（防止 Map 长期累积）。 */
  prune(sessionId) {
    const q = this.queues.get(sessionId);
    if (q) {
      this.clearBackoff(q);
      q.epoch++;
      q.pending.length = 0;
    }
    this.openTurns.delete(sessionId);
    this.queues.delete(sessionId);
  }
  async pump(sessionId, q) {
    if (this.closed || q.busy || q.backoffTimer !== void 0) return;
    q.busy = true;
    try {
      while (q.pending.length > 0) {
        if (this.closed) break;
        const item = q.pending.shift();
        q.activeTurn = item.turn;
        const MAX_SYNTH_ATTEMPTS = 3;
        const startedAt = Date.now();
        let buf = null;
        let frameMime = null;
        for (let attempt = 0; attempt < MAX_SYNTH_ATTEMPTS; attempt++) {
          if (item.epoch !== q.epoch) break;
          if (this.closed) break;
          try {
            const withMime = this.engine.synthesizeWithMime;
            if (withMime) {
              const r = await withMime.call(this.engine, item.text);
              buf = r.buf;
              frameMime = r.mime;
            } else {
              buf = await this.engine.synthesize(item.text);
            }
            break;
          } catch (e) {
            console.warn(`[dsh-voice-mode] synthesis failed (${attempt + 1}/${MAX_SYNTH_ATTEMPTS}): ${redactSecrets(e)}`);
            if (item.epoch !== q.epoch || this.closed) break;
            const sleepMs = 400 * (attempt + 1);
            if (attempt < MAX_SYNTH_ATTEMPTS - 1 && Date.now() - startedAt + sleepMs < this.synthBudgetMs) {
              try {
                this.onRetry?.(sessionId, attempt + 2, MAX_SYNTH_ATTEMPTS);
              } catch {
              }
              await this.retrySleep(sleepMs);
            } else {
              break;
            }
          }
        }
        if (this.closed) break;
        if (item.epoch !== q.epoch) continue;
        if (buf === null) {
          q.failStreak++;
          this.onSkip?.(sessionId, item.text, q.failStreak);
          if (q.failStreak >= 2) {
            q.errorNotified = true;
            break;
          }
          continue;
        }
        if (isEmptyAudio(buf)) continue;
        q.errorNotified = false;
        q.failStreak = 0;
        q.backoff = 0;
        const sentenceId = this.seq++;
        const mime = frameMime ?? this.engine.mime;
        const dataFrame = {
          sessionId,
          turn: item.turn,
          sentenceId,
          chunkId: 0,
          final: false,
          audio: buf.toString("base64"),
          mime
        };
        for (const fn of this.listeners) {
          try {
            fn(dataFrame);
          } catch {
          }
        }
        const finalFrame = {
          sessionId,
          turn: item.turn,
          sentenceId,
          chunkId: 1,
          final: true,
          text: item.text,
          audio: "",
          mime
        };
        for (const fn of this.listeners) {
          try {
            fn(finalFrame);
          } catch {
          }
        }
      }
    } catch (e) {
      console.warn(`[dsh-voice-mode] TTS unavailable: sid=${sessionId} err=${redactSecrets(e)}`);
      if (!q.errorNotified) {
        q.errorNotified = true;
        this.onError?.(sessionId);
      }
    } finally {
      q.activeTurn = void 0;
      q.busy = false;
      if (this.queues.get(sessionId) !== q) return;
      if (this.closed) return;
      if (q.pending.length === 0) {
        if (!this.openTurns.has(sessionId)) {
          try {
            this.onIdle?.(sessionId);
          } catch {
          }
        }
        if (!this.openTurns.has(sessionId)) this.queues.delete(sessionId);
      } else {
        const delay = q.errorNotified ? Math.max(1e3, q.backoff) : 0;
        q.backoff = Math.min(8e3, delay + 1e3);
        if (delay > 0) {
          const timer = setTimeout(() => {
            this.backoffTimers.delete(timer);
            if (q.backoffTimer === timer) q.backoffTimer = void 0;
            void this.pump(sessionId, q);
          }, delay);
          q.backoffTimer = timer;
          this.backoffTimers.add(timer);
        } else void this.pump(sessionId, q);
      }
    }
  }
  async close() {
    this.closed = true;
    this.openTurns.clear();
    for (const q of this.queues.values()) q.backoffTimer = void 0;
    for (const timer of this.backoffTimers) clearTimeout(timer);
    this.backoffTimers.clear();
    for (const entry of this.retryTimers) {
      clearTimeout(entry.timer);
      entry.resolve();
    }
    this.retryTimers.clear();
    await this.engine.close();
  }
};

// src/tts-local.ts
import { fork as fork2 } from "node:child_process";

// src/tts-runtime.ts
import { spawnSync } from "node:child_process";
var probeNode = (command, env) => {
  try {
    const r = spawnSync(
      command,
      ["-p", "JSON.stringify([process.versions.node, !!process.versions.electron, process.execPath])"],
      { env, encoding: "utf8", timeout: 5e3, windowsHide: true }
    );
    if (r.status !== 0) return null;
    const [version, electron, execPath] = JSON.parse(r.stdout.trim());
    return !electron && Number.parseInt(version, 10) >= 18 && typeof execPath === "string" ? execPath : null;
  } catch {
    return null;
  }
};
var NATIVE_RUNTIME_UNAVAILABLE = 'Local Kokoro cannot run inside the Electron-based desktop host (native add-on blocked: "External buffers are not allowed"). Install Node.js >= 18 on PATH (or set DSHVM_NODE to its path), or switch the read-aloud engine to Edge or VITS.';
var NativeRuntimeUnavailableError = class extends Error {
  code = "kokoro_needs_node";
  constructor() {
    super(NATIVE_RUNTIME_UNAVAILABLE);
    this.name = "NativeRuntimeUnavailableError";
  }
};
var cached;
function resolveNativeRuntime(opts = {}) {
  const env = opts.env ?? process.env;
  const useCache = opts.useCache ?? opts.env === void 0;
  if (useCache && cached !== void 0) return cached;
  const electron = opts.electron ?? !!process.versions.electron;
  let result;
  if (!electron) {
    result = { env };
  } else {
    const childEnv = { ...env };
    delete childEnv.ELECTRON_RUN_AS_NODE;
    const probe = opts.probe ?? probeNode;
    const candidates = [env.DSHVM_NODE, "node"].filter((c) => typeof c === "string" && c.length > 0);
    let execPath = null;
    for (const c of candidates) {
      execPath = probe(c, childEnv);
      if (execPath) break;
    }
    result = execPath ? { execPath, env: childEnv } : null;
  }
  if (useCache && result !== null) cached = result;
  return result;
}

// src/tts-local.ts
import { fileURLToPath as fileURLToPath3 } from "node:url";
import { join as join5 } from "node:path";
var TTS_MODEL_REPO = "csukuangfj/sherpa-onnx-vits-zh-ll";
var KOKORO_MODEL_DIR_INT8 = "csukuangfj/kokoro-int8-multi-lang-v1_1";
var KOKORO_MODEL_DIR_FP32 = "csukuangfj/kokoro-multi-lang-v1_1";
var kokoroModelDir = (m) => m === "fp32" ? KOKORO_MODEL_DIR_FP32 : KOKORO_MODEL_DIR_INT8;
var TTS_MODEL_FILES = [
  { file: "model.onnx", sha256: "6c349bdd73dc928234dd7bc86929748bba32cd5264d32d915bf7b7aa0595965b" },
  { file: "lexicon.txt", sha256: "b3a82f16b286c424953dea3686039e7ab465fa8e15d87ef8abd0ec69175beb21" },
  { file: "tokens.txt", sha256: "34b035b9aeb070df6188b022f29c00e0e142c7ade9f25611ced65db5e9cc8402" },
  { file: "G_multisperaker_latest.json", sha256: "f31e4bf23827c3528fdf090fd7b6fb8e63333709b80670d40fa864f1fa9fadf3" },
  { file: "date.fst", sha256: "eb8aa079ae3cb81d8f4404992f39d61a0cb990947512b5b8d1e54d1f6980e718" },
  { file: "phone.fst", sha256: "1ac2b6fa56b1442320c4de7db08353bab8963a2b57f365eebcdd3a2d3562f8d7" },
  { file: "number.fst", sha256: "743f402181fcfebf76cc2f0546b71fa26476e626fbe4e460fb7b4c3a7a8bd5bd" }
];
function voiceToSid(voice) {
  const v = String(voice ?? "").trim().toLowerCase();
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n >= 0 && n < VITS_SPEAKERS.length) return n;
  }
  const hit = VITS_SPEAKERS.find((s) => s.name.toLowerCase() === v);
  return hit ? hit.sid : 0;
}
function kokoroVoiceToSid(voice) {
  const v = String(voice ?? "").trim().toLowerCase();
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n >= 0 && n <= KOKORO_VOICES.length - 1) return n;
  }
  const hit = KOKORO_VOICES.find((s) => s.name.toLowerCase() === v);
  return hit ? hit.sid : 48;
}
function floatToPcm16(samples) {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(s < 0 ? s * 32768 : s * 32767, i * 2);
  }
  return buf;
}
function pcmToWav(pcm, sampleRate) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
var VITS_SPEC = {
  files: TTS_MODEL_FILES,
  workerPaths: (dir) => ({
    model: join5(dir, "model.onnx"),
    lexicon: join5(dir, "lexicon.txt"),
    tokens: join5(dir, "tokens.txt"),
    date: join5(dir, "date.fst"),
    phone: join5(dir, "phone.fst"),
    number: join5(dir, "number.fst")
  }),
  defaultVoice: "suyingxue",
  toSid: voiceToSid
};
var KOKORO_SHARED_FILES = [
  { file: "voices.bin", sha256: "e64a5a581d8c2a350d848f51c3121657cd83aa07ed6109172177345874a7244c" },
  { file: "tokens.txt", sha256: "931ab2df2400cd65d580a22402024c2347ced8ae9ea300e545144b1aacc48e14" },
  { file: "lexicon-us-en.txt", sha256: "7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14" },
  { file: "lexicon-zh.txt", sha256: "11111d8cd695fba2ace1367a1d0a708b586e6ef5c1f9be91da5d7eef129b651c" },
  { file: "date-zh.fst", sha256: "eb8aa079ae3cb81d8f4404992f39d61a0cb990947512b5b8d1e54d1f6980e718" },
  { file: "number-zh.fst", sha256: "743f402181fcfebf76cc2f0546b71fa26476e626fbe4e460fb7b4c3a7a8bd5bd" },
  { file: "phone-zh.fst", sha256: "1ac2b6fa56b1442320c4de7db08353bab8963a2b57f365eebcdd3a2d3562f8d7" }
];
var kokoroWorkerPaths = (dir, modelFile) => ({
  model: join5(dir, modelFile),
  voices: join5(dir, "voices.bin"),
  tokens: join5(dir, "tokens.txt"),
  lexicon: [join5(dir, "lexicon-us-en.txt"), join5(dir, "lexicon-zh.txt")].join(","),
  date: join5(dir, "date-zh.fst"),
  phone: join5(dir, "phone-zh.fst"),
  number: join5(dir, "number-zh.fst"),
  lang: ""
});
function kokoroSpec(model) {
  const main = model === "fp32" ? { file: "model.onnx", revision: "914313412b607d95400bcd12446233fbd1248801", sha256: "acc4adc175b9d9986106cd20060329673ad5a2e12ef3c557d2d3745b694f8b38" } : { file: "model.int8.onnx", revision: "155831f1b4ba23b1f5c058be6a61df90cefb2a37", sha256: "bda15858163726a492d02a9a727bc263551b86ac77f90812c4b30ff41d380e26" };
  return {
    files: [main, ...KOKORO_SHARED_FILES.map((f) => ({ ...f, revision: main.revision }))],
    workerPaths: (dir) => kokoroWorkerPaths(dir, main.file),
    defaultVoice: "zf_xiaobei",
    toSid: kokoroVoiceToSid
  };
}
var CALL_TIMEOUT_MS = 12e4;
function createSherpaLocalEngine(options) {
  const { cacheDir, modelHost, allowCustomHost, broadcast } = options;
  let downloadProgress = null;
  const trackedBroadcast = (event, payload) => {
    if (event === "asr-progress" && payload && typeof payload === "object") {
      const pr = payload;
      if (typeof pr.file === "string" && typeof pr.percent === "number") {
        downloadProgress = { file: pr.file, percent: Math.min(100, Math.max(0, pr.percent)) };
      }
    }
    broadcast(event, payload);
  };
  const kokoroModel = options.model ?? "int8";
  const spec = options.kind === "kokoro" ? kokoroSpec(kokoroModel) : VITS_SPEC;
  const repoName = options.kind === "kokoro" ? kokoroModelDir(kokoroModel) : TTS_MODEL_REPO;
  const repoDir = join5(cacheDir, repoName);
  const workerPath = fileURLToPath3(new URL("./tts-vits-worker.cjs", import.meta.url));
  let child = null;
  let childInit = false;
  let closed = false;
  const dlAbort = new AbortController();
  let starting = false;
  let initInterrupted = false;
  const respawnChild = async (userInterrupt = false) => {
    if (starting && userInterrupt) initInterrupted = true;
    if (child) {
      child.kill();
      child = null;
    }
    childInit = false;
    if (!starting) ready = null;
  };
  let voice = spec.defaultVoice;
  let speed = 1;
  let ready = null;
  let engineLoading = false;
  const localStatus = localModelStatus(repoDir, spec.files);
  let engineError;
  let engineErrorCode;
  let nextId = 1;
  const pending = /* @__PURE__ */ new Map();
  const call = (msg, timeoutMs = CALL_TIMEOUT_MS) => new Promise((resolve, reject) => {
    if (!child) {
      reject(new Error("tts child not running"));
      return;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      reject(new Error(`tts child call timeout: ${String(msg.type)}`));
      if (msg.type !== "close") void respawnChild();
    }, timeoutMs);
    pending.set(id, {
      owner: child,
      resolve: (r) => (clearTimeout(timer), resolve(r)),
      reject: (e) => (clearTimeout(timer), reject(e))
    });
    child.send({ id, ...msg });
  });
  const rejectAll = (e, owner) => {
    for (const [id, p2] of pending) {
      if (owner && p2.owner !== owner) continue;
      pending.delete(id);
      p2.reject(e);
    }
  };
  let initFailUntil = 0;
  let initFailError = null;
  const initCooldownMs = options.initFailureCooldownMs ?? 6e4;
  const ensureReady = () => {
    if (ready && child) return ready;
    if (ready && !child && !starting) ready = null;
    if (Date.now() < initFailUntil) {
      return Promise.reject(initFailError ?? new Error("local TTS engine is in failure cooldown"));
    }
    if (!ready) {
      ready = (async () => {
        starting = true;
        initInterrupted = false;
        engineLoading = true;
        engineError = void 0;
        engineErrorCode = void 0;
        downloadProgress = null;
        try {
          if (closed) return;
          if (!child || !childInit) {
            for (const f of spec.files) {
              const ok = await ensureModelFile({
                repo: repoName,
                repoDir,
                spec: f,
                primaryHost: modelHost(),
                allowCustomHost,
                broadcast: trackedBroadcast,
                signal: dlAbort.signal
              });
              if (closed) return;
              if (!ok) throw new Error("local TTS model download/verify failed: " + f.file);
            }
            if (!child) {
              const runtime = options.kind === "kokoro" ? resolveNativeRuntime() : { env: process.env };
              if (!runtime) throw new NativeRuntimeUnavailableError();
              child = fork2(workerPath, [], {
                stdio: ["ignore", "ignore", "pipe", "ipc"],
                ...runtime.execPath ? { execPath: runtime.execPath, env: runtime.env } : {}
              });
              const me = child;
              let stderrTail = "";
              child.stderr?.on("data", (chunk) => {
                stderrTail += String(chunk);
                const lines = stderrTail.split("\n");
                stderrTail = lines.pop() ?? "";
                for (const line of lines) {
                  const s = line.trim();
                  if (!s) continue;
                  if (/Skip unknown phonemes/.test(s)) continue;
                  console.error(`[tts-worker:${options.kind}] ${s}`);
                }
              });
              child.on("message", (m) => {
                const p2 = pending.get(m.id);
                if (!p2) return;
                pending.delete(m.id);
                if (m.ok) p2.resolve(m);
                else p2.reject(new Error(m.error ?? "tts child error"));
              });
              child.on("error", (e) => {
                rejectAll(e instanceof Error ? e : new Error(String(e)), me);
                if (child !== me) return;
                child = null;
                childInit = false;
                if (!starting) ready = null;
              });
              child.on("exit", (code) => {
                rejectAll(new Error(`tts child exited with code ${code}`), me);
                if (child !== me) return;
                child = null;
                childInit = false;
                if (!starting) ready = null;
              });
            }
            if (!childInit) {
              const init = await call({ type: "init", kind: options.kind, paths: spec.workerPaths(repoDir) });
              if (closed) return;
              if (!init.ok) throw new Error(init.error ?? "tts child init failed");
              childInit = true;
            }
          }
          broadcast("tts-ready", { engine: options.kind, worker: true });
        } catch (e) {
          engineError = e instanceof Error ? e.message : String(e);
          engineErrorCode = e instanceof NativeRuntimeUnavailableError ? e.code : void 0;
          throw e;
        } finally {
          engineLoading = false;
          starting = false;
          downloadProgress = null;
        }
      })().then(
        (v) => {
          return v;
        },
        (e) => {
          ready = null;
          if (!initInterrupted && !closed) {
            initFailUntil = Date.now() + initCooldownMs;
            initFailError = e instanceof Error ? e : new Error(String(e));
          }
          throw e;
        }
      );
    }
    return ready;
  };
  return {
    mime: "audio/wav",
    updateVoice(nextVoice, nextRate) {
      voice = nextVoice || voice;
      if (typeof nextRate === "number" && Number.isFinite(nextRate)) {
        speed = Math.min(2, Math.max(0.5, nextRate));
      }
    },
    status() {
      const local = localStatus(!starting && !closed);
      const loading = engineLoading || local.loading;
      return {
        engine: options.kind,
        ready: childInit === true,
        loading,
        error: engineError,
        errorCode: engineErrorCode,
        progress: downloadProgress ?? void 0,
        local: {
          repo: repoName,
          ready: local.ready,
          loading,
          error: engineError,
          files: local.files
        }
      };
    },
    // 设置面板「下载」按钮：无文本也触发模型下载 + 子进程初始化（与首次合成路径一致）。
    prepare: () => {
      initFailUntil = 0;
      initFailError = null;
      return ensureReady();
    },
    async synthesize(text, opts = {}) {
      if (closed) throw new Error("local TTS engine closed");
      await ensureReady();
      if (closed) throw new Error("local TTS engine closed");
      const sid = spec.toSid(opts.voice ?? voice);
      const spd = typeof opts.rate === "number" && Number.isFinite(opts.rate) ? Math.min(2, Math.max(0.5, opts.rate)) : speed;
      const segments = parseEmotionTags(text);
      if (segments.length === 0) {
        return Buffer.alloc(0);
      }
      const chunks = [];
      let resolvedSampleRate = 0;
      let needsRespawn = true;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const preBreak = seg.preBreakMs ?? 0;
        let res = await call({ type: "synth", text: seg.text, sid, speed: spd });
        if (!res.ok && /Aborted/.test(res.error ?? "") && needsRespawn) {
          await respawnChild();
          res = await call({ type: "synth", text: seg.text, sid, speed: spd });
          needsRespawn = false;
        }
        if (!res.ok) throw new Error(res.error ?? "local TTS synthesis failed");
        if (typeof res.samples !== "string" || res.samples.length === 0) continue;
        const bytes = Buffer.from(res.samples, "base64");
        const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
        if (samples.length === 0) continue;
        const sr = res.sampleRate || 16e3;
        if (!resolvedSampleRate) resolvedSampleRate = sr;
        if (seg.whisper) {
          for (let j = 0; j < samples.length; j++) samples[j] *= 0.5;
        }
        chunks.push(samples);
        if (preBreak > 0 && resolvedSampleRate) {
          chunks.push(new Float32Array(Math.round(resolvedSampleRate * preBreak / 1e3)));
        }
      }
      if (chunks.length === 0) {
        return Buffer.alloc(0);
      }
      const total = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      return pcmToWav(floatToPcm16(merged), resolvedSampleRate || 16e3);
    },
    async close() {
      closed = true;
      dlAbort.abort();
      const c = child;
      if (c) {
        try {
          await call({ type: "close" }, 100);
        } catch {
        }
        try {
          c.kill();
        } catch {
        }
      }
      child = null;
      childInit = false;
      ready = null;
    },
    interrupt() {
      void respawnChild(true);
    }
  };
}
function createSherpaVitsEngine(options) {
  return createSherpaLocalEngine({ ...options, kind: "vits" });
}
function createSherpaKokoroEngine(options) {
  return createSherpaLocalEngine({ ...options, kind: "kokoro" });
}

// src/security.ts
import { isIP } from "node:net";
var LOOPBACK_ADDRESSES = /* @__PURE__ */ new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
function normalizeIp(raw) {
  const ip = raw.trim();
  if (ip.length > 45 || ip.includes("%")) return "";
  const family = isIP(ip);
  if (family !== 6) return family === 4 ? ip : "";
  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}
function resolveClient(req, trustedProxies = (process.env.DSHVM_TRUSTED_PROXIES ?? "").split(",")) {
  const remote = normalizeIp(req.socket.remoteAddress ?? "");
  const socketLoopback = LOOPBACK_ADDRESSES.has(remote);
  const direct = { key: remote || "unknown", socketLoopback, proxied: false, clientLoopback: socketLoopback };
  const header = req.headers["x-forwarded-for"];
  if (!remote || !header) return direct;
  const trusted = new Set(LOOPBACK_ADDRESSES);
  for (const raw of trustedProxies) {
    const ip = normalizeIp(raw);
    if (ip) trusted.add(ip);
  }
  if (!trusted.has(remote)) return direct;
  const chain = Array.isArray(header) ? header.join(",") : header;
  let end = chain.length;
  while (end > 0) {
    const start = chain.lastIndexOf(",", end - 1) + 1;
    const ip = normalizeIp(chain.slice(start, end));
    end = start - 1;
    if (!ip) return direct;
    if (!trusted.has(ip)) return { key: ip, socketLoopback, proxied: true, clientLoopback: false };
  }
  return direct;
}
function isLoopbackRequest(req) {
  const addr = req.socket.remoteAddress ?? "";
  return LOOPBACK_ADDRESSES.has(addr);
}
function sameOriginRequest(req) {
  const sfs = req.headers["sec-fetch-site"];
  if (typeof sfs === "string" && sfs.toLowerCase() === "cross-site") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const xfh = req.headers["x-forwarded-host"];
    const host = (typeof xfh === "string" && xfh ? xfh.split(",")[0].trim() : "") || req.headers.host;
    if (!host) return false;
    return originHost === host;
  } catch {
    return false;
  }
}
var RateLimiter = class {
  buckets = /* @__PURE__ */ new Map();
  /** 每个 key 的窗口（回收到期键时按桶自身窗口判断；修复短窗请求误清长窗桶，2026-11-20 复核）。 */
  windows = /* @__PURE__ */ new Map();
  maxKeys;
  constructor(maxKeys = 1e4) {
    this.maxKeys = maxKeys;
  }
  /** 命中一次；返回是否允许。maxHits 次 / windowMs 毫秒。 */
  hit(key, maxHits, windowMs) {
    const now = Date.now();
    const cutoff = now - windowMs;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxKeys) this.prune(now);
      if (this.buckets.size >= this.maxKeys) return false;
      bucket = [];
      this.buckets.set(key, bucket);
    }
    const prevWindow = this.windows.get(key) ?? 0;
    if (windowMs > prevWindow) this.windows.set(key, windowMs);
    while (bucket.length > 0 && bucket[0] <= cutoff) bucket.shift();
    if (bucket.length >= maxHits) return false;
    bucket.push(now);
    return true;
  }
  /** 定期清理（由调用方在低频路径触发即可）：每个桶按自身窗口判断是否全过期。 */
  prune(now = Date.now(), fallbackWindowMs = 6e4) {
    for (const [key, bucket] of this.buckets) {
      const cutoff = now - (this.windows.get(key) ?? fallbackWindowMs);
      while (bucket.length > 0 && bucket[0] <= cutoff) bucket.shift();
      if (bucket.length === 0) {
        this.buckets.delete(key);
        this.windows.delete(key);
      }
    }
  }
};

// src/strings.ts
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

// src/llm-correct.ts
var clean = (v) => typeof v === "string" ? v.trim() : "";
async function correctText(ctx, text, lang, override) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return text;
  try {
    const llm = ctx?.get?.("llm");
    if (!llm || typeof llm.stream !== "function") return text;
    const overrideProvider = clean(override?.provider);
    const overrideModel = clean(override?.model);
    const explicit = overrideProvider && overrideModel;
    const sel = explicit ? void 0 : ctx?.get?.("agentDefaultModel")?.currentSelection?.();
    const provider = explicit ? overrideProvider : clean(sel?.provider);
    const model = explicit ? overrideModel : clean(sel?.model);
    if (!provider || !model) return text;
    const reasoningEffort = clean(override?.reasoningEffort);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error("llm correction timeout")), 1e4);
    const maxAllowed = Math.max(trimmed.length * 3, trimmed.length + 24);
    let out = "";
    try {
      const req = {
        provider,
        model,
        system: correctionSystem(lang),
        signal: ac.signal,
        messages: [{ role: "user", content: [{ type: "text", text: trimmed }] }]
      };
      if (reasoningEffort) req.reasoningEffort = reasoningEffort;
      const stream = llm.stream(req);
      for await (const chunk of stream) {
        if (chunk && chunk.type === "text-delta" && typeof chunk.text === "string") {
          out += chunk.text;
          if (out.length > maxAllowed + 32) {
            ac.abort(new Error("llm correction output exceeded max length"));
            return text;
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
    return applyCorrectionGuards(text, out);
  } catch (e) {
    console.warn(`[dsh-voice-mode] llm correction failed: ${redactSecrets(e)}`);
    return text;
  }
}

// src/audio-format.ts
function sniffAudioMime2(buf, fallback) {
  if (buf.length === 0) return fallback;
  if (buf[0] === 255) {
    if (buf.length >= 7 && (buf[1] & 246) === 240) return "audio/aac";
    if (buf.length >= 3 && (buf[1] & 224) === 224 && (buf[1] & 24) !== 8 && ((buf[1] & 6) === 2 || (buf[1] & 6) === 4) && (buf[2] & 240) !== 240 && (buf[2] & 12) !== 12) {
      return "audio/mpeg";
    }
    return fallback;
  }
  return sniffAudioMime(buf) ?? fallback;
}

// src/online-tts.ts
var CUSTOM_PRESET_ID = "custom";
var trim = (v) => typeof v === "string" ? v.trim() : "";
function lookupPreset(presetId) {
  const id = trim(presetId);
  if (!id || id === CUSTOM_PRESET_ID) return null;
  return Object.hasOwn(OPENAI_PRESETS, id) ? OPENAI_PRESETS[id] : null;
}
function resolveOnlineTts(overrides, config) {
  const preset = lookupPreset(overrides.presetId);
  const settingBase = trim(overrides.baseUrl);
  const presetBase = trim(preset?.baseUrl);
  const configBase = trim(config.baseUrl);
  const baseUrl = settingBase || presetBase || configBase;
  const settingModel = trim(overrides.model);
  const presetModel = trim(preset?.model);
  const configModel = trim(config.model);
  const model = settingModel || presetModel || configModel;
  const settingVoice = trim(overrides.voice);
  const presetVoice = trim(preset?.voice);
  const configVoice = trim(config.voice);
  const voice = settingVoice || presetVoice || configVoice;
  const settingKey = trim(overrides.apiKey);
  const presetId = trim(overrides.presetId);
  const settingsPresetKey = preset !== null && presetId && Object.hasOwn(overrides.apiKeys ?? {}, presetId) && typeof overrides.apiKeys?.[presetId] === "string" ? trim(overrides.apiKeys?.[presetId]) : "";
  const presetKey = presetId && presetId !== "__proto__" && presetId !== "constructor" && presetId !== "prototype" && config.apiKeys && Object.hasOwn(config.apiKeys, presetId) && typeof config.apiKeys[presetId] === "string" ? trim(config.apiKeys[presetId]) : "";
  const configKey = trim(config.apiKey);
  const apiKey = settingsPresetKey || settingKey || presetKey || configKey;
  return {
    responseFormat: config.responseFormat ?? preset?.responseFormat ?? "mp3",
    presetId,
    baseUrl,
    model,
    voice,
    apiKey,
    from: {
      baseUrl: settingBase ? "settings" : presetBase ? "preset" : configBase ? "config" : "none",
      model: settingModel ? "settings" : presetModel ? "preset" : configModel ? "config" : "none",
      voice: settingVoice ? "settings" : presetVoice ? "preset" : configVoice ? "config" : "none",
      apiKey: settingsPresetKey ? "settingsPreset" : settingKey ? "settings" : presetKey ? "presetKey" : configKey ? "configKey" : "none"
    }
  };
}

// src/tts-openai.ts
var MIME = { mp3: "audio/mpeg", wav: "audio/wav" };
var MAX_AUDIO_BYTES2 = 16 * 1024 * 1024;
var MAX_ERROR_BYTES2 = 8 * 1024;
async function readResponseBytes(res, maxBytes, truncate) {
  const lenHeader = Number(res.headers.get("content-length") ?? 0);
  if (!truncate && Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    await res.body?.cancel().catch(() => void 0);
    throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
  }
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        if (total + value.byteLength > maxBytes) {
          if (truncate) {
            const take = maxBytes - total;
            if (take > 0) chunks.push(value.subarray(0, take));
            await reader.cancel().catch(() => void 0);
            break;
          }
          await reader.cancel().catch(() => void 0);
          throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
        }
        chunks.push(value);
        total += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) {
    if (truncate) return buf.subarray(0, maxBytes);
    throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
  }
  return buf;
}
var OpenAiTtsError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "OpenAiTtsError";
    this.code = code;
  }
};
function speechUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new OpenAiTtsError("openai_bad_url", "baseUrl must be http(s)");
  }
  if (url.username || url.password) {
    throw new OpenAiTtsError("openai_bad_url", "baseUrl must not include credentials");
  }
  const noSlash = url.pathname.replace(/\/+$/, "");
  const base = noSlash.endsWith("/audio/speech") ? noSlash.slice(0, -"/audio/speech".length) : noSlash;
  url.pathname = `${base}/audio/speech`;
  return url.toString();
}
var OpenAiTtsEngine = class {
  voice;
  rate;
  url;
  configError;
  format;
  timeoutMs;
  cooldownMs;
  fetchImpl;
  now;
  fallbackEngine = null;
  inflight = /* @__PURE__ */ new Set();
  closed = false;
  downUntil = 0;
  lastError;
  lastMime;
  options;
  constructor(options) {
    this.options = options;
    let url = null;
    try {
      if (!options.baseUrl.trim() || !options.model.trim()) throw new OpenAiTtsError("openai_not_configured", "openaiTts.baseUrl and openaiTts.model are required");
      url = speechUrl(options.baseUrl);
    } catch (e) {
      this.configError = e instanceof OpenAiTtsError ? e : new OpenAiTtsError("openai_bad_url", String(e));
    }
    this.url = url;
    this.lastError = this.configError;
    this.voice = options.voice;
    this.format = options.responseFormat ?? "mp3";
    this.timeoutMs = options.timeoutMs ?? 8e3;
    this.cooldownMs = options.cooldownMs ?? 3e4;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.lastMime = MIME[this.format];
  }
  /** 最近一次成功合成所用格式（远程或回退引擎的 MIME 可能不同；并发请用 synthesizeWithMime）。 */
  get mime() {
    return this.lastMime;
  }
  updateVoice(voice, rate) {
    this.voice = voice.trim() || this.options.voice;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  async synthesize(text, options = {}) {
    return (await this.synthesizeWithMime(text, options)).buf;
  }
  /** 合成并**随结果返回**本句专属 MIME（B6：不从共享 this.lastMime 事后回读，并发异构容器不串味）。 */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    const input = stripEmotionTags(text).replace(/\s+/g, " ").trim();
    if (input === "") return { buf: Buffer.alloc(0), mime: this.lastMime };
    if (this.now() >= this.downUntil) {
      try {
        const res = await this.remote(input, options);
        this.lastError = void 0;
        return res;
      } catch (e) {
        if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
        if (e.name === "AbortError" && !(e instanceof OpenAiTtsError)) throw e;
        const err = e instanceof OpenAiTtsError ? e : new OpenAiTtsError("openai_unreachable", String(e));
        this.lastError = err;
        this.downUntil = this.now() + this.cooldownMs;
        if (!this.options.fallback) throw err;
        console.warn(`[dsh-voice-mode] remote TTS failed, using the local fallback for ${this.cooldownMs} ms: ${redactSecrets(err)}`);
      }
    }
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    return this.viaFallback(text, options);
  }
  async remote(input, options) {
    if (this.url === null) throw this.configError;
    const body = {
      model: this.options.model,
      input,
      response_format: this.format
    };
    const voice = (options.voice || this.voice || "").trim();
    if (voice) body.voice = voice;
    const rate = options.rate ?? this.rate;
    if (rate !== void 0 && rate > 0 && rate !== 1) body.speed = rate;
    if (this.options.instructions) body.instructions = this.options.instructions;
    const headers = { "content-type": "application/json" };
    if (this.options.apiKey) headers.authorization = `Bearer ${this.options.apiKey}`;
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, this.timeoutMs);
    this.inflight.add(ac);
    try {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ac.signal,
        redirect: "error"
      });
      if (!res.ok) {
        const rawErr = await readResponseBytes(res, MAX_ERROR_BYTES2, true).then((b) => b.toString("utf8"), () => "");
        const detail = redactBodySnippet(rawErr);
        throw new OpenAiTtsError("openai_http_error", `HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
      }
      const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
      const buf = await readResponseBytes(res, MAX_AUDIO_BYTES2, false);
      if (buf.length === 0) throw new OpenAiTtsError("openai_empty_audio", "empty audio");
      const sniffed = sniffAudioMime2(buf, "");
      let mime;
      if (sniffed) {
        mime = sniffed;
      } else if (ctype.startsWith("audio/")) {
        const head = buf.subarray(0, 64).toString("utf8").trimStart();
        if (head.startsWith("<") || head.startsWith("{") || head.startsWith("[")) {
          throw new OpenAiTtsError("openai_bad_payload", "audio content-type but textual body");
        }
        mime = ctype.split(";")[0].trim();
      } else {
        throw new OpenAiTtsError("openai_bad_payload", `non-audio response (content-type: ${ctype || "none"})`);
      }
      this.lastMime = mime;
      return { buf, mime };
    } catch (e) {
      if (timedOut) throw new OpenAiTtsError("openai_timeout", `no audio within ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
      this.inflight.delete(ac);
    }
  }
  async viaFallback(text, options) {
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    if (!this.options.fallback) {
      throw this.lastError ?? new OpenAiTtsError("openai_unreachable", "remote TTS unavailable");
    }
    this.fallbackEngine ??= this.options.fallback();
    const fb = this.fallbackEngine;
    const rateOpt = { rate: options.rate ?? this.rate };
    const res = fb.synthesizeWithMime ? await fb.synthesizeWithMime(text, rateOpt) : { buf: await fb.synthesize(text, rateOpt), mime: fb.mime };
    this.lastMime = res.mime;
    return res;
  }
  interrupt() {
    for (const ac of this.inflight) ac.abort();
    this.inflight.clear();
    this.fallbackEngine?.interrupt?.();
  }
  status() {
    const fallingBack = this.now() < this.downUntil;
    return {
      engine: "openai",
      // 未配置（baseUrl/model 缺失）即非就绪：ready 与 error 必须一致，
      // 不得出现 ready=true 却带 openai_not_configured 的矛盾态。
      ready: !fallingBack && !this.configError,
      loading: false,
      error: this.lastError?.message,
      errorCode: this.lastError?.code,
      // 2026-11-20 UX：只回布尔——状态卡据此提示「缺 API Key」，绝不回传 key。
      keyPresent: Boolean(this.options.apiKey && this.options.apiKey.trim().length > 0)
    };
  }
  async close() {
    this.closed = true;
    this.interrupt();
    const fb = this.fallbackEngine;
    this.fallbackEngine = null;
    await fb?.close();
  }
};
function presetRequiresKey(presetId) {
  if (!presetId) return false;
  if (!Object.prototype.hasOwnProperty.call(OPENAI_PRESETS, presetId)) return false;
  return !presetId.startsWith("selfhosted-");
}
var SILICONFLOW_SYSTEM_VOICES2 = ["alex", "benjamin", "charles", "david", "anna", "bella", "claire", "diana"];
var OPENAI_API_VOICES2 = ["alloy", "ash", "ballad", "coral", "echo", "fable", "marin", "cedar", "nova", "onyx", "sage", "shimmer"];
var DAFEIYU_OFFICIAL_VOICES = [
  "deepseek",
  "claude",
  "gemini2",
  "gpt2",
  "gemini",
  "gpt",
  "fish-ad-xuejie",
  "fish-wenrou-dongting-nvsheng",
  "fish-sp-yujieyin",
  "qwen-cute-zh"
];
var OPENAI_PRESETS = {
  "siliconflow-cosyvoice2": {
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "FunAudioLLM/CosyVoice2-0.5B",
    voice: "FunAudioLLM/CosyVoice2-0.5B:alex",
    voices: SILICONFLOW_SYSTEM_VOICES2.map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`)
  },
  "siliconflow-fish": {
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "fishaudio/fish-speech-1.5",
    voice: "fishaudio/fish-speech-1.5:anna",
    voices: SILICONFLOW_SYSTEM_VOICES2.map((v) => `fishaudio/fish-speech-1.5:${v}`)
  },
  // 已核对 https://tts.licoai.tech/openapi.json：POST /tts-api/v1/audio/speech 必填 model、input、voice，
  // 支持 mp3 和 wav，speed 范围 0.5–2.0。沿用插件默认的 mp3。
  "dafeiyu-tts": {
    baseUrl: "https://tts.licoai.tech/tts-api/v1",
    model: "drama-3-tts",
    voice: "deepseek",
    voices: [...DAFEIYU_OFFICIAL_VOICES]
  },
  // Legacy default delisted. Users choose a replacement and its voice in settings.
  "openrouter-openai": {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini-tts-2025-12-15",
    voice: "alloy",
    voices: [...OPENAI_API_VOICES2]
  },
  // OpenAI 官方（docs: /v1/audio/speech，模型 gpt-4o-mini-tts，官方推荐 marin/cedar 音质最佳）。
  "openai-official": {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini-tts",
    voice: "marin",
    voices: [...OPENAI_API_VOICES2]
  },
  // 自建示例（本机地址为占位；无鉴权时 key 留空即可）：
  //   Kokoro-FastAPI / LocalAI 的 OpenAI 兼容面，Kokoro 音色名取自本插件本地目录（zf_xiaobei 等）。
  //   仅收录命名中文音色（与本地 Kokoro 一致）；其余 100+ 数字 sid 音色走「自定义手输」。
  "selfhosted-kokoro": {
    baseUrl: "http://127.0.0.1:8880/v1",
    model: "kokoro",
    voice: "zf_xiaobei",
    voices: ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi"]
  },
  // Keep the historical id for saved selections and per-preset credentials.
  "groq-playai": {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "canopylabs/orpheus-v1-english",
    voice: "autumn",
    voices: ["autumn", "diana", "hannah", "austin", "daniel", "troy"],
    responseFormat: "wav"
  },
  //   vLLM-Omni（ADR-0013 实测过 VoxCPM2 / Qwen3-TTS 部署）。音色名取决于部署的模型，保留默认 + 手输。
  "selfhosted-vllm": {
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "tts-1",
    voice: "default",
    voices: ["default"]
  }
};

// src/engine-rebuild.ts
function stableApiKeys(m) {
  if (m === null || typeof m !== "object" || Array.isArray(m)) return "";
  const rec = m;
  const keys = Object.keys(rec).filter((k) => typeof rec[k] === "string").sort();
  return JSON.stringify(keys.map((k) => [k, rec[k]]));
}
function engineRebuildReason(prev, next, engineKind, activeKokoroModel) {
  if (next.ttsEngine !== engineKind) return "engine-switch";
  if (engineKind === "mimo" && next.mimoApiKey !== prev.mimoApiKey) return "mimo-key";
  if (engineKind === "kokoro" && next.kokoroModel !== activeKokoroModel) return "kokoro-model";
  if (engineKind === "openai" && (next.openaiPreset !== prev.openaiPreset || next.openaiBaseUrl !== prev.openaiBaseUrl || next.openaiModel !== prev.openaiModel || next.openaiApiKey !== prev.openaiApiKey || stableApiKeys(next.openaiApiKeys) !== stableApiKeys(prev.openaiApiKeys))) {
    return "openai-config";
  }
  return null;
}

// src/settings-view.ts
var SECRET_SETTING_KEYS = ["openaiApiKey", "mimoApiKey", "openaiApiKeys"];
function publicSettingsView(vset, presence, fromConfig) {
  return {
    value: { ...vset, openaiApiKey: "", mimoApiKey: "", openaiApiKeys: {} },
    keys: { openaiApiKey: Boolean(presence.openaiApiKey), mimoApiKey: Boolean(presence.mimoApiKey), openaiApiKeys: boolMap(presence.openaiApiKeys) },
    keysFromConfig: {
      openaiApiKey: Boolean(fromConfig?.openaiApiKey),
      mimoApiKey: Boolean(fromConfig?.mimoApiKey),
      openaiApiKeys: boolMap(fromConfig?.openaiApiKeys)
    }
  };
}
function applyClearSecrets(patch, clearList) {
  const { clearSecrets: _ignored, ...rest } = patch;
  if (clearList !== void 0 && !Array.isArray(clearList)) {
    throw new Error("clearSecrets must be an array");
  }
  const list = clearList ?? [];
  const out = { ...rest };
  for (const item of list) {
    if (typeof item !== "string") continue;
    if (!SECRET_SETTING_KEYS.includes(item)) {
      throw new Error(`unknown secret: ${item}`);
    }
    out[item] = item === "openaiApiKeys" ? {} : "";
  }
  return out;
}
function mergePresetApiKeys(existing, patchMap, clearAll = false) {
  const out = {};
  if (!clearAll) {
    const base = readKeyMap(existing);
    for (const id of Object.keys(base)) {
      if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
      const v = base[id];
      if (typeof v === "string" && v.trim().length > 0) out[id] = v.trim();
    }
  }
  const inc = readKeyMap(patchMap);
  for (const id of Object.keys(inc)) {
    if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
    const v = inc[id];
    if (typeof v !== "string") continue;
    if (v.trim().length > 0) out[id] = v.trim();
    else delete out[id];
  }
  return out;
}
function hasSecret(value, ...fallbacks) {
  const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
  return nonEmpty(value) || fallbacks.some(nonEmpty);
}
function boolMap(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
  const out = {};
  for (const k of Object.keys(v)) out[k] = Boolean(v[k]);
  return out;
}
function readKeyMap(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
  return v;
}
function buildPresetKeyPresence(settingsMap, configMap) {
  const s = readKeyMap(settingsMap);
  const c = readKeyMap(configMap);
  const ids = /* @__PURE__ */ new Set([...Object.keys(s), ...Object.keys(c)]);
  const presence = {};
  const fromConfig = {};
  for (const id of ids) {
    if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
    presence[id] = hasSecret(s[id], c[id]);
    fromConfig[id] = hasSecret(c[id]);
  }
  return { presence, fromConfig };
}
function buildSettingsGetView(vset, config) {
  const cfgKey = hasSecret(config.openaiTts?.apiKey);
  const cfgMimo = hasSecret(config.mimoTts?.apiKey);
  const presetKeys = buildPresetKeyPresence(vset.openaiApiKeys, config.openaiTts?.apiKeys);
  return publicSettingsView(
    vset,
    {
      openaiApiKey: hasSecret(vset.openaiApiKey, config.openaiTts?.apiKey),
      mimoApiKey: hasSecret(vset.mimoApiKey, config.mimoTts?.apiKey),
      openaiApiKeys: presetKeys.presence
    },
    { openaiApiKey: cfgKey, mimoApiKey: cfgMimo, openaiApiKeys: presetKeys.fromConfig }
  );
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
function isLocalEngine(value) {
  return isLocalTtsEngine(toCoreTtsKind(value));
}
function usesBilingualSample2(value) {
  return usesBilingualSample(toCoreTtsKind(value));
}

// src/prompts.ts
var ZH = "\u3010\u8BED\u97F3\u6A21\u5F0F\u3011\u5F53\u524D\u56DE\u590D\u4F1A\u88AB\u8BED\u97F3\u6717\u8BFB\uFF0C\u8BF7\u59CB\u7EC8\u7528\u7528\u6237\u6240\u7528\u8BED\u8A00\u3001\u4EE5\u53E3\u8BED\u5316\u7684\u77ED\u53E5\u76F4\u63A5\u56DE\u7B54\uFF0C\u50CF\u9762\u5BF9\u9762\u804A\u5929\u4E00\u6837\u81EA\u7136\uFF0C\u907F\u514D\u4E66\u9762\u8BED\u548C\u957F\u96BE\u53E5\u3002\u4E0D\u8981\u4F7F\u7528\u4EFB\u4F55 Markdown \u6216\u6392\u7248\u7B26\u53F7\uFF08\u661F\u53F7\u3001\u4E0B\u5212\u7EBF\u3001\u53CD\u5F15\u53F7\u3001\u4E95\u53F7\u3001\u5217\u8868\u4E0E\u8868\u683C\u6807\u8BB0\u3001\u4EE3\u7801\u5757\u7B49\uFF09\u3002\u9700\u8981\u5206\u70B9\u8BF4\u660E\u65F6\u7528\u300C\u7B2C\u4E00\u3001\u7B2C\u4E8C\u300D\u6216\u8FDE\u8D2F\u7684\u77ED\u53E5\u8868\u8FBE\uFF1B\u9664\u975E\u7528\u6237\u660E\u786E\u8981\u6C42\uFF0C\u4E0D\u8981\u8F93\u51FA\u4EE3\u7801\u7247\u6BB5\u3001\u5B8C\u6574 URL \u6216\u5197\u957F\u5B9A\u4E49\uFF0C\u7528\u4E00\u4E24\u53E5\u8BDD\u6982\u62EC\u542B\u4E49\u5373\u53EF\u3002\u56DE\u7B54\u7B80\u6D01\u76F4\u63A5\uFF0C\u4E0D\u8981\u91CD\u590D\u548C\u5BD2\u6684\u3002\u5982\u679C\u7528\u6237\u5728\u4F60\u6717\u8BFB\u65F6\u63D2\u8BDD\uFF08\u54EA\u6015\u53EA\u662F\u300C\u55EF/\u5BF9\u300D\u8FD9\u6837\u7684\u77ED\u5E94\u7B54\uFF09\uFF0C\u7ACB\u5373\u505C\u6B62\u5F53\u524D\u53E5\uFF0C\u628A\u8BDD\u8F6E\u8BA9\u7ED9\u7528\u6237\uFF1B\u56DE\u7B54\u540E\u7559\u51FA\u505C\u987F\uFF0C\u4E0D\u8981\u8FDE\u95EE\u4E24\u4E2A\u95EE\u9898\uFF1B\u7528\u6237\u6C89\u9ED8\u65F6\u4E0D\u8981\u4E3B\u52A8\u627E\u65B0\u8BDD\u9898\u3002";
var EN = '[Voice mode] Your reply will be read aloud. Always answer in the language the user is using, in short conversational sentences, directly and naturally, as if talking face to face; avoid written-style phrasing and long, complex sentences. Do not use any Markdown or formatting symbols (asterisks, underscores, backticks, hash signs, list or table markup, code blocks, etc.). When you need to list points, say them as "first, second" or as connected short sentences; unless the user explicitly asks, do not output code snippets, full URLs or lengthy definitions \u2014 summarize the meaning in a sentence or two. Keep answers concise and direct; no repetition or pleasantries. If the user interrupts while you are being read aloud (even with a short acknowledgment like "uh-huh" or "yeah"), stop the current sentence immediately and yield the turn; leave a pause after answering and never ask two questions in a row; when the user is silent, do not bring up a new topic on your own.';
var spokenPrompt = (lang) => lang === "en" ? EN : ZH;
function normalizePromptLang(raw) {
  if (typeof raw !== "string" || raw === "" || raw.length > 32) return "zh";
  return /^zh(?:[-_]|$)/i.test(raw) ? "zh" : "en";
}
var SAMPLE_ZH = "\u4F60\u597D\uFF0C\u6B22\u8FCE\u4F7F\u7528\u8BED\u97F3\u6A21\u5F0F\u3002";
var SAMPLE_EN = "Hello, welcome to voice mode.";
var SAMPLE_BY_LANG = {
  zh: SAMPLE_ZH,
  en: SAMPLE_EN,
  ja: "\u3053\u3093\u306B\u3061\u306F\u3001\u97F3\u58F0\u30E2\u30FC\u30C9\u3078\u3088\u3046\u3053\u305D\u3002",
  ko: "\uC548\uB155\uD558\uC138\uC694, \uC74C\uC131 \uBAA8\uB4DC\uC5D0 \uC624\uC2E0 \uAC83\uC744 \uD658\uC601\uD569\uB2C8\uB2E4.",
  fr: "Bonjour, bienvenue dans le mode vocal.",
  de: "Hallo, willkommen im Sprachmodus.",
  es: "Hola, bienvenido al modo de voz.",
  pt: "Ol\xE1, bem-vindo ao modo de voz.",
  it: "Ciao, benvenuto nella modalit\xE0 vocale.",
  ru: "\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435, \u0434\u043E\u0431\u0440\u043E \u043F\u043E\u0436\u0430\u043B\u043E\u0432\u0430\u0442\u044C \u0432 \u0433\u043E\u043B\u043E\u0441\u043E\u0432\u043E\u0439 \u0440\u0435\u0436\u0438\u043C."
};
function mimoSpeedInstruction(rate) {
  return rate > 1 ? `\u8BED\u901F\u52A0\u5FEB\u5230\u7EA6 ${rate} \u500D` : `\u8BED\u901F\u653E\u6162\u5230\u7EA6 ${rate} \u500D`;
}
function previewSample(engine, voice) {
  if (usesBilingualSample2(engine)) return `${SAMPLE_ZH}${SAMPLE_EN}`;
  if (engine === "vits") return SAMPLE_ZH;
  const m = /^([a-z]{2,3})-/i.exec(voice);
  return m && SAMPLE_BY_LANG[m[1].toLowerCase()] || SAMPLE_EN;
}

// src/tts-mimo.ts
var MIME2 = {
  wav: "audio/wav",
  mp3: "audio/mpeg"
};
var MAX_JSON_BYTES = 24 * 1024 * 1024;
var MAX_ERROR_BYTES3 = 8 * 1024;
async function readMimoBytes(res, maxBytes, truncate) {
  const lenHeader = Number(res.headers.get("content-length") ?? 0);
  if (!truncate && Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    await res.body?.cancel().catch(() => void 0);
    throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
  }
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        if (total + value.byteLength > maxBytes) {
          if (truncate) {
            const take = maxBytes - total;
            if (take > 0) chunks.push(value.subarray(0, take));
            await reader.cancel().catch(() => void 0);
            break;
          }
          await reader.cancel().catch(() => void 0);
          throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
        }
        chunks.push(value);
        total += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) {
    if (truncate) return buf.subarray(0, maxBytes);
    throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
  }
  return buf;
}
var MimoTtsError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "MimoTtsError";
    this.code = code;
  }
};
var MIMO_DEFAULT_BASE_URL2 = "https://api.xiaomimimo.com/v1";
var MIMO_DEFAULT_MODEL2 = "mimo-v2.5-tts";
var MIMO_DEFAULT_VOICE2 = "mimo_default";
function mimoChatUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new MimoTtsError("mimo_bad_url", "baseUrl must be http(s)");
  }
  if (url.username || url.password) {
    throw new MimoTtsError("mimo_bad_url", "baseUrl must not include credentials");
  }
  const suffix = "/chat/completions";
  const noSlash = url.pathname.replace(/\/+$/, "");
  const base = noSlash.endsWith(suffix) ? noSlash.slice(0, -suffix.length) : noSlash;
  url.pathname = `${base}${suffix}`;
  return url.toString();
}
function extractMimoAudio(body) {
  if (typeof body !== "object" || body === null) return null;
  const choices = body.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = choices[0].message;
  if (typeof message !== "object" || message === null) return null;
  const audio = message.audio;
  if (typeof audio !== "object" || audio === null) return null;
  const data = audio.data;
  return typeof data === "string" && data.length > 0 ? data : null;
}
function decodeBase64Audio(data) {
  const raw = data.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (raw.length === 0 || raw.length % 4 === 1) {
    throw new MimoTtsError("mimo_bad_audio", "audio payload is not valid base64");
  }
  const padLen = raw.length % 4 === 0 ? 0 : 4 - raw.length % 4;
  const clean2 = padLen > 0 ? raw + "=".repeat(padLen) : raw;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean2)) {
    throw new MimoTtsError("mimo_bad_audio", "audio payload is not valid base64");
  }
  return Buffer.from(clean2, "base64");
}
var MimoTtsEngine2 = class {
  voice;
  rate;
  url;
  configError;
  format;
  timeoutMs;
  cooldownMs;
  fetchImpl;
  now;
  fallbackEngine = null;
  inflight = /* @__PURE__ */ new Set();
  closed = false;
  downUntil = 0;
  lastError;
  lastMime;
  options;
  constructor(options) {
    this.options = options;
    let url = null;
    try {
      if (!options.apiKey?.trim()) {
        throw new MimoTtsError("mimo_not_configured", "mimo apiKey is not configured");
      }
      url = mimoChatUrl(options.baseUrl?.trim() || MIMO_DEFAULT_BASE_URL2);
    } catch (e) {
      this.configError = e instanceof MimoTtsError ? e : new MimoTtsError("mimo_bad_url", "bad baseUrl");
      url = null;
    }
    this.url = url;
    this.voice = (options.voice ?? "").trim() || MIMO_DEFAULT_VOICE2;
    this.format = options.responseFormat ?? "wav";
    this.timeoutMs = options.timeoutMs ?? 8e3;
    this.cooldownMs = options.cooldownMs ?? 3e4;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.lastMime = MIME2[this.format];
  }
  get mime() {
    return this.lastMime;
  }
  updateVoice(voice, rate) {
    this.voice = voice.trim() || this.options.voice?.trim() || MIMO_DEFAULT_VOICE2;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  /** 合成并**随结果返回**本句专属 MIME（B6：不从共享 this.lastMime 事后回读，并发异构容器不串味）。 */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    const input = stripEmotionTags(text).replace(/\s+/g, " ").trim();
    if (input === "") return { buf: Buffer.alloc(0), mime: this.lastMime };
    if (this.now() >= this.downUntil) {
      try {
        const res = await this.remote(input, options);
        this.lastError = void 0;
        return res;
      } catch (e) {
        if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
        if (e.name === "AbortError" && !(e instanceof MimoTtsError)) throw e;
        const err = e instanceof MimoTtsError ? e : new MimoTtsError("mimo_unreachable", String(e));
        this.lastError = err;
        this.downUntil = this.now() + this.cooldownMs;
        if (!this.options.fallback) throw err;
        console.warn(`[dsh-voice-mode] remote TTS failed, using the local fallback for ${this.cooldownMs} ms: ${redactSecrets(err)}`);
      }
    }
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    return this.viaFallback(text, options);
  }
  async synthesize(text, options = {}) {
    return (await this.synthesizeWithMime(text, options)).buf;
  }
  /** 自然语言风格指令：配置的 instructions + 语速（MiMo 无 speed 字段，语速走风格控制）。 */
  styleInstruction(rate) {
    const parts = [];
    const base = (this.options.instructions ?? "").trim();
    if (base) parts.push(base);
    if (rate !== void 0 && Number.isFinite(rate) && rate > 0 && rate !== 1) {
      parts.push(mimoSpeedInstruction(rate));
    }
    return parts.join("; ");
  }
  async remote(input, options) {
    if (this.url === null) throw this.configError;
    const messages = [];
    const instruction = this.styleInstruction(options.rate ?? this.rate);
    if (instruction) messages.push({ role: "user", content: instruction });
    messages.push({ role: "assistant", content: input });
    const body = {
      model: (this.options.model ?? "").trim() || MIMO_DEFAULT_MODEL2,
      messages,
      audio: { voice: (options.voice || this.voice).trim(), format: this.format },
      stream: false
    };
    const headers = { "content-type": "application/json" };
    headers["api-key"] = (this.options.apiKey ?? "").trim();
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, this.timeoutMs);
    this.inflight.add(ac);
    try {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ac.signal,
        redirect: "error"
      });
      if (!res.ok) {
        const rawErr = await readMimoBytes(res, MAX_ERROR_BYTES3, true).then((b) => b.toString("utf8"), () => "");
        const detail = redactBodySnippet(rawErr);
        throw new MimoTtsError("mimo_http_error", `HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
      }
      const rawJson = (await readMimoBytes(res, MAX_JSON_BYTES, false)).toString("utf8");
      let parsed;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        throw new MimoTtsError("mimo_bad_payload", "non-JSON response from MiMo TTS");
      }
      const data = extractMimoAudio(parsed);
      if (!data) throw new MimoTtsError("mimo_empty_audio", "empty audio");
      const buf = decodeBase64Audio(data);
      if (buf.length === 0) throw new MimoTtsError("mimo_empty_audio", "empty audio");
      const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
      const sniffed = sniffAudioMime2(buf, "");
      let mime;
      if (sniffed) mime = sniffed;
      else if (ctype.startsWith("audio/")) mime = ctype.split(";")[0].trim();
      else throw new MimoTtsError("mimo_bad_payload", `non-audio response (content-type: ${ctype || "none"})`);
      this.lastMime = mime;
      return { buf, mime };
    } catch (e) {
      if (timedOut) throw new MimoTtsError("mimo_timeout", `no audio within ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
      this.inflight.delete(ac);
    }
  }
  async viaFallback(text, options) {
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    if (!this.options.fallback) {
      throw this.lastError ?? new MimoTtsError("mimo_unreachable", "remote TTS unavailable");
    }
    this.fallbackEngine ??= this.options.fallback();
    const fb = this.fallbackEngine;
    const rateOpt = { rate: options.rate ?? this.rate };
    const res = fb.synthesizeWithMime ? await fb.synthesizeWithMime(text, rateOpt) : { buf: await fb.synthesize(text, rateOpt), mime: fb.mime };
    this.lastMime = res.mime;
    return res;
  }
  interrupt() {
    for (const ac of this.inflight) ac.abort();
    this.inflight.clear();
    this.fallbackEngine?.interrupt?.();
  }
  status() {
    const err = this.lastError ?? this.configError;
    const fallingBack = this.now() < this.downUntil;
    return {
      engine: "mimo",
      // 冷却期（远程失败后走本地回退）同样视为非就绪，与 openai 引擎同口径。
      ready: !fallingBack && !this.configError,
      loading: false,
      error: err?.message,
      errorCode: err?.code,
      keyPresent: Boolean(this.options.apiKey && this.options.apiKey.trim().length > 0)
    };
  }
  async close() {
    this.closed = true;
    this.interrupt();
    const fb = this.fallbackEngine;
    this.fallbackEngine = null;
    await fb?.close();
  }
};

// src/settings-store.ts
import { chmodSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join as join6 } from "node:path";
var SETTINGS_FILE_NAME = "voice-mode.settings.json";
function settingsFilePath(profileHome) {
  const home = typeof profileHome === "string" && profileHome ? profileHome : process.env.DSH_HOME || join6(homedir(), ".dsh");
  return join6(home, SETTINGS_FILE_NAME);
}
function pickKnownKeys(input, keys) {
  const out = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) return out;
  const src = input;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== void 0) out[k] = src[k];
  }
  return out;
}
function unknownKeys(input, keys) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return [];
  return Object.keys(input).filter((k) => !keys.includes(k));
}
function readOverrides(file, keys) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return { values: {}, exists: false };
    return { values: {}, warn: `read failed: ${String(e)}`, exists: true };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { values: {}, warn: "content is not a JSON object", exists: true };
    }
    return { values: pickKnownKeys(parsed, keys), exists: true };
  } catch (e) {
    return { values: {}, warn: `JSON parse failed: ${String(e)}`, exists: true };
  }
}
function writeOverrides(file, values) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(values, null, 2) + "\n", { encoding: "utf8", mode: 384 });
    try {
      chmodSync(tmp, 384);
    } catch {
    }
    renameSync(tmp, file);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {
    }
    throw e;
  }
}
function parseLegacyVoiceSection(text) {
  const out = {};
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^voice-mode:\s*(#.*)?$/.test(l));
  if (start < 0) return out;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || /^\s*#/.test(line)) continue;
    if (!/^\s/.test(line)) break;
    const m = /^ {2}([A-Za-z][A-Za-z0-9]*):[ \t]*(.*?)[ \t]*$/.exec(line);
    if (!m) continue;
    const [, key, raw] = m;
    if (raw === "" || raw[0] === "|" || raw[0] === ">") continue;
    let v;
    if (raw[0] === '"') {
      const q = /^"((?:[^"\\]|\\.)*)"/.exec(raw);
      if (!q) continue;
      v = q[1].replace(/\\(["\\])/g, "$1");
    } else if (raw[0] === "'") {
      const q = /^'((?:[^']|'')*)'/.exec(raw);
      if (!q) continue;
      v = q[1].replace(/''/g, "'");
    } else {
      const bare = raw.replace(/[ \t]+#.*$/, "");
      if (bare === "true") v = true;
      else if (bare === "false") v = false;
      else if (/^-?\d+(\.\d+)?$/.test(bare)) v = Number(bare);
      else v = bare;
    }
    out[key] = v;
  }
  return out;
}
function readLegacyVoiceSettings(dir, keys) {
  for (const name2 of ["settings.yaml", "settings.yaml.imported"]) {
    try {
      const parsed = parseLegacyVoiceSection(readFileSync(join6(dir, name2), "utf8"));
      const picked = pickKnownKeys(parsed, keys);
      if (Object.keys(picked).length > 0) return picked;
    } catch {
    }
  }
  return {};
}

// src/index.ts
var BUILD_TAG = (() => {
  const v = globalThis.__DSHVM_BUILD_TAG__;
  return typeof v === "string" && v ? v : "unknown";
})();
var name = "voice-mode";
var NS_VOICE_MODE = "voice-mode";
var MUTED_STREAMS_WITHOUT_TURN = 4;
var BASE_PATH = "/voice-mode";
var PREVIEW_NETWORK_PATTERN = /fetch failed|ECONN|ENOTFOUND|getaddrinfo|ETIMEDOUT|EAI_AGAIN|network|unreachable|socket hang up|aborted|WebSocket error/i;
var PREVIEW_AUTH_PATTERN = /HTTP 401|HTTP 403|unauthorized|invalid[ _-]?api[ _-]?key|incorrect api key|authentication failed|missing api key/i;
var PREVIEW_ENGINE_PATTERN = /model download|model verify|init failed|child exited|tts child|local TTS|prepare|sherpa|local Kokoro|closed|init cooldown/i;
var PREVIEW_TEXT_PATTERN = /empty or invalid audio|invalid audio|invalid text|too long|truncat|exceeds \d+ bytes|bad_payload|bad_audio|invalid base64|textual body/i;
function classifyPreviewError(msg) {
  if (PREVIEW_TEXT_PATTERN.test(msg)) return "text";
  if (PREVIEW_AUTH_PATTERN.test(msg)) return "auth";
  if (PREVIEW_NETWORK_PATTERN.test(msg)) return "network";
  if (PREVIEW_ENGINE_PATTERN.test(msg)) return "engine";
  return "unknown";
}
var PREVIEW_ERROR_CODES = {
  network: "preview_network",
  engine: "preview_engine",
  text: "preview_text",
  auth: "preview_auth",
  unknown: "preview_unknown"
};
var respondJson2 = (res, status, payload) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
};
var VOICE_SPOKEN_SECTION = "voice-mode:spoken-format";
var VOICE_SPOKEN_SECTION_ORDER = 10300;
var inject = ["webServer", "settings", "sessions"];
var defaultModelCacheDir = () => process.platform === "win32" ? join7(process.env.LOCALAPPDATA ?? join7(homedir2(), "AppData", "Local"), "dsh-voice-mode", "models") : join7(homedir2(), ".cache", "dsh-voice-mode", "models");
var VOICE_SETTINGS_DEFAULTS = {
  ttsEngine: "edge",
  kokoroModel: "int8",
  voice: "zh-CN-XiaoxiaoNeural",
  rate: 1.1,
  interruptLevel: 0,
  silenceMs: 1500,
  idleTimeoutMinutes: 5,
  modelHost: "",
  autoSend: true,
  autoResume: false,
  mode: "toggle",
  readAloud: "voice",
  showCaptions: true,
  showStatusBar: true,
  // 批 7O（ADR-0006）：bargeInMode 默认 'auto' → 'detect'（I10 豁免：ADR-0006 已 accepted 拍板，
  // 老用户显式 auto 不受影响，新用户/未调过的用户开箱即对）。
  bargeInMode: "detect",
  echoGateDb: 6,
  shortcut: "Ctrl+Shift+V",
  composerShortcut: "Alt+Enter",
  spokenFormat: true,
  streamingAsrModel: "zh",
  senseVoice: true,
  wakeWord: "",
  toolBeep: false,
  senseITN: true,
  // 批 3：captionFontSize 默认 0（12px），与现状 client.tsx 外层 fontSize:12 视觉零变化；
  //   captionMaxWidth 默认 1（70vw）：视口 <686px 时窄于现状 480px；≈686px 时接近；>686px 时宽于 480px（取舍见 schema description）。
  captionFontSize: 0,
  captionMaxWidth: 1,
  // 批 5：backchannel 默认 true（产品决策；关 = 不挂 onBackchannel 回调，行为等同改造前）。
  backchannelYield: true,
  // Issue #15 批 1 / ADR-0012：打断抢救默认开（I10 有意豁免：默认体验破损=本 issue 存在原因）。
  bargeInSalvage: true,
  // Issue #15 批 4：LLM 纠错默认关（默认开=未申报的 I10 豁免+每条多一次 RTT/token）。
  llmCorrect: false,
  // Issue #93：纠错独立模型（空 = 沿用默认模型）；采集端降噪默认开（可关以恢复 AEC 线性路径）。
  llmCorrectProvider: "",
  llmCorrectModel: "",
  llmCorrectReasoningEffort: "",
  noiseSuppression: true,
  // E1：在线预设默认空 = 手动（沿用 Config 文件值，零行为变化）。
  openaiPreset: "",
  openaiBaseUrl: "",
  openaiModel: "",
  openaiApiKey: "",
  // Q2 Key 跟预设走：面板按预设存的 key 表（空对象 = 全未配）。
  openaiApiKeys: {},
  mimoApiKey: "",
  // P1-3：纠错词表默认空（与 Config 层 asrReplacements 默认 [] 对齐）。
  asrReplacements: [],
  // 批 G 任务 3：让位窗口默认 1500ms（与改造前批 5 行为字节等价；用户可调 500-3000ms）。
  yieldMs: 1500
};
var DESC = {
  ttsEngine: en.descTtsEngine,
  kokoroModel: en.descKokoroModel,
  voice: en.descVoice,
  rate: en.descRate,
  interruptLevel: en.descInterrupt,
  silenceMs: en.descSilence,
  idleTimeoutMinutes: en.descIdle,
  modelHost: en.descModelHost,
  autoSend: en.descAutoSend,
  autoResume: en.descAutoResume,
  mode: en.descMode,
  readAloud: en.descReadAloud,
  showCaptions: en.descShowCaptions,
  showStatusBar: en.descShowStatusBar,
  composerShortcut: en.descComposerShortcut,
  bargeInMode: en.descBargeIn,
  echoGateDb: en.descEchoGate,
  shortcut: en.descShortcut,
  spokenFormat: en.descSpokenFormat,
  streamingAsrModel: en.descStreamingAsrModel,
  senseVoice: en.descSenseVoice,
  wakeWord: en.descWakeWord,
  toolBeep: en.descToolBeep,
  senseITN: en.descSenseITN,
  captionFontSize: en.descCaptionFontSize,
  captionMaxWidth: en.descCaptionMaxWidth,
  backchannelYield: en.descBackchannelYield,
  bargeInSalvage: en.descBargeInSalvage,
  llmCorrect: en.descLlmCorrect,
  llmCorrectProvider: en.descLlmCorrectProvider,
  llmCorrectModel: en.descLlmCorrectModel,
  llmCorrectReasoningEffort: en.descLlmCorrectReasoningEffort,
  noiseSuppression: en.descNoiseSuppression,
  openaiPreset: en.descOpenaiPreset,
  openaiBaseUrl: en.descOpenaiBaseUrl,
  openaiModel: en.descOpenaiModel,
  openaiApiKey: en.descOpenaiApiKey,
  openaiApiKeys: en.descOpenaiApiKeys,
  mimoApiKey: en.descMimoApiKey,
  asrReplacements: en.descAsrReplacements,
  yieldMs: en.descYieldMs
};
function createVoiceSettingsSchema(defs) {
  const d = { ...VOICE_SETTINGS_DEFAULTS, ...defs };
  return z2.object({
    ttsEngine: z2.union(TTS_ENGINE_KINDS2.map((k) => z2.const(k))).default(d.ttsEngine).description(
      DESC.ttsEngine
    ),
    kokoroModel: z2.union([z2.const("int8"), z2.const("fp32")]).default(d.kokoroModel).description(
      DESC.kokoroModel
    ),
    voice: z2.string().default(d.voice).description(
      DESC.voice
    ),
    rate: z2.number().min(0.5).max(2).default(d.rate).description(DESC.rate),
    interruptLevel: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(d.interruptLevel).description(
      DESC.interruptLevel
    ),
    silenceMs: z2.number().min(500).max(3e4).default(d.silenceMs).description(DESC.silenceMs),
    idleTimeoutMinutes: z2.number().min(1).max(120).default(d.idleTimeoutMinutes).description(DESC.idleTimeoutMinutes),
    modelHost: z2.string().default(d.modelHost).description(DESC.modelHost),
    autoSend: z2.boolean().default(d.autoSend).description(DESC.autoSend),
    // 批 7N 重做 5/5：与 strings.ts descAutoResume 同步——明确「下次进入语音会话即生效」。
    autoResume: z2.boolean().default(d.autoResume).description(DESC.autoResume),
    mode: z2.union([z2.const("toggle"), z2.const("hold"), z2.const("once")]).default(d.mode).description(DESC.mode),
    readAloud: z2.union([z2.const("voice"), z2.const("always"), z2.const("off")]).default(d.readAloud).description(DESC.readAloud),
    showCaptions: z2.boolean().default(d.showCaptions).description(DESC.showCaptions),
    showStatusBar: z2.boolean().default(d.showStatusBar).description(DESC.showStatusBar),
    composerShortcut: z2.string().default(d.composerShortcut).description(DESC.composerShortcut),
    bargeInMode: z2.union([z2.const("auto"), z2.const("manual"), z2.const("detect")]).default(d.bargeInMode).description(DESC.bargeInMode),
    echoGateDb: z2.number().min(3).max(12).default(d.echoGateDb).description(
      DESC.echoGateDb
    ),
    shortcut: z2.string().default(d.shortcut).description(DESC.shortcut),
    spokenFormat: z2.boolean().default(d.spokenFormat).description(DESC.spokenFormat),
    streamingAsrModel: z2.union([z2.const("zh"), z2.const("en")]).default(d.streamingAsrModel).description(DESC.streamingAsrModel),
    senseVoice: z2.boolean().default(d.senseVoice).description(DESC.senseVoice),
    wakeWord: z2.string().default(d.wakeWord).description(DESC.wakeWord),
    toolBeep: z2.boolean().default(d.toolBeep).description(DESC.toolBeep),
    senseITN: z2.boolean().default(d.senseITN).description(DESC.senseITN),
    captionFontSize: z2.union([z2.const(0), z2.const(1), z2.const(2), z2.const(3)]).default(d.captionFontSize).description(
      DESC.captionFontSize
    ),
    captionMaxWidth: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(d.captionMaxWidth).description(
      DESC.captionMaxWidth
    ),
    backchannelYield: z2.boolean().default(d.backchannelYield).description(
      DESC.backchannelYield
    ),
    // Issue #15 批 1 / ADR-0012：打断语音抢救（默认 true，I10 有意豁免）。
    bargeInSalvage: z2.boolean().default(d.bargeInSalvage).description(
      DESC.bargeInSalvage
    ),
    // Issue #15 批 4：LLM 纠错（默认 false）。
    llmCorrect: z2.boolean().default(d.llmCorrect).description(
      DESC.llmCorrect
    ),
    // Issue #93：纠错独立模型（空 = 沿用宿主默认模型）与采集端降噪（默认开，可关）。
    llmCorrectProvider: z2.string().default(d.llmCorrectProvider).description(DESC.llmCorrectProvider),
    llmCorrectModel: z2.string().default(d.llmCorrectModel).description(DESC.llmCorrectModel),
    llmCorrectReasoningEffort: z2.string().default(d.llmCorrectReasoningEffort).description(DESC.llmCorrectReasoningEffort),
    noiseSuppression: z2.boolean().default(d.noiseSuppression).description(DESC.noiseSuppression),
    // E1：在线预设 id（'' = 手动沿用 Config 文件；已知 id 见 tts-openai.ts OPENAI_PRESETS）。
    openaiPreset: z2.string().default(d.openaiPreset).description(
      DESC.openaiPreset
    ),
    // 2026-11-19：在线 TTS 的 URL/模型/key 允许在设置卡片里填（不必改 profile YAML）。
    openaiBaseUrl: z2.string().default(d.openaiBaseUrl).description(DESC.openaiBaseUrl),
    openaiModel: z2.string().default(d.openaiModel).description(DESC.openaiModel),
    // secret：GET /settings 会把它抹成空串，只回 hasOpenaiApiKey 布尔；POST 可写。
    openaiApiKey: z2.string().role("secret").default(d.openaiApiKey).description(DESC.openaiApiKey),
    // Q2 Key 跟预设走：面板按预设存的 key 表（值须为字符串；非字符串由 zod 拒收回 400）。
    openaiApiKeys: z2.dict(z2.string()).default(d.openaiApiKeys ?? {}).description(DESC.openaiApiKeys),
    mimoApiKey: z2.string().role("secret").default(d.mimoApiKey).description(DESC.mimoApiKey),
    // P1-3：用户纠错词表（默认空；非法条目由 zod 整表拒绝，POST 回 400；上限 200 条与设置卡片一致，防超大覆盖层）。
    asrReplacements: z2.array(AsrReplacementSchema).max(200).default(d.asrReplacements).description(
      DESC.asrReplacements
    ),
    yieldMs: z2.number().min(500).max(3e3).default(d.yieldMs).description(
      DESC.yieldMs
    )
  });
}
var VoiceSettingsSchema = createVoiceSettingsSchema();
var OpenAiTtsConfig = z2.object({
  baseUrl: z2.string().default("").description("API base URL, e.g. https://api.openai.com/v1, https://openrouter.ai/api/v1 or a self-hosted server."),
  apiKey: z2.string().role("secret").default("").description("Bearer key; leave empty for servers without auth."),
  apiKeys: z2.dict(z2.string().role("secret")).role("secret").default({}).description("Per-preset key override keyed by preset id (apiKeys[id] wins over apiKey). Keeps one credential per provider without editing the single key on every switch."),
  model: z2.string().default("").description("Model name sent to the server."),
  voice: z2.string().default("").description("Default voice name on the server (the voice setting overrides it)."),
  instructions: z2.string().default("").description("Optional style instructions for models that accept them."),
  responseFormat: z2.union([z2.const("mp3"), z2.const("wav")]).description("Overrides the preset format. Leave unset for automatic selection."),
  timeoutMs: z2.number().min(1e3).max(6e4).default(8e3).description("Per-sentence timeout; slower counts as unavailable."),
  fallback: z2.union([z2.const("none"), z2.const("vits"), z2.const("kokoro")]).default("none").description("Local engine used while the server is unreachable or slow."),
  fallbackVoice: z2.string().default("").description("Voice for the fallback engine (empty = its default).")
});
var MimoTtsConfig = z2.object({
  apiKey: z2.string().role("secret").default("").description("MiMo API key (sent as the api-key header; never reuse another vendor key here)."),
  baseUrl: z2.string().default("https://api.xiaomimimo.com/v1").description("MiMo API base URL; defaults to the official endpoint."),
  model: z2.string().default("mimo-v2.5-tts").description("Model id: mimo-v2.5-tts / mimo-v2.5-tts-voicedesign / mimo-v2.5-tts-voiceclone."),
  voice: z2.string().default("mimo_default").description("Preset voice id (the voice setting overrides it)."),
  instructions: z2.string().default("").description("Natural-language style instruction (emotion, dialect, pace)."),
  responseFormat: z2.union([z2.const("wav"), z2.const("mp3")]).default("wav").description("Container format; raw pcm is not supported because it cannot be labelled with a decodable MIME."),
  timeoutMs: z2.number().min(1e3).max(6e4).default(8e3).description("Per-sentence timeout; slower counts as unavailable."),
  fallback: z2.union([z2.const("none"), z2.const("vits"), z2.const("kokoro")]).default("none").description("Local engine used while the server is unreachable or slow."),
  fallbackVoice: z2.string().default("").description("Voice for the fallback engine (empty = its default).")
});
var Config = z2.object({
  enabled: z2.boolean().default(true),
  cacheDir: z2.string().default(defaultModelCacheDir()),
  modelHost: z2.string().default("https://huggingface.co"),
  ttsEngine: z2.union(TTS_ENGINE_KINDS2.map((k) => z2.const(k))).default("edge"),
  openaiTts: OpenAiTtsConfig,
  mimoTts: MimoTtsConfig,
  kokoroModel: z2.union([z2.const("int8"), z2.const("fp32")]).default("int8"),
  allowLan: z2.boolean().default(false),
  asrReplacements: z2.array(AsrReplacementSchema).default([]),
  allowCustomModelHost: z2.boolean().default(false),
  voice: z2.string().default("zh-CN-XiaoxiaoNeural"),
  // I3（Issue #15 审查 Important）：数值旋钮补 min/max，与 VoiceSettingsValue schema
  // （createVoiceSettingsSchema）逐字段一致。早年 Config 层是裸 z.number()——cordis.patch.yml
  // 手滑写 rate:5 会得到五倍速朗读、silenceMs:10 会把每句话按音节碎切，且没有任何一层会拦。
  // 两层同界：Config 是 baseline、settings schema 是覆盖层，任一层失守都让非法值直达运行时。
  rate: z2.number().min(0.5).max(2).default(1.1),
  interruptLevel: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(0),
  silenceMs: z2.number().min(500).max(3e4).default(1500),
  idleTimeoutMinutes: z2.number().min(1).max(120).default(5),
  // 设置面板字段（与 VoiceSettingsValue 一一对应；0.1.7+ 由插件自身 Config 派生读取）。
  // 注意：刻意不标 .volatile() —— schemastery 3.18.4 的 volatile 会破坏 schema 函数
  // 调用形态（sv({}) → {field:{}}），而 0.1.5-rc.3 起的设置分层会调用插件 Config 做
  // merge，{} 透过 mergeLayers 污染并触发 ValidationError（2026-09-23 实测）。
  // 0.1.7 功能读取走 config 直接读，不依赖 volatile（仅官方 UI 自动投影受影响，
  // 本插件自带 settings-form 设置面板 + /voice-mode/config，不受影响）。
  autoSend: z2.boolean().default(true),
  autoResume: z2.boolean().default(false),
  mode: z2.union([z2.const("toggle"), z2.const("hold"), z2.const("once")]).default("toggle"),
  readAloud: z2.union([z2.const("voice"), z2.const("always"), z2.const("off")]).default("voice"),
  showCaptions: z2.boolean().default(true),
  showStatusBar: z2.boolean().default(true),
  bargeInMode: z2.union([z2.const("auto"), z2.const("manual"), z2.const("detect")]).default("detect"),
  // I3 + M7（zod 界）：echoGateDb / yieldMs 与 settings schema 同界（3-12 dB / 500-3000ms）。
  // client 与 NumberField 虽会 clamp，但那只是 UI 兜底——Config 层无界时 YAML 手滑
  // 仍可把回声门阈设成 0（句句误打断）或让位窗口设成 60000（让位后一分钟不说话）。
  echoGateDb: z2.number().min(3).max(12).default(6),
  shortcut: z2.string().default("Ctrl+Shift+V"),
  composerShortcut: z2.string().default("Alt+Enter"),
  spokenFormat: z2.boolean().default(true),
  streamingAsrModel: z2.union([z2.const("zh"), z2.const("en")]).default("zh"),
  // B2：host-only 自定义 zh 流式模型；接受任意值（缺省/非法值都不在 schema 抛错、不回显原值），
  // 由 apply() 的 parseCustomStreamingAsr 统一归一为 unconfigured/invalid/configured。
  // 不进入 VoiceSettingsSchema / 设置持久化 / 客户端载荷（路径只留在宿主配置）。
  customStreamingAsr: z2.any().description("Optional custom zh streaming ASR model (host-only): {dir, encoder, decoder, joiner, tokens}. dir must be an absolute local directory; the other four are single-level file names inside it. Restart/reload the plugin after changing."),
  senseVoice: z2.boolean().default(true),
  wakeWord: z2.string().default(""),
  toolBeep: z2.boolean().default(false),
  senseITN: z2.boolean().default(true),
  captionFontSize: z2.union([z2.const(0), z2.const(1), z2.const(2), z2.const(3)]).default(0),
  captionMaxWidth: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(1),
  backchannelYield: z2.boolean().default(true),
  // Issue #15 批 4：LLM 纠错默认关。
  llmCorrect: z2.boolean().default(false),
  // Issue #93：LLM 纠错独立模型（空 = 沿用宿主默认模型）与采集端降噪（默认开，可关）。
  llmCorrectProvider: z2.string().default(""),
  llmCorrectModel: z2.string().default(""),
  llmCorrectReasoningEffort: z2.string().default(""),
  noiseSuppression: z2.boolean().default(true),
  // Issue #15 批 1 / ADR-0012：打断语音抢救（默认 true，I10 有意豁免）。
  bargeInSalvage: z2.boolean().default(true),
  // I3 + M7（zod 界）：500-3000ms，与 settings schema 一致。
  yieldMs: z2.number().min(500).max(3e3).default(1500)
});
function displayOf(v) {
  return { readAloud: v.readAloud, showCaptions: v.showCaptions, showStatusBar: v.showStatusBar };
}
function voiceSettingsFromConfig(config) {
  const {
    ttsEngine,
    kokoroModel,
    voice,
    rate,
    interruptLevel,
    silenceMs,
    idleTimeoutMinutes,
    modelHost,
    autoSend,
    autoResume,
    mode,
    readAloud,
    showCaptions,
    showStatusBar,
    bargeInMode,
    echoGateDb,
    shortcut,
    composerShortcut,
    spokenFormat,
    streamingAsrModel,
    senseVoice,
    wakeWord,
    toolBeep,
    senseITN,
    captionFontSize,
    captionMaxWidth,
    backchannelYield,
    yieldMs,
    bargeInSalvage,
    llmCorrect,
    llmCorrectProvider,
    llmCorrectModel,
    llmCorrectReasoningEffort,
    noiseSuppression,
    asrReplacements
  } = config;
  return {
    ttsEngine,
    kokoroModel,
    voice,
    rate,
    interruptLevel,
    silenceMs,
    idleTimeoutMinutes,
    modelHost,
    autoSend,
    autoResume,
    mode,
    readAloud,
    showCaptions,
    showStatusBar,
    bargeInMode,
    echoGateDb,
    shortcut,
    composerShortcut,
    spokenFormat,
    streamingAsrModel,
    senseVoice,
    wakeWord,
    toolBeep,
    senseITN,
    captionFontSize,
    captionMaxWidth,
    backchannelYield,
    yieldMs,
    bargeInSalvage,
    llmCorrect,
    llmCorrectProvider,
    llmCorrectModel,
    llmCorrectReasoningEffort,
    noiseSuppression,
    asrReplacements,
    // E1：预设无 Config 基线（用户覆盖层专属），默认空 = 手动。
    openaiPreset: "",
    // 在线 TTS 的 UI 覆盖默认空：未填时按预设/配置文件走（零行为变化）。
    openaiBaseUrl: "",
    openaiModel: "",
    openaiApiKey: "",
    openaiApiKeys: {},
    mimoApiKey: ""
  };
}
var CUSTOM_ASR_FIELDS = ["dir", "encoder", "decoder", "joiner", "tokens"];
function parseCustomStreamingAsr(raw) {
  if (raw === void 0) return { kind: "unconfigured" };
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { kind: "invalid" };
  const obj = raw;
  const values = {};
  for (const key of CUSTOM_ASR_FIELDS) {
    const value = obj[key];
    if (typeof value !== "string" || value.length === 0) return { kind: "invalid" };
    values[key] = value;
  }
  return {
    kind: "configured",
    config: {
      dir: values.dir,
      encoder: values.encoder,
      decoder: values.decoder,
      joiner: values.joiner,
      tokens: values.tokens
    }
  };
}
function apply(ctx, config) {
  const customStreamingAsr = parseCustomStreamingAsr(config.customStreamingAsr);
  let activeVoiceSession = null;
  let focusedSessionId = null;
  let focusedTabId = null;
  let activeTabId = null;
  let activeVoiceLang = "zh";
  let ownerYieldTimer = null;
  const readMuted = /* @__PURE__ */ new Map();
  const turnOfSession = /* @__PURE__ */ new Map();
  const tapInFlight = /* @__PURE__ */ new Set();
  const turnStates = /* @__PURE__ */ new Map();
  const setTurn = (sessionId, state, turn) => {
    if (turnStates.get(sessionId) === state) return;
    turnStates.set(sessionId, state);
    broadcast("turn", { sessionId, state, turn });
  };
  const turnGen = /* @__PURE__ */ new Map();
  const dropTurnTables = (sessionId) => {
    turnStates.delete(sessionId);
    turnGen.delete(sessionId);
    readMuted.delete(sessionId);
    turnOfSession.delete(sessionId);
  };
  const clearTurnState = (sessionId) => {
    setTurn(sessionId, "idle");
    dropTurnTables(sessionId);
  };
  const reclaimFocusState = (sessionId) => {
    if (sessionId === null || sessionId === activeVoiceSession || tapInFlight.has(sessionId)) return;
    dropTurnTables(sessionId);
  };
  const stopFocusReading = (sessionId, fromTabId) => {
    if (sessionId === null) return;
    if (sessionId === activeVoiceSession && activeTabId !== null && fromTabId !== activeTabId) return;
    queue.cancel(sessionId);
    turnGen.set(sessionId, (turnGen.get(sessionId) ?? 0) + 1);
  };
  const sessions = ctx.get("sessions");
  const limiter = new RateLimiter();
  const limiterPrune = setInterval(() => limiter.prune(Date.now(), 6e4), 6e4);
  ctx.effect(() => () => clearInterval(limiterPrune));
  const normalizedModelHost = () => validateModelHost(vset.modelHost, config.allowCustomModelHost) ?? HOST_PRIMARY;
  const denyNonLoopback = (req, res) => {
    if (!config.allowLan && !isLoopbackRequest(req)) {
      respondJson2(res, 403, { code: "forbidden", error: "loopback only (allowLan=false)" });
      return true;
    }
    return false;
  };
  const denyCrossOrigin = (req, res) => {
    if (!sameOriginRequest(req)) {
      respondJson2(res, 403, { code: "forbidden", error: "cross-origin request denied" });
      return true;
    }
    return false;
  };
  const sseClients = /* @__PURE__ */ new Set();
  const latestConnByTab = /* @__PURE__ */ new Map();
  const SSE_MAX_BUFFERED = 4 * 1024 * 1024;
  ctx.effect(() => () => {
    if (ownerYieldTimer) clearTimeout(ownerYieldTimer);
    ownerYieldTimer = null;
    const live = [...sseClients];
    sseClients.clear();
    latestConnByTab.clear();
    for (const c of live) c.end();
  });
  const broadcast = (event, payload) => {
    for (const c of sseClients) {
      try {
        c.send(event, payload);
      } catch {
      }
    }
  };
  const legacySettings = ctx.settings;
  const useLegacySettings = typeof legacySettings?.register === "function";
  let settingsScopeRef = null;
  let vset;
  const SETTING_KEYS = Object.keys(VOICE_SETTINGS_DEFAULTS);
  const profileHome = (() => {
    try {
      return ctx.get?.("profileContext")?.home;
    } catch {
      return void 0;
    }
  })();
  const settingsFile = settingsFilePath(profileHome);
  const resolveSettings = (o) => createVoiceSettingsSchema(voiceSettingsFromConfig(config))(o);
  let overrides = {};
  if (useLegacySettings && legacySettings && typeof legacySettings.register === "function") {
    const settingsScope = legacySettings.register.call(
      legacySettings,
      NS_VOICE_MODE,
      createVoiceSettingsSchema(),
      {
        // base 用**全量** Config 映射：此前只给 7 键，其余落到 schema 默认值；旧宿主若 get() 返回
        // 全量，config 基线（如 voice/rate 之外的 openaiPreset 等）会被默认值覆盖（A3 审计 Minor）。
        base: voiceSettingsFromConfig(config)
      }
    );
    const fromScope = settingsScope.get() ?? {};
    try {
      vset = resolveSettings(fromScope);
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings scope returned invalid values; keeping valid keys only: ${redactSecrets(e)}`);
      const salvaged = {};
      for (const k of SETTING_KEYS) {
        if (!(k in fromScope)) continue;
        try {
          resolveSettings({ [k]: fromScope[k] });
          salvaged[k] = fromScope[k];
        } catch {
          console.warn(`[dsh-voice-mode] ignoring invalid setting from host scope: ${k}`);
        }
      }
      vset = resolveSettings(salvaged);
    }
    settingsScopeRef = settingsScope;
  } else {
    const loaded = readOverrides(settingsFile, SETTING_KEYS);
    if (loaded.warn) console.warn(`[dsh-voice-mode] ignoring settings overlay ${settingsFile}: ${redactSecrets(loaded.warn)}`);
    let migrated = false;
    if (!loaded.exists) {
      const legacy = readLegacyVoiceSettings(dirname2(settingsFile), SETTING_KEYS);
      if (Object.keys(legacy).length > 0) {
        loaded.values = legacy;
        migrated = true;
      }
    }
    const valid = {};
    for (const [k, v] of Object.entries(loaded.values)) {
      try {
        resolveSettings({ [k]: v });
        valid[k] = v;
      } catch (e) {
        console.warn(`[dsh-voice-mode] ignoring invalid settings override "${k}" (falling back to the Config baseline): ${redactSecrets(e).slice(0, 160)}`);
      }
    }
    try {
      vset = resolveSettings(valid);
      overrides = valid;
      if (migrated) {
        try {
          writeOverrides(settingsFile, valid);
          console.log(`[dsh-voice-mode] migrated ${Object.keys(valid).length} setting(s) from the legacy settings.yaml to ${settingsFile}`);
        } catch (e) {
          console.warn(`[dsh-voice-mode] legacy settings migration could not be saved (still in effect for this run): ${redactSecrets(e)}`);
        }
      }
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings overlay failed validation as a whole; falling back to the Config baseline: ${redactSecrets(e)}`);
      vset = voiceSettingsFromConfig(config);
    }
  }
  let replacementHits = [];
  let replacementRuleCount = 0;
  const replacerBox = { fn: (text) => text };
  const rebuildReplacer = (rules) => {
    replacementRuleCount = rules.length;
    replacementHits = new Array(rules.length).fill(0);
    replacerBox.fn = createAsrReplacer2(rules, (i) => {
      replacementHits[i] = (replacementHits[i] ?? 0) + 1;
    });
  };
  rebuildReplacer(vset.asrReplacements ?? []);
  const asr = createAsrRuntime({
    cacheDir: config.cacheDir,
    modelHost: () => vset.modelHost,
    // Issue #88：流式识别模型（getter 实时读取；新段只在旧段/在途定稿结束后切换，见 asr-host.ts）。
    streamingAsrModel: () => vset.streamingAsrModel,
    // P4：SenseVoice 定稿重译开关（实时读取，关闭则不下载/不创建模型）。
    senseVoice: () => vset.senseVoice,
    // 断句静音阈值（实时读取）：端点 VAD minSilenceDuration 跟随设置。
    silenceMs: () => vset.silenceMs,
    // 批 2：SenseVoice ITN 实时读取；变更触发 worker 重建。
    senseITN: () => vset.senseITN,
    allowCustomHost: config.allowCustomModelHost,
    broadcast,
    // 批 7N（ADR-0006）：打断方式 getter（实时读设置）；manual 模式下 feed 需 manualPressed=true。
    //
    // I5（Issue #15 审查 Important）——toggle + manual 的已知缺口，注释如实登记：
    // manual 下 host 与客户端双重丢帧（asr-host.ts feed 入口 manualPressed=false 直接
    // 返回、asr.ts handleAudio 非 holdActive 丢弃），而客户端的 hold 入口（mic 长按 /
    // Ctrl）**仅在 bus.ui.playing 为真时开放**（client.tsx 的 toggle 分支与 Ctrl 分支均以
    // playing 为条件）。于是 toggle + manual 组合下：AI 朗读中可以长按打断并说话，
    // 待机态（不播放）则完全无法输入——用户看到的是「麦克风亮着但说话没反应」的静默致聋，
    // 而 bargeInMode=detect 在原生 AEC 未生效的机器上会自动落到 manual，即默认路径就可能命中。
    // 待机态 push-to-talk 属产品决策（要改的是客户端手势开放条件），PM 已登记待用户拍板，
    // 此处不加功能；host 侧只保证「manual 时非按压帧不入流」这一既有语义不被悄悄扩大。
    bargeInMode: () => vset.bargeInMode,
    replaceText: (text, isFinal) => replacerBox.fn(text, isFinal !== false),
    // B2：自定义 zh 流式模型快照（host-only；不由设置覆盖层修改）。
    customStreamingAsr,
    // B2：TTS 受管目录也纳入自定义目录归属校验（防 TTS 校验/修复/递归清理到达自定义目录）。
    extraManagedPaths: [
      join7(config.cacheDir, TTS_MODEL_REPO),
      join7(config.cacheDir, kokoroModelDir("int8")),
      join7(config.cacheDir, kokoroModelDir("fp32"))
    ]
  });
  let pluginDisposed = false;
  let toggleGen = 0;
  const enteringToggles = /* @__PURE__ */ new Set();
  ctx.effect(() => () => {
    pluginDisposed = true;
    toggleGen++;
    asr.dispose();
  });
  const warmupAsrIfCached = () => {
    if (!config.enabled) return;
    const st = asr.modelStatus();
    if (st.asr?.source === "custom") {
      void asr.warmup();
      return;
    }
    if (!st.asr.ready || !st.vad.ready) return;
    if (st.sense.enabled && !st.sense.ready) return;
    void asr.warmup();
  };
  warmupAsrIfCached();
  const makeEngine = (kind) => {
    if (kind === "edge") return new EdgeTtsEngine(vset.voice, vset.rate);
    if (kind === "mimo") {
      const m = config.mimoTts;
      const fb = m.fallback;
      return new MimoTtsEngine2({
        // 设置卡片里填的 key 优先（留空则回落到配置文件 mimoTts.apiKey）；key 只在宿主侧。
        apiKey: (vset.mimoApiKey ?? "").trim() || m.apiKey,
        baseUrl: m.baseUrl,
        model: m.model,
        voice: m.voice,
        instructions: m.instructions,
        responseFormat: m.responseFormat,
        timeoutMs: m.timeoutMs,
        fallback: fb === "none" ? void 0 : () => {
          const engine = makeEngine(fb === "vits" ? "vits" : "kokoro");
          if (m.fallbackVoice) engine.updateVoice(m.fallbackVoice, vset.rate);
          return engine;
        }
      });
    }
    if (kind === "openai") {
      const o = config.openaiTts;
      const fallbackKind = o.fallback;
      const resolved = resolveOnlineTts(
        {
          presetId: vset.openaiPreset ?? "",
          baseUrl: vset.openaiBaseUrl ?? "",
          model: vset.openaiModel ?? "",
          apiKey: vset.openaiApiKey ?? "",
          apiKeys: vset.openaiApiKeys ?? {},
          voice: ""
        },
        o
      );
      return new OpenAiTtsEngine({
        baseUrl: resolved.baseUrl,
        // E1 多 key：预设专属 key 优先（换服务商不必再手改单个 key）。key 始终只在宿主侧。
        apiKey: resolved.apiKey || void 0,
        model: resolved.model,
        voice: resolved.voice,
        instructions: o.instructions || void 0,
        responseFormat: resolved.responseFormat,
        timeoutMs: o.timeoutMs,
        fallback: fallbackKind === "none" ? void 0 : () => {
          const local = makeEngine(fallbackKind);
          if (o.fallbackVoice) local.updateVoice(o.fallbackVoice, vset.rate);
          return local;
        }
      });
    }
    if (kind === "kokoro") {
      return createSherpaKokoroEngine({
        cacheDir: config.cacheDir,
        modelHost: normalizedModelHost,
        allowCustomHost: config.allowCustomModelHost,
        model: vset.kokoroModel,
        broadcast
      });
    }
    return createSherpaVitsEngine({
      cacheDir: config.cacheDir,
      modelHost: normalizedModelHost,
      allowCustomHost: config.allowCustomModelHost,
      broadcast
    });
  };
  let engineKind = asTtsEngineKind2(vset.ttsEngine ?? config.ttsEngine);
  let activeKokoroModel = vset.kokoroModel;
  const queue = new TtsQueue({
    engine: makeEngine(engineKind),
    onError: (sessionId) => broadcast("tts-error", { sessionId }),
    // 单句重试耗尽被跳过：显式下行（客户端提示 + 诊断），不再静默丢句。
    // streak = 连续被跳过的句数：客户端据此区分偶发抖动与「云端整体不可用」（如服务端拒绝握手）。
    onSkip: (sessionId, text, streak) => broadcast("tts-skip", { sessionId, text: text.slice(0, 80), streak }),
    onRetry: (sessionId, attempt, maxAttempts) => broadcast("tts-retry", { sessionId, attempt, maxAttempts }),
    onIdle: (sessionId) => {
      ttsDebug(`idle sid=${sessionId}`);
      broadcast("tts-idle", { sessionId, turn: turnOfSession.get(sessionId)?.turn });
    },
    // R15（Issue #15 Important-2 host 侧接线）：onIdle 降级为「候选空闲」——「队列排空」不等于
    // 「回合结束」。带工具调用的回合会在工具执行期间把队列排空一次，据此发 tts-idle 会让
    // mode:once 在空档里提前 exitMode（麦克风熄灭、后半段回复永不朗读）。置 true 后 tts-idle
    // 只在 host 经 `agent/turn-stopping` 确认回合真正结束后才发（见下方钩子）。
    awaitTurnEnd: true
  });
  const ttsKeyState = () => {
    const st = queue.status();
    if (st.engine === "mimo") return { keyRequired: true, keyPresent: st.keyPresent === true };
    if (st.engine === "openai") return { keyRequired: presetRequiresKey(vset.openaiPreset), keyPresent: st.keyPresent === true };
    return { keyRequired: false, keyPresent: false };
  };
  queue.updateVoice(vset.voice, vset.rate);
  const unsubscribe = queue.subscribe((frame) => {
    ttsDebug(`frame sid=${frame.sessionId} seq=${frame.sentenceId} kind=${frame.final ? "final" : "data"}`);
    broadcast("audio", frame);
  });
  ctx.effect(() => unsubscribe);
  ctx.effect(() => () => void queue.close());
  const checkRemoteConfig = (kind) => {
    if (kind === "mimo" && !((vset.mimoApiKey ?? "").trim() || config.mimoTts?.apiKey)) {
      console.warn("[dsh-voice-mode] tts engine is mimo but no key is configured (settings or mimoTts.apiKey): synthesis will fail (falls back to local if configured)");
    } else if (kind === "openai") {
      const o = config.openaiTts;
      const r = resolveOnlineTts(
        { presetId: vset.openaiPreset ?? "", baseUrl: vset.openaiBaseUrl ?? "", model: vset.openaiModel ?? "", apiKey: vset.openaiApiKey ?? "", apiKeys: vset.openaiApiKeys ?? {}, voice: vset.voice },
        o
      );
      if (!r.baseUrl || !r.model) {
        console.warn("[dsh-voice-mode] tts engine is openai-compatible but baseUrl/model is missing: fill them in the settings card or the profile openaiTts block");
      } else if (!r.voice) {
        console.warn("[dsh-voice-mode] tts engine is openai-compatible but no voice is set: the server default voice will be used (set one in the settings card or via a preset)");
      }
    }
  };
  const applyVset = (incoming) => {
    const prev = vset;
    let next;
    try {
      next = resolveSettings(incoming);
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings update rejected by schema; keeping previous values: ${redactSecrets(e)}`);
      return;
    }
    vset = next;
    if (prev.readAloud !== next.readAloud) {
      if (next.readAloud === "off" && activeVoiceSession) queue.cancel(activeVoiceSession);
      if (prev.readAloud === "always" && focusedSessionId && focusedSessionId !== activeVoiceSession) {
        queue.cancel(focusedSessionId);
      }
    }
    broadcast("display", displayOf(next));
    const reason = engineRebuildReason(prev, next, engineKind, activeKokoroModel);
    if (reason === "engine-switch") {
      engineKind = next.ttsEngine;
      if (engineKind === "kokoro") activeKokoroModel = next.kokoroModel;
      checkRemoteConfig(engineKind);
      queue.setEngine(makeEngine(engineKind));
    } else if (reason === "mimo-key") {
      checkRemoteConfig("mimo");
      queue.setEngine(makeEngine("mimo"));
    } else if (reason === "kokoro-model") {
      activeKokoroModel = next.kokoroModel;
      queue.setEngine(makeEngine("kokoro"));
    } else if (reason === "openai-config") {
      checkRemoteConfig("openai");
      queue.setEngine(makeEngine("openai"));
    }
    queue.updateVoice(next.voice, next.rate);
    if (next.senseITN !== prev.senseITN || next.senseVoice !== prev.senseVoice) {
      asr.markStale();
    }
    if (JSON.stringify(next.asrReplacements ?? []) !== JSON.stringify(prev.asrReplacements ?? [])) {
      rebuildReplacer(next.asrReplacements ?? []);
    }
  };
  if (settingsScopeRef) {
    const scopeRef = settingsScopeRef;
    ctx.effect(() => scopeRef.watch(applyVset));
  }
  let settingsWriteChain = Promise.resolve();
  const persistSettings = (patch, clearAllPresetKeys = false) => {
    const run = async () => {
      const candidate = { ...overrides, ...patch };
      if ("openaiApiKeys" in patch || clearAllPresetKeys) {
        candidate.openaiApiKeys = mergePresetApiKeys(overrides.openaiApiKeys, patch.openaiApiKeys, clearAllPresetKeys);
      }
      const next = resolveSettings(candidate);
      writeOverrides(settingsFile, candidate);
      overrides = candidate;
      applyVset(next);
      return next;
    };
    const result = settingsWriteChain.then(run, run);
    settingsWriteChain = result.catch(() => void 0);
    return result;
  };
  const currentVoice = () => vset.voice;
  const currentRate = () => vset.rate;
  const currentInterrupt = () => vset.interruptLevel;
  const currentEngine = () => engineKind;
  checkRemoteConfig(engineKind);
  const yieldActiveSession = (expectedSid) => {
    ownerYieldTimer = null;
    const sid = activeVoiceSession;
    if (!sid) return;
    if (expectedSid !== void 0 && expectedSid !== sid) return;
    activeVoiceSession = null;
    activeTabId = null;
    queue.cancel(sid);
    asr.reset(sid);
    clearTurnState(sid);
    broadcast("mode", { active: null, ownerTabId: activeTabId });
  };
  ctx.on("system-prompt/assemble", (assembly, context, next) => {
    if (!config.enabled || !vset.spokenFormat) return next();
    const agentId = context.agent?.id;
    if (agentId !== void 0 && agentId === activeVoiceSession) {
      const spokenSection = {
        name: VOICE_SPOKEN_SECTION,
        text: spokenPrompt(activeVoiceLang),
        order: VOICE_SPOKEN_SECTION_ORDER
      };
      assembly.sections.push(spokenSection);
    }
    return next();
  });
  ctx.on("llm/stream", (options, next) => {
    const rawSessionId = options.sessionId;
    if (!config.enabled || rawSessionId === void 0 || options.purpose !== void 0) return next();
    const sessionId = rawSessionId;
    const alwaysRead = vset.readAloud === "always" && focusedSessionId === sessionId && activeVoiceSession === null;
    if (activeVoiceSession !== sessionId && !alwaysRead) return next();
    const gen = (turnGen.get(sessionId) ?? 0) + 1;
    turnGen.set(sessionId, gen);
    const mute = readMuted.get(sessionId);
    const pos = turnOfSession.get(sessionId);
    if (mute !== void 0) {
      const atTurnBoundary = pos !== void 0 && (mute.turn === null ? pos.step === 1 : pos.turn !== mute.turn);
      if (atTurnBoundary) {
        readMuted.delete(sessionId);
      } else if (pos === void 0 || mute.turn === null) {
        mute.streams += 1;
        if (mute.streams > MUTED_STREAMS_WITHOUT_TURN) readMuted.delete(sessionId);
      }
    }
    tapInFlight.add(sessionId);
    return tapActiveStream(
      sessionId,
      next(),
      queue,
      broadcast,
      (state) => {
        if (state === "listening") {
          tapInFlight.delete(sessionId);
          if (focusedSessionId !== sessionId && activeVoiceSession !== sessionId) {
            reclaimFocusState(sessionId);
          }
        }
        if ((turnGen.get(sessionId) ?? 0) !== gen) return;
        setTurn(sessionId, state, pos?.turn);
      },
      pos?.turn,
      () => readMuted.has(sessionId) || turnGen.get(sessionId) !== gen || vset.readAloud === "off" || sessionId !== activeVoiceSession && vset.readAloud !== "always"
    );
  });
  const finishTurn = (sessionId) => {
    if (sessionId === activeVoiceSession && vset.readAloud !== "off" && !readMuted.has(sessionId) && !queue.isIdle(sessionId)) {
      broadcast("tts-busy", { sessionId, turn: turnOfSession.get(sessionId)?.turn });
    }
    queue.noteTurnEnd(sessionId);
  };
  ctx.on("agent/turn-stopping", ({ agent }) => finishTurn(agent.id));
  ctx.on("agent/error", ({ agent }) => finishTurn(agent.id));
  ctx.on("agent/pre-step", ({ agent, turn, step }, next) => {
    const sid = agent.id;
    if (sid === activeVoiceSession || sid === focusedSessionId) turnOfSession.set(sid, { turn, step });
    return next();
  });
  const base = BASE_PATH;
  ctx.effect(
    () => ctx.webServer.register({
      kind: "prefix",
      path: base,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, {
          ok: true,
          name: "dsh-voice-mode",
          enabled: config.enabled,
          active: activeVoiceSession
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/presets`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, { presets: OPENAI_PRESETS });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/config`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        const keyState = ttsKeyState();
        respondJson2(res, 200, {
          basePath: base,
          rate: currentRate(),
          voice: currentVoice(),
          // P1-2：入口探针还要判「预设音色」。ttsEngine 本就在下方载荷里；
          // 此前探针只能读设置卡快照——0.1.7+ 只有首个订阅者才触发加载，未开过设置的用户
          // 快照恒 loading，探针从未生效（T5 审计 B①）。这里补 openaiPreset 即可闭环。
          senseVoice: vset.senseVoice,
          // Issue #88：客户端 backchannel 需要知道当前流式模型（en 才启用 okay/right）。
          streamingAsrModel: vset.streamingAsrModel,
          interruptLevel: currentInterrupt(),
          silenceMs: vset.silenceMs,
          idleTimeoutMinutes: vset.idleTimeoutMinutes,
          modelHost: vset.modelHost,
          autoSend: vset.autoSend,
          autoResume: vset.autoResume,
          mode: vset.mode,
          readAloud: vset.readAloud,
          // 2026-11-20 UX：进模式前即可判断「云朗读缺 Key」，客户端据此常驻提示。
          ttsNeedsKey: keyState.keyRequired,
          ttsKeyPresent: keyState.keyPresent,
          showCaptions: vset.showCaptions,
          showStatusBar: vset.showStatusBar,
          bargeInMode: vset.bargeInMode,
          echoGateDb: vset.echoGateDb,
          shortcut: vset.shortcut,
          composerShortcut: vset.composerShortcut,
          wakeWord: vset.wakeWord,
          toolBeep: vset.toolBeep,
          captionFontSize: vset.captionFontSize,
          captionMaxWidth: vset.captionMaxWidth,
          backchannelYield: vset.backchannelYield,
          bargeInSalvage: vset.bargeInSalvage,
          llmCorrect: vset.llmCorrect,
          noiseSuppression: vset.noiseSuppression,
          yieldMs: vset.yieldMs,
          senseITN: vset.senseITN,
          cacheDir: config.cacheDir,
          ttsEngine: currentEngine(),
          openaiPreset: vset.openaiPreset,
          audioMime: queue.mime,
          allowLan: config.allowLan,
          // Issue #78 排查副产物：宿主构建标签，供界面检测「宿主与界面版本不一致」
          // （插件升级后只刷新页面不重启宿主时，宿主侧修复不会生效，需明确提示）。
          buildTag: BUILD_TAG
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/preview`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let voice = "";
          let rate;
          try {
            const parsed = JSON.parse(body || "{}");
            voice = String(parsed.voice ?? "").trim();
            if (typeof parsed.rate === "number" && Number.isFinite(parsed.rate)) {
              rate = Math.min(2, Math.max(0.5, parsed.rate));
            }
          } catch {
          }
          if (voice.length > 128) {
            respondJson2(res, 400, { code: "bad_request", error: "voice too long" });
            return;
          }
          if (!voice && currentEngine() !== "openai") {
            respondJson2(res, 400, { code: "bad_request", error: "voice required" });
            return;
          }
          const client = resolveClient(req);
          if (!limiter.hit(`preview:${client.key}`, 20, 6e4)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
            return;
          }
          const sample = previewSample(currentEngine(), voice);
          let buf;
          let mime = queue.mime;
          try {
            const r = await queue.synthesizeWithMime(sample, { voice, rate });
            buf = r.buf;
            mime = r.mime;
          } catch (e) {
            const errMsg = e instanceof Error ? e.message : String(e);
            const category = classifyPreviewError(errMsg);
            const engineName = currentEngine();
            const engineStatus = queue.status();
            const sampleLen = sample.length;
            console.warn(
              `[dsh-voice-mode] preview synthesis failed: category=${category} engine=${engineName} engineReady=${engineStatus.ready} sampleLen=${sampleLen} attempt=1 voice=${redactSecrets(voice)} err=${redactSecrets(errMsg)}`
            );
            respondJson2(res, 502, { code: PREVIEW_ERROR_CODES[category], error: `preview failed (${category})` });
            return;
          }
          res.writeHead(200, { "content-type": mime, "cache-control": "no-store" });
          res.end(buf);
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/correct`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let text = "";
          let lang = "zh";
          try {
            const parsed = JSON.parse(body || "{}");
            text = typeof parsed.text === "string" ? parsed.text : "";
            lang = normalizePromptLang(parsed.lang);
          } catch {
          }
          const trimmed = text.trim();
          if (!trimmed) {
            respondJson2(res, 200, { text });
            return;
          }
          if (!config.enabled) {
            respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled", text: trimmed });
            return;
          }
          const client = resolveClient(req);
          if (!limiter.hit(`correct:${client.key}`, 10, 6e4)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited", text: trimmed });
            return;
          }
          void correctText(ctx, trimmed, lang, {
            provider: vset.llmCorrectProvider,
            model: vset.llmCorrectModel,
            reasoningEffort: vset.llmCorrectReasoningEffort
          }).then((corrected) => {
            respondJson2(res, 200, { text: corrected });
          }).catch(() => respondJson2(res, 200, { text: trimmed }));
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/toggle`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let sessionId;
          let on;
          let tabId;
          let langRaw;
          try {
            const parsed = JSON.parse(body || "{}");
            langRaw = parsed.lang;
            sessionId = parsed.sessionId;
            on = parsed.on;
            tabId = typeof parsed.tabId === "string" && parsed.tabId.length <= 64 ? parsed.tabId : void 0;
          } catch {
          }
          if (typeof sessionId !== "string" || !sessionId || sessionId.length > 128) {
            respondJson2(res, 400, { code: "bad_request", error: "sessionId required" });
            return;
          }
          if (on === void 0) {
            respondJson2(res, 400, { code: "bad_request", error: "on required" });
            return;
          }
          if (typeof on !== "boolean") {
            respondJson2(res, 400, { code: "bad_request", error: "invalid on" });
            return;
          }
          if (on === true && !limiter.hit(`toggle:${sessionId}`, 2, 2e3)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
            return;
          }
          if (on === true) {
            if (!config.enabled) {
              respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
              return;
            }
            if (sessions && !sessions.get(sessionId)) {
              respondJson2(res, 403, { code: "unknown_session", error: "unknown session" });
              return;
            }
            const myToggleGen = ++toggleGen;
            enteringToggles.add(sessionId);
            await asr.warmupSense();
            const enterStale = pluginDisposed || myToggleGen !== toggleGen;
            enteringToggles.delete(sessionId);
            if (enterStale) {
              respondJson2(res, 200, { active: activeVoiceSession, stale: true });
              return;
            }
            asr.reset(sessionId);
            queue.cancel(sessionId);
            const previous = activeVoiceSession;
            activeVoiceSession = sessionId;
            activeVoiceLang = normalizePromptLang(langRaw);
            activeTabId = tabId ?? null;
            if (ownerYieldTimer) {
              clearTimeout(ownerYieldTimer);
              ownerYieldTimer = null;
            }
            if (previous && previous !== sessionId) {
              queue.cancel(previous);
              asr.reset(previous);
              clearTurnState(previous);
            }
            broadcast("mode", { active: activeVoiceSession, ownerTabId: activeTabId });
          } else {
            if (activeVoiceSession === sessionId || enteringToggles.has(sessionId)) toggleGen++;
            if (activeVoiceSession === sessionId) {
              activeVoiceSession = null;
              activeTabId = null;
              if (ownerYieldTimer) {
                clearTimeout(ownerYieldTimer);
                ownerYieldTimer = null;
              }
              queue.cancel(sessionId);
              asr.reset(sessionId);
              clearTurnState(sessionId);
              broadcast("mode", { active: null, ownerTabId: null });
            }
          }
          respondJson2(res, 200, { active: activeVoiceSession });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/status`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, {
          ...asr.modelStatus(),
          tts: { ...queue.status(), ...ttsKeyState() },
          // P1-3：词表规则数与命中计数（本次生效以来；设置变更重建即清零）。
          replacements: { rules: replacementRuleCount, hits: [...replacementHits] }
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/retry`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        const client = resolveClient(req);
        if (!limiter.hit(`models-retry:${client.key}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let kind = "asr";
          try {
            const p2 = JSON.parse(body || "{}");
            if (p2.kind === void 0) {
            } else if (p2.kind === "vad" || p2.kind === "sense" || p2.kind === "asr") {
              kind = p2.kind;
            } else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid kind" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          const asrStatus = asr.modelStatus().asr;
          if (kind === "asr" && asrStatus?.custom?.target === "custom") {
            if (asrStatus.custom.reason === "custom_config_invalid") {
              respondJson2(res, 200, { ok: false, kind });
              return;
            }
            void asr.retryModel(kind).catch((e) => {
              console.warn(`[dsh-voice-mode] model retry failed: ${redactSecrets(e)}`);
            });
            respondJson2(res, 202, { loading: true, kind });
            return;
          }
          void asr.retryModel(kind).then((done) => {
            if (done === "pending") {
              respondJson2(res, 202, { loading: true, kind });
              return;
            }
            respondJson2(res, 200, { ok: done, kind });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] model retry failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "model retry failed" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/clean`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        const client = resolveClient(req);
        if (!limiter.hit(`models-clean:${client.key}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let engine = "vits";
          try {
            const p2 = JSON.parse(body || "{}");
            if (isLocalEngine(p2.engine)) engine = p2.engine;
            else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid engine" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          const dirs = engine === "kokoro" ? [kokoroModelDir("int8"), kokoroModelDir("fp32")].map((d) => join7(config.cacheDir, d)) : [join7(config.cacheDir, TTS_MODEL_REPO)];
          void Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))).then(() => {
            if (engineKind === engine) {
              queue.setEngine(makeEngine(engine));
              queue.updateVoice(vset.voice, vset.rate);
            }
            respondJson2(res, 200, { ok: true, engine });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] models/clean failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "internal error" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/download`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        const client = resolveClient(req);
        if (!limiter.hit(`models-download:${client.key}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let engine = "vits";
          try {
            const p2 = JSON.parse(body || "{}");
            if (isLocalEngine(p2.engine)) engine = p2.engine;
            else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid engine" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          if (engineKind !== engine) {
            respondJson2(res, 400, { code: "engine_not_active", error: "engine not active" });
            return;
          }
          void queue.prepare().then(() => respondJson2(res, 200, { ok: true, engine })).catch((e) => {
            console.warn(`[dsh-voice-mode] model download failed: ${redactSecrets(e)}`);
            respondJson2(res, 502, { code: "model_download_failed", error: "model download failed" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/voices`,
      handler: async (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        const client = resolveClient(req);
        if (!limiter.hit(`voices:${client.key}`, 10, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        try {
          const voices = await listEdgeVoices();
          respondJson2(res, 200, { voices });
        } catch (e) {
          console.warn(`[dsh-voice-mode] listing Edge voices failed: ${redactSecrets(e)}`);
          respondJson2(res, 502, { code: "internal", error: "voice list unavailable" });
        }
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/asr`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        let sid = "";
        try {
          const url = new URL(req.url ?? "/", "http://localhost");
          sid = url.searchParams.get("sessionId") ?? "";
        } catch {
        }
        if (!limiter.hit(`asr:${sid || "unknown"}`, 60, 1e3)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (sid && sid === activeVoiceSession) {
          try {
            const url = new URL(req.url ?? "/", "http://localhost");
            if (url.searchParams.get("vadOnly") !== "1" && url.searchParams.get("reset") !== "1") {
              setTurn(sid, url.searchParams.get("final") === "1" ? "finalizing" : "listening");
            }
          } catch {
          }
        }
        handleAsrRequest(asr, activeVoiceSession, req, res);
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/cancel`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let sessionId;
          let keepAsr = false;
          let isInterrupt = false;
          let targetTurn;
          try {
            const parsed = JSON.parse(body || "{}");
            sessionId = parsed.sessionId;
            keepAsr = parsed.keepAsr === true;
            isInterrupt = parsed.reason === "interrupt";
            if (typeof parsed.turn === "number" && Number.isSafeInteger(parsed.turn)) targetTurn = parsed.turn;
          } catch {
          }
          if (sessionId && (sessionId === activeVoiceSession || sessionId === focusedSessionId)) {
            if (!limiter.hit(`cancel:${sessionId}`, 2, 1e3)) {
              respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
              return;
            }
            const currentTurn = turnOfSession.get(sessionId)?.turn;
            if (targetTurn !== void 0 && currentTurn !== void 0 && targetTurn !== currentTurn) {
              queue.cancel(sessionId, targetTurn);
              respondJson2(res, 200, { ok: true });
              return;
            }
            queue.cancel(sessionId);
            if (isInterrupt) queue.abandonTurn(sessionId);
            readMuted.set(sessionId, { turn: currentTurn ?? null, streams: 0 });
            if (!keepAsr && sessionId === activeVoiceSession) asr.reset(sessionId);
          }
          respondJson2(res, 200, { ok: true });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/settings`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method === "GET") {
          const view = buildSettingsGetView(vset, config);
          respondJson2(res, 200, { managedBy: settingsScopeRef ? "dsh" : "plugin", ...view });
          return;
        }
        if (req.method !== "POST") {
          res.setHeader("allow", "GET, POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "GET or POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (settingsScopeRef) {
          respondJson2(res, 409, { code: "settings_managed", error: "settings are managed by dsh on this host" });
          return;
        }
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "settings writes are loopback-only" });
          return;
        }
        const client = resolveClient(req);
        if (!limiter.hit(`settings:${client.key}`, 30, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "too many settings updates, retry in a minute" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let patch;
          try {
            patch = JSON.parse(body || "{}");
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid JSON" });
            return;
          }
          if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
            respondJson2(res, 400, { code: "bad_request", error: "body must be a JSON object" });
            return;
          }
          const rawClear = patch.clearSecrets;
          let cleared;
          try {
            cleared = applyClearSecrets(patch, rawClear);
          } catch (e) {
            respondJson2(res, 400, { code: "bad_request", error: String(e.message).slice(0, 120) });
            return;
          }
          const unknown = unknownKeys(cleared, SETTING_KEYS);
          if (unknown.length > 0) {
            respondJson2(res, 400, { code: "bad_request", error: `unknown settings: ${unknown.slice(0, 5).join(", ")}` });
            return;
          }
          const rest = { ...pickKnownKeys(cleared, SETTING_KEYS) };
          const clearAllMap = Array.isArray(rawClear) && rawClear.includes("openaiApiKeys");
          try {
            const next = await persistSettings(rest, clearAllMap);
            const out = { ...next, openaiApiKey: "", mimoApiKey: "", openaiApiKeys: {} };
            respondJson2(res, 200, { ok: true, managedBy: "plugin", value: out });
          } catch (e) {
            const isValidation = e instanceof Error && e.name === "ValidationError";
            console.warn(`[dsh-voice-mode] settings update failed: ${redactSecrets(e)}`);
            respondJson2(res, isValidation ? 400 : 500, {
              code: isValidation ? "bad_request" : "internal",
              error: isValidation ? `invalid value: ${e.message.slice(0, 200)}` : "settings update failed"
            });
          }
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/mode`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "settings writes are loopback-only" });
          return;
        }
        const client = resolveClient(req);
        if (!limiter.hit(`mode:${client.key}`, 30, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let mode;
          try {
            const parsed = JSON.parse(body || "{}");
            mode = parsed.mode === "toggle" || parsed.mode === "hold" || parsed.mode === "once" ? parsed.mode : void 0;
          } catch {
          }
          if (!mode) {
            respondJson2(res, 400, { code: "bad_request", error: "mode must be toggle, hold or once" });
            return;
          }
          const persistMode = settingsScopeRef ? settingsScopeRef.update({ mode }) : persistSettings({ mode });
          void persistMode.then(() => {
            respondJson2(res, 200, { ok: true, mode });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] mode update failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "mode update failed" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/focus`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let parsed = {};
          try {
            parsed = JSON.parse(body || "{}");
          } catch {
          }
          const { sessionId, tabId } = parsed;
          const prevFocus = focusedSessionId;
          const validTab = typeof tabId === "string" && tabId.length > 0 && tabId.length <= 64;
          const validSid = typeof sessionId === "string" && sessionId.length > 0 && sessionId.length <= 128;
          if (!validTab || !(validSid || sessionId === null)) {
            respondJson2(res, 400, { code: "bad_request", error: "expected {sessionId: string|null, tabId: string}" });
            return;
          }
          if (validSid) {
            if (sessions && !sessions.get(sessionId)) {
              respondJson2(res, 403, { code: "unknown_session", error: "unknown session" });
              return;
            }
            focusedSessionId = sessionId;
            focusedTabId = tabId;
          } else if (tabId === focusedTabId) {
            focusedSessionId = null;
            focusedTabId = null;
          }
          if (prevFocus !== null && prevFocus !== focusedSessionId) stopFocusReading(prevFocus, tabId);
          if (prevFocus !== null && prevFocus !== focusedSessionId) reclaimFocusState(prevFocus);
          broadcast("focus", { sessionId: focusedSessionId, tabId: focusedTabId });
          respondJson2(res, 200, { ok: true, sessionId: focusedSessionId, tabId: focusedTabId });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/stream`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        if (req.method && req.method !== "GET") {
          res.setHeader("allow", "GET");
          respondJson2(res, 405, { code: "method_not_allowed", error: "GET required" });
          return;
        }
        let tabId = null;
        try {
          const u = new URL(req.url ?? "/", "http://localhost");
          tabId = u.searchParams.get("tabId");
        } catch {
        }
        if (tabId !== null && tabId.length > 64) tabId = null;
        if (tabId !== null) {
          for (const old of sseClients) {
            if (old.tabId !== tabId) continue;
            sseClients.delete(old);
            try {
              old.send("replaced", {});
            } catch {
            }
            old.end();
          }
        }
        if (sseClients.size >= 8) {
          respondJson2(res, 429, { code: "too_many_streams", error: "too many streams" });
          return;
        }
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive"
        });
        res.write("retry: 3000\n\n");
        const send = (event, payload) => {
          res.write(`event: ${event}
data: ${JSON.stringify(payload)}

`);
          if (res.writableLength > SSE_MAX_BUFFERED) {
            console.warn(`[dsh-voice-mode] SSE client too slow (buffered ${res.writableLength}B); dropping connection`);
            res.destroy();
          }
        };
        let heartbeat = null;
        const end = () => {
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sseClients.delete(client);
          try {
            res.end();
          } catch {
          }
        };
        const client = { tabId, send, end };
        sseClients.add(client);
        if (tabId !== null) latestConnByTab.set(tabId, client);
        if (tabId !== null && tabId === activeTabId && ownerYieldTimer) {
          clearTimeout(ownerYieldTimer);
          ownerYieldTimer = null;
        }
        send("mode", { active: activeVoiceSession, ownerTabId: activeTabId });
        send("focus", { sessionId: focusedSessionId, tabId: focusedTabId });
        send("display", displayOf(vset));
        heartbeat = setInterval(() => {
          try {
            res.write(": hb\n");
          } catch {
            cleanup();
          }
        }, 25e3);
        let cleaned = false;
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sseClients.delete(client);
          if (tabId !== null && latestConnByTab.get(tabId) === client) {
            latestConnByTab.delete(tabId);
            if (tabId === focusedTabId) {
              const prevFocus = focusedSessionId;
              focusedSessionId = null;
              focusedTabId = null;
              reclaimFocusState(prevFocus);
              broadcast("focus", { sessionId: null, tabId: null });
            }
            if (tabId === activeTabId) {
              if (ownerYieldTimer) clearTimeout(ownerYieldTimer);
              ownerYieldTimer = setTimeout(() => yieldActiveSession(activeVoiceSession), 8e3);
            }
          }
        };
        req.on("close", cleanup);
        res.on("close", cleanup);
      }
    })
  );
}
var MAX_JSON_BODY = 16 * 1024;
function collectBody(req, res, maxBytes, onBody) {
  const chunks = [];
  let received = 0;
  let tooLarge = false;
  req.on("data", (c) => {
    if (tooLarge) return;
    received += c.length;
    if (received > maxBytes) {
      tooLarge = true;
      respondJson2(res, 413, { code: "payload_too_large", error: "request body too large" });
      req.pause();
      res.once("finish", () => req.destroy());
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (tooLarge) return;
    const body = Buffer.concat(chunks).toString("utf8");
    try {
      const r = onBody(body);
      if (r && typeof r.then === "function") r.catch(() => {
      });
    } catch {
    }
  });
  req.on("error", () => {
  });
}
async function* tapActiveStream(sessionId, inner, queue, broadcast, onTurn, turn, muted) {
  const segmenter = new SentenceSegmenter();
  let firstTokenBroadcast = false;
  let firstSentenceBroadcast = false;
  let flushed = false;
  let completed = false;
  let normalFinish = true;
  const flushOnce = () => {
    if (flushed) return;
    flushed = true;
    for (const s of segmenter.flush()) {
      if (!muted()) queue.enqueue(sessionId, s, turn);
    }
  };
  try {
    for await (const chunk of inner) {
      if (chunk.type === "text-delta" && chunk.text) {
        if (!firstTokenBroadcast) {
          firstTokenBroadcast = true;
          broadcast("latency", { sessionId, stage: "first-llm-token" });
          onTurn("agent-speaking");
        }
        for (const s of segmenter.feed(chunk.text)) {
          if (!firstSentenceBroadcast) {
            firstSentenceBroadcast = true;
            broadcast("latency", { sessionId, stage: "first-sentence-text" });
          }
          if (!muted()) queue.enqueue(sessionId, s, turn);
        }
      }
      if (chunk.type === "tool-call-delta" && chunk.name) {
        broadcast("tool", { sessionId, name: chunk.name });
      }
      if (chunk.type === "finish") {
        const kind = chunk.reason?.kind;
        if (kind === "stop" || kind === "tool-calls") completed = true;
        else normalFinish = false;
      }
      yield chunk;
    }
    completed = true;
  } finally {
    try {
      if (completed && normalFinish) flushOnce();
    } finally {
      onTurn("listening");
    }
  }
}
function ttsDebug(line) {
  const on = process.env.DSHVM_TTS_DEBUG;
  if (on !== "1" && on !== "true") return;
  console.error(`[dsh-voice-mode][tts-debug] ${Date.now()} ${line}`);
}
export {
  Config,
  MimoTtsConfig,
  OpenAiTtsConfig,
  VoiceSettingsSchema,
  apply,
  createVoiceSettingsSchema,
  inject,
  name
};
