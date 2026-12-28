# 小步陪玩（Xiaobu Game Buddy）`v2.1.0`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-brightgreen.svg)](CHANGELOG.md)

<p align="center">
  <a href="README.md">English</a> | <strong>繁體中文</strong> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja.md">日本語</a> | <a href="README.ko.md">한국어</a>
</p>

**完全免費、免 API Key、五語自動跟隨的 Meta Muse 手機版 AI 電玩與生活語音陪聊夥伴。**

---

## 30 秒快速安裝

1. 在手機（Android 或 iOS）打開 **Meta Muse**。
2. 複製 [`MUSE-ONE-PASTE-PROMPT.md`](MUSE-ONE-PASTE-PROMPT.md) 裡的指令，貼給你的 Meta Muse 助手送出。
3. 等 Space 建好後打開 **小步陪玩** 就完成了。不需要 API Key、不需要電腦伺服器，也沒有月費。

> **已經裝過舊版？** 打開 **設定 → 陪玩 → ⬆️ 檢查更新與一鍵升級**，按 **一鍵複製原地升級指令**，再貼回 Muse 聊天室送出。角色卡、頭像與表情圖都會保留。

---

## `v2.1.0` 更新重點

- **⬆️ 半自動一鍵升級**：輕量檢查 GitHub Releases（4 秒逾時；若被 WebView 擋住或離線就靜默降級），並提供五語一鍵複製原地升級指令。
- **✨ 10 秒零權限體驗**：第一次打開時，不必先授權鏡頭或麥克風，就能看到角色回應。
- **🔗 角色卡精簡分享碼（`XBC1:...`）**：把性格與語音設定編成短文字碼，方便貼到 X、Discord、Reddit。不含圖片與個人資料。4 張內建範本已支援五語。
- **🔒 表情角色鎖定**：狀態徽章顯示鎖定方式（原圖編輯或視覺規格書），並提供 **以目前主圖一鍵重刷全部表情** 與 **清除規格快取重抽**。
- **🧠 輕量本機記憶**：可選擇記住目前遊戲名稱與簡短重點，有字數上限，並可一鍵清除。
- **🔊 語音語言連動與省電**：角色卡沒有手動鎖定聲線時，切換介面語言會自動挑選對應的本機語音。自動陪看超過 15 分鐘會放慢偵測，重複點擊也不會重複送出。
- **🛡️ 自動化隱私防線**：`bun test` 會掃描整個倉庫，確認沒有個人信箱、裝置序號、本機路徑或金鑰樣式。

---

## 核心功能

| 功能 | 說明 |
| --- | --- |
| **五語自動跟隨** | `繁體中文` / `简体中文` / `English` / `日本語` / `한국어`。讀取 `navigator.languages`，主畫面與抽屜會立刻切換。 |
| **三種陪聊場景** | 🎮 **電玩陪玩**（後鏡頭看畫面，含 5 種遊戲節奏）· 💬 **日常閒聊**（不開鏡頭，文字或語音快速對話）· ☕ **生活陪做**（主動要求才看畫面，可選 25／45 分鐘專注提醒）。 |
| **角色卡與 AI 頭像** | 最多 20 張角色卡、用 Muse Space 原生生圖存進 `blobs`、5 種心情表情並鎖定原角色，以及 `XBC1:` 分享碼。 |
| **單手操作介面** | 拇指好按的極簡版面、點一下打斷播報、免手按模式。 |
| **本機優先的隱私** | 角色卡、圖片與記憶留在裝置與你自己的 Meta Muse Space。沒有分析追蹤。 |

---

## 系統架構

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

## 隱私承諾

- 不需要、也不會儲存任何 API Key。
- 不傳送遙測、分析或當機回報。
- 角色卡、偏好與輕量記憶存在裝置的 `localStorage` / `IndexedDB`；生成的圖片存在你自己的 Space `blobs`。
- 可選的更新檢查只會唯讀查詢 GitHub 公開 Releases API，不送出使用者資料；被擋住時會靜默略過。
- 分享碼只包含文字設定（名稱、性格、招呼語、視覺提示詞、語速與音調），不含圖片、裝置聲線 ID 或個人資料。
- 安全政策見 [`SECURITY.md`](SECURITY.md)。

---

## 常見問題

- **需要 OpenAI、Gemini 或 ElevenLabs 的 API Key 嗎？**  
  不需要。它使用 Meta Muse Space 的原生能力，以及裝置內建的語音合成。
- **我的資料存在哪裡？**  
  存在你的裝置（`localStorage` / `IndexedDB`）與你私人的 Meta Muse Space `blobs`。本專案不會把資料上傳到第三方伺服器。
- **升級會刪掉角色卡或頭像嗎？**  
  使用 **設定 → 陪玩** 裡的 **一鍵複製原地升級指令** 就不會。指令會要求 Muse 助手原地更新既有 Space，並保留 `xiaobu-buddy-cards-v1`、IndexedDB 圖片與 `blobs`。
- **回報問題時怎麼避免貼出私人內容？**  
  打開 **更多 → 進階診斷 → 複製去識別化診斷報告**，貼到 [GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues)。報告不含對話內容、角色名稱、網址或個人資料。

---

## 延伸閱讀

- [使用範例](docs/USAGE-EXAMPLES.md)（英文）：電玩陪玩、日常閒聊、生活陪做、角色分享碼、升級與問題回報。
- [架構圖（Mermaid）](docs/ARCHITECTURE.md)（英文）：元件、自動陪看閘門與一次對話的流程。
- [手機實機測試：約 3 分鐘](VERIFY-CHECKLIST.md)

## 小步造物的其他免費資源

- [小步造物網站](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [免費網頁工具](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [免費 10 題 AI 省額度自檢清單](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)

## 開發

```bash
bun test
bun tests/validate-json.ts
```

- 貢獻方式：[`CONTRIBUTING.md`](CONTRIBUTING.md)
- 更新紀錄：[`CHANGELOG.md`](CHANGELOG.md)
- 授權：[MIT License](LICENSE) · Copyright (c) 2026 Arthur0858 / Xiaobu Studio（[小步造物 Xiaobu Studio](https://xiaobu-studio.pages.dev/)）
