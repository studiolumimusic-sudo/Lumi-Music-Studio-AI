import test from "node:test";
import assert from "node:assert/strict";
import {
  PASSWORD_ITERATIONS,
  createAccountSession,
  createOpaqueToken,
  hashPassword,
  hashToken,
  normalizeEmail,
  resolveAccountSession,
  verifyPassword
} from "../src/account-auth.js";

test("customer passwords use salted PBKDF2 hashes and verify without storing plaintext", async () => {
  const stored = await hashPassword("correct horse battery staple");
  assert.equal(stored.passwordIterations, PASSWORD_ITERATIONS);
  assert.notEqual(stored.passwordHash, "correct horse battery staple");
  assert.equal(await verifyPassword("correct horse battery staple", stored), true);
  assert.equal(await verifyPassword("wrong password", stored), false);
  assert.notEqual((await hashPassword("correct horse battery staple")).passwordHash, stored.passwordHash);
});

test("email normalization validates and canonicalizes addresses", () => {
  assert.equal(normalizeEmail("  Person+Music@Example.COM "), "person+music@example.com");
  assert.equal(normalizeEmail("not-an-email"), "");
  assert.equal(normalizeEmail("x".repeat(260) + "@example.com"), "");
});

test("opaque account tokens have high entropy and are stored only as SHA-256 digests", async () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();
  assert.notEqual(first, second);
  assert.ok(first.length >= 40);
  assert.equal((await hashToken(first)).length, 64);
  assert.notEqual(await hashToken(first), await hashToken(second));
  assert.equal(await hashToken("short"), "");
});

test("account sessions persist only token hashes and resolve account-scoped identity", async () => {
  let inserted = null;
  let lookup = null;
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() { inserted = { sql, values }; return { success: true }; },
            async first() {
              lookup = { sql, values };
              return {
                account_id: "customer-123",
                display_name: "Cliente Lumi",
                email_normalized: "cliente@example.com",
                role: "customer",
                status: "active",
                plan_id: "free",
                owner_unlimited: 0,
                credit_balance: 55
              };
            }
          };
        }
      };
    }
  };
  const now = new Date("2026-12-19T00:00:00.000Z");
  const session = await createAccountSession(db, "customer-123", now);
  assert.ok(session.token);
  assert.equal(inserted.values[0], await hashToken(session.token));
  assert.notEqual(inserted.values[0], session.token);
  assert.equal(session.expiresAt, "2026-12-19T08:00:00.000Z");
  const account = await resolveAccountSession(db, session.token, now);
  assert.equal(account.id, "customer-123");
  assert.equal(account.role, "customer");
  assert.equal(account.internalCreditsUnlimited, false);
  assert.equal(account.creditBalance, 55);
  assert.equal(lookup.values[0], await hashToken(session.token));
});
