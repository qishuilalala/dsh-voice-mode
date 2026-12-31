#!/usr/bin/env bash
# 发布前必跑：把打包产物当「别人」一样全新安装，防止 `link:` 方式测不到的安装期缺陷
# （2026-10-02 教训：msedge-tts 带 `preinstall: npx only-allow pnpm`，pnpm 11 报 ERR_PNPM_IGNORED_BUILDS、
#  npm 被 only-allow 拒绝——发布包无法安装，而本仓库工作区的 allowBuilds 把它掩盖了）。
#
# 用法：bash scripts/verify-install.sh
# 步骤：npm pack → 在空目录里分别用 pnpm（默认严格 build 脚本策略）与 npm 安装该 tgz → 断言：
#   1) 安装退出码 0；2) 运行时依赖里没有 msedge-tts（应已内联）；3) 入口模块 import 成功；4) locale/icon/许可文件随包。
set -euo pipefail
cd "$(dirname "$0")/.."
WORK="$(mktemp -d "${TMPDIR:-/tmp}/dshvm-install-XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
REG="${REGISTRY:-https://registry.npmjs.org/}"

npm pack --pack-destination "$WORK" --ignore-scripts >/dev/null 2>&1 || npm pack --pack-destination "$WORK" >/dev/null
TGZ="$(ls "$WORK"/dsh-voice-mode-*.tgz | head -1)"
echo "== 打包产物：$(basename "$TGZ")"

check() { # <目录> <安装器名>
  local d="$1" name="$2"
  [ -e "$d/node_modules/msedge-tts" ] && { echo "✗ [$name] 运行时依赖里仍有 msedge-tts（应已内联）"; return 1; }
  for f in lib/index.js lib/index.d.ts lib/msedge-tts.cjs lib/client.js lib/sense-worker.mjs lib/asr-child.mjs scripts/prefetch.mjs scripts/model-tree.mjs locale/en.json locale/zh.json icon.svg THIRD_PARTY_NOTICES.md; do
    [ -f "$d/node_modules/dsh-voice-mode/$f" ] || { echo "✗ [$name] 包内缺 $f"; return 1; }
  done
  # 从已安装插件的实际路径解析依赖，兼容 pnpm 的隔离布局与 npm 的提升布局。
  (cd "$d" && node <<'NODE'
const { createRequire } = require('node:module')
const pkg = require.resolve('dsh-voice-mode/package.json')
const fromPlugin = createRequire(pkg)
const { dependencies } = fromPlugin(pkg)
const version = dependencies['sherpa-onnx-node']
for (const name of ['sherpa-onnx', 'sherpa-onnx-node']) {
  const installed = fromPlugin(name + '/package.json').version
  if (!/^\d+\.\d+\.\d+$/.test(version) || dependencies[name] !== version || installed !== version) {
    throw new Error(name + ' 声明 ' + dependencies[name] + '，实装 ' + installed + '，应精确锁定 ' + version)
  }
}
console.log('  sherpa-onnx / sherpa-onnx-node 实装 ' + version)
NODE
  ) || { echo "✗ [$name] 运行时依赖版本不一致"; return 1; }
  # 入口模块必须能加载；并显式加载内联的 CJS 并取到 MsEdgeTTS（第三方依赖已全部内联，无需额外安装）
  (cd "$d" && node -e "require('./node_modules/dsh-voice-mode/lib/msedge-tts.cjs').MsEdgeTTS || process.exit(4)" && node -e "import('dsh-voice-mode').then(m => { if (!m.apply || !m.Config) process.exit(3) }).catch(e => { console.error(e.message); process.exit(2) })") \
    || { echo "✗ [$name] import('dsh-voice-mode') 失败"; return 1; }
  # B2：打包后的自定义 ASR 子进程入口必须可被 Node 作为 ESM 加载（sherpa-onnx 由安装依赖解析）。
  (cd "$d" && node --input-type=module -e "import { pathToFileURL } from 'node:url'; await import(pathToFileURL(process.argv[1]).href)" "$d/node_modules/dsh-voice-mode/lib/asr-child.mjs") \
    || { echo "✗ [$name] lib/asr-child.mjs 加载失败"; return 1; }
  echo "✓ [$name] 安装 + 入口加载 + 随包文件 OK"
}

fail=0
NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 22 ]; then
  # pnpm 11 自身要求 Node ≥22（低版本直接拒绝启动）；pnpm 安装路径由 Node ≥22 的运行覆盖，此处只验 npm + 入口可加载
  echo "== pnpm：跳过（Node $NODE_MAJOR < 22，pnpm 11 不支持；由 Node ≥22 的运行覆盖）"
  installers=npm
else
installers='pnpm + npm'
echo "== pnpm（严格 build 脚本策略，最贴近 dsh 插件管理器）"
mkdir -p "$WORK/pnpm" && (cd "$WORK/pnpm" && echo '{"name":"t","private":true}' > package.json && pnpm add "$TGZ" --registry "$REG" >"$WORK/pnpm.log" 2>&1) \
  && check "$WORK/pnpm" pnpm || { echo "✗ [pnpm] 安装失败："; tail -8 "$WORK/pnpm.log" 2>/dev/null; fail=1; }
fi
echo "== npm"
mkdir -p "$WORK/npm" && (cd "$WORK/npm" && echo '{"name":"t","private":true}' > package.json && npm install "$TGZ" --registry "$REG" --no-audit --no-fund >"$WORK/npm.log" 2>&1) \
  && check "$WORK/npm" npm || { echo "✗ [npm] 安装失败："; tail -8 "$WORK/npm.log" 2>/dev/null; fail=1; }
[ "$fail" -eq 0 ] && echo "✓✓ 全新安装验证通过（${installers}）" || { echo "✗✗ 全新安装验证失败"; exit 1; }
