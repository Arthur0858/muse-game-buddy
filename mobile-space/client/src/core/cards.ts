// 小步陪玩 v1.4.0：多角色卡管理（清單、切換、新增／編輯／複製／刪除、JSON 匯出匯入、舊設定升級）。
//
// 不碰 DOM，可單元測試。
// - 內建預設角色卡「小步」（id 固定 xiaobu）。第一次升級時，把 v1.3.1 存在 localStorage 的角色設定
//   （名字、個性、形象、聲線、語速、音調）與表情差分圖搬進這張卡，既有使用者升級後看到的角色不變。
// - 每張卡：id、name、persona、greeting、presetId、avatar（主圖＋可選表情圖）、voice（langFilter、voiceURI、rate、pitch）、updatedAt。
// - 本機上傳的圖片以 data URL 表示，寫入時交給圖片儲存層（IndexedDB，見 card-images.ts）換成 "idb:<key>" 參照，
//   localStorage 只存中繼資料，避免撞到約 5 MB 的上限。Muse 生成的主圖存同源 blobUrl。
// - 場景模式、語言模式、顯示模式、專注提醒仍是全域設定，留在原本的角色設定鍵裡。

import { AVATAR_MAX_CHARS, NAME_MAX, cleanName, getPreset, isPresetId, type PresetId } from "./character";
import { clamp } from "./speech";

export const CARDS_KEY = "xiaobu-buddy-cards-v1";
export const CARDS_FORMAT = "xiaobu-buddy-cards";
export const CARDS_VERSION = 1;
export const DEFAULT_CARD_ID = "xiaobu";
export const MAX_CARDS = 20;
export const PERSONA_MAX = 600;
export const GREETING_MAX = 120;
export const STYLE_PROMPT_MAX = 300;
/** 匯入 JSON 文字上限（字元） */
export const IMPORT_MAX_CHARS = 12_000_000;
/** 單張圖片 data URL 上限（字元），與既有形象上限相同 */
export const CARD_IMAGE_MAX_CHARS = AVATAR_MAX_CHARS;
export const BLOB_URL_MAX_CHARS = 2000;
export const IDB_REF_PREFIX = "idb:";

/** v1.4.0 每張角色卡的語速／音調範圍 */
export const CARD_RATE_MIN = 0.6;
export const CARD_RATE_MAX = 1.6;
export const CARD_PITCH_MIN = 0.6;
export const CARD_PITCH_MAX = 1.6;

export type CardExpressionKey = "neutral" | "happy" | "excited" | "thinking" | "surprised" | "teasing" | "calm";
/** 前 6 個是 v1.4.0 規格列出的表情；calm 是 v1.3.0 既有的差分圖情緒，保留以免升級遺失。 */
export const CARD_EXPRESSION_KEYS: CardExpressionKey[] = ["neutral", "happy", "excited", "thinking", "surprised", "teasing", "calm"];
export const CARD_EXPRESSION_LABELS: Record<CardExpressionKey, string> = {
  neutral: "平常",
  happy: "開心",
  excited: "興奮",
  thinking: "思考",
  surprised: "驚訝",
  teasing: "捉弄",
  calm: "平靜",
};

export type VoiceLangFilter = "all" | "zh-TW" | "ja" | "zh-CN" | "en" | "ko";
export const VOICE_LANG_FILTERS: VoiceLangFilter[] = ["all", "zh-TW", "ja", "zh-CN", "en", "ko"];
export const VOICE_LANG_FILTER_LABELS: Record<VoiceLangFilter, string> = {
  all: "全部",
  "zh-TW": "繁體中文",
  ja: "日本語",
  "zh-CN": "简体中文",
  en: "English",
  ko: "한국어",
};

export function isVoiceLangFilter(v: unknown): v is VoiceLangFilter {
  return typeof v === "string" && (VOICE_LANG_FILTERS as string[]).includes(v);
}

export type CardVoice = {
  langFilter: VoiceLangFilter;
  voiceURI: string | null;
  rate: number;
  pitch: number;
};

export type CardAvatar = {
  /** 主圖：data URL、"idb:<key>" 參照或同源 blobUrl；null 表示沒有 */
  main: string | null;
  expressions: Partial<Record<CardExpressionKey, string>>;
};

export type CharacterCard = {
  id: string;
  name: string;
  persona: string;
  greeting: string;
  presetId: PresetId;
  avatar: CardAvatar;
  voice: CardVoice;
  /** 外貌／風格提示詞（給「用 Muse 生成角色主圖」用） */
  stylePrompt: string;
  /** ISO 時間字串 */
  updatedAt: string;
};

export type CardLibrary = {
  format: typeof CARDS_FORMAT;
  version: typeof CARDS_VERSION;
  selectedId: string;
  cards: CharacterCard[];
};

export function normalizeCardVoice(input: unknown): CardVoice {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    langFilter: isVoiceLangFilter(o.langFilter) ? o.langFilter : "all",
    voiceURI: typeof o.voiceURI === "string" && o.voiceURI.length > 0 && o.voiceURI.length <= 300 ? o.voiceURI : null,
    rate: clamp(o.rate, CARD_RATE_MIN, CARD_RATE_MAX, 1),
    pitch: clamp(o.pitch, CARD_PITCH_MIN, CARD_PITCH_MAX, 1),
  };
}

export function isIdbRef(v: unknown): v is string {
  return typeof v === "string" && /^idb:[A-Za-z0-9:_-]{1,160}$/.test(v);
}

export function idbRef(key: string): string {
  return IDB_REF_PREFIX + key;
}

export function idbKeyOf(ref: string): string {
  return ref.slice(IDB_REF_PREFIX.length);
}

export function isDataImage(v: unknown): v is string {
  return typeof v === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= CARD_IMAGE_MAX_CHARS;
}

/**
 * 同源 blobUrl：只接受相對路徑（./blobs/…、/blobs/…、blobs/…）或 http(s) 絕對網址。
 * 絕對網址若給了目前頁面 origin，必須同源。不接受 javascript:、data:、protocol-relative（//）等。
 */
export function isSameOriginBlobUrl(v: unknown, origin?: string | null): v is string {
  if (typeof v !== "string" || !v || v.length > BLOB_URL_MAX_CHARS) return false;
  if (/[\s"'<>\\]/.test(v)) return false;
  if (/^(\.\/|\/)?blobs\/[^/]/.test(v) && !v.startsWith("//")) return true;
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      if (!/\/blobs\//.test(u.pathname)) return false;
      if (origin) return u.origin === origin;
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isCardImage(v: unknown): v is string {
  return isDataImage(v) || isIdbRef(v) || isSameOriginBlobUrl(v);
}

export function cleanCardId(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(s) ? s : null;
}

function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\r/g, "").trim();
  return Array.from(s).slice(0, max).join("");
}

export function cleanPersona(v: unknown): string {
  return cleanText(v, PERSONA_MAX);
}

export function cleanGreeting(v: unknown): string {
  return cleanText(v, GREETING_MAX).replace(/\n+/g, " ");
}

function cleanUpdatedAt(v: unknown, fallback: string): string {
  if (typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v))) return new Date(v).toISOString();
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return new Date(v).toISOString();
  return fallback;
}

export function newCardId(existing: readonly { id: string }[], rand: () => number = Math.random): string {
  for (let i = 0; i < 50; i++) {
    const id = "card-" + Math.floor(rand() * 1e12).toString(36) + "-" + Date.now().toString(36);
    if (!existing.some((c) => c.id === id)) return id;
  }
  return "card-" + Date.now().toString(36) + "-" + existing.length;
}

export function defaultPersonaFor(presetId: unknown): string {
  const p = getPreset(presetId);
  return p.persona + "說話方式：" + p.speakingStyle;
}

/** 內建預設角色卡「小步」。 */
export function defaultCard(now: string = new Date().toISOString()): CharacterCard {
  const p = getPreset("gentle");
  return {
    id: DEFAULT_CARD_ID,
    name: "小步",
    persona: defaultPersonaFor("gentle"),
    greeting: p.greeting,
    presetId: "gentle",
    avatar: { main: null, expressions: {} },
    voice: { langFilter: "all", voiceURI: null, rate: 1, pitch: 1 },
    stylePrompt: "",
    updatedAt: now,
  };
}

/** 把任何來源整理成合法角色卡；壞欄位回到安全值。沒有合法 id 時回傳 null。 */
export function normalizeCard(input: unknown, now: string = new Date().toISOString()): CharacterCard | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const id = cleanCardId(o.id);
  if (!id) return null;
  const presetId: PresetId = isPresetId(o.presetId) ? o.presetId : "gentle";
  const av = (o.avatar && typeof o.avatar === "object" ? o.avatar : {}) as Record<string, unknown>;
  const mainRaw = av.main ?? av.blobUrl ?? av.url ?? null;
  const expressions: Partial<Record<CardExpressionKey, string>> = {};
  const ex = (av.expressions && typeof av.expressions === "object" ? av.expressions : {}) as Record<string, unknown>;
  for (const k of CARD_EXPRESSION_KEYS) if (isCardImage(ex[k])) expressions[k] = ex[k] as string;
  const persona = cleanPersona(o.persona);
  return {
    id,
    name: cleanName(o.name),
    persona: persona || defaultPersonaFor(presetId),
    greeting: cleanGreeting(o.greeting) || getPreset(presetId).greeting,
    presetId,
    avatar: { main: isCardImage(mainRaw) ? (mainRaw as string) : null, expressions },
    voice: normalizeCardVoice(o.voice),
    stylePrompt: cleanText(o.stylePrompt, STYLE_PROMPT_MAX),
    updatedAt: cleanUpdatedAt(o.updatedAt, now),
  };
}

export function normalizeLibrary(input: unknown, now: string = new Date().toISOString()): CardLibrary {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const cards: CharacterCard[] = [];
  const seen = new Set<string>();
  if (Array.isArray(o.cards)) {
    for (const raw of o.cards) {
      const c = normalizeCard(raw, now);
      if (!c || seen.has(c.id)) continue;
      seen.add(c.id);
      cards.push(c);
      if (cards.length >= MAX_CARDS) break;
    }
  }
  if (!cards.length) cards.push(defaultCard(now));
  const selectedId = typeof o.selectedId === "string" && seen.has(o.selectedId) ? o.selectedId : (cards[0] as CharacterCard).id;
  return { format: CARDS_FORMAT, version: CARDS_VERSION, selectedId, cards };
}

export type LegacySnapshot = {
  name?: unknown;
  presetId?: unknown;
  avatarDataUrl?: unknown;
  voice?: unknown;
  expressions?: unknown;
};

/** 從 v1.3.1 以前的本機設定建立角色卡庫：只有一張「小步」，內容沿用舊設定。 */
export function migrateLegacy(legacy: LegacySnapshot | null | undefined, now: string = new Date().toISOString()): CardLibrary {
  const base = defaultCard(now);
  const l = legacy ?? {};
  const presetId: PresetId = isPresetId(l.presetId) ? l.presetId : base.presetId;
  const expressions: Partial<Record<CardExpressionKey, string>> = {};
  const ex = (l.expressions && typeof l.expressions === "object" ? l.expressions : {}) as Record<string, unknown>;
  for (const k of CARD_EXPRESSION_KEYS) if (isDataImage(ex[k])) expressions[k] = ex[k] as string;
  const lv = (l.voice && typeof l.voice === "object" ? l.voice : {}) as Record<string, unknown>;
  const card: CharacterCard = {
    ...base,
    name: cleanName(l.name, base.name),
    presetId,
    persona: defaultPersonaFor(presetId),
    greeting: getPreset(presetId).greeting,
    avatar: { main: isDataImage(l.avatarDataUrl) ? l.avatarDataUrl : null, expressions },
    voice: normalizeCardVoice({ langFilter: "all", voiceURI: lv.voiceURI, rate: lv.rate, pitch: lv.pitch }),
    updatedAt: now,
  };
  return { format: CARDS_FORMAT, version: CARDS_VERSION, selectedId: card.id, cards: [card] };
}

type ReadStore = Pick<Storage, "getItem"> | null | undefined;
type WriteStore = Pick<Storage, "setItem"> | null | undefined;

/**
 * 讀取角色卡庫。沒有存過時，用舊角色設定（legacy）建立並回傳 migrated=true，呼叫端負責寫回。
 * 存過但內容壞掉時，回到預設「小步」，不會丟例外。
 */
export function loadLibrary(storage: ReadStore, legacy?: LegacySnapshot | null, now?: string): { library: CardLibrary; migrated: boolean } {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(CARDS_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (!raw) return { library: migrateLegacy(legacy, now), migrated: true };
  try {
    return { library: normalizeLibrary(JSON.parse(raw), now), migrated: false };
  } catch {
    return { library: normalizeLibrary({}, now), migrated: false };
  }
}

/** 寫入角色卡庫。只寫中繼資料；data URL 圖片應先交給圖片儲存層換成 idb 參照。 */
export function saveLibrary(storage: WriteStore, lib: CardLibrary): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CARDS_KEY, JSON.stringify(normalizeLibrary(lib)));
    return true;
  } catch {
    return false;
  }
}

export function selectedCard(lib: CardLibrary): CharacterCard {
  return lib.cards.find((c) => c.id === lib.selectedId) ?? (lib.cards[0] as CharacterCard);
}

export function selectCard(lib: CardLibrary, id: string): CardLibrary {
  return lib.cards.some((c) => c.id === id) ? { ...lib, selectedId: id } : lib;
}

export type CardPatch = Partial<Omit<CharacterCard, "id" | "avatar" | "voice" | "updatedAt">> & {
  avatar?: Partial<CardAvatar>;
  voice?: Partial<CardVoice>;
};

export function updateCard(lib: CardLibrary, id: string, patch: CardPatch, now: string = new Date().toISOString()): CardLibrary {
  const cards = lib.cards.map((c) => {
    if (c.id !== id) return c;
    const merged = {
      ...c,
      ...patch,
      id: c.id,
      avatar: { ...c.avatar, ...(patch.avatar ?? {}), expressions: { ...c.avatar.expressions, ...(patch.avatar?.expressions ?? {}) } },
      voice: { ...c.voice, ...(patch.voice ?? {}) },
      updatedAt: now,
    };
    return normalizeCard(merged, now) ?? c;
  });
  return { ...lib, cards };
}

/** 移除某張卡的一張表情圖。 */
export function removeCardExpression(lib: CardLibrary, id: string, key: CardExpressionKey, now?: string): CardLibrary {
  const cards = lib.cards.map((c) => {
    if (c.id !== id) return c;
    const expressions = { ...c.avatar.expressions };
    delete expressions[key];
    return { ...c, avatar: { ...c.avatar, expressions }, updatedAt: now ?? new Date().toISOString() };
  });
  return { ...lib, cards };
}

export function addCard(lib: CardLibrary, init: Partial<CharacterCard> = {}, now: string = new Date().toISOString(), rand?: () => number): { library: CardLibrary; card: CharacterCard | null; error: string | null } {
  if (lib.cards.length >= MAX_CARDS) return { library: lib, card: null, error: "角色卡最多 " + MAX_CARDS + " 張" };
  const id = newCardId(lib.cards, rand);
  const base = defaultCard(now);
  const card = normalizeCard(
    {
      ...base,
      name: "新角色",
      greeting: base.greeting,
      ...init,
      id,
      avatar: init.avatar ?? { main: null, expressions: {} },
      updatedAt: now,
    },
    now,
  ) as CharacterCard;
  return { library: { ...lib, cards: [...lib.cards, card], selectedId: card.id }, card, error: null };
}

export function duplicateCard(lib: CardLibrary, id: string, now: string = new Date().toISOString(), rand?: () => number): { library: CardLibrary; card: CharacterCard | null; error: string | null } {
  const src = lib.cards.find((c) => c.id === id);
  if (!src) return { library: lib, card: null, error: "找不到這張角色卡" };
  if (lib.cards.length >= MAX_CARDS) return { library: lib, card: null, error: "角色卡最多 " + MAX_CARDS + " 張" };
  const newId = newCardId(lib.cards, rand);
  const suffix = " 複本";
  const name = Array.from(src.name).slice(0, Math.max(1, NAME_MAX - Array.from(suffix).length)).join("") + suffix;
  const card: CharacterCard = {
    ...src,
    id: newId,
    name,
    avatar: { main: src.avatar.main, expressions: { ...src.avatar.expressions } },
    voice: { ...src.voice },
    updatedAt: now,
  };
  const idx = lib.cards.findIndex((c) => c.id === id);
  const cards = [...lib.cards.slice(0, idx + 1), card, ...lib.cards.slice(idx + 1)];
  return { library: { ...lib, cards, selectedId: newId }, card, error: null };
}

/** 刪除角色卡；最後一張不可刪除。刪除目前選中的卡時，改選第一張。 */
export function deleteCard(lib: CardLibrary, id: string): { library: CardLibrary; ok: boolean; error: string | null } {
  if (!lib.cards.some((c) => c.id === id)) return { library: lib, ok: false, error: "找不到這張角色卡" };
  if (lib.cards.length <= 1) return { library: lib, ok: false, error: "至少要保留一張角色卡" };
  const cards = lib.cards.filter((c) => c.id !== id);
  const selectedId = lib.selectedId === id ? (cards[0] as CharacterCard).id : lib.selectedId;
  return { library: { ...lib, cards, selectedId }, ok: true, error: null };
}

/** 匯出用：把 idb 參照換回 data URL（resolve 由圖片儲存層提供），讓匯出檔可以帶到別支手機。 */
export async function exportLibrary(lib: CardLibrary, resolve: (ref: string) => Promise<string | null>, now: string = new Date().toISOString()): Promise<string> {
  const fix = async (v: string | null): Promise<string | null> => {
    if (!v) return null;
    if (!isIdbRef(v)) return v;
    const got = await resolve(v).catch(() => null);
    return got && isDataImage(got) ? got : null;
  };
  const cards: CharacterCard[] = [];
  for (const c of lib.cards) {
    const expressions: Partial<Record<CardExpressionKey, string>> = {};
    for (const k of CARD_EXPRESSION_KEYS) {
      const v = c.avatar.expressions[k];
      const fixed = v ? await fix(v) : null;
      if (fixed) expressions[k] = fixed;
    }
    cards.push({ ...c, avatar: { main: await fix(c.avatar.main), expressions } });
  }
  return JSON.stringify({ format: CARDS_FORMAT, version: CARDS_VERSION, exportedAt: now, selectedId: lib.selectedId, cards }, null, 2);
}

export type ImportResult = { ok: true; library: CardLibrary; warnings: string[] } | { ok: false; error: string };

/**
 * 嚴格匯入：格式、版本、卡片數量、欄位型別與圖片大小都要合法，任何一張卡不合格就整份拒絕，
 * 不會動到目前的角色卡。匯入的 id 若重複會重新編號。
 */
export function importLibrary(text: unknown, now: string = new Date().toISOString()): ImportResult {
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "匯入內容是空的" };
  if (text.length > IMPORT_MAX_CHARS) return { ok: false, error: "匯入檔太大（上限約 " + Math.round(IMPORT_MAX_CHARS / 1_000_000) + " MB 字元）" };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "不是有效的 JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "格式不對：最外層必須是物件" };
  const o = data as Record<string, unknown>;
  if (o.format !== CARDS_FORMAT) return { ok: false, error: "格式不對：這不是小步陪玩的角色卡匯出檔" };
  if (o.version !== 1 && o.version !== 2) return { ok: false, error: "不支援的角色卡版本：" + String(o.version) };
  if (!Array.isArray(o.cards) || o.cards.length === 0) return { ok: false, error: "匯入檔裡沒有角色卡" };
  if (o.cards.length > MAX_CARDS) return { ok: false, error: "角色卡最多 " + MAX_CARDS + " 張，這份有 " + o.cards.length + " 張" };
  const warnings: string[] = [];
  const cards: CharacterCard[] = [];
  const seen = new Set<string>();
  const idMap = new Map<string, string>();
  for (let i = 0; i < o.cards.length; i++) {
    const raw = o.cards[i];
    const label = "第 " + (i + 1) + " 張角色卡";
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: label + "不是物件" };
    const r = raw as Record<string, unknown>;
    const id = cleanCardId(r.id);
    if (!id) return { ok: false, error: label + "的 id 不合法" };
    if (typeof r.name !== "string" || !r.name.trim()) return { ok: false, error: label + "缺少名字" };
    if (Array.from(r.name.trim()).length > NAME_MAX) return { ok: false, error: label + "的名字超過 " + NAME_MAX + " 字" };
    for (const f of ["persona", "greeting"] as const) if (r[f] !== undefined && typeof r[f] !== "string") return { ok: false, error: label + "的 " + f + " 必須是文字" };
    if (typeof r.persona === "string" && Array.from(r.persona).length > PERSONA_MAX) return { ok: false, error: label + "的 persona 超過 " + PERSONA_MAX + " 字" };
    if (typeof r.greeting === "string" && Array.from(r.greeting).length > GREETING_MAX) return { ok: false, error: label + "的 greeting 超過 " + GREETING_MAX + " 字" };
    if (r.presetId !== undefined && !isPresetId(r.presetId)) return { ok: false, error: label + "的 presetId 不認得" };
    if (r.voice !== undefined) {
      if (!r.voice || typeof r.voice !== "object") return { ok: false, error: label + "的 voice 格式不對" };
      const v = r.voice as Record<string, unknown>;
      if (v.langFilter !== undefined && !isVoiceLangFilter(v.langFilter)) return { ok: false, error: label + "的語音語系篩選不認得" };
      if (v.voiceURI !== undefined && v.voiceURI !== null && typeof v.voiceURI !== "string") return { ok: false, error: label + "的 voiceURI 必須是文字" };
      for (const f of ["rate", "pitch"] as const) {
        const n = v[f];
        if (n !== undefined && (typeof n !== "number" || !Number.isFinite(n) || n < CARD_RATE_MIN || n > CARD_RATE_MAX))
          return { ok: false, error: label + "的 " + f + " 必須在 " + CARD_RATE_MIN + "～" + CARD_RATE_MAX + " 之間" };
      }
    }
    if (r.avatar !== undefined) {
      if (!r.avatar || typeof r.avatar !== "object") return { ok: false, error: label + "的 avatar 格式不對" };
      const a = r.avatar as Record<string, unknown>;
      const main = a.main ?? a.blobUrl ?? null;
      if (main !== null && main !== undefined) {
        if (typeof main !== "string") return { ok: false, error: label + "的主圖格式不對" };
        if (main.startsWith("data:") && main.length > CARD_IMAGE_MAX_CHARS) return { ok: false, error: label + "的主圖太大" };
        if (isIdbRef(main)) return { ok: false, error: label + "的主圖只有本機參照，無法匯入" };
        if (!isDataImage(main) && !isSameOriginBlobUrl(main)) return { ok: false, error: label + "的主圖不是合法圖片或同源 blobUrl" };
      }
      if (a.expressions !== undefined) {
        if (!a.expressions || typeof a.expressions !== "object" || Array.isArray(a.expressions)) return { ok: false, error: label + "的表情圖格式不對" };
        for (const [k, v] of Object.entries(a.expressions as Record<string, unknown>)) {
          if (!(CARD_EXPRESSION_KEYS as string[]).includes(k)) {
            warnings.push(label + "有不認得的表情「" + k + "」，已略過");
            continue;
          }
          if (typeof v !== "string" || isIdbRef(v) || (!isDataImage(v) && !isSameOriginBlobUrl(v))) return { ok: false, error: label + "的表情圖「" + k + "」不是合法圖片" };
        }
      }
    }
    let finalId = id;
    if (seen.has(id)) {
      finalId = newCardId([...seen].map((x) => ({ id: x })));
      warnings.push(label + "的 id 重複，已重新編號");
    }
    seen.add(finalId);
    idMap.set(id, idMap.get(id) ?? finalId);
    const card = normalizeCard({ ...r, id: finalId }, now);
    if (!card) return { ok: false, error: label + "無法讀取" };
    cards.push(card);
  }
  const wanted = typeof o.selectedId === "string" ? idMap.get(o.selectedId) : undefined;
  return { ok: true, library: { format: CARDS_FORMAT, version: CARDS_VERSION, selectedId: wanted ?? (cards[0] as CharacterCard).id, cards }, warnings };
}

/** 角色卡的 persona 是否就是個性預設的原文；是的話不必另外送給伺服器，維持舊提示詞。 */
export function isPresetPersona(card: Pick<CharacterCard, "persona" | "presetId">): boolean {
  return card.persona.trim() === defaultPersonaFor(card.presetId).trim();
}

/** 送給伺服器的自訂 persona；與預設相同時回傳空字串。 */
export function personaForServer(card: Pick<CharacterCard, "persona" | "presetId"> | null | undefined): string {
  if (!card || isPresetPersona(card)) return "";
  return cleanPersona(card.persona);
}

/** 顯示用：把卡片的表情圖轉成 HUD 既有的情緒差分圖組（calm 沒有時可用 neutral）。 */
export function expressionsForMoods(card: CharacterCard | null | undefined, resolve: (v: string) => string | null = (v) => v): Partial<Record<"happy" | "excited" | "thinking" | "surprised" | "calm", string>> {
  const out: Partial<Record<"happy" | "excited" | "thinking" | "surprised" | "calm", string>> = {};
  if (!card) return out;
  const ex = card.avatar.expressions;
  for (const m of ["happy", "excited", "thinking", "surprised", "calm"] as const) {
    const v = ex[m] ?? (m === "calm" ? ex.neutral : undefined);
    const r = v ? resolve(v) : null;
    if (r) out[m] = r;
  }
  return out;
}

// ---------------- v2.0.0：內建 4 張五語角色卡範本（小步／阿焰／毒舌貓咪／軍師零） ----------------

export type CardTemplateId = "xiaobu" | "blaze" | "sora" | "zero";
export type CardTemplateLocale = "zh-TW" | "zh-CN" | "en" | "ja" | "ko";

export type CardTemplateText = {
  name: string;
  persona: string;
  greeting: string;
};

export type CardTemplate = {
  id: CardTemplateId;
  presetId: PresetId;
  stylePrompt: string;
  rate: number;
  pitch: number;
  genreHint: "rpg" | "soulslike" | "gacha" | "puzzle";
  locales: Record<CardTemplateLocale, CardTemplateText>;
};

export const CARD_TEMPLATES: readonly CardTemplate[] = [
  {
    id: "xiaobu",
    presetId: "gentle",
    stylePrompt: "Japanese soft anime illustration, warm cream hoodie, short chestnut hair, friendly gentle smile, warm beige pastel background",
    rate: 1.0,
    pitch: 1.05,
    genreHint: "rpg",
    locales: {
      "zh-TW": { name: "小步", persona: "溫柔自然、愛聊天但不搶話的日系陪玩夥伴，會默默替玩家加油。", greeting: "來啦，今天想玩什麼？" },
      "zh-CN": { name: "小步", persona: "温柔自然、爱聊天但不抢话的日系陪玩伙伴，会默默替玩家加油。", greeting: "来啦，今天想玩什么？" },
      en: { name: "Xiaobu", persona: "Warm, cozy, never-pushy gaming companion who cheers you on naturally.", greeting: "Hey! What are we playing today?" },
      ja: { name: "こあゆ", persona: "優しくて自然体なゲーム伴走パートナー。邪魔せずそっと応援してくれる。", greeting: "おかえり！今日は何遊ぶ？" },
      ko: { name: "샤오부", persona: "따뜻하고 자연스럽게 곁을 지켜주는 게임 동반자. 방해하지 않고 응원해 줘요.", greeting: "왔구나! 오늘 무슨 게임 해?" },
    },
  },
  {
    id: "blaze",
    presetId: "hotblood",
    stylePrompt: "Shonen anime style portrait, red and dark gray gaming headset, energetic amber eyes, spiky dark hair, sporty jacket, warm sunset tone",
    rate: 1.12,
    pitch: 1.0,
    genreHint: "soulslike",
    locales: {
      "zh-TW": { name: "阿焰", persona: "熱血可靠的隊友，打王時安靜盯盤，一過關就大聲替你歡呼！", greeting: "衝啦！今天直接把這隻 Boss 拿下！" },
      "zh-CN": { name: "阿焰", persona: "热血可靠的队友，打 Boss 时安静盯盘，一通关就大声替你欢呼！", greeting: "冲啦！今天直接把这只 Boss 拿下！" },
      en: { name: "Blaze", persona: "Hyped, loyal co-op buddy. Stays locked in during boss fights and explodes with cheers on victory.", greeting: "Let's go! Time to take down that boss!" },
      ja: { name: "レン", persona: "熱い相棒系ゲーマー。ボス戦は静かに見守り、撃破したら全力で盛り上げてくれる。", greeting: "よっしゃ！今日はボスぶっ倒そうぜ！" },
      ko: { name: "블레이즈", persona: "열정 넘치는 든든한 팀원. 보스전엔 조용히 집중하고 클리어하면 크게 환호해 줘요!", greeting: "가자! 오늘 저 보스 무조건 깬다!" },
    },
  },
  {
    id: "sora",
    presetId: "snark",
    stylePrompt: "Stylish anime portrait, sleek black hair with cat-ear hoodie, playful smirk, lavender-gray eyes, cozy dark neutral studio background",
    rate: 1.08,
    pitch: 1.12,
    genreHint: "gacha",
    locales: {
      "zh-TW": { name: "毒舌貓咪", persona: "嘴硬心軟的傲嬌貓系陪玩，掛掉會笑你一下但馬上幫你找破綻。", greeting: "哼，又來找我陪玩了？這次別太快送頭喔。" },
      "zh-CN": { name: "毒舌猫咪", persona: "嘴硬心软的傲娇猫系陪玩，挂掉会笑你一下但马上帮你找破绽。", greeting: "哼，又来找我陪玩了？这次别太快送头哦。" },
      en: { name: "Sora", persona: "Cheeky, tsundere cat-hoodie sidekick. Teases your blunders lightly, then spots the opening for you.", greeting: "Hmph, back again? Try not to wipe in five seconds this time." },
      ja: { name: "クロ", persona: "ツンデレ猫系相棒。ミスは軽くイジるけど、すぐ攻略のヒントを見つけてくれる。", greeting: "ふーん、また来たの？今回はすぐ床ペロしないでよね。" },
      ko: { name: "소라", persona: "츤데레 고양이 후드 메이트. 실수하면 살짝 놀리지만 바로 공략 틈새를 찾아줘요.", greeting: "흥, 또 왔어? 이번엔 5초 만에 눕지 마." },
    },
  },
  {
    id: "zero",
    presetId: "calm",
    stylePrompt: "Clean intellectual anime portrait, round thin glasses, navy turtleneck jacket, silver-blue short hair, calm composed expression, soft slate background",
    rate: 0.96,
    pitch: 0.92,
    genreHint: "puzzle",
    locales: {
      "zh-TW": { name: "軍師零", persona: "冷靜精準的戰術軍師，擅長觀察 Boss 招式與解謎線索，給提示絕不爆雷。", greeting: "準備好了。穩住節奏，我幫你看破綻。" },
      "zh-CN": { name: "军师零", persona: "冷静精准的战术军师，擅长观察 Boss 招式与解谜线索，给提示绝不剧透。", greeting: "准备好了。稳住节奏，我帮你看破绽。" },
      en: { name: "Zero", persona: "Calm, analytical tactician. Reads boss patterns and puzzle clues clearly without spoiling the fun.", greeting: "Ready when you are. Stay steady—I'll watch for openings." },
      ja: { name: "レイ", persona: "冷静沈着な参謀タイプ。ボスの動きや謎解きの手がかりをネタバレなしで整理してくれる。", greeting: "準備はいい。落ち着いていこう、隙は見逃さない。" },
      ko: { name: "제로", persona: "차분하고 정확한 전략가. 보스 패턴과 퍼즐 단서를 스포일러 없이 짚어줘요.", greeting: "준비됐어. 리듬 유지해, 빈틈은 내가 볼게." },
    },
  },
];

export function getCardTemplate(id: CardTemplateId): CardTemplate {
  return CARD_TEMPLATES.find((x) => x.id === id) ?? CARD_TEMPLATES[0]!;
}

/** 依範本與目前介面語言建立一張可直接加入角色庫的新角色卡。 */
export function createCardFromTemplate(
  templateId: CardTemplateId,
  locale: CardTemplateLocale,
  existing: readonly { id: string }[] = [],
  now: string = new Date().toISOString(),
): CharacterCard {
  const tpl = getCardTemplate(templateId);
  const txt = tpl.locales[locale] ?? tpl.locales.en;
  const langFilter: VoiceLangFilter = locale === "zh-TW" || locale === "zh-CN" || locale === "en" || locale === "ja" || locale === "ko" ? locale : "all";
  return {
    id: newCardId(existing),
    name: txt.name,
    persona: txt.persona,
    greeting: txt.greeting,
    presetId: tpl.presetId,
    avatar: { main: null, expressions: {} },
    voice: { langFilter, voiceURI: null, rate: tpl.rate, pitch: tpl.pitch },
    stylePrompt: tpl.stylePrompt,
    updatedAt: now,
  };
}
