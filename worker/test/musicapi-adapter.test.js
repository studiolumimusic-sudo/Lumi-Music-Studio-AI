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

test("MusicAPI adapter delegates task polling and credit balance to its provider", async () => {
  const requests = [];
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), authorization: options.headers.Authorization });
      return new Response(JSON.stringify(requests.length === 1
        ? { state: "complete", data: [] }
        : { credits: 40, extra_credits: 5 }), { status: 200 });
    }
  });
  const task = await adapter.getTask("task-123");
  const credits = await adapter.getCredits();
  assert.equal(task.data.state, "complete");
  assert.equal(credits.data.credits, 40);
  assert.deepEqual(requests.map(item=>item.url), [
    "https://api.musicapi.ai/api/v1/sonic/task/task-123",
    "https://api.musicapi.ai/api/v1/get-credits"
  ]);
  assert.ok(requests.every(item=>item.authorization==="Bearer test-secret"));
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


test("MusicAPI adapter sends validated basic and full stem requests", async () => {
  const requests = [];
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      requests.push({ url, options, body: JSON.parse(options.body) });
      return new Response(JSON.stringify({ task_id: "stems-task-123" }), { status: 200 });
    }
  });
  const basic = await adapter.processAudio("stems/basic", { clip_id: "clip-12345678" });
  const full = await adapter.processAudio("stems/full", { clip_id: "clip-12345678" });
  assert.equal(basic.ok, true);
  assert.equal(full.ok, true);
  assert.deepEqual(requests.map(item => item.url), [
    "https://api.musicapi.ai/api/v1/sonic/stems/basic",
    "https://api.musicapi.ai/api/v1/sonic/stems/full"
  ]);
  assert.deepEqual(requests[0].body, { clip_id: "clip-12345678" });
  assert.equal(requests[0].options.headers.Authorization, "Bearer test-secret");
});

test("MusicAPI adapter rejects unsupported stem actions and malformed clip IDs", async () => {
  let called = false;
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async () => { called = true; return new Response("{}", { status: 200 }); }
  });
  assert.equal((await adapter.processAudio("download", { clip_id: "clip-12345678" })).code, "INVALID_INPUT");
  assert.equal((await adapter.processAudio("stems/basic", { clip_id: "bad" })).code, "INVALID_INPUT");
  assert.equal(called, false);
});


test("MusicAPI adapter requests MP3 and WAV together and preserves the provider 202 pending state", async () => {
  let request;
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return new Response(JSON.stringify({ task_id: "download-task-123" }), { status: 202 });
    }
  });
  const result = await adapter.processAudio("download", {
    clip_id: "clip-12345678",
    formats: ["mp3", "wav"]
  });
  assert.equal(result.ok, true);
  assert.equal(result.pending, true);
  assert.equal(result.httpStatus, 202);
  assert.equal(request.url, "https://api.musicapi.ai/api/v1/sonic/download");
  assert.deepEqual(request.body, { clip_id: "clip-12345678", formats: ["mp3", "wav"] });
  assert.equal(request.options.headers.Authorization, "Bearer test-secret");
});

test("MusicAPI adapter rejects arbitrary formats and malformed download requests before network access", async () => {
  let called = false;
  const adapter = createMusicApiAdapter({
    apiKey: "test-secret",
    fetchImpl: async () => { called = true; return new Response("{}", { status: 200 }); }
  });
  assert.equal((await adapter.processAudio("download", { clip_id: "clip-12345678", formats: ["mp3", "flac"] })).code, "INVALID_INPUT");
  assert.equal((await adapter.processAudio("download", { clip_id: "bad", formats: ["mp3"] })).code, "INVALID_INPUT");
  assert.equal(called, false);
});
