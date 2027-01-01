/**
 * B1 独立 ASR 子进程与父端客户端。
 * 运行：node test/asr-child.test.mjs
 *
 * 结构：
 *  1) 真编译 src/asr-child-client.ts / src/asr-child.ts；用最小 mock 子进程测协议、超时、
 *     死亡、背压/上限、迟到消息、环境变量白名单、dispose 强杀、真实子进程的父端断开退出，
 *     以及临时父进程被强杀后，import / 同步加载 / decode 阻塞中的子进程不得留下孤儿；
 *  2) 合成含外部数据的 ONNX 验证子进程在加载前拒绝，并验证 managedPaths 贯通客户端 init；
 *  3) 本机缓存存在时自动跑两套真实中文流式模型（第一套缓存复制改名、第二套 /tmp/issue99-model2b
 *     或 DSHVM_ASR_CHILD_MODEL2_DIR）+ VITS 合成中文短句，验证 init/短静音探针、非空 partial、
 *     空包 final 尾词、reset 后同 streamId 与新开流同音频逐字一致、四文件 SHA 不变；
 *     缓存缺失打印 SKIP 并以 0 退出，不联网、不改缓存。
 */
import assert from 'node:assert/strict'
import { fork, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import {
  copyFileSync,
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const pluginRoot = join(here, '..')
// 放插件目录下：子进程/测试脚本里的裸导入 sherpa-onnx 可沿父目录解析到插件 node_modules。
const workDir = mkdtempSync(join(pluginRoot, '.tmp-asr-child-'))

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const skip = (name, why) => console.log(`  - SKIP ${name}${why ? `：${why}` : ''}`)

const waitFor = async (pred, ms = 3000, label = 'condition') => {
  const end = Date.now() + ms
  while (!pred()) {
    if (Date.now() > end) throw new Error(`等待超时：${label}`)
    await new Promise((r) => setTimeout(r, 20))
  }
}

// POSIX 超时终止会留下 SIGTERM；Windows 无 POSIX 信号，只把真实退出当作通过条件。
const assertForcedExit = (client) => {
  assert.equal(client.exited, true)
  assert.equal(client.childPid, undefined)
  if (process.platform !== 'win32') assert.equal(client.lastExitSignal, 'SIGTERM')
}

const expectRejectCode = async (promise, code) => {
  await assert.rejects(promise, (e) => {
    assert.equal(e?.code, code, `期望 ${code}，实际 ${e?.code}`)
    assert.equal(e?.message, code)
    return true
  })
}

try {
  const clientOut = join(workDir, 'asr-child-client.mjs')
  const childOut = join(workDir, 'asr-child.mjs')
  await build({
    entryPoints: [join(here, '..', 'src', 'asr-child-client.ts')],
    outfile: clientOut,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['node:*'],
    logLevel: 'silent',
  })
  if (process.env.DSHVM_TEST_DESKTOP === '1') {
    // 桌面验收加载入库的分发入口。默认回归直接编译源码，覆盖尚未重建 lib 的修改。
    copyFileSync(join(pluginRoot, 'lib', 'asr-child.mjs'), childOut)
  } else {
    await build({
      entryPoints: [join(here, '..', 'src', 'asr-child.ts')],
      outfile: childOut,
      bundle: true,
      format: 'esm',
      platform: 'node',
      external: ['sherpa-onnx', 'node:*'],
      logLevel: 'silent',
    })
  }
  const { AsrChildClient, createAsrChildClient } = await import(pathToFileURL(clientOut).href)

  // 外部数据拒绝的“零推理调用”探测：把同一 asr-child bundle 放到带 mock sherpa-onnx 的子目录，
  // Node 解析 bare import 时优先命中 mock；mock 一旦被调用就写计数文件并抛错。
  const instrumentedDir = join(workDir, 'instrumented')
  const mockModuleDir = join(instrumentedDir, 'node_modules', 'sherpa-onnx')
  mkdirSync(mockModuleDir, { recursive: true })
  const createCallsLog = join(instrumentedDir, 'create-calls.log')
  const mockLoadedLog = join(instrumentedDir, 'mock-loaded.log')
  writeFileSync(join(mockModuleDir, 'package.json'), JSON.stringify({ name: 'sherpa-onnx', version: '0.0.0-mock', main: 'index.js' }))
  writeFileSync(
    join(mockModuleDir, 'index.js'),
    [
      "const fs = require('node:fs')",
      `fs.writeFileSync(${JSON.stringify(mockLoadedLog)}, 'loaded')`,
      `const CALLS = ${JSON.stringify(createCallsLog)}`,
      "module.exports = { createOnlineRecognizer() { fs.appendFileSync(CALLS, 'called\\n'); throw new Error('mock sherpa-onnx should not be called') } }",
    ].join('\n'),
  )
  const instrumentedChild = join(instrumentedDir, 'asr-child.mjs')
  copyFileSync(childOut, instrumentedChild)

  // 子端响应大小守卫夹具：mock recognizer 在第二次建流（feed）时返回 >12MiB 文本；
  // 真 asr-child 必须在 process.send 前拦截并改发小错误，而不是把大消息发给父端。
  const ultraDir = join(workDir, 'ultra-child')
  const ultraMockDir = join(ultraDir, 'node_modules', 'sherpa-onnx')
  mkdirSync(ultraMockDir, { recursive: true })
  writeFileSync(join(ultraMockDir, 'package.json'), JSON.stringify({ name: 'sherpa-onnx', version: '0.0.0-ultra', main: 'index.js' }))
  writeFileSync(
    join(ultraMockDir, 'index.js'),
    [
      'let created = 0',
      'module.exports = { createOnlineRecognizer() {',
      '  return {',
      '    createStream() {',
      '      const idx = ++created',
      '      return { idx, ready: false, acceptWaveform() { this.ready = true }, inputFinished() {}, free() {} }',
      '    },',
      '    isReady(stream) { if (stream.ready) { stream.ready = false; return true } return false },',
      '    decode() {},',
      "    getResult(stream) { return { text: stream.idx === 1 ? '' : stream.idx === 2 ? 'x'.repeat(13 * 1024 * 1024) : 'ok' } },",
      '    free() {},',
      '  }',
      '} }',
    ].join('\n'),
  )
  const ultraChild = join(ultraDir, 'asr-child.mjs')
  copyFileSync(childOut, ultraChild)

  // 解码失败夹具：第二次建流（首个 feed）在 acceptWaveform 抛错，后续重建流正常返回 'ok'。
  const failDir = join(workDir, 'fail-child')
  const failMockDir = join(failDir, 'node_modules', 'sherpa-onnx')
  mkdirSync(failMockDir, { recursive: true })
  writeFileSync(join(failMockDir, 'package.json'), JSON.stringify({ name: 'sherpa-onnx', version: '0.0.0-fail', main: 'index.js' }))
  writeFileSync(
    join(failMockDir, 'index.js'),
    [
      'let created = 0',
      'module.exports = { createOnlineRecognizer() {',
      '  return {',
      '    createStream() {',
      '      const idx = ++created',
      '      return { idx, ready: false, acceptWaveform() { if (idx === 2) throw new Error(\'decode boom\'); this.ready = true }, inputFinished() {}, free() {} }',
      '    },',
      '    isReady(stream) { if (stream.ready) { stream.ready = false; return true } return false },',
      '    decode() {},',
      "    getResult(stream) { return { text: stream.idx === 1 ? '' : 'ok' } },",
      '    free() {},',
      '  }',
      '} }',
    ].join('\n'),
  )
  const failChild = join(failDir, 'asr-child.mjs')
  copyFileSync(childOut, failChild)

  // ---------- mock 子进程 ----------
  const mockLog = join(workDir, 'mock.log')
  const mockEnvLog = join(workDir, 'mock-env.json')
  const mockPath = join(workDir, 'mock-child.mjs')
  writeFileSync(
    mockPath,
    [
      "import { appendFileSync, writeFileSync } from 'node:fs'",
      `const LOG = ${JSON.stringify(mockLog)}`,
      `const ENVLOG = ${JSON.stringify(mockEnvLog)}`,
      "writeFileSync(ENVLOG, JSON.stringify({ keys: Object.keys(process.env).sort(), leaked: [process.env.NPM_TOKEN ?? null, process.env.GH_TOKEN ?? null] }))",
      'let ignoreShutdown = false',
      'function reply(id, payload, after) {',
      '  try {',
      '    if (after) process.send({ id, ...payload }, after)',
      '    else process.send({ id, ...payload })',
      '  } catch { if (after) after() }',
      '}',
      'function respondFeed(msg) {',
      "  const buf = Buffer.from(String(msg.samples || ''), 'base64')",
      "  const first = buf.length >= 4 ? buf.readFloatLE(0) : ''",
      "  const text = String(msg.streamId) + ':' + buf.length + ':' + (msg.final ? 'final' : 'part') + ':' + (msg.offset === undefined ? '' : msg.offset) + ':' + first",
      '  reply(msg.id, { ok: true, text })',
      '}',
      'function replySized(id, target) {',
      "  const base = { id, ok: true, text: 'ok', pad: '' }",
      "  const need = target - Buffer.byteLength(JSON.stringify(base), 'utf8')",
      "  if (need < 0) { reply(id, { ok: false, error: 'bad_size' }); return }",
      "  reply(id, { ok: true, text: 'ok', pad: 'x'.repeat(need) })",
      '}',
      "process.on('message', (msg) => {",
      "  try { appendFileSync(LOG, JSON.stringify({ received: msg }) + '\\n') } catch {}",
      '  const id = msg && msg.id',
      '  const op = msg && msg.op',
      "  if (op === 'init') {",
      "    if (msg.encoder === 'ignore-shutdown') { ignoreShutdown = true; process.on('SIGTERM', () => {}) }",
      "    if (msg.encoder === 'slow-init') { setTimeout(() => reply(id, { ok: true }), 300); return }",
      "    if (msg.encoder === 'fail-local-model') {",
      "      reply(id, { ok: false, error: 'local_model_external_data' }, () => process.exit(1))",
      '      return',
      '    }',
      '    reply(id, { ok: true })',
      '    return',
      '  }',
      "  if (op === 'feed') {",
      '    const streamId = String(msg.streamId)',
      "    if (streamId === 'hang') return",
      "    if (streamId === 'die') { process.exit(7); return }",
      "    if (streamId === 'slow') { setTimeout(() => respondFeed(msg), 80); return }",
      "    if (streamId === 'slow-b') { setTimeout(() => respondFeed(msg), 120); return }",
      "    if (streamId === 'slow-c') { setTimeout(() => respondFeed(msg), 500); return }",
      "    if (streamId === 'late') {",
      "      try { process.send({ id: msg.id + 999, ok: true, text: 'wrong-id' }) } catch {}",
      '      respondFeed(msg)',
      "      try { process.send({ id: msg.id, ok: true, text: 'duplicate' }) } catch {}",
      '      return',
      '    }',
      "    if (streamId === 'error') { reply(id, { ok: false, error: 'local_model_decode_failed' }); return }",
      "    if (streamId === 'badtext') { reply(id, { ok: true, text: 42 }); return }",
      "    if (streamId === 'badok') { reply(id, { ok: 'yes', text: 'x' }); return }",
      "    if (streamId === 'baderror') { reply(id, { ok: false, error: 17 }); return }",
      "    if (streamId === 'baderrorstr') { reply(id, { ok: false, error: 'Bad Error /tmp/x' }); return }",
      "    if (streamId === 'bigtext') { reply(id, { ok: true, text: 'x'.repeat(64 * 1024 + 1) }); return }",
      "    if (streamId === 'msglimit') { replySized(id, 12 * 1024 * 1024); return }",
      "    if (streamId === 'msglimitplus') { replySized(id, 12 * 1024 * 1024 + 1); return }",
      '    respondFeed(msg)',
      '    return',
      '  }',
      "  if (op === 'reset') { reply(id, { ok: true }); return }",
      "  if (op === 'shutdown') {",
      '    if (ignoreShutdown) return',
      '    reply(id, { ok: true }, () => process.exit(0))',
      '    return',
      '  }',
      "  reply(id, { ok: false, error: 'local_model_invalid_request' })",
      '})',
    ].join('\n'),
  )

  const mockConfig = {
    dir: '/tmp/mock-model',
    encoder: 'encoder.onnx',
    decoder: 'decoder.onnx',
    joiner: 'joiner.onnx',
    tokens: 'tokens.txt',
  }
  const clearMockLog = () => writeFileSync(mockLog, '')
  const readMockLog = () => {
    if (!existsSync(mockLog)) return []
    const raw = readFileSync(mockLog, 'utf8').trim()
    return raw ? raw.split('\n').map((line) => JSON.parse(line)) : []
  }
  const mockTimeoutDefaults = { initMs: 3000, finalMs: 3000, partialMs: 3000, resetMs: 1000, shutdownMs: 300 }
  const makeMockClient = (options = {}) =>
    createAsrChildClient({
      childPath: mockPath,
      ...options,
      timeouts: { ...mockTimeoutDefaults, ...(options.timeouts ?? {}) },
    })
  const withMockClient = async (options, fn) => {
    const client = makeMockClient(options)
    try {
      return await fn(client)
    } finally {
      try {
        await client.dispose()
      } catch {
        // 测试收尾
      }
    }
  }

  await t('协议：递增 id、init/feed/reset/shutdown、Float32LE 编码、最小环境变量白名单', async () => {
    clearMockLog()
    const savedNpm = process.env.NPM_TOKEN
    const savedGh = process.env.GH_TOKEN
    process.env.NPM_TOKEN = 'npm-secret-value'
    process.env.GH_TOKEN = 'gh-secret-value'
    try {
      await withMockClient({}, async (client) => {
        await client.init(mockConfig)
        assert.equal(typeof client.childPid, 'number')
        const p1 = await client.feed('s1', new Float32Array([0.5, -0.25]), { offset: 2 })
        assert.equal(p1, 's1:8:part:2:0.5')
        const p2 = await client.feed('s1', new Float32Array(0), { final: true, offset: 4 })
        assert.equal(p2, 's1:0:final:4:')
        await client.reset('s1')
        await client.reset()
        await client.shutdown()
        await client.dispose()
        assert.equal(client.exited, true)
        assert.equal(client.lastExitCode, 0)
        assert.equal(client.childPid, undefined)
      })
    } finally {
      if (savedNpm === undefined) delete process.env.NPM_TOKEN
      else process.env.NPM_TOKEN = savedNpm
      if (savedGh === undefined) delete process.env.GH_TOKEN
      else process.env.GH_TOKEN = savedGh
    }
    const received = readMockLog().filter((x) => x.received).map((x) => x.received)
    assert.deepEqual(received.map((m) => m.id), [1, 2, 3, 4, 5, 6])
    assert.deepEqual(received.map((m) => m.op), ['init', 'feed', 'feed', 'reset', 'reset', 'shutdown'])
    assert.equal(received[0].dir, mockConfig.dir)
    assert.equal(received[0].encoder, mockConfig.encoder)
    assert.equal(received[1].offset, 2)
    assert.equal(received[1].final, false)
    assert.equal(received[2].final, true)
    assert.equal('streamId' in received[4], false)
    const env = JSON.parse(readFileSync(mockEnvLog, 'utf8'))
    assert.deepEqual(env.leaked, [null, null])
    assert.ok(env.keys.includes('PATH'), '应保留 PATH')
    assert.ok(!env.keys.includes('NPM_TOKEN'), '不得传 NPM_TOKEN')
    assert.ok(!env.keys.includes('GH_TOKEN'), '不得传 GH_TOKEN')
  })

  await t('迟到/未知 id 消息被忽略，不污染后续响应', async () => {
    clearMockLog()
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)
      const text = await client.feed('late', new Float32Array([1]))
      assert.equal(text, 'late:4:part::1')
      const again = await client.feed('ok', new Float32Array([2]))
      assert.equal(again, 'ok:4:part::2')
    })
  })

  await t('请求超时：reject 所有 pending、kill 子进程、记录退出并拒绝后续请求', async () => {
    const client = makeMockClient({ timeouts: { partialMs: 120, finalMs: 120, shutdownMs: 100 } })
    try {
      await client.init(mockConfig)
      const pid = client.childPid
      const a = client.feed('hang', new Float32Array(1))
      const b = client.feed('hang', new Float32Array(1))
      const [ea, eb] = await Promise.all([a.catch((e) => e), b.catch((e) => e)])
      assert.equal(ea.code, 'asr_child_timeout')
      assert.equal(eb.code, 'asr_child_timeout')
      // 致命超时自行升级终止；直接等待终止流程确认退出，不依赖 dispose()
      await client.termination
      assertForcedExit(client)
      let dead = false
      try {
        process.kill(pid, 0)
      } catch {
        dead = true
      }
      assert.equal(dead, true, '子进程应已被杀死')
      await expectRejectCode(client.feed('x', new Float32Array(1)), 'asr_child_timeout')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('墙钟前跳 25s：reset 排队余量用单调时钟计算，不误杀 C 定稿（B2 复审）', async () => {
    const client = makeMockClient({ timeouts: { initMs: 2000, partialMs: 1000, finalMs: 5000, resetMs: 100 } })
    try {
      await client.init(mockConfig)
      await client.feed('a', new Float32Array([1]))
      await client.feed('b', new Float32Array([1]))
      await client.feed('c', new Float32Array([1]))
      const realNow = Date.now
      let offset = 0
      Date.now = () => realNow() + offset
      try {
        // B 回执 120ms → reset 在 B 回执后入队；C 定稿 500ms。墙钟前跳 25s 后，
        // 旧实现用 Date.now 算剩余时限只剩 0/负 → reset 按 100ms 超时杀 child。
        const pB = client.feed('slow-b', new Float32Array([1]), true)
        const pC = client.feed('slow-c', new Float32Array([1]), true)
        offset = 25000
        const pReset = pB.then(() => client.reset('a'))
        await pReset
        const cText = await pC
        assert.ok(cText.startsWith('slow-c:'), 'C 定稿应正常完成')
        assert.equal(client.exited, false, '墙钟前跳不得让 reset 超时杀 child')
        assert.equal(typeof client.childPid, 'number')
      } finally {
        Date.now = realNow
      }
      const after = await client.feed('d', new Float32Array([1]))
      assert.ok(after.startsWith('d:'), 'child 仍可服务新流')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('reset 排在慢 init 之后：超时顺延不误杀正在初始化的子进程（B2 修复）', async () => {
    const client = makeMockClient({ timeouts: { initMs: 2000, resetMs: 100 } })
    try {
      const initP = client.init({ ...mockConfig, encoder: 'slow-init' })
      const resetP = client.reset()
      await Promise.all([initP, resetP])
      assert.equal(client.exited, false, 'reset 不得因 init 排队超时杀掉子进程')
      assert.equal(typeof client.childPid, 'number')
      const text = await client.feed('ok', new Float32Array([1]))
      assert.ok(text.startsWith('ok:'), 'init+reset 后仍可正常 feed')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('子进程死亡：pending 以 asr_child_exited 拒绝，记录退出码', async () => {
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)
      const pending = client.feed('die', new Float32Array(4))
      await expectRejectCode(pending, 'asr_child_exited')
      await waitFor(() => client.exited, 1500, 'child death exit')
      assert.equal(client.lastExitCode, 7)
      await expectRejectCode(client.feed('x', new Float32Array(1)), 'asr_child_exited')
    })
  })

  await t('背压与上限：pending 最多 2（1 在途 + 1 等待）、排队 PCM > 8MiB 等价上限直接拒绝且不丢数据', async () => {
    const client = makeMockClient({
      maxPendingRequests: 2,
      maxQueuedPcmBytes: 12,
      timeouts: { partialMs: 2000, finalMs: 2000 },
    })
    try {
      await client.init(mockConfig)
      const a = client.feed('slow', new Float32Array([0.5, 0.25])) // 8 字节
      await expectRejectCode(client.feed('slow', new Float32Array(2)), 'asr_child_pcm_limit') // 8+8 > 12
      const b = client.feed('slow', new Float32Array([0.5])) // 8+4 == 12，pending 1 -> 2
      await expectRejectCode(client.feed('slow', new Float32Array(1)), 'asr_child_busy')
      assert.equal(await a, 'slow:8:part::0.5')
      assert.equal(await b, 'slow:4:part::0.5')
      // 超限拒绝没有丢请求/毒化队列：回执后队列清空，可继续识别
      const c = await client.feed('slow', new Float32Array([0.5]))
      assert.equal(c, 'slow:4:part::0.5')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('maxPendingRequests 构造上限固定为 2：传 3 时第 3 个并发请求直接 asr_child_busy', async () => {
    await withMockClient({ maxPendingRequests: 3, timeouts: { partialMs: 2000, finalMs: 2000 } }, async (client) => {
      await client.init(mockConfig)
      const a = client.feed('slow', new Float32Array(1))
      const b = client.feed('slow', new Float32Array(1))
      await expectRejectCode(client.feed('slow', new Float32Array(1)), 'asr_child_busy')
      await Promise.all([a, b])
    })
  })

  await t('pending 上限覆盖 reset：3 个并发 reset 第 3 个直接 busy，回执后恢复', async () => {
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)
      const r1 = client.reset('a')
      const r2 = client.reset('b')
      await expectRejectCode(client.reset('c'), 'asr_child_busy')
      await Promise.all([r1, r2])
      await client.reset('c')
    })
  })

  await t('编码后消息上限：超限直接拒绝（asr_child_message_limit），不毒化客户端', async () => {
    await withMockClient({ maxMessageBytes: 300 }, async (client) => {
      await client.init(mockConfig)
      await expectRejectCode(client.feed('s', new Float32Array(60)), 'asr_child_message_limit')
      assert.equal(await client.feed('s', new Float32Array([1])), 's:4:part::1')
    })
  })

  await t('编码后回执大小上限：12MiB（12,582,912 字节）通过，12MiB+1 协议错误并终止（真实 IPC）', async () => {
    const okClient = makeMockClient({})
    try {
      await okClient.init(mockConfig)
      assert.equal(await okClient.feed('msglimit', new Float32Array(1)), 'ok')
    } finally {
      await okClient.dispose().catch(() => {})
    }
    const overClient = makeMockClient({})
    try {
      await overClient.init(mockConfig)
      const pid = overClient.childPid
      await expectRejectCode(overClient.feed('msglimitplus', new Float32Array(1)), 'asr_child_protocol_error')
      await overClient.termination
      assert.equal(overClient.exited, true)
      assert.equal(overClient.childPid, undefined)
      let dead = false
      try {
        process.kill(pid, 0)
      } catch {
        dead = true
      }
      assert.equal(dead, true, '超限回执后子进程应已退出')
    } finally {
      await overClient.dispose().catch(() => {})
    }
  })

  await t('单段累计样本上限：超限拒绝不推进水位；reset 与 final 后可重新开始', async () => {
    await withMockClient({ maxSegmentSamples: 8 }, async (client) => {
      await client.init(mockConfig)
      await client.feed('seg', new Float32Array(5))
      await expectRejectCode(client.feed('seg', new Float32Array(4)), 'asr_child_segment_limit')
      // 被拒请求不得推进累计水位：5 + 3 == 8 允许
      await client.feed('seg', new Float32Array(3))
      await expectRejectCode(client.feed('seg', new Float32Array(1)), 'asr_child_segment_limit')
      await client.reset('seg')
      await client.feed('seg', new Float32Array(8))
      await client.feed('seg', new Float32Array(0), { final: true })
      await client.feed('seg', new Float32Array(8))
    })
  })

  await t('并发边界回执只清旧段：reset(streamId) / 整场 reset / 空包 final 后新段 N+1 仍 segment_limit', async () => {
    const N = 960000 // 默认 60s @16kHz 段预算
    const full = new Float32Array(N)
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)

      // reset(streamId) 未回执即喂满新段 N，reset ack 不得清掉新段计数
      const r1 = client.reset('seg-r')
      const f1 = client.feed('seg-r', full)
      await Promise.all([r1, f1])
      await expectRejectCode(client.feed('seg-r', new Float32Array(1)), 'asr_child_segment_limit')

      // 整场 reset 同样场景
      const rAll = client.reset()
      const fAll = client.feed('seg-all', full)
      await Promise.all([rAll, fAll])
      await expectRejectCode(client.feed('seg-all', new Float32Array(1)), 'asr_child_segment_limit')

      // 空包 final 未回执即喂满新段 N，final ack 不得清掉新段计数
      await client.feed('seg-f', full)
      const fin = client.feed('seg-f', new Float32Array(0), { final: true })
      const fNext = client.feed('seg-f', full)
      await Promise.all([fin, fNext])
      await expectRejectCode(client.feed('seg-f', new Float32Array(1)), 'asr_child_segment_limit')
    })
  })

  await t('应用错误原样传播；ok 非布尔/文本异常/error 非法码为协议错误，自行升级终止（忽略 SIGTERM 也能退出）', async () => {
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)
      await expectRejectCode(client.feed('error', new Float32Array(1)), 'local_model_decode_failed')
      assert.equal(await client.feed('ok', new Float32Array([3])), 'ok:4:part::3')
    })
    for (const streamId of ['badtext', 'badok', 'baderror', 'baderrorstr', 'bigtext']) {
      const client = makeMockClient({})
      try {
        // 让模拟子进程忽略 shutdown/SIGTERM，证明致命错误不依赖 dispose 也会升级到 SIGKILL
        await client.init({ ...mockConfig, encoder: 'ignore-shutdown' })
        const pid = client.childPid
        const first = client.feed(streamId, new Float32Array(1))
        const second = client.feed('slow', new Float32Array(1))
        const [e1, e2] = await Promise.all([first.catch((e) => e), second.catch((e) => e)])
        assert.equal(e1.code, 'asr_child_protocol_error', `${streamId} 应触发协议错误`)
        assert.equal(e2.code, 'asr_child_protocol_error', `${streamId} 同代 pending 应一并拒绝`)
        await client.termination
        assert.equal(client.exited, true)
        assert.equal(client.childPid, undefined)
        await expectRejectCode(client.feed('ok', new Float32Array(1)), 'asr_child_protocol_error')
        let dead = false
        try {
          process.kill(pid, 0)
        } catch {
          dead = true
        }
        assert.equal(dead, true, `${streamId} 协议错误后子进程应已退出`)
      } finally {
        await client.dispose().catch(() => {})
      }
    }
  })

  await t('init 失败：稳定错误码透传、子进程退出码 1、不再接受 feed', async () => {
    const client = makeMockClient({})
    try {
      await expectRejectCode(client.init({ ...mockConfig, encoder: 'fail-local-model' }), 'local_model_external_data')
      await waitFor(() => client.exited, 1500, 'init failure exit')
      assert.equal(client.lastExitCode, 1)
      await expectRejectCode(client.feed('x', new Float32Array(1)), 'asr_child_exited')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('超大 init：fork 前拒绝 asr_child_message_limit，不启动/不留下存活子进程', async () => {
    clearMockLog()
    const client = makeMockClient({ maxMessageBytes: 200 })
    try {
      await expectRejectCode(
        client.init({ ...mockConfig, dir: '/tmp/' + 'x'.repeat(400) }),
        'asr_child_message_limit',
      )
      assert.equal(client.childPid, undefined, '超限 init 不应 fork 子进程')
      await new Promise((resolve) => setTimeout(resolve, 150))
      assert.equal(client.childPid, undefined)
      assert.equal(readMockLog().filter((x) => x.received).length, 0, 'mock 子进程不应收到任何消息')
      await client.termination
      assert.equal(client.exited, false, '未启动子进程时不应伪造退出状态')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('dispose：shutdown 超时 → SIGTERM → SIGKILL 有界升级并确认退出，不误伤后续实例', async () => {
    const client = makeMockClient({ timeouts: { shutdownMs: 100 } })
    await client.init({ ...mockConfig, encoder: 'ignore-shutdown' })
    const pid = client.childPid
    const started = Date.now()
    await client.dispose()
    const elapsed = Date.now() - started
    assert.ok(elapsed >= 80 && elapsed < 3000, `dispose 耗时应受 shutdownMs 约束，实际 ${elapsed}ms`)
    await waitFor(() => client.exited, 1500, 'dispose kill exit')
    assert.equal(client.childPid, undefined)
    let dead = false
    try {
      process.kill(pid, 0)
    } catch {
      dead = true
    }
    assert.equal(dead, true, '忽略 shutdown/SIGTERM 的子进程应被 SIGKILL 确认终止')
    // 后续新实例不受前一个实例的升级终止影响
    await withMockClient({}, async (next) => {
      await next.init(mockConfig)
      assert.equal(await next.feed('ok', new Float32Array([1])), 'ok:4:part::1')
    })
  })

  // ---------- 真实 asr-child：父端断开后自行退出 ----------
  const disconnectWrapper = join(workDir, 'disconnect-wrapper.mjs')
  writeFileSync(
    disconnectWrapper,
    "import './asr-child.mjs'\nif (typeof process.send === 'function') process.send({ ready: true })\n",
  )
  await t('真实 asr-child：父端 disconnect 后子进程自行退出（不留孤儿）', async () => {
    const child = fork(disconnectWrapper, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [] })
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('child 启动超时')), 5000)
        child.once('message', (msg) => {
          clearTimeout(timer)
          resolve(msg)
        })
        child.once('error', (e) => {
          clearTimeout(timer)
          reject(e)
        })
      })
      const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })))
      child.disconnect()
      const result = await Promise.race([
        exited,
        new Promise((_, reject) => setTimeout(() => reject(new Error('disconnect 后子进程未退出')), 5000)),
      ])
      assert.equal(result.code, 0)
      assert.equal(result.signal, null)
    } finally {
      try {
        child.kill()
      } catch {
        // ignore
      }
    }
  })

  // ---------- 真实 asr-child：加载前拒绝外部数据 ----------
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
  const fBytes = (field, buf) => Buffer.concat([varint((BigInt(field) << 3n) | 2n), varint(buf.length), buf])
  const externalTensor = Buffer.concat([varint((13n << 3n) | 2n), varint(0)])
  const metadataEntry = Buffer.concat([fBytes(1, Buffer.from('model_type')), fBytes(2, Buffer.from('zipformer2'))])
  const badGraph = fBytes(5, externalTensor) // GraphProto.initializer
  const badEncoder = Buffer.concat([
    fBytes(7, badGraph), // ModelProto.graph
    fBytes(14, metadataEntry), // ModelProto.metadata_props
  ])
  // 短路径 + 中文空格：Windows MAX_PATH 友好，macOS 同样覆盖 Unicode 模型目录。
  const modelRoot = join(workDir, '语音 模型')
  mkdirSync(modelRoot)
  const badModelDir = join(modelRoot, 'bad-model')
  mkdirSync(badModelDir)
  writeFileSync(join(badModelDir, 'enc.onnx'), badEncoder)
  writeFileSync(join(badModelDir, 'dec.onnx'), fBytes(7, Buffer.alloc(0)))
  writeFileSync(join(badModelDir, 'join.onnx'), fBytes(7, Buffer.alloc(0)))
  writeFileSync(join(badModelDir, 'tokens.txt'), 'a\n')
  // 最小合法合成模型（可过路径/ONNX/元数据校验，供 mock sherpa 夹具走完整 init）
  const goodTensor = Buffer.concat([fBytes(9, Buffer.from('abcd'))])
  const goodEncoder = Buffer.concat([
    fBytes(7, fBytes(5, goodTensor)), // Model.graph.initializer(TensorProto.raw_data)
    fBytes(14, metadataEntry),
  ])
  const goodModelDir = join(modelRoot, 'good-model-synth')
  mkdirSync(goodModelDir)
  writeFileSync(join(goodModelDir, 'enc.onnx'), goodEncoder)
  writeFileSync(join(goodModelDir, 'dec.onnx'), fBytes(7, Buffer.alloc(0)))
  writeFileSync(join(goodModelDir, 'join.onnx'), fBytes(7, Buffer.alloc(0)))
  writeFileSync(join(goodModelDir, 'tokens.txt'), 'a\n')

  const blockSync = (marker) => `
        require('node:fs').writeFileSync(${JSON.stringify(marker)}, String(process.pid))
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15000)
        process.exit(2)
  `
  const runHostKillWhileBlocked = async (label, mockSource) => {
    const dir = join(workDir, label)
    const mock = join(dir, 'node_modules', 'sherpa-onnx')
    mkdirSync(mock, { recursive: true })
    const marker = join(dir, 'loading.pid')
    // 只有实际进入对应同步阻塞后，才允许测试结束宿主。超时自退避免失败时留下孤儿。
    writeFileSync(join(mock, 'index.js'), mockSource(marker))
    const child = join(dir, 'asr-child.mjs')
    copyFileSync(childOut, child)
    const host = join(dir, 'host.mjs')
    writeFileSync(host, `
      import { AsrChildClient } from '../asr-child-client.mjs'
      const client = new AsrChildClient({ childPath: process.argv[3] })
      await client.init({ dir: process.argv[2], encoder: 'enc.onnx', decoder: 'dec.onnx', joiner: 'join.onnx', tokens: 'tokens.txt' })
    `)
    const parent = spawn(process.execPath, [host, goodModelDir, child], { stdio: 'ignore' })
    try {
      await waitFor(() => existsSync(marker) && readFileSync(marker, 'utf8').length > 0, 10000, `${label} 同步阻塞开始`)
      const pid = Number(readFileSync(marker, 'utf8'))
      assert.ok(Number.isSafeInteger(pid) && pid > 1)
      process.kill(pid, 0)
      const exited = once(parent, 'exit')
      assert.ok(parent.kill('SIGKILL'))
      await exited
      await waitFor(() => {
        try {
          process.kill(pid, 0)
          return false
        } catch (error) {
          if (error.code !== 'ESRCH') throw error
          return true
        }
      }, 3000, '宿主退出后子进程回收')
    } finally {
      if (!parent.killed) parent.kill('SIGKILL')
    }
  }

  await t('宿主被强制结束时，正在同步 import sherpa 的识别子进程自行退出', async () => {
    await runHostKillWhileBlocked('blocked-import', (marker) => `
      ${blockSync(marker)}
      exports.createOnlineRecognizer = () => { throw new Error('import 阻塞后不应创建 recognizer') }
    `)
  })

  await t('宿主被强制结束时，正在同步加载模型的识别子进程自行退出', async () => {
    await runHostKillWhileBlocked('blocked', (marker) => `
      exports.createOnlineRecognizer = () => {
        ${blockSync(marker)}
      }
    `)
  })

  await t('宿主被强制结束时，正在同步 decode 的识别子进程自行退出', async () => {
    await runHostKillWhileBlocked('blocked-decode', (marker) => `
      exports.createOnlineRecognizer = () => ({
        createStream() { return { ready: false, acceptWaveform() { this.ready = true }, inputFinished() {}, free() {} } },
        isReady(stream) { return Boolean(stream.ready) },
        decode() { ${blockSync(marker)} },
        getResult() { return { text: '' } },
        free() {},
      })
    `)
  })

  await t('真实 asr-child：encoder 外部数据在推理会话创建前拒绝（零 createOnlineRecognizer 调用）并退出', async () => {
    rmSync(createCallsLog, { force: true })
    rmSync(mockLoadedLog, { force: true })
    const client = new AsrChildClient({ childPath: instrumentedChild, execPath: process.execPath })
    try {
      await expectRejectCode(
        client.init({
          dir: badModelDir,
          encoder: 'enc.onnx',
          decoder: 'dec.onnx',
          joiner: 'join.onnx',
          tokens: 'tokens.txt',
        }),
        'local_model_external_data',
      )
      await waitFor(() => client.exited, 2000, 'bad model child exit')
      assert.equal(client.lastExitCode, 1)
      assert.equal(existsSync(mockLoadedLog), true, '应确认已加载 mock sherpa-onnx（计数有效）')
      assert.equal(existsSync(createCallsLog), false, '拒绝外部数据前不得调用 createOnlineRecognizer')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('客户端 init -> 编译子入口：managedPaths 贯通并拒绝（无关 cacheDir 下仍命中模型目录，零推理调用）', async () => {
    rmSync(createCallsLog, { force: true })
    rmSync(mockLoadedLog, { force: true })
    const client = new AsrChildClient({ childPath: instrumentedChild, execPath: process.execPath })
    try {
      await expectRejectCode(
        client.init({
          dir: badModelDir,
          encoder: 'enc.onnx',
          decoder: 'dec.onnx',
          joiner: 'join.onnx',
          tokens: 'tokens.txt',
          cacheDir: join(workDir, 'unrelated-cache-for-managed-paths'),
          managedPaths: [badModelDir],
        }),
        'local_model_overlap',
      )
      await waitFor(() => client.exited, 2000, 'managedPaths overlap child exit')
      assert.equal(client.lastExitCode, 1)
      assert.equal(existsSync(mockLoadedLog), true, '应确认已加载 mock sherpa-onnx（计数有效）')
      assert.equal(existsSync(createCallsLog), false, 'managedPaths 拦截时不得调用 createOnlineRecognizer')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  if (existsSync('/proc/self/root')) {
    await t('客户端 init -> 编译子入口：cacheDir/managedPaths 含 /proc/self/root/../.. 原始 .. 分量拒绝，零推理调用', async () => {
      for (const mode of ['managedPaths', 'cacheDir']) {
        rmSync(createCallsLog, { force: true })
        rmSync(mockLoadedLog, { force: true })
        const client = new AsrChildClient({ childPath: instrumentedChild, execPath: process.execPath })
        try {
          // 原始字符串含精确 ".." 分量；若先词法 resolve 会丢掉 /proc/self/root 的 symlink 语义而绕过
          const weird = '/proc/self/root/../' + goodModelDir.replace(/^\/+/, '')
          const config = {
            dir: goodModelDir,
            encoder: 'enc.onnx',
            decoder: 'dec.onnx',
            joiner: 'join.onnx',
            tokens: 'tokens.txt',
            cacheDir: join(workDir, `unrelated-managed-${mode}`),
          }
          if (mode === 'managedPaths') config.managedPaths = [weird]
          else config.cacheDir = weird
          await expectRejectCode(client.init(config), 'local_model_path_invalid')
          await waitFor(() => client.exited, 2000, `${mode} raw-dotdot child exit`)
          assert.equal(client.lastExitCode, 1)
          assert.equal(existsSync(mockLoadedLog), true, '应确认已加载 mock sherpa-onnx（计数有效）')
          assert.equal(existsSync(createCallsLog), false, `${mode} 含 .. 路径拒绝时不得调用 createOnlineRecognizer`)
        } finally {
          await client.dispose().catch(() => {})
        }
      }
    })
  } else {
    skip('受管路径原始 .. 分量回归', '当前平台无 /proc/self/root')
  }

  await t('指定无效的 DSHVM_ASR_CGROUP 时拒绝启动，不能在组外加载 sherpa', async () => {
    const previous = process.env.DSHVM_ASR_CGROUP
    const client = new AsrChildClient({ childPath: instrumentedChild })
    rmSync(mockLoadedLog, { force: true })
    try {
      process.env.DSHVM_ASR_CGROUP = '/sys/fs/cgroup/../invalid'
      if (process.platform === 'linux') {
        await expectRejectCode(client.init(mockConfig), 'asr_child_exited')
        await waitFor(() => client.exited, 2000, 'cgroup 配置被拒后退出')
        assert.equal(client.lastExitCode, 1)
      } else {
        await expectRejectCode(client.init(mockConfig), 'asr_child_error')
        assert.equal(client.childPid, undefined)
      }
      assert.equal(existsSync(mockLoadedLog), false)
    } finally {
      if (previous === undefined) delete process.env.DSHVM_ASR_CGROUP
      else process.env.DSHVM_ASR_CGROUP = previous
      await client.dispose()
    }
  })

  if (process.platform === 'win32') {
    await t('win32：导入 sherpa 前已有 2 GiB 进程提交上限，内核拒绝超额申请', async () => {
      // 在独立子进程内查询其直接所属的 Job，避免把 CI 宿主所在的外层 Job 误当成插件限制。
      const dir = join(workDir, 'job-probe')
      const mock = join(dir, 'node_modules', 'sherpa-onnx')
      mkdirSync(mock, { recursive: true })
      const result = join(dir, 'allocation.json')
      const childPath = join(dir, 'asr-child.mjs')
      copyFileSync(childOut, childPath)
      writeFileSync(join(mock, 'index.js'), `
        const k = require('@koromix/koffi-win32-' + process.arch).load('kernel32.dll')
        const query = k.func('int QueryInformationJobObject(void *, int, void *, uint32_t, void *)')
        const alloc = k.func('void *VirtualAlloc(void *, size_t, uint32_t, uint32_t)')
        const info = Buffer.alloc(144)
        if (!query(null, 9, info, info.length, null)) throw Error('job query failed')
        const limit = Number(info.readBigUInt64LE(112))
        if (!(info.readUInt32LE(16) & 0x100) || limit !== 2 ** 31) throw Error('missing process memory limit')
        // MEM_RESERVE | MEM_COMMIT，PAGE_READWRITE。只申请，不写内存，子进程退出时释放。
        const commit = size => alloc(null, size, 0x3000, 4) !== null
        const checks = [commit(4096), commit(limit + 4096)]
        require('node:fs').writeFileSync(${JSON.stringify(result)}, JSON.stringify(checks))
        process.exit(0)
      `)
      const client = new AsrChildClient({ childPath })
      try {
        await expectRejectCode(client.init(mockConfig), 'asr_child_exited')
        await waitFor(() => client.exited, 2000, 'job probe exit')
        assert.equal(client.lastExitCode, 0)
        assert.deepEqual(JSON.parse(readFileSync(result, 'utf8')), [true, false])
      } finally {
        await client.dispose()
      }
    })

    await t('win32：平台绑定加载失败时不得导入识别库', async () => {
      const dir = join(workDir, 'missing-job')
      const binding = join(dir, 'node_modules', '@koromix', 'koffi-win32-' + process.arch)
      mkdirSync(binding, { recursive: true })
      writeFileSync(join(binding, 'index.js'), 'throw Error("binding unavailable")')
      const childPath = join(dir, 'asr-child.mjs')
      copyFileSync(instrumentedChild, childPath)
      cpSync(mockModuleDir, join(dir, 'node_modules', 'sherpa-onnx'), { recursive: true })
      rmSync(mockLoadedLog, { force: true })
      const client = new AsrChildClient({ childPath })
      try {
        await expectRejectCode(client.init(mockConfig), 'asr_child_exited')
        await waitFor(() => client.exited, 2000, 'missing job binding exit')
        assert.equal(client.lastExitCode, 1)
        assert.equal(existsSync(mockLoadedLog), false)
      } finally {
        await client.dispose()
      }
    })

    await t('win32：junction 与尾点目录别名拒绝为 local_model_path_invalid，零推理调用', async () => {
      const junctionDir = join(workDir, 'good-junc')
      symlinkSync(goodModelDir, junctionDir, 'junction')
      for (const dir of [junctionDir, goodModelDir + '.']) {
        rmSync(createCallsLog, { force: true })
        rmSync(mockLoadedLog, { force: true })
        const client = new AsrChildClient({ childPath: instrumentedChild, execPath: process.execPath })
        try {
          await expectRejectCode(
            client.init({
              dir,
              encoder: 'enc.onnx',
              decoder: 'dec.onnx',
              joiner: 'join.onnx',
              tokens: 'tokens.txt',
            }),
            'local_model_path_invalid',
          )
          await waitFor(() => client.exited, 2000, 'win32 alias child exit')
          assert.equal(client.lastExitCode, 1)
          assert.equal(existsSync(mockLoadedLog), true, '应确认已加载 mock sherpa-onnx（计数有效）')
          assert.equal(existsSync(createCallsLog), false, 'junction/尾点目录拒绝时不得调用 createOnlineRecognizer')
        } finally {
          await client.dispose().catch(() => {})
        }
      }
    })
  } else {
    skip('win32 junction 与尾点目录别名拒绝', '仅 Windows 实测 junction')
  }

  await t('子端响应编码上限：>12MiB 文本在 process.send 前被拦截并改发小错误，父端按应用错误处理', async () => {
    const client = new AsrChildClient({ childPath: ultraChild, execPath: process.execPath })
    try {
      await client.init({
        dir: goodModelDir,
        encoder: 'enc.onnx',
        decoder: 'dec.onnx',
        joiner: 'join.onnx',
        tokens: 'tokens.txt',
      })
      assert.equal(client.exited, false)
      await expectRejectCode(client.feed('s', new Float32Array(1)), 'local_model_response_too_large')
      // 子端改发的是合法小错误（不是大消息、也不是协议破坏），客户端仍可用
      assert.equal(client.exited, false)
      await client.reset('s')
      assert.equal(client.exited, false)
    } finally {
      await client.dispose()
    }
    assert.equal(client.lastExitCode, 0)
    assert.equal(client.lastExitSignal, null)
  })

  await t('feed 错误后同流进入失败边界（响应过大）：maxSegmentSamples=3 下 feed(3) 错误后 feed(1) 拒绝，reset 后可重建并校验 N+1', async () => {
    const client = new AsrChildClient({ childPath: ultraChild, execPath: process.execPath, maxSegmentSamples: 3 })
    try {
      await client.init({
        dir: goodModelDir,
        encoder: 'enc.onnx',
        decoder: 'dec.onnx',
        joiner: 'join.onnx',
        tokens: 'tokens.txt',
      })
      await expectRejectCode(client.feed('s', new Float32Array(3)), 'local_model_response_too_large')
      await expectRejectCode(client.feed('s', new Float32Array(1)), 'asr_child_stream_failed')
      assert.equal(client.exited, false)
      await client.reset('s')
      assert.equal(await client.feed('s', new Float32Array(3)), 'ok')
      await expectRejectCode(client.feed('s', new Float32Array(1)), 'asr_child_segment_limit')
      assert.equal(client.trackedSegmentCount, 1)
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('feed 解码失败时同流已入队 feed 不能重建：父子一致拒绝，reset 后可重新开始并校验 N+1', async () => {
    const client = new AsrChildClient({ childPath: failChild, execPath: process.execPath, maxSegmentSamples: 3 })
    try {
      await client.init({
        dir: goodModelDir,
        encoder: 'enc.onnx',
        decoder: 'dec.onnx',
        joiner: 'join.onnx',
        tokens: 'tokens.txt',
      })
      const f1 = client.feed('s', new Float32Array(1))
      const f2 = client.feed('s', new Float32Array(2))
      const [e1, e2] = await Promise.all([f1.catch((e) => e), f2.catch((e) => e)])
      assert.equal(e1.code, 'local_model_decode_failed')
      assert.equal(e2.code, 'asr_child_stream_failed')
      await expectRejectCode(client.feed('s', new Float32Array(2)), 'asr_child_stream_failed')
      assert.equal(client.exited, false)
      await client.reset('s')
      assert.equal(await client.feed('s', new Float32Array(2)), 'ok')
      await expectRejectCode(client.feed('s', new Float32Array(2)), 'asr_child_segment_limit')
    } finally {
      await client.dispose().catch(() => {})
    }
  })

  await t('reset 成功后清理父端旧段状态：50 个不同 streamId 单流 reset / 整场 reset 后 trackedSegmentCount 为 0', async () => {
    await withMockClient({}, async (client) => {
      await client.init(mockConfig)
      for (let i = 0; i < 50; i++) {
        await client.feed(`single-${i}`, new Float32Array(1))
        await client.reset(`single-${i}`)
      }
      assert.equal(client.trackedSegmentCount, 0, '单流 reset 后不应残留 closing 状态')
      for (let i = 0; i < 50; i++) await client.feed(`batch-${i}`, new Float32Array(1))
      assert.equal(client.trackedSegmentCount, 50)
      await client.reset()
      assert.equal(client.trackedSegmentCount, 0, '整场 reset 后不应残留 closing 状态')
    })
  })

  await t('本地拒绝 feed 不创建/替换段：reset 回执前超限 feed 后单流/整场 reset 清理为 0', async () => {
    await withMockClient({ maxSegmentSamples: 3 }, async (client) => {
      await client.init(mockConfig)
      // 单流：reset 入队后、回执前发超限 feed，本地 segment_limit 拒绝不得留下新段
      await client.feed('s1', new Float32Array(1))
      assert.equal(client.trackedSegmentCount, 1)
      const r1 = client.reset('s1')
      const e1 = await client.feed('s1', new Float32Array(4)).catch((e) => e)
      assert.equal(e1.code, 'asr_child_segment_limit')
      await r1
      assert.equal(client.trackedSegmentCount, 0, '单流 reset 后本地拒绝的 feed 不得残留新段')

      // 整场：5 个流各自 reset 回执前发超限 feed，本地拒绝后整场 reset 应清空
      for (let i = 0; i < 5; i++) await client.feed(`w${i}`, new Float32Array(1))
      assert.equal(client.trackedSegmentCount, 5)
      const rAll = client.reset()
      const errs = await Promise.all(
        [0, 1, 2, 3, 4].map((i) => client.feed(`w${i}`, new Float32Array(4)).catch((e) => e)),
      )
      assert.ok(errs.every((e) => e.code === 'asr_child_segment_limit'))
      await rAll
      assert.equal(client.trackedSegmentCount, 0, '整场 reset 后本地拒绝的 feed 不得残留新段')
    })
  })

  // ---------- 真实模型 + VITS 合成语音 ----------
  const TEXT_A = '今天天气很好，我们一起去公园散步吧。'
  const TEXT_B = '你好，请问现在几点了？'
  const cacheRoots = [
    process.env.DSHVM_MODEL_CACHE,
    join(homedir(), '.cache', 'dsh-voice-mode', 'models'),
    '/home/www/.cache/dsh-voice-mode/models',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'dsh-voice-mode', 'models') : null,
  ].filter(Boolean)
  const VITS_FILES = ['model.onnx', 'lexicon.txt', 'tokens.txt', 'date.fst', 'phone.fst', 'number.fst']
  const vitsRoot = cacheRoots.find((root) =>
    VITS_FILES.every((f) => existsSync(join(root, 'csukuangfj', 'sherpa-onnx-vits-zh-ll', f))),
  )
  const vitsDir = vitsRoot ? join(vitsRoot, 'csukuangfj', 'sherpa-onnx-vits-zh-ll') : null

  // 模型 1：内置中文 zipformer2 缓存（四文件 SHA 与 asr-host.ts 锁定值一致）
  const MODEL1_FILES = {
    encoder: { src: 'encoder.int8.onnx', dst: 'enc-custom.onnx', sha: '5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f' },
    decoder: { src: 'decoder.onnx', dst: 'dec-custom.onnx', sha: '06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e' },
    joiner: { src: 'joiner.int8.onnx', dst: 'join-custom.onnx', sha: 'b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b' },
    tokens: { src: 'tokens.txt', dst: 'vocab-custom.txt', sha: '6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652' },
  }
  const model1Source =
    cacheRoots
      .map((root) => join(root, 'csukuangfj', 'sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30'))
      .find((dir) => Object.values(MODEL1_FILES).every((f) => existsSync(join(dir, f.src)))) ?? null

  // 模型 2：独立来源公开 HF 模型（仅本地验收，不入仓/不分发；目录可用 DSHVM_ASR_CHILD_MODEL2_DIR 覆盖）
  const model2Candidates = [process.env.DSHVM_ASR_CHILD_MODEL2_DIR, '/tmp/issue99-model2b'].filter(Boolean)
  const MODEL2_FILES = {
    encoder: {
      src: 'encoder-epoch-20-avg-1-chunk-16-left-128.int8.onnx',
      dst: 'encoder-epoch-20-avg-1-chunk-16-left-128.int8.onnx',
      sha: '96c4670136522ecf59da5fbbf9029b6c765d54a041f7a4ada914603b38f18002',
    },
    decoder: {
      src: 'decoder-epoch-20-avg-1-chunk-16-left-128.onnx',
      dst: 'decoder-epoch-20-avg-1-chunk-16-left-128.onnx',
      sha: '93f0df50c2834fe225bbabd664d59fc2488b15736fbc6acaabddec3188dea9b4',
    },
    joiner: {
      src: 'joiner-epoch-20-avg-1-chunk-16-left-128.int8.onnx',
      dst: 'joiner-epoch-20-avg-1-chunk-16-left-128.int8.onnx',
      sha: '7fa442b8b35b1ab217dbceadb57a7da5388ee445c6c722eab576a57071e0dcea',
    },
    tokens: { src: 'tokens.txt', dst: 'tokens.txt', sha: '6722bd1585f46f84456b29c3550a343a3cc375b971645773c02ed8e0b4e2405c' },
  }
  const model2Source =
    model2Candidates.find((dir) => Object.values(MODEL2_FILES).every((f) => existsSync(join(dir, f.src)))) ?? null

  const sha256File = async (file) => {
    const hash = createHash('sha256')
    await new Promise((resolve, reject) => {
      const stream = createReadStream(file)
      stream.on('data', (chunk) => hash.update(chunk))
      stream.on('end', resolve)
      stream.on('error', reject)
    })
    return hash.digest('hex')
  }
  const readF32 = (file) => {
    const raw = readFileSync(file)
    const out = new Float32Array(raw.length / 4)
    for (let i = 0; i < out.length; i++) out[i] = raw.readFloatLE(i * 4)
    return out
  }
  const resampleLinear = (x, from, to) => {
    if (from === to) return x
    const n = Math.round((x.length * to) / from)
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const f = (i * from) / to
      const a = Math.floor(f)
      const b = Math.min(x.length - 1, a + 1)
      const t = f - a
      out[i] = x[a] * (1 - t) + x[b] * t
    }
    return out
  }
  const synthesizeVits = (vits) => {
    const synthScript = join(workDir, 'vits-synth.mjs')
    writeFileSync(
      synthScript,
      [
        "import sherpa from 'sherpa-onnx'",
        "import { writeFileSync } from 'node:fs'",
        'const [cfgJson, jobsJson, metaPath] = process.argv.slice(2)',
        'const cfg = JSON.parse(cfgJson)',
        'const jobs = JSON.parse(jobsJson)',
        "const tts = sherpa.createOfflineTts({ model: { vits: { model: cfg.model, lexicon: cfg.lexicon, tokens: cfg.tokens }, numThreads: 1, debug: 0, provider: 'cpu' }, ruleFsts: [cfg.date, cfg.phone, cfg.number].join(','), ruleFars: '', maxNumSentences: 1 })",
        'const rates = []',
        'for (const job of jobs) {',
        '  const audio = tts.generate({ text: job.text, sid: 0, speed: 1 })',
        '  const buf = Buffer.from(audio.samples.buffer, audio.samples.byteOffset, audio.samples.byteLength)',
        '  writeFileSync(job.out, buf)',
        '  rates.push(audio.sampleRate)',
        '}',
        'tts.free()',
        'writeFileSync(metaPath, JSON.stringify({ rates }))',
      ].join('\n'),
    )
    const wavA = join(workDir, 'speech-a.f32')
    const wavB = join(workDir, 'speech-b.f32')
    const metaPath = join(workDir, 'vits-meta.json')
    const synthCfg = {
      model: join(vits, 'model.onnx'),
      lexicon: join(vits, 'lexicon.txt'),
      tokens: join(vits, 'tokens.txt'),
      date: join(vits, 'date.fst'),
      phone: join(vits, 'phone.fst'),
      number: join(vits, 'number.fst'),
    }
    const synth = spawnSync(
      process.execPath,
      [synthScript, JSON.stringify(synthCfg), JSON.stringify([{ text: TEXT_A, out: wavA }, { text: TEXT_B, out: wavB }]), metaPath],
      { cwd: workDir, encoding: 'utf8', timeout: 120000 },
    )
    assert.equal(synth.status, 0, `VITS 合成失败：${String(synth.stderr).slice(-800)}`)
    const rates = JSON.parse(readFileSync(metaPath, 'utf8')).rates
    const samplesA = resampleLinear(readF32(wavA), rates[0], 16000)
    const samplesB = resampleLinear(readF32(wavB), rates[1], 16000)
    assert.ok(samplesA.length > 16000 && samplesB.length > 8000)
    return { samplesA, samplesB }
  }

  const runModelScenario = async ({ label, sourceDir, files, samplesA, samplesB, tail }) => {
    const modelDir = join(modelRoot, `custom-${label}`)
    mkdirSync(modelDir)
    for (const key of ['encoder', 'decoder', 'joiner', 'tokens']) {
      copyFileSync(join(sourceDir, files[key].src), join(modelDir, files[key].dst))
    }
    const modelEntriesBefore = readdirSync(modelDir).sort()
    const shaBefore = {}
    for (const key of ['encoder', 'decoder', 'joiner', 'tokens']) {
      shaBefore[key] = await sha256File(join(modelDir, files[key].dst))
      assert.equal(shaBefore[key], files[key].sha, `[${label}] ${key} 文件 SHA256 与预期不符`)
    }
    const client = new AsrChildClient({ childPath: childOut, execPath: process.execPath })
    try {
      const initStart = Date.now()
      await client.init({
        dir: modelDir,
        encoder: files.encoder.dst,
        decoder: files.decoder.dst,
        joiner: files.joiner.dst,
        tokens: files.tokens.dst,
        cacheDir: join(workDir, `managed-cache-${label}`),
      })
      const initMs = Date.now() - initStart
      assert.equal(typeof client.childPid, 'number')
      console.log(`    [${label}] init（路径/ONNX 校验、加载、0.5s 静音探针）：${initMs}ms，childPid=${client.childPid}`)

      const chunk = 1600 // 100ms @16k
      const feedAll = async (streamId, samples, final) => {
        const partials = []
        let firstPartialMs = null
        const started = Date.now()
        for (let off = 0; off < samples.length; off += chunk) {
          const end = Math.min(off + chunk, samples.length)
          const text = await client.feed(streamId, samples.subarray(off, end), { offset: off })
          if (text.trim()) {
            partials.push(text)
            if (firstPartialMs === null) firstPartialMs = Date.now() - started
          }
        }
        if (final) {
          const text = await client.feed(streamId, new Float32Array(0), { final: true, offset: samples.length })
          return { partials, finalText: text, firstPartialMs, elapsedMs: Date.now() - started }
        }
        return { partials, finalText: null, firstPartialMs, elapsedMs: Date.now() - started }
      }

      const a = await feedAll('seg-a', samplesA, true)
      assert.ok(a.partials.length > 0, `[${label}] 应产生非空 partial`)
      assert.ok(
        a.partials.some((s) => /[天气公园散步]/.test(s)),
        `[${label}] partial 文本异常：${a.partials.join(' | ')}`,
      )
      assert.ok(a.finalText.includes(tail), `[${label}] 空包 final 应含尾词「${tail}」，实际：${a.finalText}`)
      console.log(
        `    [${label}] 段 A：首个非空 partial ${a.firstPartialMs}ms，partial ${a.partials.length} 条，最终「${a.finalText}」，${a.elapsedMs}ms`,
      )

      // reset 后复用同一 streamId 喂 B，并与“同样音频新开流”的最终文本逐字对照。
      const aReset = await feedAll('seg-reset', samplesA, false)
      assert.ok(aReset.partials.length > 0, `[${label}] reset 前应已有 A 的 partial`)
      await client.reset('seg-reset')
      const resetB = await feedAll('seg-reset', samplesB, true)
      const freshB = await feedAll('seg-fresh', samplesB, true)
      assert.equal(
        resetB.finalText,
        freshB.finalText,
        `[${label}] reset 后同 streamId 输出应与新开流同音频一致（reset=${resetB.finalText} / fresh=${freshB.finalText}）`,
      )
      assert.ok(
        resetB.finalText.includes('你好') || resetB.finalText.includes('请问'),
        `[${label}] 第二段应识别 B，实际：${resetB.finalText}`,
      )
      assert.ok(
        !['公园', '散步', '天气', '今天'].some((w) => resetB.finalText.includes(w)),
        `[${label}] 第二段串入 A 的词：${resetB.finalText}`,
      )
      console.log(
        `    [${label}] 段 B：reset 后同 streamId「${resetB.finalText}」；新开流「${freshB.finalText}」；${resetB.elapsedMs}ms`,
      )

      await client.reset()
      await client.dispose()
      assert.equal(client.exited, true)
      assert.equal(client.lastExitCode, 0)
    } finally {
      await client.dispose().catch(() => {})
    }
    assert.deepEqual(readdirSync(modelDir).sort(), modelEntriesBefore, `[${label}] 自定义模型目录不得新增/改写文件`)
    for (const key of ['encoder', 'decoder', 'joiner', 'tokens']) {
      assert.equal(
        await sha256File(join(modelDir, files[key].dst)),
        shaBefore[key],
        `[${label}] ${key} 文件 SHA256 在测试期间不得变化`,
      )
    }
  }

  const anyModel = Boolean(model1Source || model2Source)
  if (process.env.DSHVM_TEST_DESKTOP === '1') {
    assert.ok(process.versions.electron, '桌面验收必须使用官方 Electron 运行时')
    assert.ok(vitsRoot && model1Source, '桌面验收缺少 VITS 或中文流式模型，不能跳过')
    console.log(`Desktop Electron ${process.versions.electron}, Node ${process.versions.node}, ${process.platform} ${process.arch}`)
  }
  if (!vitsRoot || !anyModel) {
    const why = !vitsRoot
      ? '本机 VITS 缓存缺任一文件'
      : '本机没有完整的第一/第二模型目录'
    skip('真实模型 1：中文 zipformer2（缓存）+ VITS 语音', why)
    skip('真实模型 2：独立 HF zipformer2（/tmp/issue99-model2b 或 DSHVM_ASR_CHILD_MODEL2_DIR）+ VITS 语音', why)
  } else {
    const audio = synthesizeVits(vitsDir)
    if (model1Source) {
      await t('真实模型 1（缓存复制改名）+ VITS 短句：init/探针、非空 partial、空包 final 尾词、reset 同 streamId 与新开流逐字一致', async () => {
        await runModelScenario({
          label: 'model1',
          sourceDir: model1Source,
          files: MODEL1_FILES,
          samplesA: audio.samplesA,
          samplesB: audio.samplesB,
          // VITS 合成带有随机性，句末语气词可能变化；固定校验实词尾词。
          tail: '散步',
        })
      })
    } else {
      skip('真实模型 1：中文 zipformer2（缓存）+ VITS 语音', '缓存缺任一模型文件')
    }
    if (model2Source) {
      await t('真实模型 2（独立 HF 来源）+ VITS 短句：init/探针、非空 partial、空包 final 尾词、reset 同 streamId 与新开流逐字一致', async () => {
        await runModelScenario({
          label: 'model2',
          sourceDir: model2Source,
          files: MODEL2_FILES,
          samplesA: audio.samplesA,
          samplesB: audio.samplesB,
          tail: '散步',
        })
      })
    } else {
      skip('真实模型 2：独立 HF zipformer2 + VITS 语音', `目录缺任一文件：${model2Candidates.join(', ')}`)
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true })
}

console.log(`\n通过 ${passed} 项（asr-child）`)
