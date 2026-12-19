-- Durable idempotency for Owner-paid music generation requests.
-- Apply to the shared Lumi D1 before enabling Owner generation in production.
CREATE TABLE IF NOT EXISTS lumi_owner_generation_requests (
  request_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  engine_id TEXT NOT NULL,
  provider_task_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'submitting'
    CHECK (status IN ('submitting', 'pending', 'unknown', 'failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (account_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_lumi_owner_generation_requests_account
  ON lumi_owner_generation_requests(account_id, created_at);
INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0004_owner_generation_requests');
