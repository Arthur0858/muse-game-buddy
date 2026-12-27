// 小步陪玩 v2.0.0：全站五語自動跟隨引擎（zh-TW / zh-CN / en / ja / ko）與預設日系 SVG 頭像。
// 不碰 DOM，可單元測試。

import type { LanguageMode } from "./speech";
import { EXTRA_I18N, type ExtraI18nKey } from "./i18n-extra";

export type { ExtraI18nKey } from "./i18n-extra";

export type UiLocale = "zh-TW" | "zh-CN" | "en" | "ja" | "ko";
export const UI_LOCALES: UiLocale[] = ["zh-TW", "zh-CN", "en", "ja", "ko"];

export const LOCALE_DISPLAY_NAMES: Record<UiLocale, string> = {
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

function mapTagToLocale(raw: string | null | undefined): UiLocale | null {
  const s = (raw ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!s) return null;
  if (s.startsWith("zh")) {
    if (/(^|-)(tw|hk|mo|hant)(-|$)/.test(s)) return "zh-TW";
    if (/(^|-)(cn|sg|my|hans)(-|$)/.test(s)) return "zh-CN";
    return "zh-TW";
  }
  if (s.startsWith("ja")) return "ja";
  if (s.startsWith("ko")) return "ko";
  if (s.startsWith("en")) return "en";
  return null;
}

/**
 * 掃描 navigator.languages（再退回 navigator.language），映射到五語之一。
 * 支援 zh-HK/zh-MO/zh-Hant -> zh-TW；zh-SG/zh-Hans/zh-CN -> zh-CN；ja* -> ja；ko* -> ko；其餘 -> en。
 */
export function detectPlayerLocale(
  languages?: readonly string[] | null,
  fallback?: string | null,
): UiLocale {
  if (Array.isArray(languages)) {
    for (const tag of languages) {
      const mapped = mapTagToLocale(tag);
      if (mapped) return mapped;
    }
  }
  const fb = mapTagToLocale(fallback);
  if (fb) return fb;
  return "en";
}

/** 結合使用者選擇的 languageMode 與裝置語系，決定最終介面與互動語系。 */
export function resolveEffectiveLocale(
  mode: LanguageMode | string | null | undefined,
  languages?: readonly string[] | null,
  fallback?: string | null,
): UiLocale {
  if (mode === "zh-TW" || mode === "zh-CN" || mode === "en" || mode === "ja" || mode === "ko") {
    return mode;
  }
  return detectPlayerLocale(languages, fallback);
}

/** 取得目前瀏覽器的完整偏好語系陣列（不碰 window 也能安全在測試環境呼叫）。 */
export function browserLanguagesList(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : [];
}

/** 預設日系溫潤內嵌 SVG 頭像（取代空白首字母圓圈，零網路、零外連）。 */
export const DEFAULT_AVATAR_SVG_DATA_URL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' +
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#f7ead9"/><stop offset="100%" stop-color="#e8d0b3"/>' +
      "</linearGradient></defs>" +
      '<rect width="160" height="160" rx="80" fill="url(#bg)"/>' +
      '<circle cx="80" cy="70" r="34" fill="#fff6eb"/>' +
      '<path d="M46 66c3-24 22-36 38-35 20 1 32 14 33 36-8-10-18-14-35-14-16 0-27 5-36 13z" fill="#5c4738"/>' +
      '<circle cx="68" cy="73" r="3.6" fill="#3a2d24"/><circle cx="92" cy="73" r="3.6" fill="#3a2d24"/>' +
      '<circle cx="61" cy="80" r="5" fill="#f2b5a7" opacity=".55"/><circle cx="99" cy="80" r="5" fill="#f2b5a7" opacity=".55"/>' +
      '<path d="M73 84c4 4 10 4 14 0" fill="none" stroke="#5c4738" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M42 142c5-24 21-35 38-35s33 11 38 35" fill="#c8a27a"/>' +
      '<path d="M62 114c6 7 30 7 36 0" fill="none" stroke="#f7ead9" stroke-width="3.5" stroke-linecap="round"/>' +
      "</svg>",
  );

export type I18nKey =
  | "lightIdle"
  | "lightListening"
  | "lightLooking"
  | "lightThinking"
  | "lightSpeaking"
  | "btnExpand"
  | "btnCompact"
  | "btnMore"
  | "btnSettings"
  | "btnClose"
  | "btnSend"
  | "btnCancelWait"
  | "btnRetryLast"
  | "btnHandsfreeOn"
  | "btnHandsfreeOff"
  | "btnLook"
  | "btnLookDaily"
  | "btnAutoWatchOn"
  | "btnAutoWatchOff"
  | "btnMute"
  | "btnUnmute"
  | "btnStopSpeech"
  | "tapToInterrupt"
  | "placeholderChat"
  | "modeGamingLabel"
  | "modeGamingShort"
  | "modeGamingHint"
  | "modeDailyLabel"
  | "modeDailyShort"
  | "modeDailyHint"
  | "modeLifeLabel"
  | "modeLifeShort"
  | "modeLifeHint"
  | "genreTitle"
  | "genreSoulslike"
  | "genreRpg"
  | "genreShooter"
  | "genrePuzzle"
  | "genreGacha"
  | "waitSending"
  | "waitLooking"
  | "waitComposing"
  | "quickHello"
  | "quickBoss"
  | "quickAvatar"
  | "offlineBanner"
  | "offlineBlocked"
  | "failFastMsg"
  | "storageMemoryWarn"
  | "permCameraDenied"
  | "permMicDenied"
  | "permFallbackText"
  | "settingsTitle"
  | "tabCharacter"
  | "tabVoice"
  | "tabPlay"
  | "cardsTitle"
  | "cardAdd"
  | "cardDuplicate"
  | "cardDelete"
  | "cardTemplatesTitle"
  | "cardNameLabel"
  | "cardPersonaLabel"
  | "cardGreetingLabel"
  | "cardStylePromptLabel"
  | "cardGenMainBtn"
  | "cardGenRunning"
  | "cardUploadMain"
  | "cardRemoveMain"
  | "exprTitle"
  | "exprGenAll"
  | "exprGenStop"
  | "exprGenOne"
  | "exprUpload"
  | "exprRemove"
  | "exprAllReady"
  | "exprProgress"
  | "jsonTitle"
  | "jsonExportOne"
  | "jsonExportAll"
  | "jsonCopy"
  | "jsonCopied"
  | "jsonImportPlaceholder"
  | "jsonImportBtn"
  | "voiceLangModeLabel"
  | "voiceLangAuto"
  | "voiceFilterLabel"
  | "voiceSelectLabel"
  | "voiceAutoPick"
  | "voiceRateLabel"
  | "voicePitchLabel"
  | "voiceTestBtn"
  | "voiceFallbackBadge"
  | "playHudLabel"
  | "playHudCompact"
  | "playLookFillerLabel"
  | "playSensitivityLabel"
  | "playPauseSecLabel"
  | "playFocusLabel"
  | "playDiagSummary"
  | "playClearCache"
  | "playCacheCleared"
  | "moonshineSlowHint"
  | "versionFooter"
  | ExtraI18nKey;

const BASE_I18N: Record<UiLocale, Record<Exclude<I18nKey, ExtraI18nKey>, string>> = {
  "zh-TW": {
    lightIdle: "待機",
    lightListening: "在聽",
    lightLooking: "看畫面",
    lightThinking: "思考中",
    lightSpeaking: "說話中",
    btnExpand: "展開",
    btnCompact: "極簡",
    btnMore: "更多",
    btnSettings: "設定",
    btnClose: "關閉",
    btnSend: "送出",
    btnCancelWait: "取消等待",
    btnRetryLast: "重試上一句",
    btnHandsfreeOn: "關閉免手按",
    btnHandsfreeOff: "開啟免手按",
    btnLook: "看一下畫面",
    btnLookDaily: "拍一張給你看",
    btnAutoWatchOn: "停自動陪看",
    btnAutoWatchOff: "自動陪看",
    btnMute: "靜音",
    btnUnmute: "取消靜音",
    btnStopSpeech: "打斷說話",
    tapToInterrupt: "點一下打斷說話",
    placeholderChat: "打字或用鍵盤麥克風跟角色說…",
    modeGamingLabel: "電玩陪玩",
    modeGamingShort: "激戰安靜",
    modeGamingHint: "開「自動陪看」後，激戰安靜、停頓或切場才開口。",
    modeDailyLabel: "日常閒聊",
    modeDailyShort: "不開鏡頭",
    modeDailyHint: "以傾聽和自然接話為主，平常不開鏡頭。",
    modeLifeLabel: "生活陪做",
    modeLifeShort: "問才開口",
    modeLifeHint: "安靜陪你做事，主動按「看一下畫面」或開口才回覆。",
    genreTitle: "遊戲節奏",
    genreSoulslike: "⚔️ 魂系",
    genreRpg: "📖 RPG",
    genreShooter: "🎯 射擊",
    genrePuzzle: "🧩 解謎",
    genreGacha: "✨ 抽卡",
    waitSending: "正在傳送…",
    waitLooking: "正在看畫面…",
    waitComposing: "快說完了…",
    quickHello: "👋 跟我打聲招呼",
    quickBoss: "🎮 我等等要打 Boss，幫我加油",
    quickAvatar: "✨ 幫我生一張專屬頭像",
    offlineBanner: "目前沒有網路連線，連上後就能繼續聊",
    offlineBlocked: "目前離線，請確認網路後再試一次",
    failFastMsg: "連線連續中斷，已停止等待。可以按「重試上一句」再試一次。",
    storageMemoryWarn: "本機圖片空間受限（暫存模式），建議改用「用 Muse 生成」存在 Space blobs。",
    permCameraDenied: "沒有鏡頭權限，請到系統設定開啟相機權限，或繼續用文字／語音聊。",
    permMicDenied: "沒有麥克風權限，請到系統設定開啟麥克風權限，或先用打字／鍵盤語音。",
    permFallbackText: "沒關係，現在也能直接打字聊天！",
    settingsTitle: "設定",
    tabCharacter: "🎭 角色",
    tabVoice: "🎙️ 語音",
    tabPlay: "⚙️ 陪玩",
    cardsTitle: "角色卡",
    cardAdd: "＋ 新增",
    cardDuplicate: "複製",
    cardDelete: "刪除",
    cardTemplatesTitle: "從內建範本快速加入",
    cardNameLabel: "角色名字",
    cardPersonaLabel: "性格與口吻",
    cardGreetingLabel: "預設招呼語",
    cardStylePromptLabel: "外貌／畫風提示詞（Muse 生圖用）",
    cardGenMainBtn: "✨ 用 Muse 生成角色主圖",
    cardGenRunning: "生成中",
    cardUploadMain: "上傳主圖",
    cardRemoveMain: "移除主圖",
    exprTitle: "5 種心情表情差分",
    exprGenAll: "✨ 一鍵補齊 5 表情",
    exprGenStop: "停止生成",
    exprGenOne: "✨ 生成",
    exprUpload: "上傳",
    exprRemove: "移除",
    exprAllReady: "5 種核心表情已齊全",
    exprProgress: "正在生成 {done}/{total}：{mood}（{sec}）",
    jsonTitle: "匯出／匯入角色卡 JSON",
    jsonExportOne: "匯出目前這張",
    jsonExportAll: "匯出全部",
    jsonCopy: "一鍵複製 JSON",
    jsonCopied: "已複製到剪貼簿",
    jsonImportPlaceholder: "貼上角色卡 JSON…",
    jsonImportBtn: "匯入 JSON",
    voiceLangModeLabel: "介面與互動語言",
    voiceLangAuto: "自動跟隨裝置（{detected}）",
    voiceFilterLabel: "聲線語系篩選",
    voiceSelectLabel: "角色聲線",
    voiceAutoPick: "自動挑選最佳聲線",
    voiceRateLabel: "語速",
    voicePitchLabel: "音調",
    voiceTestBtn: "▶ 試聽招呼語",
    voiceFallbackBadge: "此裝置無原聲線，已自動配對本機同語系聲線",
    playHudLabel: "極簡單手介面",
    playHudCompact: "預設開啟極簡陪玩 HUD",
    playLookFillerLabel: "看畫面先說一句過渡語",
    playSensitivityLabel: "免手按靈敏度",
    playPauseSecLabel: "說完停頓幾秒送出",
    playFocusLabel: "專注／休息提醒",
    playDiagSummary: "進階診斷（硬體檢測）",
    playClearCache: "清除暫存快取（不動角色卡）",
    playCacheCleared: "已清除暫存快取，角色卡與設定都保留。",
    moonshineSlowHint: "下載慢？可先用鍵盤語音或打字",
    versionFooter: "裝置：{device}｜版本 2.1.0｜場景：{mode}",
  },
  "zh-CN": {
    lightIdle: "待机",
    lightListening: "在听",
    lightLooking: "看画面",
    lightThinking: "思考中",
    lightSpeaking: "说话中",
    btnExpand: "展开",
    btnCompact: "极简",
    btnMore: "更多",
    btnSettings: "设置",
    btnClose: "关闭",
    btnSend: "发送",
    btnCancelWait: "取消等待",
    btnRetryLast: "重试上一句",
    btnHandsfreeOn: "关闭免手按",
    btnHandsfreeOff: "开启免手按",
    btnLook: "看一下画面",
    btnLookDaily: "拍一张给你看",
    btnAutoWatchOn: "停自动陪看",
    btnAutoWatchOff: "自动陪看",
    btnMute: "静音",
    btnUnmute: "取消静音",
    btnStopSpeech: "打断说话",
    tapToInterrupt: "点一下打断说话",
    placeholderChat: "打字或用键盘麦克风和角色说…",
    modeGamingLabel: "电玩陪玩",
    modeGamingShort: "激战安静",
    modeGamingHint: "开启“自动陪看”后，激战安静、停顿或切场才开口。",
    modeDailyLabel: "日常闲聊",
    modeDailyShort: "不开镜头",
    modeDailyHint: "以倾听和自然接话为主，平时不开镜头。",
    modeLifeLabel: "生活陪做",
    modeLifeShort: "问才开口",
    modeLifeHint: "安静陪你做事，主动按“看一下画面”或开口才回复。",
    genreTitle: "游戏节奏",
    genreSoulslike: "⚔️ 魂系",
    genreRpg: "📖 RPG",
    genreShooter: "🎯 射击",
    genrePuzzle: "🧩 解谜",
    genreGacha: "✨ 抽卡",
    waitSending: "正在发送…",
    waitLooking: "正在看画面…",
    waitComposing: "快说完了…",
    quickHello: "👋 跟我打声招呼",
    quickBoss: "🎮 我等下要打 Boss，帮我加油",
    quickAvatar: "✨ 帮我生成一张专属头像",
    offlineBanner: "当前没有网络连接，连上后就能继续聊",
    offlineBlocked: "当前离线，请确认网络后再试一次",
    failFastMsg: "连接连续中断，已停止等待。可以按“重试上一句”再试一次。",
    storageMemoryWarn: "本机图片空间受限（暂存模式），建议改用“用 Muse 生成”存在 Space blobs。",
    permCameraDenied: "没有镜头权限，请到系统设置开启相机权限，或继续用文字/语音聊。",
    permMicDenied: "没有麦克风权限，请到系统设置开启麦克风权限，或先用打字/键盘语音。",
    permFallbackText: "没关系，现在也能直接打字聊天！",
    settingsTitle: "设置",
    tabCharacter: "🎭 角色",
    tabVoice: "🎙️ 语音",
    tabPlay: "⚙️ 陪玩",
    cardsTitle: "角色卡",
    cardAdd: "＋ 新增",
    cardDuplicate: "复制",
    cardDelete: "删除",
    cardTemplatesTitle: "从内置模板快速加入",
    cardNameLabel: "角色名字",
    cardPersonaLabel: "性格与口吻",
    cardGreetingLabel: "默认招呼语",
    cardStylePromptLabel: "外貌/画风提示词（Muse 生图用）",
    cardGenMainBtn: "✨ 用 Muse 生成角色主图",
    cardGenRunning: "生成中",
    cardUploadMain: "上传主图",
    cardRemoveMain: "移除主图",
    exprTitle: "5 种心情表情差分",
    exprGenAll: "✨ 一键补齐 5 表情",
    exprGenStop: "停止生成",
    exprGenOne: "✨ 生成",
    exprUpload: "上传",
    exprRemove: "移除",
    exprAllReady: "5 种核心表情已齐全",
    exprProgress: "正在生成 {done}/{total}：{mood}（{sec}）",
    jsonTitle: "导出/导入角色卡 JSON",
    jsonExportOne: "导出当前这张",
    jsonExportAll: "导出全部",
    jsonCopy: "一键复制 JSON",
    jsonCopied: "已复制到剪贴板",
    jsonImportPlaceholder: "粘贴角色卡 JSON…",
    jsonImportBtn: "导入 JSON",
    voiceLangModeLabel: "界面与互动语言",
    voiceLangAuto: "自动跟随设备（{detected}）",
    voiceFilterLabel: "声线语系筛选",
    voiceSelectLabel: "角色声线",
    voiceAutoPick: "自动挑选最佳声线",
    voiceRateLabel: "语速",
    voicePitchLabel: "音调",
    voiceTestBtn: "▶ 试听招呼语",
    voiceFallbackBadge: "此设备无原声线，已自动配对本机同语系声线",
    playHudLabel: "极简单手界面",
    playHudCompact: "默认开启极简陪玩 HUD",
    playLookFillerLabel: "看画面先说一句过渡语",
    playSensitivityLabel: "免手按灵敏度",
    playPauseSecLabel: "说完停顿几秒发送",
    playFocusLabel: "专注/休息提醒",
    playDiagSummary: "进阶诊断（硬件检测）",
    playClearCache: "清除暂存缓存（不动角色卡）",
    playCacheCleared: "已清除暂存缓存，角色卡与设置都保留。",
    moonshineSlowHint: "下载慢？可先用键盘语音或打字",
    versionFooter: "设备：{device}｜版本 2.1.0｜场景：{mode}",
  },
  en: {
    lightIdle: "Idle",
    lightListening: "Listening",
    lightLooking: "Looking",
    lightThinking: "Thinking",
    lightSpeaking: "Speaking",
    btnExpand: "Full",
    btnCompact: "Compact",
    btnMore: "More",
    btnSettings: "Settings",
    btnClose: "Close",
    btnSend: "Send",
    btnCancelWait: "Cancel",
    btnRetryLast: "Retry last",
    btnHandsfreeOn: "Stop Hands-Free",
    btnHandsfreeOff: "Start Hands-Free",
    btnLook: "Look at Screen",
    btnLookDaily: "Snap a Photo",
    btnAutoWatchOn: "Stop Auto-Watch",
    btnAutoWatchOff: "Auto-Watch",
    btnMute: "Mute",
    btnUnmute: "Unmute",
    btnStopSpeech: "Interrupt",
    tapToInterrupt: "Tap to interrupt",
    placeholderChat: "Type or use keyboard mic…",
    modeGamingLabel: "Gaming",
    modeGamingShort: "Quiet in fights",
    modeGamingHint: "Auto-Watch stays quiet during intense action and speaks on pauses.",
    modeDailyLabel: "Daily Chat",
    modeDailyShort: "Camera off",
    modeDailyHint: "Relaxed everyday chat without keeping the camera on.",
    modeLifeLabel: "Sidekick",
    modeLifeShort: "On demand",
    modeLifeHint: "Quiet company while you study or cook; speaks only when asked.",
    genreTitle: "Game Pace",
    genreSoulslike: "⚔️ Soulslike",
    genreRpg: "📖 RPG",
    genreShooter: "🎯 Shooter",
    genrePuzzle: "🧩 Puzzle",
    genreGacha: "✨ Gacha",
    waitSending: "Sending…",
    waitLooking: "Looking at screen…",
    waitComposing: "Almost ready…",
    quickHello: "👋 Say hi to me",
    quickBoss: "🎮 Boss fight coming up—cheer me on!",
    quickAvatar: "✨ Generate my character portrait",
    offlineBanner: "You are offline. Reconnect to keep chatting.",
    offlineBlocked: "You appear offline. Check your connection and try again.",
    failFastMsg: "Connection lost repeatedly. Stopped waiting—tap Retry to send again.",
    storageMemoryWarn: "Local image storage is limited (memory fallback). Use Muse Generate to save in Space blobs.",
    permCameraDenied: "Camera permission denied. Enable it in system settings or keep chatting by text/voice.",
    permMicDenied: "Microphone permission denied. Enable it in settings or use text/keyboard voice.",
    permFallbackText: "No worries—you can chat by text right away!",
    settingsTitle: "Settings",
    tabCharacter: "🎭 Character",
    tabVoice: "🎙️ Voice",
    tabPlay: "⚙️ Play",
    cardsTitle: "Character Cards",
    cardAdd: "+ New",
    cardDuplicate: "Duplicate",
    cardDelete: "Delete",
    cardTemplatesTitle: "Quick-Add Built-in Templates",
    cardNameLabel: "Character Name",
    cardPersonaLabel: "Persona & Tone",
    cardGreetingLabel: "Default Greeting",
    cardStylePromptLabel: "Appearance / Style Prompt (for Muse)",
    cardGenMainBtn: "✨ Generate Portrait with Muse",
    cardGenRunning: "Generating",
    cardUploadMain: "Upload Image",
    cardRemoveMain: "Remove Image",
    exprTitle: "5 Mood Expressions",
    exprGenAll: "✨ Generate Missing 5 Moods",
    exprGenStop: "Stop Queue",
    exprGenOne: "✨ Gen",
    exprUpload: "Upload",
    exprRemove: "Remove",
    exprAllReady: "All 5 core expressions ready",
    exprProgress: "Generating {done}/{total}: {mood} ({sec})",
    jsonTitle: "Export / Import Card JSON",
    jsonExportOne: "Export Current",
    jsonExportAll: "Export All",
    jsonCopy: "Copy JSON",
    jsonCopied: "Copied to clipboard",
    jsonImportPlaceholder: "Paste character card JSON…",
    jsonImportBtn: "Import JSON",
    voiceLangModeLabel: "UI & Reply Language",
    voiceLangAuto: "Follow Device ({detected})",
    voiceFilterLabel: "Voice Language Filter",
    voiceSelectLabel: "Voice",
    voiceAutoPick: "Auto-pick best voice",
    voiceRateLabel: "Rate",
    voicePitchLabel: "Pitch",
    voiceTestBtn: "▶ Preview Voice",
    voiceFallbackBadge: "Saved voice unavailable here; auto-matched a local voice",
    playHudLabel: "Compact One-Hand HUD",
    playHudCompact: "Use compact companion HUD by default",
    playLookFillerLabel: "Play quick filler phrase while looking",
    playSensitivityLabel: "Hands-Free Sensitivity",
    playPauseSecLabel: "Silence before sending (sec)",
    playFocusLabel: "Focus / Break Reminder",
    playDiagSummary: "Diagnostics (Hardware Check)",
    playClearCache: "Clear Temp Cache (Keep Cards)",
    playCacheCleared: "Temp cache cleared. Character cards and settings are intact.",
    moonshineSlowHint: "Slow download? Use keyboard voice or type for now",
    versionFooter: "Device: {device} | v2.1.0 | Mode: {mode}",
  },
  ja: {
    lightIdle: "待機",
    lightListening: "聞き取り中",
    lightLooking: "画面確認",
    lightThinking: "考え中",
    lightSpeaking: "話し中",
    btnExpand: "展開",
    btnCompact: "シンプル",
    btnMore: "その他",
    btnSettings: "設定",
    btnClose: "閉じる",
    btnSend: "送信",
    btnCancelWait: "キャンセル",
    btnRetryLast: "もう一度送る",
    btnHandsfreeOn: "ハンズフリー終了",
    btnHandsfreeOff: "ハンズフリー開始",
    btnLook: "画面を見る",
    btnLookDaily: "写真を撮って見せる",
    btnAutoWatchOn: "自動見守り停止",
    btnAutoWatchOff: "自動見守り",
    btnMute: "ミュート",
    btnUnmute: "ミュート解除",
    btnStopSpeech: "読み上げ停止",
    tapToInterrupt: "タップして割り込む",
    placeholderChat: "入力またはキーボード音声で話しかける…",
    modeGamingLabel: "ゲーム伴走",
    modeGamingShort: "激戦中は静か",
    modeGamingHint: "自動見守りON時、戦闘中は静かに見守り、落ち着いた時に声をかけます。",
    modeDailyLabel: "日常トーク",
    modeDailyShort: "カメラOFF",
    modeDailyHint: "普段はカメラを使わず、のんびり雑談します。",
    modeLifeLabel: "作業お供",
    modeLifeShort: "呼んだ時だけ",
    modeLifeHint: "勉強や料理のそばで静かに待機。聞いた時だけ答えます。",
    genreTitle: "ゲームテンポ",
    genreSoulslike: "⚔️ ソウル系",
    genreRpg: "📖 RPG",
    genreShooter: "🎯 FPS/TPS",
    genrePuzzle: "🧩 パズル",
    genreGacha: "✨ ガチャ",
    waitSending: "送信中…",
    waitLooking: "画面を見てるよ…",
    waitComposing: "もう少しで話せるよ…",
    quickHello: "👋 まずは挨拶して！",
    quickBoss: "🎮 これからボス戦、応援して！",
    quickAvatar: "✨ 専用アイコンを生成して",
    offlineBanner: "オフラインです。接続が戻ると会話できます。",
    offlineBlocked: "オフラインのため送信できません。接続を確認してください。",
    failFastMsg: "通信エラーが続いたため待機を中止しました。「もう一度送る」で再試行できます。",
    storageMemoryWarn: "端末の画像保存容量が制限中です。Space blobs保存の「Museで生成」がおすすめです。",
    permCameraDenied: "カメラ権限がありません。設定から許可するか、テキスト/音声で続けてください。",
    permMicDenied: "マイク権限がありません。設定から許可するか、テキスト入力を使ってください。",
    permFallbackText: "大丈夫、テキスト入力でもすぐ話せます！",
    settingsTitle: "設定",
    tabCharacter: "🎭 キャラ",
    tabVoice: "🎙️ 音声",
    tabPlay: "⚙️ 伴走",
    cardsTitle: "キャラカード",
    cardAdd: "＋ 新規",
    cardDuplicate: "複製",
    cardDelete: "削除",
    cardTemplatesTitle: "テンプレートから追加",
    cardNameLabel: "キャラ名",
    cardPersonaLabel: "性格・口調",
    cardGreetingLabel: "挨拶メッセージ",
    cardStylePromptLabel: "見た目・画風プロンプト（Muse生成用）",
    cardGenMainBtn: "✨ Museでキャラ画像を生成",
    cardGenRunning: "生成中",
    cardUploadMain: "画像を選ぶ",
    cardRemoveMain: "画像を削除",
    exprTitle: "5種類の表情差分",
    exprGenAll: "✨ 足りない5表情を一括生成",
    exprGenStop: "生成を停止",
    exprGenOne: "✨ 生成",
    exprUpload: "選択",
    exprRemove: "削除",
    exprAllReady: "5種類の表情が揃っています",
    exprProgress: "{done}/{total} 生成中：{mood}（{sec}）",
    jsonTitle: "カードJSONの書き出し・読み込み",
    jsonExportOne: "このカードを出力",
    jsonExportAll: "すべて出力",
    jsonCopy: "JSONをコピー",
    jsonCopied: "コピーしました",
    jsonImportPlaceholder: "キャラカードJSONを貼り付け…",
    jsonImportBtn: "JSONを読み込む",
    voiceLangModeLabel: "UI・応答言語",
    voiceLangAuto: "端末に合わせる（{detected}）",
    voiceFilterLabel: "音声の言語フィルタ",
    voiceSelectLabel: "音声ボイス",
    voiceAutoPick: "最適な音声を自動選択",
    voiceRateLabel: "話す速さ",
    voicePitchLabel: "声の高さ",
    voiceTestBtn: "▶ 音声をテスト",
    voiceFallbackBadge: "元の音声が見つからないため、同じ言語のローカル音声に切替えました",
    playHudLabel: "片手シンプルHUD",
    playHudCompact: "シンプル伴走画面をデフォルトにする",
    playLookFillerLabel: "画面を見る前にひとこと挟む",
    playSensitivityLabel: "ハンズフリー感度",
    playPauseSecLabel: "話し終わり待機（秒）",
    playFocusLabel: "集中・休憩リマインダー",
    playDiagSummary: "詳細診断（ハードウェア確認）",
    playClearCache: "一時キャッシュ削除（カード維持）",
    playCacheCleared: "一時キャッシュを削除しました。キャラカードはそのままです。",
    moonshineSlowHint: "読込が遅い場合はキーボード音声や入力が使えます",
    versionFooter: "端末：{device}｜v2.1.0｜モード：{mode}",
  },
  ko: {
    lightIdle: "대기",
    lightListening: "듣는 중",
    lightLooking: "화면 확인",
    lightThinking: "생각 중",
    lightSpeaking: "말하는 중",
    btnExpand: "펼치기",
    btnCompact: "심플",
    btnMore: "더보기",
    btnSettings: "설정",
    btnClose: "닫기",
    btnSend: "보내기",
    btnCancelWait: "취소",
    btnRetryLast: "다시 보내기",
    btnHandsfreeOn: "핸즈프리 끄기",
    btnHandsfreeOff: "핸즈프리 켜기",
    btnLook: "화면 보기",
    btnLookDaily: "사진 찍어 보여주기",
    btnAutoWatchOn: "자동 관전 끄기",
    btnAutoWatchOff: "자동 관전",
    btnMute: "음소거",
    btnUnmute: "음소거 해제",
    btnStopSpeech: "말 멈추기",
    tapToInterrupt: "탭하여 말 끊기",
    placeholderChat: "입력하거나 키보드 마이크로 말해보세요…",
    modeGamingLabel: "게임 동반",
    modeGamingShort: "전투 중 조용히",
    modeGamingHint: "자동 관전을 켜면 전투 중엔 조용히 보고 멈출 때 말을 걸어요.",
    modeDailyLabel: "일상 수다",
    modeDailyShort: "카메라 꺼짐",
    modeDailyHint: "카메라 없이 편하게 일상 대화를 나눠요.",
    modeLifeLabel: "생활 메이트",
    modeLifeShort: "부를 때만",
    modeLifeHint: "공부나 요리 옆에서 조용히 있다가 물어볼 때만 답해요.",
    genreTitle: "게임 템포",
    genreSoulslike: "⚔️ 소울류",
    genreRpg: "📖 RPG",
    genreShooter: "🎯 슈팅",
    genrePuzzle: "🧩 퍼즐",
    genreGacha: "✨ 가챠",
    waitSending: "보내는 중…",
    waitLooking: "화면 보는 중…",
    waitComposing: "거의 다 됐어…",
    quickHello: "👋 나한테 인사해 줘",
    quickBoss: "🎮 곧 보스전이야, 응원해 줘!",
    quickAvatar: "✨ 내 캐릭터 프로필 생성해 줘",
    offlineBanner: "오프라인 상태입니다. 연결되면 다시 대화할 수 있어요.",
    offlineBlocked: "오프라인 상태라 보낼 수 없어요. 네트워크를 확인해 주세요.",
    failFastMsg: "연결이 계속 끊겨 대기를 중단했어요. '다시 보내기'를 눌러 재시도하세요.",
    storageMemoryWarn: "로컬 이미지 저장공간이 제한되어 있습니다. Space blobs에 저장되는 'Muse로 생성'을 권장해요.",
    permCameraDenied: "카메라 권한이 거부되었어요. 설정에서 허용하거나 텍스트/음성으로 계속 대화하세요.",
    permMicDenied: "마이크 권한이 거부되었어요. 설정에서 허용하거나 텍스트 입력을 사용해 주세요.",
    permFallbackText: "괜찮아요, 지금 바로 텍스트로 대화할 수 있어요!",
    settingsTitle: "설정",
    tabCharacter: "🎭 캐릭터",
    tabVoice: "🎙️ 음성",
    tabPlay: "⚙️ 플레이",
    cardsTitle: "캐릭터 카드",
    cardAdd: "+ 추가",
    cardDuplicate: "복제",
    cardDelete: "삭제",
    cardTemplatesTitle: "내장 템플릿으로 빠르게 추가",
    cardNameLabel: "캐릭터 이름",
    cardPersonaLabel: "성격 및 말투",
    cardGreetingLabel: "기본 인사말",
    cardStylePromptLabel: "외형/화풍 프롬프트 (Muse 생성용)",
    cardGenMainBtn: "✨ Muse로 대표 이미지 생성",
    cardGenRunning: "생성 중",
    cardUploadMain: "이미지 업로드",
    cardRemoveMain: "이미지 제거",
    exprTitle: "5가지 감정 표정",
    exprGenAll: "✨ 없는 5표정 한 번에 생성",
    exprGenStop: "생성 중지",
    exprGenOne: "✨ 생성",
    exprUpload: "업로드",
    exprRemove: "제거",
    exprAllReady: "핵심 5가지 표정이 모두 준비됐어요",
    exprProgress: "{done}/{total} 생성 중: {mood} ({sec})",
    jsonTitle: "캐릭터 카드 JSON 내보내기/가져오기",
    jsonExportOne: "현재 카드 내보내기",
    jsonExportAll: "전체 내보내기",
    jsonCopy: "JSON 복사",
    jsonCopied: "클립보드에 복사됨",
    jsonImportPlaceholder: "캐릭터 카드 JSON 붙여넣기…",
    jsonImportBtn: "JSON 가져오기",
    voiceLangModeLabel: "인터페이스 및 응답 언어",
    voiceLangAuto: "기기 언어 따라가기 ({detected})",
    voiceFilterLabel: "음성 언어 필터",
    voiceSelectLabel: "캐릭터 음성",
    voiceAutoPick: "최적 음성 자동 선택",
    voiceRateLabel: "말하기 속도",
    voicePitchLabel: "음높이",
    voiceTestBtn: "▶ 인사말 미리듣기",
    voiceFallbackBadge: "저장된 음성이 없어 같은 언어의 로컬 음성으로 자동 연결됨",
    playHudLabel: "한 손 심플 HUD",
    playHudCompact: "심플 동반 HUD를 기본으로 사용",
    playLookFillerLabel: "화면 보기 전 짧은 추임새 말하기",
    playSensitivityLabel: "핸즈프리 감도",
    playPauseSecLabel: "말 끝난 후 전송 대기(초)",
    playFocusLabel: "집중/휴식 알림",
    playDiagSummary: "고급 진단 (하드웨어 점검)",
    playClearCache: "임시 캐시 정리 (카드 유지)",
    playCacheCleared: "임시 캐시를 정리했어요. 캐릭터 카드와 설정은 유지됩니다.",
    moonshineSlowHint: "다운로드가 느리면 키보드 음성이나 텍스트를 먼저 써 보세요",
    versionFooter: "기기: {device} | v2.1.0 | 모드: {mode}",
  },
};

/** v2.1.0：合併主畫面與抽屜補齊的五語字串。 */
export const I18N: Record<UiLocale, Record<I18nKey, string>> = {
  "zh-TW": { ...BASE_I18N["zh-TW"], ...EXTRA_I18N["zh-TW"] },
  "zh-CN": { ...BASE_I18N["zh-CN"], ...EXTRA_I18N["zh-CN"] },
  en: { ...BASE_I18N.en, ...EXTRA_I18N.en },
  ja: { ...BASE_I18N.ja, ...EXTRA_I18N.ja },
  ko: { ...BASE_I18N.ko, ...EXTRA_I18N.ko },
};

export function t(locale: UiLocale, key: I18nKey, vars?: Record<string, string | number>): string {
  const dict = I18N[locale] ?? I18N.en;
  let out = dict[key] ?? I18N.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replace(new RegExp("\{" + k + "\}", "g"), String(v));
    }
  }
  return out;
}
