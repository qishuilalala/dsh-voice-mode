# 安全策略 / Security Policy

## 支持的版本 / Supported versions

仅最新发布版本接受安全修复。**0.7.23 及更早版本**存在已知的安装/加载或上游默认语音握手退役缺陷（见 `CHANGELOG.md` 0.7.18 与 0.7.24），已在 npm 标记为 deprecated，请升级到最新版本。
Only the latest release receives security fixes. Versions **0.7.23 and earlier** have known install/load or retired upstream Edge TTS handshake defects (see `CHANGELOG.md` 0.7.18 and 0.7.24) and are deprecated on npm — please upgrade.

## 报告漏洞 / Reporting a vulnerability

请**不要**在公开 issue 里披露漏洞细节。请使用 GitHub 的私密漏洞报告：仓库 **Security → Report a vulnerability**（已启用）。我们会尽快确认并给出处理方案；修复发布后会在 `CHANGELOG.md` 中说明。
Please do **not** disclose vulnerability details in a public issue. Use GitHub's private vulnerability reporting: **Security → Report a vulnerability** on this repository (enabled). We will acknowledge it and respond with a plan; fixes are noted in `CHANGELOG.md` once released.

## 范围与威胁模型 / Scope

插件的 HTTP 面（`/voice-mode/*`）遵循宿主安全模型：默认仅回环访问（显式开放 LAN 时需部署侧鉴权；设置与密钥写入要求来源地址为回环）、同源与跨站请求头校验、请求体大小上限、按端点限流及会话存在性校验；在线 TTS 密钥仅以权限 0600 保存在宿主侧覆盖层文件，读取接口永不回传明文，远程合成请求禁用跨源重定向并拒绝内嵌凭据的地址；模型下载限制目标主机，主要模型文件按固定 SHA256 校验，辅助目录文件使用文件清单与本地存在性检查。权限与数据流的完整披露见 [中文使用说明](plugin/dsh-voice-mode/README.md) 的「权限、隐私与安全边界」。

**反代部署边界**　同机反代连接插件时，远端请求也可能显示为回环。开放访问前必须由宿主或反代鉴权，旧宿主无鉴权时须在反代强制登录，并阻止绕过代理直连。设置、密钥和模型写入仍按 socket 来源判断。可信代理名单只影响限流，不授予写权限。

限流默认信任 `127.0.0.1`、`::1` 和 `::ffff:127.0.0.1`。可在宿主环境用 `DSHVM_TRUSTED_PROXIES=192.0.2.10,2001:db8::10` 追加实际代理 IP（逗号分隔，不支持网段）。入口代理须覆盖客户端提供的 `X-Forwarded-For` 或在右端追加真实对端 IP，每一跳都须遵守。插件仅在直连方可信时从右向左跳过可信代理，取首个合法的非可信 IP。先遇到畸形或空条目、全链可信、缺头或直连方不可信时按 socket 分桶。能直接访问回环的进程仍能自报合法 IP，限流不能替代鉴权。

The plugin's HTTP surface (`/voice-mode/*`) follows the host security model: loopback by default (explicit LAN exposure requires deployment authentication; settings and secret writes require a loopback source address), same-origin and cross-site fetch checks, body-size caps, per-endpoint rate limiting, and session existence checks; online TTS API keys are stored host-side only with 0600 permissions and never returned in plaintext, and remote synthesis requests disallow redirects and reject embedded URL credentials; model downloads restrict destination hosts, with pinned SHA256 digests for primary model files and manifest/presence checks for auxiliary directories. See "Permissions, Privacy & Security" in [English Documentation](plugin/dsh-voice-mode/README.en.md) for the full disclosure.

**Reverse proxies**  A same-host proxy can make remote requests appear local. Require authentication at the host or proxy before exposing it. Enforce proxy authentication for older hosts without it and block direct access around the proxy. Settings, secret and model writes still check the socket peer. Trusting a proxy only changes rate limiting.

The default trusted peers are `127.0.0.1`, `::1` and `::ffff:127.0.0.1`. To add actual proxy IPs, set a comma-separated list on the host, e.g. `DSHVM_TRUSTED_PROXIES=192.0.2.10,2001:db8::10` (no CIDRs). Each proxy must overwrite `X-Forwarded-For` with its peer IP or append that IP on the right. Only a trusted socket peer enables right-to-left parsing. The first valid untrusted IP determines the bucket. An invalid or empty entry encountered first, an all-trusted chain, a missing header or an untrusted peer falls back to the socket. Local processes can still supply arbitrary valid IPs. Rate limiting cannot authenticate users.

## 遥测与启动外联 / Telemetry & Startup Network

**零遥测**：插件不收集使用统计、崩溃上报或行为埋点；**启动不发起任何网络请求**。网络访问仅发生在你显式触发且配置了对应引擎/端点时（在线 TTS、云端 ASR、BYOK LLM、模型下载），完整数据流见插件 README 的「权限、隐私与安全边界」。
**Zero telemetry**: the plugin collects no usage statistics, crash reports, or analytics, and makes **no network requests at startup**. Network access happens only when you explicitly trigger a configured engine or endpoint (online TTS, cloud ASR, BYOK LLM, model downloads); see "Permissions, Privacy & Security" in the plugin README for the full data flow.

## 历史扫描命中与处置（HOL Plugin Scanner）

本仓库已接入 [HOL Plugin Scanner](https://github.com/hashgraph-online/hol-guard) 的持续扫描（`.github/workflows/hol-scanner.yml`，按上游指南 SHA 钉住）。以下是 0.7.33 治理前的三类历史命中，保留成因便于复核。0.7.33 已通过文案键名调整、公开协议令牌的等值拆分及测试沙箱迁移消除这些命中；以下原始写法不代表当前源码。

1. **`HARDCODED_SECRET` — 客户端构建产物**
   命中的字符串是 UI 文案的 **Unicode 转义**：`configUnavailable: "\u914D\u7F6E\u6682\u4E0D\u53EF\u7528"`（即「配置暂不可用」）。去掉转义后形如 `914D7F6E66824E0D53EF7528`，被密钥检测规则当作十六进制串。源码中所有界面文案一律用 `\uXXXX` 转义（仓库自带的 AST 守卫 `test/strings-coverage.test.mjs` 禁止在 UI 源码里直接写中文字面量），该字符串与任何凭据无关；0.7.33 已调整撞型的字典键名，使同款扫描器不再命中。

2. **`HARDCODED_SECRET` — Edge TTS 内联产物**
   命中的是 `MsEdgeTTS.TRUSTED_CLIENT_TOKEN`（`"6A5AA1D4EAFF4E9FB37E23D68491D6F4"`）。该值是 **Edge 朗读协议规定的固定客户端令牌**，在上游 `msedge-tts` 包的公开源码中同样以明文声明（其 `dist/MsEdgeTTS.js`），不是本仓库的密钥，也不授予任何权限；本仓库只是按 MIT 许可内联该第三方包。

3. **`DANGEROUS_DYNAMIC_EXECUTION` — `plugin/dsh-voice-mode/test/*.test.mjs`（5 处）**
   治理前命中的 `new Function(...)` 全部位于**测试文件**：这类合同级测试会把源码中的一段代码块抽出来、在注入桩依赖后执行，用以断言「接线是否完整」（例如 `steer-submit-behavior.test.mjs` 断言提交分支的兜底腿与写回分流腿）。**生产代码 `plugin/dsh-voice-mode/src/` 中 `eval` 与 `new Function` 零命中**（可用 `grep -rnE "\beval\(|new Function\(" src/` 复核），因此不存在对不可信输入的动态执行。

这些历史命中已在 0.7.33 中通过等价改写消除，本地同款扫描器复测为 100 分、0 命中。扫描结果只反映特定规则与扫描时点，不能替代安全审查，也不构成无漏洞保证。
