<p align="center">
  <img src="assets/hero-logo.png" width="120" alt="dsh-voice-mode">
</p>

<h1 align="center">dsh-voice-mode</h1>

<p align="center">DeepSeek Harness 全双工语音对话插件 —— 边说边出字 · 按句朗读 · 发声打断</p>

<p align="center"><b>中文</b> · <a href="plugin/dsh-voice-mode/README.en.md">English</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square&color=blue" alt="License: MIT"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/releases"><img src="https://img.shields.io/github/v/release/qishuilalala/dsh-voice-mode?style=flat-square&color=brightgreen&include_prereleases" alt="Latest release"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml"><img src="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main" alt="Plugin Security Scan"></a>
  <a href="https://www.npmjs.com/package/dsh-voice-mode"><img src="https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=orange" alt="npm version"></a>
  <a href="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml"><img src="https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
</p>

![dsh-voice-mode 全双工语音对话](assets/hero-banner.png)

在 DeepSeek Harness 会话内提供本地流式语音输入、草稿回填、按句朗读、实时字幕与发声打断。语音识别在宿主端本地运行；默认朗读使用微软 Edge 在线服务，也可选用本地离线的 VITS / Kokoro、OpenAI 兼容接口或小米 MiMo。

## 当前状态

- **已发布版本**：`v0.7.57`（2026-12-22）修正英文流式识别（Issue #88）：英文模型下载中/失败不阻塞旧中文识别，新 recognizer 创建失败保留旧模型，英文短唤醒词不再误唤醒，英文 `okay`/`right` 让位与连词端点仅在 English 下生效；设置改名为「流式识别语言」。历史版本见 [CHANGELOG](CHANGELOG.md)。
- **宿主兼容**：已验证 `dsh 0.1.1-rc.2` 至 `0.3.0-rc.4`（矩阵 11/35/32）；范围、平台差异和复验命令见[兼容契约](docs/compat-contract.md)。
- **未发布改动**：当前工作区为文档与工程流程精简；记录在 [`[Unreleased]`](CHANGELOG.md#unreleased)，尚未发版。
- **验证边界**：CI 与真实模型测试不能替代真实麦克风、口音和回声环境验收；当前仍待复核的项目见 [STATE](docs/rules/STATE.md)。兼容范围声明为 `>=0.1.1-rc.2 <0.4.0-0`。

## 核心能力

- **语音输入**：本地流式识别 + SenseVoice 定稿，边说边出字；流式识别语言可选中文（默认）或 English，默认停顿约 1.5 秒断句、再静音约 1.2 秒自动发送。
- **朗读与字幕**：回复生成时按句朗读，配 4 档字号、3 档宽度字幕；跳过代码块。
- **自然打断**：开口或按键打断；短应答词（“嗯 / 对”，English 下 `okay` / `right`）可短暂让位；打断前的语音可自动抢救。
- **三种交互模式**：持续聆听、按住说话、说完就关；支持全局快捷键、输入框内切换快捷键与快捷菜单。
- **朗读引擎**：Edge（默认）、本地 VITS / Kokoro、OpenAI 兼容接口（含内置预设）与小米 MiMo；远程失败可回退本地。

## 快速开始

```sh
dsh plugin --profile web add dsh-voice-mode
# 按实际 profile 名称替换 web；安装或升级后需重启宿主进程
```

首次识别时下载本地中文流式模型（约 160MB）；主要说英语时，在设置「高级 → 识别与口语」把「流式识别语言」设为 English，首次英文识别会下载约 71MB 的 Kroko 模型；SenseVoice 定稿模型可选（约 228MB）。模型支持断点续传，中国大陆网络可将模型镜像设为 `https://hf-mirror.com`。

设置入口：**设置（Settings）→ 语音模式（Voice Mode）**。完整快捷键、37 项设置、在线 TTS 配置、模型与权限说明见[插件中文文档](plugin/dsh-voice-mode/README.md) / [English Documentation](plugin/dsh-voice-mode/README.en.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [插件说明（中文）](plugin/dsh-voice-mode/README.md) / [English](plugin/dsh-voice-mode/README.en.md) | 安装、快捷键、37 项设置、TTS 配置、权限、故障排查 |
| [文档索引](docs/README.md) | 架构决策、兼容契约、维护状态与验收清单 |
| [CHANGELOG](CHANGELOG.md) | 各版本变更 |
| [CONTRIBUTING](CONTRIBUTING.md) | 开发、测试与发布 |
| [SECURITY](SECURITY.md) | 安全策略与私密漏洞报告 |

## 贡献与许可

提交 Issue 或 PR 前请阅读 [CONTRIBUTING](CONTRIBUTING.md)；架构与开发不变量见 [CONTEXT](CONTEXT.md)，决策记录见 [docs/adr](docs/adr/README.md)。项目使用 [MIT License](LICENSE)；第三方声明见 [THIRD_PARTY_NOTICES](plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md)，本地模型许可与署名见 [NOTICE](plugin/dsh-voice-mode/NOTICE)。

早期基础实现派生自 [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice)（MIT）；感谢 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)、[msedge-tts](https://github.com/Migushthe2nd/MsEdgeTTS)、社区贡献者及 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 收录。
