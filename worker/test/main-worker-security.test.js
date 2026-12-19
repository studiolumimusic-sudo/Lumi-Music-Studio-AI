import test from "node:test";
import assert from "node:assert/strict";
import musicWorker from "../src/index.js";

const ORIGIN = "https://studiolumimusic-sudo.github.io";

test("health endpoint is read-only and returns no secret material", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/health"),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "Lumi Music Studio AI"
  });
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("rejects unapproved browser origins before protected music routes", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "test" })
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(response.status, 403);
});

test("requires authentication for allowed-origin music routes", async () => {
  const response = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/credits", {
      headers: { Origin: ORIGIN }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN, LUMI_ACCESS_PASSWORD: "test-password" }
  );
  assert.equal(response.status, 401);
});

test("preflight is restricted to the configured frontend origin", async () => {
  const allowed = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "OPTIONS",
      headers: { Origin: ORIGIN }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  const rejected = await musicWorker.fetch(
    new Request("https://lumi.example/api/music/create", {
      method: "OPTIONS",
      headers: { Origin: "https://attacker.example" }
    }),
    { MUSICAPI_KEY: "test-only-key", ALLOWED_ORIGIN: ORIGIN }
  );
  assert.equal(allowed.status, 204);
  assert.equal(rejected.status, 403);
});
