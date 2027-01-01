// 显式桌面验收。以指定安装包注册的真实路由重试模型，只替换宿主注册接口与网络，不写用户缓存。
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'

const cache = process.env.DSHVM_MODEL_CACHE
assert.ok(cache && process.argv[2], '需要 DSHVM_MODEL_CACHE 与已安装的插件目录')
const installed = resolve(process.argv[2])
const { version } = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
let downloads = 0
globalThis.fetch = async () => { downloads++; throw new Error('offline') }
const { Config, apply } = await import(pathToFileURL(join(installed, 'lib/index.js')).href)
const root = mkdtempSync(join(tmpdir(), '离线 验收-'))
const repo = 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30'
const tokens = join(root, repo, 'tokens.txt')
const routes = new Map()
const cleanup = []
const ctx = {
  get: key => key === 'profileContext' ? { home: root } : null,
  settings: { register: () => ({ get: () => ({}), watch: () => () => {} }) },
  effect: cb => cleanup.push(cb()),
  on: () => {},
  webServer: { register: route => {
    routes.set(route.path, route.handler)
    return () => routes.delete(route.path)
  } },
}
const retry = () => new Promise(resolve => {
  const req = Object.assign(Readable.from([Buffer.from('{"kind":"asr"}')]), {
    method: 'POST', url: '/voice-mode/models/retry', socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost' },
  })
  routes.get(req.url)(req, {
    setHeader() {},
    writeHead(status) { this.status = status },
    end(body) { resolve({ status: this.status, body }) },
  })
})
try {
  cpSync(join(cache, repo), join(root, repo), { recursive: true })
  const original = readFileSync(tokens)
  apply(ctx, Config({ enabled: true, cacheDir: root, senseVoice: false }))
  const cold = process.argv[3] === 'cold'
  for (const state of cold ? ['cold'] : ['missing', 'corrupt', 'restored']) {
    if (state === 'missing') rmSync(tokens)
    else if (!cold) writeFileSync(tokens, state === 'corrupt' ? 'corrupt' : original)
    if (!cold) downloads = 0
    const { status, body } = await retry()
    assert.equal(status, 200)
    assert.equal(JSON.parse(body).ok, cold || state === 'restored')
    assert.equal(downloads === 0, cold || state === 'restored')
    console.log(`ASR ${version} ${state} passed, blocked fetches ${downloads}`)
  }
} finally {
  for (const stop of cleanup.reverse()) if (typeof stop === 'function') await stop()
  rmSync(root, { recursive: true, force: true })
}
