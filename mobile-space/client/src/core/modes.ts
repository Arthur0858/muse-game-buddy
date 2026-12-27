// 小步陪玩 v1.2.0：電玩＋生活多場景模式（mode switcher）。
//
// 三種場景：
// - gaming（電玩陪玩，預設）：後鏡頭對螢幕，自動陪看閘門維持激戰安靜、停頓／切場才出聲。
// - daily（日常閒聊）：預設不開鏡頭、關閉自動陪看，走純文字／語音快路徑；想給它看東西時可按一次「拍一張給你看」。
// - life_assist（生活陪做）：預設安靜陪伴、關閉自動插話，只有使用者主動按「看一下畫面」或「按住說話」才回覆；
//   另有純前端專注／休息溫和提醒（25／45 分鐘／關閉），不呼叫伺服器。
//
// 不碰 DOM，可單元測試。舊設定沒有 mode 時一律視為 gaming。

export type CompanionMode = "gaming" | "daily" | "life_assist";
export const COMPANION_MODES: CompanionMode[] = ["gaming", "daily", "life_assist"];
export const DEFAULT_MODE: CompanionMode = "gaming";

export function isCompanionMode(v: unknown): v is CompanionMode {
  return typeof v === "string" && (COMPANION_MODES as string[]).includes(v);
}

/** 舊設定沒寫 mode、或寫了不認得的值時，回到 gaming。 */
export function normalizeMode(v: unknown): CompanionMode {
  return isCompanionMode(v) ? v : DEFAULT_MODE;
}

export type ModeLabels = { icon: string; label: string; short: string; hint: string };

/** 介面標籤：繁中為主，附英文短標，方便其他語言的使用者辨認。 */
export const MODE_LABELS: Record<CompanionMode, ModeLabels> = {
  gaming: { icon: "🎮", label: "電玩陪玩", short: "Gaming", hint: "後鏡頭對螢幕，激戰安靜、停頓才出聲" },
  daily: { icon: "💬", label: "日常閒聊", short: "Daily chat", hint: "不開鏡頭，純聊天，省電又保護隱私" },
  life_assist: { icon: "☕", label: "生活陪做", short: "Life assist", hint: "安靜陪你讀書、工作、做菜，你叫它才看" },
};

export type ModeButton = { label: string; sub: string };

export type ModePolicy = {
  mode: CompanionMode;
  /** 進入這個場景時是否預設開啟鏡頭 */
  cameraDefaultOn: boolean;
  /** 是否允許自動陪看（自動插話） */
  autoWatchAllowed: boolean;
  /** 進入這個場景時自動陪看是否開啟（三種場景都不自動開啟，由使用者在電玩模式自行打開） */
  autoWatchDefaultOn: boolean;
  /** 是否允許手動看圖 */
  manualLookAllowed: boolean;
  /** 手動看圖是否只開一次鏡頭，拍完就關 */
  oneShotCamera: boolean;
  /** 是否顯示專注／休息提醒選項 */
  focusTimerAvailable: boolean;
  buttons: { talk: ModeButton; look: ModeButton; third: ModeButton & { kind: "auto-watch" | "mute" } };
};

const MUTE_BUTTON = { kind: "mute" as const, label: "靜音", sub: "點一下靜音" };

export function modePolicy(mode: unknown): ModePolicy {
  const m = normalizeMode(mode);
  if (m === "daily") {
    return {
      mode: m,
      cameraDefaultOn: false,
      autoWatchAllowed: false,
      autoWatchDefaultOn: false,
      manualLookAllowed: true,
      oneShotCamera: true,
      focusTimerAvailable: false,
      buttons: {
        talk: { label: "語音／聊聊", sub: "Voice / Chat" },
        look: { label: "拍一張給你看", sub: "只拍這一次" },
        third: MUTE_BUTTON,
      },
    };
  }
  if (m === "life_assist") {
    return {
      mode: m,
      cameraDefaultOn: false,
      autoWatchAllowed: false,
      autoWatchDefaultOn: false,
      manualLookAllowed: true,
      oneShotCamera: false,
      focusTimerAvailable: true,
      buttons: {
        talk: { label: "語音／聊聊", sub: "Voice / Chat" },
        look: { label: "看一下畫面", sub: "你按了才看" },
        third: MUTE_BUTTON,
      },
    };
  }
  return {
    mode: "gaming",
    cameraDefaultOn: false,
    autoWatchAllowed: true,
    autoWatchDefaultOn: false,
    manualLookAllowed: true,
    oneShotCamera: false,
    focusTimerAvailable: false,
    buttons: {
      talk: { label: "語音／聊聊", sub: "Voice / Chat" },
      look: { label: "看一下畫面", sub: "附上目前畫面" },
      third: { kind: "auto-watch", label: "自動陪看", sub: "關" },
    },
  };
}

export type ModeSwitchPlan = {
  from: CompanionMode;
  to: CompanionMode;
  changed: boolean;
  /** 切換後要停掉自動陪看計時器 */
  stopAutoWatch: boolean;
  /** 切換後要關閉鏡頭（省電、保護隱私） */
  stopCamera: boolean;
  /** 切換後專注提醒是否繼續 */
  keepFocusTimer: boolean;
};

/**
 * 切換場景時要做的事。
 * - 切到 daily：停自動陪看並關鏡頭。
 * - 切到 life_assist：停自動陪看（關閉自動插話），鏡頭留給使用者手動看圖時再開。
 * - 切到 gaming：停掉不屬於電玩的狀態即可，不自動開鏡頭。
 * - 專注提醒只在 life_assist 內有效，離開就停。
 */
export function planModeSwitch(from: unknown, to: unknown, state: { cameraOn?: boolean; autoWatchOn?: boolean } = {}): ModeSwitchPlan {
  const f = normalizeMode(from);
  const t = normalizeMode(to);
  const policy = modePolicy(t);
  return {
    from: f,
    to: t,
    changed: f !== t,
    stopAutoWatch: !!state.autoWatchOn && (f !== t || !policy.autoWatchAllowed),
    stopCamera: !!state.cameraOn && t === "daily",
    keepFocusTimer: t === "life_assist" && f === t,
  };
}

/** 自動陪看是否可以送出：只有電玩模式、而且使用者已打開自動陪看。 */
export function autoWatchAllowedNow(mode: unknown, autoWatchOn: boolean): boolean {
  return modePolicy(mode).autoWatchAllowed && autoWatchOn;
}

/** 伺服器端：daily／life_assist 不接受自動陪看送來的 auto 路徑，降級處理由呼叫端決定。 */
export function autoPathAllowed(mode: unknown): boolean {
  return modePolicy(mode).autoWatchAllowed;
}

// ---------------- 專注／休息溫和提醒（純前端狀態機） ----------------

export type FocusMinutes = 0 | 25 | 45;
export const FOCUS_OPTIONS: FocusMinutes[] = [0, 25, 45];

export function normalizeFocusMinutes(v: unknown): FocusMinutes {
  const n = typeof v === "string" ? Number(v) : v;
  return n === 25 || n === 45 ? n : 0;
}

export type FocusPhase = "off" | "running" | "due" | "reminded";

export type FocusState = {
  minutes: FocusMinutes;
  phase: FocusPhase;
  startedAt: number | null;
  remindedAt: number | null;
};

export function initialFocus(minutes: unknown = 0, now = 0): FocusState {
  const m = normalizeFocusMinutes(minutes);
  return m === 0 ? { minutes: 0, phase: "off", startedAt: null, remindedAt: null } : { minutes: m, phase: "running", startedAt: now, remindedAt: null };
}

/** 選擇 25／45 分鐘就從現在開始計時；選關閉就停止。 */
export function setFocusMinutes(minutes: unknown, now: number): FocusState {
  return initialFocus(minutes, now);
}

export function focusRemainingMs(state: FocusState, now: number): number {
  if (state.phase === "off" || state.startedAt === null) return 0;
  return Math.max(0, state.startedAt + state.minutes * 60_000 - now);
}

export type FocusTick = { state: FocusState; remind: boolean; deferred: boolean };

/**
 * 每次檢查：
 * - off：不動。
 * - running：時間到了轉 due。
 * - due：使用者正在說話、等回覆或播報中（userBusy）就先等，不打斷；空閒時提醒一次並轉 reminded。
 * - reminded：不再重複提醒，直到使用者重新選擇時間。
 */
export function tickFocus(state: FocusState, now: number, userBusy: boolean): FocusTick {
  if (state.phase === "off" || state.phase === "reminded" || state.startedAt === null) return { state, remind: false, deferred: false };
  let next = state;
  if (next.phase === "running" && now - next.startedAt! >= next.minutes * 60_000) next = { ...next, phase: "due" };
  if (next.phase !== "due") return { state: next, remind: false, deferred: false };
  if (userBusy) return { state: next, remind: false, deferred: true };
  return { state: { ...next, phase: "reminded", remindedAt: now }, remind: true, deferred: false };
}

/** 提醒後重新開始同一段時間。 */
export function restartFocus(state: FocusState, now: number): FocusState {
  return initialFocus(state.minutes, now);
}

type ReminderLang = "zh-TW" | "zh-CN" | "en" | "ja" | "ko";

const REMINDERS: Record<ReminderLang, string[]> = {
  "zh-TW": ["專注一段時間了，喝口水、休息一下吧。", "時間到囉，起來伸展一下，眼睛也休息一下。"],
  "zh-CN": ["专注一段时间了，喝口水、休息一下吧。", "时间到啦，起来伸展一下，眼睛也休息一下。"],
  en: ["You've been focused for a while. Have some water and take a short break.", "Time's up. Stretch a little and rest your eyes."],
  ja: ["しばらく集中してたね。水を飲んで、少し休もう。", "時間だよ。少し伸びをして、目も休めてね。"],
  ko: ["한참 집중했네. 물 한 잔 마시고 잠깐 쉬자.", "시간 다 됐어. 기지개 켜고 눈도 좀 쉬게 해 줘."],
};

function reminderLang(language: unknown, browserLang?: string | null): ReminderLang {
  if (language === "zh-TW" || language === "zh-CN" || language === "en" || language === "ja" || language === "ko") return language;
  const b = (browserLang ?? "zh-TW").toLowerCase();
  if (b.startsWith("zh")) return /(cn|hans|sg)/.test(b) ? "zh-CN" : "zh-TW";
  if (b.startsWith("ja")) return "ja";
  if (b.startsWith("ko")) return "ko";
  if (b.startsWith("en")) return "en";
  return "zh-TW";
}

/** 溫和提醒文字，跟隨語言模式；auto 時跟隨瀏覽器語系。 */
export function focusReminderText(minutes: unknown, language: unknown, browserLang?: string | null, variant = 0): string {
  const list = REMINDERS[reminderLang(language, browserLang)];
  const m = normalizeFocusMinutes(minutes);
  const base = list[Math.abs(variant) % list.length] as string;
  return m ? base : "";
}
