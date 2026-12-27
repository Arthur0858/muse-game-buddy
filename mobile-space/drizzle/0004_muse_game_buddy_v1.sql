-- 小步陪玩 正式 MVP v1.0.0：在 0003 建立的 buddy_turns 上新增路徑、錄音與角色欄位。
-- 排在 0003_muse_game_buddy.sql 之後，並加入 drizzle journal。
ALTER TABLE buddy_turns ADD COLUMN path TEXT NOT NULL DEFAULT 'chat';
ALTER TABLE buddy_turns ADD COLUMN audio_base64 TEXT;
ALTER TABLE buddy_turns ADD COLUMN audio_mime TEXT;
ALTER TABLE buddy_turns ADD COLUMN audio_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE buddy_turns ADD COLUMN character_name TEXT NOT NULL DEFAULT '小步';
ALTER TABLE buddy_turns ADD COLUMN preset_id TEXT NOT NULL DEFAULT 'gentle';
ALTER TABLE buddy_turns ADD COLUMN heard_audio TEXT;
