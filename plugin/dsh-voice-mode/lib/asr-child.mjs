// src/asr-child.ts
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { Worker } from "node:worker_threads";

// src/asr-local-model.ts
import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
var LocalModelError = class extends Error {
  code;
  constructor(code) {
    super(code);
    this.name = "LocalModelError";
    this.code = code;
  }
};
var LOCAL_MODEL_MAX_FILE_BYTES = 512 * 1024 * 1024;
var LOCAL_MODEL_MAX_TOTAL_BYTES = 768 * 1024 * 1024;
var LOCAL_MODEL_MAX_ONNX_DEPTH = 64;
var LOCAL_MODEL_MAX_ONNX_MESSAGES = 1e6;
var FILE_KEYS = ["encoder", "decoder", "joiner", "tokens"];
var MODEL_KEYS = ["encoder", "decoder", "joiner"];
var WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(\..*)?$/i;
var MAX_PROTO_FIELD = 536870911;
function fail(code) {
  throw new LocalModelError(code);
}
var isWindows = () => process.platform === "win32";
var stripWinPrefix = (p) => isWindows() && p.startsWith("\\\\?\\") ? p.slice(4) : p;
var canonical = (p) => {
  const r = stripWinPrefix(resolve(p));
  return isWindows() ? r.toLowerCase() : r;
};
var samePath = (a, b) => canonical(a) === canonical(b);
var sameName = (a, b) => isWindows() ? a.toLowerCase() === b.toLowerCase() : a === b;
var isMissingError = (e) => {
  const code = e?.code;
  return code === "ENOENT" || code === "ENOTDIR";
};
function validateDirString(dir) {
  if (typeof dir !== "string" || dir.length === 0 || /[\x00-\x1f\x7f]/.test(dir)) fail("local_model_path_invalid");
  if (!isAbsolute(dir)) fail("local_model_path_invalid");
  if ((isWindows() ? dir.split(/[\\/]+/) : dir.split("/")).includes("..")) fail("local_model_path_invalid");
  if (isWindows()) {
    if (!/^[A-Za-z]:[\\/]/.test(dir)) fail("local_model_path_invalid");
    if (dir.slice(2).includes(":")) fail("local_model_path_invalid");
    for (const part of dir.slice(3).split(/[\\/]+/)) {
      if (!part) continue;
      if (/[. ]$/.test(part) || WINDOWS_RESERVED.test(part) || /[<>"|?*]/.test(part)) {
        fail("local_model_path_invalid");
      }
    }
  } else {
    if (/^[\\/]{2}/.test(dir)) fail("local_model_path_invalid");
    const base = basename(resolve(dir));
    if (base === "." || base === ".." || /[. ]$/.test(base)) fail("local_model_path_invalid");
  }
}
function validateFileName(name) {
  if (typeof name !== "string" || name.length === 0) fail("local_model_path_invalid");
  if (name === "." || name === "..") fail("local_model_path_invalid");
  if (/[\x00-\x1f\x7f\/\\:<>"|?*]/.test(name)) fail("local_model_path_invalid");
  if (/[. ]$/.test(name)) fail("local_model_path_invalid");
  if (WINDOWS_RESERVED.test(name)) fail("local_model_path_invalid");
}
var resolveDir = async (dir) => {
  const resolved = resolve(dir);
  let st;
  try {
    st = await lstat(resolved);
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_path_invalid");
  }
  if (st.isSymbolicLink() || !st.isDirectory()) fail("local_model_path_invalid");
  let real;
  try {
    real = stripWinPrefix(resolve(await realpath(resolved)));
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_path_invalid");
  }
  if (!samePath(real, resolved)) fail("local_model_path_invalid");
  return { resolved, real };
};
var resolveFile = async (dir, name) => {
  const full = join(dir, name);
  let st;
  try {
    st = await lstat(full);
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_path_invalid");
  }
  if (st.isSymbolicLink() || !st.isFile()) fail("local_model_path_invalid");
  if (st.size <= 0) fail("local_model_file_missing");
  if (st.size > LOCAL_MODEL_MAX_FILE_BYTES) fail("local_model_too_large");
  let real;
  try {
    real = stripWinPrefix(resolve(await realpath(full)));
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_path_invalid");
  }
  if (!samePath(real, full) || !samePath(dirname(real), dir) || !sameName(basename(real), name)) {
    fail("local_model_path_invalid");
  }
  return { path: full, size: st.size };
};
var pathsOverlap = (a, b) => {
  const ca = canonical(a);
  const cb = canonical(b);
  if (ca === cb) return true;
  const contains = (parent, child) => {
    const rel = relative(parent, child);
    return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  };
  return contains(ca, cb) || contains(cb, ca);
};
var resolveManagedPath = async (raw) => {
  if (typeof raw !== "string" || raw.length === 0 || raw.includes("\0")) fail("local_model_path_invalid");
  if ((isWindows() ? raw.split(/[\\/]+/) : raw.split("/")).includes("..")) fail("local_model_path_invalid");
  return realpathWithMissingTail(raw);
};
var realpathWithMissingTail = async (raw) => {
  const resolved = stripWinPrefix(resolve(raw));
  let current = resolved;
  const tail = [];
  for (; ; ) {
    try {
      const real = stripWinPrefix(resolve(await realpath(current)));
      return tail.length > 0 ? stripWinPrefix(resolve(join(real, ...tail.reverse()))) : real;
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolved;
      tail.push(basename(current));
      current = parent;
    }
  }
};
async function resolveLocalModelFiles(config, options = {}) {
  if (!config || typeof config !== "object") fail("local_model_path_invalid");
  validateDirString(config.dir);
  const names = {
    encoder: config.encoder,
    decoder: config.decoder,
    joiner: config.joiner,
    tokens: config.tokens
  };
  const seen = /* @__PURE__ */ new Set();
  for (const key of FILE_KEYS) {
    validateFileName(names[key]);
    const folded = names[key].toLowerCase();
    if (seen.has(folded)) fail("local_model_path_invalid");
    seen.add(folded);
  }
  const dirInfo = await resolveDir(config.dir);
  const files = {};
  let totalBytes = 0;
  for (const key of FILE_KEYS) {
    const resolved = await resolveFile(dirInfo.resolved, names[key]);
    files[key] = resolved.path;
    totalBytes += resolved.size;
  }
  if (totalBytes > LOCAL_MODEL_MAX_TOTAL_BYTES) fail("local_model_too_large");
  const managedPaths = [];
  if (options.cacheDir !== void 0) managedPaths.push(await resolveManagedPath(options.cacheDir));
  if (options.managedPaths !== void 0) {
    if (!Array.isArray(options.managedPaths)) fail("local_model_path_invalid");
    for (const p of options.managedPaths) managedPaths.push(await resolveManagedPath(p));
  }
  for (const managed of managedPaths) {
    if (pathsOverlap(dirInfo.real, managed)) fail("local_model_overlap");
  }
  return files;
}
var ProtoError = class extends Error {
};
function protoErr() {
  throw new ProtoError("invalid onnx wire");
}
var enter = (state, depth) => {
  if (depth > LOCAL_MODEL_MAX_ONNX_DEPTH) protoErr();
  state.messages++;
  if (state.messages > LOCAL_MODEL_MAX_ONNX_MESSAGES) protoErr();
};
var readVarint = (r) => {
  let value = 0n;
  let shift = 0n;
  for (let i = 0; i < 10; i++) {
    if (r.pos >= r.end) protoErr();
    const b = r.buf[r.pos++];
    value |= BigInt(b & 127) << shift;
    if ((b & 128) === 0) {
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) protoErr();
      return Number(value);
    }
    shift += 7n;
  }
  protoErr();
};
var skipVarint = (r) => {
  for (let i = 0; i < 10; i++) {
    if (r.pos >= r.end) protoErr();
    const b = r.buf[r.pos++];
    if ((b & 128) === 0) {
      if (i === 9 && b > 1) protoErr();
      return;
    }
  }
  protoErr();
};
var readTag = (r) => {
  const tag = readVarint(r);
  if (tag <= 0) protoErr();
  const field = Math.floor(tag / 8);
  const wire = tag % 8;
  if (field <= 0 || field > MAX_PROTO_FIELD) protoErr();
  if (wire === 3 || wire === 4 || wire === 6 || wire === 7) protoErr();
  return { field, wire };
};
var skipField = (r, wire) => {
  switch (wire) {
    case 0:
      skipVarint(r);
      return;
    case 1:
      if (r.end - r.pos < 8) protoErr();
      r.pos += 8;
      return;
    case 2: {
      const len = readVarint(r);
      if (len > r.end - r.pos) protoErr();
      r.pos += len;
      return;
    }
    case 5:
      if (r.end - r.pos < 4) protoErr();
      r.pos += 4;
      return;
    default:
      protoErr();
  }
};
var readBytes = (r, wire) => {
  if (wire !== 2) protoErr();
  const len = readVarint(r);
  if (len > r.end - r.pos) protoErr();
  const start = r.pos;
  r.pos += len;
  return { buf: r.buf, pos: start, end: start + len };
};
var readString = (r, wire) => {
  const sub = readBytes(r, wire);
  return sub.buf.toString("utf8", sub.pos, sub.end);
};
var parseStringEntry = (r, state, depth) => {
  enter(state, depth);
  let key = "";
  let value = "";
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 1) key = readString(r, wire);
    else if (field === 2) value = readString(r, wire);
    else skipField(r, wire);
  }
  return { key, value };
};
var parseTensor = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 13) {
      readBytes(r, wire);
      fail("local_model_external_data");
    } else if (field === 14) {
      if (wire !== 0) protoErr();
      if (readVarint(r) !== 0) fail("local_model_external_data");
    } else {
      skipField(r, wire);
    }
  }
};
var parseSparseTensor = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 1 || field === 2) parseTensor(readBytes(r, wire), state, depth + 1);
    else skipField(r, wire);
  }
};
var parseAttribute = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    switch (field) {
      case 5:
      // t
      case 10:
        parseTensor(readBytes(r, wire), state, depth + 1);
        break;
      case 6:
      // g
      case 11:
        parseGraph(readBytes(r, wire), state, depth + 1);
        break;
      case 22:
      // sparse_tensor
      case 23:
        parseSparseTensor(readBytes(r, wire), state, depth + 1);
        break;
      default:
        skipField(r, wire);
    }
  }
};
var parseNode = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 5) parseAttribute(readBytes(r, wire), state, depth + 1);
    else skipField(r, wire);
  }
};
var parseGraph = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 1) parseNode(readBytes(r, wire), state, depth + 1);
    else if (field === 5) parseTensor(readBytes(r, wire), state, depth + 1);
    else if (field === 15) parseSparseTensor(readBytes(r, wire), state, depth + 1);
    else skipField(r, wire);
  }
};
var parseTrainingInfo = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 1 || field === 2) parseGraph(readBytes(r, wire), state, depth + 1);
    else skipField(r, wire);
  }
};
var parseFunction = (r, state, depth) => {
  enter(state, depth);
  while (r.pos < r.end) {
    const { field, wire } = readTag(r);
    if (field === 7) parseNode(readBytes(r, wire), state, depth + 1);
    else if (field === 11) parseAttribute(readBytes(r, wire), state, depth + 1);
    else skipField(r, wire);
  }
};
var parseModel = (buf) => {
  const root = { buf, pos: 0, end: buf.length };
  const state = { messages: 0 };
  enter(state, 0);
  const metadata = {};
  while (root.pos < root.end) {
    const { field, wire } = readTag(root);
    switch (field) {
      case 7:
        parseGraph(readBytes(root, wire), state, 1);
        break;
      case 14: {
        const entry = parseStringEntry(readBytes(root, wire), state, 1);
        metadata[entry.key] = entry.value;
        break;
      }
      case 20:
        parseTrainingInfo(readBytes(root, wire), state, 1);
        break;
      case 25:
        parseFunction(readBytes(root, wire), state, 1);
        break;
      default:
        skipField(root, wire);
    }
  }
  return metadata;
};
async function inspectOnnxModel(filePath) {
  if (typeof filePath !== "string" || filePath.length === 0 || filePath.includes("\0")) {
    fail("local_model_path_invalid");
  }
  let st;
  try {
    st = await lstat(filePath);
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_path_invalid");
  }
  if (st.isSymbolicLink() || !st.isFile()) fail("local_model_path_invalid");
  if (st.size > LOCAL_MODEL_MAX_FILE_BYTES) fail("local_model_too_large");
  if (st.size === 0) fail("local_model_invalid_onnx");
  let buf;
  try {
    buf = await readFile(filePath);
  } catch (e) {
    if (isMissingError(e)) fail("local_model_file_missing");
    fail("local_model_invalid_onnx");
  }
  if (buf.length > LOCAL_MODEL_MAX_FILE_BYTES) fail("local_model_too_large");
  try {
    return { metadata: parseModel(buf) };
  } catch (e) {
    if (e instanceof LocalModelError) throw e;
    fail("local_model_invalid_onnx");
  }
}
var snapshotModel = async (files, dir) => {
  const parts = [];
  try {
    const d = await lstat(dir);
    if (d.isSymbolicLink() || !d.isDirectory()) fail("local_model_file_changed");
    const dReal = stripWinPrefix(resolve(await realpath(dir)));
    if (!samePath(dReal, dir)) fail("local_model_file_changed");
    parts.push(`d:${d.dev}:${d.ino}:${d.mtimeMs}:${d.mode}`);
    for (const key of FILE_KEYS) {
      const f = files[key];
      const st = await lstat(f);
      if (st.isSymbolicLink() || !st.isFile() || st.size <= 0) fail("local_model_file_changed");
      const real = stripWinPrefix(resolve(await realpath(f)));
      if (!samePath(real, f) || !samePath(dirname(real), dir) || !sameName(basename(real), basename(f))) {
        fail("local_model_file_changed");
      }
      parts.push(`${key}:${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.mode}`);
    }
  } catch (e) {
    if (e instanceof LocalModelError) throw e;
    fail("local_model_file_changed");
  }
  return parts.join("|");
};
async function validateLocalModelForLoad(config, options = {}) {
  const files = await resolveLocalModelFiles(config, options);
  const dir = resolve(config.dir);
  const before = await snapshotModel(files, dir);
  const metadata = {
    encoder: {},
    decoder: {},
    joiner: {}
  };
  for (const key of MODEL_KEYS) {
    metadata[key] = (await inspectOnnxModel(files[key])).metadata;
  }
  const after = await snapshotModel(files, dir);
  if (before !== after) fail("local_model_file_changed");
  const modelType = metadata.encoder.model_type;
  if (typeof modelType !== "string" || modelType.length === 0) fail("local_model_metadata_invalid");
  if (modelType !== "zipformer2") fail("local_model_unsupported");
  return { files, encoderMetadata: metadata.encoder };
}

// src/asr-win-job.ts
import { createRequire } from "node:module";
var EXTENDED_LIMITS = 9;
var PROCESS_MEMORY = 256;
var COMMIT_LIMIT = 2n ** 31n;
function applyWindowsAsrCommitLimit() {
  try {
    const require2 = createRequire(import.meta.url);
    if (process.arch !== "x64" && process.arch !== "arm64") process.exit(1);
    const ffi = process.arch === "x64" ? require2("@koromix/koffi-win32-x64") : require2("@koromix/koffi-win32-arm64");
    const kernel = ffi.load("kernel32.dll");
    const create = kernel.func("void *CreateJobObjectW(void *, void *)");
    const set = kernel.func("int SetInformationJobObject(void *, int, void *, uint32_t)");
    const assign = kernel.func("int AssignProcessToJobObject(void *, void *)");
    const current = kernel.func("void *GetCurrentProcess()");
    const query = kernel.func("int QueryInformationJobObject(void *, int, void *, uint32_t, void *)");
    const close = kernel.func("int CloseHandle(void *)");
    const job = create(null, null);
    if (!job) process.exit(1);
    const info = Buffer.alloc(144);
    info.writeUInt32LE(PROCESS_MEMORY, 16);
    info.writeBigUInt64LE(COMMIT_LIMIT, 112);
    if (!set(job, EXTENDED_LIMITS, info, info.length) || !assign(job, current())) process.exit(1);
    if (!close(job)) process.exit(1);
    info.fill(0);
    if (!query(null, EXTENDED_LIMITS, info, info.length, null)) process.exit(1);
    if (!(info.readUInt32LE(16) & PROCESS_MEMORY) || info.readBigUInt64LE(112) !== COMMIT_LIMIT) process.exit(1);
  } catch {
    process.exit(1);
  }
}

// src/asr-child.ts
if (process.send && process.argv[2] === "--dsh-asr-parent-watch") {
  const watch = new Worker(`
    const { Socket } = require('node:net')
    const exit = () => process.kill(process.pid, 'SIGKILL')
    try {
      const pipe = new Socket({ fd: 4, readable: true, writable: false })
      pipe.on('end', exit).on('error', exit).resume()
    } catch {
      exit()
    }
  `, { eval: true });
  watch.on("error", () => process.exit(1));
  watch.unref();
}
var group = process.env.DSHVM_ASR_CGROUP;
if (group !== void 0) {
  try {
    const root = "/sys/fs/cgroup";
    if (process.platform !== "linux" || !group.startsWith(root + "/") || group.split("/").includes("..")) process.exit(1);
    if (realpathSync(group) !== group || !/^[1-9]\d*$/.test(readFileSync(`${group}/memory.max`, "utf8").trim())) process.exit(1);
    const membership = (pid) => readFileSync(`/proc/${pid}/cgroup`, "utf8").match(/^0::(\/.*)$/m)?.[1];
    const target = group.slice(root.length);
    const host = membership(process.ppid);
    if (!host || host === target || host.startsWith(target + "/")) process.exit(1);
    writeFileSync(`${group}/cgroup.procs`, "0");
    if (membership(process.pid) !== target) process.exit(1);
  } catch {
    process.exit(1);
  }
}
if (process.platform === "win32" && process.send) applyWindowsAsrCommitLimit();
var { createOnlineRecognizer } = (await import("sherpa-onnx")).default;
var SAMPLE_RATE = 16e3;
var DEFAULT_PAD_SEC = 0.5;
var PROBE_SEC = 0.5;
var MAX_FEED_BYTES = 8 * 1024 * 1024;
var MAX_RESPONSE_BYTES = 12 * 1024 * 1024;
var ChildRequestError = class extends Error {
  code;
  constructor(code) {
    super(code);
    this.name = "ChildRequestError";
    this.code = code;
  }
};
var recognizer = null;
var initialized = false;
var padSec = DEFAULT_PAD_SEC;
var streams = /* @__PURE__ */ new Map();
var failedStreams = /* @__PURE__ */ new Set();
var safeFreeStream = (stream) => {
  try {
    stream.free();
  } catch {
  }
};
var safeFreeRecognizer = () => {
  if (!recognizer) return;
  const rec = recognizer;
  recognizer = null;
  try {
    rec.free();
  } catch {
  }
};
var releaseStream = (streamId) => {
  const stream = streams.get(streamId);
  if (!stream) return;
  streams.delete(streamId);
  safeFreeStream(stream);
};
var releaseAllStreams = () => {
  for (const id of [...streams.keys()]) releaseStream(id);
};
var failStream = (streamId) => {
  releaseStream(streamId);
  failedStreams.add(streamId);
};
var sendMessage = (msg, after) => {
  let payload = msg;
  let downgraded = false;
  try {
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_RESPONSE_BYTES) {
      const id = typeof payload.id === "number" ? payload.id : 0;
      payload = { id, ok: false, error: "local_model_response_too_large" };
      downgraded = true;
    }
  } catch {
    const id = typeof payload.id === "number" ? payload.id : 0;
    payload = { id, ok: false, error: "local_model_response_too_large" };
    downgraded = true;
  }
  if (typeof process.send !== "function") {
    after?.();
    return !downgraded;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    after?.();
  };
  try {
    process.send(payload, () => finish());
  } catch {
    finish();
    return !downgraded;
  }
  if (after) {
    const timer = setTimeout(finish, 500);
    if (typeof timer.unref === "function") timer.unref();
  }
  return !downgraded;
};
var reply = (id, payload, after) => {
  return sendMessage({ id, ...payload }, after);
};
var failInit = (id, code) => {
  releaseAllStreams();
  failedStreams.clear();
  safeFreeRecognizer();
  initialized = false;
  reply(id, { ok: false, error: code }, () => process.exit(1));
};
var drain = (rec, stream) => {
  while (rec.isReady(stream)) rec.decode(stream);
};
var readText = (rec, stream) => {
  const result = rec.getResult(stream);
  if (!result || typeof result.text !== "string") throw new Error("bad result");
  return result.text;
};
var runProbe = (rec) => {
  const stream = rec.createStream();
  try {
    stream.acceptWaveform(SAMPLE_RATE, new Float32Array(Math.round(SAMPLE_RATE * PROBE_SEC)));
    stream.inputFinished();
    let decodes = 0;
    while (rec.isReady(stream)) {
      rec.decode(stream);
      decodes++;
    }
    readText(rec, stream);
    if (decodes < 1) throw new Error("probe decode did not run");
  } finally {
    safeFreeStream(stream);
  }
};
var parseInit = (msg) => {
  let parsedPad = DEFAULT_PAD_SEC;
  if (msg.padSec !== void 0) {
    if (typeof msg.padSec !== "number" || !Number.isFinite(msg.padSec) || msg.padSec < 0 || msg.padSec > 5) {
      throw new ChildRequestError("local_model_config_invalid");
    }
    parsedPad = msg.padSec;
  }
  let cacheDir;
  if (msg.cacheDir !== void 0) {
    if (typeof msg.cacheDir !== "string") throw new ChildRequestError("local_model_config_invalid");
    cacheDir = msg.cacheDir;
  }
  let managedPaths;
  if (msg.managedPaths !== void 0) {
    if (!Array.isArray(msg.managedPaths) || msg.managedPaths.some((p) => typeof p !== "string")) {
      throw new ChildRequestError("local_model_config_invalid");
    }
    managedPaths = msg.managedPaths;
  }
  const model = {
    dir: msg.dir,
    encoder: msg.encoder,
    decoder: msg.decoder,
    joiner: msg.joiner,
    tokens: msg.tokens
  };
  return { model, cacheDir, managedPaths, padSec: parsedPad };
};
var handleInit = async (msg, id) => {
  if (initialized || recognizer) {
    failInit(id, "local_model_already_initialized");
    return;
  }
  try {
    const cfg = parseInit(msg);
    const validation = await validateLocalModelForLoad(
      cfg.model,
      {
        ...cfg.cacheDir !== void 0 ? { cacheDir: cfg.cacheDir } : {},
        ...cfg.managedPaths !== void 0 ? { managedPaths: cfg.managedPaths } : {}
      }
    );
    const files = validation.files;
    const rec = createOnlineRecognizer({
      modelConfig: {
        transducer: {
          encoder: files.encoder,
          decoder: files.decoder,
          joiner: files.joiner
        },
        tokens: files.tokens,
        numThreads: 1,
        provider: "cpu",
        debug: 0,
        modelType: "zipformer2"
      },
      featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
      decodingMethod: "greedy_search"
    });
    try {
      runProbe(rec);
    } catch (e) {
      try {
        rec.free();
      } catch {
      }
      throw e;
    }
    recognizer = rec;
    padSec = cfg.padSec;
    initialized = true;
    reply(id, { ok: true });
  } catch (e) {
    const code = e instanceof LocalModelError ? e.code : e instanceof ChildRequestError ? e.code : "local_model_init_failed";
    failInit(id, code);
  }
};
var decodeSamples = (raw) => {
  if (typeof raw !== "string") throw new ChildRequestError("local_model_invalid_request");
  if (raw.length === 0) return new Float32Array(0);
  if (raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) {
    throw new ChildRequestError("local_model_decode_failed");
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length % 4 !== 0) throw new ChildRequestError("local_model_decode_failed");
  if (buf.length > MAX_FEED_BYTES) throw new ChildRequestError("local_model_payload_too_large");
  const copy = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Float32Array(copy);
};
var handleFeed = (msg, id) => {
  if (!initialized || !recognizer) {
    reply(id, { ok: false, error: "local_model_not_initialized" });
    return;
  }
  const rec = recognizer;
  const streamId = msg.streamId;
  if (typeof streamId !== "string" || streamId.length === 0) {
    reply(id, { ok: false, error: "local_model_invalid_request" });
    return;
  }
  if (failedStreams.has(streamId)) {
    reply(id, { ok: false, error: "local_model_stream_failed" });
    return;
  }
  const final = msg.final === true;
  let samples;
  try {
    samples = decodeSamples(msg.samples);
  } catch (e) {
    const code = e instanceof ChildRequestError ? e.code : "local_model_decode_failed";
    failStream(streamId);
    reply(id, { ok: false, error: code });
    return;
  }
  try {
    let stream = streams.get(streamId);
    if (!stream && samples.length === 0) {
      reply(id, { ok: true, text: "" });
      return;
    }
    if (!stream) {
      stream = rec.createStream();
      streams.set(streamId, stream);
    }
    if (!final) {
      if (samples.length > 0) stream.acceptWaveform(SAMPLE_RATE, samples);
      drain(rec, stream);
      const sent2 = reply(id, { ok: true, text: readText(rec, stream) });
      if (!sent2) failStream(streamId);
      return;
    }
    let sent = true;
    try {
      if (samples.length > 0) stream.acceptWaveform(SAMPLE_RATE, samples);
      const padSamples = Math.round(SAMPLE_RATE * padSec);
      if (padSamples > 0) stream.acceptWaveform(SAMPLE_RATE, new Float32Array(padSamples));
      stream.inputFinished();
      drain(rec, stream);
      sent = reply(id, { ok: true, text: readText(rec, stream) });
    } finally {
      streams.delete(streamId);
      safeFreeStream(stream);
    }
    if (!sent) failedStreams.add(streamId);
  } catch {
    failStream(streamId);
    reply(id, { ok: false, error: "local_model_decode_failed" });
  }
};
var handleReset = (msg, id) => {
  try {
    if (typeof msg.streamId === "string") {
      releaseStream(msg.streamId);
      failedStreams.delete(msg.streamId);
    } else {
      releaseAllStreams();
      failedStreams.clear();
    }
  } catch {
  }
  reply(id, { ok: true });
};
var handleShutdown = (id) => {
  releaseAllStreams();
  failedStreams.clear();
  safeFreeRecognizer();
  initialized = false;
  reply(id, { ok: true }, () => process.exit(0));
};
var handleMessage = async (raw) => {
  if (!raw || typeof raw !== "object") return;
  const msg = raw;
  const id = msg.id;
  if (typeof id !== "number" || !Number.isSafeInteger(id)) return;
  const op = msg.op;
  try {
    if (op === "init") {
      await handleInit(msg, id);
      return;
    }
    if (op === "feed") {
      handleFeed(msg, id);
      return;
    }
    if (op === "reset") {
      handleReset(msg, id);
      return;
    }
    if (op === "shutdown") {
      handleShutdown(id);
      return;
    }
    reply(id, { ok: false, error: "local_model_invalid_request" });
  } catch {
    if (op === "init") failInit(id, "local_model_init_failed");
    else if (op === "feed") reply(id, { ok: false, error: "local_model_decode_failed" });
    else reply(id, { ok: false, error: "local_model_invalid_request" });
  }
};
process.on("disconnect", () => {
  releaseAllStreams();
  safeFreeRecognizer();
  process.exit(0);
});
var messageChain = Promise.resolve();
process.on("message", (raw) => {
  messageChain = messageChain.then(() => handleMessage(raw)).catch(() => void 0);
});
