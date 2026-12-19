import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function makeOwnerDb() {
  const sessions = new Map();
  return {
    prepare(sql) {
      return { bind(...values) {
        return {
          async first() {
            if (sql.includes("lumi_schema_migrations")) return { ready: 1 };
            if (sql.includes("FROM lumi_accounts")) return { account_id: "lumi-owner-v1" };
            if (sql.includes("FROM lumi_account_sessions")) {
              const versioned = sql.includes("s.auth_version = ?");
              const [hash, versionOrNow, maybeNow] = values;
              const version = versioned ? versionOrNow : null;
              const now = versioned ? maybeNow : versionOrNow;
              const row = sessions.get(hash);
              if (!row || (versioned && row.auth_version !== version) || row.revoked_at || row.expires_at <= now) return null;
              return {
                account_id: "lumi-owner-v1", display_name: "Lumi Owner",
                email_normalized: null, role: "owner", status: "active",
                plan_id: "owner", owner_unlimited: 1, credit_balance: 0
              };
            }
            return null;
          },
          async run() {
            if (sql.includes("INSERT INTO lumi_account_sessions")) {
              const [hash, accountId, expiresAt, createdAt, authVersion] = values;
              sessions.set(hash, { account_id: accountId, expires_at: expiresAt, created_at: createdAt, auth_version: authVersion });
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 1 } };
          }
        };
      }};
    }
  };
}

function makeEnv(limit = () => ({ success: true })) {
  const keys = [];
  return {
    env: {
      MUSICAPI_KEY: "test-key",
      ALLOWED_ORIGIN: "https://studiolumimusic-sudo.github.io",
      LUMI_ACCESS_PASSWORD: "correct-test-password",
      LUMI_OWNER_AUTH_VERSION: "1",
      LUMI_DB: makeOwnerDb(),
      CREATE_RATE_LIMITER: {
        async limit({ key }) {
          keys.push(key);
          return limit(key);
        }
      }
    },
    keys
  };
}

function request(password, ip = "203.0.113.10") {
  return new Request("https://lumi.example/api/auth/check", {
    method: "POST",
    headers: {
      Origin: "https://studiolumimusic-sudo.github.io",
      "CF-Connecting-IP": ip,
      Authorization: "Bearer " + password
    }
  });
}

test("login attempts use a separate per-IP rate-limit key", async () => {
  const { env, keys } = makeEnv();
  const response = await worker.fetch(request("wrong-password"), env);
  assert.equal(response.status, 401);
  assert.deepEqual(keys, ["auth:203.0.113.10"]);
});

test("login rate limit blocks the fourth attempt without affecting create keys", async () => {
  const counts = new Map();
  const { env, keys } = makeEnv((key) => {
    const next = (counts.get(key) || 0) + 1;
    counts.set(key, next);
    return { success: next <= 3 };
  });
  const statuses = [];
  for (let i = 0; i < 4; i++) {
    const response = await worker.fetch(request("wrong-password"), env);
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429]);
  assert.deepEqual(keys, Array(4).fill("auth:203.0.113.10"));
  assert.equal(counts.has("203.0.113.10"), false);
});

test("valid login still returns an eight-hour signed session", async () => {
  const { env } = makeEnv();
  const response = await worker.fetch(request("correct-test-password"), env);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.token, "string");
  assert.equal(payload.expiresAt > Math.floor(Date.now() / 1000), true);

  const verify = new Request("https://lumi.example/api/auth/verify", {
    method: "POST",
    headers: {
      Origin: "https://studiolumimusic-sudo.github.io",
      Authorization: "Bearer " + payload.token
    }
  });
  const verified = await worker.fetch(verify, env);
  assert.equal(verified.status, 200);
  const verifiedPayload = await verified.json();
  assert.equal(verifiedPayload.ok, true);
  assert.equal(verifiedPayload.account.id, "lumi-owner-v1");
  assert.equal(verifiedPayload.account.role, "owner");
});
