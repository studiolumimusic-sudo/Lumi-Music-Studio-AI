import test from "node:test";
import assert from "node:assert/strict";
import { createMusicApiAdapter } from "../src/engines/musicapi.js";

test("MusicAPI adapter keeps the credential server-side and forwards a validated payload", async () => {
  let request;
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return new Response(JSON.stringify({ task_id: "task-123" }), { status: 200 });
    }
  });
  const result = await adapter.generate({ task_type: "create_music", title: "Test" });
  assert.equal(result.ok, true);
  assert.equal(result.data.task_id, "task-123");
  assert.equal(request.url, "https://api.musicapi.ai/api/v1/sonic/create");
  assert.equal(request.options.headers.Authorization, "Bearer test-secret");
  assert.deepEqual(request.body, { task_type: "create_music", title: "Test" });
});

test("MusicAPI adapter returns safe errors without provider response details", async () => {
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async () => new Response("provider token details", { status: 503 })
  });
  assert.deepEqual(await adapter.generate({ title: "Test" }), {
    ok: false, code: "PROVIDER_REQUEST_FAILED", httpStatus: 503
  });
});

test("MusicAPI adapter handles missing credentials and network failures", async () => {
  const missing = createMusicApiAdapter({});
  assert.deepEqual(await missing.generate({ title: "Test" }), {
    ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503
  });
  const offline = createMusicApiAdapter({ apiKey: "test-secret", fetchImpl: async () => { throw new Error("secret details"); } });
  assert.deepEqual(await offline.generate({ title: "Test" }), {
    ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502
  });
});
