// 小步陪玩：手機版 v1.2.0 電玩＋生活多場景陪伴版伺服器動作（保留 v1.1.0 多語音）。
//
// 頁面呼叫 sendBuddyTurn，把文字、壓縮 JPEG（base64）與按鍵錄音（base64）存進 buddy_turns，
// 再用 ctx.agent.spawnTask 請 Muse 的任務 agent 回覆。
// 任務 agent 用 getBuddyFrame 取回圖片、用 getBuddyAudio 取回錄音，用 saveBuddyReply 寫回覆。
// 頁面每 1 秒輪詢 getBuddyTurn。
// 任務 agent 呼叫的動作（saveBuddyReply）不可呼叫 ctx.invalidateQueries()，否則頁面會重載。
//
// 路徑：
// - chat「按住聊聊」快路徑：不附圖。就算頁面帶了圖也會拿掉。
// - look「看一下畫面」：必須附圖。
// - auto：自動陪看閘門送圖，必須附圖。
import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { buddyPrompt, normalizeMode } from "./prompt";
import { AVATAR_MOODS, generateCharacterAvatar } from "./avatar-gen";

// 2 MiB 的檔案轉成 base64 約 2.8 MB 字元
const MAX_IMAGE_BASE64_CHARS = 2_900_000;
// 10 秒壓縮錄音上限 1.5 MiB，base64 約 2.1 MB 字元
const MAX_AUDIO_BASE64_CHARS = 2_200_000;
const AUDIO_MIME_ALLOW = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac", "audio/3gpp"];

const turnSchema = z.object({
  id: z.number(),
  trigger: z.string(),
  path: z.string(),
  userText: z.string(),
  hasImage: z.boolean(),
  imageBytes: z.number(),
  hasAudio: z.boolean(),
  audioMime: z.string().nullable(),
  audioBytes: z.number(),
  characterName: z.string(),
  presetId: z.string(),
  createdAt: z.string(),
  dispatched: z.boolean(),
  replyText: z.string().nullable(),
  sawImage: z.string().nullable(),
  heardAudio: z.string().nullable(),
  repliedAt: z.string().nullable(),
  error: z.string().nullable(),
});

type Row = typeof schema.buddyTurns.$inferSelect;

function toTurn(row: Row) {
  return {
    id: row.id,
    trigger: row.trigger,
    path: row.path,
    userText: row.userText,
    hasImage: !!row.imageBase64,
    imageBytes: row.imageBytes,
    hasAudio: !!row.audioBase64,
    audioMime: row.audioMime,
    audioBytes: row.audioBytes,
    characterName: row.characterName,
    presetId: row.presetId,
    createdAt: row.createdAt.toISOString(),
    dispatched: row.dispatched === 1,
    replyText: row.replyText,
    sawImage: row.sawImage,
    heardAudio: row.heardAudio,
    repliedAt: row.repliedAt ? row.repliedAt.toISOString() : null,
    error: row.error,
  };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.name + ": " + e.message : String(e);
}

function stripPrefix(s: string | null | undefined): string | null {
  if (!s) return null;
  const out = s.replace(/^data:[^,]*,/, "").trim();
  return out.length ? out : null;
}

function base64Bytes(s: string | null): number {
  if (!s) return 0;
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((s.length * 3) / 4) - pad);
}

function audioMimeAllowed(mime: string | null): boolean {
  if (!mime) return false;
  return AUDIO_MIME_ALLOW.includes(mime.split(";")[0]?.trim().toLowerCase() ?? "");
}

function pathOf(trigger: string, path: string | undefined): "chat" | "look" | "auto" {
  if (path === "chat" || path === "look" || path === "auto") return path;
  if (trigger === "look" || trigger === "probe") return "look";
  if (trigger === "gate-pause" || trigger === "gate-change") return "auto";
  return "chat";
}

export const Actions = {
  ping: defineAction({
    description: "確認 Space 伺服器動作可以呼叫，回傳伺服器時間。",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), serverTime: z.string(), version: z.string() }),
    async handler() {
      return { ok: true, serverTime: new Date().toISOString(), version: "2.1.0" };
    },
  }),

  sendBuddyTurn: defineAction({
    description:
      "手機頁面送來一次陪聊：path 為 chat（按住聊聊，不附圖）、look（看一下畫面，附圖）或 auto（自動陪看，附圖）；可帶文字 text、圖片 imageBase64、錄音 audioBase64 與 audioMime，以及角色名字 characterName、個性 presetId、語言模式 language（auto、zh-TW、zh-CN、en、ja、ko）與瀏覽器語系 browserLanguage。language 與 browserLanguage 只用來組任務提示詞。v1.2.0 另接受場景模式 mode（gaming、daily、life_assist）；沒帶或值不認得時視為 gaming，同樣只用於組提示詞，不新增資料庫欄位。daily 與 life_assist 不接受自動陪看的 auto 路徑。",
    request: z.object({
      trigger: z.enum(["chat", "look", "ask", "gate-pause", "gate-change", "probe"]),
      path: z.enum(["chat", "look", "auto"]).optional(),
      text: z.string().trim().max(500).default(""),
      imageBase64: z.string().max(MAX_IMAGE_BASE64_CHARS).nullable().default(null),
      audioBase64: z.string().max(MAX_AUDIO_BASE64_CHARS).nullable().default(null),
      audioMime: z.string().max(100).nullable().default(null),
      characterName: z.string().trim().max(20).default("小步"),
      presetId: z.enum(["hotblood", "gentle", "snark", "calm"]).default("gentle"),
      language: z.enum(["auto", "zh-TW", "zh-CN", "en", "ja", "ko"]).default("auto"),
      browserLanguage: z.string().trim().max(35).default("zh-TW"),
      // 不用 enum，舊頁面沒帶或帶了未知值時由 normalizeMode 退回 gaming，不會讓請求失敗
      mode: z.string().trim().max(20).nullable().optional(),
      // v1.4.0：目前角色卡的自訂 persona（性格／口吻），只用來組任務提示詞；沒帶或空白時沿用個性預設
      persona: z.string().max(2000).nullable().optional(),
      // v2.0.0：選填介面解析後的回覆語言（向後相容：沒帶時沿用 language / browserLanguage）
      replyLanguage: z.enum(["auto", "zh-TW", "zh-CN", "en", "ja", "ko"]).nullable().optional(),
      // v2.0.0：選填遊戲類型節奏（soulslike / rpg / shooter / puzzle / gacha）
      genre: z.string().trim().max(24).nullable().optional(),
    }),
    response: z.object({ turn: turnSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const path = pathOf(args.trigger, args.path);
      const mode = normalizeMode(args.mode);
      if (path === "auto" && mode !== "gaming") throw new Error("這個場景不會自動插話");
      let image = stripPrefix(args.imageBase64);
      const audio = stripPrefix(args.audioBase64);
      if (path === "chat") image = null; // 快路徑不附圖
      if ((path === "look" || path === "auto") && !image) throw new Error("看圖路徑需要一張畫面");
      if (audio && !audioMimeAllowed(args.audioMime)) throw new Error("不支援的錄音格式");
      if (path === "chat" && !args.text && !audio) throw new Error("沒有文字也沒有錄音");
      const [row] = await db
        .insert(schema.buddyTurns)
        .values({
          trigger: args.trigger,
          path,
          userText: args.text,
          imageBase64: image,
          imageBytes: base64Bytes(image),
          audioBase64: audio,
          audioMime: audio ? args.audioMime : null,
          audioBytes: base64Bytes(audio),
          characterName: args.characterName || "小步",
          presetId: args.presetId,
          createdAt: new Date(),
        })
        .returning();
      if (!row) throw new Error("這次的內容沒有存起來");
      let dispatched = false;
      let error: string | null = null;
      try {
        const prompt = buddyPrompt({
          turnId: row.id,
          trigger: args.trigger,
          path,
          userText: args.text,
          hasImage: !!image,
          hasAudio: !!audio,
          audioMime: audio ? args.audioMime : null,
          characterName: row.characterName,
          presetId: row.presetId,
          language: args.replyLanguage ?? args.language,
          browserLanguage: args.browserLanguage,
          mode,
          persona: args.persona ?? null,
          genre: args.genre ?? null,
          memorySummary: args.memorySummary ?? null,
        });
        const result = await ctx.agent.spawnTask(prompt, { expectsAction: "saveBuddyReply", allowParallel: true });
        dispatched = result.ok;
        if (!result.ok) error = "Muse 沒有接下這個任務";
      } catch (e) {
        error = errorText(e);
      }
      const [updated] = await db
        .update(schema.buddyTurns)
        .set({ dispatched: dispatched ? 1 : 0, error })
        .where(eq(schema.buddyTurns.id, row.id))
        .returning();
      return { turn: toTurn(updated ?? row) };
    },
  }),

  generate_character_avatar: defineAction({
    description:
      "v1.4.0：用 Muse Space 原生生圖畫一張角色主圖，直接寫進這個 Space 的 blobs，回傳同源 blobUrl。不使用 spawnTask、不寫 shared/、不需要重建 Space。請求 { cardId, name, stylePrompt, mood }，mood 預設 neutral。v2.0.1 表情差分另可帶 referenceImageUrl（同源 blobs 主圖）、referenceImageDataUrl（本機主圖壓縮 JPEG）、lockCharacterIdentity、lockPrompt、visualPrompt：有參考圖時優先用原生參考圖編輯／圖生圖鎖定原角色，否則用視覺模型抽出固定角色規格書並依 cardId＋參考圖快取。成功回 { ok: true, cardId, mood, blobUrl, durationMs, blobKey, contentType, bytes }；失敗回 { ok: false, cardId, mood, error, durationMs }。",
    request: z.object({
      cardId: z.string().trim().min(1).max(64),
      name: z.string().trim().max(40).default("小步"),
      stylePrompt: z.string().trim().max(600).default(""),
      mood: z.enum(AVATAR_MOODS).default("neutral"),
      // v2.0.1：表情差分鎖定原角色
      referenceImageUrl: z.string().trim().max(2048).optional(),
      referenceImageDataUrl: z.string().max(3_000_000).optional(),
      lockCharacterIdentity: z.boolean().optional(),
      lockPrompt: z.string().max(2000).optional(),
      visualPrompt: z.string().trim().max(600).optional(),
      forceRefreshSpec: z.boolean().optional(),
    }),
    response: z.object({
      ok: z.boolean(),
      cardId: z.string(),
      mood: z.string(),
      blobUrl: z.string().optional(),
      durationMs: z.number(),
      blobKey: z.string().optional(),
      contentType: z.string().optional(),
      bytes: z.number().optional(),
      identityLock: z.string().optional(),
      error: z.string().optional(),
    }),
    async handler(ctx, args) {
      return generateCharacterAvatar(ctx as unknown as Record<string, unknown>, args);
    },
  }),

  getBuddyFrame: defineAction({
    description: "Muse 的任務 agent 用這個動作取回某一次送來的畫面（JPEG base64）。",
    request: z.object({ turnId: z.number().int() }),
    response: z.object({ found: z.boolean(), mimeType: z.string(), imageBase64: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.buddyTurns).where(eq(schema.buddyTurns.id, args.turnId)).limit(1);
      if (!row || !row.imageBase64) return { found: false, mimeType: "image/jpeg", imageBase64: "" };
      return { found: true, mimeType: "image/jpeg", imageBase64: row.imageBase64 };
    },
  }),

  getBuddyAudio: defineAction({
    description: "Muse 的任務 agent 用這個動作取回某一次玩家的按鍵錄音（base64 與 MIME）。沒有錄音時 found 為 false。",
    request: z.object({ turnId: z.number().int() }),
    response: z.object({ found: z.boolean(), audioMime: z.string(), audioBase64: z.string(), audioBytes: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.buddyTurns).where(eq(schema.buddyTurns.id, args.turnId)).limit(1);
      if (!row || !row.audioBase64) return { found: false, audioMime: "", audioBase64: "", audioBytes: 0 };
      return { found: true, audioMime: row.audioMime ?? "audio/webm", audioBase64: row.audioBase64, audioBytes: row.audioBytes };
    },
  }),

  saveBuddyReply: defineAction({
    description: "Muse 的任務 agent 用這個動作寫回陪聊回覆，並回報是否看到畫面、是否聽到錄音。",
    request: z.object({
      turnId: z.number().int(),
      text: z.string().trim().min(1).max(600),
      sawImage: z.enum(["yes", "no", "unknown"]).default("unknown"),
      heardAudio: z.enum(["yes", "no", "unknown"]).default("unknown"),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.buddyTurns)
        .set({ replyText: args.text, sawImage: args.sawImage, heardAudio: args.heardAudio, repliedAt: new Date(), error: null })
        .where(eq(schema.buddyTurns.id, args.turnId));
      return { ok: true };
    },
  }),

  getBuddyTurn: defineAction({
    description: "頁面等待回覆時輪詢這一次的狀態。",
    request: z.object({ turnId: z.number().int() }),
    response: z.object({ turn: turnSchema.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.buddyTurns).where(eq(schema.buddyTurns.id, args.turnId)).limit(1);
      return { turn: row ? toTurn(row) : null };
    },
  }),
} satisfies ActionsModule;
