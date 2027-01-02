# 2026-12-15 发布面与设置链路对抗性复核

> 基线：`dsh-voice-mode v0.7.54`（tag `v0.7.54`，发布主提交 `315dc66`）；审查后修复提交 `319a858` + `6c7efd5` + `3539cae` + `64d3d45`，并随 **`v0.7.55`** 发布（2026-12-15；发布主提交 `5a3dbdf`，tag `v0.7.55` → `705d5f7`，npm `latest=0.7.55`）。
> 环境：dsh `0.3.0-rc.1`（本机 Web profile）、Node 24.24.0、Chromium 真实页面；未做真机声学验收。
> 2026-12-15 当时结论（后续修复见第二节）：**发布面/设置链路 6 组问题已修并实证；剩余 Important 为反代安全边界与 `/focus` 首次加载竞态，另有 2 项运行时线索待复现。**

## 一、已修并验证

| # | 问题（证据） | 修法 | 验证 |
| --- | --- | --- | --- |
| 1 | **发布门不在正典路径**：`v0.7.54` 的 tag 树内 `lib/client.js` 标签为 `315dc66`、`lib/index.js` 为 `fc99200`；`release.yml` 在 Build 前只跑读取 client 的 `check-build-tag`，新的双产物门禁只在 `ci.yml`（tag push 不触发），故同形态事故可再次被发布 | `check-build-tag` 同时读取两份入库产物并要求标签相等（仍校验祖先 + 标签后 `src/`/`build.mjs` 未变）；`release.yml` 在 Build 前新增 `check:lib-drift` | 新增 `test/check-build-tag.test.mjs` 3 项（含单侧回填事故形态）；`check:build-tag`/`check:lib-drift` 本地 exit 0；推送后 CI 4/4 与 Security Scan 成功 |
| 2 | **「待生效」提示卡在旧值**（实机复现）：把快捷键改到 `Ctrl+Shift+U` 再改回 `Ctrl+Shift+V`，提示仍显示「当前生效 Ctrl+Shift+U」，切换一次分段后才消失；根因是 `EffectivePending` 渲染时直读 `getRuntimeBoot()`，`fetchConfig` 刷新镜像不触发重渲染（源码注释曾登记「留待有证据再动」） | `runtime-boot` 增加 `subscribeRuntimeBoot`；设置卡片改用 `useSyncExternalStore` 订阅；镜像变化即重算 | 实机：改快捷键后待生效条立即清空，恢复后仍为空；`test/runtime-boot.test.mjs` 3 项；另有 `test/effective-pending.test.mjs` 9 项 |
| 3 | **生效时机三方矛盾**：README/英文 README 写 `autoSend`/`mode` 即时生效，设置面板实际要下次进入；快捷键实际保存后即重拉 `/config`，却被列进「下次进入」清单与 ④ 档 | `mode`/`autoSend` 保存成功后统一通知 client 重拉 `/config`（设置卡片与快捷菜单同路径）；从待生效清单移除 4 个已即时字段；同步设置卡说明与中英文 README；设置卡摘要改为不夸大的「改完自动保存」 | 实机：`mode` hold↔toggle、`autoSend` 开关切换后 `/config` 立即变化且待生效条为空；`toolBeep` 仍有待生效提示、关回即清（保留下次进入语义）；相关 4 个测试文件通过 |
| 4 | **缺 Key 常驻提示生命周期**：提示以无定时 `notice` 写入，退出语音模式不清除；关闭朗读后也不清；状态条 `displayText` 中 `notice` 优先于阅读/转写状态，曾把状态条长期占住；文案还把 Edge 云端称为「本地引擎」 | 退出（`bus.exit`）与 SSE `display` 关闭朗读时清除该提示；文案改为「Edge / 本地 VITS / Kokoro」 | 代码路径 + 类型检查/构建；未做无 Key 真机复现（本机有 MiMo 配置级 key） |
| 5 | **配置层密钥被标成「已保存/已配（面板）」并给无效「清除」**（实机确认 `keysFromConfig.mimoApiKey=true` 时 UI 显示「已保存」） | 仅配置层有 key 时显示「已配（配置文件）」且隐藏无效果清除；若用户在本面板刚保存覆盖仍保留清除入口；密钥输入框按字段标签命名，行内说明按钮无障碍名称带字段名 | 实机：MiMo 密钥一栏显示「已配（配置文件）」、清除按钮数量 0；`GET /settings` 同时给出 `keys` 与 `keysFromConfig` 佐证 |
| 6 | **设置卡头部描述被截断**且把生效时机说成「即时」 | 摘要缩短为「本地识别、逐句朗读、开口即可打断；四段设置，改完自动保存。」 | 实机：设置对话框头部完整显示新描述（旧文案在对话框宽度下截断到「显示与交…」） |
| 7 | **测试成本/保真度**：`host-fixes` 两条 sweep 行为用例真实等待 29s+29.2s；`slot-resilience` 把 `shell.overlay` 错当 `single`、延迟声明从未覆盖 | 测试侧仅将 30000ms 的 sweep interval 缩为 100ms（生产代码与其它定时器不变）；slot fake 按 0.3.0 真相改为 `list`，新增「更低 priority 抢占」「晚于 apply 声明」2 个行为用例；增加临时目录兜底清理 | `host-fixes` 单文件 3.73s（21 项全过；移除 finalizing 判据时守卫测试红）；slot-resilience 7 项通过；全量 123 文件通过（129.9s） |
| 8 | **文档/状态漂移**：兼容契约顶部仍写 `0.3.0-rc.1`、32/29；根 README 上界旧；STATE 把发布提交与 tag 指向混写；`check-dsh-version.sh` 留有失效 awk 回退与过期计数 | 顶部矩阵同步 `0.3.0-rc.2` / 11/33/30；新增 `test/compat-contract-doc.test.mjs` 从 `verify-dual.sh` 复算顶部/README/STATE；修正 release 提交/tag 关系；清理本地脚本回退（该脚本不入库） | 新测试 3 项；`check:release-sync`/`check:engines`/`check:root-manifest` 均 exit 0 |

## 二、2027-01-02 复核与修复（随 v0.7.71 发布）

| 项目 | 当前结果 | 验证与边界 |
| --- | --- | --- |
| 同机反代 | 设置、密钥、模型写操作继续检查 socket。宿主或反代必须鉴权，旧宿主须由代理提供鉴权。详见[安全策略](../../SECURITY.md)。 | 可信代理只参与限流，不授予权限。同机进程仍能自报合法 IP。未做生产代理联调。 |
| XFF 分桶 | 八处按来源限流统一使用 `resolveClient`。从可信代理右端跳过可信跳点，首个非可信合法地址分桶，畸形、缺失或全可信回退 socket。 | `host-fixes` 覆盖直连、伪造前缀、可信多跳、映射地址与畸形长值。 |
| 首次加载焦点 | 只在 403 `unknown_session` 时按 400、800、1600、3200 ms 补报。切会话、隐藏、释放或卸载取消旧代请求和等待。 | `mic-gesture` 验证慢恢复、耗尽、A→B→A 与取消。首次加载超大历史会话仍待真机复核。 |
| 流结束 | 自然 EOF、`stop`、`tool-calls`（含收到正常 `finish` 后消费者立即 `break`）才朗读尾句。异常、截断、未知终态、迭代器抛错及消费者提前返回均丢弃残句并回到聆听。 | `focus-switch` 覆盖十一种终态。无 finish 的自然 EOF 无法区分上游静默中断，仍需真实宿主事件复核。 |
| 设置卡 | 首载显示占位，空镜像对应默认选项，高级覆盖项可收起，切预设后恢复自动状态。提示去掉错误方向，帮助按钮与开关点击区域至少 24×24。 | `settings-deep-audit` 挂载组件并验证交互与样式，`i18n-protocol` 和 `strings-coverage` 检查双语。未复测真机触控及浅色主题。 |
| 在线预设 | 保留既有七个 ID 与分预设密钥并新增 `dafeiyu-tts`（[#103](https://github.com/qishuilalala/dsh-voice-mode/pull/103)）。Groq 改为 Orpheus 英文和 WAV，其他受影响预设增加迁移说明。 | 见[迁移说明](../../plugin/dsh-voice-mode/README.md#openai-兼容在线-ttsttsengine-openai)。已核公开目录并用本地 HTTP 模拟合成，未调用付费服务。 |

### 尚待实机复核

- 切会话或隐藏时的慢定稿已有受控时序回归，仍需物理麦克风与真实宿主验证。运行中从 `hold` 切到 `toggle` 的手势也未实测。
- 深色卡片蓝色文字对比度、浅色主题与真机触控仍待复核。旧设置面板截图未重拍。

## 三、2026-12-15 验证记录

- 全量：`npm test` → **123/123 文件通过**（129.9s；`host-fixes` 3.73s）。
- 门禁：`typecheck`、`check:build-tag`、`check:lib-drift`、`check:release-sync`、`check:engines`、`check:root-manifest` 全部 exit 0。
- 发布（v0.7.55）：tag 推送触发 Release 工作流 2m15s 成功（全部门禁 + `pnpm test` + `check:lib-drift` + OIDC publish + Release）；npm `0.7.55` 的 `gitHead=705d5f7`、`_npmUser=GitHub Actions`（OIDC）、tarball sha512 与 `dist.integrity` 一致、23 文件、两份产物 BUILD_TAG 均为 `705d5f7`；CI 4/4 与 Plugin Security Scan success；`gh release view v0.7.55` 正文与 CHANGELOG 0.7.55 段一致。
- 实机（Chromium，1280×720）：待生效提示/快捷键/自动发送/交互模式/工具提示音对照、配置层密钥显示与清除按钮数量、设置卡头部摘要；测试后设置恢复原值（`autoSend=true`、`mode=hold`、`shortcut=Ctrl+Shift+V`、`toolBeep=false`）。
- 未做：真机麦克风/扬声器听感、Electron 桌面实际安装、浅色主题、L4 真实 LLM 闭环、跨平台。
