import { ENGINE_STATUS } from "./registry.js";

const MUSICAPI_BASE = "https://api.musicapi.ai/api/v1";

export function createMusicApiAdapter({ apiKey, fetchImpl = fetch } = {}) {
  return Object.freeze({
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["text-to-music", "lyrics-to-music", "instrumental"],

    async generate(payload) {
      if (!apiKey || typeof apiKey !== "string") {
        return { ok: false, code: "ENGINE_NOT_CONFIGURED", httpStatus: 503 };
      }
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
        if (!response.ok) {
          return {
            ok: false,
            code: response.status === 429 ? "PROVIDER_RATE_LIMITED" :
              response.status === 401 ? "PROVIDER_AUTH_FAILED" :
              "PROVIDER_REQUEST_FAILED",
            httpStatus: response.status
          };
        }
        return { ok: true, httpStatus: response.status, data };
      } catch {
        return { ok: false, code: "PROVIDER_CONNECTION_FAILED", httpStatus: 502 };
      }
    }
  });
}
