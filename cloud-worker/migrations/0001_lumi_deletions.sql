CREATE TABLE IF NOT EXISTS lumi_deletions (
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('project','idea')),
  record_id TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, kind, record_id)
);
