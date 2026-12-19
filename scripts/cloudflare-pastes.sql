-- Apply only to the confirmed pastevoid D1 database. No legacy data is deleted.
-- Text lives once per SHA-256 in private R2, not in these listing rows.
CREATE TABLE IF NOT EXISTS pastes (
  id TEXT PRIMARY KEY,
  title TEXT,
  language TEXT,
  content_hash TEXT NOT NULL,
  edit_key_hash TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  preview TEXT NOT NULL,
  line_count INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS pastes_recent ON pastes(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS pastes_language_recent ON pastes(language, created_at DESC, id DESC);
CREATE TABLE IF NOT EXISTS paste_versions (
  paste_id TEXT NOT NULL REFERENCES pastes(id),
  version INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (paste_id, version)
);
CREATE TRIGGER IF NOT EXISTS paste_created AFTER INSERT ON pastes BEGIN
  INSERT INTO paste_versions VALUES (NEW.id, NEW.version, NEW.content_hash, NEW.size_bytes, NEW.created_at);
END;
CREATE TRIGGER IF NOT EXISTS paste_edited AFTER UPDATE OF version ON pastes BEGIN
  INSERT INTO paste_versions VALUES (NEW.id, NEW.version, NEW.content_hash, NEW.size_bytes,
    strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TABLE IF NOT EXISTS aliases (
  name TEXT PRIMARY KEY,
  target TEXT NOT NULL REFERENCES pastes(id),
  edit_key_hash TEXT NOT NULL
);