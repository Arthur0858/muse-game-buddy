---
name: muse-game-buddy
description: 建立或修改正式版「小步陪玩」手機版 Meta Muse Space（v2.1.0 角色卡版：手機免 API Key 電玩陪玩，一鍵切換生活語音陪伴）：手機後鏡頭拍電視、掌機或電腦螢幕；「按住聊聊」走不附圖的快路徑，「看一下畫面」附壓縮截圖，自動陪看用灰階差異閘門；按鍵錄音輸入；瀏覽器內建語音逐句播報與打斷；單圖自訂角色與 4 種個性；純聲音省電模式與折疊進階診斷。只做手機版。當使用者要求做手機電玩陪聊、手機鏡頭陪玩、小步陪玩 Space 時使用。
---

# muse-game-buddy（小步陪玩，手機版 v2.1.0 角色卡版）

這個 Skill 讓 Muse 在自己的 VM 裡建立正式版手機電玩陪聊 Space「小步陪玩」。使用者把手機立在支架上，用後鏡頭對著電視、掌機或電腦螢幕，按住說話或請它看畫面，回覆以字幕顯示並用瀏覽器內建語音念出。

範圍限制：
- 只做手機版。不要建立電腦版本機程式、桌面橋接器，也不要使用 Muse Gadget SDK、SDK token 或裝置配對。
- 不安裝 irodori-cpu、koneko-cpu、chibi-tts 或其他 TTS 模型，不下載大型模型。語音輸出用瀏覽器內建 `speechSynthesis`。
- 不建立 GitHub repo、不推送、不發布成公開網頁連結（公開副本不能使用本人的 Muse agent）。
- 不寫入任何金鑰。

## 已實測的事實（Solana Mobile Seeker，Android 16，2026-12-26）

- 後鏡頭可開啟並擷取 JPEG：PASS，2.0 秒。
- 後鏡頭與麥克風可同時運作：PASS，3.8 秒。
- Android Muse WebView 沒有 `SpeechRecognition`，所以語音輸入用 `MediaRecorder` 按鍵錄音。
- 純文字回覆約 4.5 秒，首段語音再約 1.1 秒；含圖回覆約 36 秒，任務 agent 回報 sawImage=yes。
- Space 內沒有 Muse 本身語音；`speechSynthesis` 可播。
- 任務 agent 能否聽懂錄音尚未實測，必須由 `heardAudio` 誠實回報。

## 1. 先說明

用兩三行告訴使用者：會建立手機用的「小步陪玩」Space，需要相機與麥克風權限，完成後請在手機 Muse app 開啟。

## 2. 建立 Space

1. 用平常的 Space 工具建立一個 TypeScript Space，名稱「小步陪玩」，資料夾為 Muse Space 的 `ts-spaces/<slug>/`（以下稱 `<space>`）。結構慣例與 muse-talk 相同：保留 scaffold 的 `client/src/main.tsx`、`api.ts`、`index.html`、`theme.css`、`spaceTarget.ts`。
2. 若拿得到本專案的 `mobile-space/` 原始碼（使用者附檔或提供內容），照下表覆蓋。拿不到時，依 `MUSE-ONE-PASTE-PROMPT.md` 的規格自行寫出同等功能。

| 原始碼 | 放到 |
|---|---|
| `mobile-space/server/src/actions.ts`、`schema.ts`、`prompt.ts`、`character.json`、`presets.json` | `<space>/server/src/` |
| `mobile-space/drizzle/0003_muse_game_buddy.sql`、`0004_muse_game_buddy_v1.sql` | `<space>/drizzle/`，依序排在 scaffold 既有 migration 之後，並加入 journal |
| `mobile-space/client/src/App.tsx`、`style.ts` | `<space>/client/src/` |
| `mobile-space/client/src/core/gate.ts`、`media.ts`、`speech.ts`、`character.ts`、`payload.ts`、`modes.ts`、`presets.json` | `<space>/client/src/core/` |

3. 建置。失敗時回報錯誤訊息，不要改用其他語音模型或電腦版做法。

## 3. 伺服器動作

| 動作 | 用途 |
|---|---|
| `ping` | 回傳 ok、伺服器時間、version "2.1.0" |
| `sendBuddyTurn` | 頁面送出一次陪聊。`path`：`chat` 不附圖、`look` 與 `auto` 必須附圖。可帶 `text`、`imageBase64`、`audioBase64`、`audioMime`、`characterName`、`presetId`、`language`、`browserLanguage`，以及 v1.2.0 的場景模式 `mode`（沒帶時視為 `gaming`；`daily`／`life_assist` 不接受 `auto`）。存檔後 `spawnTask`，`expectsAction: "saveBuddyReply"`、`allowParallel: true` |
| `getBuddyFrame` | 任務 agent 取回 JPEG base64 |
| `getBuddyAudio` | 任務 agent 取回錄音 base64 與 MIME |
| `saveBuddyReply` | 任務 agent 寫回覆，回報 `sawImage` 與 `heardAudio`。不可呼叫 `ctx.invalidateQueries()` |
| `getBuddyTurn` | 頁面輪詢回覆 |

## 4. 頁面行為

- 預設純聲音省電模式：角色名稱、呼吸燈、最新一句字幕、底部「按住聊聊」「看一下畫面」「自動陪看」。
- 「按住聊聊」：按下即 `speechSynthesis.cancel()`，開始錄音（最多 10 秒、音量條），放開後不附圖送出。打字也走快路徑。
- 「看一下畫面」：擷取最寬 576、品質 0.72 的 JPEG 附圖送出，強制通過閘門。
- 「自動陪看」：每 1.5 秒比對 64×36 灰階圖；激戰安靜；停頓或切場穩定後，冷卻 25 秒、每分鐘最多 2 次才送圖。玩家正在互動時略過自動插話。
- 回覆逐句切分播報；設定抽屜可換聲線、語速 0.8～1.4、音調 0.8～1.3。
- 角色設定：1 張形象圖壓到最寬 256 px 存 localStorage、名字、4 種個性、形象卡片或純聲音模式。
- 折疊「進階診斷」保留 4 項自檢。

## 5. 不要做的事

- 不要在電腦或網頁版判斷相機與麥克風結果，手機結果才算數。
- 不要把形象圖或錄音送到 Space 以外的服務。
- 任務聽不懂錄音或看不懂圖片時，不要編造內容。

## 6. 交付

告訴使用者：請在**手機**的 Muse app 打開「小步陪玩」，允許相機與麥克風，把手機立在支架上用後鏡頭對著電視、掌機或電腦螢幕，Space 保持在前景。

## v1.1.0 多語音

- 語言模式 `language`：`auto`（預設，跟隨玩家輸入或語音的語言）、`zh-TW`、`zh-CN`、`en`、`ja`、`ko`。
- `sendBuddyTurn` 另外接受 `language` 與 `browserLanguage`。auto 且玩家沒說話時（自動陪看、只按看畫面），用玩家瀏覽器語系回覆。
- 頁面設定抽屜有「語言模式」選擇器；聲線清單列出手機上所有語系的聲線，可依語言篩選，標示如 `[zh-TW]`、`[en-US]`、`[ja-JP]`、`[ko-KR]`。
- 播報時：指定聲線優先；否則依目標語系精準匹配，再同語族，再裝置預設聲線。auto 模式逐句偵測回覆語言。
- 不要把回覆語言寫死成繁體中文。

## v1.2.0 三場景模式

定位：手機免 API Key 電玩陪玩，一鍵切換生活語音陪伴。

| 場景 `mode` | 鏡頭 | 自動插話 | 底部按鈕 | 回覆風格 |
|---|---|---|---|---|
| `gaming` 電玩陪玩（預設） | 後鏡頭對螢幕 | 使用者打開「自動陪看」後，激戰安靜，停頓／切場才出聲，冷卻 25 秒、每分鐘最多 2 次 | 按住聊聊／看一下畫面／自動陪看 | 即時陪玩、吐槽、攻略建議，短句不說教 |
| `daily` 日常閒聊 | 切換時關閉；「拍一張給你看」單次開啟，拍完關回 | 關閉 | 按住說話／拍一張給你看／靜音・開啟聲音 | 傾聽、自然接話、溫暖陪伴，不硬給攻略 |
| `life_assist` 生活陪做 | 使用者按「看一下畫面」才開 | 關閉（`autoWatch: false`） | 按住說話／看一下畫面／靜音・開啟聲音 | 做菜熟度、穿搭、整理、解題、陪讀，短句、實用、有溫度 |

- 場景規則在 `client/src/core/modes.ts`（`modePolicy`、`planModeSwitch`、專注提醒狀態機 `tickFocus`），伺服器在 `server/src/prompt.ts` 依 `mode` 組提示詞。
- 舊設定或舊頁面沒有 `mode` 時一律視為 `gaming`。`mode` 只存在手機 localStorage 並隨請求送到伺服器組提示詞，不新增 SQLite 欄位。
- 生活陪做的專注提醒可選 25／45 分鐘或關閉，純前端計時，使用者沒在說話時才用 `speechSynthesis` 輕聲提醒，不呼叫伺服器。
- 三種場景都保留 v1.1.0 多語音：`language` 可為 auto、zh-TW、zh-CN、en、ja、ko。

## v1.2.1 真機調校

- 看圖送出規格改為最寬 576 px、JPEG 品質 0.72；超過 180 KB 才降品質。鏡頭剛開啟（含日常閒聊「拍一張給你看」）時，先等約 400 ms 讓自動對焦穩定再擷取。
- 主畫面第一顆大按鈕在三種場景都是「語音／聊聊」（Voice / Chat）。支援 `SpeechRecognition`／`webkitSpeechRecognition` 時，點一下直接語音轉文字並以 chat 快路徑送出；不支援時（Android Muse WebView），點一下立刻聚焦文字輸入框，並提示使用者點手機鍵盤的麥克風（例如 Gboard 語音輸入）轉成文字後送出。
- `MediaRecorder` 按鍵錄音不再是主按鈕的發送路徑，只保留在折疊「進階診斷」第 2 項做麥克風硬體檢測；`getBuddyAudio` 後端介面保留相容。

## v1.2.2 語音／聊聊防呆

- 點「語音／聊聊」前先用 `shouldUseKeyboardVoiceFallback(navigator.userAgent, 是否有 SpeechRecognition)`（`client/src/core/speech.ts`）判斷。
- 沒有 `SpeechRecognition`，或 user agent 是 Android WebView（含 `Android` 且含 `; wv)`、`Version/`、`FBAN`、`FBAV`、`Aura`、`Muse` 等特徵）時，完全不啟動系統語音辨識，立刻聚焦文字輸入框並顯示鍵盤麥克風提示，不再空等約 6 秒。
- 非 WebView 的瀏覽器使用系統語音辨識時，2.5 秒內沒有 `onstart` 或 `start()` 拋錯，就立刻停止辨識並退回鍵盤輸入。
- `ping` 回傳 version "2.1.0"。

## v2.1.0 角色卡

- 前端新增多角色卡：預設「小步」，可切換、新增、編輯、複製、刪除（最後一張不可刪）、JSON 匯出匯入。上傳圖片存 IndexedDB，沒有 IndexedDB 時降級。
- 新增 server action `generate_character_avatar`：請求 `{ cardId, name, stylePrompt, mood: "neutral" }`。在 server action 內用 Muse Space 原生生圖，寫入 `ctx.blobs`，回傳同源 `blobUrl`。成功 `{ ok: true, cardId, mood, blobUrl, durationMs, ... }`，失敗 `{ ok: false, error }`。不使用 spawnTask，不寫 shared/，不重建 Space。
- `sendBuddyTurn` 可省略 `persona`，有值時寫入任務提示詞。
- 每張角色卡有自己的 speechSynthesis 語系篩選、聲線、語速與音調（0.6～1.6）與試聽。
