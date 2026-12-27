// 送出內容（payload）組裝與檢查（手機版 v1.2.0；v1.0.0 起的快路徑／看圖路徑規則不變）。
//
// 兩條路徑：
// - chat「按住聊聊」：快路徑，不附圖。可以帶文字、錄音或兩者。
// - look「看一下畫面」：看圖路徑，附一張最寬 384、品質 0.55 的壓縮 JPEG，也可以順便帶文字或錄音。
// - auto：自動陪看閘門送出，附圖。
// 不碰 DOM，可單元測試。伺服器端 actions.ts 用同一組上限再檢查一次。
import { characterForServer, type CharacterSettings } from "./character";
import { autoPathAllowed, normalizeMode, type CompanionMode } from "./modes";

export type TurnPath = "chat" | "look" | "auto";
export type Trigger = "chat" | "look" | "gate-pause" | "gate-change" | "probe" | "ask";

export const LIMITS = {
  textMaxChars: 500,
  imageMaxWidth: 576,
  imageQuality: 0.72,
  imageTargetMinBytes: 15000,
  /** v1.2.1：576px／0.72 的 JPEG 通常約 25～70 KB；超過 180 KB 才降品質，避免細字被壓糊 */
  imageTargetMaxBytes: 184_320,
  /** 伺服器硬上限：2 MiB */
  imageMaxBytes: 2_097_152,
  audioMaxSeconds: 10,
  /** 10 秒壓縮錄音的上限：1.5 MiB */
  audioMaxBytes: 1_572_864,
} as const;

export const AUDIO_MIME_ALLOW = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac", "audio/3gpp"];

export function base64Bytes(b64: string | null | undefined): number {
  if (!b64) return 0;
  const s = b64.replace(/^data:[^,]*,/, "");
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((s.length * 3) / 4) - pad);
}

export function stripDataPrefix(s: string | null | undefined): string | null {
  if (!s) return null;
  const out = s.replace(/^data:[^,]*,/, "");
  return out.length ? out : null;
}

export function isAllowedAudioMime(mime: unknown): boolean {
  if (typeof mime !== "string") return false;
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  return AUDIO_MIME_ALLOW.includes(base);
}

export type TurnPayload = {
  path: TurnPath;
  trigger: Trigger;
  text: string;
  imageBase64: string | null;
  audioBase64: string | null;
  audioMime: string | null;
  characterName: string;
  presetId: string;
  /** v1.1.0 語言模式 */
  language: string;
  /** 玩家瀏覽器語系，auto 模式且玩家沒說話時使用 */
  browserLanguage: string;
  /** v1.2.0 場景模式，只用來組提示詞 */
  mode: CompanionMode;
  /** v1.4.0 角色卡自訂 persona；空字串表示沿用個性預設，不改變舊提示詞 */
  persona: string;
  /** v2.0.0 介面解析後的回覆語言（可省略，相容舊伺服器） */
  replyLanguage?: string;
  /** v2.0.0 電玩模式下的遊戲類型節奏（可省略，相容舊伺服器） */
  genre?: string | null;
};

export type BuildInput = {
  path: TurnPath;
  trigger?: Trigger;
  text?: string | null;
  imageBase64?: string | null;
  audioBase64?: string | null;
  audioMime?: string | null;
  character: CharacterSettings;
  browserLanguage?: string | null;
  /** v1.4.0 目前角色卡的自訂 persona */
  persona?: string | null;
  /** v2.0.0 解析後的回覆語言 */
  replyLanguage?: string | null;
  /** v2.0.0 電玩遊戲類型 */
  genre?: string | null;
};

export const PERSONA_SERVER_MAX = 600;

/** 整理送給伺服器的 persona：非文字回空字串，去掉控制字元，最多 600 字。 */
export function cleanPersonaForServer(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, PERSONA_SERVER_MAX).join("");
}

export type BuildResult = { ok: true; payload: TurnPayload; warnings: string[] } | { ok: false; error: string };

function defaultTrigger(path: TurnPath): Trigger {
  return path === "chat" ? "chat" : path === "look" ? "look" : "gate-pause";
}

/**
 * 組出送出內容：
 * - chat 路徑一律拿掉圖片（就算呼叫端不小心帶了），確保走快路徑。
 * - look／auto 路徑一定要有圖片。
 * - 圖片、錄音超過上限就拒絕；錄音格式不在允許清單就拒絕。
 * - chat 路徑沒有文字也沒有錄音時拒絕。
 */
export function buildTurnPayload(input: BuildInput): BuildResult {
  const warnings: string[] = [];
  const path = input.path;
  if (path !== "chat" && path !== "look" && path !== "auto") return { ok: false, error: "未知的送出路徑" };
  const mode = normalizeMode((input.character as { mode?: unknown } | null | undefined)?.mode);
  if (path === "auto" && !autoPathAllowed(mode)) return { ok: false, error: "這個場景不會自動插話，請按「看一下畫面」或「按住說話」" };
  const text = (input.text ?? "").trim().slice(0, LIMITS.textMaxChars);
  let image = stripDataPrefix(input.imageBase64);
  let audio = stripDataPrefix(input.audioBase64);
  let mime = input.audioMime ? input.audioMime.trim() : null;

  if (path === "chat" && image) {
    warnings.push("快路徑不附圖，已移除圖片");
    image = null;
  }
  if ((path === "look" || path === "auto") && !image) return { ok: false, error: "看圖路徑需要一張畫面，請先開啟後鏡頭" };
  if (image) {
    if (!/^[A-Za-z0-9+/=\s]+$/.test(image)) return { ok: false, error: "圖片不是有效的 base64" };
    if (base64Bytes(image) > LIMITS.imageMaxBytes) return { ok: false, error: "圖片超過 2 MiB 上限" };
  }
  if (audio) {
    if (!/^[A-Za-z0-9+/=\s]+$/.test(audio)) return { ok: false, error: "錄音不是有效的 base64" };
    if (!isAllowedAudioMime(mime)) return { ok: false, error: "不支援的錄音格式：" + (mime ?? "未知") };
    if (base64Bytes(audio) > LIMITS.audioMaxBytes) return { ok: false, error: "錄音超過上限，請講短一點（最多 10 秒）" };
  } else {
    mime = null;
  }
  if (path === "chat" && !text && !audio) return { ok: false, error: "沒有聽到內容，請再說一次或打字" };

  const c = characterForServer(input.character);
  return {
    ok: true,
    warnings,
    payload: {
      path,
      trigger: input.trigger ?? defaultTrigger(path),
      text,
      imageBase64: image,
      audioBase64: audio,
      audioMime: mime,
      characterName: c.characterName,
      presetId: c.presetId,
      language: c.language,
      mode,
      persona: cleanPersonaForServer(input.persona),
      ...(input.replyLanguage ? { replyLanguage: input.replyLanguage } : {}),
      ...(input.genre ? { genre: input.genre } : {}),
      browserLanguage:
        typeof input.browserLanguage === "string" && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(input.browserLanguage.trim())
          ? input.browserLanguage.trim().slice(0, 35)
          : "zh-TW",
    },
  };
}
