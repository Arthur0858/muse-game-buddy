// 小步陪玩 v1.3.0 路線 A：回覆開頭的輕量情緒前綴。
//
// Muse 可以在回覆最前面加 [mood:happy] 這類標記。頁面在顯示字幕與朗讀前把它剝掉，
// 並用情緒切換頭像光環與微動態。沒有標記或標記不認得時，當作沒有情緒，原文照常顯示。
// 不碰 DOM，可單元測試。

export type Mood = "happy" | "excited" | "thinking" | "surprised" | "calm";
export const MOODS: Mood[] = ["happy", "excited", "thinking", "surprised", "calm"];

export const MOOD_LABELS: Record<Mood, string> = {
  happy: "開心",
  excited: "興奮",
  thinking: "思考",
  surprised: "驚訝",
  calm: "平靜",
};

const ALIASES: Record<string, Mood> = {
  happy: "happy",
  joy: "happy",
  glad: "happy",
  excited: "excited",
  exciting: "excited",
  thinking: "thinking",
  think: "thinking",
  surprised: "surprised",
  surprise: "surprised",
  calm: "calm",
  neutral: "calm",
};

export function isMood(v: unknown): v is Mood {
  return typeof v === "string" && (MOODS as string[]).includes(v);
}

const PREFIX = /^\s*[\[［【(（]\s*(?:mood|情緒|情绪|きぶん)\s*[:：=]\s*([A-Za-z]+)\s*[\]］】)）]\s*[:：,，-]?\s*/i;
/** 串流或模型偶爾把標記放在別處時，也把殘留的標記拿掉，避免被念出來。 */
const ANYWHERE = /[\[［【]\s*(?:mood|情緒|情绪)\s*[:：=]\s*[A-Za-z]+\s*[\]］】]/gi;

export type MoodParse = { mood: Mood | null; text: string };

export function parseMood(raw: unknown): MoodParse {
  const s = typeof raw === "string" ? raw : "";
  const m = PREFIX.exec(s);
  let mood: Mood | null = null;
  let text = s;
  if (m) {
    mood = ALIASES[(m[1] ?? "").toLowerCase()] ?? null;
    text = s.slice(m[0].length);
  }
  text = text.replace(ANYWHERE, "").trim();
  return { mood, text };
}

/** 給提示詞用的說明（伺服器與文件共用同一段文字）。 */
export const MOOD_PROMPT_RULE =
  "回覆開頭可以加上一個情緒標記，格式固定為 [mood:happy]、[mood:excited]、[mood:thinking]、[mood:surprised] 或 [mood:calm]，只用來讓角色頭像換表情，不會被念出來；不想標也可以省略。標記後面直接寫回覆內容。";

/** 單圖多表情差分圖組插槽：有對應情緒的差分圖就用它，沒有就退回單張形象圖。 */
export type ExpressionSet = Partial<Record<Mood, string>>;

export function pickExpression(base: string | null | undefined, set: ExpressionSet | null | undefined, mood: Mood | null): string | null {
  if (mood && set && typeof set[mood] === "string" && set[mood]) return set[mood] as string;
  return base ?? null;
}

export function normalizeExpressions(input: unknown, isValid: (v: unknown) => boolean): ExpressionSet {
  const out: ExpressionSet = {};
  if (!input || typeof input !== "object") return out;
  const o = input as Record<string, unknown>;
  for (const m of MOODS) if (isValid(o[m])) out[m] = o[m] as string;
  return out;
}
