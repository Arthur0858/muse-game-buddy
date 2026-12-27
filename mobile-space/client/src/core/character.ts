// 角色設定（手機版 v1.2.0 電玩＋生活多場景陪伴版；保留 v1.1.0 多語音）：名字、4 種個性預設、單圖形象、顯示模式、語言模式與聲線設定。
//
// 不碰 DOM，可單元測試。預設值來自 shared/presets.json 與 server/src/character.json。
// 設定存在手機本機（localStorage），形象圖只存壓縮後的單張 JPEG，不呼叫任何生圖服務。
import presetsJson from "./presets.json";
import { DEFAULT_VOICE_SETTINGS, isLanguageMode, normalizeVoiceSettings, type LanguageMode, type VoiceSettings } from "./speech";
import { DEFAULT_MODE, normalizeFocusMinutes, normalizeMode, type CompanionMode, type FocusMinutes } from "./modes";

export type { CompanionMode, FocusMinutes };

export type { LanguageMode };

export type PresetId = "hotblood" | "gentle" | "snark" | "calm";
export type Preset = {
  id: PresetId;
  label: string;
  labelEn?: string;
  persona: string;
  speakingStyle: string;
  toneGuide?: string;
  greeting: string;
  examples: string[];
};

export const PRESETS: Preset[] = (presetsJson as { presets: Preset[] }).presets;
export const DEFAULT_PRESET_ID: PresetId = "gentle";
export const PRESET_IDS: PresetId[] = ["hotblood", "gentle", "snark", "calm"];

export type DisplayMode = "voice-only" | "avatar";

export type CharacterSettings = {
  name: string;
  presetId: PresetId;
  /** 壓縮至最寬 256 px 的 JPEG data URL；null 表示沒有形象 */
  avatarDataUrl: string | null;
  /** 遊戲中預設 voice-only（純聲音省電模式） */
  displayMode: DisplayMode;
  /** v1.1.0：auto 跟隨玩家語言，或指定 zh-TW／zh-CN／en／ja／ko */
  language: LanguageMode;
  voice: VoiceSettings;
  /** v1.2.0 場景模式：gaming（預設）／daily／life_assist；舊設定沒有時為 gaming */
  mode: CompanionMode;
  /** v1.2.0 生活陪做的專注／休息提醒：0 關閉、25 或 45 分鐘 */
  focusMinutes: FocusMinutes;
};

export const DEFAULT_CHARACTER: CharacterSettings = {
  name: "小步",
  presetId: DEFAULT_PRESET_ID,
  avatarDataUrl: null,
  displayMode: "voice-only",
  language: "auto",
  voice: { ...DEFAULT_VOICE_SETTINGS },
  mode: DEFAULT_MODE,
  focusMinutes: 0,
};

// 沿用 v1 的儲存鍵，舊設定沒有 language 時會補上 auto，沒有 mode 時會補上 gaming
export const STORAGE_KEY = "xiaobu-buddy-character-v1";
export const NAME_MAX = 20;
export const AVATAR_MAX_WIDTH = 256;
export const AVATAR_QUALITY = 0.8;
/** 形象 data URL 上限（字元），避免塞爆 localStorage */
export const AVATAR_MAX_CHARS = 400_000;

export function isPresetId(v: unknown): v is PresetId {
  return typeof v === "string" && (PRESET_IDS as string[]).includes(v);
}

export function getPreset(id: unknown): Preset {
  const hit = PRESETS.find((p) => p.id === id);
  return hit ?? (PRESETS.find((p) => p.id === DEFAULT_PRESET_ID) as Preset);
}

export function cleanName(v: unknown, fallback = DEFAULT_CHARACTER.name): string {
  if (typeof v !== "string") return fallback;
  const s = v.replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return fallback;
  return Array.from(s).slice(0, NAME_MAX).join("");
}

export function isAvatarDataUrl(v: unknown): v is string {
  return typeof v === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= AVATAR_MAX_CHARS;
}

/**
 * v1.4.0：形象也可以是 Muse 生成後存在 Space blobs 的同源 URL（./blobs/…、/blobs/… 或路徑含 /blobs/ 的 http(s) 網址）。
 * 不接受 javascript:、protocol-relative 或其他格式。
 */
export function isAvatarBlobUrl(v: unknown): v is string {
  if (typeof v !== "string" || !v || v.length > 2000 || /[\s"'<>\\]/.test(v) || v.startsWith("//")) return false;
  if (/^(\.\/|\/)?blobs\/[^/]/.test(v)) return true;
  return /^https?:\/\/[^/]+\/.*blobs\//i.test(v);
}

export function isAvatarImage(v: unknown): v is string {
  return isAvatarDataUrl(v) || isAvatarBlobUrl(v);
}

/** 把任何來源（localStorage、使用者輸入）整理成合法設定；壞資料回到預設值，不丟例外。 */
export function normalizeCharacter(input: unknown): CharacterSettings {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const avatar = isAvatarImage(o.avatarDataUrl) ? o.avatarDataUrl : null;
  const mode: DisplayMode = o.displayMode === "avatar" && avatar ? "avatar" : "voice-only";
  return {
    name: cleanName(o.name),
    presetId: isPresetId(o.presetId) ? o.presetId : DEFAULT_PRESET_ID,
    avatarDataUrl: avatar,
    displayMode: mode,
    language: isLanguageMode(o.language) ? o.language : "auto",
    voice: normalizeVoiceSettings(o.voice),
    mode: normalizeMode(o.mode),
    focusMinutes: normalizeFocusMinutes(o.focusMinutes),
  };
}

export function loadCharacter(storage: Pick<Storage, "getItem"> | null | undefined): CharacterSettings {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHARACTER, voice: { ...DEFAULT_VOICE_SETTINGS } };
    return normalizeCharacter(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CHARACTER, voice: { ...DEFAULT_VOICE_SETTINGS } };
  }
}

export function saveCharacter(storage: Pick<Storage, "setItem"> | null | undefined, c: CharacterSettings): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(normalizeCharacter(c)));
    return !!storage;
  } catch {
    return false;
  }
}

/** 送給伺服器的角色欄位：只帶名字、個性代號與語言模式，形象圖留在本機。 */
export function characterForServer(c: CharacterSettings): { characterName: string; presetId: PresetId; language: LanguageMode; mode: CompanionMode } {
  const n = normalizeCharacter(c);
  return { characterName: n.name, presetId: n.presetId, language: n.language, mode: n.mode };
}

const LANGUAGE_RULES: Record<LanguageMode, string> = {
  auto: "- 語言：跟隨玩家這次輸入或語音的語言回覆；玩家沒說話時，使用玩家瀏覽器的語系。",
  "zh-TW": "- 語言：一律用繁體中文自然口語回覆。",
  "zh-CN": "- 语言：一律用简体中文自然口语回复。",
  en: "- Language: always reply in natural, casual English.",
  ja: "- 言語：常に自然な話し言葉の日本語で返事する。",
  ko: "- 언어: 항상 자연스러운 한국어 구어체로 대답한다.",
};

export function languageRule(language: unknown): string {
  return LANGUAGE_RULES[isLanguageMode(language) ? language : "auto"];
}

/** 組出角色提示詞（與伺服器 prompt.ts 同一套規則，供預覽與測試）。 */
export function buildCharacterPrompt(name: unknown, presetId: unknown, language: unknown = "auto"): string {
  const p = getPreset(presetId);
  const n = cleanName(name);
  return [
    "你是「" + n + "」，" + p.persona,
    "個性預設：" + p.label + (p.labelEn ? "（" + p.labelEn + "）" : "") + "。",
    "說話方式：" + p.speakingStyle,
    ...(p.toneGuide ? ["Tone in any language: " + p.toneGuide] : []),
    "規則：",
    languageRule(language),
    "- 一次最多 2 句、每句盡量簡短，像坐在旁邊看你打電動的朋友隨口講。",
    "- 先回應玩家的問題或畫面上剛發生的事，再視情況補一句。",
    "- 不說教、不列點、不長篇攻略，不用「作為 AI」「很高興為你服務」這類句子，不加表情符號、網址或括號補充。",
    "- 看不清楚畫面就老實說看不清楚，不編造畫面內容。",
    "- 聽不清楚玩家的錄音就老實說聽不清楚，請玩家改用打字，不編造玩家說了什麼。",
    "- 玩家沒開口、只是畫面停下來時，最多講一句輕鬆的感想，不要一直追問。",
    "- 玩家在激戰時不要插話；畫面停下來、切換場景，或玩家主動開口時再說話。",
    "例子：",
    ...p.examples.map((e) => "- " + e),
  ].join("\n");
}

/** 計算縮放後尺寸：最寬 maxWidth，保持比例，不放大。 */
export function fitWidth(width: number, height: number, maxWidth: number): { width: number; height: number } {
  if (!(width > 0 && height > 0 && maxWidth > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxWidth / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
