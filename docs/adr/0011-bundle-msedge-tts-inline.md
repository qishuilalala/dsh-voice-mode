# ADR-0011：msedge-tts 连同依赖内联为 `lib/msedge-tts.cjs`

- 状态：已接受
- 日期：2026-10-02

## 背景

将 `msedge-tts` 作为运行时依赖时，npm 全新安装会因 `preinstall: only-allow pnpm` 失败；dsh ≥0.1.7 的模块解析器也会在 `require("buffer/index")` 上抛错，插件显示 `failed to import`。`link:` 测试无法暴露这些问题。

## 决策

`build.mjs` 用 esbuild 将 `msedge-tts` 及传递依赖打包为 `lib/msedge-tts.cjs`（CJS），host 产物用相对引用；Node 核心模块统一 `node:` 前缀；可选依赖打桩保持 try/catch 降级。`msedge-tts` 移入 devDependencies，32 个内联包许可由 `gen-third-party-notices.mjs` 生成。`test/package-install.test.mjs` 与 `verify-install.sh` 守卫安装形态。

## 后果

pnpm/npm 均可全新安装，dsh 0.1.1+ 已安装形态可加载；包体增加约 0.7MB，升级需重建并更新许可。
