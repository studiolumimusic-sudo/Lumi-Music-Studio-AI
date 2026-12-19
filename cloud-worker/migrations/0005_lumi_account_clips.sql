-- Track generated clip ownership so customer processing cannot target another account's audio.
CREATE TABLE IF NOT EXISTS lumi_account_clips (
  clip_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  source_task_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_lumi_account_clips_account
  ON lumi_account_clips(account_id, created_at);
INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0005_lumi_account_clips');
