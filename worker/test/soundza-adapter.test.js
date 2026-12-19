import test from "node:test";
import assert from "node:assert/strict";
import { createSoundzaInstrumentalAdapter } from "../src/engines/soundza.js";

test("is disabled unless activation is explicitly enabled", async () => {
  let called = false;
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    fetchImpl: async () => { called = true; throw new Error("must stay disabled"); }
  });
  assert.equal(adapter.status, "planned");
  assert.deepEqual(await adapter.generate({
    consentAccepted: true, kind: "track", description: "Instrumental"
  }), { ok: false, code: "ENGINE_NOT_AVAILABLE" });
  assert.equal(called, false);
});

test("requires explicit consent and never accepts lyrics or audio fields", async () => {
  let called = false;
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    enabled: true,
    fetchImpl: async () => { called = true; throw new Error("should not run"); }
  });

  assert.deepEqual(await adapter.generate({
    kind: "track", description: "cinematic instrumental", consentAccepted: false
  }), { ok: false, code: "CONSENT_REQUIRED" });
  assert.deepEqual(await adapter.generate({
    kind: "track", description: "cinematic instrumental",
    consentAccepted: true, lyrics: "unpublished lyrics"
  }), { ok: false, code: "UNSUPPORTED_OR_PRIVATE_INPUT" });
  assert.deepEqual(await adapter.generate({
    kind: "track", description: "cinematic instrumental",
    consentAccepted: true, audioUrl: "https://example.com/voice.wav"
  }), { ok: false, code: "UNSUPPORTED_OR_PRIVATE_INPUT" });
  assert.equal(called, false);
});

test("sends only a bounded instrumental brief and selects the right model", async () => {
  const calls = [];
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      calls.push({ url, options, payload: JSON.parse(options.body) });
      return new Response(JSON.stringify({
        id: "job_123",
        status: "running",
        poll_after_seconds: 5
      }), { status: 202, headers: { "Content-Type": "application/json" } });
    }
  });

  const result = await adapter.generate({
    consentAccepted: true,
    kind: "loop",
    description: "Warm African-inspired instrumental loop",
    bpm: 104,
    scene: "background for a short video",
    useCase: "video"
  });

  assert.equal(result.ok, true);
  assert.equal(result.jobId, "job_123");
  assert.equal(calls[0].url, "https://api.soundza.com/v1/music");
  assert.deepEqual(calls[0].payload, {
    description: "Warm African-inspired instrumental loop",
    model: "stable",
    looping: true,
    use_case: "video",
    bpm: 104,
    scene: "background for a short video"
  });
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-key");
});

test("uses Lyria for full-length instrumental tracks", async () => {
  let payload;
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return new Response(JSON.stringify({
        id: "track_1", status: "queued", poll_after_seconds: 3
      }), { status: 202 });
    }
  });

  await adapter.generate({
    consentAccepted: true,
    kind: "track",
    description: "Orchestral cinematic instrumental"
  });
  assert.equal(payload.model, "lyria");
  assert.equal(payload.looping, false);
});

test("polls only a validated provider job id and sanitizes audio URLs", async () => {
  let requestedUrl;
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response(JSON.stringify({
        id: "job_123",
        status: "succeeded",
        url: "https://cdn.soundza.com/track.wav",
        ogg_url: "http://insecure.example/track.ogg",
        preview_url: "https://cdn.soundza.com/preview.mp3"
      }), { status: 200 });
    }
  });

  assert.deepEqual(await adapter.getJob("../private"), {
    ok: false, code: "INVALID_JOB_ID"
  });
  const result = await adapter.getJob("job_123");
  assert.equal(requestedUrl, "https://api.soundza.com/v1/music/job_123");
  assert.equal(result.audio.wav, "https://cdn.soundza.com/track.wav");
  assert.equal(result.audio.ogg, null);
  assert.equal(result.audio.preview, "https://cdn.soundza.com/preview.mp3");
});

test("does not expose provider response details on errors", async () => {
  const adapter = createSoundzaInstrumentalAdapter({
    apiKey: "test-key",
    fetchImpl: async () => new Response("private token details", { status: 503 })
  });
  assert.deepEqual(await adapter.generate({
    consentAccepted: true, kind: "track", description: "Instrumental music"
  }), { ok: false, code: "PROVIDER_UNAVAILABLE" });
});
