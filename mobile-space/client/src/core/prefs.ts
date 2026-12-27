// 小步陪玩 v2.0.0：本機偏好（與既有角色設定分開存，100% 相容 v1.3.0 / v1.4.0 舊設定）。
// 不碰 DOM，可單元測試。

import { isAvatarDataUrl } from "./character";
import { isSameOriginBlobUrl, isIdbRef } from "./cards";
import { isGameGenreId, type GameGenreId } from "./gate";
import { normalizeExpressions, type ExpressionSet } from "./mood";
import { clampPauseSec, isSensitivity, type Sensitivity } from "./vad";

export type RouteAPrefs = {
  /** 極簡陪玩 HUD；預設開啟 */
  compactHud: boolean;
  /** 看圖時播過渡語；預設開啟 */
  lookFiller: boolean;
  /** 免手按靈敏度 */
  sensitivity: Sensitivity;
  /** 停頓幾秒自動送出 */
  pauseSec: number;
  /** 純聲音模式下的迷你鏡頭預覽是否展開 */
  miniPreview: boolean;
  /** 單圖多表情差分圖組（可省略；v2.0.0 支援 data URL、idb 參照與同源 blobUrl） */
  expressions: ExpressionSet;
  /** v2.0.0：電玩陪玩模式下的遊戲類型節奏預設（可省略） */
  gameGenre?: GameGenreId | null;
};

export const PREFS_KEY = "xiaobu-buddy-route-a-v1";

export const DEFAULT_PREFS: RouteAPrefs = {
  compactHud: true,
  lookFiller: true,
  sensitivity: "mid",
  pauseSec: 1.2,
  miniPreview: true,
  expressions: {},
  gameGenre: null,
};

/** v2.0.0：表情圖允許 data URL、idb 參照或同源 Space blobUrl。 */
export function isExpressionImage(v: unknown): boolean {
  return isAvatarDataUrl(v) || isIdbRef(v) || isSameOriginBlobUrl(v);
}

export function normalizePrefs(input: unknown): RouteAPrefs {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    compactHud: typeof o.compactHud === "boolean" ? o.compactHud : DEFAULT_PREFS.compactHud,
    lookFiller: typeof o.lookFiller === "boolean" ? o.lookFiller : DEFAULT_PREFS.lookFiller,
    sensitivity: isSensitivity(o.sensitivity) ? o.sensitivity : DEFAULT_PREFS.sensitivity,
    pauseSec: o.pauseSec === undefined ? DEFAULT_PREFS.pauseSec : clampPauseSec(o.pauseSec),
    miniPreview: typeof o.miniPreview === "boolean" ? o.miniPreview : DEFAULT_PREFS.miniPreview,
    expressions: normalizeExpressions(o.expressions, isExpressionImage),
    gameGenre: isGameGenreId(o.gameGenre) ? o.gameGenre : null,
  };
}

export function loadPrefs(storage: Pick<Storage, "getItem"> | null | undefined): RouteAPrefs {
  try {
    const raw = storage?.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS, expressions: {} };
    return normalizePrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFS, expressions: {} };
  }
}

export function savePrefs(storage: Pick<Storage, "setItem"> | null | undefined, p: RouteAPrefs): boolean {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(normalizePrefs(p)));
    return !!storage;
  } catch {
    return false;
  }
}
