#!/usr/bin/env bash
# 多版本双类型检查（防回归 I-1）。
# 对收敛集各版本的 @deepseek-ai 类型各跑 host/client tsc，确保 voice-mode
# 源码在旧版与新版的类型面上都能通过——防止未来改动误用某版本独有 API 而静默破坏兼容。
#
# 用法：bash scripts/typecheck-dual.sh [版本线...]
#   默认读取 verify-dual.sh --list；显式参数可手工复验任意已登记历史版本。
#
# 原理：client.tsx/settings-form.tsx 不 import dsh-client 类型（走 ctx 运行时服务），
# 仅 host 侧 index.ts 依赖 5 个类型包（cordis + dsh-host-webserver/llm/settings/system-prompt）。
# 本脚本临时把 devDependencies 切到目标版本线，跑 tsc，最后恢复。
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -eq 0 ]; then
  VERSIONS=($(bash scripts/verify-dual.sh --list))
else
  VERSIONS=("$@")
fi

# 版本线 → cordis 版本
#   依据：dsh-host-webserver peerDependencies（npm view 实证）：
#     - 0.1.1-rc.2 → ^4.0.1
#     - 0.1.2-rc.1 / 0.1.3-* / 0.1.5-* / 0.1.6-* 起的 0.1.5+ 子包 → ^4.0.2
#     - 0.1.7-alpha.1 → ^4.0.3；0.1.7-alpha.2 → ~4.0.4（已发布最高 4.0.4，2026-09-23 实证）
#     - 0.1.7-rc.2 / 0.2.0-rc.1 / 0.2.0-rc.2 → ~4.0.4（npm view 实证）
#   未知版本不再静默回退 4.0.1：原实现在 dsh 上新版本线时，会用错 cordis 类型面
#   静默通过 typecheck，违背仓库兼容纪律。改为：未列入映射表时显式报错，
#   让维护者核对 `npm view @deepseek-ai/dsh-host-webserver@<v> peerDependencies` 后补表。
cordis_ver_for() {
  case "$1" in
    0.1.0-*|0.1.1-*) echo 4.0.1 ;;
    0.0.1-*) echo 4.0.1-rc.4 ;;
    0.1.2-*|0.1.3-*|0.1.4-*|0.1.5-*|0.1.6-*) echo 4.0.2 ;;
    0.1.7-*) echo 4.0.4 ;;
    0.2.0-*) echo 4.0.4 ;;
    0.2.1-alpha.3) echo 4.0.5-alpha.2 ;;   # peer ~4.0.5-alpha.2（npm view 实证，2026-10-15）
    0.2.1-alpha.4|0.2.1-alpha.5) echo 4.0.5-alpha.2 ;;   # peer ~4.0.5-alpha.2（npm view 实证，2026-10-19）
    0.2.1-rc.2|0.2.1-rc.3|0.2.1-rc.4|0.2.1-rc.5) echo 4.0.5 ;;   # peer ~4.0.5 稳定版（npm view 实证，2026-10-19 / 2026-10-26 / 2026-10-28 / 2026-10-30）
    0.2.1-alpha.1|0.2.1-alpha.2) echo 4.0.5-alpha.1 ;;
    0.2.2-alpha.2) echo 4.0.6-alpha.1 ;;   # peer ~4.0.6-alpha.1（npm view 实证，2026-10-28）
    0.2.2-alpha.3) echo 4.0.6-alpha.2 ;;   # peer ~4.0.6-alpha.2（npm view 实证，2026-11-04）
    0.2.2-rc.1|0.2.2-rc.2|0.2.2-rc.3|0.2.2-rc.4|0.2.2-rc.5) echo 4.1.0 ;;   # peer ~4.1.0（npm view 实证，2026-11-05 / 2026-11-12 / 2026-11-14 / 2026-11-18 / 2026-11-19；0.2.2-rc 线切 cordis 4.1 稳定档）
    0.2.3-alpha.2) echo 4.2.0-alpha.1 ;;   # peer ~4.2.0-alpha.1（npm view 实证，2026-11-23）
    0.2.3-alpha.3) echo 4.2.0-alpha.2 ;;   # peer ~4.2.0-alpha.2（npm view 实证，2026-11-28；cordis 小版本上调，保留旧映射）
    0.2.3-alpha.4) echo 4.2.0-alpha.3 ;;   # peer ~4.2.0-alpha.3（npm view 实证，2026-12-05；cordis 小版本上调，保留旧映射）
    0.3.0-alpha.1) echo 4.2.0-alpha.4 ;;   # peer ~4.2.0-alpha.4（npm view 实证，2026-12-11；0.3 线首版，需 Node ^24.22.3）
    0.3.0-rc.1) echo 4.2.0 ;;   # peer ~4.2.0（npm view 实证，2026-12-12；0.3 线 rc，cordis 转入稳定版）
    0.3.0-rc.2) echo 4.2.0 ;;   # peer ~4.2.0（npm view 实证，2026-12-14；0.3 线 rc 续版，cordis 稳定档不变）
    0.3.0-rc.3) echo 4.2.1 ;;   # peer ~4.2.1（npm view 实证，2026-12-16；0.3 线 rc 续版，cordis 补丁上调）
    0.3.0-rc.4) echo 4.2.1 ;;   # peer ~4.2.1（npm view 实证，2026-12-18；0.3 线 rc 续版，cordis 档位不变）
    0.3.0-rc.5) echo 4.2.1 ;;   # peer ~4.2.1（npm view 实证，2026-12-24；0.3 线 rc 续版，cordis 档位不变）
    0.4.0-alpha.1) echo 4.2.2-alpha.3 ;;   # peer ~4.2.2-alpha.3（npm view 实证，2026-12-24；0.4 线首版）
    0.4.0-alpha.3) echo 4.2.2-alpha.4 ;;   # peer ~4.2.2-alpha.4（npm view 实证，2026-12-27；0.4 线 alpha 续版）
    0.4.0-rc.1) echo 4.3.0 ;;   # peer ~4.3.0（npm view 实证，2026-12-27；0.4 线首个 rc）
    0.4.0-rc.2) echo 4.3.0 ;;   # peer ~4.3.0（npm view 实证，2026-12-30；0.4 线 rc 续版）
    0.4.1-alpha.1) echo 4.3.1-alpha.1 ;;   # peer ~4.3.1-alpha.1（npm view 实证，2026-12-30；0.4.1 线首版）
    0.4.1-alpha.2) echo 4.3.1-alpha.3 ;;   # peer ~4.3.1-alpha.3（npm view 实证，2027-01-01；0.4.1 线续版）
    *)
      echo "✗ cordis_ver_for: 未列出 dsh 版本线 '$1' 的 cordis 映射" >&2
      echo "  请核对 \`npm view @deepseek-ai/dsh-host-webserver@$1 peerDependencies\` 并在 cordis_ver_for() 里补表。" >&2
      return 1
      ;;
  esac
}

DEVPKGS=(dsh-host-webserver dsh-llm dsh-settings dsh-system-prompt)

cp package.json package.json.dual-bak
cp pnpm-lock.yaml pnpm-lock.yaml.dual-bak
# pnpm add 会把新版本追加进 pnpm-workspace.yaml 的 minimumReleaseAgeExclude——同样要还原，否则每跑一次就污染工作区
cp pnpm-workspace.yaml pnpm-workspace.yaml.dual-bak
restore() {
  mv package.json.dual-bak package.json
  mv pnpm-lock.yaml.dual-bak pnpm-lock.yaml
  mv pnpm-workspace.yaml.dual-bak pnpm-workspace.yaml
  pnpm install --no-frozen-lockfile >/dev/null 2>&1 || true
}
trap restore EXIT

overall=0
for v in "${VERSIONS[@]}"; do
  # cordis_ver_for 失败 → 未知版本线：trap 会还原 package.json/pnpm-lock.yaml，
  # 直接整体退出（不要 continue 把后面的版本线当成"已通过"跑了，掩盖缺陷）
  cordis_ver="$(cordis_ver_for "$v")" || exit 1
  echo "======================================================"
  echo "=== typecheck against @deepseek-ai/dsh-* @ $v (cordis $cordis_ver) ==="
  echo "======================================================"

  # 一次 add 齐 5 个类型包（pnpm add 会写 package.json + lockfile，退出时 restore 兜底）
  args=()
  for p in "${DEVPKGS[@]}"; do args+=("@deepseek-ai/$p@$v"); done
  args+=("@deepseek-ai/cordis@$cordis_ver")
  pnpm add -D "${args[@]}" >/dev/null 2>&1 || {
    echo "✗ pnpm add 失败 @ $v"; overall=1; continue
  }

  echo "--- host tsconfig.json ---"
  node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit && echo "  ✓ host ok" || { echo "  ✗ host FAIL"; overall=1; }

  echo "--- client tsconfig.client.json ---"
  node node_modules/typescript/bin/tsc -p tsconfig.client.json --noEmit && echo "  ✓ client ok" || { echo "  ✗ client FAIL"; overall=1; }
done

if [ "$overall" -ne 0 ]; then
  echo "✗ 双版本 typecheck 有失败项"
  exit 1
fi
echo "✓ 双版本 typecheck 全部通过"
