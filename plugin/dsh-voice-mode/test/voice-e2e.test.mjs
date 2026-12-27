/** 验证语音冒烟的退出状态，不启动宿主、不调用模型、不读取凭据。 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const smoke = fileURLToPath(new URL('../scripts/smoke-voice-chain.mjs', import.meta.url))
const full = fileURLToPath(new URL('../scripts/full-e2e.sh', import.meta.url))
const isolated = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dm-voice-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const block = join(dir, 'offline.cjs')
  writeFileSync(block, 'globalThis.fetch = () => process.exit(91)')
  return { cwd: dir, encoding: 'utf8', timeout: 10000,
    env: { PATH: dir + ':' + process.env.PATH, HOME: dir, DSHVM_MODEL_CACHE: dir, NODE_OPTIONS: '--require="' + block + '"' } }
}

test('缺本地模型时语音冒烟必须明确失败，不能向上层返回成功', t => {
  const opts = isolated(t)
  for (const args of [[], ['--loop'], ['--loop', '--tts-down']]) {
    const run = spawnSync(process.execPath, [smoke, 'http://127.0.0.1:1/', ...args], opts)
    assert.equal(run.status, 2, run.stdout + run.stderr)
    assert.match(run.stderr, /VITS.*zipformer/)
  }
})

test('十个非空占位文件仍须在读凭据前失败，冒烟只接受清单中对应的 SHA256', t => {
  const opts = isolated(t)
  const vits = 'csukuangfj/sherpa-onnx-vits-zh-ll'
  const zipformer = 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30'
  const models = {
    [vits]: ['model.onnx', 'lexicon.txt', 'tokens.txt', 'date.fst', 'phone.fst', 'number.fst'],
    [zipformer]: ['encoder.int8.onnx', 'decoder.onnx', 'joiner.int8.onnx', 'tokens.txt'],
  }
  for (const [repo, files] of Object.entries(models)) {
    const dir = join(opts.cwd, repo)
    mkdirSync(dir, { recursive: true })
    for (const name of files) writeFileSync(join(dir, name), 'x')
  }
  const check = script => spawnSync(process.execPath, [script, '--check-models'], opts)
  const invalid = check(smoke)
  assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr)
  assert.match(invalid.stderr, /SHA256/)
  const run = spawnSync('bash', [full, smoke], {
    ...opts, env: { ...opts.env, DSHVM_VOICE_LOOP: '1', DSHVM_TTS_DOWN: '1' },
  })
  assert.equal(run.status, 2)
  assert.match(run.stderr, /SHA256/)
  assert.doesNotMatch(run.stdout + run.stderr, /PASS|DEEPSEEK_API_KEY/)

  // 仅替换隔离副本的预下载摘要，验证冒烟与预下载复用同一清单，且逐仓校验同名文件。
  const digest = createHash('sha256').update('x').digest('hex')
  for (const file of ['smoke-voice-chain.mjs', 'prefetch.mjs', 'model-tree.mjs']) {
    const src = readFileSync(new URL('../scripts/' + file, import.meta.url), 'utf8')
    writeFileSync(join(opts.cwd, file), file === 'prefetch.mjs' ? src.replaceAll(/'[a-f0-9]{64}'/g, "'" + digest + "'") : src)
  }
  const copy = join(opts.cwd, 'smoke-voice-chain.mjs')
  const valid = check(copy)
  assert.equal(valid.status, 0, valid.stdout + valid.stderr)
  for (const repo of [vits, zipformer]) {
    const token = join(opts.cwd, repo, 'tokens.txt')
    writeFileSync(token, 'y')
    const corrupt = check(copy)
    assert.equal(corrupt.status, 2)
    assert.ok(corrupt.stderr.includes(token))
    writeFileSync(token, 'x')
  }
})

test('云朗读失败提示必须由浏览器验证，未启用闭环或参数冲突时在启动前拒绝', t => {
  const opts = isolated(t)
  for (const extra of [{}, { DSHVM_VOICE_LOOP: '1', DSHVM_VC_ALWAYS: '1' }]) {
    const run = spawnSync('bash', [full, smoke], {
      ...opts, env: { ...opts.env, DSHVM_TTS_DOWN: '1', ...extra },
    })
    assert.equal(run.status, 2, run.stdout + run.stderr)
    assert.match(run.stdout + run.stderr, /DSHVM_TTS_DOWN/)
    assert.doesNotMatch(run.stdout + run.stderr, /PASS|DEEPSEEK_API_KEY/)
  }
  const unavailable = spawnSync('bash', [full, smoke], {
    ...opts, env: { ...opts.env, DSHVM_VOICE_LOOP: '1', DSHVM_TTS_DOWN: '1' },
  })
  assert.equal(unavailable.status, 2)
  assert.match(unavailable.stderr, /VITS.*zipformer/)
  assert.doesNotMatch(unavailable.stdout + unavailable.stderr, /PASS|DEEPSEEK_API_KEY/)
})

test('UTF-8 下 runtime 冒烟能进入安装，安装失败必须非零退出并回收目录', { skip: process.platform === 'win32' }, t => {
  const opts = isolated(t)
  const runtime = fileURLToPath(new URL('../scripts/smoke-runtime.sh', import.meta.url))
  opts.env.NODE_PATH = fileURLToPath(new URL('../node_modules', import.meta.url))
  writeFileSync(join(opts.cwd, 'pnpm'), '#!/bin/sh\necho simulated-install-error >&2\nexit 7\n', { mode: 0o755 })
  const run = spawnSync('bash', [runtime, smoke], {
    ...opts, env: { ...opts.env, LC_ALL: 'en_US.UTF-8', TMPDIR: opts.cwd },
  })
  assert.equal(run.status, 1, run.stdout + run.stderr)
  assert.match(run.stdout, /simulated-install-error/)
  assert.doesNotMatch(run.stdout, /冒烟通过/)
  assert.deepEqual(readdirSync(opts.cwd).filter(name => name.startsWith('dsh-smoke-')), [])
})

test('朗读冒烟必须确认切到目标引擎，失败不能拿上个引擎的声音报通过', t => {
  const opts = isolated(t)
  const engines = fileURLToPath(new URL('../scripts/smoke-tts-engines.mjs', import.meta.url))
  const fake = join(opts.cwd, 'engine.cjs')
  writeFileSync(fake, `
    let engine = 'kokoro'
    globalThis.fetch = async (url, init) => {
      if (url.endsWith('/config')) return Response.json({ ttsEngine: engine })
      if (url.endsWith('/settings')) {
        const next = JSON.parse(init.body).ttsEngine
        if (next === 'kokoro' && engine === 'vits' && process.env.FAIL === 'status') return new Response('', { status: 500 })
        if (next !== 'kokoro' || process.env.FAIL !== 'stale') engine = next
        return Response.json({ ok: true })
      }
      if (url.endsWith('/preview')) {
        console.log('preview=' + engine)
        return new Response(Buffer.alloc(3000, 15))
      }
      throw new Error('unexpected request')
    }
  `)
  for (const failure of ['status', 'stale', '']) {
    const run = spawnSync(process.execPath, ['--require', fake, engines, 'http://127.0.0.1:1'], {
      ...opts, env: { ...opts.env, FAIL: failure },
    })
    assert.equal(run.status, failure ? 1 : 0, run.stdout + run.stderr)
    assert.equal(run.stdout.match(/preview=/g)?.length, failure ? 1 : 2)
    assert.equal(run.stdout.includes('preview=kokoro'), !failure)
  }
})

test('客户端验收缺 Playwright 或要求桌面端却缺 xvfb 时不启动宿主也不报通过', { skip: process.platform === 'win32' }, t => {
  const opts = isolated(t)
  const runtime = fileURLToPath(new URL('../scripts/smoke-runtime.sh', import.meta.url))
  writeFileSync(join(opts.cwd, 'pnpm'), '#!/bin/sh\nexit 7\n', { mode: 0o755 })
  for (const desktop of [false, true]) {
    const env = { ...opts.env }
    if (desktop) {
      env.NODE_PATH = fileURLToPath(new URL('../node_modules', import.meta.url))
      env.DSHVM_ELECTRON = 'electron'
      // 仅提供预检所需程序，CI 主机即使装有 Xvfb 也能稳定模拟缺失。
      env.PATH = opts.cwd
      for (const tool of ['dirname', 'basename', 'grep', 'node']) {
        writeFileSync(join(opts.cwd, tool), '#!/bin/sh\nexport PATH=' + JSON.stringify(process.env.PATH) + '\nexec ' + tool + ' "$@"\n', { mode: 0o755 })
      }
    }
    const run = spawnSync('/bin/bash', [runtime, smoke], { ...opts, env })
    assert.equal(run.status, 2, run.stderr + run.stdout)
    assert.match(run.stderr, desktop ? /xvfb-run/ : /playwright-core/)
    assert.doesNotMatch(run.stdout, /冒烟通过/)
  }
})
