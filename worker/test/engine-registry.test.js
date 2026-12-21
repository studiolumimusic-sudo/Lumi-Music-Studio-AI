import test from "node:test";
import assert from "node:assert/strict";
import { createEngineRegistry, ENGINE_STATUS } from "../src/engines/registry.js";

test("public engine metadata excludes adapter functions and credentials", () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["lyrics-to-music", "unsupported"],
    generationCost: 20,
    apiKey: "never-public",
    generate: async () => ({ ok: true })
  }]);
  assert.deepEqual(registry.list(), [{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: "active",
    capabilities: ["lyrics-to-music"],
    generationCost: 20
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

test("task and credit operations are delegated through the selected active adapter", async () => {
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => ({ ok: true }),
    getTask: async (taskId, context) => ({ ok: true, taskId, owner: context.owner }),
    getCredits: async (context) => ({ ok: true, balance: 42, owner: context.owner })
  }]);
  assert.deepEqual(await registry.getTask("musicapi", "task-1", { owner: "lumi" }), {
    ok: true, taskId: "task-1", owner: "lumi"
  });
  assert.deepEqual(await registry.getCredits("musicapi", { owner: "lumi" }), {
    ok: true, balance: 42, owner: "lumi"
  });
  const creditsOnly = createEngineRegistry([{
    id: "credits-only",
    name: "Credits only",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: [],
    generate: async () => ({ ok: true }),
    getCredits: async () => ({ ok: true, balance: 1 })
  }]);
  assert.deepEqual(await creditsOnly.getTask("credits-only", "task-1"), {
    ok: false, code: "ENGINE_TASK_NOT_SUPPORTED"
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


test("active engines expose supported stem and download processing through the registry", async () => {
  let received = null;
  const registry = createEngineRegistry([{
    id: "musicapi",
    name: "MusicAPI Sonic",
    status: ENGINE_STATUS.ACTIVE,
    capabilities: ["stems"],
    generationCost: 20,
    generate: async () => ({ ok: true }),
    processAudio: async (action, payload) => {
      received = { action, payload };
      return { ok: true, data: { task_id: "stems-task-123" } };
    }
  }]);
  const result = await registry.processAudio("musicapi", "stems/basic", { clip_id: "clip-12345678" });
  assert.equal(result.ok, true);
  assert.deepEqual(received, { action: "stems/basic", payload: { clip_id: "clip-12345678" } });
  const download = await registry.processAudio("musicapi", "download", {
    clip_id: "clip-12345678", formats: ["mp3", "wav"]
  });
  assert.equal(download.ok, true);
  assert.deepEqual(received, {
    action: "download",
    payload: { clip_id: "clip-12345678", formats: ["mp3", "wav"] }
  });
  assert.deepEqual(await registry.processAudio("musicapi", "unsupported", {
    clip_id: "clip-12345678"
  }), { ok: false, code: "ENGINE_AUDIO_ACTION_NOT_SUPPORTED" });
});
