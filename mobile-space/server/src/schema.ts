import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** 一次陪聊：手機送來的文字、畫面、錄音，以及 Muse 任務寫回的回覆。（正式 MVP v1.0.0） */
export const buddyTurns = sqliteTable("buddy_turns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // chat：按住聊聊（快路徑）；look：看一下畫面；gate-pause／gate-change：自動陪看；probe：診斷測試；ask：舊版相容
  trigger: text("trigger").notNull(),
  // chat／look／auto
  path: text("path").notNull().default("chat"),
  userText: text("user_text").notNull().default(""),
  // 壓縮 JPEG 的 base64（不含 data: 前綴）；沒有畫面時為 null
  imageBase64: text("image_base64"),
  imageBytes: integer("image_bytes").notNull().default(0),
  // 玩家按鍵錄音的 base64（不含 data: 前綴）與 MIME；沒有錄音時為 null
  audioBase64: text("audio_base64"),
  audioMime: text("audio_mime"),
  audioBytes: integer("audio_bytes").notNull().default(0),
  characterName: text("character_name").notNull().default("小步"),
  presetId: text("preset_id").notNull().default("gentle"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  dispatched: integer("dispatched").notNull().default(0),
  replyText: text("reply_text"),
  // 任務 agent 回報：yes／no／unknown，表示它是否真的看到這張圖
  sawImage: text("saw_image"),
  // 任務 agent 回報：yes／no／unknown，表示它是否真的聽到這段錄音
  heardAudio: text("heard_audio"),
  repliedAt: integer("replied_at", { mode: "timestamp_ms" }),
  error: text("error"),
});
