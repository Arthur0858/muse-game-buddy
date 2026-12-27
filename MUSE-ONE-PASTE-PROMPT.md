# 一段式指令：請 Muse 建立「小步陪玩」Space（v2.1.0 角色卡＋Muse 生圖＋表情鎖定原角色＋五語主畫面）

定位：手機免 API Key 電玩陪玩，一鍵切換生活語音陪伴。

用法：打開**手機或電腦上的 Muse 對話**，複製下面分隔線之間的全部內容貼上送出。不需要 GitHub。如果方便附檔，可以把 `mobile-space/` 裡的原始碼一起附上，Muse 會直接使用；沒附檔時 Muse 會依指令內的規格建立。

建立完成後，請在**手機**的 Muse app 裡打開「小步陪玩」使用。

---

請幫我建立一個手機版 Space，名稱「小步陪玩」，版本 2.1.0，定位是「手機免 API Key 電玩陪玩，一鍵切換生活語音陪伴」。支援多語音，不鎖定繁體中文，並有三種場景模式：gaming（電玩陪玩，預設）、daily（日常閒聊）、life_assist（生活陪做）。只做手機版，不要做電腦版本機程式，不要使用 Muse Gadget SDK、SDK token 或裝置配對，不要安裝 irodori、koneko、chibi 等語音模型，不要建立或推送 GitHub repo，不要發布成公開網頁連結，也不要寫入任何金鑰。如果我有附上 mobile-space 原始碼，請直接使用；沒有的話請依照下面規格建立。

一、伺服器
用你平常的 TypeScript Space 工具建立，結構慣例和 muse-talk 一樣，保留 scaffold 的 main.tsx、api.ts、index.html。動作如下：
1. ping：回傳 ok、伺服器時間與 version "2.1.0"。
2. sendBuddyTurn：參數 trigger（chat、look、ask、gate-pause、gate-change、probe 其中之一）、path（chat、look、auto，可省略並由 trigger 推斷）、text（最多 500 字）、imageBase64（可為 null）、audioBase64（可為 null）、audioMime（可為 null）、characterName（最多 20 字，預設「小步」）、presetId（hotblood、gentle、snark、calm，預設 gentle）、語言模式 language（auto、zh-TW、zh-CN、en、ja、ko，預設 auto）與瀏覽器語系 browserLanguage（預設 zh-TW），以及場景模式 mode（gaming、daily、life_assist）。language、browserLanguage 與 mode 只用來組任務提示詞，不必新增資料庫欄位；mode 沒帶或值不認得時當作 gaming，舊版頁面送來的請求不能因此失敗。mode 為 daily 或 life_assist 時，如果 path 是 auto 就拒絕，因為這兩個場景不會自動插話。path 為 chat 時一律不存圖片；path 為 look 或 auto 時必須有圖片；錄音格式只接受 audio/webm、audio/ogg、audio/mp4、audio/mpeg、audio/wav、audio/aac、audio/3gpp（可帶 codecs 參數）；chat 路徑沒有文字也沒有錄音就拒絕。存進資料表 buddy_turns 後，用 ctx.agent.spawnTask 請任務 agent 回覆，選項 expectsAction 為 saveBuddyReply、allowParallel 為 true。
3. getBuddyFrame：給任務 agent 用，參數 turnId，回傳那一次的 JPEG base64。
4. getBuddyAudio：給任務 agent 用，參數 turnId，回傳那一次的 audioBase64、audioMime、audioBytes；沒有錄音時 found 為 false。
5. saveBuddyReply：給任務 agent 用，參數 turnId、text、sawImage（yes、no、unknown）、heardAudio（yes、no、unknown）。這個動作不可以呼叫 ctx.invalidateQueries()。
6. getBuddyTurn：給頁面輪詢，參數 turnId，回傳回覆內容、sawImage、heardAudio 與錯誤。
資料表 buddy_turns 欄位：id、trigger、path、user_text、image_base64、image_bytes、audio_base64、audio_mime、audio_bytes、character_name、preset_id、created_at、dispatched、reply_text、saw_image、heard_audio、replied_at、error。請新增 migration。

任務提示詞要寫明：依 characterName、presetId、language 與 mode 扮演角色。場景規則：gaming 是遊戲即時陪玩，可以吐槽、給攻略建議，短句自然不說教，激戰時不插話；daily 是日常閒聊，以傾聽為主、自然接話、溫暖陪伴，不硬給攻略或指令，沒有附圖時不要假裝看到畫面；life_assist 是生活陪做，針對日常畫面與實際操作幫忙，例如看做菜熟度、挑穿搭、看書桌或房間整理、解卡住的題目或陪讀書，短句、實用、有溫度。三種場景都維持多語音的語言規則。語言規則：language 為 auto 時，跟隨玩家這次輸入或語音的語言回覆，玩家沒說話時用 browserLanguage；language 指定 zh-TW、zh-CN、en、ja 或 ko 時，一律用該語系自然口語回覆。四種個性：hotblood 熱血隊友、gentle 溫柔陪玩（預設）、snark 毒舌吐槽（不人身攻擊）、calm 冷靜軍師。依語言規則用自然口語，一次最多 2 句短句，不說教、不列點、不用「作為 AI」這類句子，看不清楚畫面就說看不清楚、不編造。寫明這次的路徑：chat 是純聊天，不要假裝看到畫面；look 是玩家要針對畫面的建議或吐槽；auto 是自動陪看送來的，簡短說一句就好。如果有附圖，請任務 agent 呼叫 getBuddyFrame；看得到就依畫面回答並回報 sawImage=yes，看不到就不要猜、回報 sawImage=no。如果有附錄音，請任務 agent 呼叫 getBuddyAudio；聽得懂就針對玩家說的話回答並回報 heardAudio=yes，沒辦法解碼或聽不懂就不要猜玩家說了什麼、回報 heardAudio=no，並請玩家改用打字。最後用 saveBuddyReply 寫回。

二、自動陪看閘門（寫成不碰 DOM 的獨立模組 client/src/core/gate.ts）
- 每 1.5 秒從後鏡頭預覽抽一張 64×36 灰階圖，灰階 = 0.299R + 0.587G + 0.114B。
- 差異 = 和上一張的平均絕對差除以 255。
- 差異 0.25 以上：激戰中，安靜不送。
- 差異 0.12 到 0.25：場景切換，等之後連續 2 次差異在 0.035 以下才考慮送。
- 差異 0.035 以下連續 3 次：畫面停頓，同一段停頓只考慮送一次。
- 自動送圖距離上次送圖不到 25 秒、一分鐘內已自動送 2 次、或和上次送出的畫面差異在 0.02 以下：不送。
- 玩家主動按「看一下畫面」：強制通過，不受激戰、冷卻、去重限制。
- 空資料、長度不符、NaN：不送也不出錯。
- 要送的時候，壓縮一張最寬 576、品質 0.72 的 JPEG（v1.2.1），超過 180 KB 才逐步降低品質，硬上限 2 MiB。伺服器接受圖片的大小上限至少要能容納 180 KB 的 JPEG（base64 約 240 KB 字元），不要把 576 px 的圖片誤判為太大而拒絕。

三、語音
- 輸出用瀏覽器內建 speechSynthesis（已在 Android 實測可播；Space 內沒有 Muse 本身語音）。不鎖定繁體中文：使用者明確指定的聲線優先（任何語系都可以）；否則依目標語系精準匹配，再找同語族聲線（中文優先同繁簡），再不然用裝置預設聲線。目標語系：語言模式指定時用該語系；auto 時依回覆文字偵測，有平假名片假名為 ja-JP，有諺文為 ko-KR，拉丁字母為主為 en-US，中文依常見繁簡字判斷 zh-TW 或 zh-CN。播報時依。！？!?；; 和換行逐句切分排隊朗讀，超過 40 字的句子再依逗號或長度切。玩家按下說話、送出新提問或點輸入框時，立刻 speechSynthesis.cancel() 並停止後面排隊的句子。
- Android Muse WebView 防呆：不要直接呼叫 window.speechSynthesis.addEventListener 或 removeEventListener（也不要用 synth.addEventListener?.(...)，屬性存在但不是函式時一樣會拋 TypeError 造成白屏）；必先檢查 typeof synth.addEventListener === "function"，否則改用 synth.onvoiceschanged，並把掛上與移除的程式碼都包在 try/catch 裡。
- 輸入（v1.2.1 語音／聊聊快路徑）：主畫面第一顆大按鈕在三種場景都叫「語音／聊聊」，下面附英文小字「Voice / Chat」。Android Muse WebView 實測沒有 SpeechRecognition，而且把 MediaRecorder 錄音交給任務 agent 會卡住約 159 秒後逾時，所以主按鈕不要送錄音。如果瀏覽器原生支援 SpeechRecognition 或 webkitSpeechRecognition，點「語音／聊聊」就直接開始語音辨識，轉出文字後以 chat 快路徑送出（不附圖）；如果沒聽到內容或辨識失敗，就改為聚焦輸入框並顯示下面的提示。v1.2.2 防呆：如果 user agent 是 Android WebView（含 Android 且含「; wv)」、Version/、FBAN、FBAV、Aura 或 Muse 等內嵌瀏覽器特徵），即使頁面上存在 SpeechRecognition 或 webkitSpeechRecognition，也不要啟動它（Android Muse WebView 實測會空等約 6 秒才失敗），點「語音／聊聊」時直接走鍵盤麥克風。只有非 WebView 的瀏覽器才使用系統語音辨識，而且啟動後 2.5 秒內沒有開始（沒有 onstart）或 start() 拋錯時，立刻停止辨識、聚焦輸入框並顯示下面的提示，不要等到 6 秒逾時。如果不支援（例如 Android Muse WebView），點「語音／聊聊」時立刻 speechSynthesis.cancel() 並聚焦文字輸入框，同時在字幕區顯示一行溫和提示：「可以直接說話喔：點下面的輸入框，再按手機鍵盤上的麥克風（例如 Gboard 語音輸入）說一句，轉成文字後按「送出」，大約 4 秒就會回覆並播報。」MediaRecorder 麥克風錄音只保留在折疊的「進階診斷」第 2 項做硬體能力檢測，不要作為主按鈕的發送路徑；getBuddyAudio 後端介面保留相容。保留打字輸入框與送出按鈕，打字走 chat 快路徑。

四、頁面
- 設定抽屜新增「語言模式」選擇器（自動、繁體中文、简体中文、English、日本語、한국어）。「聲線」列出手機上所有語系的可用聲線，可依語言篩選或顯示全部，每個選項前面標示語系代碼，例如 [zh-TW]、[en-US]、[ja-JP]、[ko-KR]。語音辨識語言跟隨語言模式，auto 時用 navigator.language，沒有就用 en-US。
- 頁面頂部（標題列下方）放三段式場景切換列：「🎮 電玩陪玩」「💬 日常閒聊」「☕ 生活陪做」，每顆附英文小字 Gaming、Daily chat、Life assist，選中的那顆用暖色底標示。三顆在手機窄螢幕上不能造成橫向捲動，配色維持暖暗護眼。場景存在 localStorage，舊設定沒有 mode 時當作 gaming。
- 切到 daily：立刻停止自動陪看並關閉後鏡頭。底部三顆按鈕改成「語音／聊聊」「拍一張給你看」「靜音／開啟聲音」。「拍一張給你看」只單次開啟後鏡頭，擷取一張最寬 576、品質 0.72 的 JPEG 以 look 路徑送出，完成或失敗後都把鏡頭關回去。
- 切到 life_assist：停止自動陪看，不會自動插話。底部三顆按鈕是「語音／聊聊」「看一下畫面」「靜音／開啟聲音」，只有使用者主動按才會看圖或回覆。畫面上方出現「專注提醒」選項：關閉、25 分鐘、45 分鐘。選定後在前端計時，時間到時如果使用者正在說話、等回覆或播報中就先等，空閒時用 speechSynthesis 以較小音量輕聲提醒喝水或休息一下，並在字幕顯示；不呼叫伺服器。提醒文字跟隨語言模式。離開 life_assist 就停止計時。
- 每次送出都帶上目前的 mode。
- gaming 場景維持 v1.1.0 的畫面與按鈕。遊戲中預設「純聲音省電模式」：深暖色、日系米灰極簡畫面。上方顯示角色名稱與柔和呼吸燈（待機、聽你說、看圖中、想一下、說話中），中間顯示最新一句回覆字幕，底部是三個單手拇指大按鈕：「語音／聊聊」（快路徑，不附圖）、「看一下畫面」（附壓縮截圖）、「自動陪看」開關。
- 對焦穩定（v1.2.1）：鏡頭剛開啟時（包括日常閒聊「拍一張給你看」單次啟動相機、或電玩陪玩／生活陪做第一次開後鏡頭），等約 400 毫秒讓 Android 後鏡頭自動對焦穩定，再擷取要送出的 JPEG；鏡頭已經開了一段時間就不用再等。
- 鏡頭預覽在純聲音模式縮到幾乎看不見，但 video 仍保留並持續播放，不要用 display:none；video 要 playsinline 和 muted。後鏡頭用 getUserMedia，facingMode 用 ideal environment。
- 打字輸入框與送出按鈕走快路徑；先打字再按「看一下畫面」會連同文字一起附圖送出。
- 設定抽屜：上傳 1 張圖片作為專屬形象，壓到最寬 256 px 的 JPEG 存在手機 localStorage；自訂角色名字；選 4 種個性；切換「形象卡片顯示」或「純聲音省電模式」（沒有形象時不能選形象卡片）；選裝置可用聲線；語速滑桿 0.8～1.4；音調滑桿 0.8～1.3；試聽按鈕。角色名字與個性隨每次送出一起傳給伺服器，形象圖不上傳。
- 折疊式「進階診斷」區塊，保留 4 項自檢、「一鍵跑完 4 項」、「手動拍照備援」與「產生 4 行結果」：
  1. 後鏡頭開啟：顯示實際鏡頭方向、解析度與送出用 JPEG 大小。
  2. 後鏡頭＋麥克風同時運作：錄音並確認鏡頭沒有停止，再實際跑一次按鍵錄音（只做硬體檢測，不把錄音送給 Muse），並標示是否支援語音辨識。
  3. 灰階差異閘門＋看圖路徑送圖：送一張圖，等回覆，顯示文字延遲與 sawImage。
  4. 語音輸入與播報：測 speechSynthesis 出聲、MediaRecorder 是否可用、快路徑文字延遲與首段語音延遲。

v2.1.0 升級重點（完全相容 v2.0.1、v2.0.0 與 v1.4.0 資料）：
- 新增「⬆️ 檢查更新與一鍵升級」（4 秒輕量檢查 GitHub Releases＋五語一鍵複製原地升級指令）、10 秒零權限體驗、`XBC1:...` 角色卡純文字分享碼、表情鎖定徽章與一鍵重刷全部表情（含 `forceRefreshSpec`）、輕量本機陪玩記憶（`memorySummary`）與去識別化診斷報告。
- 伺服器 `ping` 回傳 `version: "2.1.0"`。
- `generate_character_avatar` 另外接受選填欄位：`referenceImageUrl`（同源 blobs 主圖或 http(s) 網址）、`referenceImageDataUrl`（本機主圖壓縮成的 JPEG data URL，最長邊 ≤ 512 px）、`lockCharacterIdentity`（boolean）、`lockPrompt`（角色鎖定提示）、`visualPrompt`（角色外貌／畫風提示詞）。請讓請求 schema 保留這些欄位，不要丟掉。
- 生成表情（mood 不是 neutral，或 `lockCharacterIdentity` 為 true）且帶有 `referenceImageUrl` 或 `referenceImageDataUrl` 時，**必須鎖定參考圖中的原角色**：
  1. **優先使用 Muse 原生參考圖／圖生圖編輯參數**：把參考圖當成原角色依據，完全維持同一角色——相同的臉型、髮型、髮色、瞳色、服裝、配件、畫風、配色與構圖，只改變臉部表情與細微情緒動作來呈現目標心情。
  2. 若這個環境的生圖工具僅支援文生圖，先以多模態視覺讀取參考圖，抽取出極細緻且固定的角色外觀規格書（髮色髮型、瞳色、五官、服裝細節、配件、畫風、筆觸、背景色調），並寫入快取（依 `characterId`＋`referenceImageUrl` 快取，避免重複分析）。每次生表情時都把這份固定規格書原封不動拼入生圖 prompt，並只改表情描述。
  3. 若有 `visualPrompt` 或 `stylePrompt`，一併作為輔助鎖定。
- 成功回應請加上 `identityLock`，值為 `"reference-edit"`（參考圖編輯）、`"vision-spec-cache"`（視覺規格書快取）、`"prompt-anchor-only"`（只有提示詞錨點）或 `"none"`。完成後請在回覆中明確說明實際採用哪一種鎖定方式。
- 前端：主畫面與設定抽屜的介面文字全部支援 zh-TW／zh-CN／en／ja／ko 即時切換；單張表情生成中與完成的狀態文字顯示目標表情名稱（例如「正在生成「開心」表情…」、「已生成「開心」表情（15.9s）」），不再顯示「角色主圖」。
- 原地升級時保留既有 Space `blobs` 與角色卡，不要重建 Space。

v2.0.0 升級重點（完全相容 v1.4.0 資料）：
- 伺服器 `ping` 回傳 `version: "2.0.0"`；`sendBuddyTurn` 接受選填 `replyLanguage`（auto/zh-TW/zh-CN/en/ja/ko）與 `genre`（soulslike/rpg/shooter/puzzle/gacha）。
- `generate_character_avatar` 的 `mood` enum 支援 `["neutral", "happy", "excited", "thinking", "surprised", "teasing", "calm"]`，並於提示詞鎖定角色外觀一致性錨點，寫入 Space `blobs` 回傳同源 `blobUrl`。
- 前端具備五語自動跟隨（`navigator.languages`）、3 分頁設定抽屜（🎭 角色 / 🎙️ 語音 / ⚙️ 陪玩）、5 表情循序佇列生圖（可隨時停止）、5 種遊戲類型閘門預設、朗讀前文字淨化 `cleanForSpeech()`、4 張五語角色範本與離線／連續 5 次失敗 Fail-Fast 重試。

沿用 v1.4.0 既有規格：
7. generate_character_avatar：頁面用來生成一張角色主圖。請求 { "cardId": string, "name": string, "stylePrompt": string, "mood": "neutral" }，mood 可省略，預設 "neutral"，可接受 neutral、happy、excited、thinking、surprised、teasing，這是預留給未來多表情，v2.0.0 只生成主圖。請在這個 server action 裡直接使用 Muse Space 原生生圖能力畫一張正方形角色頭像，把圖片 bytes 用 ctx.blobs.put(key, bytes, { contentType }) 寫進這個 Space 的 blobs，再用 ctx.blobs.getUrl(key) 取得同源 URL。不要用 ctx.agent.spawnTask，不要寫 shared/，不要把圖片 base64 存進 SQLite，不要呼叫外部付費 API，也不要重建 Space。成功回 { "ok": true, "cardId", "mood", "blobUrl", "durationMs", "blobKey", "contentType", "bytes" }，blobUrl 必須是同源或文件相對的 blobs URL（例如 ./blobs/…）。失敗時不要丟例外，回 { "ok": false, "cardId", "mood", "error", "durationMs" }。durationMs 是這次生圖加寫入 blobs 的毫秒數。如果附上的 mobile-space/server/src/avatar-gen.ts 找不到你這個 Space 的原生生圖函式，請依 Space SDK 實際型別把它接到 findImageGenerator，其他流程不要改。生成的 blobUrl 之後重新開啟頁面仍要讀得到，不需要重建 Space。
sendBuddyTurn 另外接受可省略的 persona（最多 600 字，角色卡自訂的性格／口吻）。有帶且不是空白時，在任務提示詞的角色段落加上「角色卡設定（性格與口吻，優先於個性預設的描述）：…」；沒帶時提示詞與 v1.3.1 完全相同。persona 只用於組提示詞，不新增資料庫欄位。

頁面的角色卡、IndexedDB 圖片儲存與每張角色卡語音都在前端完成，不需要伺服器動作。設定抽屜裡有「角色卡」清單（切換、新增、複製、刪除、匯出 JSON、匯入 JSON）、「角色卡性格／口吻」、「招呼語／試聽句」、「外貌／風格提示詞」與「用 Muse 生成角色主圖」。生成中按鈕停用，並顯示「已經過 X.X 秒」；成功後顯示同源圖片與耗時；失敗或 90 秒逾時顯示錯誤並保留原本頭像。聲線區有語系快速篩選：全部、繁體中文、日文、简体中文、English；語速與音調範圍 0.6～1.6；「試聽語音」朗讀該角色卡的招呼語。

五、完成後
建置成功後告訴我 Space 名稱，並提醒我在手機的 Muse app 打開「小步陪玩」，允許相機與麥克風，把手機立在支架上用後鏡頭對著電視、掌機或電腦螢幕。如果建置失敗，請告訴我錯誤訊息，不要改成其他做法。

六、v1.2.2 自我檢查
建好後請確認：ping 回傳 1.4.0；在 Android Muse WebView 點「語音／聊聊」不會先卡約 6 秒，而是立刻聚焦輸入框並出現鍵盤麥克風提示；三種場景的第一顆大按鈕都是「語音／聊聊」；在不支援語音辨識的環境點它會聚焦輸入框並出現鍵盤麥克風提示；看圖送出的是最寬 576、品質 0.72 的 JPEG；預設場景是電玩陪玩；切到日常閒聊後鏡頭關閉、沒有自動插話；切到生活陪做後不會自動插話，但按「看一下畫面」仍會看圖；專注提醒選 25 或 45 分鐘後會倒數。

七、v2.0.0 自我檢查
請確認：ping 回傳 1.4.0；v1.3.1 的行為都還在（看圖回覆抵達後等待縮圖與計時消失、迷你預覽「收合預覽」按鈕深色高對比且不遮住送出、逾時或錯誤後角色回到待機、免手按與點擊打斷）。設定裡有預設角色卡「小步」，可以新增、複製、刪除角色卡，只剩一張時不能刪。匯出 JSON 後再匯入，角色卡內容相同；貼上壞掉的 JSON 會顯示錯誤，原本角色卡不變。切換角色卡後名字、頭像、聲線、語速與音調跟著換，重新整理後仍是同一張。按「用 Muse 生成角色主圖」後，回報 generate_character_avatar 是否成功、實際 durationMs，以及回傳的 blobUrl 是否能在手機上顯示；失敗時原本頭像不變。按「試聽語音」會用該角色卡的聲線、語速與音調朗讀招呼語。

---
