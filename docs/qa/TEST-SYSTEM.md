# 测试体系（简要）

| 层 | 脚本 | 说明 |
| --- | --- | --- |
| 单测/行为 | `pnpm run build && pnpm test`（全部测试脚本，`scripts/test-files.txt`：126 个 `*.test.mjs` + 1 个集成脚本 `test/verify-client.mjs`） | 覆盖设置、ASR、TTS、打断、安全与客户端 DOM 行为；源码直引 TypeScript，需 Node ≥22.18；干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`，否则 `package-install` 守卫按设计报错；运行器校验清单覆盖全部 `test/*.test.mjs` |
| 真实输入层 | `bash scripts/check-host-input.sh` | 真实 DSH 输入控制器与 Lexical，单独运行，已纳入 CI |
| 类型 | `pnpm run typecheck` | host/client 双端；多版本见下 |
| 兼容 L1/L2 | `scripts/check-anchors.mjs`、`scripts/typecheck-dual.sh` | 注入锚点存在性 + 指定 dsh 版本 host/client 类型 |
| 冒烟 L3 | `scripts/smoke-runtime.sh` | 宿主启动、端点、麦克风/设置界面、console |
| 真流程 L4 | `scripts/full-e2e.sh` | 真 LLM + SSE 音频帧；需要凭据与内存 |
| 安装形态 | `scripts/verify-install.sh` | pnpm 严格策略 + npm 全新安装打包产物并 import |

- 兼容矩阵和逐版本命令见 [兼容契约](../compat-contract.md)；`verify-dual.sh` 是版本集合真源。
- 真实模型合成→识别闭环：`node test/offline-gates.mjs`（可加 `--write-doc` 刷新 [offline-gates.md](offline-gates.md)）。
- 真机/听感检查见 [must-verify-manually.md](must-verify-manually.md)。
- CI 还运行 `check:engines`、`check:release-sync`、notices 与 root manifest 校验；构建产物与源码分提交，源码改动后须重建 `lib/`。

## 复核语音输入与提交

在插件目录安装锁定依赖后运行下列命令。第一项只用模拟时钟和设备，第二项从 npm 安装锁定版本的 DSH 输入层到临时目录，运行结束自动清理。

```bash
node --test test/voice-writeback.test.mjs test/tab-switch-finalize.test.mjs
bash scripts/check-host-input.sh
```

输入层检查使用 DSH `0.4.0-rc.1` 的 `SessionInputShell`、引用序列化和 Lexical `0.49.0`，覆盖仅引用、仅附件、二者并存、立即提交及改稿取消。渲染组件、录音和提交接收端使用替身。失败时分别查看编辑器结构、草稿修订号、提交正文和附件 ID，不能只比对字幕。已有完整测试依赖时可直接运行 `node test/host-input.mjs <临时项目根目录>`。

主测试清单共 127 个文件（126 个 `*.test.mjs` + `verify-client.mjs`）。真实云端模型闭环 `test/l4-real-llm.mjs` 不在默认清单内，只能通过 `pnpm run verify:l4` 显式运行（可能产生付费调用）；缺凭据时它打印 SKIP 并以 0 退出，不得把 SKIP 当作通过。宿主冒烟需要 Playwright 和浏览器，可用 `PLAYWRIGHT_CHROMIUM` 指定可执行文件。可选 `DSHVM_VOICE_CHAIN=1` 使用合成语音和浏览器模拟麦克风，`DSHVM_TTS_SMOKE=1` 检查切换前后配置及两种本地引擎的波形。预先准备好缓存以避免首次下载。桌面外壳检查另需 Electron 和 xvfb-run。
