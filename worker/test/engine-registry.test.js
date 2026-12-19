import test from "node:test";
import assert from "node:assert/strict";
import { createEngineRegistry, ENGINE_STATUS } from "../src/engines/registry.js";

test("lists only safe public engine metadata", () => {
  const registry = createEngineRegistry([{
    id: "stability-audio",
    name: "Stable Audio",
    status: ENGINE_STATUS.PLANNED,
    capabilities: ["text-to-music", "unknown", "audio-inpainting"],
    apiKey: "must-never-be-exposed"
  }]);

  assert.deepEqual(registry.list(), [{
    id: "stability-audio",
    name: "Stable Audio",
    status: "planned",
    capabilities: ["text-to-music", "audio-inpainting"]
  }]);
});

test("does not invoke planned engines", async () => {
  let called = false;
  const registry = createEngineRegistry([{
    id: "future-engine",
    name: "Future Engine",
    status: ENGINE_STATUS.PLANNED,
    capabilities: [],
    generate: async () => { called = true; return { ok: true }; }
  }]);

  assert.deepEqual(await registry.generate("future-engine", { prompt: "test" }), {
    ok: false,
    code: "ENGINE_NOT_AVAILABLE"
  });
  assert.equal(called, false);
});

test("invokes an active adapter with input and server context", async () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["lyrics-to-music"],
    generate: async (input, context) => ({
      ok: true,
      prompt: input.prompt,
      hasServerContext: context.serverOnly === true
    })
  }]);

  assert.deepEqual(
    await registry.generate("musicapi", { prompt: "original lyrics" }, { serverOnly: true }),
    { ok: true, prompt: "original lyrics", hasServerContext: true }
  );
});

test("rejects duplicate engine ids and invalid inputs", async () => {
  const adapter = {
    id: "musicapi",
    name: "MusicAPI",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => ({ ok: true })
  };
  assert.throws(() => createEngineRegistry([adapter, adapter]), /Duplicate engine id/);

  const registry = createEngineRegistry([adapter]);
  assert.deepEqual(await registry.generate("musicapi", null), {
    ok: false,
    code: "INVALID_INPUT"
  });
});
