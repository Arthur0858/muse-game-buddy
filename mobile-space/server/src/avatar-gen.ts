// 小步陪玩 v1.4.0：角色主圖生成（Muse Space 原生生圖 → Space blobs → 同源 URL）。
//
// 依 Meta Muse Space 實機前置驗證：server action 本身就能生圖並直接存進 Space 的 blobs，回傳同源 URL 給前端渲染；
// 不走 ctx.agent.spawnTask、不走 shared/、不需要重建 Space，也不需要 privileged handler。
//
// 這個檔案不依賴 @hatch/space-sdk，只透過傳入的 ctx 使用能力，方便本機單元測試。
// Space SDK 公開文件記載的 blobs 介面：
//   await ctx.blobs.put(key, bytes, { contentType })
//   const url = await ctx.blobs.getUrl(key)   // 本機 Muse VM 回傳文件相對的 ./blobs/<token> URL
// 生圖介面沒有公開文件，所以這裡依序嘗試幾個可能的名稱；若都不存在，回傳清楚的錯誤，
// 由部署的 Meta Muse 助手依 Space 內實際的 SDK 型別接上原生生圖（見 MUSE-ONE-PASTE-PROMPT.md v1.4.0 一節）。

export const AVATAR_ACTION_NAME = "generate_character_avatar";
export const AVATAR_MOODS = ["neutral", "happy", "excited", "thinking", "surprised", "teasing", "calm"] as const;
export type AvatarMood = (typeof AVATAR_MOODS)[number];
export const AVATAR_GEN_TIMEOUT_MS = 80_000;
export const MAX_GENERATED_IMAGE_BYTES = 4 * 1024 * 1024;

export type AvatarGenRequest = {
  cardId: string;
  name: string;
  stylePrompt: string;
  mood: AvatarMood;
  /** v2.0.1：表情差分時的主圖參考（同源 blobs URL 或 http(s)） */
  referenceImageUrl?: string;
  /** v2.0.1：主圖在本機（IndexedDB／data URL）時，前端壓縮後的 JPEG data URL */
  referenceImageDataUrl?: string;
  /** v2.0.1：要求鎖定參考圖中的原角色 */
  lockCharacterIdentity?: boolean;
  /** v2.0.1：前端附上的角色鎖定提示 */
  lockPrompt?: string;
  /** v2.0.1：角色外貌／畫風提示詞，輔助鎖定 */
  visualPrompt?: string;
  /** v2.1.0：true 時強制清除此角色的視覺規格書快取並重新從主圖抽取 */
  forceRefreshSpec?: boolean;
};

export type AvatarGenResponse =
  | { ok: true; cardId: string; mood: AvatarMood; blobUrl: string; durationMs: number; blobKey: string; contentType: string; bytes: number; identityLock?: IdentityLockMethod }
  | { ok: false; cardId: string; mood: AvatarMood; error: string; durationMs: number };

type AnyCtx = Record<string, unknown> & { blobs?: unknown; inference?: unknown };

export function normalizeAvatarMood(v: unknown): AvatarMood {
  return typeof v === "string" && (AVATAR_MOODS as readonly string[]).includes(v) ? (v as AvatarMood) : "neutral";
}

const MOOD_HINT: Record<AvatarMood, string> = {
  neutral: "calm natural friendly expression, soft gentle smile, relaxed eyes, looking at viewer",
  happy: "bright warm happy smile, cheerful curved eyes, slight rosy cheeks, upbeat cozy mood",
  excited: "energetic excited big smile, sparkling wide eyes, joyful lively vibe",
  thinking: "thoughtful curious expression, slight head tilt, eyes glancing slightly aside, gentle pondering look",
  surprised: "cute surprised expression, wide open eyes, slightly open mouth, astonished reaction",
  teasing: "playful teasing smirk, slight wink or mischievous eyes, lighthearted cheeky expression",
  calm: "serene peaceful calm expression, soft relaxed eyes, gentle reassuring smile, cozy quiet atmosphere",
};

/** v2.0.1：伺服器端固定的角色鎖定提示（與前端 CHARACTER_LOCK_PROMPT 同義）。 */
export const CHARACTER_LOCK_PROMPT =
  "CHARACTER LOCK: Use the attached reference image as the definitive character. Keep exactly the same character as in the reference image: identical face shape, hairstyle, hair color, eye color, outfit, accessories, art style, color palette and composition. Do not redesign, restyle, age, or replace the character. Only change the facial expression and subtle emotional gesture to show the target mood.";

export type IdentityLockMethod = "none" | "reference-edit" | "vision-spec-cache" | "prompt-anchor-only";

function cleanRef(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** 這次請求是否要求以主圖鎖定原角色。 */
export function wantsIdentityLock(req: Partial<AvatarGenRequest>): boolean {
  return !!(cleanRef(req.referenceImageUrl) || cleanRef(req.referenceImageDataUrl)) && req.lockCharacterIdentity !== false;
}

/** v2.0.1：視覺規格書快取，key = characterId + referenceImageUrl（或 data URL 指紋）。 */
const SPEC_CACHE = new Map<string, string>();
export function specCacheKey(cardId: string, ref: string): string {
  if (ref.startsWith("data:")) {
    let h = 5381;
    for (let i = 0; i < ref.length; i += 7) h = ((h * 33) ^ ref.charCodeAt(i)) >>> 0;
    return cardId + "|data:" + ref.length + ":" + h.toString(16);
  }
  return cardId + "|" + ref;
}
export function clearSpecCache(): void {
  SPEC_CACHE.clear();
}
export function specCacheSize(): number {
  return SPEC_CACHE.size;
}

type VisionFn = (image: string, instruction: string) => Promise<unknown>;

/** 找出可用的多模態視覺描述函式（若 Space 有提供）。 */
export function findVisionDescriber(ctx: AnyCtx): VisionFn | null {
  const inf = (ctx.inference ?? {}) as Record<string, unknown>;
  const vision = ((ctx as Record<string, unknown>).vision ?? {}) as Record<string, unknown>;
  const cands: [unknown, unknown][] = [
    [inf.describeImage, inf],
    [inf.vision, inf],
    [vision.describe, vision],
    [(ctx as Record<string, unknown>).describeImage, ctx],
  ];
  for (const [fn, owner] of cands) if (typeof fn === "function") return (fn as VisionFn).bind(owner);
  return null;
}

const SPEC_INSTRUCTION =
  "Describe this character precisely and completely as a fixed character specification sheet: hair color and hairstyle, eye color, facial features and face shape, outfit details, accessories, art style, line work, and background color tone. Do not describe the facial expression. Reply in English, plain text.";

function textOf(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["text", "description", "content", "output"]) if (typeof o[k] === "string" && (o[k] as string).trim()) return (o[k] as string).trim();
  }
  return null;
}

/** 找出可用的參考圖編輯／圖生圖函式（若 Space 有提供）。 */
export function findImageEditor(ctx: AnyCtx): [string, (prompt: string, reference: string, opts: Record<string, unknown>) => Promise<unknown>] | null {
  const inf = (ctx.inference ?? {}) as Record<string, unknown>;
  const media = ((ctx as Record<string, unknown>).media ?? {}) as Record<string, unknown>;
  const images = ((ctx as Record<string, unknown>).images ?? {}) as Record<string, unknown>;
  const cands: [string, unknown, unknown][] = [
    ["inference.editImage", inf.editImage, inf],
    ["inference.imageEdit", inf.imageEdit, inf],
    ["media.editImage", media.editImage, media],
    ["images.edit", images.edit, images],
    ["editImage", (ctx as Record<string, unknown>).editImage, ctx],
  ];
  for (const [name, fn, owner] of cands) {
    if (typeof fn === "function") return [name, (fn as (p: string, r: string, o: Record<string, unknown>) => Promise<unknown>).bind(owner)];
  }
  return null;
}

async function referenceForServer(ctx: AnyCtx, req: AvatarGenRequest): Promise<string | null> {
  const data = cleanRef(req.referenceImageDataUrl);
  if (data && /^data:image\//i.test(data)) return data;
  const url = cleanRef(req.referenceImageUrl);
  if (!url) return data;
  // 同源 blobs URL：若 blobs 提供讀取函式，轉成 data URL 讓編輯／視覺模型可直接使用
  const blobs = (ctx.blobs ?? {}) as Record<string, unknown>;
  const m = /^(?:\.\/|\/)?blobs\/(.+)$/.exec(url);
  if (m) {
    for (const k of ["get", "read", "getBytes"]) {
      const fn = blobs[k];
      if (typeof fn !== "function") continue;
      try {
        const raw = await (fn as (key: string) => Promise<unknown>).call(blobs, m[1]);
        const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
        if (bytes && bytes.length) {
          let bin = "";
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
          return "data:" + (sniffImageType(bytes) ?? "image/png") + ";base64," + btoa(bin);
        }
      } catch {}
    }
  }
  return url;
}

async function lockedSpec(ctx: AnyCtx, req: AvatarGenRequest, ref: string): Promise<string | null> {
  const key = specCacheKey(req.cardId, cleanRef(req.referenceImageUrl) ?? ref);
  if (req.forceRefreshSpec) {
    SPEC_CACHE.delete(key);
  } else {
    const hit = SPEC_CACHE.get(key);
    if (hit) return hit;
  }
  const vision = findVisionDescriber(ctx);
  if (!vision) return null;
  try {
    const spec = textOf(await withTimeout(Promise.resolve(vision(ref, SPEC_INSTRUCTION)), 40_000, "讀取參考圖"));
    if (spec) SPEC_CACHE.set(key, spec);
    return spec;
  } catch {
    return null;
  }
}

export function buildAvatarPrompt(req: AvatarGenRequest, spec?: string | null): string {
  const style = (req.stylePrompt || "").trim();
  const name = (req.name || "").trim() || "Character";
  const visual = (req.visualPrompt || "").trim();
  const anchor = style || visual || "Japanese soft pastel anime illustration, warm beige and cream palette, clean lineart, friendly cozy companion";
  const lock = wantsIdentityLock(req);
  const lines = [
    "Draw a single character portrait illustration for mobile companion character \"" + name + "\".",
    "Character Consistency Anchor (keep hairstyle, hair color, eye color, outfit, art style, and lighting strictly consistent across expressions): " + anchor + ".",
    "Facial Expression (" + req.mood + "): " + MOOD_HINT[req.mood] + ".",
    "Framing: single person, head-and-shoulders portrait, centered, square 1:1 composition, soft warm plain minimal background.",
    "Strict exclusions: no text, no watermark, no frame/border, no UI elements, no multiple characters.",
  ];
  if (lock) {
    lines.splice(1, 0, (req.lockPrompt || "").trim() || CHARACTER_LOCK_PROMPT);
    if (visual && visual !== style) lines.splice(2, 0, "Visual prompt: " + visual + ".");
    if (spec && spec.trim()) lines.splice(2, 0, "Fixed character specification sheet (copy verbatim, do not alter): " + spec.trim());
  }
  return lines.join("\n");
}

function safeKeyPart(s: string): string {
  return (s || "card").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) || "card";
}

export function avatarBlobKey(cardId: string, mood: string, stamp: number): string {
  return "characters/" + safeKeyPart(cardId) + "/" + safeKeyPart(mood) + "-" + stamp + ".png";
}

function decodeBase64(b64: string): Uint8Array | null {
  try {
    const clean = b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
    if (!clean || !/^[A-Za-z0-9+/=_-]+$/.test(clean)) return null;
    const bin = atob(clean.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

type Generated = { bytes?: Uint8Array; contentType?: string; url?: string };

/** 把各種可能的生圖回傳整理成 bytes 或 URL。 */
export function coerceGenerated(result: unknown): Generated | null {
  if (!result) return null;
  if (result instanceof Uint8Array) return { bytes: result };
  if (result instanceof ArrayBuffer) return { bytes: new Uint8Array(result) };
  if (typeof Blob !== "undefined" && result instanceof Blob) return { url: undefined, contentType: result.type, bytes: undefined, blob: result } as Generated;
  if (typeof result === "string") {
    if (/^(\.\/|\/)?blobs\//.test(result) || /^https?:\/\//i.test(result)) return { url: result };
    const b = decodeBase64(result);
    return b ? { bytes: b } : null;
  }
  if (Array.isArray(result)) {
    for (const item of result) {
      const g = coerceGenerated(item);
      if (g) return g;
    }
    return null;
  }
  if (typeof result === "object") {
    const o = result as Record<string, unknown>;
    for (const k of ["bytes", "data", "image", "buffer", "imageBytes"]) {
      const v = o[k];
      if (v instanceof Uint8Array || v instanceof ArrayBuffer || (typeof Blob !== "undefined" && v instanceof Blob)) {
        const g = coerceGenerated(v);
        if (g) return { ...g, contentType: typeof o.contentType === "string" ? o.contentType : typeof o.mimeType === "string" ? o.mimeType : g.contentType };
      }
    }
    for (const k of ["base64", "imageBase64", "b64", "b64_json", "data", "image"]) {
      const v = o[k];
      if (typeof v === "string") {
        const g = coerceGenerated(v);
        if (g) return g;
      }
    }
    for (const k of ["blobUrl", "url", "imageUrl"]) {
      const v = o[k];
      if (typeof v === "string" && v) return { url: v };
    }
    for (const k of ["images", "output", "result"]) {
      if (o[k] !== undefined) {
        const g = coerceGenerated(o[k]);
        if (g) return g;
      }
    }
  }
  return null;
}

type ImageGenFn = (prompt: string, opts: Record<string, unknown>) => Promise<unknown>;

/** 找出 Space 原生生圖函式。回傳 [名稱, 綁定後的函式]；找不到回傳 null。 */
export function findImageGenerator(ctx: AnyCtx): [string, ImageGenFn] | null {
  const inf = (ctx.inference ?? {}) as Record<string, unknown>;
  const media = ((ctx as Record<string, unknown>).media ?? {}) as Record<string, unknown>;
  const images = ((ctx as Record<string, unknown>).images ?? {}) as Record<string, unknown>;
  const candidates: [string, unknown, unknown][] = [
    ["inference.generateImage", inf.generateImage, inf],
    ["inference.image", inf.image, inf],
    ["media.generateImage", media.generateImage, media],
    ["images.generate", images.generate, images],
    ["generateImage", (ctx as Record<string, unknown>).generateImage, ctx],
  ];
  for (const [name, fn, owner] of candidates) {
    if (typeof fn === "function") return [name, (fn as ImageGenFn).bind(owner)];
  }
  return null;
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label + "超過 " + Math.round(ms / 1000) + " 秒")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function isSameOriginBlobUrl(u: string): boolean {
  if (/[\s"'<>\\]/.test(u) || u.startsWith("//")) return false;
  if (/^(\.\/|\/)?blobs\/[^/]/.test(u)) return true;
  // 絕對網址：伺服器不知道頁面 origin，只接受路徑含 /blobs/ 的 http(s) URL，前端會再檢查同源
  return /^https?:\/\/[^/]+\/.*blobs\//i.test(u);
}

/**
 * 生成單張角色主圖並寫入 Space blobs。
 * 成功：{ ok: true, cardId, mood, blobUrl, durationMs, blobKey, contentType, bytes }
 * 失敗：{ ok: false, cardId, mood, error, durationMs }
 */
export async function generateCharacterAvatar(ctx: AnyCtx, input: Partial<AvatarGenRequest> & { cardId: string }, nowMs: () => number = () => Date.now()): Promise<AvatarGenResponse> {
  const t0 = nowMs();
  const mood = normalizeAvatarMood(input.mood);
  const req: AvatarGenRequest = {
    cardId: input.cardId,
    name: input.name ?? "",
    stylePrompt: input.stylePrompt ?? "",
    mood,
    referenceImageUrl: input.referenceImageUrl,
    referenceImageDataUrl: input.referenceImageDataUrl,
    lockCharacterIdentity: input.lockCharacterIdentity,
    lockPrompt: input.lockPrompt,
    visualPrompt: input.visualPrompt,
    forceRefreshSpec: input.forceRefreshSpec,
  };
  const lock = wantsIdentityLock(req);
  let identityLock: IdentityLockMethod = "none";
  const fail = (error: string): AvatarGenResponse => ({ ok: false, cardId: req.cardId, mood, error, durationMs: Math.max(0, Math.round(nowMs() - t0)) });

  const blobs = (ctx.blobs ?? null) as null | { put?: Function; getUrl?: Function };
  if (!blobs || typeof blobs.put !== "function" || typeof blobs.getUrl !== "function") return fail("這個 Space 沒有可用的 blobs 儲存，無法保存生成的角色圖");
  const gen = findImageGenerator(ctx);
  const editor = lock ? findImageEditor(ctx) : null;
  if (!gen && !editor) return fail("這個 Space 的 server action 找不到原生生圖能力，請在部署時接上 Muse Space 原生生圖");

  let generated: Generated | null;
  try {
    let raw: unknown;
    const baseOpts: Record<string, unknown> = { size: "512x512", width: 512, height: 512 };
    if (lock) {
      // v2.0.1：表情差分鎖定原角色。優先使用原生參考圖編輯／圖生圖；否則用視覺規格書快取；都沒有時至少把鎖定提示與參考圖參數一起交給生圖函式。
      const ref = await referenceForServer(ctx, req);
      if (editor && ref) {
        try {
          raw = await withTimeout(Promise.resolve(editor[1](buildAvatarPrompt(req), ref, { ...baseOpts, referenceImageUrl: req.referenceImageUrl, lockCharacterIdentity: true })), AVATAR_GEN_TIMEOUT_MS, "參考圖編輯");
          if (coerceGenerated(raw)) identityLock = "reference-edit";
          else raw = undefined;
        } catch {
          raw = undefined;
        }
      }
      if (raw === undefined) {
        if (!gen) throw new Error("參考圖編輯失敗，且沒有可用的文字生圖能力");
        const spec = ref ? await lockedSpec(ctx, req, ref) : null;
        identityLock = spec ? "vision-spec-cache" : "prompt-anchor-only";
        const opts: Record<string, unknown> = { ...baseOpts, lockCharacterIdentity: true };
        if (req.referenceImageUrl) opts.referenceImageUrl = req.referenceImageUrl;
        if (req.referenceImageDataUrl) opts.referenceImageDataUrl = req.referenceImageDataUrl;
        if (ref) {
          opts.referenceImage = ref;
          opts.referenceImages = [ref];
          opts.image = ref;
        }
        raw = await withTimeout(Promise.resolve(gen[1](buildAvatarPrompt(req, spec), opts)), AVATAR_GEN_TIMEOUT_MS, "生圖");
      }
    } else {
      raw = await withTimeout(Promise.resolve(gen![1](buildAvatarPrompt(req), baseOpts)), AVATAR_GEN_TIMEOUT_MS, "生圖");
    }
    generated = coerceGenerated(raw);
    if (!generated && typeof Blob !== "undefined" && raw instanceof Blob) {
      generated = { bytes: new Uint8Array(await raw.arrayBuffer()), contentType: raw.type };
    }
    if (generated && !generated.bytes && (generated as { blob?: Blob }).blob) {
      const b = (generated as { blob?: Blob }).blob as Blob;
      generated = { bytes: new Uint8Array(await b.arrayBuffer()), contentType: b.type };
    }
  } catch (e) {
    return fail("生圖失敗：" + errText(e));
  }
  if (!generated) return fail("生圖沒有回傳圖片");

  let blobUrl = "";
  let blobKey = "";
  let contentType = "";
  let size = 0;
  try {
    if (generated.url && !generated.bytes) {
      // 生圖能力若已直接存進 blobs 並回傳 URL，就直接使用
      if (!isSameOriginBlobUrl(generated.url)) return fail("生圖回傳的網址不是同源 blobs URL");
      blobUrl = generated.url;
    } else {
      const bytes = generated.bytes as Uint8Array;
      if (!bytes || !bytes.length) return fail("生圖回傳的圖片是空的");
      if (bytes.length > MAX_GENERATED_IMAGE_BYTES) return fail("生成的圖片太大");
      const sniffed = sniffImageType(bytes);
      if (!sniffed) return fail("生圖回傳的內容不是 PNG、JPEG 或 WebP 圖片");
      contentType = sniffed;
      size = bytes.length;
      blobKey = avatarBlobKey(req.cardId, mood, Math.round(nowMs()));
      await blobs.put(blobKey, bytes, { contentType });
      const url = await blobs.getUrl(blobKey);
      if (typeof url !== "string" || !isSameOriginBlobUrl(url)) return fail("blobs 沒有回傳同源 URL");
      blobUrl = url;
    }
  } catch (e) {
    return fail("寫入 Space blobs 失敗：" + errText(e));
  }
  return { ok: true, cardId: req.cardId, mood, blobUrl, durationMs: Math.max(0, Math.round(nowMs() - t0)), blobKey, contentType, bytes: size, identityLock };
}
