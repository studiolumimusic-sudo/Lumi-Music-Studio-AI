/**
 * Lumi Multi-Engine registry.
 *
 * Provider adapters are injected by server code. This module performs no
 * network calls and never exposes credentials through public metadata.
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
  "stems",
  "download"
]);

function publicMetadata(engine) {
  return {
    id: engine.id,
    name: engine.name,
    status: engine.status,
    capabilities: [...engine.capabilities],
    generationCost: engine.generationCost
  };
}

function normalizeAdapter(adapter) {
  if (!adapter || typeof adapter !== "object" || Array.isArray(adapter)) {
    throw new TypeError("Engine adapter must be an object.");
  }

  const id = typeof adapter.id === "string" ? adapter.id.trim() : "";
  const name = typeof adapter.name === "string" ? adapter.name.trim() : "";
  const status = adapter.status;
  const generate = typeof adapter.generate === "function" ? adapter.generate : null;
  const getTask = typeof adapter.getTask === "function" ? adapter.getTask : null;
  const getCredits = typeof adapter.getCredits === "function" ? adapter.getCredits : null;
  const processAudio = typeof adapter.processAudio === "function" ? adapter.processAudio : null;
  const generationCost = Number.isSafeInteger(adapter.generationCost) && adapter.generationCost >= 0
    ? adapter.generationCost
    : null;

  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(id)) {
    throw new TypeError("Engine adapter has an invalid id.");
  }
  if (!name || name.length > 80) {
    throw new TypeError("Engine adapter has an invalid name.");
  }
  if (!Object.values(ENGINE_STATUS).includes(status)) {
    throw new TypeError("Engine adapter has an invalid status.");
  }
  if (status === ENGINE_STATUS.ACTIVE && !generate) {
    throw new TypeError("An active engine must provide a generate function.");
  }

  const capabilities = Array.isArray(adapter.capabilities)
    ? [...new Set(adapter.capabilities.filter(
        (item) => typeof item === "string" && SAFE_CAPABILITIES.has(item)
      ))]
    : [];

  return Object.freeze({
    id,
    name,
    status,
    capabilities: Object.freeze(capabilities),
    generationCost,
    generate,
    getTask,
    getCredits,
    processAudio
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

  async function invoke(id, method, args, context, unsupportedCode) {
    const engine = engines.get(id);
    if (!engine) return { ok: false, code: "ENGINE_NOT_FOUND" };
    if (engine.status !== ENGINE_STATUS.ACTIVE) return { ok: false, code: "ENGINE_NOT_AVAILABLE" };
    if (typeof engine[method] !== "function") return { ok: false, code: unsupportedCode };
    if (!context || typeof context !== "object" || Array.isArray(context)) {
      return { ok: false, code: "INVALID_CONTEXT" };
    }
    try {
      const result = await engine[method](...args, context);
      if (!result || typeof result !== "object" || Array.isArray(result)) {
        return { ok: false, code: "ENGINE_INVALID_RESPONSE" };
      }
      return result;
    } catch {
      return { ok: false, code: "ENGINE_FAILED" };
    }
  }

  return Object.freeze({
    list() {
      return [...engines.values()].map(publicMetadata);
    },

    get(id) {
      const engine = engines.get(id);
      return engine ? publicMetadata(engine) : null;
    },

    async generate(id, input, context = {}) {
      const engine = engines.get(id);
      if (!engine) return { ok: false, code: "ENGINE_NOT_FOUND" };
      if (engine.status !== ENGINE_STATUS.ACTIVE || !engine.generate) {
        return { ok: false, code: "ENGINE_NOT_AVAILABLE" };
      }
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return { ok: false, code: "INVALID_INPUT" };
      }
      return invoke(id, "generate", [input], context, "ENGINE_GENERATION_NOT_SUPPORTED");
    },

    async getTask(id, taskId, context = {}) {
      if (typeof taskId !== "string" || !taskId.trim() || taskId.length > 128) {
        return { ok: false, code: "INVALID_TASK_ID" };
      }
      return invoke(id, "getTask", [taskId], context, "ENGINE_TASK_NOT_SUPPORTED");
    },

    async getCredits(id, context = {}) {
      return invoke(id, "getCredits", [], context, "ENGINE_CREDITS_NOT_SUPPORTED");
    },

    async processAudio(id, action, input, context = {}) {
      if (typeof action !== "string" || !["stems/basic", "stems/full", "download"].includes(action)) {
        return { ok: false, code: "ENGINE_AUDIO_ACTION_NOT_SUPPORTED" };
      }
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return { ok: false, code: "INVALID_INPUT" };
      }
      return invoke(id, "processAudio", [action, input], context, "ENGINE_AUDIO_PROCESSING_NOT_SUPPORTED");
    }
  });
}
