-- Multi-account foundation for Lumi.
-- This migration is additive: existing library rows and the legacy owner login remain intact.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS lumi_plans (
  plan_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  monthly_credits INTEGER NOT NULL DEFAULT 0 CHECK (monthly_credits >= 0),
  owner_unlimited INTEGER NOT NULL DEFAULT 0 CHECK (owner_unlimited IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('active', 'draft', 'retired')),
  price_minor INTEGER CHECK (price_minor IS NULL OR price_minor >= 0),
  currency TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO lumi_plans
  (plan_id, display_name, monthly_credits, owner_unlimited, status, price_minor, currency)
VALUES
  ('owner', 'Owner', 0, 1, 'active', NULL, NULL),
  ('free', 'Free', 0, 0, 'active', NULL, NULL),
  ('creator', 'Creator', 0, 0, 'draft', NULL, NULL),
  ('studio', 'Studio', 0, 0, 'draft', NULL, NULL);

CREATE TABLE IF NOT EXISTS lumi_accounts (
  account_id TEXT PRIMARY KEY,
  email_normalized TEXT UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('owner', 'customer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  plan_id TEXT NOT NULL DEFAULT 'free' REFERENCES lumi_plans(plan_id),
  password_hash TEXT,
  password_salt TEXT,
  password_iterations INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (password_hash IS NULL AND password_salt IS NULL AND password_iterations IS NULL)
    OR
    (password_hash IS NOT NULL AND password_salt IS NOT NULL AND password_iterations IS NOT NULL)
  ),
  CHECK (role <> 'owner' OR plan_id = 'owner')
);

INSERT OR IGNORE INTO lumi_accounts
  (account_id, email_normalized, display_name, role, status, plan_id)
VALUES
  ('lumi-owner-v1', NULL, 'Lumi Owner', 'owner', 'active', 'owner');

CREATE TABLE IF NOT EXISTS lumi_account_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_lumi_account_sessions_account
  ON lumi_account_sessions(account_id, expires_at);

CREATE TABLE IF NOT EXISTS lumi_account_invites (
  token_hash TEXT PRIMARY KEY,
  created_by TEXT NOT NULL REFERENCES lumi_accounts(account_id),
  invited_email TEXT NOT NULL,
  plan_id TEXT NOT NULL DEFAULT 'free' REFERENCES lumi_plans(plan_id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  used_at TEXT,
  used_by TEXT REFERENCES lumi_accounts(account_id),
  CHECK (invited_email IS NULL OR length(invited_email) <= 254)
);

CREATE INDEX IF NOT EXISTS idx_lumi_account_invites_expiry
  ON lumi_account_invites(expires_at, used_at);

CREATE TABLE IF NOT EXISTS lumi_credit_ledger (
  entry_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id),
  delta INTEGER NOT NULL CHECK (delta <> 0),
  reason TEXT NOT NULL CHECK (reason IN ('grant', 'generation', 'refund', 'adjustment', 'subscription')),
  reference_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_lumi_credit_ledger_account
  ON lumi_credit_ledger(account_id, created_at);

CREATE TABLE IF NOT EXISTS lumi_account_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id),
  plan_id TEXT NOT NULL REFERENCES lumi_plans(plan_id),
  provider TEXT NOT NULL,
  provider_subscription_id TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'past_due', 'cancelled', 'expired')),
  current_period_start TEXT,
  current_period_end TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS lumi_billing_events (
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored', 'failed')),
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at TEXT,
  PRIMARY KEY (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS lumi_generation_charges (
  charge_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES lumi_accounts(account_id),
  idempotency_key TEXT NOT NULL UNIQUE,
  engine_id TEXT NOT NULL,
  task_id TEXT UNIQUE,
  credits INTEGER NOT NULL CHECK (credits > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'pending', 'succeeded', 'refunded')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_lumi_generation_charges_account
  ON lumi_generation_charges(account_id, created_at);

CREATE TABLE IF NOT EXISTS lumi_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO lumi_schema_migrations (version)
VALUES ('0002_lumi_accounts_and_billing');
