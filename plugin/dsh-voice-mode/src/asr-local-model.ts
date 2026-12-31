/**
 * 自定义本地流式 ASR 模型：路径归属校验 + ONNX 加载前扫描（B1 隔离实验）。
 *
 * 只做两件必须的事：
 *  1) 四个文件是受控目录下的普通文件、互不重复的单层基名、不与受管 cacheDir 重叠；
 *  2) 三个 ONNX 在创建推理会话前结构化拒绝 TensorProto.external_data / EXTERNAL，
 *     并读取 ModelProto.metadata_props 供 encoder 的 model_type=zipformer2 校验。
 *
 * 不写文件、不联网、不做算子/形状/词表全量校验；其余契约交给 sherpa-onnx 加载与短解码探针。
 */
import { lstat, readFile, realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export type LocalModelErrorCode =
  | 'local_model_path_invalid'
  | 'local_model_file_missing'
  | 'local_model_file_changed'
  | 'local_model_overlap'
  | 'local_model_too_large'
  | 'local_model_invalid_onnx'
  | 'local_model_external_data'
  | 'local_model_metadata_invalid'
  | 'local_model_unsupported'

/** 稳定错误码；message 只放错误码，绝不带出绝对路径或文件内容。 */
export class LocalModelError extends Error {
  readonly code: LocalModelErrorCode

  constructor(code: LocalModelErrorCode) {
    super(code)
    this.name = 'LocalModelError'
    this.code = code
  }
}

export interface LocalModelFiles {
  encoder: string
  decoder: string
  joiner: string
  tokens: string
}

export interface LocalModelDirConfig {
  dir: string
  encoder: string
  decoder: string
  joiner: string
  tokens: string
}

export interface LocalModelCheckOptions {
  /** 受管缓存目录；与自定义目录互含或相等时拒绝。 */
  cacheDir?: string
  /** 其他受管固定仓库/重定向后的实际路径；与自定义目录互含或相等时拒绝。 */
  managedPaths?: string[]
}

export interface LocalModelValidation {
  files: LocalModelFiles
  encoderMetadata: Record<string, string>
}

/** 单文件读取上限（B1 记录值；官方中文 encoder 约 154MiB）。 */
export const LOCAL_MODEL_MAX_FILE_BYTES = 512 * 1024 * 1024
/** 四文件总大小上限（单文件上限之外再限制总预算）。 */
export const LOCAL_MODEL_MAX_TOTAL_BYTES = 768 * 1024 * 1024
/** ONNX 嵌套消息深度/消息总数上限，防构造畸形文件拖垮解析。 */
export const LOCAL_MODEL_MAX_ONNX_DEPTH = 64
export const LOCAL_MODEL_MAX_ONNX_MESSAGES = 1_000_000

const FILE_KEYS = ['encoder', 'decoder', 'joiner', 'tokens'] as const
const MODEL_KEYS = ['encoder', 'decoder', 'joiner'] as const
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(\..*)?$/i
/** protobuf 合法字段号上限（2^29 - 1）。 */
const MAX_PROTO_FIELD = 536_870_911

function fail(code: LocalModelErrorCode): never {
  throw new LocalModelError(code)
}

const isWindows = (): boolean => process.platform === 'win32'

const stripWinPrefix = (p: string): string =>
  isWindows() && p.startsWith('\\\\?\\') ? p.slice(4) : p

/** 规范化绝对路径；Windows 下大小写不敏感。 */
const canonical = (p: string): string => {
  const r = stripWinPrefix(resolve(p))
  return isWindows() ? r.toLowerCase() : r
}

const samePath = (a: string, b: string): boolean => canonical(a) === canonical(b)

const sameName = (a: string, b: string): boolean =>
  isWindows() ? a.toLowerCase() === b.toLowerCase() : a === b

const isMissingError = (e: unknown): boolean => {
  const code = (e as NodeJS.ErrnoException | undefined)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/** 目录字符串本身的静态校验（尚不触盘）。 */
function validateDirString(dir: unknown): asserts dir is string {
  if (typeof dir !== 'string' || dir.length === 0 || /[\x00-\x1f\x7f]/.test(dir)) fail('local_model_path_invalid')
  if (!isAbsolute(dir)) fail('local_model_path_invalid')
  // 规范化前拒绝精确的 ".." 路径分量；"..managed-cache" 这类合法名字不受影响。
  if ((isWindows() ? dir.split(/[\\/]+/) : dir.split('/')).includes('..')) fail('local_model_path_invalid')
  if (isWindows()) {
    // Windows 仅接受显式盘符的本机路径；逐组件检查别名/保留名/非法字符。
    if (!/^[A-Za-z]:[\\/]/.test(dir)) fail('local_model_path_invalid')
    if (dir.slice(2).includes(':')) fail('local_model_path_invalid')
    for (const part of dir.slice(3).split(/[\\/]+/)) {
      if (!part) continue
      if (/[. ]$/.test(part) || WINDOWS_RESERVED.test(part) || /[<>"|?*]/.test(part)) {
        fail('local_model_path_invalid')
      }
    }
  } else {
    // UNC / 网络路径不属于首版受支持的本机绝对目录。
    if (/^[\\/]{2}/.test(dir)) fail('local_model_path_invalid')
    const base = basename(resolve(dir))
    if (base === '.' || base === '..' || /[. ]$/.test(base)) fail('local_model_path_invalid')
  }
}

/** 单层基名：拒绝跨平台危险名、分隔符、ADS、保留设备名、尾点/尾空格。 */
function validateFileName(name: unknown): asserts name is string {
  if (typeof name !== 'string' || name.length === 0) fail('local_model_path_invalid')
  if (name === '.' || name === '..') fail('local_model_path_invalid')
  if (/[\x00-\x1f\x7f\/\\:<>"|?*]/.test(name)) fail('local_model_path_invalid')
  if (/[. ]$/.test(name)) fail('local_model_path_invalid')
  if (WINDOWS_RESERVED.test(name)) fail('local_model_path_invalid')
}

const resolveDir = async (dir: string): Promise<{ resolved: string; real: string }> => {
  const resolved = resolve(dir)
  let st
  try {
    st = await lstat(resolved)
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_path_invalid')
  }
  if (st.isSymbolicLink() || !st.isDirectory()) fail('local_model_path_invalid')
  let real: string
  try {
    real = stripWinPrefix(resolve(await realpath(resolved)))
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_path_invalid')
  }
  // 严格 B1：目录自身及父路径组件不得是符号链接/重定向。
  if (!samePath(real, resolved)) fail('local_model_path_invalid')
  return { resolved, real }
}

const resolveFile = async (dir: string, name: string): Promise<{ path: string; size: number }> => {
  const full = join(dir, name)
  let st
  try {
    st = await lstat(full)
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_path_invalid')
  }
  if (st.isSymbolicLink() || !st.isFile()) fail('local_model_path_invalid')
  if (st.size <= 0) fail('local_model_file_missing')
  if (st.size > LOCAL_MODEL_MAX_FILE_BYTES) fail('local_model_too_large')
  let real: string
  try {
    real = stripWinPrefix(resolve(await realpath(full)))
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_path_invalid')
  }
  if (!samePath(real, full) || !samePath(dirname(real), dir) || !sameName(basename(real), name)) {
    fail('local_model_path_invalid')
  }
  return { path: full, size: st.size }
}

const pathsOverlap = (a: string, b: string): boolean => {
  const ca = canonical(a)
  const cb = canonical(b)
  if (ca === cb) return true
  const contains = (parent: string, child: string): boolean => {
    const rel = relative(parent, child)
    // 只有精确的 ".." 或 "../" 前缀才是上级目录；"..managed-cache" 是合法子目录名。
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
  }
  return contains(ca, cb) || contains(cb, ca)
}

const resolveManagedPath = async (raw: unknown): Promise<string> => {
  if (typeof raw !== 'string' || raw.length === 0 || raw.includes('\0')) fail('local_model_path_invalid')
  // 必须在 resolve/realpath 前按原始字符串拒绝精确 ".." 分量：
  // 例如 /proc/self/root/../tmp/x 的真实文件系统语义依赖 symlink 后再回退，词法规范化会改写归属。
  if ((isWindows() ? raw.split(/[\\/]+/) : raw.split('/')).includes('..')) fail('local_model_path_invalid')
  return realpathWithMissingTail(raw)
}

/**
 * 对尚未创建的末级路径也保留已存在上级的 realpath 重定向：
 * 从最近存在的上级 realpath 起，追加剩余路径分量。
 */
const realpathWithMissingTail = async (raw: string): Promise<string> => {
  const resolved = stripWinPrefix(resolve(raw))
  let current = resolved
  const tail: string[] = []
  for (;;) {
    try {
      const real = stripWinPrefix(resolve(await realpath(current)))
      return tail.length > 0 ? stripWinPrefix(resolve(join(real, ...tail.reverse()))) : real
    } catch {
      const parent = dirname(current)
      if (parent === current) return resolved
      tail.push(basename(current))
      current = parent
    }
  }
}

/**
 * 校验自定义模型目录配置并返回规范化绝对文件路径。
 * 错误：local_model_path_invalid / local_model_file_missing / local_model_overlap / local_model_too_large。
 */
export async function resolveLocalModelFiles(
  config: LocalModelDirConfig,
  options: LocalModelCheckOptions = {},
): Promise<LocalModelFiles> {
  if (!config || typeof config !== 'object') fail('local_model_path_invalid')
  validateDirString(config.dir)
  const names: Record<(typeof FILE_KEYS)[number], string> = {
    encoder: config.encoder,
    decoder: config.decoder,
    joiner: config.joiner,
    tokens: config.tokens,
  }
  const seen = new Set<string>()
  for (const key of FILE_KEYS) {
    validateFileName(names[key])
    // 跨平台按大小写不敏感判重：Windows 上 A.onnx 与 a.onnx 是同一文件。
    const folded = names[key].toLowerCase()
    if (seen.has(folded)) fail('local_model_path_invalid')
    seen.add(folded)
  }
  const dirInfo = await resolveDir(config.dir)
  const files = {} as LocalModelFiles
  let totalBytes = 0
  for (const key of FILE_KEYS) {
    const resolved = await resolveFile(dirInfo.resolved, names[key])
    files[key] = resolved.path
    totalBytes += resolved.size
  }
  if (totalBytes > LOCAL_MODEL_MAX_TOTAL_BYTES) fail('local_model_too_large')
  const managedPaths: string[] = []
  if (options.cacheDir !== undefined) managedPaths.push(await resolveManagedPath(options.cacheDir))
  if (options.managedPaths !== undefined) {
    if (!Array.isArray(options.managedPaths)) fail('local_model_path_invalid')
    for (const p of options.managedPaths) managedPaths.push(await resolveManagedPath(p))
  }
  for (const managed of managedPaths) {
    if (pathsOverlap(dirInfo.real, managed)) fail('local_model_overlap')
  }
  return files
}

// ---------------------------------------------------------------------------
// ONNX protobuf 结构化扫描
// ---------------------------------------------------------------------------

interface Reader {
  buf: Buffer
  pos: number
  end: number
}

interface ParseState {
  messages: number
}

class ProtoError extends Error {}

function protoErr(): never {
  throw new ProtoError('invalid onnx wire')
}

const enter = (state: ParseState, depth: number): void => {
  if (depth > LOCAL_MODEL_MAX_ONNX_DEPTH) protoErr()
  state.messages++
  if (state.messages > LOCAL_MODEL_MAX_ONNX_MESSAGES) protoErr()
}

const readVarint = (r: Reader): number => {
  let value = 0n
  let shift = 0n
  for (let i = 0; i < 10; i++) {
    if (r.pos >= r.end) protoErr()
    const b = r.buf[r.pos++]
    value |= BigInt(b & 0x7f) << shift
    if ((b & 0x80) === 0) {
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) protoErr()
      return Number(value)
    }
    shift += 7n
  }
  protoErr()
}

const skipVarint = (r: Reader): void => {
  for (let i = 0; i < 10; i++) {
    if (r.pos >= r.end) protoErr()
    const b = r.buf[r.pos++]
    if ((b & 0x80) === 0) {
      if (i === 9 && b > 1) protoErr()
      return
    }
  }
  protoErr()
}

const readTag = (r: Reader): { field: number; wire: number } => {
  const tag = readVarint(r)
  if (tag <= 0) protoErr()
  const field = Math.floor(tag / 8)
  const wire = tag % 8
  if (field <= 0 || field > MAX_PROTO_FIELD) protoErr()
  // 3/4 为已废弃的 group；6/7 非法。
  if (wire === 3 || wire === 4 || wire === 6 || wire === 7) protoErr()
  return { field, wire }
}

const skipField = (r: Reader, wire: number): void => {
  switch (wire) {
    case 0:
      skipVarint(r)
      return
    case 1:
      if (r.end - r.pos < 8) protoErr()
      r.pos += 8
      return
    case 2: {
      const len = readVarint(r)
      if (len > r.end - r.pos) protoErr()
      r.pos += len
      return
    }
    case 5:
      if (r.end - r.pos < 4) protoErr()
      r.pos += 4
      return
    default:
      protoErr()
  }
}

const readBytes = (r: Reader, wire: number): Reader => {
  if (wire !== 2) protoErr()
  const len = readVarint(r)
  if (len > r.end - r.pos) protoErr()
  const start = r.pos
  r.pos += len
  return { buf: r.buf, pos: start, end: start + len }
}

const readString = (r: Reader, wire: number): string => {
  const sub = readBytes(r, wire)
  return sub.buf.toString('utf8', sub.pos, sub.end)
}

const parseStringEntry = (r: Reader, state: ParseState, depth: number): { key: string; value: string } => {
  enter(state, depth)
  let key = ''
  let value = ''
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 1) key = readString(r, wire)
    else if (field === 2) value = readString(r, wire)
    else skipField(r, wire)
  }
  return { key, value }
}

/** TensorProto：字段 13 external_data 存在即拒；字段 14 data_location 非 0 即拒。 */
const parseTensor = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 13) {
      // 先按消息格式校验 wire 与长度（截断/缺长度属于非法 ONNX），再按存在即拒绝外部数据。
      readBytes(r, wire)
      fail('local_model_external_data')
    } else if (field === 14) {
      if (wire !== 0) protoErr()
      if (readVarint(r) !== 0) fail('local_model_external_data')
    } else {
      // raw_data(9)、数值字段、dims 等权重负载/无关字段直接跳过，不做字符串扫描。
      skipField(r, wire)
    }
  }
}

const parseSparseTensor = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 1 || field === 2) parseTensor(readBytes(r, wire), state, depth + 1)
    else skipField(r, wire)
  }
}

const parseAttribute = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    switch (field) {
      case 5: // t
      case 10: // tensors
        parseTensor(readBytes(r, wire), state, depth + 1)
        break
      case 6: // g
      case 11: // graphs
        parseGraph(readBytes(r, wire), state, depth + 1)
        break
      case 22: // sparse_tensor
      case 23: // sparse_tensors
        parseSparseTensor(readBytes(r, wire), state, depth + 1)
        break
      default:
        // tp/type_protos 等不含 TensorProto 的字段跳过。
        skipField(r, wire)
    }
  }
}

const parseNode = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 5) parseAttribute(readBytes(r, wire), state, depth + 1)
    else skipField(r, wire)
  }
}

const parseGraph = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 1) parseNode(readBytes(r, wire), state, depth + 1)
    else if (field === 5) parseTensor(readBytes(r, wire), state, depth + 1)
    else if (field === 15) parseSparseTensor(readBytes(r, wire), state, depth + 1)
    else skipField(r, wire)
  }
}

const parseTrainingInfo = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 1 || field === 2) parseGraph(readBytes(r, wire), state, depth + 1)
    else skipField(r, wire)
  }
}

const parseFunction = (r: Reader, state: ParseState, depth: number): void => {
  enter(state, depth)
  while (r.pos < r.end) {
    const { field, wire } = readTag(r)
    if (field === 7) parseNode(readBytes(r, wire), state, depth + 1)
    else if (field === 11) parseAttribute(readBytes(r, wire), state, depth + 1)
    else skipField(r, wire)
  }
}

const parseModel = (buf: Buffer): Record<string, string> => {
  const root: Reader = { buf, pos: 0, end: buf.length }
  const state: ParseState = { messages: 0 }
  enter(state, 0)
  const metadata: Record<string, string> = {}
  while (root.pos < root.end) {
    const { field, wire } = readTag(root)
    switch (field) {
      case 7: // graph
        parseGraph(readBytes(root, wire), state, 1)
        break
      case 14: {
        const entry = parseStringEntry(readBytes(root, wire), state, 1)
        metadata[entry.key] = entry.value
        break
      }
      case 20: // training_info
        parseTrainingInfo(readBytes(root, wire), state, 1)
        break
      case 25: // functions
        parseFunction(readBytes(root, wire), state, 1)
        break
      default:
        skipField(root, wire)
    }
  }
  return metadata
}

/**
 * 读取并结构化扫描一个 ONNX 文件，返回 ModelProto.metadata_props。
 * 拒绝：超限（local_model_too_large）、外部数据（local_model_external_data）、
 * 截断/非法 wire/长度溢出/深度或消息超限（local_model_invalid_onnx）。
 */
export async function inspectOnnxModel(filePath: string): Promise<{ metadata: Record<string, string> }> {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) {
    fail('local_model_path_invalid')
  }
  let st
  try {
    st = await lstat(filePath)
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_path_invalid')
  }
  if (st.isSymbolicLink() || !st.isFile()) fail('local_model_path_invalid')
  if (st.size > LOCAL_MODEL_MAX_FILE_BYTES) fail('local_model_too_large')
  if (st.size === 0) fail('local_model_invalid_onnx')
  let buf: Buffer
  try {
    buf = await readFile(filePath)
  } catch (e) {
    if (isMissingError(e)) fail('local_model_file_missing')
    fail('local_model_invalid_onnx')
  }
  if (buf.length > LOCAL_MODEL_MAX_FILE_BYTES) fail('local_model_too_large')
  try {
    return { metadata: parseModel(buf) }
  } catch (e) {
    if (e instanceof LocalModelError) throw e
    fail('local_model_invalid_onnx')
  }
}

/** 扫描后、加载前复核：目录/文件仍是普通对象、规范路径未变、身份与大小未变。 */
const snapshotModel = async (files: LocalModelFiles, dir: string): Promise<string> => {
  const parts: string[] = []
  try {
    const d = await lstat(dir)
    if (d.isSymbolicLink() || !d.isDirectory()) fail('local_model_file_changed')
    const dReal = stripWinPrefix(resolve(await realpath(dir)))
    if (!samePath(dReal, dir)) fail('local_model_file_changed')
    parts.push(`d:${d.dev}:${d.ino}:${d.mtimeMs}:${d.mode}`)
    for (const key of FILE_KEYS) {
      const f = files[key]
      const st = await lstat(f)
      if (st.isSymbolicLink() || !st.isFile() || st.size <= 0) fail('local_model_file_changed')
      const real = stripWinPrefix(resolve(await realpath(f)))
      if (!samePath(real, f) || !samePath(dirname(real), dir) || !sameName(basename(real), basename(f))) {
        fail('local_model_file_changed')
      }
      parts.push(`${key}:${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.mode}`)
    }
  } catch (e) {
    if (e instanceof LocalModelError) throw e
    fail('local_model_file_changed')
  }
  return parts.join('|')
}

/**
 * B1 子进程加载前门禁：路径归属 → 三个 ONNX 外部数据扫描 → 复核身份 → encoder metadata 校验。
 * 返回规范化路径与 encoder metadata；其余算子/形状/词表/流式兼容性交给 sherpa 加载与探针。
 */
export async function validateLocalModelForLoad(
  config: LocalModelDirConfig,
  options: LocalModelCheckOptions = {},
): Promise<LocalModelValidation> {
  const files = await resolveLocalModelFiles(config, options)
  const dir = resolve(config.dir)
  const before = await snapshotModel(files, dir)
  const metadata: Record<(typeof MODEL_KEYS)[number], Record<string, string>> = {
    encoder: {},
    decoder: {},
    joiner: {},
  }
  for (const key of MODEL_KEYS) {
    metadata[key] = (await inspectOnnxModel(files[key])).metadata
  }
  const after = await snapshotModel(files, dir)
  if (before !== after) fail('local_model_file_changed')
  const modelType = metadata.encoder.model_type
  if (typeof modelType !== 'string' || modelType.length === 0) fail('local_model_metadata_invalid')
  if (modelType !== 'zipformer2') fail('local_model_unsupported')
  return { files, encoderMetadata: metadata.encoder }
}
