CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  hidden_at TEXT
);
CREATE INDEX comments_visible ON comments (created_at DESC, id DESC) WHERE hidden_at IS NULL;
