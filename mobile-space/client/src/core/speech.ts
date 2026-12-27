// 語音輸出（手機版 v1.1.0 多語音融合版）。
//
// Seeker（Android 16）實測：Muse Space 內沒有 Muse 本身語音；瀏覽器內建 speechSynthesis 可以出聲，
// 純文字回覆約 4.5 秒、首段語音再約 1.1 秒。2026-12-26 決定採用瀏覽器內建語音，所以正式版直接用它。
//
// - v1.1.0：不鎖定繁體中文。語言模式 auto／zh-TW／zh-CN／en／ja／ko；auto 依回覆文字偵測語系。
// - 聲線：先尊重使用者指定的任何語系聲線，否則精準匹配目標語系 → 同語族前綴 → 裝置預設聲線。
// - 語速 0.8～1.4、音調 0.8～1.3。
// - 逐句切分播報：依標點切段排隊朗讀，第一段短，首段語音比較快出來。
// - 即時打斷（barge-in）：cancel() 立刻 speechSynthesis.cancel() 並停止後面排隊的句子。
//
// 切句與聲線挑選不碰 DOM，可以單元測試。

export const RATE_MIN = 0.6; // v1.4.0：角色卡語音客製範圍 0.6～1.6（原 0.8～1.4）
export const RATE_MAX = 1.6;
export const PITCH_MIN = 0.6; // v1.4.0：原 0.8～1.3
export const PITCH_MAX = 1.6;
/** 單句超過這個字數時，再依逗號或長度切開。 */
export const MAX_CHUNK_CHARS = 40;

export type VoiceSettings = { voiceURI: string | null; rate: number; pitch: number };
export const DEFAULT_VOICE_SETTINGS: VoiceSettings = { voiceURI: null, rate: 1, pitch: 1 };

export function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
}

export function normalizeVoiceSettings(input: unknown): VoiceSettings {
  const o = (input ?? {}) as Record<string, unknown>;
  return {
    voiceURI: typeof o.voiceURI === "string" && o.voiceURI.length > 0 && o.voiceURI.length <= 300 ? o.voiceURI : null,
    rate: clamp(o.rate, RATE_MIN, RATE_MAX, 1),
    pitch: clamp(o.pitch, PITCH_MIN, PITCH_MAX, 1),
  };
}

const SENTENCE_END = new Set(["。", "！", "？", "!", "?", "；", ";", "\n", "…"]);
const SOFT_BREAK = new Set(["，", ",", "、", "：", ":"]);
const CLOSERS = new Set(["」", "』", "”", "’", "）", ")", "】"]);

function len(s: string): number {
  return Array.from(s).length;
}

/** 英文句點是否為句尾：小數點（3.5）、版本號（v1.1）、網址或檔名（example.com）不算。 */
function isEnglishPeriodEnd(chars: string[], i: number): boolean {
  const prev = chars[i - 1];
  const next = chars[i + 1];
  if (prev === undefined) return false;
  if (next === undefined) return true;
  if (/\d/.test(prev) && /\d/.test(next)) return false;
  if (next === ".") return false;
  if (CLOSERS.has(next)) return true;
  if (/\s/.test(next)) {
    // 「Mr. Smith」這類縮寫不切；其餘句點後接空白視為句尾
    const word = chars.slice(Math.max(0, i - 4), i).join("").toLowerCase().replace(/^.*?([^a-z]*)$/, "$1");
    return !["mr", "mrs", "ms", "dr", "vs", "etc", "st"].includes(word);
  }
  return false;
}

/** 依句尾標點切成句子，標點與後面的收尾引號留在句尾。支援中、英、日、韓標點。 */
function splitBySentenceEnd(text: string): string[] {
  const chars = Array.from(text);
  const out: string[] = [];
  let buf = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] as string;
    buf += ch;
    const next = chars[i + 1];
    const isEnd = SENTENCE_END.has(ch) || (ch === "." && isEnglishPeriodEnd(chars, i));
    const nextContinues = next !== undefined && (SENTENCE_END.has(next) || CLOSERS.has(next) || (next === "." && ch === "."));
    // 連續標點（例如「！？」「……」「...」）一起留在同一句
    if (isEnd && !nextContinues) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
    } else if (CLOSERS.has(ch) && i > 0 && (SENTENCE_END.has(chars[i - 1] as string) || chars[i - 1] === ".") && !(next !== undefined && CLOSERS.has(next))) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** 過長的句子：先依逗號切，仍太長就依長度硬切。 */
function splitLong(sentence: string, maxChars: number): string[] {
  if (len(sentence) <= maxChars) return [sentence];
  const chars = Array.from(sentence);
  const pieces: string[] = [];
  let buf = "";
  for (const ch of chars) {
    buf += ch;
    if (SOFT_BREAK.has(ch) && len(buf) >= Math.ceil(maxChars / 3)) {
      pieces.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) pieces.push(buf.trim());
  // 合併太短的片段，避免一句被切得太碎
  const merged: string[] = [];
  for (const p of pieces) {
    const last = merged[merged.length - 1];
    if (last !== undefined && len(last) + len(p) <= maxChars) merged[merged.length - 1] = last + p;
    else merged.push(p);
  }
  const out: string[] = [];
  for (const m of merged) {
    if (len(m) <= maxChars) {
      out.push(m);
      continue;
    }
    const mc = Array.from(m);
    for (let i = 0; i < mc.length; i += maxChars) out.push(mc.slice(i, i + maxChars).join(""));
  }
  return out.filter((s) => s.length > 0);
}

/**
 * 逐句切分：依中英文句尾標點與換行切段；超過 maxChars 的句子再依逗號或長度切。
 * 空字串、只有空白或非字串回傳空陣列。只有標點的片段會併回前一段。
 */
export function splitSentences(text: unknown, maxChars = MAX_CHUNK_CHARS): string[] {
  return splitIntoSpeechChunks(text, maxChars);
}

/**
 * v1.1.0 逐句切分：依中、英、日、韓句尾標點（。！？!?；;\n 與英文句點）切段；
 * 英文句點不誤切小數點（3.5）或版本號（v1.1）。超過 maxChars 的句子再依逗號或長度切。
 * 空字串、只有空白或非字串回傳空陣列。只有標點的片段會併回前一段。
 */
export function splitIntoSpeechChunks(text: unknown, maxChars = MAX_CHUNK_CHARS): string[] {
  if (typeof text !== "string") return [];
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [];
  const limit = Number.isFinite(maxChars) && maxChars >= 4 ? Math.floor(maxChars) : MAX_CHUNK_CHARS;
  const out: string[] = [];
  for (const s of splitBySentenceEnd(clean)) {
    for (const piece of splitLong(s, limit)) {
      const meaningful = /[\p{L}\p{N}]/u.test(piece);
      if (!meaningful && out.length > 0) out[out.length - 1] += piece;
      else if (meaningful) out.push(piece);
    }
  }
  return out;
}

export type VoiceLike = { name: string; lang: string; voiceURI: string; default?: boolean; localService?: boolean };

export type LanguageMode = "auto" | "zh-TW" | "zh-CN" | "en" | "ja" | "ko";
export const LANGUAGE_MODES: LanguageMode[] = ["auto", "zh-TW", "zh-CN", "en", "ja", "ko"];
export const LANGUAGE_LABELS: Record<LanguageMode, string> = {
  auto: "自動（跟隨玩家語言）",
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

export function isLanguageMode(v: unknown): v is LanguageMode {
  return typeof v === "string" && (LANGUAGE_MODES as string[]).includes(v);
}

/** 語言模式轉成 BCP-47 語系；auto 回傳 null。 */
export function modeToLocale(mode: LanguageMode): string | null {
  switch (mode) {
    case "zh-TW":
      return "zh-TW";
    case "zh-CN":
      return "zh-CN";
    case "en":
      return "en-US";
    case "ja":
      return "ja-JP";
    case "ko":
      return "ko-KR";
    default:
      return null;
  }
}

function normLang(lang: string): string {
  return (lang || "").replace(/_/g, "-").toLowerCase();
}

/** 把瀏覽器語系整理成語音用的語系；無效時回傳 fallback。 */
export function normalizeLocale(lang: unknown, fallback = "en-US"): string {
  if (typeof lang !== "string" || !/^[a-z]{2,3}([-_][a-z0-9]{2,8})*$/i.test(lang.trim())) return fallback;
  const parts = lang.trim().replace(/_/g, "-").split("-");
  return parts.map((p, i) => (i === 0 ? p.toLowerCase() : p.length === 2 ? p.toUpperCase() : p)).join("-");
}

// 常見繁體專用字與簡體專用字，用來分辨 zh-TW 與 zh-CN。
const TRAD_CHARS = new Set(Array.from("們這個說為與後國學時會來對開關點麼樣還讓從無電腦遊戲聽說發現問題應該覺歡體東車長門問間見現現實愛錢難簡單嗎麼經請謝謝識認語讀寫聲歡樂龍鳳龜灣臺裡麵條隻隻隻幫關係選擇繼續準備輸贏厲害經驗裝備職業傷害恢復補給團隊敵" ));
const SIMP_CHARS = new Set(Array.from("们这个说为与后国学时会来对开关点么样还让从无电脑游戏听说发现问题应该觉欢体东车长门问间见现实爱钱难简单吗经请谢谢识认语读写声欢乐龙凤龟湾台里面条只帮关系选择继续准备输赢厉害经验装备职业伤害恢复补给团队敌"));

/**
 * 依文字偵測語系：
 * - 有平假名或片假名 → ja-JP
 * - 有諺文 → ko-KR
 * - 有漢字 → 依常見繁簡專用字判斷 zh-TW／zh-CN；分不出來時用 fallback（若 fallback 是中文語系），否則 zh-TW
 * - 拉丁字母為主 → en-US
 * - 其他（空字串、只有數字或符號）→ fallback，預設 zh-TW
 */
export function detectReplyLanguage(text: unknown, fallback = "zh-TW"): string {
  const fb = normalizeLocale(fallback, "zh-TW");
  if (typeof text !== "string" || !text.trim()) return fb;
  let kana = 0;
  let hangul = 0;
  let han = 0;
  let latin = 0;
  let trad = 0;
  let simp = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if ((c >= 0x3040 && c <= 0x309f) || (c >= 0x30a0 && c <= 0x30ff) || (c >= 0x31f0 && c <= 0x31ff)) kana++;
    else if ((c >= 0xac00 && c <= 0xd7af) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f)) hangul++;
    else if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf)) {
      han++;
      if (TRAD_CHARS.has(ch) && !SIMP_CHARS.has(ch)) trad++;
      else if (SIMP_CHARS.has(ch) && !TRAD_CHARS.has(ch)) simp++;
    } else if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f)) latin++;
  }
  if (kana > 0 && kana + han >= hangul) return "ja-JP";
  if (hangul > 0 && hangul >= han) return "ko-KR";
  if (han > 0 && han * 2 >= latin) {
    if (simp > trad) return "zh-CN";
    if (trad > simp) return "zh-TW";
    return normLang(fb).startsWith("zh") ? fb : "zh-TW";
  }
  if (latin > 0) return "en-US";
  if (han > 0) return simp > trad ? "zh-CN" : "zh-TW";
  return fb;
}

/** 決定這次回覆要用的目標語系：指定語言模式優先；auto 時依回覆文字偵測，偵測不到就用瀏覽器語系。 */
export function resolveTargetLocale(mode: unknown, text: string, browserLang?: string | null): string {
  const m: LanguageMode = isLanguageMode(mode) ? mode : "auto";
  const fixed = modeToLocale(m);
  if (fixed) return fixed;
  const browser = normalizeLocale(browserLang ?? "", "zh-TW");
  return detectReplyLanguage(text, browser);
}

function langFamily(l: string): string {
  return normLang(l).split("-")[0] ?? "";
}

function isTraditionalZh(l: string): boolean {
  const n = normLang(l);
  return n.startsWith("zh-tw") || n.startsWith("zh-hant") || n.startsWith("zh-hk") || n.startsWith("zh-mo");
}

function isSimplifiedZh(l: string): boolean {
  const n = normLang(l);
  return n.startsWith("zh-cn") || n.startsWith("zh-hans") || n.startsWith("zh-sg");
}

/**
 * 聲線與目標語系的匹配分數，越小越優先：
 * 0 完全相同；1 中文同繁簡；2 同語族；9 不同語族。
 */
export function voiceMatchScore(voiceLang: string, target: string): number {
  const v = normLang(voiceLang);
  const t = normLang(target);
  if (!v || !t) return 9;
  if (v === t) return 0;
  const fv = langFamily(v);
  if (fv !== langFamily(t)) return 9;
  if (fv === "zh") {
    if (isTraditionalZh(t)) return isTraditionalZh(v) ? 1 : 3;
    if (isSimplifiedZh(t)) return isSimplifiedZh(v) ? 1 : 3;
    return 2;
  }
  return 2;
}

/** 相容 v1.0.0：以 zh-TW 為目標的分數。 */
export function voiceScore(v: VoiceLike): number {
  const s = voiceMatchScore(v.lang, "zh-TW");
  return s === 9 ? 4 : s;
}

/** 列出全部聲線，依語系代碼排序，方便在設定裡找。 */
export function sortVoices(voices: readonly VoiceLike[]): VoiceLike[] {
  return voices
    .map((v, i) => ({ v, i }))
    .sort((a, b) => normLang(a.v.lang).localeCompare(normLang(b.v.lang)) || a.i - b.i)
    .map((x) => x.v);
}

/** 聲線清單中出現的語系代碼（去重、排序）。 */
export function voiceLanguages(voices: readonly VoiceLike[]): string[] {
  return [...new Set(voices.map((v) => normalizeLocale(v.lang, v.lang)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** 依語系篩選聲線；filter 為空或 "all" 時回傳全部。可用語族（如 "zh"）或完整語系（如 "zh-TW"）。 */
export function filterVoicesByLanguage<T extends VoiceLike>(voices: readonly T[], filter: string | null | undefined): T[] {
  if (!filter || filter === "all") return [...voices];
  const f = normLang(filter);
  return voices.filter((v) => {
    const l = normLang(v.lang);
    return f.includes("-") ? l === f || l.startsWith(f + "-") : langFamily(l) === f;
  });
}

/**
 * v1.1.0 挑選聲線：
 * 1. 使用者明確指定的 forcedVoiceURI 存在就用它（任何語系都可以）。
 * 2. 否則依目標語系精準匹配。
 * 3. 再來同語族前綴匹配（中文會優先同繁簡）。
 * 4. 都沒有就用裝置預設聲線（default=true），仍沒有則回傳 null，交給系統預設。
 */
export function pickBestVoice<T extends VoiceLike>(voices: readonly T[], preferredLang: string | null | undefined, forcedVoiceURI: string | null = null): T | null {
  if (forcedVoiceURI) {
    const hit = voices.find((v) => v.voiceURI === forcedVoiceURI);
    if (hit) return hit;
  }
  const target = preferredLang ? normalizeLocale(preferredLang, "") : "";
  if (target) {
    let best: T | null = null;
    let bestScore = 9;
    for (const v of voices) {
      const s = voiceMatchScore(v.lang, target);
      if (s < bestScore) {
        best = v;
        bestScore = s;
      }
    }
    // 分數 3 代表中文但繁簡不同，仍比完全不同語族好
    if (best && bestScore <= 3) return best;
  }
  return voices.find((v) => v.default) ?? null;
}

/** 相容 v1.0.0 的呼叫方式：指定聲線優先，否則以 zh-TW 為目標。 */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], preferredURI: string | null = null): T | null {
  const v = pickBestVoice(voices, "zh-TW", preferredURI);
  if (v && !preferredURI && voiceMatchScore(v.lang, "zh-TW") > 3) return null;
  if (v && preferredURI && v.voiceURI !== preferredURI && voiceMatchScore(v.lang, "zh-TW") > 3) return null;
  return v;
}

// ---------------- 瀏覽器播放 ----------------

function synth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return null;
  return window.speechSynthesis;
}

export function speechSynthesisSupported(): boolean {
  return synth() !== null;
}

export function listVoices(): VoiceLike[] {
  const s = synth();
  if (!s) return [];
  return sortVoices(s.getVoices().map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI, default: v.default, localService: v.localService })));
}

/** 聲線清單在部分瀏覽器是非同步載入的，等它出現或逾時。 */
export function waitForVoices(timeoutMs = 1500): Promise<VoiceLike[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = listVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    let done = false;
    // Android Muse WebView（Seeker，Android 16）實測：speechSynthesis.addEventListener 可能存在但不是函式，
    // 用 s.addEventListener?.(...) 仍會拋 TypeError 讓整頁白屏。所以一定先檢查 typeof === "function"，
    // 否則改掛 onvoiceschanged，並且整段用 try/catch 保護。
    let detach: () => void = () => {};
    const finish = () => {
      if (done) return;
      done = true;
      try {
        detach();
      } catch {}
      resolve(listVoices());
    };
    try {
      if (typeof s.addEventListener === "function") {
        s.addEventListener("voiceschanged", finish);
        detach = () => {
          if (typeof s.removeEventListener === "function") s.removeEventListener("voiceschanged", finish);
        };
      } else if ("onvoiceschanged" in s) {
        const previous = s.onvoiceschanged;
        s.onvoiceschanged = finish;
        detach = () => {
          if (s.onvoiceschanged === finish) s.onvoiceschanged = previous ?? null;
        };
      }
    } catch {}
    setTimeout(finish, timeoutMs);
  });
}

export type SpeakOutcome = {
  ok: boolean;
  cancelled: boolean;
  chunks: string[];
  /** 從呼叫到第一段開始出聲的毫秒數；沒出聲為 null */
  firstStartMs: number | null;
  totalMs: number;
  voiceName: string;
  error: string | null;
};

export type SpeakHooks = {
  onFirstStart?: (ms: number) => void;
  onChunkStart?: (index: number, chunk: string) => void;
  onDone?: (outcome: SpeakOutcome) => void;
};

const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * 逐句播報器。同一時間只有一段回覆在播；新的 speak() 或 cancel() 會打斷舊的。
 */
export class SpeechPlayer {
  private token = 0;
  private speaking = false;

  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** 即時打斷：立刻靜音，後面排隊的句子不再播。 */
  cancel(): void {
    this.token++;
    this.speaking = false;
    const s = synth();
    if (!s) return;
    try {
      s.cancel();
    } catch {
      // 忽略
    }
  }

  async speak(
    text: string,
    settings: VoiceSettings = DEFAULT_VOICE_SETTINGS,
    hooks: SpeakHooks = {},
    language: { mode?: LanguageMode | string | null; browserLang?: string | null } = {},
    /** v1.2.0：可選音量 0～1，專注提醒用較小音量輕聲播報；不傳時維持原本音量 */
    options: { volume?: number } = {},
  ): Promise<SpeakOutcome> {
    const t0 = clock();
    this.cancel();
    const my = this.token;
    const spokenText = cleanForSpeech(text);
    const chunks = splitIntoSpeechChunks(spokenText);
    const s = synth();
    const cfg = normalizeVoiceSettings(settings);
    const outcome = (p: Partial<SpeakOutcome>): SpeakOutcome => ({
      ok: false,
      cancelled: false,
      chunks,
      firstStartMs: null,
      totalMs: Math.round(clock() - t0),
      voiceName: "",
      error: null,
      ...p,
    });
    if (!s) return outcome({ error: "這個畫面沒有 speechSynthesis" });
    if (chunks.length === 0) return outcome({ ok: true });

    const voices = await waitForVoices();
    if (my !== this.token) return outcome({ cancelled: true });
    // 整段回覆的目標語系；auto 模式逐句再偵測一次，處理中英夾雜
    const wholeTarget = resolveTargetLocale(language.mode ?? "auto", text, language.browserLang);
    const pickFor = (chunk: string) => {
      const mode = isLanguageMode(language.mode) ? language.mode : "auto";
      const target = mode === "auto" ? detectReplyLanguage(chunk, wholeTarget) : wholeTarget;
      return { target, voice: pickBestVoice(voices, target, cfg.voiceURI) };
    };
    const first = pickFor(chunks[0] as string).voice;
    const voiceName = first ? first.name + " (" + first.lang + ")" : "(系統預設聲音)";
    let firstStartMs: number | null = null;
    this.speaking = true;

    for (let i = 0; i < chunks.length; i++) {
      if (my !== this.token) {
        this.speaking = false;
        return outcome({ cancelled: true, firstStartMs, voiceName });
      }
      const chunk = chunks[i] as string;
      const err = await new Promise<string | null | "cancelled">((resolve) => {
        const u = new SpeechSynthesisUtterance(chunk);
        const { target, voice: picked } = pickFor(chunk);
        const realVoice = picked ? s.getVoices().find((v) => v.voiceURI === picked.voiceURI) ?? null : null;
        u.lang = picked?.lang || target;
        if (realVoice) u.voice = realVoice;
        u.rate = cfg.rate;
        u.pitch = cfg.pitch;
        if (typeof options.volume === "number" && Number.isFinite(options.volume)) u.volume = Math.min(1, Math.max(0, options.volume));
        let settled = false;
        const finish = (v: string | null | "cancelled") => {
          if (settled) return;
          settled = true;
          clearInterval(watch);
          clearTimeout(guard);
          resolve(v);
        };
        // 被打斷時，部分 WebView 不會觸發 onend，用輪詢 token 補上
        const watch = setInterval(() => {
          if (my !== this.token) finish("cancelled");
        }, 80);
        const guard = setTimeout(() => finish(null), Math.max(8000, chunk.length * 600));
        u.onstart = () => {
          if (firstStartMs === null) {
            firstStartMs = Math.round(clock() - t0);
            hooks.onFirstStart?.(firstStartMs);
          }
          hooks.onChunkStart?.(i, chunk);
        };
        u.onend = () => finish(null);
        u.onerror = (e) => finish(my !== this.token || e.error === "canceled" || e.error === "interrupted" ? "cancelled" : "speechSynthesis 錯誤：" + (e.error ?? "unknown"));
        try {
          s.speak(u);
        } catch (e) {
          finish(e instanceof Error ? e.message : String(e));
        }
      });
      if (err === "cancelled") {
        this.speaking = false;
        return outcome({ cancelled: true, firstStartMs, voiceName });
      }
      if (err) {
        this.speaking = false;
        return outcome({ firstStartMs, voiceName, error: err });
      }
    }
    if (my === this.token) this.speaking = false;
    const result = outcome({ ok: true, firstStartMs, voiceName });
    hooks.onDone?.(result);
    return result;
  }
}

export const speechPlayer = new SpeechPlayer();

/** 診斷用：念一句並回報開始出聲的毫秒數。 */
export async function speakFallback(text: string): Promise<{ ok: boolean; startMs: number | null; totalMs: number; voiceName: string; error: string | null }> {
  const r = await speechPlayer.speak(text);
  return { ok: r.ok && r.firstStartMs !== null, startMs: r.firstStartMs, totalMs: r.totalMs, voiceName: r.voiceName, error: r.error ?? (r.cancelled ? "播放被打斷" : null) };
}

export type NativeVoiceProbe = { available: boolean; detail: string };

/** 只做偵測，不呼叫任何未公開的介面。Seeker 實測結果：不支援。 */
export function probeNativeMuseVoice(): NativeVoiceProbe {
  const w = window as unknown as Record<string, unknown>;
  const names = ["museVoice", "MuseVoice", "museTTS", "hatchVoice"];
  const found = names.filter((n) => typeof w[n] !== "undefined");
  if (found.length) return { available: true, detail: "頁面上發現可能的語音介面：" + found.join(", ") + "（需人工確認）" };
  return { available: false, detail: "Space 頁面沒有公開的 Muse 本身語音介面（Seeker 實測相同），使用瀏覽器內建語音" };
}

// ---------------- v1.2.2：語音／聊聊是否直接改用鍵盤麥克風 ----------------

/** v1.2.2：非 WebView 瀏覽器使用系統語音辨識時，這麼多毫秒內沒有 onstart 就退回鍵盤輸入。 */
export const SPEECH_START_TIMEOUT_MS = 2500;

/**
 * v1.2.2：判斷點「語音／聊聊」時是否直接聚焦輸入框、改用手機鍵盤麥克風。
 * - 沒有 SpeechRecognition：true。
 * - Android WebView（含 Meta Muse 內嵌瀏覽器）：即使物件存在，實測系統語音辨識不會真正開始，
 *   會空等約 6 秒才失敗，所以直接 true，完全不啟動 SpeechRecognition。
 * - 其他瀏覽器有 SpeechRecognition：false，交給系統語音辨識（另有 2.5 秒啟動保護）。
 */
export function shouldUseKeyboardVoiceFallback(ua: string, hasSpeechRecognition: boolean): boolean {
  if (!hasSpeechRecognition) return true;
  const s = typeof ua === "string" ? ua : "";
  if (!/Android/i.test(s)) return false;
  // 標準 Android WebView 標記「; wv)」
  if (/;\s*wv[;)]/i.test(s)) return true;
  // Android WebView 的 UA 帶「Version/4.0」；一般 Android Chrome 不帶
  if (/\bVersion\/\d/i.test(s)) return true;
  // 內嵌瀏覽器特徵：Facebook／Meta 系（FBAN、FBAV）、Aura、Muse
  if (/FBAN|FBAV|\bAura\b|Muse/i.test(s)) return true;
  return false;
}

// ---------------- v2.0.0：朗讀前淨化器、聲線降級詳情與尾音防回音延遲 ----------------

/**
 * 朗讀前淨化文字：移除情緒標記、網址、Emoji、Markdown 符號與純舞台動作（如 *laughs*），
 * 保留中英日韓文字、數字與自然標點，讓 speechSynthesis 聽起來像真人說話。
 */
export function cleanForSpeech(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let s = raw
    // 移除殘留 [mood:...] 標記
    .replace(/[\[［【(（]\s*(?:mood|情緒|情绪|きぶん)\s*[:：=]\s*[A-Za-z]+\s*[\]］】)）]/gi, " ")
    // 移除網址
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    // 移除 Markdown 程式碼區塊與反引號
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^\`]+)`/g, "$1")
    // 移除英文舞台動作 *laughs* / *sighs*（單詞或短片語被單星號包住且不含空白以外標點）
    .replace(/(^|\s)\*[A-Za-z][A-Za-z\s'-]{0,24}\*(?=\s|[.,!?]|$)/g, " ")
    // 移除 Markdown 粗體/斜體/刪除線/標題/列表符號
    .replace(/\*\*|__|~~/g, "")
    .replace(/(^|\n)\s*#{1,6}\s+/g, "$1")
    .replace(/(^|\n)\s*[-*+]\s+/g, "$1")
    .replace(/\*/g, "")
    // 移除 Emoji、補充象形字與修飾符號
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, " ")
    // 收斂空白
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
  return s;
}

export type VoicePickDetail<T extends VoiceLike = VoiceLike> = {
  voice: T | null;
  /** true 代表使用者原本指定的 forcedVoiceURI 在此裝置找不到，已自動降級為同語系或系統預設聲線 */
  fallbackUsed: boolean;
};

/** 挑選聲線並回報是否發生跨裝置聲線降級。 */
export function pickBestVoiceDetailed<T extends VoiceLike>(
  voices: readonly T[],
  targetLocale: string,
  forcedVoiceURI: string | null = null,
): VoicePickDetail<T> {
  const voice = pickBestVoice(voices, targetLocale, forcedVoiceURI);
  const hadForced = typeof forcedVoiceURI === "string" && forcedVoiceURI.trim().length > 0;
  const matchedForced = hadForced && !!voice && voice.voiceURI === forcedVoiceURI;
  return { voice, fallbackUsed: hadForced && !matchedForced };
}

/** v2.0.0：TTS 結束後的免手按尾音保護延遲（高靈敏度 1150ms，一般 950ms）。 */
export function hfUnmuteDelayMs(sensitivity: "low" | "mid" | "high" | string | null | undefined): number {
  return sensitivity === "high" ? 1150 : 950;
}

// ---------------- v2.1.0：切換介面語言自動匹配最佳本機聲線 ----------------

/**
 * 當使用者切換介面語言（zh-TW / zh-CN / en / ja / ko）時：
 * - 若角色卡尚未手動鎖定特定聲線（forcedVoiceURI == null），自動挑選最契合目前介面語系的本機聲線。
 * - 若使用者已手動指定聲線，則尊重手動設定不強行覆蓋。
 */
export function autoPickVoiceForUiLocale<T extends VoiceLike>(
  voices: readonly T[],
  uiLocale: string,
  forcedVoiceURI: string | null = null,
): VoicePickDetail<T> {
  if (typeof forcedVoiceURI === "string" && forcedVoiceURI.trim().length > 0) {
    return pickBestVoiceDetailed(voices, uiLocale, forcedVoiceURI);
  }
  return pickBestVoiceDetailed(voices, uiLocale, null);
}
