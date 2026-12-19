import { ENGINE_STATUS } from "./registry.js";

const MUSICAPI_BASE = "https://api.musicapi.ai/api/v1";

function providerFailure(status) {
  return {
    ok: false,
    code: status === 429 ? "PROVIDER_RATE_LIMITED" :
      status === 401 ? "PROVIDER_AUTH_FAILED" :
      "PROVIDER_REQUEST_FAILED",
    httpStatus: status
  };
}

export function createMusicApiAdapter({ apiKey, fetchImpl = fetch } = {}) {
  const configured = typeof apiKey === "string" && apiKey.length > 0;
  return Object.freeze({
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: configured ? ENGINE_STATUS.ACTIVE : ENGINE_STATUS.PLANNED,
    generationCost: 20,
    capabilities: ["text-to-music", "lyrics-to-music", "instrumental", "stems"],

    async generate(payload) {
      if (!configured) return { ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503 };
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { ok: false, code: "INVALID_INPUT", httpStatus: 400 };
      }
      try {
        const response = await fetchImpl(MUSICAPI_BASE + "/sonic/create", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + apiKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return providerFailure(response.status);
        return { ok: true, httpStatus: response.status, data };
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502 };
      }
    },

    async getTask(taskId) {
      if (!configured) return { ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503 };
      try {
        const response = await fetchImpl(MUSICAPI_BASE + "/sonic/task/" + encodeURIComponent(taskId), {
          headers: { "Authorization": "Bearer " + apiKey }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return providerFailure(response.status);
        return { ok: true, httpStatus: response.status, data };
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502 };
      }
    },

    async processAudio(action, payload) {
      if (!configured) return { ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503 };
      if (!["stems/basic", "stems/full"].includes(action) ||
          !payload || typeof payload.clip_id !== "string" ||
          !/^[A-Za-z0-9_-]{8,128}$/.test(payload.clip_id)) {
        return { ok: false, code: "INVALID_INPUT", httpStatus: 400 };
      }
      try {
        const response = await fetchImpl(MUSICAPI_BASE + "/sonic/" + action, {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + apiKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ clip_id: payload.clip_id })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return providerFailure(response.status);
        return { ok: true, httpStatus: response.status, data };
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502 };
      }
    },

    async getCredits() {
      if (!configured) return { ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503 };
      try {
        const response = await fetchImpl(MUSICAPI_BASE + "/get-credits", {
          headers: { "Authorization": "Bearer " + apiKey }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return providerFailure(response.status);
        return { ok: true, httpStatus: response.status, data };
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502 };
      }
    }
  });
}
