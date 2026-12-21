import test from "node:test";
import assert from "node:assert/strict";
import {
  createOAuthAuthorizationCode, exchangeOAuthAuthorizationCode,
  rotateOAuthRefreshToken, resolveOAuthAccessToken
} from "../src/oauth-service.js";
import { createOAuthSecret, hashOAuthSecret, createPkceChallenge } from "../src/oauth-security.js";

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
  assert.equal(insert.args[5], JSON.stringify(["music:generate", "profile:read"]));
  assert.match(insert.args[0], /^[a-f0-9]{64}$/);
  assert.match(insert.args[6], /^[a-f0-9]{64}$/);
  assert.equal(insert.args[7], "2026-12-20T12:05:00.000Z");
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

function tokenClient() {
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

test("authorization-code exchange only returns tokens when the one-time consume wins", async () => {
  const verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ012";
  const challenge = await createPkceChallenge(verifier);
  const code = createOAuthSecret();
  const codeHash = await hashOAuthSecret(code);
  const batchSql = [];
  const db = {
    prepare(sql) {
      return {
        sql, args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          if (sql.includes("FROM lumi_oauth_clients")) return tokenClient();
          if (sql.includes("FROM lumi_oauth_authorization_codes")) {
            return {
              code_hash:codeHash, account_id:"customer-1",
              client_id:"client_1234567890123456",
              redirect_uri:"https://studio.example.com/oauth/callback",
              code_challenge:challenge, code_challenge_method:"S256",
              scopes_json:JSON.stringify(["profile:read"]),
              expires_at:"2026-12-21T13:00:00.000Z", account_status:"active"
            };
          }
          return null;
        }
      };
    },
    async batch(statements) {
      batchSql.push(...statements.map(statement => statement.sql));
      return statements.map(() => ({meta:{changes:1}}));
    }
  };
  const result = await exchangeOAuthAuthorizationCode(db, {
    clientId:"client_1234567890123456",
    code,
    redirectUri:"https://studio.example.com/oauth/callback",
    codeVerifier:verifier,
    now:new Date("2026-12-21T12:00:00.000Z")
  });
  assert.equal(result.ok,true);
  assert.match(result.accessToken,/^[A-Za-z0-9_-]{43}$/);
  assert.match(result.refreshToken,/^[A-Za-z0-9_-]{43}$/);
  assert.ok(batchSql[0].includes("consumed_at IS NULL"));
  assert.ok(batchSql[1].includes("consumed_by = ?"));
  assert.ok(batchSql[2].includes("consumed_by = ?"));
  assert.ok(batchSql[3].includes("FROM lumi_oauth_refresh_families"));
});

test("losing authorization-code race returns no access or refresh token", async () => {
  const verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ012";
  const challenge = await createPkceChallenge(verifier);
  const code = createOAuthSecret();
  const codeHash = await hashOAuthSecret(code);
  const db = {
    prepare(sql) {
      return {
        sql, bind() { return this; },
        async first() {
          if (sql.includes("FROM lumi_oauth_clients")) return tokenClient();
          if (sql.includes("FROM lumi_oauth_authorization_codes")) {
            return {
              code_hash:codeHash, account_id:"customer-1",
              client_id:"client_1234567890123456",
              redirect_uri:"https://studio.example.com/oauth/callback",
              code_challenge:challenge, code_challenge_method:"S256",
              scopes_json:JSON.stringify(["profile:read"]),
              expires_at:"2026-12-21T13:00:00.000Z", account_status:"active"
            };
          }
          return null;
        }
      };
    },
    async batch(statements) {
      return statements.map((_, index) => ({meta:{changes:index === 0 ? 0 : 0}}));
    }
  };
  const result = await exchangeOAuthAuthorizationCode(db, {
    clientId:"client_1234567890123456",
    code,
    redirectUri:"https://studio.example.com/oauth/callback",
    codeVerifier:verifier,
    now:new Date("2026-12-21T12:00:00.000Z")
  });
  assert.deepEqual(result,{ok:false,error:"invalid_grant"});
});

test("refresh rotation conditions replacement token on successful one-time consumption", async () => {
  const refreshToken = createOAuthSecret();
  const refreshHash = await hashOAuthSecret(refreshToken);
  const batches = [];
  const db = {
    prepare(sql) {
      return {
        sql, bind() { return this; },
        async first() {
          if (sql.includes("FROM lumi_oauth_clients")) return tokenClient();
          if (sql.includes("FROM lumi_oauth_refresh_tokens t")) {
            return {
              token_hash:refreshHash, used_at:null, revoked_at:null,
              token_expires_at:"2027-01-20T12:00:00.000Z",
              family_id:"family-1", account_id:"customer-1",
              scopes_json:JSON.stringify(["profile:read"]),
              family_expires_at:"2027-01-20T12:00:00.000Z",
              family_revoked_at:null, grant_id:"grant-1", grant_scopes_json:JSON.stringify(["profile:read"]),
              grant_revoked_at:null, account_status:"active"
            };
          }
          return null;
        }
      };
    },
    async batch(statements) {
      batches.push(statements.map(statement => statement.sql));
      return statements.map(() => ({meta:{changes:1}}));
    }
  };
  const result = await rotateOAuthRefreshToken(db,{
    clientId:"client_1234567890123456",
    refreshToken,
    now:new Date("2026-12-21T12:00:00.000Z")
  });
  assert.equal(result.ok,true);
  assert.match(result.accessToken,/^[A-Za-z0-9_-]{43}$/);
  assert.match(result.refreshToken,/^[A-Za-z0-9_-]{43}$/);
  assert.ok(batches[0][0].includes("used_at IS NULL"));
  assert.ok(batches[0][2].includes("old.consumed_by = ?"));
});

test("refresh-token reuse revokes the whole family", async () => {
  const refreshToken = createOAuthSecret();
  const refreshHash = await hashOAuthSecret(refreshToken);
  const batchSql = [];
  const db = {
    prepare(sql) {
      return {
        sql, bind() { return this; },
        async first() {
          if (sql.includes("FROM lumi_oauth_clients")) return tokenClient();
          if (sql.includes("FROM lumi_oauth_refresh_tokens t")) {
            return {
              token_hash:refreshHash, used_at:"2026-12-21T11:59:00.000Z",
              revoked_at:null, token_expires_at:"2027-01-20T12:00:00.000Z",
              family_id:"family-1", account_id:"customer-1",
              scopes_json:JSON.stringify(["profile:read"]),
              family_expires_at:"2027-01-20T12:00:00.000Z",
              family_revoked_at:null, grant_id:"grant-1", grant_scopes_json:JSON.stringify(["profile:read"]),
              grant_revoked_at:null, account_status:"active"
            };
          }
          return null;
        }
      };
    },
    async batch(statements) {
      batchSql.push(...statements.map(statement => statement.sql));
      return statements.map(() => ({meta:{changes:1}}));
    }
  };
  const result = await rotateOAuthRefreshToken(db,{
    clientId:"client_1234567890123456",
    refreshToken,
    now:new Date("2026-12-21T12:00:00.000Z")
  });
  assert.deepEqual(result,{ok:false,error:"invalid_grant"});
  assert.ok(batchSql.some(sql => sql.includes("UPDATE lumi_oauth_refresh_families")));
  assert.ok(batchSql.some(sql => sql.includes("UPDATE lumi_oauth_access_tokens")));
});

test("access token resolution fails closed when its grant is missing", async () => {
  const token = createOAuthSecret();
  const db = {
    prepare(sql) {
      return {
        sql, bind() { return this; },
        async first() {
          return {
            account_id:"customer-1", client_id:"client_1234567890123456",
            scopes_json:JSON.stringify(["profile:read"]),
            expires_at:"2027-01-01T00:00:00.000Z",
            revoked_at:null, family_revoked_at:null, grant_id:null,
            grant_scopes_json:JSON.stringify(["profile:read"]),
            grant_revoked_at:null, role:"customer", account_status:"active",
            client_status:"active", allowed_scopes_json:JSON.stringify(["profile:read"])
          };
        }
      };
    }
  };
  const result = await resolveOAuthAccessToken(db,token,["profile:read"],new Date("2026-12-21T12:00:00.000Z"));
  assert.equal(result,null);
});
