CREATE TABLE IF NOT EXISTS letters (
  id TEXT PRIMARY KEY,        -- made by the device, so a resend never makes a second copy
  paper TEXT NOT NULL,        -- weekday (The 3:08) or weekend (The 3:08 Weekend)
  edition TEXT,               -- the issue it was written from, YYYY-MM-DD
  written TEXT,               -- when it was written on the device
  received TEXT NOT NULL,     -- when it arrived here
  fields TEXT NOT NULL,       -- JSON list of [form label, answer]
  handled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS letters_open ON letters (paper, handled);
