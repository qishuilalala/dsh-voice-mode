// 搜索/流量入口守卫：根 README 双语、用户文档完整入口、npm 描述/关键词与商店素材。
// 背景：2026-12-22 文档精简误删根 README 的双语入口/外链/演示素材与插件 README 架构章节，
// 导致搜索与分发入口可见性回退；本测试锁住最低集合，细节见 docs/distribution.md。
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const pluginRoot = join(here, '..')
const repoRoot = join(pluginRoot, '..', '..')
const read = (p) => readFileSync(p, 'utf8')
const readJson = (p) => JSON.parse(read(p))

const zhRoot = read(join(repoRoot, 'README.md'))
const enRoot = read(join(repoRoot, 'README.en.md'))
const zhPlugin = read(join(pluginRoot, 'README.md'))
const enPlugin = read(join(pluginRoot, 'README.en.md'))
const rootPkg = readJson(join(repoRoot, 'package.json'))
const pluginPkg = readJson(join(pluginRoot, 'package.json'))
const CJK = /[\u3400-\u9fff]/

let passed = 0
const t = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`) }

t('根 README 中英双语互链，且保留安装命令/文档导航/外部入口', () => {
  for (const [name, md, lang, other] of [
    ['README.md', zhRoot, '中文', 'README.en.md'],
    ['README.en.md', enRoot, 'English', 'README.md'],
  ]) {
    assert.ok(md.includes(other), `${name} 缺语言切换链接 ${other}`)
    assert.ok(md.includes('dsh plugin --profile web add dsh-voice-mode'), `${name} 缺安装命令`)
    assert.ok(md.includes('https://www.npmjs.com/package/dsh-voice-mode'), `${name} 缺 npm 入口`)
    assert.ok(md.includes('https://github.com/qishuilalala/dsh-voice-mode/releases'), `${name} 缺 Releases 入口`)
    assert.ok(md.includes('docs/README.md') && md.includes('docs/compat-contract.md'), `${name} 缺文档入口`)
    assert.ok(md.includes('assets/hero-banner.png'), `${name} 缺主视觉`)
    assert.ok(md.includes('plugin/dsh-voice-mode/README.en.md') || md.includes('plugin/dsh-voice-mode/README.md'), `${name} 缺用户文档入口`)
    assert.ok(md.length >= 4000, `${name} 过短，入口/关键词内容可能被再次误删`)
    if (lang === 'English') assert.ok(/Settings\s*(→|>)\s*Voice Mode/i.test(md), `${name} 缺英文设置入口`)
    else assert.ok(/设置.*语音模式/.test(md), `${name} 缺中文设置入口`)
  }
})

t('根 README 保留演示与架构素材（搜索/商店回退也对图片有要求）', () => {
  for (const [name, md] of [['README.md', zhRoot], ['README.en.md', enRoot]]) {
    for (const img of ['plugin/dsh-voice-mode/assets/demo-voice-flow.gif', 'plugin/dsh-voice-mode/assets/architecture.svg']) {
      assert.ok(md.includes(img), `${name} 缺素材引用 ${img}`)
      assert.ok(existsSync(join(repoRoot, img)), `素材不存在：${img}`)
    }
  }
})

t('插件中英 README 保留安装/卸载、架构与素材（npm/商店详情页入口）', () => {
  for (const [name, md] of [['plugin README.md', zhPlugin], ['plugin README.en.md', enPlugin]]) {
    assert.ok(md.includes('architecture.svg'), `${name} 缺架构图`)
    assert.ok(md.includes('demo-voice-flow.gif'), `${name} 缺演示图`)
    assert.ok(md.includes('37'), `${name} 缺 37 项设置说明`)
    assert.ok(/卸载|Uninstall|uninstall/.test(md), `${name} 缺卸载/回滚说明`)
    assert.ok(md.length >= 12000, `${name} 过短，架构/路由/安装章节可能被再次误删`)
  }
})

t('npm 描述中英双语，关键词含中英文检索词且根/插件一致', () => {
  for (const [name, pkg] of [['根 package.json', rootPkg], ['插件 package.json', pluginPkg]]) {
    assert.ok(CJK.test(pkg.description), `${name} description 缺中文`)
    assert.ok(/Full-duplex|DeepSeek Harness|speech-to-text/i.test(pkg.description), `${name} description 缺英文检索词`)
    assert.ok(pkg.description.length <= 255, `${name} description 超过 npm 255 字符上限会被截断`)
    const kws = pkg.keywords
    assert.ok(Array.isArray(kws) && kws.length >= 28, `${name} keywords 少于 28 项`)
    assert.equal(new Set(kws).size, kws.length, `${name} keywords 有重复`)
    for (const k of ['dsh-plugin', 'speech-to-text', 'stt', 'tts', 'barge-in', 'voice', '语音', '字幕', '本地识别']) {
      assert.ok(kws.includes(k), `${name} keywords 缺 ${k}`)
    }
  }
  assert.deepEqual(rootPkg.keywords, pluginPkg.keywords)
  assert.equal(rootPkg.description, pluginPkg.description)
})

t('商店截图声明与中英 locale 元数据完整', () => {
  const shots = readJson(join(pluginRoot, 'screenshots.json'))
  assert.ok(Array.isArray(shots) && shots.length >= 1 && shots.length <= 8)
  for (const s of shots) {
    assert.ok(!s.startsWith('/') && !s.includes('..') && !/\.svg$/i.test(s), `截图不合规：${s}`)
    assert.ok(existsSync(join(pluginRoot, s)), `截图文件不存在：${s}`)
  }
  for (const lang of ['zh', 'en']) {
    const loc = readJson(join(pluginRoot, 'locale', `${lang}.json`))
    assert.ok(loc.meta?.title && loc.meta?.description, `locale/${lang}.json 缺 meta`)
    const detail = lang === 'en' ? 'README.en.md' : 'README.md'
    assert.equal(loc.meta.detail, detail)
    assert.ok(existsSync(join(pluginRoot, detail)))
  }
  assert.ok(existsSync(join(repoRoot, 'docs', 'distribution.md')), '缺分发与可发现性说明')
})

t('dsh-plugin.org 收录声明存在于根与插件中英 README', () => {
  const statement = 'This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.'
  for (const [name, md] of [['README.md', zhRoot], ['README.en.md', enRoot], ['plugin README.md', zhPlugin], ['plugin README.en.md', enPlugin]]) {
    assert.ok(md.includes(statement), `${name} 缺 dsh-plugin.org 必填收录声明`)
  }
})

console.log(`\ndiscovery-metadata：${passed} 项通过`)
