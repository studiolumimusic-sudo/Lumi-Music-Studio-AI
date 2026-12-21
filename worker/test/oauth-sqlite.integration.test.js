import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  createOAuthAuthorizationCode,
  exchangeOAuthAuthorizationCode
} from "../src/oauth-service.js";
import { createPkceChallenge } from "../src/oauth-security.js";

const here = dirname(fileURLToPath(import.meta.url));
const migration = (name) => readFileSync(
  resolve(here, "../../cloud-worker/migrations", name),
  "utf8"
);

function sqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(migration("0002_lumi_accounts_and_billing.sql"));
  sqlite.exec(migration("0007_lumi_oauth_foundation.sql"));

  return {
    sqlite,
    prepare(sql) {
      let values = [];
      return {
        sql,
        get values() { return values; },
        bind(...args) { values = args; return this; },
        async first() {
          return sqlite.prepare(sql).get(...values) ?? null;
        },
        async all() {
          const rows = sqlite.prepare(sql).all(...values);
          return { results: rows };
        },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return { meta: { changes: Number(result.changes) } };
        }
      };
    },
    async batch(statements) {
      // Mirrors D1 batch's all-or-nothing transaction semantics.
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((statement) => {
          const result = sqlite.prepare(statement.sql).run(...statement.values);
          return { meta: { changes: Number(result.changes) } };
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    close() { sqlite.close(); }
  };
}

function seedClient(db) {
  db.sqlite.prepare(
    "INSERT INTO lumi_oauth_clients (client_id, client_name, redirect_uris_json, allowed_scopes_json, is_confidential, status) VALUES (?, ?, ?, ?, 0, 'active')"
  ).run(
    "client_lumi_studio_2026",
    "Lumi Studio",
    JSON.stringify(["https://studio.example.com/oauth/callback"]),
    JSON.stringify(["profile:read", "music:generate"])
  );
}

test("SQLite integration: concurrent authorization-code exchanges create exactly one token set", async () => {
  const db = sqliteD1();
  try {
    seedClient(db);
    const verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ012";
    const challenge = await createPkceChallenge(verifier);
    const issued = await createOAuthAuthorizationCode(db, {
      accountId: "lumi-owner-v1",
      clientId: "client_lumi_studio_2026",
      redirectUri: "https://studio.example.com/oauth/callback",
      scopes: ["profile:read", "music:generate"],
      codeChallenge: challenge,
      codeChallengeMethod: "S256",
      state: "sqlite_integration_state_2026",
      consentGranted: true,
      now: new Date("2026-12-21T12:00:00.000Z")
    });
    assert.equal(issued.ok, true);

    const exchange = () => exchangeOAuthAuthorizationCode(db, {
      clientId: "client_lumi_studio_2026",
      code: issued.code,
      redirectUri: issued.redirectUri,
      codeVerifier: verifier,
      now: new Date("2026-12-21T12:01:00.000Z")
    });
    const results = await Promise.all([exchange(), exchange()]);
    assert.equal(results.filter(result => result.ok).length, 1);
    assert.equal(results.filter(result => !result.ok).length, 1);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM lumi_oauth_access_tokens").get().n, 1);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM lumi_oauth_refresh_tokens").get().n, 1);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM lumi_oauth_refresh_families").get().n, 1);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM lumi_oauth_grants").get().n, 1);
    assert.ok(db.sqlite.prepare(
      "SELECT consumed_at FROM lumi_oauth_authorization_codes LIMIT 1"
    ).get().consumed_at);
  } finally {
    db.close();
  }
});
