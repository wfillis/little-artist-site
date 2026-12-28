ALTER TABLE comments ADD COLUMN notified_at TEXT;
-- Comments from before alerts existed do not need one.
UPDATE comments SET notified_at = created_at;
CREATE INDEX comments_unnotified ON comments (created_at) WHERE notified_at IS NULL;
