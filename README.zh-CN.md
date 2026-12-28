# 小步陪玩（Xiaobu Game Buddy）`v2.1.0`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-brightgreen.svg)](CHANGELOG.md)

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-TW.md">繁體中文</a> | <strong>简体中文</strong> | <a href="README.ja.md">日本語</a> | <a href="README.ko.md">한국어</a>
</p>

**完全免费、无需 API Key、五语自动跟随的 Meta Muse 手机版 AI 游戏与生活语音陪伴伙伴。**

---

## 30 秒快速安装

1. 在手机（Android 或 iOS）打开 **Meta Muse**。
2. 复制 [`MUSE-ONE-PASTE-PROMPT.md`](MUSE-ONE-PASTE-PROMPT.md) 里的指令，发给你的 Meta Muse 助手。
3. 等 Space 建好后打开 **小步陪玩** 即可。不需要 API Key、不需要电脑服务器，也没有月费。

> **已经安装过旧版？** 打开 **设置 → 陪玩 → ⬆️ 检查更新与一键升级**，点 **一键复制原地升级指令**，再粘贴回 Muse 聊天发送。角色卡、头像和表情图都会保留。

---

## `v2.1.0` 更新重点

- **⬆️ 半自动一键升级**：轻量检查 GitHub Releases（4 秒超时；若被 WebView 拦截或处于离线则静默降级），并提供五语一键复制原地升级指令。
- **✨ 10 秒零权限体验**：第一次打开时，不必先授权摄像头或麦克风，就能看到角色回应。
- **🔗 角色卡精简分享码（`XBC1:...`）**：把性格与语音设置编成短文本码，方便贴到 X、Discord、Reddit。不含图片和个人信息。4 张内置模板已支持五语。
- **🔒 表情角色锁定**：状态徽章显示锁定方式（原图编辑或视觉规格书），并提供 **用当前主图一键重刷全部表情** 与 **清除规格缓存重抽**。
- **🧠 轻量本地记忆**：可选择记住当前游戏名称与简短重点，有字数上限，并可一键清除。
- **🔊 语音语言联动与省电**：角色卡没有手动锁定声线时，切换界面语言会自动挑选对应的本地语音。自动陪看超过 15 分钟会放慢检测，重复点击也不会重复发送。
- **🛡️ 自动化隐私防线**：`bun test` 会扫描整个仓库，确认没有个人邮箱、设备序列号、本机路径或密钥样式。

---

## 核心功能

| 功能 | 说明 |
| --- | --- |
| **五语自动跟随** | `繁體中文` / `简体中文` / `English` / `日本語` / `한국어`。读取 `navigator.languages`，主界面与抽屉会立即切换。 |
| **三种陪伴场景** | 🎮 **游戏陪伴**（后置摄像头看画面，含 5 种游戏节奏）· 💬 **日常闲聊**（不开摄像头，文字或语音快速对话）· ☕ **生活协助**（主动要求才看画面，可选 25／45 分钟专注提醒）。 |
| **角色卡与 AI 头像** | 最多 20 张角色卡、用 Muse Space 原生绘图存进 `blobs`、5 种心情表情并锁定原角色，以及 `XBC1:` 分享码。 |
| **单手操作界面** | 拇指好按的极简布局、点一下打断播报、免手按模式。 |
| **本地优先的隐私** | 角色卡、图片与记忆留在设备与你自己的 Meta Muse Space。没有分析追踪。 |

---

## 系统架构

```text
┌────────────────────────────────────────────────────────────────┐
│  Mobile Meta Muse Space (Android / iOS WebView)                │
│                                                                │
│  ┌──────────────────────┐   ┌───────────────────────────────┐  │
│  │ Client (React + TS)  │   │ Local Storage (100% On-Device)│  │
│  │ - 5-Lang i18n HUD    │◄─►│ - localStorage (cards/memory) │  │
│  │ - Grayscale Gate     │   │ - IndexedDB (uploaded images) │  │
│  │ - Web Speech TTS     │   │ - Zero external telemetry     │  │
│  │ - XBC1 Share Codes   │   └───────────────────────────────┘  │
│  └──────────┬───────────┘                                      │
│             │ Same-Origin Space Actions                        │
│  ┌──────────▼───────────┐   ┌───────────────────────────────┐  │
│  │ Server Actions (TS)  │◄─►│ Meta Muse Native Runtime      │  │
│  │ - sendBuddyTurn      │   │ - Multimodal Vision / LLM     │  │
│  │ - generate_avatar    │   │ - Native Image Gen → blobs    │  │
│  │ - Visual Spec Cache  │   │ - Zero API Key Needed         │  │
│  └──────────────────────┘   └───────────────────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

---

## 隐私承诺

- 不需要、也不会存储任何 API Key。
- 不发送遥测、分析或崩溃报告。
- 角色卡、偏好与轻量记忆存在设备的 `localStorage` / `IndexedDB`；生成的图片存在你自己的 Space `blobs`。
- 可选的更新检查只会只读查询 GitHub 公开 Releases API，不发送用户数据；被拦截时会静默跳过。
- 分享码只包含文本设置（名称、性格、招呼语、视觉提示词、语速与音调），不含图片、设备声线 ID 或个人信息。
- 安全政策见 [`SECURITY.md`](SECURITY.md)。

---

## 常见问题

- **需要 OpenAI、Gemini 或 ElevenLabs 的 API Key 吗？**  
  不需要。它使用 Meta Muse Space 的原生能力，以及设备内置的语音合成。
- **我的数据存在哪里？**  
  存在你的设备（`localStorage` / `IndexedDB`）与你私人的 Meta Muse Space `blobs`。本项目不会把数据上传到第三方服务器。
- **升级会删掉角色卡或头像吗？**  
  使用 **设置 → 陪玩** 里的 **一键复制原地升级指令** 就不会。指令会要求 Muse 助手原地更新已有 Space，并保留 `xiaobu-buddy-cards-v1`、IndexedDB 图片与 `blobs`。
- **反馈问题时怎样避免贴出私人内容？**  
  打开 **更多 → 高级诊断 → 复制去标识化诊断报告**，贴到 [GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues)。报告不含对话内容、角色名称、网址或个人信息。

---

## 延伸阅读

- [使用示例](docs/USAGE-EXAMPLES.md)（英文）：游戏陪玩、日常聊天、生活助手、角色分享码、升级与问题反馈。
- [架构图（Mermaid）](docs/ARCHITECTURE.md)（英文）：组件、自动观看闸门与一次对话的流程。
- [手机真机测试：约 3 分钟](VERIFY-CHECKLIST.md)

## 小步造物的其他免费资源

- [小步造物网站](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [免费网页工具](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [免费 10 项 AI 额度自检清单](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)

## 开发

```bash
bun test
bun tests/validate-json.ts
```

- 贡献方式：[`CONTRIBUTING.md`](CONTRIBUTING.md)
- 更新记录：[`CHANGELOG.md`](CHANGELOG.md)
- 许可证：[MIT License](LICENSE) · Copyright (c) 2026 Arthur0858 / Xiaobu Studio（[小步造物 Xiaobu Studio](https://xiaobu-studio.pages.dev/)）
