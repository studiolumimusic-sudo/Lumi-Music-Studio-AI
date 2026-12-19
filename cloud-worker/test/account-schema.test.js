import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../migrations/0002_lumi_accounts_and_billing.sql", import.meta.url),
  "utf8"
);

test("account migration preserves the stable owner identity", () => {
  assert.match(migration, /'lumi-owner-v1', NULL, 'Lumi Owner', 'owner', 'active', 'owner'/);
  assert.match(migration, /CHECK \(role IN \('owner', 'customer'\)\)/);
  assert.match(migration, /CHECK \(role <> 'owner' OR plan_id = 'owner'\)/);
});

test("customer credentials are stored as salted password hashes, not plaintext", () => {
  assert.match(migration, /password_hash TEXT/);
  assert.match(migration, /password_salt TEXT/);
  assert.match(migration, /password_iterations INTEGER/);
  assert.match(migration, /CHECK \([\s\S]*password_hash IS NULL[\s\S]*password_hash IS NOT NULL[\s\S]*\)/);
  assert.doesNotMatch(migration, /password_plaintext|password TEXT/i);
});

test("sessions and invitation tokens are stored by hash and can be revoked or expire", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_account_sessions/);
  assert.match(migration, /token_hash TEXT PRIMARY KEY/);
  assert.match(migration, /expires_at TEXT NOT NULL/);
  assert.match(migration, /revoked_at TEXT/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_account_invites/);
});

test("credit ledger is account-scoped and idempotent; paid plans remain drafts", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_credit_ledger/);
  assert.match(migration, /idempotency_key TEXT NOT NULL UNIQUE/);
  assert.match(migration, /'creator', 'Creator', 0, 0, 'draft'/);
  assert.match(migration, /'studio', 'Studio', 0, 0, 'draft'/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_billing_events/);
});

test("customer generation reservations are account-scoped and support idempotent refunds", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_generation_charges/);
  assert.match(migration, /idempotency_key TEXT NOT NULL UNIQUE/);
  assert.match(migration, /task_id TEXT UNIQUE/);
  assert.match(migration, /CHECK \(status IN \('reserved', 'pending', 'succeeded', 'refunded'\)\)/);
});

test("account schema version is recorded for guarded activation", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_schema_migrations/);
  assert.match(migration, /'0002_lumi_accounts_and_billing'/);
  assert.match(migration, /invited_email TEXT NOT NULL/);
});

test("account schema records its applied version for guarded activation", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS lumi_schema_migrations/);
  assert.match(migration, /VALUES \('0002_lumi_accounts_and_billing'\)/);
});

const ownerSessionMigration = await readFile(
  new URL("../migrations/0003_owner_session_auth_version.sql", import.meta.url),
  "utf8"
);

test("Owner sessions carry a version that can invalidate all sessions after password rotation", () => {
  assert.match(ownerSessionMigration, /ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 1/);
  assert.match(ownerSessionMigration, /'0003_owner_session_auth_version'/);
});

const clipOwnershipMigration = await readFile(
  new URL("../migrations/0005_lumi_account_clips.sql", import.meta.url),
  "utf8"
);

test("generated audio clip ownership is isolated by customer account", () => {
  assert.match(clipOwnershipMigration, /CREATE TABLE IF NOT EXISTS lumi_account_clips/);
  assert.match(clipOwnershipMigration, /clip_id TEXT PRIMARY KEY/);
  assert.match(clipOwnershipMigration, /account_id TEXT NOT NULL REFERENCES lumi_accounts\(account_id\) ON DELETE CASCADE/);
  assert.match(clipOwnershipMigration, /source_task_id TEXT NOT NULL/);
  assert.match(clipOwnershipMigration, /'0005_lumi_account_clips'/);
});
