# 小步陪玩（Xiaobu Game Buddy）`v2.1.0`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-brightgreen.svg)](CHANGELOG.md)

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-TW.md">繁體中文</a> | <a href="README.zh-CN.md">简体中文</a> | <strong>日本語</strong> | <a href="README.ko.md">한국어</a>
</p>

**完全無料・API キー不要・5言語自動追従の、Meta Muse モバイル向け AI ゲーム＆日常ボイス相棒。**

---

## 30秒インストール

1. スマホ（Android または iOS）で **Meta Muse** を開きます。
2. [`MUSE-ONE-PASTE-PROMPT.md`](MUSE-ONE-PASTE-PROMPT.md) のプロンプトをコピーし、Meta Muse アシスタントに送ります。
3. Space の作成が終わったら **小步陪玩** を開くだけです。API キー、PC サーバー、月額料金は不要です。

> **すでに古いバージョンを入れている場合**：**設定 → 陪玩 → ⬆️ 更新チェック＆ワンクリック更新** を開き、**インプレース更新プロンプトをコピー** して Muse のチャットに貼り付けて送信してください。キャラクターカード、立ち絵、表情画像はそのまま残ります。

---

## `v2.1.0` の新機能

- **⬆️ 半自動ワンクリック更新**：GitHub Releases を軽量チェックします（4秒でタイムアウト。WebView に遮断された場合やオフライン時はエラーを出さずにスキップ）。5言語のインプレース更新プロンプトをワンクリックでコピーできます。
- **✨ 10秒・権限不要のお試し**：初回起動時、カメラやマイクを許可する前にキャラクターの反応を試せます。
- **🔗 キャラクターカード共有コード（`XBC1:...`）**：性格と音声設定を短いテキストにして X、Discord、Reddit に貼れます。画像や個人情報は含みません。内蔵テンプレート4種も5言語に対応しています。
- **🔒 表情のキャラクター固定**：ロック方式（元画像編集／視覚仕様書）をバッジで表示し、**今の立ち絵で全5表情を一括再生成** と **仕様キャッシュをリセット** を用意しています。
- **🧠 軽量ローカル記憶**：プレイ中のゲーム名と短いハイライトを端末内に残せます。文字数に上限があり、ワンクリックで消去できます。
- **🔊 音声の言語連動と省電力**：カードで声を手動固定していない場合、UI 言語の切り替えに合わせて端末内の音声を選びます。自動見守りが15分を超えると検出間隔を延ばし、連打による二重送信も防ぎます。
- **🛡️ 自動プライバシー検査**：`bun test` がリポジトリ全体を走査し、個人メール、端末シリアル、ローカルパス、トークンらしい文字列がないことを確認します。

---

## 主な機能

| 機能 | 内容 |
| --- | --- |
| **5言語自動追従** | `繁體中文` / `简体中文` / `English` / `日本語` / `한국어`。`navigator.languages` を読み、メイン画面とドロワーをすぐ切り替えます。 |
| **3つの付き添いモード** | 🎮 **ゲーム伴走**（背面カメラで画面を見る。5つのジャンル別リズム）· 💬 **日常トーク**（カメラオフ、テキストまたは音声ですばやく会話）· ☕ **作業お供**（頼まれたときだけ画面を見る。25／45分の集中リマインダーは任意）。 |
| **キャラクターカードと AI 立ち絵** | 最大20枚のカード、Muse Space のネイティブ画像生成を `blobs` に保存、元キャラクターを固定した5表情、`XBC1:` 共有コード。 |
| **片手向け HUD** | 親指で押しやすいコンパクト表示、タップで読み上げを中断、ハンズフリー。 |
| **端末優先のプライバシー** | カード、画像、記憶は端末と自分の Meta Muse Space に留まります。分析トラッキングはありません。 |

---

## アーキテクチャ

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

## プライバシーの約束

- API キーは不要で、保存もしません。
- テレメトリ、分析、クラッシュレポートは送信しません。
- キャラクターカード、設定、軽量記憶は端末の `localStorage` / `IndexedDB` に、生成画像は自分の Space `blobs` に保存されます。
- 任意の更新チェックは GitHub の公開 Releases API を読み取るだけで、ユーザーデータは送りません。遮断された場合は静かにスキップします。
- 共有コードに入るのはテキスト設定（名前、性格、あいさつ、見た目のプロンプト、話速とピッチ）だけです。画像、端末の音声 ID、個人情報は含みません。
- セキュリティ方針は [`SECURITY.md`](SECURITY.md) を参照してください。

---

## よくある質問

- **OpenAI、Gemini、ElevenLabs の API キーは必要ですか？**  
  不要です。Meta Muse Space のネイティブ機能と、端末内蔵の音声合成を使います。
- **データはどこに保存されますか？**  
  端末（`localStorage` / `IndexedDB`）と、自分の非公開 Meta Muse Space `blobs` です。このプロジェクトが第三者サーバーへデータをアップロードすることはありません。
- **更新するとキャラクターカードや立ち絵は消えますか？**  
  **設定 → 陪玩** の **インプレース更新プロンプトをコピー** を使えば消えません。プロンプトは既存の Space をその場で更新し、`xiaobu-buddy-cards-v1`、IndexedDB の画像、`blobs` を残すよう指示します。
- **個人的な文章を出さずに不具合を報告するには？**  
  **その他 → 詳細診断 → 匿名診断レポートをコピー** を開き、[GitHub Issue](https://github.com/Arthur0858/muse-game-buddy/issues) に貼ってください。会話文、キャラクター名、URL、個人情報は含まれません。

---

## さらに詳しく

- [使用例](docs/USAGE-EXAMPLES.md)（英語）：ゲーム同伴、日常会話、生活サポート、キャラクター共有コード、アップグレード、不具合報告。
- [アーキテクチャ図（Mermaid）](docs/ARCHITECTURE.md)（英語）：構成要素、自動見守りゲート、1 回のやり取りの流れ。
- [スマホ実機チェック：約 3 分](VERIFY-CHECKLIST.md)

## 小步造物の無料リソース

- [小步造物ウェブサイト](https://xiaobu-studio.pages.dev/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [無料ブラウザツール](https://xiaobu-studio.pages.dev/tools/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)
- [無料 AI クレジット 10 項目セルフチェックリスト](https://xiaobu-studio.pages.dev/free-checklist/?utm_source=github&utm_medium=muse_game_buddy&utm_campaign=oss_readme)

## 開発

```bash
bun test
bun tests/validate-json.ts
```

- コントリビュート：[`CONTRIBUTING.md`](CONTRIBUTING.md)
- 変更履歴：[`CHANGELOG.md`](CHANGELOG.md)
- ライセンス：[MIT License](LICENSE) · Copyright (c) 2026 Arthur0858 / Xiaobu Studio（[小步造物 Xiaobu Studio](https://xiaobu-studio.pages.dev/)）
