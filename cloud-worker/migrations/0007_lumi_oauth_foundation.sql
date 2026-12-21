-- OAuth integration foundation. Additive only; not applied to remote D1.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS lumi_oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL CHECK (length(client_name) BETWEEN 2 AND 100),
  client_secret_hash TEXT,
  redirect_uris_json TEXT NOT NULL,
  allowed_scopes_json TEXT NOT NULL,
  is_confidential INTEGER NOT NULL DEFAULT 1 CHECK (is_confidential IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS lumi_oauth_authorization_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES lumi_oauth_clients(client_id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  scopes_json TEXT NOT NULL,
  state_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  consumed_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_lumi_oauth_codes_expiry ON lumi_oauth_authorization_codes(expires_at, consumed_at);

CREATE TABLE IF NOT EXISTS lumi_oauth_access_tokens (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES lumi_oauth_clients(client_id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  scopes_json TEXT NOT NULL,
  family_id TEXT REFERENCES lumi_oauth_refresh_families(family_id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_lumi_oauth_access_account ON lumi_oauth_access_tokens(account_id, client_id, expires_at);

CREATE TABLE IF NOT EXISTS lumi_oauth_refresh_families (
  family_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES lumi_oauth_clients(client_id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  scopes_json TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS lumi_oauth_refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES lumi_oauth_refresh_families(family_id) ON DELETE CASCADE,
  used_at TEXT,
  consumed_by TEXT,
  revoked_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_lumi_oauth_refresh_family ON lumi_oauth_refresh_tokens(family_id, expires_at);

CREATE TABLE IF NOT EXISTS lumi_oauth_grants (
  grant_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES lumi_oauth_clients(client_id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  scopes_json TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (client_id, account_id)
);

INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0007_lumi_oauth_foundation');
