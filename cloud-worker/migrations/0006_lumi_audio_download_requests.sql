-- Idempotent, account-scoped provider audio download operations.
-- Customer downloads reserve 2 Lumi credits once; provider 202 retries reuse the same request.
CREATE TABLE IF NOT EXISTS lumi_audio_download_requests (
  request_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  engine_id TEXT NOT NULL,
  clip_id TEXT NOT NULL,
  formats_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitting'
    CHECK (status IN ('submitting', 'pending', 'completed', 'unknown', 'failed')),
  response_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (account_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_lumi_audio_download_requests_account
  ON lumi_audio_download_requests(account_id, created_at);
INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0006_lumi_audio_download_requests');
