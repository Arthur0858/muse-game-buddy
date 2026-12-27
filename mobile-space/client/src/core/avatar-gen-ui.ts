// 小步陪玩 v1.4.0：前端「用 Muse 生成角色主圖」的狀態與結果檢查。不碰 DOM，可單元測試。

import { isSameOriginBlobUrl } from "./cards";

/** 前端等待生圖的上限；伺服器端生圖上限 80 秒，前端多留一些時間給傳輸。 */
export const AVATAR_CLIENT_TIMEOUT_MS = 90_000;

export type AvatarGenUi = {
  status: "idle" | "running" | "ok" | "error";
  cardId: string | null;
  startedAt: number | null;
  elapsedMs: number;
  message: string;
};

export const IDLE_AVATAR_GEN: AvatarGenUi = { status: "idle", cardId: null, startedAt: null, elapsedMs: 0, message: "" };

export function beginAvatarGen(cardId: string, nowMs: number): AvatarGenUi {
  return { status: "running", cardId, startedAt: nowMs, elapsedMs: 0, message: "Muse 正在畫角色主圖…" };
}

export function tickAvatarGen(ui: AvatarGenUi, nowMs: number): AvatarGenUi {
  if (ui.status !== "running" || ui.startedAt === null) return ui;
  return { ...ui, elapsedMs: Math.max(0, nowMs - ui.startedAt) };
}

export function formatSeconds(ms: number | null | undefined): string {
  const n = typeof ms === "number" && Number.isFinite(ms) ? Math.max(0, ms) : 0;
  return (n / 1000).toFixed(1) + "s";
}

export type AvatarGenCheck = { ok: true; blobUrl: string; durationMs: number } | { ok: false; error: string };

/** 檢查 generate_character_avatar 的回應；不合格時回傳清楚的錯誤，呼叫端保留原本頭像。 */
export function checkAvatarGenResponse(res: unknown, cardId: string, elapsedMs: number, origin?: string | null): AvatarGenCheck {
  if (!res || typeof res !== "object") return { ok: false, error: "生圖沒有回應" };
  const o = res as Record<string, unknown>;
  if (o.ok !== true) {
    const msg = typeof o.error === "string" && o.error.trim() ? o.error.trim() : "生圖失敗";
    return { ok: false, error: msg };
  }
  if (typeof o.cardId === "string" && o.cardId !== cardId) return { ok: false, error: "生圖結果屬於另一張角色卡，已忽略" };
  if (!isSameOriginBlobUrl(o.blobUrl, origin)) return { ok: false, error: "生圖回傳的圖片網址不是同源 blobUrl" };
  const d = typeof o.durationMs === "number" && Number.isFinite(o.durationMs) && o.durationMs >= 0 ? o.durationMs : elapsedMs;
  return { ok: true, blobUrl: o.blobUrl as string, durationMs: d };
}

export function finishAvatarGenOk(ui: AvatarGenUi, durationMs: number): AvatarGenUi {
  return { ...ui, status: "ok", elapsedMs: durationMs, message: "角色主圖已生成，耗時 " + formatSeconds(durationMs) };
}

export function finishAvatarGenError(ui: AvatarGenUi, error: string, elapsedMs: number): AvatarGenUi {
  return { ...ui, status: "error", startedAt: null, elapsedMs, message: "生成失敗：" + error + "（原本的頭像沒有變動）" };
}

export function avatarGenTimedOut(ui: AvatarGenUi, nowMs: number, limitMs = AVATAR_CLIENT_TIMEOUT_MS): boolean {
  return ui.status === "running" && ui.startedAt !== null && nowMs - ui.startedAt >= limitMs;
}

/** 讓 Promise 在指定時間後以逾時錯誤結束。 */
export function withClientTimeout<T>(p: Promise<T>, ms: number, label = "生圖"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(label + "超過 " + Math.round(ms / 1000) + " 秒沒有完成")), ms);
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

// ---------------- v2.0.0：主圖 → 5 種核心表情循序佇列生圖（支援單張補生、即時保存、隨時停止） ----------------

export type CoreExpressionMood = "happy" | "excited" | "thinking" | "surprised" | "calm";
export const CORE_EXPRESSION_MOODS: readonly CoreExpressionMood[] = ["happy", "excited", "thinking", "surprised", "calm"];

export type BatchAvatarGenUi = {
  status: "idle" | "running" | "done" | "stopped" | "error";
  cardId: string | null;
  queue: CoreExpressionMood[];
  currentMood: CoreExpressionMood | null;
  doneCount: number;
  succeeded: CoreExpressionMood[];
  failed: { mood: CoreExpressionMood; error: string }[];
  startedAt: number | null;
  elapsedMs: number;
  message: string;
};

export const IDLE_BATCH_AVATAR_GEN: BatchAvatarGenUi = {
  status: "idle",
  cardId: null,
  queue: [],
  currentMood: null,
  doneCount: 0,
  succeeded: [],
  failed: [],
  startedAt: null,
  elapsedMs: 0,
  message: "",
};

/** 找出目前角色卡還缺少哪些核心 5 表情。 */
export function missingCoreMoods(expressions: Partial<Record<string, string>> | null | undefined): CoreExpressionMood[] {
  const ex = expressions ?? {};
  return CORE_EXPRESSION_MOODS.filter((m) => !(typeof ex[m] === "string" && ex[m]!.trim().length > 0));
}

export function beginBatchAvatarGen(cardId: string, moods: readonly CoreExpressionMood[], nowMs: number): BatchAvatarGenUi {
  return {
    status: moods.length ? "running" : "done",
    cardId,
    queue: [...moods],
    currentMood: moods[0] ?? null,
    doneCount: 0,
    succeeded: [],
    failed: [],
    startedAt: moods.length ? nowMs : null,
    elapsedMs: 0,
    message: moods.length ? "" : "5 種表情已齊全",
  };
}

export function advanceBatchAvatarGen(
  ui: BatchAvatarGenUi,
  mood: CoreExpressionMood,
  ok: boolean,
  error?: string,
  nowMs?: number,
): BatchAvatarGenUi {
  const doneCount = ui.doneCount + 1;
  const succeeded = ok ? [...ui.succeeded, mood] : ui.succeeded;
  const failed = ok ? ui.failed : [...ui.failed, { mood, error: error || "生圖失敗" }];
  const nextMood = ui.queue[doneCount] ?? null;
  const finished = doneCount >= ui.queue.length;
  const elapsedMs = ui.startedAt !== null && typeof nowMs === "number" ? Math.max(0, nowMs - ui.startedAt) : ui.elapsedMs;
  return {
    ...ui,
    status: finished ? (succeeded.length > 0 ? "done" : "error") : "running",
    currentMood: finished ? null : nextMood,
    doneCount,
    succeeded,
    failed,
    elapsedMs,
  };
}

export function stopBatchAvatarGen(ui: BatchAvatarGenUi, nowMs?: number): BatchAvatarGenUi {
  const elapsedMs = ui.startedAt !== null && typeof nowMs === "number" ? Math.max(0, nowMs - ui.startedAt) : ui.elapsedMs;
  return {
    ...ui,
    status: "stopped",
    currentMood: null,
    elapsedMs,
  };
}

export type ExpressionBatchRunnerInput = {
  cardId: string;
  moods: readonly CoreExpressionMood[];
  generateOne: (mood: CoreExpressionMood) => Promise<AvatarGenCheck>;
  onSaved: (mood: CoreExpressionMood, blobUrl: string) => Promise<void> | void;
  onProgress?: (ui: BatchAvatarGenUi) => void;
  shouldStop?: () => boolean;
  nowMs?: () => number;
};

/** 循序逐張呼叫生圖、每完成一張立刻保存，支援隨時中斷且保留已完成項目。 */
export async function runExpressionBatch(input: ExpressionBatchRunnerInput): Promise<BatchAvatarGenUi> {
  const clock = input.nowMs ?? (() => Date.now());
  let state = beginBatchAvatarGen(input.cardId, input.moods, clock());
  input.onProgress?.(state);
  if (!input.moods.length) return state;

  for (const mood of input.moods) {
    if (input.shouldStop?.()) {
      state = stopBatchAvatarGen(state, clock());
      input.onProgress?.(state);
      return state;
    }
    state = { ...state, currentMood: mood, elapsedMs: state.startedAt !== null ? Math.max(0, clock() - state.startedAt) : 0 };
    input.onProgress?.(state);
    try {
      const checked = await input.generateOne(mood);
      if (checked.ok) {
        await input.onSaved(mood, checked.blobUrl);
        state = advanceBatchAvatarGen(state, mood, true, undefined, clock());
      } else {
        state = advanceBatchAvatarGen(state, mood, false, checked.error, clock());
      }
    } catch (e) {
      state = advanceBatchAvatarGen(state, mood, false, e instanceof Error ? e.message : String(e), clock());
    }
    input.onProgress?.(state);
  }
  return state;
}

// ---------------- v2.0.1：表情生圖鎖定原角色（參考主圖）＋單張表情狀態文案 ----------------

/** 參考圖壓縮規格：最長邊 <= 512 px、JPEG 品質 0.82。 */
export const REFERENCE_MAX_SIDE = 512;
export const REFERENCE_JPEG_QUALITY = 0.82;

/** v2.0.1 強化版角色鎖定提示：只改表情，其餘完全沿用參考主圖。 */
export const CHARACTER_LOCK_PROMPT =
  "CHARACTER LOCK: Use the attached reference image as the definitive character. Keep exactly the same character as in the reference image: identical face shape, hairstyle, hair color, eye color, outfit, accessories, art style, color palette and composition. Do not redesign, restyle, age, or replace the character. Only change the facial expression and subtle emotional gesture to show the target mood.";

export type ExpressionGenPayload = {
  cardId: string;
  name: string;
  stylePrompt: string;
  mood: string;
  visualPrompt?: string;
  referenceImageUrl?: string;
  referenceImageDataUrl?: string;
  lockCharacterIdentity?: true;
  lockPrompt?: string;
};

/** 伺服器可直接讀取的同源 blobs URL 或 http(s) 圖片網址（blob: 物件網址與 idb: 參照不算）。 */
export function isServerReadableImageUrl(v: unknown): v is string {
  if (typeof v !== "string" || !v || /[\s"'<>\\]/.test(v) || v.startsWith("//")) return false;
  if (/^(\.\/|\/)?blobs\/[^/]/.test(v)) return true;
  return /^https?:\/\/[^/]+\//i.test(v);
}

export type ReferenceChoice = { kind: "url"; value: string } | { kind: "data"; value: string } | { kind: "blob"; value: string } | { kind: "none" };

/**
 * 決定表情生圖要帶哪一種主圖參考。
 * storedMain：角色卡保存的主圖（同源 blobUrl、data URL 或 "idb:<key>"）；resolvedMain：畫面上實際顯示的主圖（idb 參照已解析成 data URL）。
 * 只要其中之一是同源／http 網址就優先用 referenceImageUrl；否則用 data URL；blob: 物件網址最後才處理。
 */
export function chooseReferenceImage(storedMain: string | null | undefined, resolvedMain: string | null | undefined): ReferenceChoice {
  const all = [storedMain, resolvedMain].filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  const url = all.find((v) => isServerReadableImageUrl(v));
  if (url) return { kind: "url", value: url };
  const data = [resolvedMain, storedMain].find((v): v is string => typeof v === "string" && /^data:image\//i.test(v));
  if (data) return { kind: "data", value: data };
  const blob = all.find((v) => v.startsWith("blob:"));
  if (blob) return { kind: "blob", value: blob };
  return { kind: "none" };
}

export type ReferenceCompressor = (dataUrl: string, maxSide: number, quality: number) => Promise<string>;

/** 在瀏覽器把 data URL 縮成最長邊 <= 512 px 的 JPEG（quality 0.82）；失敗時回傳原圖。 */
export const compressReferenceDataUrl: ReferenceCompressor = async (dataUrl, maxSide = REFERENCE_MAX_SIDE, quality = REFERENCE_JPEG_QUALITY) => {
  if (typeof document === "undefined" || typeof Image === "undefined") return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("reference image decode failed"));
      el.src = dataUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return dataUrl;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const g = canvas.getContext("2d");
    if (!g) return dataUrl;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/jpeg", quality);
    return /^data:image\/jpeg;base64,/.test(out) ? out : dataUrl;
  } catch {
    return dataUrl;
  }
};

async function blobUrlToDataUrl(blobUrl: string): Promise<string | null> {
  try {
    if (typeof fetch !== "function") return null;
    const res = await fetch(blobUrl);
    const blob = await res.blob();
    if (typeof FileReader === "undefined") return null;
    return await new Promise<string | null>((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(typeof fr.result === "string" ? fr.result : null);
      fr.onerror = () => resolve(null);
      fr.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export type BuildExpressionPayloadInput = {
  cardId: string;
  name: string;
  stylePrompt: string;
  mood: string;
  storedMain: string | null | undefined;
  resolvedMain: string | null | undefined;
  compress?: ReferenceCompressor;
  blobToDataUrl?: (blobUrl: string) => Promise<string | null>;
};

/**
 * 組出 generate_character_avatar 的表情差分請求。
 * 角色已有主圖時帶 referenceImageUrl 或 referenceImageDataUrl、lockCharacterIdentity: true、lockPrompt 與 visualPrompt（= stylePrompt）。
 * 沒有主圖時維持 v2.0.0 的請求格式。
 */
export async function buildExpressionGenPayload(input: BuildExpressionPayloadInput): Promise<ExpressionGenPayload> {
  const base: ExpressionGenPayload = { cardId: input.cardId, name: input.name, stylePrompt: input.stylePrompt, mood: input.mood };
  const ref = chooseReferenceImage(input.storedMain, input.resolvedMain);
  if (ref.kind === "none") return base;
  const compress = input.compress ?? compressReferenceDataUrl;
  const locked: ExpressionGenPayload = { ...base, lockCharacterIdentity: true, lockPrompt: CHARACTER_LOCK_PROMPT };
  if (input.stylePrompt && input.stylePrompt.trim()) locked.visualPrompt = input.stylePrompt.trim();
  if (ref.kind === "url") {
    locked.referenceImageUrl = ref.value;
    return locked;
  }
  let dataUrl: string | null = ref.value;
  if (ref.kind === "blob") dataUrl = await (input.blobToDataUrl ?? blobUrlToDataUrl)(ref.value);
  if (!dataUrl) return base;
  locked.referenceImageDataUrl = await compress(dataUrl, REFERENCE_MAX_SIDE, REFERENCE_JPEG_QUALITY);
  return locked;
}

export type GenStatusText = {
  mainRunning: string;
  mainDone: (sec: string) => string;
  exprRunning: (mood: string) => string;
  exprDone: (mood: string, sec: string) => string;
  failed: (error: string) => string;
};

/** 單張表情生成中的狀態文字：顯示實際目標表情名稱。 */
export function beginExpressionGen(cardId: string, nowMs: number, moodLabel: string, text: GenStatusText): AvatarGenUi {
  return { status: "running", cardId, startedAt: nowMs, elapsedMs: 0, message: text.exprRunning(moodLabel) };
}

/** 單張表情生成完成的狀態文字：顯示實際目標表情名稱與耗時。 */
export function finishExpressionGenOk(ui: AvatarGenUi, durationMs: number, moodLabel: string, text: GenStatusText): AvatarGenUi {
  return { ...ui, status: "ok", elapsedMs: durationMs, message: text.exprDone(moodLabel, formatSeconds(durationMs)) };
}
