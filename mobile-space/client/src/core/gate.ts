// 灰階縮圖差異與防打擾閘門（手機版正式 MVP v1.0.0：冷卻 25 秒、每分鐘最多 2 次自動插話）。
//
// 不碰 DOM，瀏覽器、Node、Bun 都能跑，方便單元測試。
// 規則來源：shared/gate-rules.json。這裡的 DEFAULT_GATE_RULES 與該檔一致。

export type GateRules = {
  intervalMs: number;
  thumbWidth: number;
  thumbHeight: number;
  stillMax: number;
  sceneChangeMin: number;
  intenseMin: number;
  stillSamplesForPause: number;
  settleSamplesAfterChange: number;
  cooldownMs: number;
  maxAutoSendsPerMinute: number;
  dedupeDiffMax: number;
};

export const DEFAULT_GATE_RULES: GateRules = {
  intervalMs: 1500,
  thumbWidth: 64,
  thumbHeight: 36,
  stillMax: 0.035,
  sceneChangeMin: 0.12,
  intenseMin: 0.25,
  stillSamplesForPause: 3,
  settleSamplesAfterChange: 2,
  cooldownMs: 25000,
  maxAutoSendsPerMinute: 2,
  dedupeDiffMax: 0.02,
};

/** 把 shared/gate-rules.json 的內容轉成 GateRules；缺的欄位用預設值。 */
export function rulesFromJson(json: unknown): GateRules {
  const j = (json ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const num = (group: string, key: string, fallback: number): number => {
    const v = j[group]?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  };
  const d = DEFAULT_GATE_RULES;
  return {
    intervalMs: num("sampling", "intervalMs", d.intervalMs),
    thumbWidth: num("sampling", "thumbWidth", d.thumbWidth),
    thumbHeight: num("sampling", "thumbHeight", d.thumbHeight),
    stillMax: num("thresholds", "stillMax", d.stillMax),
    sceneChangeMin: num("thresholds", "sceneChangeMin", d.sceneChangeMin),
    intenseMin: num("thresholds", "intenseMin", d.intenseMin),
    stillSamplesForPause: num("timing", "stillSamplesForPause", d.stillSamplesForPause),
    settleSamplesAfterChange: num("timing", "settleSamplesAfterChange", d.settleSamplesAfterChange),
    cooldownMs: num("timing", "cooldownMs", d.cooldownMs),
    maxAutoSendsPerMinute: num("timing", "maxAutoSendsPerMinute", d.maxAutoSendsPerMinute),
    dedupeDiffMax: num("send", "dedupeDiffMax", d.dedupeDiffMax),
  };
}

export type GrayFrame = ArrayLike<number>;

/** RGBA（canvas getImageData().data）轉灰階，回傳 0～255 的值。 */
export function rgbaToGray(rgba: ArrayLike<number>, pixelCount?: number): Float64Array {
  const n = pixelCount ?? Math.floor(rgba.length / 4);
  const out = new Float64Array(Math.max(0, n));
  for (let i = 0; i < out.length; i++) {
    const r = rgba[i * 4] ?? 0;
    const g = rgba[i * 4 + 1] ?? 0;
    const b = rgba[i * 4 + 2] ?? 0;
    out[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return out;
}

/**
 * 把任意大小的灰階圖用區塊平均縮成 tw×th。
 * 來源尺寸小於目標時，用最近點取樣。
 */
export function downscaleGray(src: GrayFrame, sw: number, sh: number, tw: number, th: number): Float64Array {
  if (!(sw > 0 && sh > 0 && tw > 0 && th > 0) || src.length < sw * sh) return new Float64Array(0);
  const out = new Float64Array(tw * th);
  for (let y = 0; y < th; y++) {
    const y0 = Math.floor((y * sh) / th);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * sh) / th));
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor((x * sw) / tw);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * sw) / tw));
      let sum = 0;
      let count = 0;
      for (let yy = y0; yy < Math.min(y1, sh); yy++) {
        for (let xx = x0; xx < Math.min(x1, sw); xx++) {
          sum += src[yy * sw + xx] ?? 0;
          count++;
        }
      }
      out[y * tw + x] = count ? sum / count : 0;
    }
  }
  return out;
}

export type DiffResult = { ok: true; diff: number } | { ok: false; diff: null; error: string };

function frameProblem(f: GrayFrame | null | undefined, name: string): string | null {
  if (!f || typeof f.length !== "number") return name + " 不存在";
  if (f.length === 0) return name + " 是空的";
  for (let i = 0; i < f.length; i++) {
    const v = f[i];
    if (typeof v !== "number" || !Number.isFinite(v)) return name + " 第 " + i + " 個值不是有效數字";
  }
  return null;
}

/** 平均絕對差除以 255，結果夾在 0～1。異常輸入回傳 ok=false，不丟例外。 */
export function grayDiff(a: GrayFrame | null | undefined, b: GrayFrame | null | undefined): DiffResult {
  const pa = frameProblem(a, "前一張");
  if (pa) return { ok: false, diff: null, error: pa };
  const pb = frameProblem(b, "這一張");
  if (pb) return { ok: false, diff: null, error: pb };
  const fa = a as GrayFrame;
  const fb = b as GrayFrame;
  if (fa.length !== fb.length) return { ok: false, diff: null, error: "兩張縮圖大小不同" };
  let sum = 0;
  for (let i = 0; i < fa.length; i++) {
    const va = Math.max(0, Math.min(255, fa[i] as number));
    const vb = Math.max(0, Math.min(255, fb[i] as number));
    sum += Math.abs(va - vb);
  }
  const diff = Math.max(0, Math.min(1, sum / fa.length / 255));
  return { ok: true, diff };
}

export type Scene = "first" | "combat" | "change" | "settling" | "pause" | "moving" | "invalid";

export type GateReason =
  | "user-ask"
  | "first-frame"
  | "invalid-frame"
  | "intense-combat"
  | "scene-change"
  | "change"
  | "settling"
  | "pause"
  | "pause-already-sent"
  | "moving"
  | "cooldown"
  | "rate-limit"
  | "duplicate";

export type GateState = {
  prev: Float64Array | null;
  lastSentFrame: Float64Array | null;
  lastSentAt: number | null;
  autoSentAt: number[];
  stillStreak: number;
  settleStreak: number;
  pendingChange: boolean;
  pauseSent: boolean;
};

export function initialGateState(): GateState {
  return {
    prev: null,
    lastSentFrame: null,
    lastSentAt: null,
    autoSentAt: [],
    stillStreak: 0,
    settleStreak: 0,
    pendingChange: false,
    pauseSent: false,
  };
}

export type GateDecision = {
  send: boolean;
  reason: GateReason;
  scene: Scene;
  diff: number | null;
  state: GateState;
  error?: string;
};

function copy(f: GrayFrame): Float64Array {
  const out = new Float64Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = f[i] as number;
  return out;
}

/**
 * 每抽到一張縮圖就呼叫一次。
 * forced=true 代表玩家主動按鍵、開口或打字提問：只要畫面有效就送。
 */
export function decideGate(
  state: GateState,
  frame: GrayFrame | null | undefined,
  now: number,
  rules: GateRules = DEFAULT_GATE_RULES,
  forced = false,
): GateDecision {
  const problem = frameProblem(frame, "這一張");
  const t = Number.isFinite(now) ? now : 0;

  if (problem) {
    return { send: false, reason: "invalid-frame", scene: "invalid", diff: null, state, error: problem };
  }
  const f = frame as GrayFrame;

  if (forced) {
    const next: GateState = {
      ...state,
      prev: copy(f),
      lastSentFrame: copy(f),
      lastSentAt: t,
      stillStreak: 0,
      settleStreak: 0,
      pendingChange: false,
      pauseSent: true,
    };
    return { send: true, reason: "user-ask", scene: "moving", diff: null, state: next };
  }

  if (!state.prev || state.prev.length !== f.length) {
    return {
      send: false,
      reason: "first-frame",
      scene: "first",
      diff: null,
      state: { ...state, prev: copy(f), stillStreak: 0 },
    };
  }

  const d = grayDiff(state.prev, f);
  if (!d.ok) {
    return { send: false, reason: "invalid-frame", scene: "invalid", diff: null, state, error: d.error };
  }
  const diff = d.diff;
  const next: GateState = { ...state, prev: copy(f) };
  let candidate: "pause" | "change" | null = null;
  let scene: Scene = "moving";
  let quietReason: GateReason = "moving";

  if (diff >= rules.intenseMin) {
    // 激戰：安靜，並取消等待中的切換與停頓。
    next.stillStreak = 0;
    next.settleStreak = 0;
    next.pendingChange = false;
    next.pauseSent = false;
    scene = "combat";
    quietReason = "intense-combat";
  } else if (diff >= rules.sceneChangeMin) {
    next.pendingChange = true;
    next.settleStreak = 0;
    next.stillStreak = 0;
    next.pauseSent = false;
    scene = "change";
    quietReason = "scene-change";
  } else if (diff <= rules.stillMax) {
    next.stillStreak = state.stillStreak + 1;
    if (state.pendingChange) {
      next.settleStreak = state.settleStreak + 1;
      if (next.settleStreak >= rules.settleSamplesAfterChange) {
        candidate = "change";
        next.pendingChange = false;
        next.settleStreak = 0;
        next.pauseSent = true;
        scene = "pause";
      } else {
        scene = "settling";
        quietReason = "settling";
      }
    } else if (next.stillStreak >= rules.stillSamplesForPause) {
      scene = "pause";
      if (state.pauseSent) {
        quietReason = "pause-already-sent";
      } else {
        candidate = "pause";
        next.pauseSent = true;
      }
    } else {
      scene = "settling";
      quietReason = "settling";
    }
  } else {
    // 中等變動：還在動，但不算激戰。
    next.stillStreak = 0;
    next.settleStreak = 0;
    next.pauseSent = false;
    scene = "moving";
    quietReason = "moving";
  }

  if (!candidate) {
    return { send: false, reason: quietReason, scene, diff, state: next };
  }

  // 有候選事件：檢查冷卻、每分鐘上限、去重。被抑制時這段停頓就算處理過，不再重試。
  const recent = state.autoSentAt.filter((at) => t - at < 60_000);
  next.autoSentAt = recent;
  let blocked: GateReason | null = null;
  if (state.lastSentAt !== null && t - state.lastSentAt < rules.cooldownMs) blocked = "cooldown";
  else if (recent.length >= rules.maxAutoSendsPerMinute) blocked = "rate-limit";
  else if (state.lastSentFrame && state.lastSentFrame.length === f.length) {
    const dd = grayDiff(state.lastSentFrame, f);
    if (dd.ok && dd.diff <= rules.dedupeDiffMax) blocked = "duplicate";
  }
  if (blocked) {
    return { send: false, reason: blocked, scene, diff, state: next };
  }
  next.lastSentFrame = copy(f);
  next.lastSentAt = t;
  next.autoSentAt = [...recent, t];
  return { send: true, reason: candidate, scene, diff, state: next };
}

// ---------------- v2.0.0：5 種遊戲類型一鍵陪玩節奏預設 ----------------

export type GameGenreId = "soulslike" | "rpg" | "shooter" | "puzzle" | "gacha";
export const GAME_GENRES: GameGenreId[] = ["soulslike", "rpg", "shooter", "puzzle", "gacha"];

export const GAME_GENRE_OVERRIDES: Record<GameGenreId, Partial<GateRules>> = {
  soulslike: { intenseMin: 0.18, cooldownMs: 32000 },
  rpg: { stillMax: 0.05, cooldownMs: 28000 },
  shooter: { intenseMin: 0.16, cooldownMs: 35000, maxAutoSendsPerMinute: 1 },
  puzzle: { stillSamplesForPause: 2, cooldownMs: 20000 },
  gacha: { sceneChangeMin: 0.09, cooldownMs: 18000 },
};

export function isGameGenreId(v: unknown): v is GameGenreId {
  return typeof v === "string" && (GAME_GENRES as string[]).includes(v);
}

/** 依遊戲類型套用閘門覆寫；未選或未知類型回傳原本規則。 */
export function rulesForGameGenre(genre: GameGenreId | string | null | undefined, base: GateRules = DEFAULT_GATE_RULES): GateRules {
  if (!isGameGenreId(genre)) return { ...base };
  return { ...base, ...GAME_GENRE_OVERRIDES[genre] };
}

// ---------------- v2.1.0：長時自動陪看省電保護 ----------------

/** 自動陪看連續運行超過 15 分鐘後啟動溫和省電降頻。 */
export const AUTO_WATCH_ECO_AFTER_MS = 15 * 60 * 1000;

export function shouldSuggestBatterySaver(autoWatchStartedAtMs: number | null, nowMs: number = Date.now()): boolean {
  if (autoWatchStartedAtMs == null || !Number.isFinite(autoWatchStartedAtMs)) return false;
  return nowMs - autoWatchStartedAtMs >= AUTO_WATCH_ECO_AFTER_MS;
}

/** 省電模式開啟時把自動陪看冷卻拉長 1.5 倍（上限 90 秒），降低電量與發熱。 */
export function effectiveRulesWithEco(rules: GateRules, ecoActive: boolean): GateRules {
  if (!ecoActive) return rules;
  return {
    ...rules,
    cooldownMs: Math.min(90_000, Math.round(rules.cooldownMs * 1.5)),
    maxAutoSendsPerMinute: 1,
  };
}
