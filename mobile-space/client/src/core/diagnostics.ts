// 小步陪玩 v2.1.0：資料韌性（QuotaExceededError 防護、安全 JSON 解析）與去識別化診斷報告。

export type SafeStorageResult = { ok: true } | { ok: false; quotaExceeded: boolean };

/** 安全寫入 localStorage，遇到 QuotaExceededError 不拋例外，回傳結構化狀態供前端溫和提示。 */
export function safeStorageSet(
  storage: Pick<Storage, "setItem"> | null | undefined,
  key: string,
  value: string,
): SafeStorageResult {
  if (!storage) return { ok: false, quotaExceeded: false };
  try {
    storage.setItem(key, value);
    return { ok: true };
  } catch (e) {
    const name = (e as { name?: string })?.name || "";
    const msg = String(e || "");
    const quotaExceeded = name === "QuotaExceededError" || /quota|storage/i.test(msg);
    return { ok: false, quotaExceeded };
  }
}

/** 損壞 JSON 不白屏，安全退回 fallback。 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export type AnonDiagInput = {
  appVersion: string;
  userAgent?: string;
  uiLocale: string;
  sceneMode: string;
  cardCount: number;
  voiceCount: number;
  hasSpeechSynthesis: boolean;
  hasGetUserMedia: boolean;
  hasIndexedDb: boolean;
  releaseCheckStatus?: string;
  recentErrorCodes?: string[];
};

function classifyPlatform(ua: string): "Android" | "iOS" | "Desktop" | "Unknown" {
  const s = ua || "";
  if (/android/i.test(s)) return "Android";
  if (/iphone|ipad|ipod/i.test(s)) return "iOS";
  if (/macintosh|windows|linux/i.test(s)) return "Desktop";
  return "Unknown";
}

/** 產生可直接貼進 GitHub Issue 的去識別化診斷報告（不含對話內容、角色名、網址、信箱或裝置序號）。 */
export function buildAnonymizedDiagnostics(input: AnonDiagInput): string {
  const platform = classifyPlatform(input.userAgent || "");
  const codes = (input.recentErrorCodes || [])
    .map((c) => String(c || "").replace(/[^A-Za-z0-9_:-]/g, "").slice(0, 40))
    .filter(Boolean)
    .slice(-5);
  return [
    "### Xiaobu Game Buddy — Anonymized Diagnostics",
    `- Version: ${input.appVersion}`,
    `- Platform: ${platform}`,
    `- UI Locale: ${input.uiLocale}`,
    `- Scene Mode: ${input.sceneMode}`,
    `- Character Cards: ${Math.max(0, Math.floor(input.cardCount))}`,
    `- Local Voices: ${Math.max(0, Math.floor(input.voiceCount))}`,
    `- Capabilities: TTS=${input.hasSpeechSynthesis ? "yes" : "no"}, Media=${input.hasGetUserMedia ? "yes" : "no"}, IDB=${input.hasIndexedDb ? "yes" : "no"}`,
    `- Release Check: ${input.releaseCheckStatus || "not_run"}`,
    `- Error Codes: ${codes.length ? codes.join(", ") : "none"}`,
  ].join("\n");
}
