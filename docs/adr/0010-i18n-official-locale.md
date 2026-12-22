# ADR-0010：国际化绑定官方 locale，host 只发错误码

- 状态：已接受
- 日期：2026-10-02

## 决策

1. 界面语言以 dsh `locale` 服务为准，不读 `navigator.language`；切换语言即时生效（`useLang()`）。
2. 词典在 `src/strings.ts`（zh/en 键一致），`src/i18n.ts` 绑定官方服务；缺语言回落英文。
3. 宿主不发自然语言：返回稳定错误码 `{code,error}`，客户端经 `error-text.ts` 翻译；日志用英文。
4. 给模型的口语化提示词/试听样例按语言各一份；语言随 `/toggle` 传入。
5. 红线测试：`strings-coverage`、`i18n`、`i18n-protocol`（禁止 UI 文件中文硬编码和词典漏键）。

## 后果

新增用户文案必须同步两份词典；默认 Edge 音色仍为中文，不因界面语言擅自更改既有默认。
