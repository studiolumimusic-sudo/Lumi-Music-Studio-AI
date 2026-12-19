/**
 * Lumi Multi-Engine foundation.
 *
 * Provider adapters are injected by the server at runtime. This module contains
 * no credentials, network calls, billing logic, or provider-specific requests.
 * It is intentionally not wired into production routes yet.
 */

export const ENGINE_STATUS = Object.freeze({
  ACTIVE: "active",
  PLANNED: "planned",
  DISABLED: "disabled"
});

const SAFE_CAPABILITIES = new Set([
  "text-to-music",
  "lyrics-to-music",
  "instrumental",
  "audio-to-audio",
  "audio-inpainting",
  "extend",
  "stems"
]);

function normalizeAdapter(adapter) {
  if (!adapter || typeof adapter !== "object") {
    throw new TypeError("Engine adapter must be an object.");
  }

  const id = typeof adapter.id === "string" ? adapter.id.trim() : "";
  const name = typeof adapter.name === "string" ? adapter.name.trim() : "";
  const status = adapter.status;
  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(id)) {
    throw new TypeError("Engine adapter has an invalid id.");
  }
  if (!name || name.length > 80) {
    throw new TypeError("Engine adapter has an invalid name.");
  }
  if (!Object.values(ENGINE_STATUS).includes(status)) {
    throw new TypeError("Engine adapter has an invalid status.");
  }

  const capabilities = Array.isArray(adapter.capabilities)
    ? [...new Set(adapter.capabilities.filter((item) => SAFE_CAPABILITIES.has(item)))]
    : [];

  return Object.freeze({
    id,
    name,
    status,
    capabilities: Object.freeze(capabilities),
    generate: typeof adapter.generate === "function" ? adapter.generate : null
  });
}

export function createEngineRegistry(adapters = []) {
  if (!Array.isArray(adapters)) {
    throw new TypeError("Engine adapters must be an array.");
  }

  const engines = new Map();
  for (const input of adapters) {
    const adapter = normalizeAdapter(input);
    if (engines.has(adapter.id)) {
      throw new TypeError("Duplicate engine id: " + adapter.id);
    }
    engines.set(adapter.id, adapter);
  }

  return Object.freeze({
    list() {
      return [...engines.values()].map(({ id, name, status, capabilities }) => ({
        id, name, status, capabilities: [...capabilities]
      }));
    },

    get(id) {
      return engines.get(id) || null;
    },

    async generate(id, input, context = {}) {
      const engine = engines.get(id);
      if (!engine) {
        return { ok: false, code: "ENGINE_NOT_FOUND" };
      }
      if (engine.status !== ENGINE_STATUS.ACTIVE || !engine.generate) {
        return { ok: false, code: "ENGINE_NOT_AVAILABLE" };
      }
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return { ok: false, code: "INVALID_INPUT" };
      }
      return engine.generate(input, context);
    }
  });
}
