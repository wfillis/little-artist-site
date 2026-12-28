CREATE TABLE subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  confirm_sent_at TEXT,
  confirmed_at TEXT
);
CREATE TABLE pictures (
  file TEXT PRIMARY KEY,
  first_seen_at TEXT NOT NULL,
  digest_id TEXT
);
-- Pictures already on the site before sign-up opened are never announced.
INSERT INTO pictures (file, first_seen_at, digest_id) VALUES
  ('picture-01.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'), ('picture-02.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'),
  ('picture-03.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'), ('picture-04.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'),
  ('picture-05.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'), ('picture-06.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'),
  ('picture-07.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'), ('picture-08.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'),
  ('picture-09.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'), ('picture-10.jpg', '2026-12-28T00:00:00.000Z', 'before-signup'),
  ('picture-11.jpg', '2026-12-28T00:00:00.000Z', 'before-signup');
CREATE TABLE digests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, picture_count INTEGER NOT NULL);
CREATE TABLE deliveries (
  digest_id TEXT NOT NULL REFERENCES digests (id),
  subscriber_id TEXT NOT NULL REFERENCES subscribers (id) ON DELETE CASCADE,
  sent_at TEXT,
  outcome TEXT,
  PRIMARY KEY (digest_id, subscriber_id)
);
CREATE INDEX deliveries_pending ON deliveries (digest_id) WHERE sent_at IS NULL;
