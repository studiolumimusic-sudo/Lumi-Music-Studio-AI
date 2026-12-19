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

test("public community endpoints stay unavailable before per-user ownership is implemented", async () => {
  const response = await cloudWorker.fetch(
    new Request("https://cloud.example/api/community", {
      headers: { Origin: ORIGIN }
    }),
    { MAIN_AUTH: { fetch: async () => new Response(null, { status: 200 }) } }
  );
  assert.equal(response.status, 404);
});

test("private cloud library requires a verified session", async () => {
  const response = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      headers: { Origin: ORIGIN, Authorization: "Bearer invalid-session" }
    }),
    { MAIN_AUTH: { fetch: async () => new Response(null, { status: 401 }) } }
  );
  assert.equal(response.status, 401);
  const data = await response.json();
  assert.deepEqual(data, { error: "Acesso protegido. Entre novamente no Lumi." });
  assert.doesNotMatch(JSON.stringify(data), /AUTH_UPSTREAM|AUTH_SERVICE_BINDING/);
});
