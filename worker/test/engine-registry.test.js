import test from "node:test";
import assert from "node:assert/strict";
import { createEngineRegistry, ENGINE_STATUS } from "../src/engines/registry.js";

test("public engine metadata excludes adapter functions and credentials", () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["lyrics-to-music", "unsupported"],
    apiKey: "never-public",
    generate: async () => ({ ok: true })
  }]);
  assert.deepEqual(registry.list(), [{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: "active",
    capabilities: ["lyrics-to-music"]
  }]);
  assert.equal("generate" in registry.get("musicapi"), false);
});

test("planned and disabled engines cannot generate", async () => {
  let called = false;
  const registry = createEngineRegistry([
    { id: "planned", name: "Planned", status: ENGINE_STATUS.PLANNED, generate: async () => { called = true; return { ok: true }; } },
    { id: "disabled", name: "Disabled", status: ENGINE_STATUS.DISABLED, generate: async () => { called = true; return { ok: true }; } }
  ]);
  assert.deepEqual(await registry.generate("planned", {}), { ok: false, code: "ENGINE_NOT_AVAILABLE" });
  assert.deepEqual(await registry.generate("disabled", {}), { ok: false, code: "ENGINE_NOT_AVAILABLE" });
  assert.equal(called, false);
});

test("active adapter receives validated input and server context", async () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["lyrics-to-music"],
    generate: async (input, context) => ({ ok: true, prompt: input.prompt, serverOnly: context.serverOnly })
  }]);
  assert.deepEqual(await registry.generate("musicapi", { prompt: "original" }, { serverOnly: true }), {
    ok: true, prompt: "original", serverOnly: true
  });
});

test("provider exceptions never reach clients", async () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => { throw new Error("secret-key-should-not-leak"); }
  }]);
  assert.deepEqual(await registry.generate("musicapi", {}), { ok: false, code: "ENGINE_FAILED" });
});

test("invalid and duplicate adapters are rejected", async () => {
  const adapter = { id: "musicapi", name: "MusicAPI", status: ENGINE_STATUS.ACTIVE, generate: async () => ({ ok: true }) };
  assert.throws(() => createEngineRegistry([adapter, adapter]), /Duplicate engine id/);
  assert.throws(() => createEngineRegistry([{ ...adapter, generate: null }]), /must provide/);
  const registry = createEngineRegistry([adapter]);
  assert.deepEqual(await registry.generate("missing", {}), { ok: false, code: "ENGINE_NOT_FOUND" });
  assert.deepEqual(await registry.generate("musicapi", null), { ok: false, code: "INVALID_INPUT" });
});
