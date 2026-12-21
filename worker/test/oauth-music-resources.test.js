import test from "node:test";
import assert from "node:assert/strict";
import { findOAuthTask, listOAuthLibrary, findOAuthTrack } from "../src/oauth-music-resources.js";

function fakeDb({ first = null, results = [] } = {}) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...values) {
          calls.push({ sql, values });
          return {
            first: async () => first,
            all: async () => ({ results })
          };
        }
      };
    }
  };
}

test("customer task lookup is scoped to the OAuth account", async () => {
  const db = fakeDb({ first: { task_id: "task_123", engine_id: "musicapi", status: "pending" } });
  const task = await findOAuthTask(db, { accountId: "customer-a", role: "customer", taskId: "task_123" });
  assert.equal(task.task_id, "task_123");
  assert.match(db.calls[0].sql, /account_id = \? AND task_id = \?/);
  assert.deepEqual(db.calls[0].values, ["customer-a", "task_123"]);
});

test("owner task lookup uses only the Owner generation ledger", async () => {
  const db = fakeDb({ first: { task_id: "task_123", engine_id: "musicapi", status: "pending" } });
  await findOAuthTask(db, { accountId: "lumi-owner-v1", role: "owner", taskId: "task_123" });
  assert.match(db.calls[0].sql, /lumi_owner_generation_requests/);
  assert.deepEqual(db.calls[0].values, ["lumi-owner-v1", "task_123"]);
});

test("task lookup rejects invalid identifiers and roles before querying", async () => {
  const db = fakeDb();
  assert.equal(await findOAuthTask(db, { accountId: "customer-a", role: "customer", taskId: "../secret" }), null);
  assert.equal(await findOAuthTask(db, { accountId: "customer-a", role: "admin", taskId: "task_123" }), null);
  assert.equal(db.calls.length, 0);
});

test("library listing is account-scoped and clamps limits", async () => {
  const db = fakeDb({ results: [{ clip_id: "clip_12345678", source_task_id: "task_1", created_at: "2026-01-01" }] });
  const rows = await listOAuthLibrary(db, { accountId: "customer-a", limit: 1000 });
  assert.equal(rows.length, 1);
  assert.deepEqual(db.calls[0].values, ["customer-a", 100]);
  assert.match(db.calls[0].sql, /WHERE account_id = \?/);
});

test("track lookup is account-scoped and validates clip IDs", async () => {
  const db = fakeDb({ first: { clip_id: "clip_12345678", source_task_id: "task_1" } });
  const row = await findOAuthTrack(db, { accountId: "customer-a", clipId: "clip_12345678" });
  assert.equal(row.clip_id, "clip_12345678");
  assert.deepEqual(db.calls[0].values, ["customer-a", "clip_12345678"]);
  assert.equal(await findOAuthTrack(db, { accountId: "customer-a", clipId: "x" }), null);
  assert.equal(db.calls.length, 1);
});

import { buildOAuthGenerationPayload } from "../src/oauth-music-resources.js";

test("generation schema maps description mode without trusting model or result count", () => {
  const result = buildOAuthGenerationPayload({
    title:"Cinematic Theme", mode:"description", description:"Warm orchestral theme",
    tags:["cinematic","orchestral"], instrumental:true, mv:"untrusted-model", result_count:99
  });
  assert.equal(result.ok, true);
  assert.equal(result.payload.mv, "sonic-v6-1");
  assert.equal(result.payload.gpt_description_prompt, "Warm orchestral theme");
  assert.equal("result_count" in result.payload, false);
});

test("generation schema maps lyrics mode and rejects malformed input", () => {
  const result = buildOAuthGenerationPayload({
    title:"My Song", mode:"lyrics", lyrics:"Verse one", vocal_gender:"f"
  });
  assert.equal(result.ok, true);
  assert.equal(result.payload.prompt, "Verse one");
  assert.equal(result.payload.vocal_gender, "f");
  assert.equal(buildOAuthGenerationPayload({title:"",mode:"lyrics",lyrics:"x"}).ok, false);
  assert.equal(buildOAuthGenerationPayload({title:"T",mode:"lyrics",lyrics:"x",vocal_gender:"unknown"}).ok, false);
});
