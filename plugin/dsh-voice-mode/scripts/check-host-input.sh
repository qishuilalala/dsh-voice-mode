#!/usr/bin/env bash
# 独立安装宿主输入层，避免改变插件运行依赖或污染类型矩阵。
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d "${TMPDIR:-/tmp}/dshvm-input-XXXXXX")"
trap 'rm -rf "$work"' EXIT
npm install --prefix "$work" --ignore-scripts --no-audit --no-fund --legacy-peer-deps --no-save \
  lexical@0.49.0 @lexical/{plain-text,history,utils,text}@0.49.0 \
  @deepseek-ai/{dsh-client-store,dsh-client-ui-conversation,dsh-client-ui-primitives}@0.4.0-rc.1 \
  zod@4.6.6 react@19.3.1 clsx@2.1.1 immer@11.2.26 zustand@5.1.1
node test/host-input.mjs "$work"
