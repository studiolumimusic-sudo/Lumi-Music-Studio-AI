import test from "node:test";
import assert from "node:assert/strict";
import { allowRateLimit } from "./index.js";

test("rate limiter fails closed when binding is missing", async () => {
  assert.equal(await allowRateLimit({}, "test:key"), false);
});

test("rate limiter fails closed when binding has no limit method", async () => {
  assert.equal(await allowRateLimit({ CREATE_RATE_LIMITER: {} }, "test:key"), false);
});

test("rate limiter fails closed when provider throws", async () => {
  const env = { CREATE_RATE_LIMITER: { limit: async () => { throw new Error("unavailable"); } } };
  assert.equal(await allowRateLimit(env, "test:key"), false);
});

test("rate limiter denies unsuccessful decisions", async () => {
  const env = { CREATE_RATE_LIMITER: { limit: async () => ({ success: false }) } };
  assert.equal(await allowRateLimit(env, "test:key"), false);
});

test("rate limiter allows only explicit success", async () => {
  let receivedKey = "";
  const env = { CREATE_RATE_LIMITER: { limit: async ({ key }) => { receivedKey = key; return { success: true }; } } };
  assert.equal(await allowRateLimit(env, "test:key"), true);
  assert.equal(receivedKey, "test:key");
});
