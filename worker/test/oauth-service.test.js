import test from "node:test";
import assert from "node:assert/strict";
import { createOAuthAuthorizationCode } from "../src/oauth-service.js";

function fakeD1() {
  const calls = [];
  const db = {
    calls,
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          calls.push({ type: "first", sql, args: this.args });
          if (sql.includes("FROM lumi_oauth_clients")) {
            return {
              client_id: "client_1234567890123456",
              client_name: "Lumi Studio",
              client_secret_hash: null,
              redirect_uris_json: JSON.stringify(["https://studio.example.com/oauth/callback"]),
              allowed_scopes_json: JSON.stringify(["profile:read", "music:generate"]),
              is_confidential: 0,
              status: "active"
            };
          }
          if (sql.includes("FROM lumi_accounts")) return { account_id: "customer-1" };
          return null;
        },
        async run() {
          calls.push({ type: "run", sql, args: this.args });
          return { meta: { changes: 1 } };
        }
      };
    }
  };
  return db;
}

test("authorization code issuance requires an explicit consent decision", async () => {
  const db = fakeD1();
  const result = await createOAuthAuthorizationCode(db, {
    accountId: "customer-1",
    clientId: "client_1234567890123456",
    redirectUri: "https://studio.example.com/oauth/callback",
    scopes: ["profile:read"],
    codeChallenge: "a".repeat(43),
    codeChallengeMethod: "S256",
    state: "state_value_1234567890",
    consentGranted: false
  });
  assert.deepEqual(result, { ok: false, error: "invalid_request" });
  assert.equal(db.calls.length, 0);
});

test("authorization code is opaque, short-lived, and stores only hashes", async () => {
  const db = fakeD1();
  const result = await createOAuthAuthorizationCode(db, {
    accountId: "customer-1",
    clientId: "client_1234567890123456",
    redirectUri: "https://studio.example.com/oauth/callback",
    scopes: ["profile:read", "music:generate"],
    codeChallenge: "a".repeat(43),
    codeChallengeMethod: "S256",
    state: "state_value_1234567890",
    consentGranted: true,
    now: new Date("2026-12-20T12:00:00.000Z")
  });
  assert.equal(result.ok, true);
  assert.match(result.code, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(result.redirectUri, "https://studio.example.com/oauth/callback");
  assert.equal(result.expiresIn, 300);
  const insert = db.calls.find(call => call.type === "run");
  assert.ok(insert);
  assert.notEqual(insert.args[0], result.code);
  assert.equal(insert.args[1], "client_1234567890123456");
  assert.equal(insert.args[2], "customer-1");
  assert.equal(insert.args[6], JSON.stringify(["music:generate", "profile:read"]));
  assert.match(insert.args[0], /^[a-f0-9]{64}$/);
  assert.match(insert.args[7], /^[a-f0-9]{64}$/);
  assert.equal(insert.args[8], "2026-12-20T12:05:00.000Z");
});

test("authorization rejects unregistered redirect URI and scope escalation", async () => {
  const db = fakeD1();
  const base = {
    accountId: "customer-1",
    clientId: "client_1234567890123456",
    scopes: ["profile:read"],
    codeChallenge: "a".repeat(43),
    codeChallengeMethod: "S256",
    state: "state_value_1234567890",
    consentGranted: true
  };
  const badRedirect = await createOAuthAuthorizationCode(db, {
    ...base, redirectUri: "https://studio.example.com.evil.test/callback"
  });
  assert.deepEqual(badRedirect, { ok: false, error: "invalid_redirect_uri" });
  const escalated = await createOAuthAuthorizationCode(db, {
    ...base,
    redirectUri: "https://studio.example.com/oauth/callback",
    scopes: ["admin:all"]
  });
  assert.deepEqual(escalated, { ok: false, error: "invalid_scope" });
  assert.equal(db.calls.filter(call => call.type === "run").length, 0);
});
