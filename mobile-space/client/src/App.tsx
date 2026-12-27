// 小步陪玩：手機版 v1.2.0 電玩＋生活多場景陪伴版頁面。語言模式預設 auto，不鎖定繁體中文。
//
// v1.2.0 頂部三段式場景切換：🎮 電玩陪玩（gaming，預設）／💬 日常閒聊（daily）／☕ 生活陪做（life_assist）。
// - daily：切換時關鏡頭、停自動陪看；「拍一張給你看」只單次開鏡頭，拍完就關。
// - life_assist：關閉自動插話，只有主動按「看一下畫面」或「按住說話」才回覆；可選 25／45 分鐘專注提醒（純前端）。
//
// 遊戲中預設「純聲音省電模式」：只顯示角色名稱、呼吸燈、最新一句字幕與底部三大單手按鈕。
// - 按住聊聊：快路徑，不附圖（Seeker 實測純文字回覆約 4.5 秒）。按住錄音、放開送出；也可打字。
// - 看一下畫面：看圖路徑，附一張最寬 384、品質 0.55 的壓縮 JPEG。
// - 自動陪看：灰階差異閘門，冷卻 25 秒、每分鐘最多 2 次。
// 回覆用瀏覽器內建 speechSynthesis 逐句播報；玩家一按說話或送出新提問就立刻靜音（barge-in）。
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { Actions } from "../../server/src/actions";
import { DEFAULT_GATE_RULES, GAME_GENRES, decideGate, effectiveRulesWithEco, initialGateState, rulesForGameGenre, shouldSuggestBatterySaver, type GameGenreId, type GateDecision, type GateState } from "./core/gate";
import {
  AVATAR_MAX_WIDTH,
  PRESETS,
  loadCharacter,
  normalizeCharacter,
  saveCharacter,
  type CharacterSettings,
  type DisplayMode,
  type LanguageMode,
  type PresetId,
} from "./core/character";
import {
  COMPANION_MODES,
  FOCUS_OPTIONS,
  MODE_LABELS,
  autoWatchAllowedNow,
  focusRemainingMs,
  focusReminderText,
  initialFocus,
  modePolicy,
  planModeSwitch,
  restartFocus,
  setFocusMinutes,
  tickFocus,
  type CompanionMode,
  type FocusMinutes,
  type FocusState,
} from "./core/modes";
import {
  KEYBOARD_VOICE_HINT,
  NATIVE_SPEECH_HINT,
  SEND_JPEG_MAX_WIDTH,
  SEND_JPEG_QUALITY,
  focusSettleWaitMs,
  listenOnce,
  voiceChatStrategy,
  cameraAlive,
  captureJpeg,
  compressImageFile,
  errorText,
  grabGrayThumb,
  now,
  openBackCamera,
  openMic,
  recordFor,
  speechRecognitionCtor,
  startHoldRecording,
  stopStream,
  type DiagResult,
  type HoldRecording,
  type VoiceClip,
} from "./core/media";
import { LIMITS, buildTurnPayload, type Trigger, type TurnPath } from "./core/payload";
import {
  PITCH_MAX,
  PITCH_MIN,
  RATE_MAX,
  RATE_MIN,
  LANGUAGE_LABELS,
  LANGUAGE_MODES,
  filterVoicesByLanguage,
  modeToLocale,
  normalizeLocale,
  autoPickVoiceForUiLocale,
  pickBestVoiceDetailed,
  hfUnmuteDelayMs,
  probeNativeMuseVoice,
  shouldUseKeyboardVoiceFallback,
  SPEECH_START_TIMEOUT_MS,
  speakFallback,
  speechPlayer,
  waitForVoices,
  type VoiceLike,
} from "./core/speech";
import { STYLE } from "./style";
// v1.3.0 路線 A：極簡 HUD、看圖等待回饋、情緒前綴、免手按
import { MOODS, MOOD_LABELS, parseMood, pickExpression, type Mood } from "./core/mood";
import { loadPrefs, savePrefs, type RouteAPrefs } from "./core/prefs";
import { HF_TEXT, POLL_MAX_CONSECUTIVE_FAILURES, nextPollFailureCount, pickLookFiller, pollDelayMs, settleTurnUi, shouldFailFast, uiLanguage, waitStageKey, waitedSeconds, type TurnOutcome } from "./core/poll";
import { parseVoiceCommand } from "./core/commands";
import { PAUSE_MAX_SEC, PAUSE_MIN_SEC, SENSITIVITIES, SENSITIVITY_LABELS } from "./core/vad";
import { startHandsfree, type HandsfreeSession } from "./core/handsfree";
import { formatDiagnostics, runHandsfreeDiagnostics, type ProbeLine } from "./core/handsfree-diag";
import { compressImageFile as compressExpressionFile } from "./core/media";
// v1.4.0：多角色卡、IndexedDB 圖片儲存、Muse 生圖狀態
import {
  CARD_EXPRESSION_KEYS,
  CARD_EXPRESSION_LABELS,
  CARD_TEMPLATES,
  VOICE_LANG_FILTERS,
  createCardFromTemplate,
  VOICE_LANG_FILTER_LABELS,
  addCard,
  deleteCard,
  duplicateCard,
  exportLibrary,
  expressionsForMoods,
  idbKeyOf,
  importLibrary,
  isIdbRef,
  loadLibrary,
  personaForServer,
  defaultPersonaFor,
  removeCardExpression,
  saveLibrary,
  selectCard,
  selectedCard,
  updateCard,
  type CardExpressionKey,
  type CardLibrary,
  type CardPatch,
  type CharacterCard,
  type VoiceLangFilter,
} from "./core/cards";
import { loadImageRefs, openImageStore, pruneImages, stashCardImages, type ImageStore } from "./core/card-images";
import {
  AVATAR_CLIENT_TIMEOUT_MS,
  IDLE_AVATAR_GEN,
  avatarGenTimedOut,
  beginAvatarGen,
  checkAvatarGenResponse,
  finishAvatarGenError,
  finishAvatarGenOk,
  tickAvatarGen,
  withClientTimeout,
  CORE_EXPRESSION_MOODS,
  IDLE_BATCH_AVATAR_GEN,
  missingCoreMoods,
  runExpressionBatch,
  type AvatarGenUi,
  type BatchAvatarGenUi,
  type CoreExpressionMood,
  beginExpressionGen,
  buildExpressionGenPayload,
  finishExpressionGenOk,
  formatSeconds,
} from "./core/avatar-gen-ui";
import {
  DEFAULT_AVATAR_SVG_DATA_URL,
  LOCALE_DISPLAY_NAMES,
  browserLanguagesList,
  detectPlayerLocale,
  resolveEffectiveLocale,
  t as i18nText,
  UI_LOCALES,
  type UiLocale,
} from "./core/i18n";
import { t210 } from "./core/i18n-v210";
import { APP_VERSION, buildInPlaceUpgradePrompt, checkLatestRelease, type ReleaseCheckResult } from "./core/upgrade";
import { getQuickDemoTurn, isFirstRun, markOnboarded } from "./core/onboarding";
import { decodeCardShareCode, encodeCardShareCode } from "./core/share-card";
import { clearCompanionMemory, formatMemoryContext, loadCompanionMemory, saveCompanionMemory, type CompanionMemory } from "./core/memory";
import { buildAnonymizedDiagnostics } from "./core/diagnostics";
import { EXTRA_I18N, type ExtraI18nKey } from "./core/i18n-extra";
import { STORAGE_KEY } from "./core/character";
import { PREFS_KEY } from "./core/prefs";

const FIELDS = actionFields<typeof Actions>();

/** 語音辨識語言：指定語言模式用該語系；auto 用瀏覽器語系，沒有就用 en-US。 */
function recognitionLangFor(c: CharacterSettings): string {
  const fixed = modeToLocale(c.language);
  if (fixed) return fixed;
  const langs = browserLanguagesList();
  return langs[0] ?? (typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US");
}

const PREVIEW_LINES: Record<LanguageMode, string> = {
  auto: "",
  "zh-TW": "嗨，我是{name}。今天想玩什麼？我在旁邊陪你。",
  "zh-CN": "嗨，我是{name}。今天想玩什么？我在旁边陪你。",
  en: "Hi, I'm {name}. What are we playing today? I'm right here with you.",
  ja: "やあ、{name}だよ。今日は何を遊ぶ？そばで見てるね。",
  ko: "안녕, 나는 {name}. 오늘은 뭐 할까? 옆에서 같이 볼게.",
};

/** 試聽句子：固定語言用該語言；auto 用瀏覽器語系挑一句。 */
function previewLine(c: CharacterSettings): string {
  const loc = resolveEffectiveLocale(c.language, browserLanguagesList(), typeof navigator !== "undefined" ? navigator.language : null);
  return PREVIEW_LINES[loc].replace("{name}", c.name);
}


const RULES = DEFAULT_GATE_RULES;

/** v2.0.1：內建預設招呼語（各語言版本），顯示時依介面語言換成同語言版本；使用者自訂的招呼語不動。 */
const DEFAULT_GREETINGS: Record<string, ExtraI18nKey> = {};
for (const k of ["presetHotbloodGreeting", "presetGentleGreeting", "presetSnarkGreeting", "presetCalmGreeting"] as ExtraI18nKey[]) {
  for (const loc of UI_LOCALES) DEFAULT_GREETINGS[EXTRA_I18N[loc][k]] = k;
}
for (const tpl of CARD_TEMPLATES) {
  for (const loc of UI_LOCALES) DEFAULT_GREETINGS[tpl.locales[loc].greeting] = tpl.id === "blaze" ? "presetHotbloodGreeting" : tpl.id === "sora" ? "presetSnarkGreeting" : tpl.id === "zero" ? "presetCalmGreeting" : "presetGentleGreeting";
}
function localizedGreeting(locale: UiLocale, greeting: string | null | undefined): string {
  const g = (greeting ?? "").trim();
  const key = DEFAULT_GREETINGS[g];
  return key ? i18nText(locale, key) : (greeting ?? "");
}

const EXPR_LABEL_KEYS: Record<string, ExtraI18nKey> = {
  neutral: "exprNeutral",
  happy: "exprHappy",
  excited: "exprExcited",
  thinking: "exprThinking",
  surprised: "exprSurprised",
  teasing: "exprTeasing",
  calm: "exprCalm",
};
function exprLabel(locale: UiLocale, m: string): string {
  const k = EXPR_LABEL_KEYS[m];
  return k ? i18nText(locale, k) : m;
}
const PRESET_LABEL_KEYS: Record<string, ExtraI18nKey> = { hotblood: "presetHotblood", gentle: "presetGentle", snark: "presetSnark", calm: "presetCalm" };
const PRESET_PERSONA_KEYS: Record<string, ExtraI18nKey> = { hotblood: "presetHotbloodPersona", gentle: "presetGentlePersona", snark: "presetSnarkPersona", calm: "presetCalmPersona" };
function presetLabel(locale: UiLocale, id: string | null | undefined, fallback: string): string {
  const k = id ? PRESET_LABEL_KEYS[id] : undefined;
  return k ? i18nText(locale, k) : fallback;
}


type Light = "idle" | "listening" | "looking" | "thinking" | "speaking";
const LIGHT_LABEL: Record<Light, string> = { idle: "待機", listening: "聽你說", looking: "看圖中", thinking: "想一下", speaking: "說話中" };

type TurnResult = {
  turnId: number;
  reply: string | null;
  sawImage: string | null;
  heardAudio: string | null;
  textMs: number | null;
  firstVoiceMs: number | null;
  error: string | null;
};

type SendInput = {
  path: TurnPath;
  trigger?: Trigger;
  text?: string;
  imageBase64?: string | null;
  audio?: { base64: string; mimeType: string } | null;
  speak?: boolean;
};

const IDLE: DiagResult = { status: "IDLE", message: "尚未測試", ms: null };
const CHECKS = [
  { key: "camera", title: "1. 後鏡頭開啟＋擷取 JPEG" },
  { key: "mic", title: "2. 後鏡頭＋麥克風同時運作（MediaRecorder 錄音硬體檢測）" },
  { key: "gate", title: "3. 灰階差異閘門＋看圖路徑送圖" },
  { key: "voice", title: "4. 語音輸入與播報" },
] as const;
type CheckKey = (typeof CHECKS)[number]["key"];

function statusLabel(s: DiagResult["status"]): string {
  return s === "IDLE" ? "未測" : s === "RUNNING" ? "測試中" : s;
}

function kb(bytes: number): string {
  return (bytes / 1024).toFixed(1) + " KB";
}

export function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const gateState = useRef<GateState>(initialGateState());
  const gateTimer = useRef<number | null>(null);
  const holdRef = useRef<HoldRecording | null>(null);
  const holdStarting = useRef(false);
  const holdReleased = useRef(false);
  const holdPath = useRef<TurnPath>("chat");
  const holdGen = useRef(0);
  const characterRef = useRef<CharacterSettings | null>(null);
  const focusRef = useRef<FocusState>(initialFocus(0));
  const gateOnRef = useRef(false);
  const cameraOnRef = useRef(false);
  const mutedRef = useRef(false);
  const activityRef = useRef({ busy: false, holding: false });
  const seq = useRef(0);
  // v1.2.1：鏡頭開啟時間（對焦穩定等待）與打字輸入框（語音／聊聊聚焦用）
  const cameraOpenedAt = useRef<number | null>(null);
  const typedInputRef = useRef<HTMLInputElement | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);

  const [character, setCharacter] = useState<CharacterSettings>(() => loadCharacter(typeof localStorage !== "undefined" ? localStorage : null));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"character" | "voice" | "play">("character");
  // v2.1.0 states: upgrade, onboarding, share-card, lock badge, memory, eco, anon-diag
  const [releaseInfo, setReleaseInfo] = useState<ReleaseCheckResult | null>(null);
  const [checkingRelease, setCheckingRelease] = useState(false);
  const [upgradeCopied, setUpgradeCopied] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => isFirstRun(typeof localStorage !== "undefined" ? localStorage : null));
  const [shareCodeInput, setShareCodeInput] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const [lockMethod, setLockMethod] = useState<string | null>(null);
  const [memory, setMemory] = useState<CompanionMemory>(() => loadCompanionMemory(typeof localStorage !== "undefined" ? localStorage : null));
  const memoryRef = useRef<CompanionMemory>(memory);
  memoryRef.current = memory;
  const [memoryStatus, setMemoryStatus] = useState("");
  const [ecoActive, setEcoActive] = useState(false);
  const autoWatchStartedAtRef = useRef<number | null>(null);
  void autoPickVoiceForUiLocale;
  void effectiveRulesWithEco;
  void shouldSuggestBatterySaver;
  void autoWatchStartedAtRef;
  const [anonDiagCopied, setAnonDiagCopied] = useState(false);
  const lastSubmitRef = useRef<{ sig: string; at: number }>({ sig: "", at: 0 });

  useEffect(() => {
    let alive = true;
    void checkLatestRelease(APP_VERSION).then((r) => {
      if (alive) setReleaseInfo(r);
    });
    return () => { alive = false; };
  }, []);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [tabHidden, setTabHidden] = useState(false);
  const [hasChatted, setHasChatted] = useState(false);
  const [lastFailedTurn, setLastFailedTurn] = useState<SendInput | null>(null);
  const [storageKind, setStorageKind] = useState<string>("indexeddb");
  const [batchGen, setBatchGen] = useState<BatchAvatarGenUi>(IDLE_BATCH_AVATAR_GEN);
  const batchStopRef = useRef(false);
  const fillerIndexRef = useRef(0);
  const [copiedJson, setCopiedJson] = useState(false);
  const [voices, setVoices] = useState<VoiceLike[]>([]);
  const [voiceFilter, setVoiceFilter] = useState<string>("all");
  const [gateOn, setGateOn] = useState(false);
  const [gateLog, setGateLog] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [holding, setHolding] = useState(false);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [busy, setBusy] = useState(false);
  const [light, setLight] = useState<Light>("idle");
  const [replyLine, setReplyLine] = useState("");
  const [lastMeta, setLastMeta] = useState("");
  const [shot, setShot] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [device, setDevice] = useState("");
  const [notice, setNotice] = useState("");
  const [diag, setDiag] = useState<Record<CheckKey, DiagResult>>({ camera: IDLE, mic: IDLE, gate: IDLE, voice: IDLE });
  const [reportText, setReportText] = useState("");
  // v1.2.0：靜音（daily／life_assist 第三顆按鈕）、專注提醒狀態與剩餘時間
  const [muted, setMuted] = useState(false);
  const [focus, setFocus] = useState<FocusState>(() => initialFocus(0));
  const [focusLeftMs, setFocusLeftMs] = useState(0);
  // v1.3.0 路線 A
  const [prefs, setPrefs] = useState<RouteAPrefs>(() => loadPrefs(typeof localStorage !== "undefined" ? localStorage : null));
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mood, setMood] = useState<Mood | null>(null);
  const [waitSince, setWaitSince] = useState<number | null>(null);
  const [waitTick, setWaitTick] = useState(0);
  const [lookThumb, setLookThumb] = useState<string | null>(null);
  type HfState = "off" | "loading" | "listening" | "speaking" | "muted" | "paused" | "fallback";
  const [hfState, setHfState] = useState<HfState>("off");
  const hfStateRef = useRef<HfState>("off");
  hfStateRef.current = hfState;
  const [hfCountdown, setHfCountdown] = useState<number | null>(null);
  const [hfProgress, setHfProgress] = useState<number | null>(null);
  const [hfLevel, setHfLevel] = useState(0);
  const hfRef = useRef<HandsfreeSession | null>(null);
  const hfGen = useRef(0);
  const hfUnmuteTimer = useRef<number | null>(null);
  const [hfDiag, setHfDiag] = useState<ProbeLine[] | null>(null);
  const [hfDiagRunning, setHfDiagRunning] = useState(false);

  // v1.4.0：角色卡
  const [library, setLibrary] = useState<CardLibrary>(() => {
    const ls = typeof localStorage !== "undefined" ? localStorage : null;
    const legacyChar = loadCharacter(ls);
    const legacyPrefs = loadPrefs(ls);
    return loadLibrary(ls, { ...legacyChar, expressions: legacyPrefs.expressions }).library;
  });
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const imageStoreRef = useRef<ImageStore | null>(null);
  const [imageMap, setImageMap] = useState<Record<string, string>>({});
  const imageMapRef = useRef(imageMap);
  imageMapRef.current = imageMap;
  const [cardNotice, setCardNotice] = useState("");
  const [importText, setImportText] = useState("");
  const [exportText, setExportText] = useState("");
  const [avatarGen, setAvatarGen] = useState<AvatarGenUi>(IDLE_AVATAR_GEN);
  const avatarGenRef = useRef(avatarGen);
  avatarGenRef.current = avatarGen;
  const avatarGenSeq = useRef(0);

  characterRef.current = character;
  gateOnRef.current = gateOn;
  cameraOnRef.current = cameraOn;
  mutedRef.current = muted;
  activityRef.current = { busy, holding };
  const mode: CompanionMode = character.mode;
  const policy = modePolicy(mode);
  const set = useCallback((key: CheckKey, r: DiagResult) => setDiag((d) => ({ ...d, [key]: r })), []);

  // ---------- v1.4.0 角色卡 ----------
  const resolveImage = (v: string | null | undefined): string | null => {
    if (!v) return null;
    if (isIdbRef(v)) return imageMapRef.current[v] ?? null;
    return v;
  };

  const collectRefs = (lib: CardLibrary): string[] => {
    const refs: string[] = [];
    for (const c of lib.cards) {
      if (c.avatar.main) refs.push(c.avatar.main);
      for (const v of Object.values(c.avatar.expressions)) if (v) refs.push(v);
    }
    return refs;
  };

  /** 把選中的角色卡套到聊天角色設定、頭像與語音。場景、語言模式、顯示模式維持全域設定。 */
  const applyCard = (card: CharacterCard, map: Record<string, string> = imageMapRef.current) => {
    const res = (v: string | null | undefined) => (!v ? null : isIdbRef(v) ? map[v] ?? null : v);
    const main = res(card.avatar.main);
    setCharacter((c) => {
      const next = normalizeCharacter({
        ...c,
        name: card.name,
        presetId: card.presetId,
        avatarDataUrl: main,
        displayMode: c.displayMode === "avatar" && main ? "avatar" : "voice-only",
        voice: { voiceURI: card.voice.voiceURI, rate: card.voice.rate, pitch: card.voice.pitch },
      });
      saveCharacter(typeof localStorage !== "undefined" ? localStorage : null, next);
      return next;
    });
    const expressions = expressionsForMoods(card, (v) => res(v));
    setPrefs((pf) => ({ ...pf, expressions }));
    setVoiceFilter(card.voice.langFilter);
  };

  /** 更新角色卡庫：本機上傳的 data URL 先寫進 IndexedDB 換成參照，再把中繼資料寫進 localStorage。 */
  const commitLibrary = async (next: CardLibrary, apply = true) => {
    const store = imageStoreRef.current;
    let lib = next;
    let persisted = true;
    if (store) {
      const stashed = await stashCardImages(next.cards, store);
      lib = { ...next, cards: stashed.cards };
      persisted = stashed.allPersisted;
      const loaded = await loadImageRefs(collectRefs(lib), store);
      imageMapRef.current = { ...imageMapRef.current, ...loaded };
      setImageMap(imageMapRef.current);
      void pruneImages(lib.cards, store);
    }
    libraryRef.current = lib;
    setLibrary(lib);
    const saved = saveLibrary(typeof localStorage !== "undefined" ? localStorage : null, lib);
    if (!saved || !persisted) setCardNotice(i18nText(uiLocale, "noticeStorageLow"));
    if (apply) applyCard(selectedCard(lib));
    return lib;
  };

  const patchSelectedCard = (patch: CardPatch) => {
    const lib = libraryRef.current;
    void commitLibrary(updateCard(lib, lib.selectedId, patch), false);
  };

  const applyingCardRef = useRef(false);
  const updateCharacter = (patch: Partial<CharacterSettings>) => {
    setCharacter((c) => {
      const next = normalizeCharacter({ ...c, ...patch, voice: { ...c.voice, ...(patch.voice ?? {}) } });
      saveCharacter(typeof localStorage !== "undefined" ? localStorage : null, next);
      // v1.4.0：名字、個性、形象與語音的修改同步寫回目前選中的角色卡
      if (!applyingCardRef.current) {
        const cp: CardPatch = {};
        if (patch.name !== undefined) cp.name = next.name;
        if (patch.presetId !== undefined) {
          cp.presetId = next.presetId;
          // 性格還是舊個性預設的原文時，跟著換成新預設的性格；使用者自己改過的性格不動
          const card = selectedCard(libraryRef.current);
          if (card.persona.trim() === defaultPersonaFor(card.presetId).trim()) cp.persona = defaultPersonaFor(next.presetId);
        }
        if (patch.avatarDataUrl !== undefined) cp.avatar = { main: next.avatarDataUrl };
        if (patch.voice !== undefined) cp.voice = { ...next.voice };
        if (Object.keys(cp).length) {
          const lib = libraryRef.current;
          const updated = updateCard(lib, lib.selectedId, cp);
          libraryRef.current = updated;
          setLibrary(updated);
          if (patch.avatarDataUrl !== undefined && imageStoreRef.current) void commitLibrary(updated, false);
          else saveLibrary(typeof localStorage !== "undefined" ? localStorage : null, updated);
        }
      }
      return next;
    });
  };

  // v1.4.0：開啟圖片儲存層（IndexedDB，失敗時降級），把舊設定搬進預設角色卡，並套用上次選中的角色卡
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ls = typeof localStorage !== "undefined" ? localStorage : null;
      const store = await openImageStore(typeof indexedDB !== "undefined" ? indexedDB : null, ls);
      if (cancelled) return;
      imageStoreRef.current = store;
      setStorageKind(store.backend);
      const legacyChar = loadCharacter(ls);
      const legacyPrefs = loadPrefs(ls);
      const loaded = loadLibrary(ls, { ...legacyChar, expressions: legacyPrefs.expressions });
      const lib = await commitLibrary(loaded.library, false);
      if (cancelled) return;
      applyCard(selectedCard(lib));
      if (store.backend !== "indexeddb") setCardNotice(i18nText(uiLocale, "noticeNoIdb", { where: i18nText(uiLocale, store.backend === "localstorage" ? "storageLocalFallback" : "storageMemory") }));
    })();
    return () => {
      cancelled = true;
    };
    // 只在載入時執行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // v1.4.0：生圖進行中每 0.1 秒更新經過秒數；超過上限就結束等待並保留原本頭像
  useEffect(() => {
    if (avatarGen.status !== "running") return;
    const id = window.setInterval(() => {
      const cur = avatarGenRef.current;
      if (avatarGenTimedOut(cur, Date.now())) {
        avatarGenSeq.current++;
        const failed = finishAvatarGenError(cur, i18nText(uiLocale, "genTimeout", { sec: Math.round(AVATAR_CLIENT_TIMEOUT_MS / 1000) }), Date.now() - (cur.startedAt ?? Date.now()));
        setAvatarGen({ ...failed, message: genText.failed(i18nText(uiLocale, "genTimeout", { sec: Math.round(AVATAR_CLIENT_TIMEOUT_MS / 1000) })) });
        return;
      }
      setAvatarGen(tickAvatarGen(cur, Date.now()));
    }, 100);
    return () => window.clearInterval(id);
  }, [avatarGen.status]);

  useEffect(() => {
    const ua = navigator.userAgent;
    const os = /iPhone|iPad|iPod/.test(ua) ? "iPhone／iPad" : /Android/.test(ua) ? "Android" : "其他裝置";
    setDevice(os + (window.self !== window.top ? "（在框架內開啟）" : ""));
    void waitForVoices().then(setVoices);
    setReplyLine("");
    const saved = characterRef.current;
    if (saved && saved.mode === "life_assist" && saved.focusMinutes) {
      const f = initialFocus(saved.focusMinutes, Date.now());
      focusRef.current = f;
      setFocus(f);
    }
    return () => {
      stopStream(camRef.current);
      if (gateTimer.current) window.clearInterval(gateTimer.current);
      speechPlayer.cancel();
      holdRef.current?.cancel();
      hfRef.current?.stop();
      hfRef.current = null;
    };
    // 只在載入時執行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- 鏡頭 ----------
  const attachCamera = async (stream: MediaStream) => {
    const v = videoRef.current;
    if (!v) throw new Error("找不到預覽元件");
    v.srcObject = stream;
    v.setAttribute("playsinline", "true");
    v.muted = true;
    await v.play();
    const t0 = now();
    while (!v.videoWidth && now() - t0 < 5000) await new Promise((r) => setTimeout(r, 100));
  };

  const ensureCamera = async (): Promise<MediaStream> => {
    if (cameraAlive(camRef.current)) return camRef.current as MediaStream;
    stopStream(camRef.current);
    const cam = await openBackCamera();
    camRef.current = cam.stream;
    await attachCamera(cam.stream);
    cameraOpenedAt.current = now();
    setCameraOn(true);
    return cam.stream;
  };

  /** 關閉鏡頭並停止自動陪看（切到日常閒聊、或日常閒聊單次拍照後使用）。 */
  const releaseCamera = () => {
    if (gateTimer.current) window.clearInterval(gateTimer.current);
    gateTimer.current = null;
    setGateOn(false);
    stopStream(camRef.current);
    camRef.current = null;
    cameraOpenedAt.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  };

  const stopAutoWatch = () => {
    if (gateTimer.current) window.clearInterval(gateTimer.current);
    gateTimer.current = null;
    setGateOn(false);
  };

  /** v1.2.1：鏡頭剛開啟（含 daily 單次拍照）時，等到開啟後約 400 ms 再擷取，讓自動對焦穩定。 */
  const waitForFocusSettle = async () => {
    const wait = focusSettleWaitMs(cameraOpenedAt.current, now());
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  };

  const captureSendJpeg = async () => {
    await waitForFocusSettle();
    const s = await captureJpeg(videoRef.current as HTMLVideoElement, SEND_JPEG_MAX_WIDTH, SEND_JPEG_QUALITY, LIMITS.imageMaxBytes, LIMITS.imageTargetMaxBytes);
    setShot(s.dataUrl);
    return s;
  };

  // ---------- 送出與等待回覆 ----------
  const cancelCurrentTurn = () => {
    const prev = seq.current;
    seq.current++;
    settleTurn(prev, "cancel");
    endLookFeedback();
    setMood(null);
    setBusy(false);
    setLight("idle");
  };

  const sendTurn = async (input: SendInput): Promise<TurnResult> => {
    const curChar = characterRef.current ?? character;
    const effLoc = resolveEffectiveLocale(curChar.language, browserLanguagesList(), typeof navigator !== "undefined" ? navigator.language : null);
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setOffline(true);
      setLastFailedTurn(input);
      return { turnId: 0, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: i18nText(effLoc, "offlineBlocked") };
    }
    const mySeq = ++seq.current;
    const t0 = now();
    setHasChatted(true);
    setLastFailedTurn(null);
    const built = buildTurnPayload({
      path: input.path,
      trigger: input.trigger,
      text: input.text ?? "",
      imageBase64: input.imageBase64 ?? null,
      audioBase64: input.audio?.base64 ?? null,
      audioMime: input.audio?.mimeType ?? null,
      character: curChar,
      browserLanguage: browserLanguagesList()[0] ?? (typeof navigator !== "undefined" ? navigator.language : null),
      persona: personaForServer(selectedCard(libraryRef.current)),
      replyLanguage: curChar.language === "auto" ? effLoc : curChar.language,
      genre: curChar.mode === "gaming" ? prefsRef.current.gameGenre ?? null : null,
    });
    if (!built.ok) {
      settleTurn(mySeq, "error");
      return { turnId: 0, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: built.error };
    }
    setBusy(true);
    setLight(input.path === "chat" ? "thinking" : "looking");
    try {
      const submitSig = `${input.path}:${input.trigger ?? ""}:${(input.text ?? "").slice(0, 60)}`;
      const nowSubmit = Date.now();
      if (input.path !== "auto" && lastSubmitRef.current.sig === submitSig && nowSubmit - lastSubmitRef.current.at < 800) {
        settleTurn(mySeq, "cancel");
        return { turnId: 0, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: null };
      }
      lastSubmitRef.current = { sig: submitSig, at: nowSubmit };
      const memSummary = formatMemoryContext(memoryRef.current);
      const { turn } = await api.sendBuddyTurn({ ...built.payload, ...(memSummary ? { memorySummary: memSummary } : {}) });
      if (mySeq !== seq.current) {
        settleTurn(mySeq, "cancel");
        return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: null };
      }
      if (!turn.dispatched) {
        settleTurn(mySeq, "error");
        setLastFailedTurn(input);
        return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: turn.error ?? "任務沒有派出" };
      }
      const deadline = now() + 90_000;
      let consecutiveFailures = 0;
      while (now() < deadline) {
        if (mySeq !== seq.current) {
          settleTurn(mySeq, "cancel");
          return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: null };
        }
        // v1.3.0：前 6 秒每 450 ms 查一次，之後每 1000 ms
        await new Promise((r) => setTimeout(r, pollDelayMs(now() - t0)));
        if (mySeq !== seq.current) {
          settleTurn(mySeq, "cancel");
          return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: null };
        }
        let got: { turn: { replyText: string | null; sawImage: string | null; heardAudio: string | null; error: string | null } | null } | null = null;
        try {
          got = await api.getBuddyTurn({ turnId: turn.id });
          consecutiveFailures = nextPollFailureCount(consecutiveFailures, true);
        } catch {
          consecutiveFailures = nextPollFailureCount(consecutiveFailures, false);
          if (shouldFailFast(consecutiveFailures, POLL_MAX_CONSECUTIVE_FAILURES)) {
            settleTurn(mySeq, "error");
            setLastFailedTurn(input);
            return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: i18nText(effLoc, "failFastMsg") };
          }
          continue;
        }
        const t = got?.turn;
        if (t?.replyText) {
          const textMs = Math.round(now() - t0);
          let firstVoiceMs: number | null = null;
          // v1.3.0：剝除情緒前綴，字幕與朗讀都只用內容
          const parsed = parseMood(t.replyText);
          const replyText = parsed.text || t.replyText;
          // v1.3.1：回覆一抵達（朗讀開始前）就停止等待計時並隱藏縮圖／計時條
          settleTurn(mySeq, "reply", parsed.mood);
          if (mySeq === seq.current) {
            setReplyLine(replyText);
            const meta = [
              (input.path === "chat" ? "聊聊" : input.path === "look" ? "看畫面" : "自動陪看") + " 文字 " + (textMs / 1000).toFixed(1) + " 秒",
              t.sawImage && input.path !== "chat" ? "看到畫面：" + t.sawImage : "",
              t.heardAudio && input.audio ? "聽到錄音：" + t.heardAudio : "",
            ].filter(Boolean);
            setLastMeta(meta.join("｜"));
            if (input.speak !== false && !mutedRef.current) {
              setLight("speaking");
              const sp = await speechPlayer.speak(replyText, (characterRef.current ?? character).voice, {}, {
                mode: (characterRef.current ?? character).language,
                browserLang: browserLanguagesList()[0] ?? (typeof navigator !== "undefined" ? navigator.language : null),
              });
              firstVoiceMs = sp.firstStartMs;
              if (mySeq === seq.current) setLight("idle");
            } else {
              setLight("idle");
            }
          }
          return { turnId: turn.id, reply: replyText, sawImage: t.sawImage, heardAudio: t.heardAudio, textMs, firstVoiceMs, error: null };
        }
        if (t?.error) {
          settleTurn(mySeq, "error");
          setLastFailedTurn(input);
          return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: t.error };
        }
      }
      settleTurn(mySeq, "timeout");
      setLastFailedTurn(input);
      return { turnId: turn.id, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: "等了 90 秒沒有收到回覆" };
    } catch (e) {
      settleTurn(mySeq, "error");
      setLastFailedTurn(input);
      return { turnId: 0, reply: null, sawImage: null, heardAudio: null, textMs: null, firstVoiceMs: null, error: errorText(e) };
    } finally {
      if (mySeq === seq.current) {
        setBusy(false);
        setLight((l) => (l === "speaking" ? l : "idle"));
      }
    }
  };

  const showError = (msg: string) => {
    setNotice(msg);
    setLight("idle");
  };

  // ---------- 按住聊聊／按住看畫面說話 ----------
  const beginHold = async (path: TurnPath) => {
    if (holdRef.current || holdStarting.current) return;
    // 即時打斷：玩家一按說話就靜音
    speechPlayer.cancel();
    setLight("listening");
    holdPath.current = path;
    holdReleased.current = false;
    holdStarting.current = true;
    setHeard("");
    setNotice("");
    const gen = ++holdGen.current;
    try {
      const h = await startHoldRecording({
        recognitionLang: recognitionLangFor(characterRef.current ?? character),
        onLevel: setLevel,
        onTranscript: (t) => setHeard(t),
        onLimit: () => {
          if (gen === holdGen.current) void endHold();
        },
      });
      holdStarting.current = false;
      if (gen !== holdGen.current) {
        h.cancel();
        return;
      }
      holdRef.current = h;
      setHolding(true);
      if (holdReleased.current) void endHold();
    } catch (e) {
      holdStarting.current = false;
      setHolding(false);
      showError(i18nText(uiLocale, "errRecord", { error: errorText(e) }));
    }
  };

  const endHold = async () => {
    holdReleased.current = true;
    const h = holdRef.current;
    if (!h) return; // 還在啟動中，啟動完成後會檢查 holdReleased
    holdRef.current = null;
    holdGen.current++;
    setHolding(false);
    setLevel(0);
    const path = holdPath.current;
    let clip: VoiceClip;
    try {
      clip = await h.stop();
    } catch (e) {
      showError(i18nText(uiLocale, "errRecordFail", { error: errorText(e) }));
      return;
    }
    const silent = clip.peak < 0.01 && !clip.transcript;
    if (clip.durationMs < 400 || silent) {
      showError(clip.durationMs < 400 ? "按住說話，放開就送出" : "好像沒有收到聲音，再按住說一次？");
      return;
    }
    setHeard((clip.transcript ? "聽到：" + clip.transcript + "｜" : "") + "錄音 " + (clip.durationMs / 1000).toFixed(1) + " 秒，" + kb(clip.bytes));
    let imageBase64: string | null = null;
    if (path === "look") {
      try {
        await ensureCamera();
        imageBase64 = (await captureSendJpeg()).base64;
      } catch (e) {
        showError(i18nText(uiLocale, "errNoFrame", { error: errorText(e) }));
        return;
      }
    }
    const r = await sendTurn({
      path,
      text: clip.transcript,
      imageBase64,
      audio: clip.transcript ? null : { base64: clip.base64, mimeType: clip.mimeType || "audio/webm" },
    });
    if (r.error) showError(i18nText(uiLocale, "errNoReply", { error: r.error }));
    else if (r.heardAudio === "no" && !clip.transcript) setNotice("這次沒辦法聽懂錄音，可以改用打字再說一次。");
  };

  const cancelHold = () => {
    holdGen.current++;
    holdReleased.current = true;
    holdRef.current?.cancel();
    holdRef.current = null;
    setHolding(false);
    setLevel(0);
    setLight("idle");
  };

  // ---------- 打字（快路徑） ----------
  const sendTyped = async () => {
    const q = typed.trim();
    if (!q) return;
    speechPlayer.cancel();
    setTyped("");
    setNotice("");
    const r = await sendTurn({ path: "chat", text: q });
    if (r.error) showError(i18nText(uiLocale, "errNoReply", { error: r.error }));
  };

  // ---------- v1.2.1 語音／聊聊（主按鈕） ----------
  // 支援 SpeechRecognition 的環境：直接語音轉文字後走快路徑送出。
  // 不支援（Android Muse WebView）：立刻聚焦輸入框，引導用手機鍵盤麥克風轉文字，不再把錄音交給 Muse（實測會卡 159 秒逾時）。
  const onVoiceChat = async () => {
    speechPlayer.cancel();
    setNotice("");
    // v1.2.2：Android WebView（含 Meta Muse）即使有 SpeechRecognition 物件也直接走鍵盤麥克風，不再空等約 6 秒
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    if (shouldUseKeyboardVoiceFallback(ua, !!speechRecognitionCtor()) || voiceChatStrategy(!!speechRecognitionCtor()) === "keyboard-voice") {
      if (prefsRef.current.compactHud) setDrawerOpen(true);
      window.setTimeout(() => typedInputRef.current?.focus(), prefsRef.current.compactHud ? 80 : 0);
      setNotice(KEYBOARD_VOICE_HINT);
      return;
    }
    if (voiceListening) return;
    setVoiceListening(true);
    setLight("listening");
    setNotice(NATIVE_SPEECH_HINT);
    try {
      const r = await listenOnce(6000, recognitionLangFor(characterRef.current ?? character), SPEECH_START_TIMEOUT_MS).promise;
      setVoiceListening(false);
      if (!r.supported || !r.text) {
        setLight("idle");
        typedInputRef.current?.focus();
        setNotice(
          r.error === "start-timeout"
            ? "語音辨識沒有啟動。" + KEYBOARD_VOICE_HINT
            : r.supported && r.error && r.error !== "no-speech"
              ? "語音辨識沒成功（" + r.error + "）。" + KEYBOARD_VOICE_HINT
              : "沒有聽到內容。" + KEYBOARD_VOICE_HINT,
        );
        return;
      }
      setHeard(i18nText(uiLocale, "heardPrefix", { text: r.text }));
      setNotice("");
      const res = await sendTurn({ path: "chat", text: r.text });
      if (res.error) showError(i18nText(uiLocale, "errNoReply", { error: res.error }));
    } catch (e) {
      setVoiceListening(false);
      setLight("idle");
      typedInputRef.current?.focus();
      setNotice("語音辨識沒成功：" + errorText(e) + "。" + KEYBOARD_VOICE_HINT);
    }
  };

  const updatePrefs = (patch: Partial<RouteAPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(typeof localStorage !== "undefined" ? localStorage : null, next);
      return next;
    });
  };

  const browserLang = () => (typeof navigator !== "undefined" ? navigator.language : null);

  /** v1.3.0：看圖開始時立刻顯示縮圖、開始計時、角色進入思考，並播一句極短的過渡語。 */
  const beginLookFeedback = (thumb: string | null) => {
    setLookThumb(thumb);
    setWaitSince(now());
    setWaitTick(now());
    setMood("thinking");
    const c = characterRef.current ?? character;
    if (prefsRef.current.lookFiller && !mutedRef.current) {
      void speechPlayer.speak(pickLookFiller(c.language, browserLang(), fillerIndexRef.current++, browserLanguagesList()), c.voice, {}, { mode: c.language, browserLang: browserLang() }, { volume: 0.8 });
    }
  };

  const endLookFeedback = () => {
    setWaitSince(null);
    // v1.3.1：連同等待縮圖一起清掉
    setLookThumb(null);
  };

  /** v1.3.1：一輪結束（回覆抵達、錯誤、逾時、取消）時收掉等待計時條；失敗時把情緒退回預設待機。 */
  const settleTurn = (mySeq: number, outcome: TurnOutcome, replyMood: Mood | null = null) => {
    const plan = settleTurnUi<Mood>(mySeq === seq.current ? outcome : "superseded", replyMood);
    if (plan.clearWait) endLookFeedback();
    if (plan.mood === "set") setMood(plan.nextMood);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOn = () => setOffline(false);
    const onOff = () => setOffline(true);
    const onVis = () => setTabHidden(typeof document !== "undefined" && document.hidden);
    window.addEventListener("online", onOn);
    window.addEventListener("offline", onOff);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", onOn);
      window.removeEventListener("offline", onOff);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    if (waitSince === null) return;
    const id = window.setInterval(() => setWaitTick(now()), 100);
    return () => window.clearInterval(id);
  }, [waitSince]);

  /** v1.3.0：點一下角色頭像或字幕區，立刻停止朗讀並回到待機／準備聽話。 */
  const tapToStopSpeaking = () => {
    if (!speechPlayer.isSpeaking) return;
    speechPlayer.cancel();
    setLight("idle");
    if (hfRef.current && hfStateRef.current === "muted") scheduleHfUnmute(150);
  };

  // ---------- 看一下畫面 ----------
  const lookNow = async () => {
    speechPlayer.cancel();
    setNotice("");
    const currentMode = (characterRef.current ?? character).mode;
    const oneShot = modePolicy(currentMode).oneShotCamera;
    let lookStarted = false;
    try {
      await ensureCamera();
      const s = await captureSendJpeg();
      beginLookFeedback(s.dataUrl);
      lookStarted = true;
      // 主動看畫面：強制通過閘門（在關鏡頭前抽縮圖）
      try {
        const thumb = grabGrayThumb(videoRef.current as HTMLVideoElement, RULES.thumbWidth, RULES.thumbHeight);
        gateState.current = decideGate(gateState.current, thumb, Date.now(), rulesForGameGenre(prefsRef.current.gameGenre, RULES), true).state;
      } catch {
        // 縮圖失敗不影響這次看圖
      }
      // 日常閒聊：拍到這一張就把鏡頭關回去，不用等回覆
      if (oneShot) releaseCamera();
      const r = await sendTurn({ path: "look", text: typed.trim(), imageBase64: s.base64 });
      if (typed.trim()) setTyped("");
      if (r.error) showError(i18nText(uiLocale, "errNoReply", { error: r.error }));
      else setLastMeta((m) => m + "｜送出 " + s.width + "×" + s.height + "，" + kb(s.bytes));
    } catch (e) {
      showError(i18nText(uiLocale, "errNoFrameManual", { error: errorText(e) }));
      // v1.3.1：取畫面失敗也回到預設待機
      if (lookStarted) setMood(null);
    } finally {
      if (lookStarted) endLookFeedback();
      // 日常閒聊：只拍這一次，送完（或失敗）就把鏡頭關回去，平常保持不開鏡頭
      if (oneShot && (characterRef.current ?? character).mode === "daily") releaseCamera();
    }
  };

  // ---------- 自動陪看 ----------
  const pushLog = (line: string) => setGateLog((l) => [line, ...l].slice(0, 8));

  const gateTick = async () => {
    // v1.2.0：只有電玩陪玩會自動插話
    if (!autoWatchAllowedNow((characterRef.current ?? character).mode, true)) return;
    const v = videoRef.current;
    if (!v || !cameraAlive(camRef.current)) return;
    try {
      const thumb = grabGrayThumb(v, RULES.thumbWidth, RULES.thumbHeight);
      const d: GateDecision = decideGate(gateState.current, thumb, Date.now(), rulesForGameGenre(prefsRef.current.gameGenre, RULES), false);
      gateState.current = d.state;
      if (d.send) {
        if (busy || holdRef.current || speechPlayer.isSpeaking) {
          pushLog("玩家正在互動，這次自動插話略過");
          return;
        }
        pushLog("自動插話：" + d.reason + "（差異 " + (d.diff ?? 0).toFixed(3) + "）");
        const s = await captureSendJpeg();
        beginLookFeedback(s.dataUrl);
        void sendTurn({ path: "auto", trigger: d.reason === "change" ? "gate-change" : "gate-pause", imageBase64: s.base64 }).then((r) => {
          endLookFeedback();
          if (r.error) pushLog("送圖失敗：" + r.error);
        });
      }
    } catch (e) {
      pushLog("抽圖錯誤：" + errorText(e));
    }
  };

  const toggleGate = async () => {
    if (!modePolicy((characterRef.current ?? character).mode).autoWatchAllowed) {
      stopAutoWatch();
      setNotice(i18nText(uiLocale, "noticeNoAuto"));
      return;
    }
    if (gateOn) {
      if (gateTimer.current) window.clearInterval(gateTimer.current);
      gateTimer.current = null;
      setGateOn(false);
      pushLog("自動陪看已關閉");
      return;
    }
    try {
      await ensureCamera();
      gateState.current = initialGateState();
      gateTimer.current = window.setInterval(() => void gateTick(), RULES.intervalMs);
      setGateOn(true);
      pushLog("自動陪看開始：每 " + RULES.intervalMs / 1000 + " 秒比對，冷卻 " + RULES.cooldownMs / 1000 + " 秒，每分鐘最多 " + RULES.maxAutoSendsPerMinute + " 次");
    } catch (e) {
      showError(i18nText(uiLocale, "errCamera", { error: errorText(e) }));
    }
  };

  // ---------- v1.2.0 場景切換 ----------
  const applyFocus = (f: FocusState) => {
    focusRef.current = f;
    setFocus(f);
    setFocusLeftMs(focusRemainingMs(f, Date.now()));
  };

  const switchMode = (to: CompanionMode) => {
    const c = characterRef.current ?? character;
    if (to === c.mode) return;
    speechPlayer.cancel();
    const plan = planModeSwitch(c.mode, to, { cameraOn: cameraOnRef.current || cameraAlive(camRef.current), autoWatchOn: gateOnRef.current });
    if (plan.stopCamera) releaseCamera();
    else if (plan.stopAutoWatch) stopAutoWatch();
    if (to === "life_assist") applyFocus(initialFocus(c.focusMinutes, Date.now()));
    else applyFocus(initialFocus(0));
    updateCharacter({ mode: to });
    setNotice(
      to === "daily"
        ? i18nText(uiLocale, "noticeModeDaily")
        : to === "life_assist"
          ? i18nText(uiLocale, "noticeModeLife")
          : i18nText(uiLocale, "noticeModeGaming"),
    );
  };

  const chooseFocus = (m: FocusMinutes) => {
    updateCharacter({ focusMinutes: m });
    applyFocus(setFocusMinutes(m, Date.now()));
    setNotice(m ? i18nText(uiLocale, "noticeFocusOn", { m }) : i18nText(uiLocale, "noticeFocusOff"));
  };

  const toggleMute = () => {
    setMuted((m) => {
      if (!m) speechPlayer.cancel();
      return !m;
    });
  };

  // 專注提醒：每 5 秒檢查一次；時間到但使用者正在說話、等回覆或播報時先等，空閒才輕聲提醒。不呼叫伺服器。
  useEffect(() => {
    const id = window.setInterval(() => {
      const cur = focusRef.current;
      if (cur.phase === "off" || cur.phase === "reminded") return;
      const c = characterRef.current;
      if (!c || c.mode !== "life_assist") return;
      const t = Date.now();
      const busyNow = activityRef.current.busy || activityRef.current.holding || !!holdRef.current || holdStarting.current || speechPlayer.isSpeaking;
      const r = tickFocus(cur, t, busyNow);
      focusRef.current = r.state;
      setFocus(r.state);
      setFocusLeftMs(focusRemainingMs(r.state, t));
      if (r.remind) {
        const text = focusReminderText(r.state.minutes, c.language, typeof navigator !== "undefined" ? navigator.language : null, r.state.minutes === 45 ? 1 : 0);
        setReplyLine(text);
        if (!mutedRef.current && text) {
          void speechPlayer.speak(text, { ...c.voice, rate: Math.min(c.voice.rate, 0.95) }, {}, {
            mode: c.language,
            browserLang: typeof navigator !== "undefined" ? navigator.language : null,
          }, { volume: 0.55 });
        }
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // ---------- 進階診斷 ----------
  const checkCamera = async () => {
    set("camera", { status: "RUNNING", message: "開啟後鏡頭中…", ms: null });
    const t0 = now();
    try {
      stopStream(camRef.current);
      const cam = await openBackCamera();
      camRef.current = cam.stream;
      await attachCamera(cam.stream);
      cameraOpenedAt.current = now();
      setCameraOn(true);
      const s = await captureSendJpeg();
      const back = cam.facingMode === null ? "方向未知" : cam.facingMode === "environment" ? "後鏡頭" : "實際為 " + cam.facingMode;
      const ok = s.bytes > 1000 && s.bytes <= LIMITS.imageMaxBytes;
      set("camera", {
        status: ok ? (cam.facingMode && cam.facingMode !== "environment" ? "WARN" : "PASS") : "FAIL",
        message: back + "，" + cam.width + "×" + cam.height + "，送出用 JPEG " + s.width + "×" + s.height + "，" + kb(s.bytes) + "（品質 " + s.quality + "）",
        ms: Math.round(now() - t0),
      });
    } catch (e) {
      set("camera", { status: "FAIL", message: errorText(e) + "。可改用下方「手動拍照」備援", ms: Math.round(now() - t0) });
    }
  };

  const checkMic = async () => {
    set("mic", { status: "RUNNING", message: "請對著手機說一句話（約 3 秒）…", ms: null });
    const t0 = now();
    let mic: MediaStream | null = null;
    try {
      await ensureCamera().catch(() => undefined);
      const before = cameraAlive(camRef.current);
      const m = await openMic();
      mic = m.stream;
      const rec = await recordFor(mic, 3000);
      const afterCam = cameraAlive(camRef.current);
      const sr = speechRecognitionCtor() ? "語音辨識：支援，會搭配即時轉字" : "語音辨識：不支援，使用按鍵錄音（Android Muse WebView 實測如此）";
      stopStream(mic);
      mic = null;
      // 實際走一次按鍵錄音流程，確認能產出 base64
      const h = await startHoldRecording({ maxMs: 2000, recognitionLang: recognitionLangFor(characterRef.current ?? character) });
      await new Promise((r) => setTimeout(r, 2000));
      const clip = await h.stop();
      const both = !before || afterCam;
      const ok = rec.bytes > 0 && clip.base64.length > 0;
      set("mic", {
        status: !ok ? "FAIL" : both ? "PASS" : "WARN",
        message:
          (both ? "鏡頭在錄音前後都保持開啟" : "錄音後鏡頭停止") +
          "；錄音 " + kb(rec.bytes) + "（" + rec.mimeType + "），最大音量 " + rec.peak +
          "；按鍵錄音 " + kb(clip.bytes) + "（" + clip.mimeType + "）；" + sr,
        ms: Math.round(now() - t0),
      });
    } catch (e) {
      set("mic", { status: "FAIL", message: errorText(e), ms: Math.round(now() - t0) });
    } finally {
      stopStream(mic);
    }
  };

  const checkGate = async () => {
    set("gate", { status: "RUNNING", message: "送出測試圖並等待回覆（最多 90 秒）…", ms: null });
    const t0 = now();
    try {
      await ensureCamera();
      const a = grabGrayThumb(videoRef.current as HTMLVideoElement, RULES.thumbWidth, RULES.thumbHeight);
      await new Promise((r) => setTimeout(r, RULES.intervalMs));
      const b = grabGrayThumb(videoRef.current as HTMLVideoElement, RULES.thumbWidth, RULES.thumbHeight);
      const probe = decideGate(decideGate(initialGateState(), a, Date.now(), RULES).state, b, Date.now(), RULES);
      const s = await captureSendJpeg();
      const r = await sendTurn({ path: "look", trigger: "probe", text: "這是送圖測試，請用一句話描述你看到的畫面。", imageBase64: s.base64, speak: false });
      const diffText = "灰階差異 " + (probe.diff ?? 0).toFixed(3) + "（" + probe.reason + "）；送出 JPEG " + s.width + "×" + s.height + "，" + kb(s.bytes);
      if (r.error) {
        set("gate", { status: "FAIL", message: diffText + "；" + r.error, ms: Math.round(now() - t0) });
        return;
      }
      set("gate", {
        status: r.sawImage === "yes" ? "PASS" : "WARN",
        message: diffText + "；文字延遲 " + r.textMs + " ms；看到畫面：" + (r.sawImage ?? "未回報") + "；回覆：「" + r.reply + "」",
        ms: Math.round(now() - t0),
      });
    } catch (e) {
      set("gate", { status: "FAIL", message: errorText(e), ms: Math.round(now() - t0) });
    }
  };

  const checkVoice = async () => {
    set("voice", { status: "RUNNING", message: "測試播音與快路徑回覆延遲…", ms: null });
    const t0 = now();
    try {
      const native = probeNativeMuseVoice();
      const standby = await speakFallback("嗯，我在看。");
      const r = await sendTurn({ path: "chat", trigger: "probe", text: "跟我打個招呼，一句就好。", speak: false });
      let replySpeak: Awaited<ReturnType<typeof speakFallback>> | null = null;
      if (r.reply) replySpeak = await speakFallback(r.reply);
      const parts = [
        "語音輸出：瀏覽器內建 speechSynthesis（" + (standby.voiceName || "無聲線") + "）",
        "Muse 本身語音：" + (native.available ? "待確認，" : "不支援，") + native.detail,
        "待機播音：" + (standby.ok ? "有出聲" : "失敗 " + (standby.error ?? "")) + (standby.startMs !== null ? "，開始出聲 " + standby.startMs + " ms" : ""),
        "語音輸入：" + (typeof MediaRecorder !== "undefined" ? "MediaRecorder 按鍵錄音可用" : "沒有 MediaRecorder") + (speechRecognitionCtor() ? "，並支援即時轉字" : "，不支援即時轉字"),
        r.reply ? "快路徑文字延遲 " + r.textMs + " ms" : "沒有收到回覆：" + (r.error ?? ""),
        replySpeak ? "首段語音 " + (replySpeak.startMs ?? "未出聲") + " ms，切成句子播報" : "",
      ].filter(Boolean);
      const ok = standby.ok && !!r.reply && (!replySpeak || replySpeak.ok);
      set("voice", { status: ok ? "PASS" : "FAIL", message: parts.join("；"), ms: Math.round(now() - t0) });
    } catch (e) {
      set("voice", { status: "FAIL", message: errorText(e), ms: Math.round(now() - t0) });
    }
  };

  const runAll = async () => {
    setBusy(true);
    try {
      await checkCamera();
      await checkMic();
      await checkGate();
      await checkVoice();
    } finally {
      setBusy(false);
    }
  };

  const onManualPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const c = await compressImageFile(file, SEND_JPEG_MAX_WIDTH, SEND_JPEG_QUALITY);
      setShot(c.dataUrl);
      const r = await sendTurn({ path: "look", trigger: "probe", text: "這是手動拍的照片，請描述畫面。", imageBase64: c.dataUrl, speak: true });
      set("camera", {
        status: r.reply ? "WARN" : "FAIL",
        message: r.reply ? "手動拍照備援可用（" + c.width + "×" + c.height + "，" + kb(c.bytes) + "）；看到畫面：" + (r.sawImage ?? "未回報") : "手動拍照已送出，但沒有收到回覆：" + (r.error ?? ""),
        ms: r.textMs,
      });
    } catch (e) {
      set("camera", { status: "FAIL", message: "手動拍照失敗：" + errorText(e), ms: null });
    }
  };

  const onAvatarFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const c = await compressImageFile(file, AVATAR_MAX_WIDTH, 0.8);
      updateCharacter({ avatarDataUrl: c.dataUrl });
      setNotice(i18nText(uiLocale, "noticeAvatarUpdated", { w: c.width, h: c.height, size: kb(c.bytes) }));
    } catch (e) {
      setNotice(i18nText(uiLocale, "noticeAvatarReadFail", { error: errorText(e) }));
    }
  };

  /** v1.4.0：用 Muse 生成目前角色卡的主圖（server action generate_character_avatar → Space blobs → 同源 URL）。 */
  const generateAvatar = async () => {
    if (avatarGenRef.current.status === "running") return;
    const card = selectedCard(libraryRef.current);
    const mySeq = ++avatarGenSeq.current;
    const t0 = Date.now();
    setAvatarGen({ ...beginAvatarGen(card.id, t0), message: genText.mainRunning });
    try {
      const call = (api as Record<string, unknown>).generate_character_avatar;
      if (typeof call !== "function") throw new Error(i18nText(uiLocale, "genNoAction"));
      const res = await withClientTimeout(
        (call as (a: unknown) => Promise<unknown>)({ cardId: card.id, name: card.name, stylePrompt: card.stylePrompt, mood: "neutral" }),
        AVATAR_CLIENT_TIMEOUT_MS,
      );
      if (mySeq !== avatarGenSeq.current) return;
      const elapsed = Date.now() - t0;
      const checked = checkAvatarGenResponse(res, card.id, elapsed, typeof location !== "undefined" ? location.origin : null);
      if (!checked.ok) {
        setAvatarGen(localizedGenError(finishAvatarGenError(avatarGenRef.current, checked.error, elapsed)));
        return;
      }
      const lib = libraryRef.current;
      if (!lib.cards.some((c) => c.id === card.id)) {
        setAvatarGen(localizedGenError(finishAvatarGenError(avatarGenRef.current, i18nText(uiLocale, "genCardGone"), elapsed)));
        return;
      }
      const updated = updateCard(lib, card.id, { avatar: { main: checked.blobUrl } });
      await commitLibrary(updated, lib.selectedId === card.id);
      setAvatarGen({ ...finishAvatarGenOk(avatarGenRef.current, checked.durationMs), message: genText.mainDone(formatSeconds(checked.durationMs)) });
    } catch (e) {
      if (mySeq !== avatarGenSeq.current) return;
      setAvatarGen(localizedGenError(finishAvatarGenError(avatarGenRef.current, errorText(e), Date.now() - t0)));
    }
  };

  /** v2.0.1：把生圖錯誤狀態文字換成目前介面語言。 */
  const localizedGenError = (ui: AvatarGenUi): AvatarGenUi => (ui.status === "error" ? { ...ui, message: genText.failed(ui.message.replace(/^生成失敗：/, "").replace(/（原本的頭像沒有變動）$/, "")) } : ui);

  /** v2.0.1：表情差分請求；角色已有主圖時附上主圖參考並要求鎖定原角色。 */
  const expressionPayload = (card: CharacterCard, mood: string) =>
    buildExpressionGenPayload({
      cardId: card.id,
      name: card.name,
      stylePrompt: card.stylePrompt,
      mood,
      storedMain: card.avatar.main,
      resolvedMain: resolveImage(card.avatar.main) ?? (libraryRef.current.selectedId === card.id ? character.avatarDataUrl : null),
    });

  /** v2.0.1：單張表情差分生圖（帶主圖參考鎖定原角色；狀態文字顯示目標表情名稱）。 */
  const generateSingleExpression = async (exprMood: CardExpressionKey) => {
    if (avatarGenRef.current.status === "running" || batchGen.status === "running") return;
    const card = selectedCard(libraryRef.current);
    const moodLabel = exprLabel(uiLocale, exprMood);
    const t0 = Date.now();
    setAvatarGen(beginExpressionGen(card.id, t0, moodLabel, genText));
    try {
      const call = (api as Record<string, unknown>).generate_character_avatar;
      if (typeof call !== "function") throw new Error(i18nText(uiLocale, "genNoAction"));
      const payload = await expressionPayload(card, exprMood);
      const res = await withClientTimeout(
        (call as (a: unknown) => Promise<unknown>)(payload),
        AVATAR_CLIENT_TIMEOUT_MS,
      );
      const elapsed = Date.now() - t0;
      const checked = checkAvatarGenResponse(res, card.id, elapsed, typeof location !== "undefined" ? location.origin : null);
      if (!checked.ok) {
        setAvatarGen(localizedGenError(finishAvatarGenError(avatarGenRef.current, checked.error, elapsed)));
        return;
      }
      if (res && typeof res === "object" && typeof (res as { identityLock?: unknown }).identityLock === "string") {
        setLockMethod((res as { identityLock: string }).identityLock);
      }
      const next = updateCard(libraryRef.current, card.id, { avatar: { expressions: { [exprMood]: checked.blobUrl } } });
      await commitLibrary(next);
      setAvatarGen(finishExpressionGenOk(avatarGenRef.current, checked.durationMs, moodLabel, genText));
    } catch (e) {
      setAvatarGen(localizedGenError(finishAvatarGenError(avatarGenRef.current, errorText(e), Date.now() - t0)));
    }
  };

  /** v2.0.0：一鍵循序排隊補齊 5 種核心表情，每完成一張即存檔，支援隨時停止。 */
  const generateMissing5Expressions = async () => {
    if (batchGen.status === "running" || avatarGenRef.current.status === "running") return;
    const card = selectedCard(libraryRef.current);
    const missing = missingCoreMoods(card.avatar.expressions);
    if (!missing.length) return;
    batchStopRef.current = false;
    const call = (api as Record<string, unknown>).generate_character_avatar;
    if (typeof call !== "function") {
      setNotice(i18nText(uiLocale, "genNoAction"));
      return;
    }
    await runExpressionBatch({
      cardId: card.id,
      moods: missing,
      shouldStop: () => batchStopRef.current,
      onProgress: (st) => setBatchGen(st),
      generateOne: async (m: CoreExpressionMood) => {
        const t0 = Date.now();
        const payload = await expressionPayload(card, m);
        const res = await withClientTimeout(
          (call as (a: unknown) => Promise<unknown>)(payload),
          AVATAR_CLIENT_TIMEOUT_MS,
        );
        return checkAvatarGenResponse(res, card.id, Date.now() - t0, typeof location !== "undefined" ? location.origin : null);
      },
      onSaved: async (m, blobUrl) => {
        const next = updateCard(libraryRef.current, card.id, { avatar: { expressions: { [m]: blobUrl } } });
        await commitLibrary(next);
      },
    });
  };

  /** v2.1.0：以目前主圖一鍵重刷全部 5 種核心表情（可選清除視覺規格書快取重抽）。 */
  const refreshAll5Expressions = async (forceRefreshSpec = false) => {
    if (batchGen.status === "running" || avatarGenRef.current.status === "running") return;
    const card = selectedCard(libraryRef.current);
    batchStopRef.current = false;
    const call = (api as Record<string, unknown>).generate_character_avatar;
    if (typeof call !== "function") {
      setNotice(i18nText(uiLocale, "genNoAction"));
      return;
    }
    let first = true;
    await runExpressionBatch({
      cardId: card.id,
      moods: [...CORE_EXPRESSION_MOODS],
      shouldStop: () => batchStopRef.current,
      onProgress: (st) => setBatchGen(st),
      generateOne: async (m: CoreExpressionMood) => {
        const t0 = Date.now();
        const base = await expressionPayload(card, m);
        const payload = forceRefreshSpec && first ? { ...base, forceRefreshSpec: true } : base;
        first = false;
        const res = await withClientTimeout(
          (call as (a: unknown) => Promise<unknown>)(payload),
          AVATAR_CLIENT_TIMEOUT_MS,
        );
        if (res && typeof res === "object" && typeof (res as { identityLock?: unknown }).identityLock === "string") {
          setLockMethod((res as { identityLock: string }).identityLock);
        }
        return checkAvatarGenResponse(res, card.id, Date.now() - t0, typeof location !== "undefined" ? location.origin : null);
      },
      onSaved: async (m, blobUrl) => {
        const next = updateCard(libraryRef.current, card.id, { avatar: { expressions: { [m]: blobUrl } } });
        await commitLibrary(next);
      },
    });
  };

  /** v2.1.0：手動觸發 GitHub 最新版檢查（靜默降級）。 */
  const runReleaseCheck = async () => {
    setCheckingRelease(true);
    try {
      const r = await checkLatestRelease(APP_VERSION);
      setReleaseInfo(r);
    } finally {
      setCheckingRelease(false);
    }
  };

  /** v2.1.0：複製五語標準原地升級指令。 */
  const copyUpgradePrompt = () => {
    const target = releaseInfo?.status === "update_available" ? releaseInfo.latestVersion : undefined;
    const prompt = buildInPlaceUpgradePrompt(uiLocale, APP_VERSION, target);
    void navigator.clipboard?.writeText(prompt).then(() => {
      setUpgradeCopied(true);
      window.setTimeout(() => setUpgradeCopied(false), 3500);
    }).catch(() => {
      setNotice(prompt);
    });
  };

  /** v2.1.0：零權限 10 秒即刻體驗互動。 */
  const runInstantDemo = () => {
    const card = selectedCard(libraryRef.current);
    const demo = getQuickDemoTurn(uiLocale, card.presetId);
    setReplyLine(demo.replyText);
    setMood(demo.mood);
    setShowOnboarding(false);
    markOnboarded(typeof localStorage !== "undefined" ? localStorage : null);
  };

  /** v1.4.0：表情圖存在目前角色卡（IndexedDB），並同步到畫面上的差分圖。 */
  const setCardExpression = (key: CardExpressionKey, dataUrl: string | null) => {
    const lib = libraryRef.current;
    const next = dataUrl ? updateCard(lib, lib.selectedId, { avatar: { expressions: { [key]: dataUrl } } }) : removeCardExpression(lib, lib.selectedId, key);
    void commitLibrary(next);
  };

  const report = () => {
    const f = (k: CheckKey) => statusLabel(diag[k].status) + "｜" + diag[k].message + (diag[k].ms !== null ? "｜" + diag[k].ms + " ms" : "");
    return ["裝置：" + device, "1 後鏡頭：" + f("camera"), "2 鏡頭＋麥克風：" + f("mic"), "3 閘門＋送圖：" + f("gate"), "4 語音輸入與播報：" + f("voice")].join("\n");
  };

  // ---------- v1.3.0 免手按循環 ----------
  const scheduleHfUnmute = (delayMs = 800) => {
    if (hfUnmuteTimer.current) window.clearTimeout(hfUnmuteTimer.current);
    hfUnmuteTimer.current = window.setTimeout(() => {
      hfUnmuteTimer.current = null;
      if (!hfRef.current) return;
      if (speechPlayer.isSpeaking) {
        scheduleHfUnmute(300);
        return;
      }
      hfRef.current.setMuted(false);
      setHfState("listening");
      setLight("listening");
    }, delayMs);
  };

  const stopHandsfree = (next: HfState = "off") => {
    hfGen.current++;
    if (hfUnmuteTimer.current) window.clearTimeout(hfUnmuteTimer.current);
    hfUnmuteTimer.current = null;
    hfRef.current?.stop();
    hfRef.current = null;
    setHfState(next);
    setHfCountdown(null);
    setHfProgress(null);
    setHfLevel(0);
    setLight("idle");
  };

  const sendHandsfreeText = async (text: string, look: boolean) => {
    const session = hfRef.current;
    session?.setMuted(true);
    setHfState("muted");
    setHfCountdown(null);
    try {
      if (look) {
        const currentMode = (characterRef.current ?? character).mode;
        const oneShot = modePolicy(currentMode).oneShotCamera;
        await ensureCamera();
        const s = await captureSendJpeg();
        beginLookFeedback(s.dataUrl);
        if (oneShot) releaseCamera();
        const r = await sendTurn({ path: "look", text, imageBase64: s.base64 });
        endLookFeedback();
        if (r.error) showError(i18nText(uiLocale, "errNoReply", { error: r.error }));
      } else {
        const r = await sendTurn({ path: "chat", text });
        if (r.error) showError(i18nText(uiLocale, "errNoReply", { error: r.error }));
      }
    } catch (e) {
      showError(i18nText(uiLocale, "errNoFrame", { error: errorText(e) }));
      // v1.3.1：取畫面失敗也收掉等待狀態並回到預設待機
      endLookFeedback();
      setMood(null);
    } finally {
      // 播報結束後等 800 ms 自動再開麥
      if (hfRef.current) scheduleHfUnmute(hfUnmuteDelayMs(prefsRef.current.sensitivity));
    }
  };

  const handleHandsfreeText = (raw: string) => {
    const text = raw.trim();
    if (!text || !hfRef.current) return;
    if (hfStateRef.current === "muted" || hfStateRef.current === "paused") return;
    const cmd = parseVoiceCommand(text);
    setHeard(i18nText(uiLocale, "heardPrefix", { text }));
    if (cmd.action === "quiet") {
      speechPlayer.cancel();
      setNotice(i18nText(uiLocale, "noticeQuiet"));
      return;
    }
    if (cmd.action === "clear") {
      setHeard("");
      setTyped("");
      setNotice(i18nText(uiLocale, "noticeCleared"));
      return;
    }
    if (cmd.action === "end-handsfree") {
      stopHandsfree("off");
      setNotice(i18nText(uiLocale, "noticeHfEnded"));
      return;
    }
    if (busy) return;
    if (cmd.action === "look") {
      void sendHandsfreeText(cmd.text, true);
      return;
    }
    void sendHandsfreeText(text, false);
  };

  const startHandsfreeMode = async () => {
    if (hfRef.current || hfStateRef.current === "loading") return;
    const gen = ++hfGen.current;
    speechPlayer.cancel();
    setNotice("");
    setHfState("loading");
    setHfProgress(0);
    const c = characterRef.current ?? character;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const preferNative = !!speechRecognitionCtor() && !shouldUseKeyboardVoiceFallback(ua, true);
    try {
      const session = await startHandsfree(
        {
          sensitivity: prefsRef.current.sensitivity,
          pauseSec: prefsRef.current.pauseSec,
          languageMode: c.language,
          browserLang: browserLang(),
          preferNative,
          recognitionLang: recognitionLangFor(c),
        },
        {
          onLevel: (level) => setHfLevel(level),
          onSpeechStart: () => {
            if (hfStateRef.current === "listening") setHfState("speaking");
          },
          onCountdown: (sec) => setHfCountdown(sec),
          onUtterance: (text) => {
            setHfState((st) => (st === "speaking" ? "listening" : st));
            handleHandsfreeText(text);
          },
          onNoSpeech: () => {
            setHfState("paused");
            setLight("idle");
          },
          onNoise: () => setNotice(i18nText(uiLocale, "noticeNoise")),
          onProgress: (f) => setHfProgress(f),
          onError: (msg) => setNotice(msg),
        },
      );
      if (gen !== hfGen.current) {
        session.stop();
        return;
      }
      hfRef.current = session;
      setHfProgress(null);
      setHfState("listening");
      setLight("listening");
      setNotice(session.engine === "native" ? i18nText(uiLocale, "noticeHfNative") : i18nText(uiLocale, "noticeHfLocal"));
    } catch (e) {
      if (gen !== hfGen.current) return;
      // 平滑降級：不報錯、不卡死，回到鍵盤麥克風或打字
      stopHandsfree("fallback");
      if (prefsRef.current.compactHud) setDrawerOpen(true);
      window.setTimeout(() => typedInputRef.current?.focus(), prefsRef.current.compactHud ? 80 : 0);
      setNotice(i18nText(uiLocale, "noticeHfUnavailable", { error: errorText(e) }));
    }
  };

  const toggleHandsfree = () => {
    if (hfStateRef.current === "paused") {
      hfRef.current?.resume();
      setHfState("listening");
      setLight("listening");
      return;
    }
    if (hfRef.current || hfStateRef.current === "loading") {
      stopHandsfree("off");
      setNotice(i18nText(uiLocale, "hfTapClose"));
      return;
    }
    void startHandsfreeMode();
  };

  // 播報期間靜音麥克風；播報結束由 scheduleHfUnmute 處理
  useEffect(() => {
    const id = window.setInterval(() => {
      const session = hfRef.current;
      if (!session) return;
      if (speechPlayer.isSpeaking && (hfStateRef.current === "listening" || hfStateRef.current === "speaking")) {
        session.setMuted(true);
        setHfState("muted");
      } else if (
        hfStateRef.current === "muted" &&
        !speechPlayer.isSpeaking &&
        !activityRef.current.busy &&
        hfUnmuteTimer.current === null
      ) {
        // 自動陪看或其他播報結束後，也在 800 ms 後自動再開麥
        scheduleHfUnmute(800);
      }
    }, 150);
    return () => window.clearInterval(id);
  }, []);

  const runHandsfreeDiag = async () => {
    setHfDiagRunning(true);
    setHfDiag(null);
    try {
      const lines = await runHandsfreeDiagnostics({ languageMode: (characterRef.current ?? character).language, loadModel: true });
      setHfDiag(lines);
    } catch (e) {
      setHfDiag([{ name: "診斷", status: "FAIL", detail: errorText(e), ms: null }]);
    } finally {
      setHfDiagRunning(false);
    }
  };

  const preset = PRESETS.find((p) => p.id === character.presetId) ?? PRESETS[1];
  // v1.3.0：HUD 顯示用
  const hudMood: Mood | "none" = waitSince !== null ? "thinking" : mood ?? "none";
  const hudMotion = waitSince !== null || light === "thinking" || light === "looking" ? "thinking" : light === "speaking" || speechPlayer.isSpeaking ? "speaking" : "idle";
  const hudAvatar = pickExpression(character.avatarDataUrl, prefs.expressions, hudMood === "none" ? null : hudMood);
  const navLangs = browserLanguagesList();
  const navLang = typeof navigator !== "undefined" ? navigator.language : null;
  const detectedDeviceLocale = detectPlayerLocale(navLangs, navLang);
  const uiLocale: UiLocale = resolveEffectiveLocale(character.language, navLangs, navLang);
  const hfLang = uiLanguage(character.language, navLang, navLangs);
  const voicePickInfo = pickBestVoiceDetailed(voices, uiLocale, character.voice.voiceURI);
  const waitStageLabel = (elapsed: number) => {
    const st = waitStageKey(elapsed);
    return st === "sending" ? i18nText(uiLocale, "waitSending") : st === "looking" ? i18nText(uiLocale, "waitLooking") : i18nText(uiLocale, "waitComposing");
  };
  const lightLabel = (l: Light) =>
    l === "idle" ? i18nText(uiLocale, "lightIdle") : l === "listening" ? i18nText(uiLocale, "lightListening") : l === "looking" ? i18nText(uiLocale, "lightLooking") : l === "thinking" ? i18nText(uiLocale, "lightThinking") : i18nText(uiLocale, "lightSpeaking");
  const lookLabel = mode === "daily" ? i18nText(uiLocale, "btnLookDaily") : i18nText(uiLocale, "btnLook");
  const lookSub = mode === "daily" ? i18nText(uiLocale, "lookSubDaily") : mode === "life_assist" ? i18nText(uiLocale, "lookSubLife") : i18nText(uiLocale, "lookSubGaming");
  const modeLabel = mode === "gaming" ? i18nText(uiLocale, "modeGamingLabel") : mode === "daily" ? i18nText(uiLocale, "modeDailyLabel") : i18nText(uiLocale, "modeLifeLabel");
  const checkTitle = (k: CheckKey) => i18nText(uiLocale, k === "camera" ? "diagCameraTitle" : k === "mic" ? "diagMicTitle" : k === "gate" ? "diagGateTitle" : "diagVoiceTitle");
  const diagStatusLabel = (st: DiagResult["status"]) => (st === "IDLE" ? i18nText(uiLocale, "diagNotTested") : st === "RUNNING" ? i18nText(uiLocale, "diagTesting") : st);
  const genText = {
    mainRunning: i18nText(uiLocale, "genMainRunning"),
    mainDone: (sec: string) => i18nText(uiLocale, "genMainDone", { sec }),
    exprRunning: (mood: string) => i18nText(uiLocale, "genExprRunning", { mood }),
    exprDone: (mood: string, sec: string) => i18nText(uiLocale, "genExprDone", { mood, sec }),
    failed: (error: string) => i18nText(uiLocale, "genFailed", { error }),
  };
  const genreLabel = (g: GameGenreId) =>
    g === "soulslike"
      ? i18nText(uiLocale, "genreSoulslike")
      : g === "rpg"
        ? i18nText(uiLocale, "genreRpg")
        : g === "shooter"
          ? i18nText(uiLocale, "genreShooter")
          : g === "puzzle"
            ? i18nText(uiLocale, "genrePuzzle")
            : i18nText(uiLocale, "genreGacha");
  const hfStatusText =
    hfState === "off"
      ? ""
      : hfState === "loading"
        ? HF_TEXT[hfLang].loading + (hfProgress !== null ? " " + Math.round(hfProgress * 100) + "%" : "")
        : hfState === "speaking" && hfCountdown !== null
          ? hfCountdown.toFixed(1) + " " + HF_TEXT[hfLang].countdown
          : hfState === "speaking"
            ? HF_TEXT[hfLang].speaking
            : HF_TEXT[hfLang][hfState] ?? "";
  const visibleVoices = filterVoicesByLanguage(voices, voiceFilter);
  const showAvatar = character.displayMode === "avatar" && !!character.avatarDataUrl;
  const effectiveLight: Light = holding ? "listening" : light;

  const holdHandlers = (path: TurnPath) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 不支援就算了
      }
      void beginHold(path);
    },
    onPointerUp: () => void endHold(),
    onPointerCancel: () => cancelHold(),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <div className={"gb-root" + (settingsOpen || drawerOpen || tabHidden ? " gb-paused-anim" : "")}>
      <style>{STYLE}</style>

      <header className="gb-head">
        <div className="gb-title">
          <span className={"gb-light gb-light-" + effectiveLight} aria-hidden="true" />
          <h1>{character.name}</h1>
          <span className="gb-state">
            {effectiveLight === "idle"
              ? i18nText(uiLocale, "lightIdle")
              : effectiveLight === "listening"
                ? i18nText(uiLocale, "lightListening")
                : effectiveLight === "looking"
                  ? i18nText(uiLocale, "lightLooking")
                  : effectiveLight === "thinking"
                    ? i18nText(uiLocale, "lightThinking")
                    : i18nText(uiLocale, "lightSpeaking")}
          </span>
        </div>
        <div className="gb-head-actions">
          <button className="gb-icon-btn" onClick={() => { setDrawerOpen(false); updatePrefs({ compactHud: !prefs.compactHud }); }} aria-pressed={!prefs.compactHud}>
            {prefs.compactHud ? i18nText(uiLocale, "btnExpand") : i18nText(uiLocale, "btnCompact")}
          </button>
          {prefs.compactHud && (
            <button className="gb-icon-btn" onClick={() => setDrawerOpen(true)} aria-label={i18nText(uiLocale, "btnMore")}>
              {i18nText(uiLocale, "btnMore")}
            </button>
          )}
          <button className="gb-icon-btn" onClick={() => setSettingsOpen(true)} aria-label={i18nText(uiLocale, "btnSettings")}>
            {i18nText(uiLocale, "btnSettings")}
          </button>
        </div>
      </header>

      {offline && <div className="gb-offline-bar" role="status">{i18nText(uiLocale, "offlineBanner")}</div>}

      {!prefs.compactHud && (
      <>
      <div className="gb-modes" role="radiogroup" aria-label={i18nText(uiLocale, "ariaModeGroup")}>
        {COMPANION_MODES.map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={m === mode}
            className={"gb-mode-btn" + (m === mode ? " gb-mode-on" : "")}
            onClick={() => switchMode(m)}
          >
            <span className="gb-mode-icon" aria-hidden="true">{MODE_LABELS[m].icon}</span>
            <span className="gb-mode-label">{m === "gaming" ? i18nText(uiLocale, "modeGamingLabel") : m === "daily" ? i18nText(uiLocale, "modeDailyLabel") : i18nText(uiLocale, "modeLifeLabel")}</span>
            <small>{m === "gaming" ? i18nText(uiLocale, "modeGamingShort") : m === "daily" ? i18nText(uiLocale, "modeDailyShort") : i18nText(uiLocale, "modeLifeShort")}</small>
          </button>
        ))}
      </div>
      <p className="gb-mode-hint">{mode === "gaming" ? i18nText(uiLocale, "modeGamingHint") : mode === "daily" ? i18nText(uiLocale, "modeDailyHint") : i18nText(uiLocale, "modeLifeHint")}</p>

      {policy.focusTimerAvailable && (
        <div className="gb-focus" aria-label={i18nText(uiLocale, "focusTitle")}>
          <span className="gb-focus-title">{i18nText(uiLocale, "focusTitle")}</span>
          <div className="gb-focus-opts">
            {FOCUS_OPTIONS.map((m) => (
              <button
                key={m}
                className={"gb-chip" + (character.focusMinutes === m ? " gb-chip-on" : "")}
                onClick={() => chooseFocus(m)}
                aria-pressed={character.focusMinutes === m}
              >
                {m ? i18nText(uiLocale, "focusMinutes", { m }) : i18nText(uiLocale, "focusOff")}
              </button>
            ))}
          </div>
          {focus.phase !== "off" && (
            <small className="gb-focus-left">
              {focus.phase === "reminded"
                ? i18nText(uiLocale, "focusReminded")
                : focus.phase === "due"
                  ? i18nText(uiLocale, "focusDue")
                  : i18nText(uiLocale, "focusLeft", { m: Math.ceil(focusLeftMs / 60000) })}
              {focus.phase === "reminded" && (
                <button className="gb-chip gb-chip-small" onClick={() => applyFocus(restartFocus(focusRef.current, Date.now()))}>
                  {i18nText(uiLocale, "focusAgain")}
                </button>
              )}
            </small>
          )}
        </div>
      )}

      </>
      )}

      {/* v1.3.0 路線 A：極簡陪玩 HUD（預設），可一鍵展開成完整畫面 */}
      {prefs.compactHud && (
        <section className={"gb-hud gb-mood-" + hudMood} aria-label={i18nText(uiLocale, "ariaCompact")}>
          <button
            type="button"
            className={"gb-hud-avatar gb-anim-" + hudMotion + (hudMood !== "none" ? " gb-mood-" + hudMood : "")}
            onClick={tapToStopSpeaking}
            aria-label={i18nText(uiLocale, "ariaAvatarStop")}
          >
            <img decoding="async" loading="lazy" src={hudAvatar || DEFAULT_AVATAR_SVG_DATA_URL} alt={character.name} />
          </button>
          <div className="gb-hud-name">
            <strong>{character.name}</strong>
            <span className="gb-state">{hudMood !== "none" ? exprLabel(uiLocale, hudMood) + "・" : ""}{lightLabel(effectiveLight)}</span>
          </div>
          <div className="gb-bubble" onClick={tapToStopSpeaking} aria-live="polite">
            <p>{replyLine || localizedGreeting(uiLocale, selectedCard(library).greeting || preset?.greeting)}</p>
            {waitSince !== null && (
              <div className="gb-wait">
                {lookThumb && <img decoding="async" loading="lazy" className="gb-wait-thumb" src={lookThumb} alt="" />}
                <span className="gb-wait-text">{waitStageLabel(waitTick - waitSince)} {waitedSeconds(waitSince, waitTick)}s</span>
                <button type="button" className="gb-btn gb-small-btn" onClick={(e) => { e.stopPropagation(); cancelCurrentTurn(); }}>
                  {i18nText(uiLocale, "btnCancelWait")}
                </button>
              </div>
            )}
            {busy && waitSince === null && (
              <div className="gb-retry-row">
                <button type="button" className="gb-btn gb-small-btn" onClick={(e) => { e.stopPropagation(); cancelCurrentTurn(); }}>
                  {i18nText(uiLocale, "btnCancelWait")}
                </button>
              </div>
            )}
            {effectiveLight === "speaking" && <small>{i18nText(uiLocale, "tapToInterrupt")}</small>}
            {hfStatusText && <small className="gb-hf-status">{hfStatusText}</small>}
            {hfState === "loading" && <small>{i18nText(uiLocale, "moonshineSlowHint")}</small>}
            {notice && <small className="gb-notice">{notice}</small>}
            {lastFailedTurn && !busy && (
              <div className="gb-retry-row">
                <button
                  type="button"
                  className="gb-btn gb-small-btn gb-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    const prev = lastFailedTurn;
                    setLastFailedTurn(null);
                    setNotice("");
                    void sendTurn(prev).then((r) => { if (r.error) showError(r.error); });
                  }}
                >
                  {i18nText(uiLocale, "btnRetryLast")}
                </button>
              </div>
            )}
            {heard && <small>{heard}</small>}
          </div>
          {showOnboarding && !hasChatted && !busy && (
            <div className="gb-field" style={{ width: "100%", marginTop: 6, padding: "8px 10px" }}>
              <strong>{t210(uiLocale, "onboardTitle")}</strong>
              <p className="gb-small" style={{ margin: "4px 0" }}>{t210(uiLocale, "onboardDesc")}</p>
              <div className="gb-row">
                <button type="button" className="gb-btn gb-small-btn gb-primary" onClick={runInstantDemo}>
                  {t210(uiLocale, "onboardTryBtn")}
                </button>
                <button
                  type="button"
                  className="gb-btn gb-small-btn"
                  onClick={() => {
                    setShowOnboarding(false);
                    markOnboarded(typeof localStorage !== "undefined" ? localStorage : null);
                  }}
                >
                  {t210(uiLocale, "onboardDismiss")}
                </button>
              </div>
            </div>
          )}
          {ecoActive && <p className="gb-small">{t210(uiLocale, "ecoTip")}</p>}
          {!hasChatted && !busy && (
            <div className="gb-quick-pills" aria-label="Quick start">
              <button type="button" className="gb-pill" onClick={() => void sendTurn({ path: "chat", text: i18nText(uiLocale, "quickHello") }).then((r) => { if (r.error) showError(r.error); })}>
                {i18nText(uiLocale, "quickHello")}
              </button>
              <button type="button" className="gb-pill" onClick={() => void sendTurn({ path: "chat", text: i18nText(uiLocale, "quickBoss") }).then((r) => { if (r.error) showError(r.error); })}>
                {i18nText(uiLocale, "quickBoss")}
              </button>
              <button type="button" className="gb-pill" onClick={() => { setSettingsTab("character"); setSettingsOpen(true); }}>
                {i18nText(uiLocale, "quickAvatar")}
              </button>
            </div>
          )}
          {mode === "gaming" && (
            <div className="gb-genre-row" role="group" aria-label={i18nText(uiLocale, "genreTitle")}>
              {GAME_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={"gb-pill" + (prefs.gameGenre === g ? " gb-pill-on" : "")}
                  aria-pressed={prefs.gameGenre === g}
                  onClick={() => updatePrefs({ gameGenre: prefs.gameGenre === g ? null : g })}
                >
                  {genreLabel(g)}
                </button>
              ))}
            </div>
          )}
          {hfState !== "off" && hfState !== "fallback" && (
            <div className="gb-meter gb-hf-meter" aria-label={i18nText(uiLocale, "ariaHfMeter")}>
              <div style={{ width: Math.round(hfLevel * 100) + "%" }} />
            </div>
          )}
          <div className="gb-hud-actions">
            <button
              type="button"
              className={"gb-hud-btn gb-hud-main" + (hfState !== "off" && hfState !== "fallback" ? " gb-on" : "")}
              onClick={toggleHandsfree}
              aria-pressed={hfState !== "off" && hfState !== "fallback"}
            >
              {hfState === "off" || hfState === "fallback" ? i18nText(uiLocale, "hfOpen") : hfState === "paused" ? i18nText(uiLocale, "hfResume") : i18nText(uiLocale, "hfOn")}
              <small>{hfState === "loading" ? i18nText(uiLocale, "hfPreparing") + (hfProgress !== null ? " " + Math.round(hfProgress * 100) + "%" : "") : hfState === "off" || hfState === "fallback" ? i18nText(uiLocale, "hfHintIdle") : i18nText(uiLocale, "hfTapClose")}</small>
            </button>
            <button type="button" className="gb-hud-btn" onClick={() => void lookNow()} disabled={busy}>
              👀 {lookLabel}
              <small>{lookSub}</small>
            </button>
          </div>
        </section>
      )}

      {!prefs.compactHud && (
      <>
      {showAvatar && (
        <section className={"gb-avatar-card gb-anim-" + hudMotion + " gb-mood-" + hudMood} onClick={tapToStopSpeaking}>
          <img decoding="async" loading="lazy" src={(hudAvatar ?? character.avatarDataUrl) as string} alt={character.name} />
          <div>
            <strong>{character.name}</strong>
            <p>{presetLabel(uiLocale, preset?.id, preset?.label ?? "")}</p>
          </div>
        </section>
      )}

      <section className="gb-subtitle" aria-live="polite" onClick={tapToStopSpeaking}>
        <p>{replyLine || localizedGreeting(uiLocale, selectedCard(library).greeting || preset?.greeting)}</p>
        {lastMeta && <small>{lastMeta}</small>}
        {notice && <small className="gb-notice">{notice}</small>}
        {heard && <small>{heard}</small>}
      </section>

      {holding && (
        <div className="gb-meter" aria-label={i18nText(uiLocale, "ariaVolume")}>
          <div style={{ width: Math.round(level * 100) + "%" }} />
          <span>{i18nText(uiLocale, "releaseToSend")}</span>
        </div>
      )}

      {waitSince !== null && (
        <div className="gb-wait gb-wait-full">
          {lookThumb && <img decoding="async" loading="lazy" className="gb-wait-thumb" src={lookThumb} alt="" />}
          <span className="gb-wait-text">{waitStageLabel(waitTick - waitSince)} {waitedSeconds(waitSince, waitTick)}s</span>
          <button type="button" className="gb-btn gb-small-btn" onClick={cancelCurrentTurn}>
            {i18nText(uiLocale, "btnCancelWait")}
          </button>
        </div>
      )}
      </>
      )}

      <div
        className={
          "gb-preview" +
          (prefs.compactHud
            ? prefs.miniPreview && cameraOn
              ? " gb-preview-mini"
              : " gb-preview-min"
            : cameraOn && character.displayMode === "avatar"
              ? ""
              : " gb-preview-min")
        }
      >
        <video ref={videoRef} playsInline muted autoPlay />
        {prefs.compactHud && prefs.miniPreview && cameraOn && (
          <button type="button" className="gb-mini-fold" onClick={() => updatePrefs({ miniPreview: false })}>
            {i18nText(uiLocale, "foldPreview")}
          </button>
        )}
      </div>
      {prefs.compactHud && cameraOn && !prefs.miniPreview && (
        <button type="button" className="gb-chip gb-mini-show" onClick={() => updatePrefs({ miniPreview: true })}>
          {i18nText(uiLocale, "showPreview")}
        </button>
      )}
      {prefs.compactHud && !cameraOn && mode !== "daily" && (
        <button
          type="button"
          className="gb-chip gb-mini-show"
          onClick={() => {
            updatePrefs({ miniPreview: true });
            void ensureCamera().catch((e) => showError(i18nText(uiLocale, "errCamera", { error: errorText(e) })));
          }}
        >
          {i18nText(uiLocale, "openMiniPreview")}
        </button>
      )}
      {!prefs.compactHud && (
        <div className="gb-hud-actions gb-full-hf">
          <button type="button" className={"gb-hud-btn gb-hud-main" + (hfState !== "off" && hfState !== "fallback" ? " gb-on" : "")} onClick={toggleHandsfree}>
            {hfState === "off" || hfState === "fallback" ? i18nText(uiLocale, "hfOpen") : hfState === "paused" ? i18nText(uiLocale, "hfResume") : i18nText(uiLocale, "hfOn")}
            <small>{hfStatusText || i18nText(uiLocale, "hfHintIdle")}</small>
          </button>
        </div>
      )}
      {!prefs.compactHud && (
      <>
      <form
        className="gb-type"
        onSubmit={(e) => {
          e.preventDefault();
          void sendTyped();
        }}
      >
        <input
          ref={typedInputRef}
          className="gb-input"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onFocus={() => speechPlayer.cancel()}
          placeholder={i18nText(uiLocale, "placeholderType")}
          maxLength={500}
          {...FIELDS.sendBuddyTurn.text}
        />
        <button className="gb-btn gb-send" type="submit" disabled={!typed.trim()}>
          {i18nText(uiLocale, "sendLabel")}
        </button>
      </form>

      <nav className="gb-thumb" aria-label={i18nText(uiLocale, "ariaActions")}>
        <button
          className={"gb-thumb-btn gb-thumb-main" + (voiceListening ? " gb-holding" : "")}
          onClick={() => void onVoiceChat()}
          disabled={busy && !voiceListening}
          aria-label={i18nText(uiLocale, "talkLabel")}
        >
          {i18nText(uiLocale, "talkLabel")}
          <small>{voiceListening ? i18nText(uiLocale, "talkListening") : i18nText(uiLocale, "talkSub")}</small>
        </button>
        <button className={"gb-thumb-btn" + (holding && holdPath.current === "look" ? " gb-holding" : "")} onClick={() => void lookNow()}>
          {lookLabel}
          <small>{lookSub}</small>
        </button>
        {policy.buttons.third.kind === "auto-watch" ? (
          <button className={"gb-thumb-btn" + (gateOn ? " gb-on" : "")} onClick={() => void toggleGate()} aria-pressed={gateOn}>
            {i18nText(uiLocale, "autoWatchLabel")}
            <small>{gateOn ? i18nText(uiLocale, "autoWatchOnSub") : i18nText(uiLocale, "autoWatchOffSub")}</small>
          </button>
        ) : (
          <button className={"gb-thumb-btn" + (muted ? " gb-on" : "")} onClick={toggleMute} aria-pressed={muted}>
            {muted ? i18nText(uiLocale, "soundOn") : i18nText(uiLocale, "muteLabel")}
            <small>{muted ? i18nText(uiLocale, "mutedSub") : i18nText(uiLocale, "subtitleOnlySub")}</small>
          </button>
        )}
      </nav>
      <p className="gb-tip">
        {mode === "daily"
          ? i18nText(uiLocale, "tipDaily")
          : i18nText(uiLocale, "tipLook", { look: lookLabel })}
      </p>

      {gateLog.length > 0 && (
        <ul className="gb-log">
          {gateLog.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}

      <details className="gb-advanced">
        <summary>{i18nText(uiLocale, "advancedSummary")}</summary>
        <p className="gb-small">{i18nText(uiLocale, "versionFooter", { device, mode: modeLabel })}</p>
        <button className="gb-btn gb-primary gb-big" disabled={busy} onClick={() => void runAll()}>
          {i18nText(uiLocale, "diagRunAll")}
        </button>
        {CHECKS.map((c) => (
          <div className="gb-check" key={c.key}>
            <div className="gb-check-head">
              <span>{checkTitle(c.key)}</span>
              <span className={"gb-badge gb-" + diag[c.key].status.toLowerCase()}>{diagStatusLabel(diag[c.key].status)}</span>
            </div>
            <p className="gb-small">
              {diag[c.key].status === "IDLE" ? i18nText(uiLocale, "diagIdle") : diag[c.key].message}
              {diag[c.key].ms !== null ? "｜" + diag[c.key].ms + " ms" : ""}
            </p>
            <button
              className="gb-btn gb-small-btn"
              disabled={busy}
              onClick={() => void ({ camera: checkCamera, mic: checkMic, gate: checkGate, voice: checkVoice })[c.key]()}
            >
              {i18nText(uiLocale, "diagOnlyThis")}
            </button>
          </div>
        ))}
        <label className="gb-btn gb-file">
          {i18nText(uiLocale, "diagManualPhoto")}
          <input type="file" accept="image/*" capture="environment" onChange={(e) => void onManualPhoto(e.target.files?.[0])} />
        </label>
        {shot && <img className="gb-shot" src={shot} alt={i18nText(uiLocale, "ariaShot")} />}
        <button className="gb-btn" onClick={() => setReportText(report())}>
          {i18nText(uiLocale, "diagMakeReport")}
        </button>
        {reportText && <textarea className="gb-report" readOnly value={reportText} onFocus={(e) => e.target.select()} />}
        <div className="gb-check">
          <div className="gb-check-head">
            <span>{i18nText(uiLocale, "diagHfTitle")}</span>
          </div>
          <p className="gb-small">{i18nText(uiLocale, "diagHfDesc")}</p>
          <button className="gb-btn gb-primary gb-big" disabled={hfDiagRunning} onClick={() => void runHandsfreeDiag()}>
            {hfDiagRunning ? i18nText(uiLocale, "diagRunning") : i18nText(uiLocale, "diagHfBtn")}
          </button>
          {hfDiag && (
            <ul className="gb-log gb-diag-lines">
              {hfDiag.map((l) => (
                <li key={l.name}>
                  <span className={"gb-badge gb-" + l.status.toLowerCase()}>{l.status}</span> {l.name}｜{l.detail}
                  {l.ms !== null ? "｜" + l.ms + " ms" : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
      </>
      )}


      {settingsOpen && (
        <div className="gb-drawer-mask" onClick={() => setSettingsOpen(false)}>
          <aside className="gb-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={i18nText(uiLocale, "ariaSettings")}>
            <div className="gb-drawer-head">
              <h2>{i18nText(uiLocale, "settingsTitle")}</h2>
              <button className="gb-icon-btn" onClick={() => setSettingsOpen(false)}>
                {i18nText(uiLocale, "btnClose")}
              </button>
            </div>

            <div className="gb-tabs" role="tablist" aria-label={i18nText(uiLocale, "settingsTitle")}>
              <button type="button" role="tab" aria-selected={settingsTab === "character"} className={"gb-tab" + (settingsTab === "character" ? " gb-tab-on" : "")} onClick={() => setSettingsTab("character")}>
                {i18nText(uiLocale, "tabCharacter")}
              </button>
              <button type="button" role="tab" aria-selected={settingsTab === "voice"} className={"gb-tab" + (settingsTab === "voice" ? " gb-tab-on" : "")} onClick={() => setSettingsTab("voice")}>
                {i18nText(uiLocale, "tabVoice")}
              </button>
              <button type="button" role="tab" aria-selected={settingsTab === "play"} className={"gb-tab" + (settingsTab === "play" ? " gb-tab-on" : "")} onClick={() => setSettingsTab("play")}>
                {i18nText(uiLocale, "tabPlay")}
              </button>
            </div>

            {settingsTab === "character" && (
              <>
                {/* v2.0.0：角色卡與內建 4 範本 */}
                <div className="gb-field gb-cards" aria-label={i18nText(uiLocale, "cardsTitle")}>
                  <strong>{i18nText(uiLocale, "cardsTitle")}</strong>
                  <div className="gb-card-list" role="listbox" aria-label={i18nText(uiLocale, "cardsTitle")}>
                    {library.cards.map((c) => {
                      const thumb = resolveImage(c.avatar.main);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="option"
                          aria-selected={c.id === library.selectedId}
                          className={"gb-card-chip" + (c.id === library.selectedId ? " gb-primary" : "")}
                          onClick={() => {
                            speechPlayer.cancel();
                            void commitLibrary(selectCard(libraryRef.current, c.id));
                          }}
                        >
                          <img decoding="async" loading="lazy" src={thumb || DEFAULT_AVATAR_SVG_DATA_URL} alt="" />
                          <span>{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="gb-row gb-card-actions">
                    <button
                      type="button"
                      className="gb-btn"
                      onClick={() => {
                        const r = addCard(libraryRef.current);
                        if (r.error) setCardNotice(r.error);
                        else {
                          setCardNotice(i18nText(uiLocale, "noticeCardAdded"));
                          void commitLibrary(r.library);
                        }
                      }}
                    >
                      {i18nText(uiLocale, "cardAdd")}
                    </button>
                    <button
                      type="button"
                      className="gb-btn"
                      onClick={() => {
                        const r = duplicateCard(libraryRef.current, libraryRef.current.selectedId);
                        if (r.error) setCardNotice(r.error);
                        else {
                          setCardNotice(i18nText(uiLocale, "noticeCardDuplicated"));
                          void commitLibrary(r.library);
                        }
                      }}
                    >
                      {i18nText(uiLocale, "cardDuplicate")}
                    </button>
                    <button
                      type="button"
                      className="gb-btn"
                      disabled={library.cards.length <= 1}
                      onClick={() => {
                        const r = deleteCard(libraryRef.current, libraryRef.current.selectedId);
                        if (!r.ok) setCardNotice(r.error ?? i18nText(uiLocale, "noticeCannotDelete"));
                        else {
                          setCardNotice(i18nText(uiLocale, "noticeCardDeleted"));
                          void commitLibrary(r.library);
                        }
                      }}
                    >
                      {i18nText(uiLocale, "cardDelete")}
                    </button>
                  </div>
                  <span className="gb-small">{i18nText(uiLocale, "cardTemplatesTitle")}</span>
                  <div className="gb-tpl-row">
                    {CARD_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        className="gb-pill"
                        onClick={() => {
                          const fresh = createCardFromTemplate(tpl.id, uiLocale, libraryRef.current.cards);
                          const next = { ...libraryRef.current, selectedId: fresh.id, cards: [...libraryRef.current.cards, fresh] };
                          if (next.cards.length > 20) {
                            setCardNotice(i18nText(uiLocale, "noticeCardLimit"));
                            return;
                          }
                          setCardNotice(i18nText(uiLocale, "noticeTemplateAdded", { name: fresh.name }));
                          void commitLibrary(next);
                        }}
                      >
                        ＋ {tpl.locales[uiLocale].name}
                      </button>
                    ))}
                  </div>
                  {cardNotice && <p className="gb-small">{cardNotice}</p>}
                </div>

                <label className="gb-field">
                  {i18nText(uiLocale, "cardNameLabel")}
                  <input className="gb-input" value={character.name} maxLength={20} onChange={(e) => updateCharacter({ name: e.target.value })} />
                </label>

                <label className="gb-field">
                  {i18nText(uiLocale, "cardPersonaLabel")}
                  <textarea
                    className="gb-input gb-card-persona"
                    value={selectedCard(library).persona}
                    maxLength={600}
                    onChange={(e) => patchSelectedCard({ persona: e.target.value })}
                  />
                </label>

                <label className="gb-field">
                  {i18nText(uiLocale, "cardGreetingLabel")}
                  <input
                    className="gb-input"
                    value={selectedCard(library).greeting}
                    maxLength={120}
                    onChange={(e) => patchSelectedCard({ greeting: e.target.value })}
                  />
                </label>

                <div className="gb-field">
                  {i18nText(uiLocale, "personaTitle")}
                  <div className="gb-presets">
                    {PRESETS.map((p) => (
                      <button
                        key={p.id}
                        className={"gb-btn" + (p.id === character.presetId ? " gb-primary" : "")}
                        onClick={() => updateCharacter({ presetId: p.id as PresetId })}
                        aria-pressed={p.id === character.presetId}
                      >
                        {presetLabel(uiLocale, p.id, p.label)}
                      </button>
                    ))}
                  </div>
                  <p className="gb-small">{preset?.id && PRESET_PERSONA_KEYS[preset.id] ? i18nText(uiLocale, PRESET_PERSONA_KEYS[preset.id]!) : preset?.persona}</p>
                </div>

                <div className="gb-field">
                  {storageKind === "memory" && <div className="gb-warn-badge">{i18nText(uiLocale, "storageMemoryWarn")}</div>}
                  <div className="gb-row">
                    <label className="gb-btn gb-file">
                      {i18nText(uiLocale, "cardUploadMain")}
                      <input type="file" accept="image/*" onChange={(e) => void onAvatarFile(e.target.files?.[0])} />
                    </label>
                    {character.avatarDataUrl && (
                      <button className="gb-btn" onClick={() => updateCharacter({ avatarDataUrl: null, displayMode: "voice-only" })}>
                        {i18nText(uiLocale, "cardRemoveMain")}
                      </button>
                    )}
                  </div>
                  {character.avatarDataUrl && <img decoding="async" loading="lazy" className="gb-avatar-preview" src={character.avatarDataUrl} alt="" />}
                  <label className="gb-field">
                    {i18nText(uiLocale, "cardStylePromptLabel")}
                    <textarea
                      className="gb-input gb-card-persona"
                      value={selectedCard(library).stylePrompt}
                      maxLength={300}
                      placeholder="Japanese soft anime illustration, short hair, warm hoodie..."
                      onChange={(e) => patchSelectedCard({ stylePrompt: e.target.value })}
                    />
                  </label>
                  <div className="gb-row">
                    <button type="button" className="gb-btn gb-primary" disabled={avatarGen.status === "running" || batchGen.status === "running"} onClick={() => void generateAvatar()}>
                      {avatarGen.status === "running" ? i18nText(uiLocale, "cardGenRunning") + "…" : i18nText(uiLocale, "cardGenMainBtn")}
                    </button>
                  </div>
                  {avatarGen.status === "running" && (
                    <p className="gb-small gb-gen-status" role="status">
                      {avatarGen.message} {(avatarGen.elapsedMs / 1000).toFixed(1)}s
                    </p>
                  )}
                  {avatarGen.status === "ok" && <p className="gb-small gb-gen-ok">{avatarGen.message}</p>}
                  {avatarGen.status === "error" && <p className="gb-small gb-gen-error">{avatarGen.message}</p>}
                </div>

                {/* v2.0.0：5 表情差分卡片＋一鍵排隊生成＋單張補生 */}
                <div className="gb-field">
                  <div className="gb-row" style={{ alignItems: "center", justifyContent: "space-between" }}>
                    <strong>{i18nText(uiLocale, "exprTitle")}</strong>
                    {batchGen.status === "running" ? (
                      <button type="button" className="gb-btn gb-small-btn" onClick={() => { batchStopRef.current = true; }}>
                        {i18nText(uiLocale, "exprGenStop")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="gb-btn gb-small-btn gb-primary"
                        disabled={avatarGen.status === "running" || missingCoreMoods(selectedCard(library).avatar.expressions).length === 0}
                        onClick={() => void generateMissing5Expressions()}
                      >
                        {missingCoreMoods(selectedCard(library).avatar.expressions).length === 0 ? i18nText(uiLocale, "exprAllReady") : i18nText(uiLocale, "exprGenAll")}
                      </button>
                    )}
                  </div>
                  <div className="gb-row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {lockMethod && (
                      <span className="gb-pill gb-pill-on">
                        {lockMethod === "reference-edit"
                          ? t210(uiLocale, "lockBadgeRefEdit")
                          : lockMethod === "vision-spec-cache"
                            ? t210(uiLocale, "lockBadgeSpecCache")
                            : t210(uiLocale, "lockBadgePromptOnly")}
                      </span>
                    )}
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      disabled={avatarGen.status === "running" || batchGen.status === "running"}
                      onClick={() => void refreshAll5Expressions(false)}
                    >
                      {t210(uiLocale, "refreshAllExprBtn")}
                    </button>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      disabled={avatarGen.status === "running" || batchGen.status === "running"}
                      onClick={() => void refreshAll5Expressions(true)}
                    >
                      {t210(uiLocale, "refreshSpecCacheBtn")}
                    </button>
                  </div>
                  {batchGen.status === "running" && batchGen.currentMood && (
                    <p className="gb-small gb-gen-status" role="status">
                      {i18nText(uiLocale, "exprProgress", {
                        done: batchGen.doneCount + 1,
                        total: batchGen.queue.length,
                        mood: exprLabel(uiLocale, batchGen.currentMood),
                        sec: (batchGen.elapsedMs / 1000).toFixed(1) + "s",
                      })}
                    </p>
                  )}
                  <div className="gb-expr-grid">
                    {CORE_EXPRESSION_MOODS.map((m) => {
                      const img = resolveImage(selectedCard(library).avatar.expressions[m]);
                      return (
                        <div className="gb-expr-card" key={m}>
                          {img ? <img decoding="async" loading="lazy" src={img} alt={exprLabel(uiLocale, m)} /> : <span className="gb-expr-empty">{exprLabel(uiLocale, m)}</span>}
                          <small>{exprLabel(uiLocale, m)}</small>
                          <div className="gb-expr-btns">
                            <button
                              type="button"
                              className="gb-btn gb-small-btn"
                              disabled={avatarGen.status === "running" || batchGen.status === "running"}
                              onClick={() => void generateSingleExpression(m)}
                            >
                              {i18nText(uiLocale, "exprGenOne")}
                            </button>
                            <label className="gb-btn gb-file gb-small-btn">
                              {i18nText(uiLocale, "exprUpload")}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  void compressExpressionFile(f, AVATAR_MAX_WIDTH, 0.8)
                                    .then((c) => setCardExpression(m, c.dataUrl))
                                    .catch((err) => setNotice(i18nText(uiLocale, "noticeExprReadFail", { error: errorText(err) })));
                                }}
                              />
                            </label>
                            {img && (
                              <button type="button" className="gb-btn gb-small-btn" onClick={() => setCardExpression(m, null)}>
                                {i18nText(uiLocale, "exprRemove")}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="gb-field" style={{ marginTop: 8 }}>
                  <strong>{t210(uiLocale, "shareSectionTitle")}</strong>
                  <div className="gb-row" style={{ marginTop: 6, gap: 6 }}>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn gb-primary"
                      onClick={() => {
                        const code = encodeCardShareCode(selectedCard(libraryRef.current));
                        void navigator.clipboard?.writeText(code).then(() => {
                          setShareCopied(true);
                          setShareStatus(t210(uiLocale, "shareCopied"));
                          window.setTimeout(() => setShareCopied(false), 3000);
                        }).catch(() => {
                          setShareCodeInput(code);
                          setShareStatus(t210(uiLocale, "shareCopied"));
                        });
                      }}
                    >
                      {shareCopied ? i18nText(uiLocale, "jsonCopied") : t210(uiLocale, "shareCopyBtn")}
                    </button>
                  </div>
                  <div className="gb-row" style={{ marginTop: 6, gap: 6 }}>
                    <input
                      className="gb-input"
                      value={shareCodeInput}
                      placeholder={t210(uiLocale, "shareImportPlaceholder")}
                      onChange={(e) => setShareCodeInput(e.target.value)}
                      aria-label={t210(uiLocale, "shareImportPlaceholder")}
                    />
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      onClick={() => {
                        const r = decodeCardShareCode(shareCodeInput);
                        if (!r.ok) {
                          setShareStatus(t210(uiLocale, "shareImportErr"));
                          return;
                        }
                        const added = addCard(libraryRef.current, {
                          name: r.draft.name,
                          presetId: r.draft.presetId,
                          persona: r.draft.persona,
                          greeting: r.draft.greeting,
                          stylePrompt: r.draft.stylePrompt,
                          voice: {
                            langFilter: r.draft.voice.langFilter,
                            voiceURI: null,
                            rate: r.draft.voice.rate,
                            pitch: r.draft.voice.pitch,
                          },
                        });
                        if (added.error) {
                          setShareStatus(added.error);
                          return;
                        }
                        void commitLibrary(added.library).then(() => {
                          setShareCodeInput("");
                          setShareStatus(t210(uiLocale, "shareImportOk", { name: r.draft.name }));
                        });
                      }}
                    >
                      {t210(uiLocale, "shareImportBtn")}
                    </button>
                  </div>
                  {shareStatus && <p className="gb-small">{shareStatus}</p>}
                </div>

                <details className="gb-card-import">
                  <summary>{i18nText(uiLocale, "jsonTitle")}</summary>
                  <div className="gb-row gb-card-actions" style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      onClick={() => {
                        const store = imageStoreRef.current;
                        void exportLibrary(libraryRef.current, async (ref) => (store ? store.get(idbKeyOf(ref)) : imageMapRef.current[ref] ?? null)).then((txt) => {
                          setExportText(txt);
                          setCopiedJson(false);
                        });
                      }}
                    >
                      {i18nText(uiLocale, "jsonExportAll")}
                    </button>
                    {exportText && (
                      <button
                        type="button"
                        className="gb-btn gb-small-btn gb-primary"
                        onClick={() => {
                          void navigator.clipboard?.writeText(exportText).then(() => setCopiedJson(true)).catch(() => {});
                        }}
                      >
                        {copiedJson ? i18nText(uiLocale, "jsonCopied") : i18nText(uiLocale, "jsonCopy")}
                      </button>
                    )}
                  </div>
                  {exportText && <textarea className="gb-input gb-card-json" readOnly value={exportText} aria-label="Exported JSON" />}
                  <textarea
                    className="gb-input gb-card-json"
                    value={importText}
                    placeholder={i18nText(uiLocale, "jsonImportPlaceholder")}
                    onChange={(e) => setImportText(e.target.value)}
                    aria-label="Import JSON"
                  />
                  <button
                    type="button"
                    className="gb-btn"
                    onClick={() => {
                      const r = importLibrary(importText);
                      if (!r.ok) {
                        setCardNotice(i18nText(uiLocale, "noticeImportFail", { error: r.error }));
                        return;
                      }
                      void commitLibrary(r.library).then(() => {
                        setCardNotice(i18nText(uiLocale, "noticeImported", { n: r.library.cards.length }));
                        setImportText("");
                      });
                    }}
                  >
                    {i18nText(uiLocale, "jsonImportBtn")}
                  </button>
                </details>
              </>
            )}

            {settingsTab === "voice" && (
              <>
                <label className="gb-field">
                  {i18nText(uiLocale, "voiceLangModeLabel")}
                  <select
                    className="gb-input"
                    value={character.language}
                    onChange={(e) => updateCharacter({ language: e.target.value as LanguageMode })}
                  >
                    <option value="auto">{i18nText(uiLocale, "voiceLangAuto", { detected: LOCALE_DISPLAY_NAMES[detectedDeviceLocale] })}</option>
                    {LANGUAGE_MODES.filter((m) => m !== "auto").map((m) => (
                      <option key={m} value={m}>
                        {LANGUAGE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="gb-field">
                  {i18nText(uiLocale, "voiceFilterLabel")}
                  <div className="gb-row gb-voice-filters" role="group" aria-label={i18nText(uiLocale, "voiceFilterLabel")}>
                    {VOICE_LANG_FILTERS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={"gb-btn gb-small-btn" + (voiceFilter === f ? " gb-primary" : "")}
                        aria-pressed={voiceFilter === f}
                        onClick={() => {
                          setVoiceFilter(f);
                          patchSelectedCard({ voice: { langFilter: f as VoiceLangFilter } });
                        }}
                      >
                        {f === "all" ? i18nText(uiLocale, "voiceFilterAll") : VOICE_LANG_FILTER_LABELS[f]}
                      </button>
                    ))}
                  </div>
                  <select
                    className="gb-input"
                    value={character.voice.voiceURI ?? ""}
                    onChange={(e) => updateCharacter({ voice: { ...character.voice, voiceURI: e.target.value || null } })}
                    aria-label={i18nText(uiLocale, "voiceSelectLabel")}
                  >
                    <option value="">{i18nText(uiLocale, "voiceAutoPick")}</option>
                    {visibleVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        [{normalizeLocale(v.lang, v.lang)}] {v.name}
                      </option>
                    ))}
                    {character.voice.voiceURI && !visibleVoices.some((v) => v.voiceURI === character.voice.voiceURI) && (
                      <option value={character.voice.voiceURI}>{character.voice.voiceURI}</option>
                    )}
                  </select>
                  {voicePickInfo.fallbackUsed && <div className="gb-warn-badge">{i18nText(uiLocale, "voiceFallbackBadge")}</div>}
                </div>

                <label className="gb-field">
                  {i18nText(uiLocale, "voiceRateLabel")} {character.voice.rate.toFixed(2)}
                  <input
                    type="range"
                    min={RATE_MIN}
                    max={RATE_MAX}
                    step={0.05}
                    value={character.voice.rate}
                    onChange={(e) => updateCharacter({ voice: { ...character.voice, rate: Number(e.target.value) } })}
                  />
                </label>
                <label className="gb-field">
                  {i18nText(uiLocale, "voicePitchLabel")} {character.voice.pitch.toFixed(2)}
                  <input
                    type="range"
                    min={PITCH_MIN}
                    max={PITCH_MAX}
                    step={0.05}
                    value={character.voice.pitch}
                    onChange={(e) => updateCharacter({ voice: { ...character.voice, pitch: Number(e.target.value) } })}
                  />
                </label>

                <button
                  type="button"
                  className="gb-btn gb-primary"
                  onClick={() => {
                    speechPlayer.cancel();
                    void speechPlayer.speak(selectedCard(library).greeting || previewLine(character), character.voice, {}, {
                      mode: character.language,
                      browserLang: navLang,
                    });
                  }}
                >
                  {i18nText(uiLocale, "voiceTestBtn")}
                </button>
              </>
            )}

            {settingsTab === "play" && (
              <>
                <div className="gb-field">
                  {i18nText(uiLocale, "modeGamingLabel")} / {i18nText(uiLocale, "modeDailyLabel")} / {i18nText(uiLocale, "modeLifeLabel")}
                  <div className="gb-presets gb-presets-3">
                    {COMPANION_MODES.map((m) => (
                      <button
                        key={m}
                        className={"gb-btn" + (m === mode ? " gb-primary" : "")}
                        onClick={() => switchMode(m)}
                        aria-pressed={m === mode}
                      >
                        {MODE_LABELS[m].icon} {m === "gaming" ? i18nText(uiLocale, "modeGamingLabel") : m === "daily" ? i18nText(uiLocale, "modeDailyLabel") : i18nText(uiLocale, "modeLifeLabel")}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="gb-field">
                  {i18nText(uiLocale, "genreTitle")}
                  <div className="gb-genre-row">
                    {GAME_GENRES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={"gb-pill" + (prefs.gameGenre === g ? " gb-pill-on" : "")}
                        aria-pressed={prefs.gameGenre === g}
                        onClick={() => updatePrefs({ gameGenre: prefs.gameGenre === g ? null : g })}
                      >
                        {genreLabel(g)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="gb-field">
                  v2.1.0 {i18nText(uiLocale, "playHudLabel")}
                  <label className="gb-checkline">
                    <input type="checkbox" checked={prefs.compactHud} onChange={(e) => updatePrefs({ compactHud: e.target.checked })} />
                    {i18nText(uiLocale, "playHudCompact")}
                  </label>
                  <label className="gb-checkline">
                    <input type="checkbox" checked={prefs.lookFiller} onChange={(e) => updatePrefs({ lookFiller: e.target.checked })} />
                    {i18nText(uiLocale, "playLookFillerLabel")}
                  </label>
                  <span>{i18nText(uiLocale, "playSensitivityLabel")}</span>
                  <div className="gb-row">
                    {SENSITIVITIES.map((sv) => (
                      <button
                        key={sv}
                        className={"gb-btn" + (prefs.sensitivity === sv ? " gb-primary" : "")}
                        onClick={() => {
                          updatePrefs({ sensitivity: sv });
                          hfRef.current?.setSensitivity(sv);
                        }}
                        aria-pressed={prefs.sensitivity === sv}
                      >
                        {sv === "high" ? i18nText(uiLocale, "sensHigh") : sv === "mid" ? i18nText(uiLocale, "sensMid") : i18nText(uiLocale, "sensLow")}
                      </button>
                    ))}
                  </div>
                  <span>{i18nText(uiLocale, "playPauseSecLabel")}: {prefs.pauseSec.toFixed(1)}s</span>
                  <input
                    type="range"
                    min={PAUSE_MIN_SEC}
                    max={PAUSE_MAX_SEC}
                    step={0.1}
                    value={prefs.pauseSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updatePrefs({ pauseSec: v });
                      hfRef.current?.setPauseSec(v);
                    }}
                    aria-label={i18nText(uiLocale, "playPauseSecLabel")}
                  />
                </div>

                <div className="gb-field">
                  <strong>{t210(uiLocale, "memorySectionTitle")}</strong>
                  <label className="gb-checkline">
                    <input
                      type="checkbox"
                      checked={memory.enabled}
                      onChange={(e) => {
                        const next = { ...memory, enabled: e.target.checked, updatedAt: new Date().toISOString() };
                        setMemory(next);
                        saveCompanionMemory(typeof localStorage !== "undefined" ? localStorage : null, next);
                      }}
                    />
                    {t210(uiLocale, "memoryEnabledLabel")}
                  </label>
                  <input
                    className="gb-input"
                    value={memory.gameTitle}
                    placeholder={t210(uiLocale, "memoryGamePlaceholder")}
                    onChange={(e) => {
                      const next = { ...memory, gameTitle: e.target.value.slice(0, 48), updatedAt: new Date().toISOString() };
                      setMemory(next);
                      saveCompanionMemory(typeof localStorage !== "undefined" ? localStorage : null, next);
                    }}
                  />
                  <div className="gb-row" style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      onClick={() => {
                        const cleared = clearCompanionMemory(typeof localStorage !== "undefined" ? localStorage : null);
                        setMemory(cleared);
                        setMemoryStatus(t210(uiLocale, "memoryCleared"));
                      }}
                    >
                      {t210(uiLocale, "memoryClearBtn")}
                    </button>
                  </div>
                  {memoryStatus && <p className="gb-small">{memoryStatus}</p>}
                </div>

                <div className="gb-field">
                  <strong>{t210(uiLocale, "upgradeSectionTitle")}</strong>
                  <p className="gb-small" style={{ margin: "4px 0" }}>
                    {releaseInfo?.status === "update_available" && releaseInfo.latestVersion
                      ? t210(uiLocale, "upgradeAvailable", { v: releaseInfo.latestVersion })
                      : releaseInfo?.status === "up_to_date"
                        ? t210(uiLocale, "upgradeUpToDate", { v: releaseInfo.latestVersion ?? APP_VERSION })
                        : releaseInfo?.status === "unavailable"
                          ? t210(uiLocale, "upgradeOfflineFallback")
                          : t210(uiLocale, "upgradeHint")}
                  </p>
                  <div className="gb-row" style={{ gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn"
                      disabled={checkingRelease}
                      onClick={() => void runReleaseCheck()}
                    >
                      {checkingRelease ? t210(uiLocale, "upgradeChecking") : t210(uiLocale, "upgradeCheckBtn")}
                    </button>
                    <button
                      type="button"
                      className="gb-btn gb-small-btn gb-primary"
                      onClick={copyUpgradePrompt}
                    >
                      {t210(uiLocale, "upgradeCopyBtn")}
                    </button>
                  </div>
                  {upgradeCopied && <p className="gb-small gb-gen-ok">{t210(uiLocale, "upgradeCopied")}</p>}
                </div>

                <div className="gb-field">
                  <button
                    type="button"
                    className="gb-btn"
                    onClick={() => {
                      setShot(null);
                      setLastMeta("");
                      setExportText("");
                      setNotice(i18nText(uiLocale, "playCacheCleared"));
                    }}
                  >
                    {i18nText(uiLocale, "playClearCache")}
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {drawerOpen && (
        <div className="gb-drawer-mask" onClick={() => setDrawerOpen(false)}>
          <aside className="gb-drawer gb-more" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={i18nText(uiLocale, "moreTitle")}>
            <div className="gb-drawer-head">
              <h2>{i18nText(uiLocale, "moreTitle")}</h2>
              <button className="gb-icon-btn" onClick={() => setDrawerOpen(false)}>
                {i18nText(uiLocale, "btnClose")}
              </button>
            </div>

            <div className="gb-modes" role="radiogroup" aria-label={i18nText(uiLocale, "ariaModeGroup")}>
              {COMPANION_MODES.map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={m === mode}
                  className={"gb-mode-btn" + (m === mode ? " gb-mode-on" : "")}
                  onClick={() => switchMode(m)}
                >
                  <span className="gb-mode-icon" aria-hidden="true">{MODE_LABELS[m].icon}</span>
                  <span className="gb-mode-label">{m === "gaming" ? i18nText(uiLocale, "modeGamingLabel") : m === "daily" ? i18nText(uiLocale, "modeDailyLabel") : i18nText(uiLocale, "modeLifeLabel")}</span>
                  <small>{m === "gaming" ? i18nText(uiLocale, "modeGamingShort") : m === "daily" ? i18nText(uiLocale, "modeDailyShort") : i18nText(uiLocale, "modeLifeShort")}</small>
                </button>
              ))}
            </div>
            <p className="gb-mode-hint">{mode === "gaming" ? i18nText(uiLocale, "modeGamingHint") : mode === "daily" ? i18nText(uiLocale, "modeDailyHint") : i18nText(uiLocale, "modeLifeHint")}</p>

            {policy.focusTimerAvailable && (
              <div className="gb-focus" aria-label={i18nText(uiLocale, "focusTitle")}>
                <span className="gb-focus-title">{i18nText(uiLocale, "focusTitle")}</span>
                <div className="gb-focus-opts">
                  {FOCUS_OPTIONS.map((m) => (
                    <button key={m} className={"gb-chip" + (character.focusMinutes === m ? " gb-chip-on" : "")} onClick={() => chooseFocus(m)} aria-pressed={character.focusMinutes === m}>
                      {m ? i18nText(uiLocale, "focusMinutes", { m }) : i18nText(uiLocale, "focusOff")}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              className="gb-type"
              onSubmit={(e) => {
                e.preventDefault();
                void sendTyped();
              }}
            >
              <input
                ref={typedInputRef}
                className="gb-input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onFocus={() => speechPlayer.cancel()}
                placeholder={i18nText(uiLocale, "placeholderType")}
                maxLength={500}
              />
              <button className="gb-btn gb-send" type="submit" disabled={!typed.trim()}>
                {i18nText(uiLocale, "sendLabel")}
              </button>
            </form>

            <nav className="gb-thumb gb-more-actions" aria-label={i18nText(uiLocale, "ariaMoreActions")}>
              <button className="gb-thumb-btn" onClick={() => void onVoiceChat()} disabled={busy && !voiceListening}>
                {i18nText(uiLocale, "talkLabel")}
                <small>{i18nText(uiLocale, "talkSub")}</small>
              </button>
              {policy.buttons.third.kind === "auto-watch" ? (
                <button className={"gb-thumb-btn" + (gateOn ? " gb-on" : "")} onClick={() => void toggleGate()} aria-pressed={gateOn}>
                  {i18nText(uiLocale, "autoWatchLabel")}
                  <small>{gateOn ? i18nText(uiLocale, "autoWatchOnSub") : i18nText(uiLocale, "autoWatchOffSub")}</small>
                </button>
              ) : (
                <button className={"gb-thumb-btn" + (muted ? " gb-on" : "")} onClick={toggleMute} aria-pressed={muted}>
                  {muted ? i18nText(uiLocale, "soundOn") : i18nText(uiLocale, "muteLabel")}
                  <small>{muted ? i18nText(uiLocale, "mutedSub") : i18nText(uiLocale, "subtitleOnlySub")}</small>
                </button>
              )}
            </nav>

            <div className="gb-field">
              {i18nText(uiLocale, "hfSensTitle")}
              <div className="gb-row">
                {SENSITIVITIES.map((sv) => (
                  <button
                    key={sv}
                    className={"gb-btn" + (prefs.sensitivity === sv ? " gb-primary" : "")}
                    onClick={() => {
                      updatePrefs({ sensitivity: sv });
                      hfRef.current?.setSensitivity(sv);
                    }}
                  >
                    {sv === "high" ? i18nText(uiLocale, "sensHigh") : sv === "mid" ? i18nText(uiLocale, "sensMid") : i18nText(uiLocale, "sensLow")}
                  </button>
                ))}
              </div>
              <span className="gb-small">{i18nText(uiLocale, "pauseAfter", { sec: prefs.pauseSec.toFixed(1) })}</span>
              <input
                type="range"
                min={PAUSE_MIN_SEC}
                max={PAUSE_MAX_SEC}
                step={0.1}
                value={prefs.pauseSec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updatePrefs({ pauseSec: v });
                  hfRef.current?.setPauseSec(v);
                }}
                aria-label={i18nText(uiLocale, "ariaPause")}
              />
              <button className="gb-btn" onClick={() => { setDrawerOpen(false); setSettingsOpen(true); }}>
                {i18nText(uiLocale, "moreSettingsBtn")}
              </button>
            </div>

            <details className="gb-advanced" open={false}>
              <summary>{i18nText(uiLocale, "advancedSummary")}</summary>
              <p className="gb-small">{i18nText(uiLocale, "versionFooter", { device, mode: modeLabel })}</p>
              <button
                type="button"
                className="gb-btn gb-big"
                style={{ marginBottom: 8 }}
                onClick={() => {
                  const txt = buildAnonymizedDiagnostics({
                    appVersion: APP_VERSION,
                    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
                    uiLocale,
                    sceneMode: mode,
                    cardCount: libraryRef.current.cards.length,
                    voiceCount: voices.length,
                    hasSpeechSynthesis: typeof window !== "undefined" && "speechSynthesis" in window,
                    hasGetUserMedia: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
                    hasIndexedDb: typeof indexedDB !== "undefined",
                    releaseCheckStatus: releaseInfo?.status ?? "not_run",
                  });
                  void navigator.clipboard?.writeText(txt).then(() => {
                    setAnonDiagCopied(true);
                    window.setTimeout(() => setAnonDiagCopied(false), 3000);
                  }).catch(() => {});
                }}
              >
                {anonDiagCopied ? t210(uiLocale, "anonDiagCopied") : t210(uiLocale, "anonDiagBtn")}
              </button>
              <button className="gb-btn gb-primary gb-big" disabled={busy} onClick={() => void runAll()}>
                {i18nText(uiLocale, "diagRunAll")}
              </button>
              {CHECKS.map((c) => (
                <div className="gb-check" key={c.key}>
                  <div className="gb-check-head">
                    <span>{checkTitle(c.key)}</span>
                    <span className={"gb-badge gb-" + diag[c.key].status.toLowerCase()}>{diagStatusLabel(diag[c.key].status)}</span>
                  </div>
                  <p className="gb-small">
                    {diag[c.key].status === "IDLE" ? i18nText(uiLocale, "diagIdle") : diag[c.key].message}
                    {diag[c.key].ms !== null ? "｜" + diag[c.key].ms + " ms" : ""}
                  </p>
                </div>
              ))}
              <label className="gb-btn gb-file">
                {i18nText(uiLocale, "diagManualPhoto")}
                <input type="file" accept="image/*" capture="environment" onChange={(e) => void onManualPhoto(e.target.files?.[0])} />
              </label>
              {shot && <img className="gb-shot" src={shot} alt={i18nText(uiLocale, "ariaShot")} />}
              <div className="gb-check">
                <div className="gb-check-head">
                  <span>{i18nText(uiLocale, "diagHfTitle")}</span>
                </div>
                <button className="gb-btn gb-primary gb-big" disabled={hfDiagRunning} onClick={() => void runHandsfreeDiag()}>
                  {hfDiagRunning ? i18nText(uiLocale, "diagRunning") : i18nText(uiLocale, "diagHfBtn")}
                </button>
                {hfDiag && <pre className="gb-report gb-diag-lines">{formatDiagnostics(hfDiag)}</pre>}
              </div>
            </details>
          </aside>
        </div>
      )}
    </div>
  );
}
