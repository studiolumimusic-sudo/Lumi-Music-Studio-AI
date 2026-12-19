import test from "node:test";
import assert from "node:assert/strict";
import cloudWorker from "../src/index.js";

const ORIGIN = "https://studiolumimusic-sudo.github.io";

function makeEnvironment(seed = []) {
  const documents = new Map(seed.map(row => [row.id, { ...row }]));
  const deletions = new Map();
  const statements = [];
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          statements.push({ sql, values });
          return {
            values,
            async all() {
              if (sql.includes("SELECT id, payload, updated_at FROM lumi_documents")) {
                const [ownerId, kind] = values;
                return { results: [...documents.values()].filter(row => row.owner_id === ownerId && row.kind === kind).map(row => ({ id: row.id, payload: row.payload, updated_at: row.updated_at })) };
              }
              if (sql.includes("SELECT kind, record_id, deleted_at FROM lumi_deletions")) {
                const [ownerId] = values;
                return { results: [...deletions.values()].filter(row => row.owner_id === ownerId).map(row => ({ kind: row.kind, record_id: row.record_id, deleted_at: row.deleted_at })) };
              }
              return { results: [] };
            },
            async first() {
              if (sql.includes("SELECT 1 AS deleted FROM lumi_deletions")) {
                const [ownerId, kind, id] = values;
                return deletions.has(ownerId + ":" + kind + ":" + id) ? { deleted: 1 } : null;
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO lumi_documents")) {
                const [id, ownerId, kind, payload, updatedAt] = values;
                const existing = documents.get(id);
                if (existing && (existing.owner_id !== ownerId || existing.kind !== kind)) return { meta: { changes: 0 } };
                if (deletions.has(ownerId + ":" + kind + ":" + id)) return { meta: { changes: 0 } };
                documents.set(id, { id, owner_id: ownerId, kind, payload, updated_at: updatedAt });
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 0 } };
            }
          };
        }
      };
    },
    async batch(items) {
      const deletion = items[0].values;
      const removal = items[1].values;
      const [ownerId, kind, id, deletedAt] = deletion;
      deletions.set(ownerId + ":" + kind + ":" + id, { owner_id: ownerId, kind, record_id: id, deleted_at: deletedAt });
      const [removeId, removeOwner, removeKind] = removal;
      const existing = documents.get(removeId);
      if (existing && existing.owner_id === removeOwner && existing.kind === removeKind) documents.delete(removeId);
      return [{ meta: { changes: 1 } }, { meta: { changes: existing?.owner_id === removeOwner ? 1 : 0 } }];
    }
  };
  return {
    documents,
    deletions,
    statements,
    env: {
      LUMI_DB: db,
      MAIN_AUTH: {
        async fetch(request) {
          const token = request.headers.get("Authorization");
          const accountId = token === "Bearer account-a" ? "account-a" : token === "Bearer account-b" ? "account-b" : "";
          return accountId
            ? new Response(JSON.stringify({ ok: true, account: { id: accountId, role: "customer" } }), { status: 200 })
            : new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
        }
      }
    }
  };
}

function request(path, token, method = "GET", body) {
  return new Request("https://cloud.example" + path, {
    method,
    headers: {
      Origin: ORIGIN,
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("cloud library GET only returns records owned by the authenticated account", async () => {
  const fixture = makeEnvironment([
    { id: "shared-id", owner_id: "account-a", kind: "project", payload: JSON.stringify({ title: "Private A" }), updated_at: "2026-12-19T00:00:00.000Z" },
    { id: "other-id", owner_id: "account-b", kind: "project", payload: JSON.stringify({ title: "Private B" }), updated_at: "2026-12-19T00:00:00.000Z" }
  ]);
  const response = await cloudWorker.fetch(request("/api/cloud/projects", "account-b"), fixture.env);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.items.map(item => item.id), ["other-id"]);
  assert.ok(fixture.statements.some(entry => entry.sql.includes("owner_id = ?") && entry.values[0] === "account-b"));
});

test("one account cannot overwrite another account's globally unique document id", async () => {
  const fixture = makeEnvironment([
    { id: "shared-id", owner_id: "account-a", kind: "project", payload: JSON.stringify({ title: "Original A" }), updated_at: "2026-12-19T00:00:00.000Z" }
  ]);
  const response = await cloudWorker.fetch(
    request("/api/cloud/projects", "account-b", "POST", { id: "shared-id", payload: { title: "Attempted overwrite" } }),
    fixture.env
  );
  assert.equal(response.status, 409);
  assert.equal(JSON.parse(fixture.documents.get("shared-id").payload).title, "Original A");
});

test("one account cannot delete another account's document", async () => {
  const fixture = makeEnvironment([
    { id: "shared-id", owner_id: "account-a", kind: "project", payload: JSON.stringify({ title: "Private A" }), updated_at: "2026-12-19T00:00:00.000Z" }
  ]);
  const response = await cloudWorker.fetch(request("/api/cloud/projects/shared-id", "account-b", "DELETE"), fixture.env);
  assert.equal(response.status, 200);
  assert.ok(fixture.documents.has("shared-id"));
  const ownerAResponse = await cloudWorker.fetch(request("/api/cloud/projects", "account-a"), fixture.env);
  assert.equal((await ownerAResponse.json()).items.length, 1);
  const ownerBDeletions = await cloudWorker.fetch(request("/api/cloud/deletions", "account-b"), fixture.env);
  assert.equal((await ownerBDeletions.json()).items.length, 1);
});

test("cloud library replaces malformed client ids and rejects oversized payloads", async () => {
  const fixture = makeEnvironment();
  const malformed = await cloudWorker.fetch(
    request("/api/cloud/projects", "account-a", "POST", { id: "../bad", payload: { title: "No" } }),
    fixture.env
  );
  assert.equal(malformed.status, 200);
  assert.notEqual((await malformed.json()).id, "../bad");
  const oversizedPayload = await cloudWorker.fetch(
    request("/api/cloud/projects", "account-a", "POST", { payload: { text: "x".repeat(145000) } }),
    fixture.env
  );
  assert.equal(oversizedPayload.status, 413);
  const oversizedBody = await cloudWorker.fetch(
    request("/api/cloud/projects", "account-a", "POST", { payload: { text: "x".repeat(151000) } }),
    fixture.env
  );
  assert.equal(oversizedBody.status, 413);
  const unsupportedItemGet = await cloudWorker.fetch(
    request("/api/cloud/projects/shared-id", "account-a", "GET"),
    fixture.env
  );
  assert.equal(unsupportedItemGet.status, 404);
});
