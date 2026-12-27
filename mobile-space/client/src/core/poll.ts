// 小步陪玩 v1.3.0 路線 A：輪詢回覆的間隔、看圖等待秒數與過渡語。
// 不碰 DOM，可單元測試。

import type { LanguageMode } from "./speech";

/** 前 6 秒每 450 ms 查一次，之後回到每 1000 ms。 */
export const POLL_FAST_WINDOW_MS = 6000;
export const POLL_FAST_MS = 450;
export const POLL_SLOW_MS = 1000;

export function pollDelayMs(elapsedMs: number): number {
  return elapsedMs < POLL_FAST_WINDOW_MS ? POLL_FAST_MS : POLL_SLOW_MS;
}

/** 已等待秒數，顯示到小數一位。 */
export function waitedSeconds(startedAt: number, now: number): string {
  const ms = Math.max(0, now - startedAt);
  return (Math.floor(ms / 100) / 10).toFixed(1);
}

export type UiLang = "zh-TW" | "zh-CN" | "en" | "ja" | "ko";

/** 介面文字語言：指定語言模式就用它；auto 跟隨瀏覽器語系，判斷不出來時用繁體中文。 */
export function uiLanguage(
  mode: LanguageMode | string | null | undefined,
  browserLang?: string | null,
  browserLanguages?: readonly string[] | null,
): UiLang {
  if (mode === "zh-TW" || mode === "zh-CN" || mode === "en" || mode === "ja" || mode === "ko") return mode;
  const candidates: string[] = [];
  if (Array.isArray(browserLanguages)) {
    for (const tag of browserLanguages) if (typeof tag === "string" && tag.trim()) candidates.push(tag.trim().toLowerCase());
  }
  if (browserLang && browserLang.trim()) candidates.push(browserLang.trim().toLowerCase());
  for (const b of candidates) {
    if (b.startsWith("zh")) return /(cn|hans|sg)/.test(b) ? "zh-CN" : "zh-TW";
    if (b.startsWith("ja")) return "ja";
    if (b.startsWith("ko")) return "ko";
    if (b.startsWith("en")) return "en";
  }
  return "zh-TW";
}

/** 看圖時立刻播的極短過渡語。 */
export const LOOK_FILLERS: Record<UiLang, string> = {
  "zh-TW": "我看一下喔",
  "zh-CN": "我看一下哦",
  en: "Let me take a look.",
  ja: "ちょっと見てみるね",
  ko: "잠깐 볼게",
};

export function lookFiller(mode: LanguageMode | string | null | undefined, browserLang?: string | null): string {
  return LOOK_FILLERS[uiLanguage(mode, browserLang)];
}

// v1.3.1：一輪送出結束時，等待計時條與角色情緒要怎麼收。
// - reply：回覆一抵達（開始朗讀之前）就收掉等待縮圖與計時條；情緒改用回覆帶的標記，沒有標記就回到預設待機。
// - error／timeout／cancel：收掉等待狀態，情緒一律回到預設待機（不再殘留「思考」環）。
// - superseded：已被更新的一輪取代，不動畫面，交給新的一輪處理。
export type TurnOutcome = "reply" | "error" | "timeout" | "cancel" | "superseded";

export type TurnSettle<M extends string = string> = {
  /** 是否清掉等待縮圖與「看圖中…」計時條（並停止計時）。 */
  clearWait: boolean;
  /** keep：不動情緒；set：換成 mood（null 代表預設待機）。 */
  mood: "keep" | "set";
  nextMood: M | null;
};

export function settleTurnUi<M extends string>(outcome: TurnOutcome, replyMood: M | null = null): TurnSettle<M> {
  if (outcome === "superseded") return { clearWait: false, mood: "keep", nextMood: null };
  if (outcome === "reply") return { clearWait: true, mood: "set", nextMood: replyMood ?? null };
  return { clearWait: true, mood: "set", nextMood: null };
}

/** 免手按狀態文字 */
export const HF_TEXT: Record<UiLang, Record<string, string>> = {
  "zh-TW": { off: "免手按：關", loading: "準備語音辨識中…", listening: "聽著呢，說完停一下就會送出", speaking: "你說，我在聽", countdown: "秒後送出", paused: "30 秒沒聽到聲音，已暫停，點一下繼續", muted: "播報中，播完會再開麥", fallback: "這台裝置暫時不能用免手按，請用鍵盤麥克風或打字", thinking: "想想看…" },
  "zh-CN": { off: "免手按：关", loading: "准备语音识别中…", listening: "听着呢，说完停一下就会送出", speaking: "你说，我在听", countdown: "秒后送出", paused: "30 秒没听到声音，已暂停，点一下继续", muted: "播报中，播完会再开麦", fallback: "这台设备暂时不能用免手按，请用键盘麦克风或打字", thinking: "想想看…" },
  en: { off: "Hands-free: off", loading: "Getting speech recognition ready…", listening: "Listening. Pause when you're done and I'll send it", speaking: "Go ahead, I'm listening", countdown: "s until send", paused: "No speech for 30 s, paused. Tap to continue", muted: "Speaking. Mic reopens after", fallback: "Hands-free isn't available here. Use the keyboard mic or type", thinking: "Thinking…" },
  ja: { off: "ハンズフリー：オフ", loading: "音声認識を準備中…", listening: "聞いてるよ。話し終わって少し黙ると送るね", speaking: "どうぞ、聞いてるよ", countdown: "秒後に送信", paused: "30秒声が聞こえなかったので一時停止。タップで再開", muted: "読み上げ中。終わったらまたマイクを開くね", fallback: "この端末ではハンズフリーが使えないので、キーボードのマイクか入力を使ってね", thinking: "考え中…" },
  ko: { off: "핸즈프리: 꺼짐", loading: "음성 인식 준비 중…", listening: "듣고 있어. 말을 마치고 잠깐 멈추면 보낼게", speaking: "말해 봐, 듣고 있어", countdown: "초 후 전송", paused: "30초 동안 소리가 없어서 멈췄어. 눌러서 계속", muted: "말하는 중이야. 끝나면 다시 마이크를 켤게", fallback: "이 기기에서는 핸즈프리를 쓸 수 없어. 키보드 마이크나 입력을 써 줘", thinking: "생각 중…" },
};

// ---------------- v2.0.0：多句過渡語輪播、三階段等待進度與 Fail-Fast 連續失敗保護 ----------------

export const LOOK_FILLERS_MULTI: Record<UiLang, readonly string[]> = {
  "zh-TW": ["我看一下喔", "等我瞄一眼畫面", "好喔，來看看現在怎樣", "嗯，我仔細看一下"],
  "zh-CN": ["我看一下哦", "等我瞄一眼画面", "好哦，来看看现在怎样", "嗯，我仔细看一下"],
  en: ["Let me take a look.", "Hold on, checking the screen.", "Alright, let's see what's going on.", "Give me a sec to look."],
  ja: ["ちょっと見てみるね", "画面チェックするよ", "今どうなってるかな、見てみるね", "少し待ってね、確認中だよ"],
  ko: ["잠깐 볼게", "화면 좀 확인해 볼게", "어디 보자, 지금 어떤 상황이지", "잠시만, 자세히 볼게"],
};

export function pickLookFiller(
  mode: LanguageMode | string | null | undefined,
  browserLang?: string | null,
  index?: number,
  browserLanguages?: readonly string[] | null,
): string {
  const list = LOOK_FILLERS_MULTI[uiLanguage(mode, browserLang, browserLanguages)];
  const i = typeof index === "number" && Number.isFinite(index) ? Math.abs(Math.floor(index)) % list.length : Math.floor(Math.random() * list.length);
  return list[i] ?? list[0]!;
}

export type WaitStage = "sending" | "looking" | "composing";

/** 三階段體感進度：0-2s 傳送中、2-6s 看畫面中、6s+ 快說完了。 */
export function waitStageKey(elapsedMs: number): WaitStage {
  const ms = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  if (ms < 2000) return "sending";
  if (ms < 6000) return "looking";
  return "composing";
}

/** 連續輪詢失敗上限（超過就快速中止，不再白等 90 秒）。 */
export const POLL_MAX_CONSECUTIVE_FAILURES = 5;

export function nextPollFailureCount(current: number, succeeded: boolean): number {
  if (succeeded) return 0;
  return Math.max(0, Math.floor(current)) + 1;
}

export function shouldFailFast(consecutiveFailures: number, maxFailures = POLL_MAX_CONSECUTIVE_FAILURES): boolean {
  return consecutiveFailures >= maxFailures;
}
