# mobile-space：小步陪玩 v2.1.0 電玩＋生活多場景陪伴版 Space 原始碼（保留 v1.1.0 多語音）

依照 muse-talk 的 TypeScript Space 結構撰寫。只放要覆蓋到 Muse 新建 Space 的檔案，scaffold 原本的 `main.tsx`、`api.ts`、`index.html` 保留不動。

| 檔案 | 放到 Space 的位置 | 用途 |
|---|---|---|
| `server/src/actions.ts` | `server/src/actions.ts` | `ping`、`sendBuddyTurn`（存文字／圖／錄音＋spawnTask）、`getBuddyFrame`、`getBuddyAudio`、`saveBuddyReply`、`getBuddyTurn` |
| `server/src/schema.ts` | `server/src/schema.ts` | `buddy_turns` 資料表，含 `path`、`audio_base64`、`audio_mime`、`audio_bytes`、`character_name`、`preset_id`、`heard_audio` |
| `server/src/prompt.ts` | `server/src/prompt.ts` | 依角色名字與個性預設組任務提示詞，說明圖片與錄音怎麼取 |
| `server/src/character.json` | `server/src/character.json` | 預設角色「小步」，符合 `shared/character.schema.json` |
| `server/src/presets.json` | `server/src/presets.json` | 4 種個性預設，與 `shared/presets.json` 相同 |
| `drizzle/0003_muse_game_buddy.sql` | `drizzle/` | 驗證版建立 `buddy_turns` |
| `drizzle/0004_muse_game_buddy_v1.sql` | `drizzle/`，排在 0003 之後並加入 journal | v1.0.0 新增欄位 |
| `client/src/App.tsx` | `client/src/App.tsx` | 純聲音省電模式主畫面、三大拇指按鈕、按鍵錄音、設定抽屜、折疊進階診斷 |
| `client/src/style.ts` | `client/src/style.ts` | 深暖色／日系米灰樣式 |
| `client/src/core/gate.ts` | `client/src/core/gate.ts` | 灰階縮圖差異與防打擾閘門（冷卻 25 秒、每分鐘最多 2 次） |
| `client/src/core/speech.ts` | `client/src/core/speech.ts` | speechSynthesis 聲線挑選、逐句切分播報、打斷 |
| `client/src/core/media.ts` | `client/src/core/media.ts` | 後鏡頭、576 px JPEG 擷取、形象壓縮、按鍵錄音與音量、語音辨識 |
| `client/src/core/character.ts` | `client/src/core/character.ts` | 角色設定、本機儲存、個性提示詞 |
| `client/src/core/payload.ts` | `client/src/core/payload.ts` | 快路徑／看圖路徑送出內容組裝與大小上限檢查 |
| `client/src/core/presets.json` | `client/src/core/presets.json` | 4 種個性預設，與 `shared/presets.json` 相同 |

## 流程

1. 「按住聊聊」：按下時立刻停止播報並開始錄音（最多 10 秒），放開後以 `path: "chat"` 送出錄音（或即時轉出的文字），不附圖。打字送出也走這條。
2. 「看一下畫面」：擷取最寬 576、品質 0.72 的 JPEG，以 `path: "look"` 送出；若打字框有字會一起送。
3. 「自動陪看」：每 1.5 秒抽 64×36 灰階圖交給 `decideGate`，決定送出時以 `path: "auto"` 附圖送出。玩家正在錄音、等待回覆或播報時，這次自動插話略過。
4. 伺服器存檔後 `spawnTask`；任務 agent 視情況呼叫 `getBuddyFrame`、`getBuddyAudio`，再用 `saveBuddyReply` 寫回並回報 `sawImage`、`heardAudio`。
5. 頁面每 1 秒輪詢 `getBuddyTurn`，收到回覆後顯示字幕，並用 speechSynthesis 逐句播報。

## 已知限制

- 本機沒有 `@hatch/space-sdk`，只能做語法與型別檢查；實際建置由 Muse 的 Space 工具完成。
- 任務 agent 能否解碼錄音要靠實機確認，由 `heardAudio` 回報。

## v1.1.0 多語音

- `client/src/core/speech.ts`：`detectReplyLanguage`、`pickBestVoice`、`splitIntoSpeechChunks`、語言模式清單與聲線篩選。
- `client/src/core/character.ts`：設定新增 `language`（auto、zh-TW、zh-CN、en、ja、ko），舊的本機設定沒有這個欄位時補為 auto。
- `client/src/core/payload.ts`：送出內容帶 `language` 與 `browserLanguage`。
- `client/src/core/media.ts`：語音辨識語言跟隨語言模式，auto 時用 `navigator.language`。
- `server/src/actions.ts`：`sendBuddyTurn` 接受 `language` 與 `browserLanguage`，只用於組提示詞，不需要新的資料庫欄位。
- `server/src/prompt.ts`：依語言模式寫入回覆語言規則。

## v1.2.0 三場景

- `client/src/core/modes.ts`：新增。場景正規化（沒有 mode 時 gaming）、各場景規則 `modePolicy`、切換計畫 `planModeSwitch`、專注提醒狀態機與多語提醒文字。
- `client/src/core/character.ts`：設定新增 `mode` 與 `focusMinutes`，舊設定自動補 gaming 與 0。
- `client/src/core/payload.ts`：送出內容帶 `mode`；daily／life_assist 拒絕 auto 路徑。
- `client/src/App.tsx`、`style.ts`：頂部三段式場景切換列、依場景更換底部按鈕、日常閒聊單次拍照、靜音、生活陪做專注提醒。
- `client/src/core/speech.ts`：`speak` 新增可選音量，提醒時輕聲播報。
- `server/src/actions.ts`：`ping` 回傳 1.2.1；`sendBuddyTurn` 接受 `mode`，daily／life_assist 拒絕 auto。
- `server/src/prompt.ts`：依 `mode` 切換角色定位、規則、例子與這次情況說明；gaming 與 v1.1.0 相同。
- `server/src/schema.ts` 與 `drizzle/`：不變，沒有新增資料庫欄位。

## v1.2.1 真機調校

- 看圖送出規格改為最寬 576 px、JPEG 品質 0.72；超過 180 KB 才降品質。鏡頭剛開啟（含日常閒聊「拍一張給你看」）時，先等約 400 ms 讓自動對焦穩定再擷取。
- 主畫面第一顆大按鈕在三種場景都是「語音／聊聊」（Voice / Chat）。支援 `SpeechRecognition`／`webkitSpeechRecognition` 時，點一下直接語音轉文字並以 chat 快路徑送出；不支援時（Android Muse WebView），點一下立刻聚焦文字輸入框，並提示使用者點手機鍵盤的麥克風（例如 Gboard 語音輸入）轉成文字後送出。
- `MediaRecorder` 按鍵錄音不再是主按鈕的發送路徑，只保留在折疊「進階診斷」第 2 項做麥克風硬體檢測；`getBuddyAudio` 後端介面保留相容。

## v2.1.0 角色卡、生圖與語音

| 檔案 | 用途 |
|---|---|
| `server/src/avatar-gen.ts` | `generate_character_avatar` 的生圖、寫入 `ctx.blobs`、取得同源 URL 與錯誤處理 |
| `client/src/core/cards.ts` | 角色卡資料、升級、增刪改複製、JSON 匯出匯入驗證 |
| `client/src/core/card-images.ts` | 角色卡圖片存 IndexedDB，失敗時降級到 localStorage 或記憶體 |
| `client/src/core/avatar-gen-ui.ts` | 前端生圖狀態、經過秒數、逾時與回應檢查 |

`generate_character_avatar` 請求 `{ cardId, name, stylePrompt, mood }`，`mood` 預設 `"neutral"`。成功回 `{ ok: true, cardId, mood, blobUrl, durationMs, blobKey, contentType, bytes }`；失敗回 `{ ok: false, cardId, mood, error, durationMs }`。生圖由 server action 直接使用 Muse Space 原生生圖，寫入 Space `blobs`，不使用 spawnTask。
