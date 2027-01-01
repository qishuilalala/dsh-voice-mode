/**
 * B1 自定义本地流式 ASR 模型：路径归属校验 + ONNX 外部数据/元数据扫描。
 * 运行：node test/asr-custom-model.test.mjs
 *
 * 默认只依赖合成的最小 protobuf 样本；本机缓存存在时额外用真实中文模型只读核对，
 * 缺失则打印 SKIP（不失败、不联网）。
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
// macOS 默认 tmpdir 为 /var -> /private/var；只规范临时根真实路径。中文与空格编进 mkdtemp 前缀。
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'dshvm-语音 模型-')))
const bundle = join(tmp, 'asr-local-model.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr-local-model.ts')],
  outfile: bundle,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
})
const mod = await import(pathToFileURL(bundle).href)
const { resolveLocalModelFiles, inspectOnnxModel, validateLocalModelForLoad, LOCAL_MODEL_MAX_FILE_BYTES } = mod

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const skip = (name, why) => console.log(`  - SKIP ${name}${why ? `：${why}` : ''}`)

const expectCode = async (promise, code) => {
  await assert.rejects(promise, (e) => {
    assert.equal(e?.code, code, `期望 ${code}，实际 ${e?.code}`)
    assert.equal(e?.message, code, '错误 message 只应是稳定码，不得带路径/内容')
    return true
  })
}

// --- 最小 protobuf 编码工具（仅覆盖测试需要的 ONNX 字段） ---
const varint = (value) => {
  let n = BigInt(value)
  const out = []
  do {
    let b = Number(n & 0x7fn)
    n >>= 7n
    if (n > 0n) b |= 0x80
    out.push(b)
  } while (n > 0n)
  return Buffer.from(out)
}
const tag = (field, wire) => varint((BigInt(field) << 3n) | BigInt(wire))
const fVarint = (field, value) => Buffer.concat([tag(field, 0), varint(value)])
const fBytes = (field, buf) => Buffer.concat([tag(field, 2), varint(buf.length), buf])
const fStr = (field, str) => fBytes(field, Buffer.from(str, 'utf8'))
const meta = (key, value) => Buffer.concat([fStr(1, key), fStr(2, value)])
const tensor = ({ raw = Buffer.from([1, 2, 3, 4]), externalData = false, dataLocation } = {}) => {
  const parts = [fVarint(1, 1), fVarint(2, 1), fStr(8, 't'), fBytes(9, raw)]
  if (externalData) parts.push(fBytes(13, Buffer.alloc(0)))
  if (dataLocation !== undefined) parts.push(fVarint(14, dataLocation))
  return Buffer.concat(parts)
}
const sparse = ({ values = tensor(), indices = tensor() } = {}) =>
  Buffer.concat([fBytes(1, values), fBytes(2, indices)])
const graph = ({ nodes = [], initializers = [], sparseInitializers = [] } = {}) =>
  Buffer.concat([
    fStr(2, 'g'),
    ...nodes.map((n) => fBytes(1, n)),
    ...initializers.map((t0) => fBytes(5, t0)),
    ...sparseInitializers.map((s) => fBytes(15, s)),
  ])
const attribute = ({ name = 'a', tensor: ten, tensors = [], graph: gr, graphs = [], sparseTensor, sparseTensors = [] } = {}) => {
  const parts = [fStr(1, name)]
  if (ten) parts.push(fBytes(5, ten))
  if (gr) parts.push(fBytes(6, gr))
  parts.push(...tensors.map((x) => fBytes(10, x)))
  parts.push(...graphs.map((x) => fBytes(11, x)))
  if (sparseTensor) parts.push(fBytes(22, sparseTensor))
  parts.push(...sparseTensors.map((x) => fBytes(23, x)))
  return Buffer.concat(parts)
}
const node = (attrs = []) => Buffer.concat([fStr(4, 'Identity'), ...attrs.map((a) => fBytes(5, a))])
const fn = ({ name = 'f', nodes = [], attrs = [] } = {}) =>
  Buffer.concat([fStr(1, name), ...nodes.map((n) => fBytes(7, n)), ...attrs.map((a) => fBytes(11, a))])
const training = ({ init, algo } = {}) =>
  Buffer.concat([...(init ? [fBytes(1, init)] : []), ...(algo ? [fBytes(2, algo)] : [])])
const model = ({ graph: gr, metadata = [], functions = [], trainingInfos = [] } = {}) =>
  Buffer.concat([
    ...(gr ? [fBytes(7, gr)] : []),
    ...metadata.map(([k, v]) => fBytes(14, meta(k, v))),
    ...trainingInfos.map((x) => fBytes(20, x)),
    ...functions.map((x) => fBytes(25, x)),
  ])

const zipformerModel = (graphArg = graph({ initializers: [tensor({ raw: Buffer.from('abcd') })] })) =>
  model({ graph: graphArg, metadata: [['model_type', 'zipformer2'], ['comment', 'b1']] })

const writeModelAt = (dir, encoderBytes = zipformerModel(), names = {}) => {
  mkdirSync(dir, { recursive: true })
  const files = {
    encoder: 'enc.onnx',
    decoder: 'dec.onnx',
    joiner: 'join.onnx',
    tokens: 'tokens.txt',
    ...names,
  }
  writeFileSync(join(dir, files.encoder), encoderBytes)
  writeFileSync(join(dir, files.decoder), model({ graph: graph() }))
  writeFileSync(join(dir, files.joiner), model({ graph: graph() }))
  writeFileSync(join(dir, files.tokens), 'a\n')
  return { dir, ...files }
}
const writeModelDir = (name, encoderBytes = zipformerModel(), names = {}) =>
  writeModelAt(mkdtempSync(join(tmp, `${name}-`)), encoderBytes, names)

try {
  // ---------- 路径安全 ----------
  await t('路径：缺字段 / 相对目录 / 空目录 / 不存在的目录', async () => {
    const cfg = writeModelDir('path-static')
    await expectCode(resolveLocalModelFiles({ dir: cfg.dir }), 'local_model_path_invalid')
    await expectCode(resolveLocalModelFiles({ ...cfg, dir: '' }), 'local_model_path_invalid')
    await expectCode(resolveLocalModelFiles({ ...cfg, dir: 'relative/model' }), 'local_model_path_invalid')
    await expectCode(resolveLocalModelFiles({ ...cfg, dir: join(tmp, 'no-such-dir') }), 'local_model_file_missing')
  })

  await t('目录路径：规范化前拒绝精确 .. 分量，保留合法 ..managed-cache 目录名', async () => {
    const parent = mkdtempSync(join(tmp, 'dotdot-'))
    const cfg = writeModelAt(join(parent, 'model'))
    await expectCode(resolveLocalModelFiles({ ...cfg, dir: cfg.dir + '/../model' }), 'local_model_path_invalid')
    const dotted = writeModelAt(join(parent, '..managed-cache'))
    const ok = await resolveLocalModelFiles(dotted)
    assert.ok(ok.encoder.endsWith('enc.onnx'))
  })

  await t('文件名：分隔符 / ADS / NUL / . .. / 保留设备名 / 尾点尾空格 / 重复', async () => {
    const cfg = writeModelDir('bad-names')
    const bad = [
      'sub/enc.onnx',
      'sub\\enc.onnx',
      'enc:ads.onnx',
      'enc\0.onnx',
      '.',
      '..',
      'CON',
      'nul.onnx',
      'Com1.onnx',
      'LPT9.txt',
      'COM¹',
      'LPT².txt',
      'enc\x01.onnx',
      'enc.onnx.',
      'enc.onnx ',
    ]
    for (const name of bad) {
      await expectCode(resolveLocalModelFiles({ ...cfg, encoder: name }), 'local_model_path_invalid')
    }
    await expectCode(resolveLocalModelFiles({ ...cfg, decoder: cfg.encoder }), 'local_model_path_invalid')
    await expectCode(resolveLocalModelFiles({ ...cfg, decoder: cfg.encoder.toUpperCase() }), 'local_model_path_invalid')
  })

  await t('文件：缺失 / 非普通文件 / 空文件 / 超限 / symlink 逃逸与目录重定向', async () => {
    const cfg = writeModelDir('fs-checks')
    await expectCode(resolveLocalModelFiles({ ...cfg, encoder: 'missing.onnx' }), 'local_model_file_missing')

    const dirAsFile = writeModelDir('dir-as-file')
    rmSync(join(dirAsFile.dir, dirAsFile.encoder))
    mkdirSync(join(dirAsFile.dir, dirAsFile.encoder))
    await expectCode(resolveLocalModelFiles(dirAsFile), 'local_model_path_invalid')

    const empty = writeModelDir('empty-file')
    writeFileSync(join(empty.dir, empty.encoder), '')
    await expectCode(resolveLocalModelFiles(empty), 'local_model_file_missing')

    const huge = writeModelDir('too-large')
    truncateSync(join(huge.dir, huge.encoder), LOCAL_MODEL_MAX_FILE_BYTES + 1)
    await expectCode(resolveLocalModelFiles(huge), 'local_model_too_large')

    // 文件符号链接：即使指向同目录内的合法文件也拒绝
    const linkFile = writeModelDir('link-file')
    const target = join(linkFile.dir, 'real-enc.onnx')
    writeFileSync(target, zipformerModel())
    rmSync(join(linkFile.dir, linkFile.encoder))
    symlinkSync(target, join(linkFile.dir, linkFile.encoder))
    await expectCode(resolveLocalModelFiles(linkFile), 'local_model_path_invalid')

    // 目录符号链接：realpath 与 resolve 不一致即拒绝
    const realDir = writeModelDir('real-dir')
    const linkDir = join(tmp, 'linked-dir')
    symlinkSync(realDir.dir, linkDir)
    await expectCode(resolveLocalModelFiles({ ...realDir, dir: linkDir }), 'local_model_path_invalid')
  })

  await t('四文件总大小超过 768MiB（单文件仍 <= 512MiB）拒绝为 local_model_too_large', async () => {
    const dir = mkdtempSync(join(tmp, 'total-size-'))
    const big = 400 * 1024 * 1024
    for (const name of ['enc.onnx', 'dec.onnx']) {
      writeFileSync(join(dir, name), 'x')
      truncateSync(join(dir, name), big)
    }
    writeFileSync(join(dir, 'join.onnx'), 'x')
    writeFileSync(join(dir, 'tokens.txt'), 'a\n')
    await expectCode(
      resolveLocalModelFiles({
        dir,
        encoder: 'enc.onnx',
        decoder: 'dec.onnx',
        joiner: 'join.onnx',
        tokens: 'tokens.txt',
      }),
      'local_model_too_large',
    )
  })

  await t('与受管 cacheDir 相等 / 互相包含 / symlink 重定向均拒绝，兄弟目录放行', async () => {
    const cfg = writeModelDir('overlap')
    await expectCode(resolveLocalModelFiles(cfg, { cacheDir: cfg.dir }), 'local_model_overlap')
    await expectCode(resolveLocalModelFiles(cfg, { cacheDir: tmp }), 'local_model_overlap')
    await expectCode(resolveLocalModelFiles(cfg, { cacheDir: join(cfg.dir, 'managed-cache') }), 'local_model_overlap')
    // 回归：子目录名以 ".." 开头（如 "..managed-cache"）不得被误判为上级目录放行
    await expectCode(resolveLocalModelFiles(cfg, { cacheDir: cfg.dir + '/..managed-cache' }), 'local_model_overlap')
    const siblingCache = mkdtempSync(join(tmp, 'cache-sibling-'))
    await resolveLocalModelFiles(cfg, { cacheDir: siblingCache })
    const cacheLink = join(tmp, 'cache-link')
    symlinkSync(cfg.dir, cacheLink)
    await expectCode(resolveLocalModelFiles(cfg, { cacheDir: cacheLink }), 'local_model_overlap')
  })

  await t('managedPaths：受管固定仓库真实路径及其重定向路径与自定义目录互含均拒绝', async () => {
    const managedRoot = mkdtempSync(join(tmp, 'managed-'))
    const repo = join(managedRoot, 'csukuangfj', 'fixed-repo')
    const inside = writeModelAt(join(repo, 'custom-model'))
    const unrelatedCache = mkdtempSync(join(tmp, 'unrelated-cache-'))
    // cacheDir 本身不相交；仅 managedPaths（固定仓库真实路径）命中 -> 必须拦截
    await expectCode(
      resolveLocalModelFiles(inside, { cacheDir: unrelatedCache, managedPaths: [repo] }),
      'local_model_overlap',
    )
    await expectCode(
      resolveLocalModelFiles(inside, { cacheDir: unrelatedCache, managedPaths: [managedRoot] }),
      'local_model_overlap',
    )
    // 受管路径经 symlink 重定向后指向真实仓库，同样拦截
    const managedLink = join(tmp, 'managed-link')
    symlinkSync(managedRoot, managedLink)
    await expectCode(
      resolveLocalModelFiles(inside, { cacheDir: unrelatedCache, managedPaths: [managedLink] }),
      'local_model_overlap',
    )
    // 反方向：受管路径落在自定义目录内
    const outside = writeModelDir('managed-outside')
    const childManaged = join(outside.dir, 'fixed-repo')
    mkdirSync(childManaged)
    await expectCode(resolveLocalModelFiles(outside, { managedPaths: [childManaged] }), 'local_model_overlap')
    // 无关的受管路径不误杀
    await resolveLocalModelFiles(outside, {
      cacheDir: unrelatedCache,
      managedPaths: [join(unrelatedCache, 'csukuangfj', 'fixed-repo')],
    })
  })

  if (existsSync('/proc/self/root')) {
    await t('受管路径上级 realpath 重定向（末级未创建）：/proc/self/root 路径与规范路径均拦截', async () => {
      const cfg = writeModelDir('proc-root')
      const unrelatedCache = mkdtempSync(join(tmp, 'unrelated-proc-'))
      const viaRoot = '/proc/self/root' + cfg.dir
      // 已存在的重定向路径
      await expectCode(
        resolveLocalModelFiles(cfg, { cacheDir: unrelatedCache, managedPaths: [viaRoot] }),
        'local_model_overlap',
      )
      // 末级未创建，但上级经 /proc/self/root 重定向到同一目录
      await expectCode(
        resolveLocalModelFiles(cfg, {
          cacheDir: unrelatedCache,
          managedPaths: [viaRoot + '/not-yet-created-repo'],
        }),
        'local_model_overlap',
      )
      // cacheDir 也使用同一重定向+未创建末级
      await expectCode(
        resolveLocalModelFiles(cfg, { cacheDir: viaRoot + '/not-yet-created-cache' }),
        'local_model_overlap',
      )
      // 规范路径同样拒绝
      await expectCode(
        resolveLocalModelFiles(cfg, {
          cacheDir: unrelatedCache,
          managedPaths: [cfg.dir, cfg.dir + '/not-yet-created-repo'],
        }),
        'local_model_overlap',
      )
    })
  } else {
    skip('受管路径上级 realpath 重定向测试', '当前平台无 /proc/self/root')
  }

  // ---------- ONNX 扫描 ----------
  await t('合法合成模型通过：metadata 读取、多位置 TensorProto 无外部数据、raw_data 内伪字段不误报', async () => {
    const offendingBytes = Buffer.from([0x6a, 0x00]) // 若做字符串扫描会被误认成 TensorProto.external_data
    const rich = zipformerModel(
      graph({
        nodes: [
          node([
            attribute({ name: 'tensor', tensor: tensor({ raw: offendingBytes }) }),
            attribute({ name: 'tensors', tensors: [tensor()] }),
            attribute({ name: 'graph', graph: graph({ initializers: [tensor()] }) }),
            attribute({ name: 'graphs', graphs: [graph({ nodes: [node([attribute({ name: 'in', tensor: tensor() })])] })] }),
            attribute({ name: 'sparse', sparseTensor: sparse() }),
            attribute({ name: 'sparseList', sparseTensors: [sparse()] }),
          ]),
        ],
        initializers: [tensor({ raw: offendingBytes })],
        sparseInitializers: [sparse()],
      }),
    )
    const withExtras = model({
      graph: graph({
        initializers: [tensor({ raw: offendingBytes })],
        sparseInitializers: [sparse()],
        nodes: [
          node([
            attribute({ name: 'tensor', tensor: tensor({ raw: offendingBytes }) }),
            attribute({ name: 'tensors', tensors: [tensor()] }),
            attribute({ name: 'graph', graph: graph({ initializers: [tensor()] }) }),
            attribute({ name: 'graphs', graphs: [graph({ nodes: [node([attribute({ name: 'in', tensor: tensor() })])] })] }),
            attribute({ name: 'sparse', sparseTensor: sparse() }),
            attribute({ name: 'sparseList', sparseTensors: [sparse()] }),
          ]),
        ],
      }),
      metadata: [['model_type', 'zipformer2'], ['comment', 'rich']],
      functions: [
        fn({
          nodes: [node([attribute({ name: 'ft', tensor: tensor({ raw: offendingBytes }) })])],
          attrs: [attribute({ name: 'fa', tensor: tensor() })],
        }),
      ],
      trainingInfos: [
        training({
          init: graph({ initializers: [tensor()] }),
          algo: graph({ nodes: [node([attribute({ name: 'ga', tensor: tensor() })])] }),
        }),
      ],
    })
    const dir = writeModelDir('rich-valid', withExtras)
    const before = readdirSync(dir.dir).sort()
    const validation = await validateLocalModelForLoad(dir)
    assert.equal(validation.encoderMetadata.model_type, 'zipformer2')
    assert.equal(validation.encoderMetadata.comment, 'rich')
    assert.ok(validation.files.encoder.endsWith('enc.onnx'))
    assert.deepEqual(readdirSync(dir.dir).sort(), before, '校验不得在模型目录新增/改写文件')
    // rich 变量仅用于确认合法结构不会误报
    assert.ok(rich.length > 0)
  })

  await t('外部数据：initializer / sparse(values,indices) / node attribute(t,tensors,g,graphs,sparse) / function / training_info', async () => {
    const extTensor = tensor({ externalData: true })
    const locTensor = tensor({ dataLocation: 1 })
    const cases = [
      ['顶层 initializer external_data', graph({ initializers: [extTensor] })],
      ['顶层 initializer data_location=EXTERNAL', graph({ initializers: [locTensor] })],
      ['sparse_initializer values', graph({ sparseInitializers: [sparse({ values: extTensor })] })],
      ['sparse_initializer indices data_location', graph({ sparseInitializers: [sparse({ indices: locTensor })] })],
      ['node attribute.t', graph({ nodes: [node([attribute({ name: 't', tensor: extTensor })])] })],
      ['node attribute.tensors', graph({ nodes: [node([attribute({ name: 'ts', tensors: [locTensor] })])] })],
      ['node attribute.g 子图 initializer', graph({ nodes: [node([attribute({ name: 'g', graph: graph({ initializers: [extTensor] }) })])] })],
      [
        'node attribute.graphs 子图内属性',
        graph({
          nodes: [
            node([
              attribute({
                name: 'gs',
                graphs: [graph({ nodes: [node([attribute({ name: 'deep', tensor: locTensor })])] })],
              }),
            ]),
          ],
        }),
      ],
      ['node attribute.sparse_tensor.values', graph({ nodes: [node([attribute({ name: 'sp', sparseTensor: sparse({ values: extTensor }) })])] })],
      ['node attribute.sparse_tensors.indices', graph({ nodes: [node([attribute({ name: 'sps', sparseTensors: [sparse({ indices: locTensor })] })])] })],
      [
        'training_info.initialization',
        null,
        model({ graph: graph(), trainingInfos: [training({ init: graph({ initializers: [extTensor] }) })] }),
      ],
      [
        'training_info.algorithm',
        null,
        model({ graph: graph(), trainingInfos: [training({ algo: graph({ nodes: [node([attribute({ name: 'tt', tensor: locTensor })])] }) })] }),
      ],
      [
        'FunctionProto.child node attribute',
        null,
        model({
          graph: graph(),
          functions: [fn({ nodes: [node([attribute({ name: 'nt', tensor: extTensor })])] })],
        }),
      ],
      [
        'FunctionProto.attribute_proto',
        null,
        model({
          graph: graph(),
          functions: [fn({ attrs: [attribute({ name: 'fa', tensor: locTensor })] })],
        }),
      ],
    ]
    for (const [name, graphArg, full] of cases) {
      const bytes = full ?? zipformerModel(graphArg)
      const file = join(tmp, `ext-${name.replace(/[^a-z0-9]+/gi, '-')}.onnx`)
      writeFileSync(file, bytes)
      try {
        await inspectOnnxModel(file)
        assert.fail(`应拒绝：${name}`)
      } catch (e) {
        assert.equal(e?.code, 'local_model_external_data', `${name} 期望 external_data，实际 ${e?.code}`)
        assert.equal(e?.message, 'local_model_external_data')
      }
    }
  })

  await t('三个模型文件都扫描：decoder / joiner 含 external_data 同样拒绝', async () => {
    const dir = writeModelDir('decoder-ext')
    writeFileSync(join(dir.dir, dir.decoder), model({ graph: graph({ initializers: [tensor({ externalData: true })] }) }))
    await expectCode(validateLocalModelForLoad(dir), 'local_model_external_data')
    const dir2 = writeModelDir('joiner-ext')
    writeFileSync(join(dir2.dir, dir2.joiner), model({ graph: graph({ initializers: [tensor({ dataLocation: 1 })] }) }))
    await expectCode(validateLocalModelForLoad(dir2), 'local_model_external_data')
  })

  await t('截断 / 非法 wire / 长度溢出 / 深度超限 → local_model_invalid_onnx', async () => {
    const valid = zipformerModel(graph({ initializers: [tensor({ raw: Buffer.from('abcd') })] }))
    const writeAndScan = async (name, bytes) => {
      const file = join(tmp, `invalid-${name}.onnx`)
      writeFileSync(file, bytes)
      await expectCode(inspectOnnxModel(file), 'local_model_invalid_onnx')
    }
    await writeAndScan('truncated', valid.subarray(0, valid.length - 1))
    await writeAndScan('wire-6', Buffer.concat([valid, Buffer.from([(1 << 3) | 6, 0])]))
    await writeAndScan('field-0', Buffer.from([0x00]))
    await writeAndScan('length-overflow', Buffer.concat([tag(7, 2), varint(4096), Buffer.from([0x00])]))
    await writeAndScan('varint-truncated', Buffer.from([0x08, 0x80]))
    // 字段号上限 2^29-1
    await writeAndScan('field-too-large', Buffer.concat([varint((536870912n << 3n) | 2n), varint(0)]))
    // TensorProto.external_data 缺长度 / 长度截断 / wire 类型错误都应归为非法 ONNX（不是 external_data）
    await writeAndScan(
      'external-missing-length',
      zipformerModel(graph({ initializers: [Buffer.concat([fVarint(1, 1), tag(13, 2)])] })),
    )
    await writeAndScan(
      'external-length-overflow',
      zipformerModel(graph({ initializers: [Buffer.concat([fVarint(1, 1), tag(13, 2), varint(4096), Buffer.from([0])])] })),
    )
    await writeAndScan(
      'external-wrong-wire',
      zipformerModel(graph({ initializers: [Buffer.concat([fVarint(1, 1), tag(13, 0), varint(0)])] })),
    )

    // 深度：Graph→attribute g→Graph… 超过 64 层
    let deep = graph({})
    for (let i = 0; i < 70; i++) deep = graph({ nodes: [node([attribute({ name: 'g', graph: deep })])] })
    const deepFile = join(tmp, 'invalid-depth.onnx')
    writeFileSync(deepFile, zipformerModel(deep))
    await expectCode(inspectOnnxModel(deepFile), 'local_model_invalid_onnx')
  })

  await t('metadata：缺失/空 model_type 拒为 metadata_invalid；非 zipformer2 拒为 unsupported', async () => {
    const noMeta = writeModelDir('no-meta', model({ graph: graph() }))
    await expectCode(validateLocalModelForLoad(noMeta), 'local_model_metadata_invalid')
    const emptyMeta = writeModelDir('empty-meta', model({ graph: graph(), metadata: [['model_type', '']] }))
    await expectCode(validateLocalModelForLoad(emptyMeta), 'local_model_metadata_invalid')
    const other = writeModelDir('other-meta', model({ graph: graph(), metadata: [['model_type', 'whisper']] }))
    await expectCode(validateLocalModelForLoad(other), 'local_model_unsupported')
  })

  // ---------- 真实模型只读对照（存在才跑） ----------
  const defaultModelCacheDir = () =>
    process.platform === 'win32'
      ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'dsh-voice-mode', 'models')
      : join(homedir(), '.cache', 'dsh-voice-mode', 'models')
  const realDir = join(
    process.env.DSHVM_MODEL_CACHE || defaultModelCacheDir(),
    'csukuangfj',
    'sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30',
  )
  const realFiles = {
    encoder: 'encoder.int8.onnx',
    decoder: 'decoder.onnx',
    joiner: 'joiner.int8.onnx',
    tokens: 'tokens.txt',
  }
  if (Object.values(realFiles).every((name) => existsSync(join(realDir, name)))) {
    await t('真实中文模型（只读缓存）：路径 + ONNX 扫描 + encoder model_type=zipformer2 通过', async () => {
      const before = readdirSync(realDir).sort()
      const r = await validateLocalModelForLoad({ dir: realDir, ...realFiles })
      assert.equal(r.encoderMetadata.model_type, 'zipformer2')
      assert.deepEqual(readdirSync(realDir).sort(), before)
    })
  } else {
    skip('真实中文模型只读检查', '本机缓存缺失或不完整')
  }

  const msDir = '/tmp/issue99-ms/model/onnx'
  const msEncoder = join(msDir, 'encoder_quantized.onnx')
  if (existsSync(msEncoder) && existsSync('/tmp/issue99-ms/model/tokens.list')) {
    await t('微软 Speech Pack 样本（只读）：无 model_type=zipformer2，校验拒绝', async () => {
      const msModelDir = mkdtempSync(join(tmp, 'ms-'))
      linkSync(msEncoder, join(msModelDir, 'encoder_quantized.onnx'))
      linkSync(join(msDir, 'decoder_quantized.onnx'), join(msModelDir, 'decoder_quantized.onnx'))
      linkSync(join(msDir, 'joint_quantized.onnx'), join(msModelDir, 'joiner_quantized.onnx'))
      linkSync('/tmp/issue99-ms/model/tokens.list', join(msModelDir, 'tokens.txt'))
      const cfg = {
        dir: msModelDir,
        encoder: 'encoder_quantized.onnx',
        decoder: 'decoder_quantized.onnx',
        joiner: 'joiner_quantized.onnx',
        tokens: 'tokens.txt',
      }
      await expectCode(validateLocalModelForLoad(cfg), 'local_model_metadata_invalid')
    })
  } else {
    skip('微软 Speech Pack 样本检查', '样本目录缺失')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log(`\n通过 ${passed} 项（asr-custom-model）`)
