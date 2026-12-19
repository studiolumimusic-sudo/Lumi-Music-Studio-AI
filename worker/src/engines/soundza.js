/**
 * Optional Soundza instrumental-only adapter.
 *
 * This module is server-side only and is not wired to production routes.
 * It sends only a short instrumental description after explicit consent.
 * It never accepts lyrics, uploaded audio, or voice data.
 */

const API_BASE = "https://api.soundza.com/v1";

function safeAudioUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function normalizeJob(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, code: "ENGINE_INVALID_RESPONSE" };
  }

  const status = ["queued", "running", "succeeded", "failed"].includes(data.status)
    ? data.status
    : "unknown";

  const result = {
    ok: true,
    provider: "soundza",
    jobId: typeof data.id === "string" ? data.id : null,
    status,
    pollAfterSeconds: Number.isInteger(data.poll_after_seconds)
      ? Math.max(1, Math.min(data.poll_after_seconds, 60))
      : null
  };

  if (status === "succeeded") {
    result.audio = {
      wav: safeAudioUrl(data.url),
      ogg: safeAudioUrl(data.ogg_url),
      preview: safeAudioUrl(data.preview_url)
    };
  }
  if (status === "failed") {
    result.code = "PROVIDER_JOB_FAILED";
  }
  return result;
}

export function createSoundzaInstrumentalAdapter({
  apiKey,
  fetchImpl = fetch,
  enabled = false
} = {}) {
  return Object.freeze({
    id: "soundza",
    name: "Soundza — instrumentais",
    status: enabled === true ? "active" : "planned",
    capabilities: ["instrumental"],

    async generate(input) {
      if (enabled !== true) {
        return { ok: false, code: "ENGINE_NOT_AVAILABLE" };
      }
      if (!apiKey || typeof apiKey !== "string") {
        return { ok: false, code: "ENGINE_NOT_CONFIGURED" };
      }
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return { ok: false, code: "INVALID_INPUT" };
      }

      // Strict allowlist: no lyrics, prompts, recordings, files or voice fields.
      const allowedKeys = new Set([
        "consentAccepted", "kind", "description", "bpm", "scene", "mood", "useCase"
      ]);
      if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
        return { ok: false, code: "UNSUPPORTED_OR_PRIVATE_INPUT" };
      }
      if (input.consentAccepted !== true) {
        return { ok: false, code: "CONSENT_REQUIRED" };
      }
      if (input.kind !== "track" && input.kind !== "loop") {
        return { ok: false, code: "INSTRUMENTAL_ONLY" };
      }
      if (typeof input.description !== "string" ||
          !input.description.trim() ||
          input.description.trim().length > 200) {
        return { ok: false, code: "INVALID_DESCRIPTION" };
      }
      if (input.bpm !== undefined &&
          (!Number.isInteger(input.bpm) || input.bpm < 40 || input.bpm > 240)) {
        return { ok: false, code: "INVALID_BPM" };
      }
      for (const key of ["scene", "mood"]) {
        if (input[key] !== undefined &&
            (typeof input[key] !== "string" || input[key].length > (key === "mood" ? 120 : 200))) {
          return { ok: false, code: "INVALID_" + key.toUpperCase() };
        }
      }
      const useCases = new Set(["game", "video", "podcast", "stream", "ad", "meditation", "app"]);
      if (input.useCase !== undefined && !useCases.has(input.useCase)) {
        return { ok: false, code: "INVALID_USE_CASE" };
      }

      const payload = {
        description: input.description.trim(),
        model: input.kind === "loop" ? "stable" : "lyria",
        looping: input.kind === "loop",
        use_case: input.useCase || "video"
      };
      if (input.bpm !== undefined) payload.bpm = input.bpm;
      if (input.scene !== undefined) payload.scene = input.scene.trim();
      if (input.mood !== undefined) payload.mood = input.mood.trim();

      try {
        const response = await fetchImpl(API_BASE + "/music", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + apiKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });
        if (response.status !== 200 && response.status !== 202) {
          return {
            ok: false,
            code: response.status === 429 ? "PROVIDER_RATE_LIMITED" :
              response.status === 503 ? "PROVIDER_UNAVAILABLE" :
              response.status === 401 ? "PROVIDER_AUTH_FAILED" :
              "PROVIDER_REQUEST_FAILED"
          };
        }
        const data = await response.json();
        return normalizeJob(data);
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED" };
      }
    },

    async getJob(jobId) {
      if (enabled !== true) {
        return { ok: false, code: "ENGINE_NOT_AVAILABLE" };
      }
      if (!apiKey || typeof apiKey !== "string") {
        return { ok: false, code: "ENGINE_NOT_CONFIGURED" };
      }
      if (typeof jobId !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(jobId)) {
        return { ok: false, code: "INVALID_JOB_ID" };
      }

      try {
        const response = await fetchImpl(API_BASE + "/music/" + encodeURIComponent(jobId), {
          method: "GET",
          headers: { "Authorization": "Bearer " + apiKey }
        });
        if (!response.ok) {
          return {
            ok: false,
            code: response.status === 429 ? "PROVIDER_RATE_LIMITED" :
              response.status === 401 ? "PROVIDER_AUTH_FAILED" :
              "PROVIDER_LOOKUP_FAILED"
          };
        }
        return normalizeJob(await response.json());
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED" };
      }
    }
  });
}
