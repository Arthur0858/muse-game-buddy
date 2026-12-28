# Xiaobu Game Buddy (小步陪玩) `v2.1.0`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-brightgreen.svg)](CHANGELOG.md)

<p align="center">
  <strong>English</strong> | <a href="README.zh-TW.md">繁體中文</a> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja.md">日本語</a> | <a href="README.ko.md">한국어</a>
</p>

**100% free, zero API keys, five-language AI gaming and daily voice companion for Meta Muse mobile Spaces.**

---

## English Quick Start (about 30 seconds)

1. Open **Meta Muse** on your phone (Android or iOS).
2. Copy the prompt inside [`MUSE-ONE-PASTE-PROMPT.md`](MUSE-ONE-PASTE-PROMPT.md) and send it to your Meta Muse assistant.
3. Wait for the Space to finish building, then open **小步陪玩 (Xiaobu Game Buddy)**. No API key, no PC server, and no monthly fee.

> **Already on an older version?** Open **Settings → Play → ⬆️ Updates & One-Click Upgrade**, tap **Copy In-Place Upgrade Prompt**, and paste it into your Muse chat. Character cards, avatars, and expressions are kept.

---

## What's New in `v2.1.0`

- **⬆️ Semi-automatic one-click upgrade**: a lightweight GitHub Releases check (4-second timeout; silently falls back if the WebView blocks it or the device is offline) plus a five-language copy of the in-place upgrade prompt.
- **✨ 10-second zero-permission try**: first-time players can see a character reaction before granting camera or microphone access.
- **🔗 Compact character share codes (`XBC1:...`)**: share personality and voice settings on X, Discord, or Reddit as a short text code. Images and personal data are not included. The four built-in templates are localized in five languages.
- **🔒 Expression identity lock**: a badge shows the lock method (reference-image edit or visual specification), plus **Refresh All 5 Expressions from Hero** and **Reset Spec Cache**.
- **🧠 Lightweight local memory**: optional on-device memory of the current game title and short highlights, with a hard length cap and a one-click clear.
- **🔊 Voice language sync and battery saver**: if a card has not locked a voice, switching the UI language picks a matching local voice. Auto-watch slows down after 15 minutes, and duplicate submits are ignored.
- **🛡️ Automated privacy guard**: `bun test` scans the repository for personal emails, device serials, local paths, and token-like strings.

---

## Core Features

| Feature | Details |
| --- | --- |
| **5-language auto-follow** | `繁體中文` / `简体中文` / `English` / `日本語` / `한국어`. The app reads `navigator.languages` and switches the main screen and drawers immediately. |
| **3 companion modes** | 🎮 **Gaming** (back camera watches the screen, with 5 genre rhythm presets) · 💬 **Daily Chat** (camera off, fast text or voice) · ☕ **Life Assist** (look only when asked, plus an optional 25/45 minute focus reminder). |
| **Character cards and AI avatars** | Up to 20 cards, native Muse Space image generation saved to Space `blobs`, a 5-mood expression queue that locks the original character, and `XBC1:` share codes. |
| **One-handed HUD** | Compact thumb-friendly layout, tap to interrupt speech, hands-free mode. |
| **Local-first privacy** | Cards, images, and memory stay on the device and in your own Meta Muse Space. No analytics and no third-party tracking. |

---

## Architecture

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

## Privacy Promise

- No API key is required or stored.
- No telemetry, analytics, or crash reporting is sent anywhere.
- Character cards, preferences, and lightweight memory live in `localStorage` / `IndexedDB` on your device. Generated images live in your own Space `blobs`.
- The optional update check is a read-only request to GitHub's public Releases API. It sends no user data, and it fails silently if blocked.
- Share codes contain only text settings (name, personality, greeting, visual prompt, speech rate and pitch). They never include images, device voice IDs, or personal information.
- See [`SECURITY.md`](SECURITY.md) for the security policy.

---

## FAQ

- **Do I need an OpenAI, Gemini, or ElevenLabs API key?**  
  No. It uses Meta Muse Space's native capabilities and the device's built-in speech synthesis.
- **Where is my data stored?**  
  On your device (`localStorage` / `IndexedDB`) and in your private Meta Muse Space `blobs`. Nothing is uploaded to a third-party server by this project.
- **Will an upgrade delete my character cards or avatars?**  
  No, if you use **Copy In-Place Upgrade Prompt** under Settings → Play. The prompt tells your Muse assistant to update the existing Space and keep `xiaobu-buddy-cards-v1`, IndexedDB images, and `blobs`.
- **How do I report a problem without sharing private text?**  
  Open **More → Advanced Diagnostics → Copy Anonymized Diagnostics** and paste it into a [GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues). The report leaves out chat text, character names, URLs, and personal information.

---

## Learn More

- [Usage examples](docs/USAGE-EXAMPLES.md): gaming, daily chat, life assist, share codes, upgrades, and bug reports.
- [Architecture diagrams (Mermaid)](docs/ARCHITECTURE.md): components, the auto-watch gate, and the turn lifecycle.
- [3-minute phone check](VERIFY-CHECKLIST.md)

## More from Xiaobu Studio

- [Xiaobu Studio website](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [Free browser tools](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [Free 10-point AI quota self-check list](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)

## Development

```bash
bun test
bun tests/validate-json.ts
```

- Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Changelog: [`CHANGELOG.md`](CHANGELOG.md)
- License: [MIT License](LICENSE) · Copyright (c) 2026 Arthur0858 / Xiaobu Studio ([小步造物 Xiaobu Studio](https://xiaobu-studio.pages.dev/))
