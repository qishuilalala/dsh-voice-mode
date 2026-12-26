# 测试体系（简要）

| 层 | 脚本 | 说明 |
| --- | --- | --- |
| 单测/行为 | `pnpm run build && pnpm test`（全部测试脚本，`scripts/test-files.txt`：124 个 `*.test.mjs` + 2 个集成脚本） | 覆盖设置、ASR、TTS、打断、安全与客户端 DOM 行为；源码直引 TypeScript，需 Node ≥22.18；干净 checkout 须先 build 生成 `lib/.msedge-tts.meta.json`，否则 `package-install` 守卫按设计报错 |
| 类型 | `pnpm run typecheck` | host/client 双端；多版本见下 |
| 兼容 L1/L2 | `scripts/check-anchors.mjs`、`scripts/typecheck-dual.sh` | 注入锚点存在性 + 指定 dsh 版本 host/client 类型 |
| 冒烟 L3 | `scripts/smoke-runtime.sh` | 宿主启动、端点、麦克风/设置界面、console |
| 真流程 L4 | `scripts/full-e2e.sh` | 真 LLM + SSE 音频帧；需要凭据与内存 |
| 安装形态 | `scripts/verify-install.sh` | pnpm 严格策略 + npm 全新安装打包产物并 import |

- 兼容矩阵和逐版本命令见 [兼容契约](../compat-contract.md)；`verify-dual.sh` 是版本集合真源。
- 真实模型合成→识别闭环：`node test/offline-gates.mjs`（可加 `--write-doc` 刷新 [offline-gates.md](offline-gates.md)）。
- 真机/听感检查见 [must-verify-manually.md](must-verify-manually.md)。
- CI 还运行 `check:engines`、`check:release-sync`、notices 与 root manifest 校验；构建产物与源码分提交，源码改动后须重建 `lib/`。
