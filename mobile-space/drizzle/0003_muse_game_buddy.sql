CREATE TABLE buddy_turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger TEXT NOT NULL,
  user_text TEXT NOT NULL DEFAULT '',
  image_base64 TEXT,
  image_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  dispatched INTEGER NOT NULL DEFAULT 0,
  reply_text TEXT,
  saw_image TEXT,
  replied_at INTEGER,
  error TEXT
);
