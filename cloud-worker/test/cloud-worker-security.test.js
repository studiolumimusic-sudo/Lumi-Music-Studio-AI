import test from "node:test";
import assert from "node:assert/strict";
import cloudWorker from "../src/index.js";

const ORIGIN = "https://studiolumimusic-sudo.github.io";

test("cloud library rejects unapproved origins", async () => {
  const response = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      headers: { Origin: "https://attacker.example" }
    }),
    { MAIN_AUTH: { fetch: async () => new Response(null, { status: 200 }) } }
  );
  assert.equal(response.status, 403);
});

test("cloud preflight is limited to the published Lumi origin", async () => {
  const allowed = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      method: "OPTIONS",
      headers: { Origin: ORIGIN }
    }),
    {}
  );
  const rejected = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      method: "OPTIONS",
      headers: { Origin: "https://attacker.example" }
    }),
    {}
  );
  assert.equal(allowed.status, 204);
  assert.equal(rejected.status, 403);
});
