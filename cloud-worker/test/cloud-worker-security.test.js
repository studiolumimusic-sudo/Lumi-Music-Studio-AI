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

test("cloud library scopes every query to the verified account id", async () => {
  const bindings = [];
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          bindings.push({ sql, values });
          return { async all() { return { results: [] }; } };
        }
      };
    }
  };
  const response = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      headers: { Origin: ORIGIN, Authorization: "Bearer customer-session-token" }
    }),
    {
      MAIN_AUTH: {
        fetch: async () => new Response(JSON.stringify({
          ok: true,
          account: { id: "customer-123", role: "customer" }
        }), { status: 200, headers: { "Content-Type": "application/json" } })
      },
      LUMI_DB: db
    }
  );
  assert.equal(response.status, 200);
  assert.equal(bindings.length, 1);
  assert.equal(bindings[0].values[0], "customer-123");
});


test("cloud library rejects verified sessions with an unsupported account role", async () => {
  let databaseTouched = false;
  const response = await cloudWorker.fetch(
    new Request("https://cloud.example/api/cloud/projects", {
      headers: { Origin: ORIGIN, Authorization: "Bearer malformed-role-session" }
    }),
    {
      MAIN_AUTH: {
        fetch: async () => new Response(JSON.stringify({
          ok: true,
          account: { id: "unexpected-role-account", role: "administrator" }
        }), { status: 200, headers: { "Content-Type": "application/json" } })
      },
      LUMI_DB: { prepare() { databaseTouched = true; throw new Error("must not query data"); } }
    }
  );
  assert.equal(response.status, 401);
  assert.equal(databaseTouched, false);
});
