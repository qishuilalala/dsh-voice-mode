/**
 * prefetch 清单 ↔ 运行时清单一致性守卫（E0 报告 2026-11-18 的根因就是两者漂移）。
 * 运行：node test/prefetch-pins.test.mjs（npm test 串联）
 *
 * 约束：
 *  1) scripts/prefetch.mjs 里出现的每个 sha256，必须也出现在 src/tts-local.ts（或 asr-host.ts）的运行时清单里，
 *     否则预下载的是「另一份文件」，运行时校验必然失败。
 *  2) Kokoro 两档的 revision 必须与 src/tts-local.ts 的 kokoroSpec 完全一致——上游 main 会替换同名文件，
 *     不锁 revision 时新装用户永远下不动（实测：3 个文件已漂移）。
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

const prefetch = read('../scripts/prefetch.mjs')
const ttsLocal = read('../src/tts-local.ts')
const asrHost = read('../src/asr-host.ts')
const runtime = `${ttsLocal}\n${asrHost}`

let passed = 0
const t = (name, fn) => {
  fn()
  passed += 1
  console.log(`  ✓ ${name}`)
}

console.log('prefetch-pins')

const shaRe = /'([0-9a-f]{64})'/g
const prefetchShas = [...prefetch.matchAll(shaRe)].map((m) => m[1])
const runtimeShas = new Set([...runtime.matchAll(shaRe)].map((m) => m[1]))

t('prefetch 里每个 sha256 都能在运行时清单找到（防清单漂移）', () => {
  assert.ok(prefetchShas.length >= 20, `prefetch 摘要数量异常：${prefetchShas.length}`)
  const missing = [...new Set(prefetchShas)].filter((s) => !runtimeShas.has(s))
  assert.deepEqual(missing, [], `prefetch 独有摘要（运行时不认，预下载必白下）：${missing.join(', ')}`)
})

t('Kokoro 两档 revision 与 tts-local.ts 一致（上游换文件时不锁 revision 就下不动）', () => {
  const prefetchRevs = [...prefetch.matchAll(/rev: '([0-9a-f]{40})'/g)].map((m) => m[1])
  assert.equal(prefetchRevs.length, 2, `prefetch 里的 Kokoro revision 应为 2 条，实得 ${prefetchRevs.length}`)
  for (const rev of prefetchRevs) {
    assert.ok(ttsLocal.includes(rev), `revision ${rev} 未出现在 src/tts-local.ts（两处必须同步）`)
  }
  // 反向：tts-local 的两条 Kokoro revision 也必须都在 prefetch 里。
  const runtimeRevs = [...ttsLocal.matchAll(/revision: '([0-9a-f]{40})'/g)].map((m) => m[1])
  for (const rev of runtimeRevs) {
    assert.ok(prefetchRevs.includes(rev), `运行时 revision ${rev} 未出现在 prefetch（预下载会取错版本）`)
  }
})

t('英文流式模型 revision 在 prefetch 与 asr-host 两侧一致（Issue #88）', () => {
  const prefetchRev = /const EN_ASR_REV = '([0-9a-f]{40})'/.exec(prefetch)?.[1]
  const runtimeRev = /const EN_MODEL_REVISION = '([0-9a-f]{40})'/.exec(asrHost)?.[1]
  assert.ok(prefetchRev, 'prefetch 缺固定 EN_ASR_REV')
  assert.ok(runtimeRev, 'asr-host 缺固定 EN_MODEL_REVISION')
  assert.equal(prefetchRev, runtimeRev, '英文流式模型 revision 两侧不一致（预下载与运行时验签必有一侧白下）')
  const revMap = /const MODEL_REVS = \{([\s\S]*?)\n\}/.exec(prefetch)?.[1] ?? ''
  assert.ok(
    revMap.includes("'csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06': EN_ASR_REV"),
    'prefetch 的 MODEL_REVS 未实际挂载英文 repo → revision（只改 EN_ASR_REV 仍会走 main）',
  )
  const enFiles = /const EN_MODEL_FILES: ModelFileSpec\[\] = \[([\s\S]*?)\]/.exec(asrHost)?.[1] ?? ''
  assert.equal((enFiles.match(/revision: EN_MODEL_REVISION/g) ?? []).length, 4, 'EN_MODEL_FILES 四个文件必须全部锁 revision')
})

t('prefetch 下载 URL 与路径编码正确（不用 /main、不再枚举语音表树，且不把 "/" 编成 %2F）', () => {
  assert.ok(!prefetch.includes('/tree/'), 'Kokoro 已改用双语 lexicon，不应再枚举 espeak-ng-data 语音表树')
  assert.ok(!prefetch.includes('/resolve/main/'), 'downloadFile 仍硬编码 /resolve/main/（Kokoro 首轮必命中飘移 main）')
  assert.ok(prefetch.includes('MODEL_REVS[repo]'), 'downloadFile 必须按 MODEL_REVS 映射锁定 revision')
  assert.ok(!prefetch.includes('encodeURIComponent(rel)'), '不得对含 "/" 子路径整串 encodeURIComponent（会把 / 编成 %2F）')
  assert.ok(prefetch.includes("split('/').map(encodeURIComponent).join('/')"), '必须按路径分段编码')
})

void here
t('文件 ↔ 摘要对应关系一致（防止两文件摘要互换后仍绿）', () => {
  // T6 审查：原测试只比「摘要集合」，两个文件的 sha 对调也照样绿。这里按 (repo, file) 逐条比对。
  // 注意：repo 名和大文件路径都含 '/'，所以不能用切分字符串取文件名——直接把 file 原样存下来。
  const parsePrefetch = (src) => {
    const out = []
    let repo = ''
    for (const line of src.split('\n')) {
      const rm = /^  '([^']+)': \{$/.exec(line)
      if (rm) { repo = rm[1]; continue }
      const fm = /^    '([^']+)': '([0-9a-f]{64})',$/.exec(line)
      if (fm && repo) out.push({ repo, file: fm[1], sha: fm[2] })
    }
    return out
  }
  const prefetchEntries = parsePrefetch(prefetch)
  assert.ok(prefetchEntries.length >= 25, 'prefetch 文件项数量异常：' + prefetchEntries.length)

  const runtimePairs = [...runtime.matchAll(/file: '([^']+)',\s*sha256: '([0-9a-f]{64})'/g)]
  const runtimeByFile = new Map()
  for (const [, file, sha] of runtimePairs) {
    if (!runtimeByFile.has(file)) runtimeByFile.set(file, new Set())
    runtimeByFile.get(file).add(sha)
  }
  assert.ok(runtimeByFile.size >= 15, '运行时 file→sha 解析异常：' + runtimeByFile.size)

  // 同名文件跨引擎歧义：'model.onnx' 同时是 VITS 主模型与 Kokoro fp32 主模型（sha 不同）。
  // 这两个必须按 repo 精确对，否则会拿 VITS 的 sha 去比 Kokoro 的条目（或反之）误红/误绿。
  const fp32Main = /model === 'fp32'\s*\?\s*\{ file: 'model\.onnx', revision: '[^']+', sha256: '([0-9a-f]{64})'/.exec(runtime)
  const int8Main = /: \{ file: 'model\.int8\.onnx', revision: '[^']+', sha256: '([0-9a-f]{64})' \}/.exec(runtime)
  assert.ok(fp32Main, '运行时找不到 Kokoro fp32 主模型摘要')
  assert.ok(int8Main, '运行时找不到 Kokoro int8 主模型摘要')
  const enBlock = /const EN_MODEL_FILES: ModelFileSpec\[\] = \[([\s\S]*?)\]/.exec(asrHost)?.[1] ?? ''
  const enSpecific = [...enBlock.matchAll(/\{ file: '([^']+)',[^}]*sha256: '([0-9a-f]{64})'/g)]
    .map(([, file, sha]) => [`csukuangfj/sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06/${file}`, sha])
  assert.equal(enSpecific.length, 4, '英文流式模型清单解析异常（应为 4 个文件）')
  const REPO_SPECIFIC = new Map([
    ['csukuangfj/kokoro-multi-lang-v1_1/model.onnx', fp32Main[1]],
    ['csukuangfj/kokoro-int8-multi-lang-v1_1/model.int8.onnx', int8Main[1]],
    ...enSpecific,
  ])

  const mismatched = []
  for (const { repo, file, sha } of prefetchEntries) {
    const exact = REPO_SPECIFIC.get(repo + '/' + file)
    if (exact !== undefined) {
      if (exact !== sha) mismatched.push(repo + '/' + file + '：prefetch=' + sha.slice(0, 8) + '… 运行时=' + exact.slice(0, 8) + '…')
      continue
    }
    const known = runtimeByFile.get(file)
    if (!known) {
      mismatched.push(repo + '/' + file + '：运行时清单没有该文件的摘要（无法校验 = 预下载可能白下）')
      continue
    }
    if (!known.has(sha)) {
      mismatched.push(repo + '/' + file + '：prefetch=' + sha.slice(0, 8) + '… 运行时=' + [...known].map((s) => s.slice(0, 8)).join('/') + '…')
    }
  }
  assert.deepEqual(mismatched, [], '同文件摘要不一致（预下载会白下）：' + mismatched.join('；'))
})

t('关键文件两侧都登记（漂移过的 3 个 + VITS/SenseVoice 主模型 + VAD）', () => {
  for (const f of ['model.int8.onnx', 'model.onnx', 'lexicon-zh.txt', 'lexicon.txt', 'silero_vad.onnx']) {
    assert.ok(prefetch.includes(f), 'prefetch 缺 ' + f)
    assert.ok(runtime.includes(f), '运行时清单缺 ' + f)
  }
})


t('prefetch 逐文件按 repo 精确比对（解析运行时 *_REPO 与 *_FILES）', () => {
  // R5 复核：集合式断言抓不到「跨 repo 同名文件互换」（tokens.txt 在 6 处、4 个不同 sha）。
  // 这里从运行时源码解析出 (repo → file → sha)：每个 `const X_FILES: ModelFileSpec[] = [...]`
  // 归属它上方最近的 `export const X_REPO = '<repo>'`；KOKORO_SHARED_FILES 同时属于两个 Kokoro repo。
  const entries = []
  {
    let repo = ''
    for (const line of prefetch.split('\n')) {
      const rm = /^  '([^']+)': \{$/.exec(line)
      if (rm) { repo = rm[1]; continue }
      const fm = /^    '([^']+)': '([0-9a-f]{64})',$/.exec(line)
      if (fm && repo) entries.push({ repo, file: fm[1], sha: fm[2] })
    }
  }
  assert.ok(entries.length >= 25)

  const repoConstOf = (src, name) => {
    const m = new RegExp(`export const ${name} = '([^']+)'`).exec(src)
    assert.ok(m, '找不到 ${name}')
    return m[1]
  }
  const modelRepo = repoConstOf(runtime, 'MODEL_REPO')
  const enModelRepo = repoConstOf(runtime, 'EN_MODEL_REPO')
  const vadRepo = repoConstOf(runtime, 'VAD_REPO')
  const senseRepo = repoConstOf(runtime, 'SENSE_REPO')
  const kInt8 = repoConstOf(runtime, 'KOKORO_MODEL_DIR_INT8')
  const kFp32 = repoConstOf(runtime, 'KOKORO_MODEL_DIR_FP32')

  /** 解析 `const NAME: ModelFileSpec[] = [ ... ]` 块里的 file→sha。 */
  const parseFiles = (name, src) => {
    const at = src.indexOf('const ' + name + ': ModelFileSpec[]')
    assert.ok(at >= 0, '找不到清单：' + name)
    // 注意：类型里的 ModelFileSpec[] 也含 ']'，必须从 '= [' 之后再找数组结尾
    const eq = src.indexOf('= [', at)
    assert.ok(eq > 0, '找不到数组起始：' + name)
    const blockSrc = src.slice(eq, src.indexOf(']', eq))
    const out = new Map()
    for (const m of blockSrc.matchAll(/\{ file: '([^']+)',(?:[^}]*?)sha256: '([0-9a-f]{64})'/g)) out.set(m[1], m[2])
    return out
  }
  const expect = new Map()
  const put = (repo, files) => { if (!expect.has(repo)) expect.set(repo, new Map()); for (const [f, s] of files) expect.get(repo).set(f, s) }
  // asr-host：三份清单（tokens.txt 各不相同，正是互换检测的关键）
  const asrSrc = read('../src/asr-host.ts')
  put(modelRepo, parseFiles('MODEL_FILES', asrSrc))
  put(enModelRepo, parseFiles('EN_MODEL_FILES', asrSrc))
  put(vadRepo, parseFiles('VAD_FILES', asrSrc))
  put(senseRepo, parseFiles('SENSE_FILES', asrSrc))
  // tts-local：VITS 主清单 + Kokoro 两档（共享文件同时归属两个 repo）
  const ttsSrc = read('../src/tts-local.ts')
  const vitsRepo = repoConstOf(ttsSrc, 'TTS_MODEL_REPO')
  put(vitsRepo, parseFiles('TTS_MODEL_FILES', ttsSrc))
  const shared = parseFiles('KOKORO_SHARED_FILES', ttsSrc)
  put(kInt8, shared)
  put(kFp32, shared)
  // Kokoro 主模型：kokoroSpec 里的三元分支
  const int8Main = /: \{ file: 'model\.int8\.onnx', revision: '[^']+', sha256: '([0-9a-f]{64})' \}/.exec(ttsSrc)
  const fp32Main = /model === 'fp32'[\s\S]{0,80}?file: 'model\.onnx', revision: '[^']+', sha256: '([0-9a-f]{64})'/.exec(ttsSrc)
  assert.ok(int8Main && fp32Main, '找不到 Kokoro 主模型摘要')
  expect.get(kInt8).set('model.int8.onnx', int8Main[1])
  expect.get(kFp32).set('model.onnx', fp32Main[1])

  const mismatched = []
  for (const { repo, file, sha } of entries) {
    const per = expect.get(repo)
    if (!per) { mismatched.push(repo + '：运行时没有该 repo 的清单解析'); continue }
    const want = per.get(file)
    if (want === undefined) { mismatched.push(repo + '/' + file + '：运行时清单无此文件'); continue }
    if (want !== sha) mismatched.push(repo + '/' + file + '：prefetch=' + sha.slice(0, 8) + '… 运行时=' + want.slice(0, 8) + '…')
  }
  assert.deepEqual(mismatched, [], '逐文件对应关系不一致（预下载会白下）：' + mismatched.join('；'))
})

t('--zh-streaming 只预取中文流式、VAD、VITS，默认仍全量，缺少缓存路径不落盘', () => {
  const root = mkdtempSync(join(tmpdir(), '语音 模型 '))
  const stub = join(root, 'offline.cjs')
  writeFileSync(stub, 'globalThis.fetch = async () => { throw Error("offline") }')
  const run = (...args) => spawnSync(process.execPath, ['--require', stub, join(here, '../scripts/prefetch.mjs'), ...args], {
    cwd: root, env: { ...process.env, HOME: root, USERPROFILE: root, LOCALAPPDATA: root }, encoding: 'utf8', timeout: 15000,
  })
  try {
    for (const args of [['--cache-dir'], ['--cache-dir', '--zh-streaming']]) {
      const result = run(...args)
      assert.equal(result.status, 1)
      assert.match(result.stderr, /用法/)
    }
    assert.deepEqual(readdirSync(root), ['offline.cjs'])
    const repos = (name, ...args) => {
      const result = run('--cache-dir', join(root, name), ...args)
      assert.equal(result.status, 1, '无网络时不得声称已下载')
      return readdirSync(join(root, name, 'csukuangfj')).sort()
    }
    const zh = ['sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30', 'sherpa-onnx-vits-zh-ll', 'vad']
    assert.deepEqual(repos('中文 缓存', '--zh-streaming'), zh)
    assert.deepEqual(repos('all'), [...zh, 'sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06',
      'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17', 'kokoro-int8-multi-lang-v1_1', 'kokoro-multi-lang-v1_1'].sort())
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

console.log(`\n${passed} passed`)
