import test from "node:test";
import assert from "node:assert/strict";
import { createEngineRegistry, ENGINE_STATUS } from "../src/engines/registry.js";

test("lists only safe public metadata", () => {
  const registry = createEngineRegistry([{
    id: "soundza",
    name: "Soundza (instrumental)",
    status: ENGINE_STATUS.PLANNED,
    capabilities: ["instrumental", "unknown", "audio-inpainting"],
    apiKey: "must-never-be-exposed"
  }]);

  assert.deepEqual(registry.list(), [{
    id: "soundza",
    name: "Soundza (instrumental)",
    status: "planned",
    capabilities: ["instrumental", "audio-inpainting"]
  }]);
  assert.deepEqual(registry.get("soundza"), registry.list()[0]);
  assert.equal("generate" in registry.get("soundza"), false);
});

test("does not invoke planned or disabled engines", async () => {
  let called = false;
  const registry = createEngineRegistry([
    {
      id: "future-engine",
      name: "Future Engine",
      status: ENGINE_STATUS.PLANNED,
      generate: async () => { called = true; return { ok: true }; }
    },
    {
      id: "disabled-engine",
      name: "Disabled Engine",
      status: ENGINE_STATUS.DISABLED,
      generate: async () => { called = true; return { ok: true }; }
    }
  ]);

  assert.deepEqual(await registry.generate("future-engine", { prompt: "test" }), {
    ok: false, code: "ENGINE_NOT_AVAILABLE"
  });
  assert.deepEqual(await registry.generate("disabled-engine", { prompt: "test" }), {
    ok: false, code: "ENGINE_NOT_AVAILABLE"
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

test("does not leak adapter exceptions", async () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => { throw new Error("secret provider token"); }
  }]);

  assert.deepEqual(await registry.generate("musicapi", { prompt: "test" }), {
    ok: false, code: "ENGINE_FAILED"
  });
});

test("validates adapter configuration and inputs", async () => {
  const adapter = {
    id: "musicapi",
    name: "MusicAPI",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => ({ ok: true })
  };

  assert.throws(() => createEngineRegistry([adapter, adapter]), /Duplicate engine id/);
  assert.throws(() => createEngineRegistry([{ ...adapter, generate: null }]), /must provide/);

  const registry = createEngineRegistry([adapter]);
  assert.deepEqual(await registry.generate("missing", {}), {
    ok: false, code: "ENGINE_NOT_FOUND"
  });
  assert.deepEqual(await registry.generate("musicapi", null), {
    ok: false, code: "INVALID_INPUT"
  });
  assert.deepEqual(await registry.generate("musicapi", {}, []), {
    ok: false, code: "INVALID_CONTEXT"
  });
});
