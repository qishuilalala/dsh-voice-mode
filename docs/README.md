# 文档索引

终端用户先读根 [README](../README.md) 或 [插件文档](../plugin/dsh-voice-mode/README.md) / [English](../plugin/dsh-voice-mode/README.en.md)。这里只保留仍在维护的开发与发布资料。

| 文档 | 用途 |
| --- | --- |
| [STATE](rules/STATE.md) | 当前版本、线上运行态、开放风险与下一步 |
| [CONTEXT](../CONTEXT.md) | 开发者心智模型、关键不变量、代码地图 |
| [ADR](adr/README.md) | 仍在约束实现的架构决策（0001–0017） |
| [兼容契约](compat-contract.md) | 已验证 dsh 版本、平台边界与复验方法 |
| [QA](qa/README.md) | 真机最小清单、测试分层、离线门禁 |
| [findings](findings/README.md) | 尚未闭环的重大审查/验证记录 |
| [依赖策略](dependency-policy.md) | 运行时、内联与开发依赖的升级门槛 |
| [术语表](glossary.md) | 声学、识别、打断与播放链路术语 |
| [fixture-recording](fixture-recording.md) | 真机录制与分析开关 |
| [distribution](distribution.md) | 搜索/流量入口：中英 README、npm 关键词、GitHub 元数据、商店截图与外部收录状态 |

历史实施计划、竞品/研究笔记、旧审查台账、历史 CHANGELOG 之外的归档已从当前文档集移除；需要追溯时查 Git 历史（本次整理前的基线：`f5bbde9`）与 `CHANGELOG.md`。发布流程以 [release.sh](../plugin/dsh-voice-mode/scripts/release.sh)、[release.yml](../.github/workflows/release.yml) 和 [CONTRIBUTING](../CONTRIBUTING.md) 为准。
