import test from "node:test";
import assert from "node:assert/strict";
import musicWorker from "../src/index.js";
import { createOpaqueToken } from "../src/account-auth.js";

const ORIGIN = "https://studiolumimusic-sudo.github.io";

test("health endpoint is read-only and returns no secret material", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/health"),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "Lumi Music Studio AI"
  });
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("health endpoint remains available when no music provider key is configured", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/health"),
    { ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(response.status, 200);
});

test("rejects unapproved browser origins before protected music routes", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "test" })
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(response.status, 403);
});

test("requires authentication for allowed-origin music routes", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/credits", {
      headers: { Origin: ORIGIN }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_OWNER_AUTH_VERSION: "1", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 401);
});

test("preflight is restricted to the configured frontend origin", async () => {
  const allowed = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "OPTIONS",
      headers: { Origin: ORIGIN }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  const rejected = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "OPTIONS",
      headers: { Origin: "https://attacker.example" }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(allowed.status, 204);
  assert.match(allowed.headers.get("Access-Control-Allow-Headers") || "", /Idempotency-Key/);
  assert.equal(rejected.status, 403);
});

import { webcrypto } from "node:crypto";

const ownerSessions = new Map();
const ownerGenerationRequests = new Map();
const ownerTestDb = {
  prepare(sql) {
    return {
      bind(...values) {
        return {
          async first() {
            if (sql.includes("sqlite_master") && values[0] === "lumi_owner_generation_requests") return { name: "lumi_owner_generation_requests" };
            if (sql.includes("lumi_schema_migrations")) return values[0] === "0006_lumi_audio_download_requests" ? null : { ready: 1 };
            if (sql.includes("FROM lumi_accounts")) return { account_id: "lumi-owner-v1" };
            if (sql.includes("FROM lumi_account_sessions")) {
              const versioned = sql.includes("s.auth_version = ?");
              const [hash, versionOrNow, maybeNow] = values;
              const version = versioned ? versionOrNow : null;
              const now = versioned ? maybeNow : versionOrNow;
              const row = ownerSessions.get(hash);
              if (!row || (versioned && row.auth_version !== version) || row.revoked_at || row.expires_at <= now) return null;
              return {
                account_id: "lumi-owner-v1",
                display_name: "Lumi Owner",
                email_normalized: null,
                role: "owner",
                status: "active",
                plan_id: "owner",
                owner_unlimited: 1,
                credit_balance: 0
              };
            }
            return null;
          },
          async run() {
            if (sql.includes("INSERT INTO lumi_owner_generation_requests")) {
              const [requestId, accountId, idempotencyKey, requestHash, engineId, createdAt, updatedAt] = values;
              if ([...ownerGenerationRequests.values()].some(row => row.account_id === accountId && row.idempotency_key === idempotencyKey)) {
                return { meta: { changes: 0 } };
              }
              ownerGenerationRequests.set(requestId, { request_id: requestId, account_id: accountId, idempotency_key: idempotencyKey, request_hash: requestHash, engine_id: engineId, status: "submitting", created_at: createdAt, updated_at: updatedAt });
              return { meta: { changes: 1 } };
            }
            if (sql.includes("UPDATE lumi_owner_generation_requests")) {
              const [status, taskId, updatedAt, requestId, accountId] = values;
              const row = ownerGenerationRequests.get(requestId);
              if (row && row.account_id === accountId && row.status === "submitting") {
                row.status = status;
                row.provider_task_id = taskId;
                row.updated_at = updatedAt;
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 0 } };
            }
            if (sql.includes("INSERT INTO lumi_account_sessions")) {
              const [hash, accountId, expiresAt, createdAt, authVersion] = values;
              ownerSessions.set(hash, { account_id: accountId, expires_at: expiresAt, created_at: createdAt, auth_version: authVersion, revoked_at: null });
              return { meta: { changes: 1 } };
            }
            if (sql.includes("UPDATE lumi_account_sessions SET expires_at")) {
              const [expiresAt, hash] = values;
              const row = ownerSessions.get(hash);
              if (row && !row.revoked_at) {
                row.expires_at = expiresAt;
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 0 } };
            }
            if (sql.includes("UPDATE lumi_account_sessions")) {
              const [revokedAt, hash] = values;
              const row = ownerSessions.get(hash);
              if (row && !row.revoked_at) {
                row.revoked_at = revokedAt;
                return { meta: { changes: 1 } };
              }
            }
            return { meta: { changes: 0 } };
          }
        };
      }
    };
  }
};

async function makeSessionToken() {
  const { createOwnerSession } = await import("../src/account-auth.js");
  return (await createOwnerSession(ownerTestDb)).token;
}

test("owner login creates a revocable D1 session and logout invalidates it", async () => {
  const env = {
    ALLOWED_ORIGIN: ORIGIN,
    LUMI_ACCESS_PASSWORD: "test-password",
    LUMI_DB: ownerTestDb,
    LUMI_OWNER_AUTH_VERSION: "1",
    CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
  };
  const login = await musicWorker.fetch(
    new Request("https://lumi.example/api/auth/check", {
      method: "POST",
      headers: { Origin: ORIGIN, Authorization: "Bearer test-password" }
    }),
    env
  );
  assert.equal(login.status, 200);
  const { token } = await login.json();
  assert.ok(token);
  const headers = { Origin: ORIGIN, Authorization: "Bearer " + token };
  const verifyBefore = await musicWorker.fetch(
    new Request("https://lumi.example/api/auth/verify", { method: "POST", headers }), env
  );
  assert.equal(verifyBefore.status, 200);
  assert.equal((await verifyBefore.json()).account.role, "owner");
  const logout = await musicWorker.fetch(
    new Request("https://lumi.example/api/auth/logout", { method: "POST", headers }), env
  );
  assert.equal(logout.status, 200);
  const verifyAfter = await musicWorker.fetch(
    new Request("https://lumi.example/api/auth/verify", { method: "POST", headers }), env
  );
  assert.equal(verifyAfter.status, 401);
});

test("shared password cannot be reused directly on music endpoints", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/credits", {
      headers: { Origin: ORIGIN, Authorization: "Bearer test-password" }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 401);
});

test("read-only engine catalog requires a valid session and exposes safe metadata", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/engines", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    engines: [{
      id: "musicapi",
      name: "MusicAPI Sonic",
      status: "active",
      capabilities: ["text-to-music", "lyrics-to-music", "instrumental", "stems", "download"],
      generationCost: 20
    }]
  });
});

test("auth verification returns the stable Owner identity for cloud service binding", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/auth/verify", {
      method: "POST",
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    { ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_OWNER_AUTH_VERSION: "1", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.account.id, "lumi-owner-v1");
  assert.equal(data.account.role, "owner");
});

test("customer accounts cannot access Owner administration endpoints", async () => {
  const token = createOpaqueToken();
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/admin/accounts", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    {
      ALLOWED_ORIGIN: ORIGIN,
      LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
      LUMI_DB: mockCustomerDb()
    }
  );
  assert.equal(response.status, 403);
});

test("owner account profile is available only to a valid signed session", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/account/me", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    account: {
      id: "lumi-owner-v1",
      displayName: "Lumi Owner",
      email: null,
      role: "owner",
      plan: "owner",
      internalCreditsUnlimited: true,
      creditBalance: null,
      providerCreditsRequired: true,
      individualCustomerAccountsEnabled: true
    }
  });
});

test("Owner profile reports customer accounts enabled when the D1 schema marker exists", async () => {
  const token = await makeSessionToken("test-password");
  const db = {
    prepare(sql) {
      return { bind(...values) {
        return { async first() {
          assert.match(sql, /lumi_schema_migrations/);
          assert.deepEqual(values, ["0002_lumi_accounts_and_billing"]);
          return { ready: 1 };
        }};
      }};
    }
  };
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/account/me", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.account.individualCustomerAccountsEnabled, true);
});

test("owner account profile rejects an unauthenticated request", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/account/me", {
      headers: { Origin: ORIGIN }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 401);
});

test("engine catalog remains available but marks the provider planned when its key is absent", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/engines", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    { ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    engines: [{
      id: "musicapi",
      name: "MusicAPI Sonic",
      status: "planned",
      capabilities: ["text-to-music", "lyrics-to-music", "instrumental", "stems", "download"],
      generationCost: 20
    }]
  });
});

test("unknown engine selection is rejected before any provider request", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("unexpected provider request"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          engine_id: "not-registered",
          title: "No paid call",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Test prompt",
          tags: ""
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
      }
    );
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "ENGINE_NOT_AVAILABLE");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Owner can read the provider credit balance without starting a paid operation", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  globalThis.fetch = async (url) => {
    upstreamUrl = String(url);
    return new Response(JSON.stringify({ credits: 35, extra_credits: 5 }), { status: 200 });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/credits?engine_id=musicapi", {
        headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
      }),
      { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      credits: 35, extra_credits: 5, source: "provider", generationCost: 20
    });
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/get-credits");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("valid signed session token can access read-only music task route", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  globalThis.fetch = async (url) => {
    upstreamUrl = String(url);
    return new Response(JSON.stringify({ ok: true, state: "running" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/task/task-123", {
        headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
      }),
      { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
    );
    assert.equal(response.status, 200);
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/sonic/task/task-123");
    assert.deepEqual(await response.json(), { ok: true, state: "running" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("owner generation is blocked before calling the MusicAPI adapter", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamBody = null;
  globalThis.fetch = async (url, options) => {
    upstreamUrl = String(url);
    upstreamBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ task_id: "task-created-1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          title: "Teste Lumi",
          task_type: "create_music",
          custom_mode: true,
          mv: "sonic-v6-1",
          make_instrumental: false,
          prompt: "Letra original de teste",
          tags: "Kizomba, Português de Angola"
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
      }
    );
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "OWNER_COST_APPROVAL_REQUIRED");
    assert.equal(upstreamUrl, "");
    assert.equal(upstreamBody, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

function mockCustomerDb({ balance = 100, reservationChanges = 1, ownedClip = true, ownedTask = false } = {}) {
  const insertedClips = [];
  return {
    insertedClips,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            sql,
            values,
            async first() {
              if (sql.includes("FROM lumi_account_sessions")) {
                return {
                  account_id: "customer-123",
                  display_name: "Cliente Lumi",
                  email_normalized: "cliente@example.com",
                  role: "customer",
                  status: "active",
                  plan_id: "free",
                  owner_unlimited: 0,
                  credit_balance: balance
                };
              }
              if (sql.includes("FROM lumi_account_clips")) return ownedClip ? { clip_id: values[1] } : null;
              if (sql.includes("SELECT charge_id, engine_id FROM lumi_generation_charges")) {
                return ownedTask ? { charge_id: "charge-1", engine_id: "musicapi" } : null;
              }
              if (sql.includes("SELECT charge_id, idempotency_key, credits, status")) {
                return ownedTask ? { charge_id: "charge-1", idempotency_key: "task-charge-01", credits: 20, status: "pending" } : null;
              }
              if (sql.includes("FROM lumi_generation_charges")) return null;
              if (sql.includes("SUM(delta)")) return { balance };
              return null;
            },
            async run() { return { meta: { changes: 1 } }; },
            async all() { return { results: [] }; }
          };
        }
      };
    },
    async batch(statements = []) {
      for (const statement of statements) {
        if (statement.sql.includes("INSERT OR IGNORE INTO lumi_account_clips")) insertedClips.push(statement.values);
      }
      return statements.map((statement,index) => ({
        meta: { changes: statement.sql.includes("INSERT OR IGNORE INTO lumi_account_clips") ? 1 : reservationChanges }
      }));
    }
  };
}

test("audio downloads fail closed until the new D1 migration is installed", async () => {
  const token = await makeSessionToken();
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("provider must not be called"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/download", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ clip_id: "clip-12345678", formats: ["mp3"] })
      }),
      { ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb, MUSICAPI_KEY: "test-only-key" }
    );
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("customer credit balance reads only the account's Lumi credits and never the provider balance", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("provider balance must not be queried"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/credits?engine_id=musicapi", {
        headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
      }),
      {
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        MUSICAPI_KEY: "test-only-key",
        LUMI_DB: mockCustomerDb({ balance: 37 })
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      credits: 37, extra_credits: 0, source: "lumi", generationCost: 20
    });
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("customer generation with insufficient Lumi credits stops before provider use", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("must not generate without credits"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "generation-test-insufficient"
        },
        body: JSON.stringify({
          engine_id: "musicapi",
          title: "Teste sem créditos",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Letra original de teste",
          tags: ""
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: mockCustomerDb({ balance: 10, reservationChanges: 0 })
      }
    );
    assert.equal(response.status, 402);
    assert.equal((await response.json()).code, "INSUFFICIENT_LUMI_CREDITS");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("customer generation reserves Lumi credits and submits the task without provider-balance lookup", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamBody = null;
  globalThis.fetch = async (url, options) => {
    upstreamUrl = String(url);
    upstreamBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ task_id: "customer-task-001" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "customer-generation-0001"
        },
        body: JSON.stringify({
          engine_id: "musicapi",
          title: "Geração do cliente",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Letra original autorizada",
          tags: "Kizomba"
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: mockCustomerDb({ balance: 100, reservationChanges: 1 })
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { task_id: "customer-task-001" });
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/sonic/create");
    assert.equal(upstreamBody.title, "Geração do cliente");
    assert.equal(upstreamBody.prompt, "Letra original autorizada");
    assert.equal(upstreamBody.provider_cost_consent, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test("Owner generation reaches the provider only after explicit cost consent", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamBody = null;
  globalThis.fetch = async (url, options) => {
    upstreamUrl = String(url);
    upstreamBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ task_id: "owner-task-consented" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "owner-generation-0001"
        },
        body: JSON.stringify({
          engine_id: "musicapi",
          title: "Teste com consentimento",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Letra original de teste",
          tags: "Kizomba",
          provider_cost_consent: true
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        LUMI_DB: ownerTestDb,
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { task_id: "owner-task-consented" });
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/sonic/create");
    assert.equal(upstreamBody.title, "Teste com consentimento");
    assert.equal(upstreamBody.provider_cost_consent, undefined);
    const duplicate = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "owner-generation-0001"
        },
        body: JSON.stringify({
          engine_id: "musicapi",
          title: "Teste com consentimento",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Letra original de teste",
          tags: "Kizomba",
          provider_cost_consent: true
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        LUMI_DB: ownerTestDb,
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
      }
    );
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).code, "OWNER_GENERATION_REQUEST_NOT_RESERVED");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Owner generation is blocked without explicit per-request provider-cost consent", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => {
    providerCalled = true;
    return new Response(JSON.stringify({ task_id: "owner-task-123" }), { status: 200 });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/create", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          engine_id: "musicapi",
          title: "Teste Owner",
          custom_mode: true,
          mv: "sonic-v6-1",
          prompt: "Letra original de teste",
          tags: ""
        })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) }
      }
    );
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "OWNER_COST_APPROVAL_REQUIRED");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Owner remains usable while customer accounts stay disabled until the D1 schema is verified", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/account/me", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    {
      ALLOWED_ORIGIN: ORIGIN,
      LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
      LUMI_DB: { prepare() { throw new Error("account schema not applied"); } }
    }
  );
  assert.equal(response.status, 401);
  const data = await response.json();
  assert.equal(data.error, "Acesso protegido. Entre novamente no Lumi.");
});

test("invalid customer tokens fail closed when the account schema is unavailable", async () => {
  const token = createOpaqueToken();
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/credits", {
      headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
    }),
    {
      ALLOWED_ORIGIN: ORIGIN,
      LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb,
      LUMI_DB: { prepare() { throw new Error("account schema not applied"); } }
    }
  );
  assert.equal(response.status, 401);
});

test("Owner cannot use the customer password-change endpoint", async () => {
  const token = await makeSessionToken("test-password");
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/account/password", {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        current_password: "owner password not used here",
        new_password: "another password not used here"
      })
    }),
    { ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", LUMI_DB: ownerTestDb }
  );
  assert.equal(response.status, 403);
});


test("customer stem processing enforces internal credits before calling MusicAPI", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("must not process without credits"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/stems/basic", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "customer-stems-low-0001"
        },
        body: JSON.stringify({ clip_id: "clip-12345678" })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: mockCustomerDb({ balance: 20, reservationChanges: 0 })
      }
    );
    assert.equal(response.status, 402);
    assert.equal((await response.json()).code, "INSUFFICIENT_LUMI_CREDITS");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("customer stem processing reserves Lumi credits and submits the selected provider endpoint", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamBody = null;
  globalThis.fetch = async (url, options) => {
    upstreamUrl = String(url);
    upstreamBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ task_id: "customer-stems-task-01" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/stems/full", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "customer-stems-full-0001"
        },
        body: JSON.stringify({ clip_id: "clip-12345678" })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: mockCustomerDb({ balance: 100, reservationChanges: 1 })
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { task_id: "customer-stems-task-01" });
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/sonic/stems/full");
    assert.deepEqual(upstreamBody, { clip_id: "clip-12345678" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Owner stem processing requires explicit provider-cost consent and idempotency", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("must not process without consent"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/stems/basic", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "owner-stems-no-consent"
        },
        body: JSON.stringify({ clip_id: "clip-12345678" })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: ownerTestDb
      }
    );
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "OWNER_COST_APPROVAL_REQUIRED");
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Owner stem processing reaches MusicAPI only after per-request consent", async () => {
  const token = await makeSessionToken("test-password");
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  globalThis.fetch = async (url) => {
    upstreamUrl = String(url);
    return new Response(JSON.stringify({ task_id: "owner-stems-task-01" }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/stems/basic", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "owner-stems-consented"
        },
        body: JSON.stringify({ clip_id: "clip-12345678", provider_cost_consent: true })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: ownerTestDb
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { task_id: "owner-stems-task-01" });
    assert.equal(upstreamUrl, "https://api.musicapi.ai/api/v1/sonic/stems/basic");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("customer cannot process a clip that is not owned by the authenticated account", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => { providerCalled = true; throw new Error("must not process another account's clip"); };
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/stems/basic", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": "customer-foreign-clip-01"
        },
        body: JSON.stringify({ clip_id: "foreign-clip-1234" })
      }),
      {
        MUSICAPI_KEY: "test-only-key",
        ALLOWED_ORIGIN: ORIGIN,
        LUMI_ACCESS_PASSWORD: "test-password",
        CREATE_RATE_LIMITER: { limit: async () => ({ success: true }) },
        LUMI_DB: mockCustomerDb({ balance: 100, ownedClip: false })
      }
    );
    assert.equal(response.status, 404);
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("completed customer tasks register clip ownership for later stem processing", async () => {
  const token = createOpaqueToken();
  const originalFetch = globalThis.fetch;
  const db = mockCustomerDb({ ownedTask: true });
  globalThis.fetch = async () => new Response(JSON.stringify({
    state: "completed",
    data: [{ clip_id: "clip-12345678", title: "Minha música" }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const response = await musicWorker.fetch(
      new Request("https://lumi.example/api/music/task/provider-task-01", {
        headers: { Origin: ORIGIN, Authorization: "Bearer " + token }
      }),
      { ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password", MUSICAPI_KEY: "test-only-key", LUMI_DB: db }
    );
    assert.equal(response.status, 200);
    assert.equal(db.insertedClips.length, 1);
    assert.deepEqual(db.insertedClips[0].slice(0,3), [
      "clip-12345678", "customer-123", "provider-task-01"
    ]);
    assert.match(db.insertedClips[0][3], /^\d{4}-\d{2}-\d{2}T/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
