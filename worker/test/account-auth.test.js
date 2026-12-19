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
  const updates = [];
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() { if (sql.includes("INSERT INTO lumi_account_sessions")) inserted = { sql, values }; else updates.push({ sql, values }); return { success: true }; },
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
  assert.equal(session.expiresAt, "2027-01-18T00:00:00.000Z");
  const account = await resolveAccountSession(db, session.token, now);
  assert.equal(account.id, "customer-123");
  assert.equal(account.role, "customer");
  assert.equal(account.internalCreditsUnlimited, false);
  assert.equal(account.creditBalance, 55);
  assert.equal(lookup.values[0], await hashToken(session.token));
  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /UPDATE lumi_account_sessions SET expires_at/);
  assert.equal(updates[0].values[0], "2027-01-18T00:00:00.000Z");
  assert.equal(updates[0].values[1], await hashToken(session.token));
});

test("customer invitation is bound to a normalized email and is single-use", async () => {
  let stored = null;
  const db = {
    prepare(sql) {
      return { bind(...values) {
        return {
          async first() { return { plan_id: "free" }; },
          async run() { stored = { sql, values }; return { meta: { changes: 1 } }; }
        };
      }};
    }
  };
  const { createInvitation } = await import("../src/account-auth.js");
  const invitation = await createInvitation(db, {
    createdBy: "lumi-owner-v1",
    invitedEmail: "Client@Example.com",
    now: new Date("2026-12-19T00:00:00.000Z")
  });
  assert.equal(invitation.ok, true);
  assert.equal(invitation.invitedEmail, "client@example.com");
  assert.equal(stored.values[0], await hashToken(invitation.token));
  assert.notEqual(stored.values[0], invitation.token);
  assert.equal(invitation.expiresAt, "2026-12-26T00:00:00.000Z");
});

test("customer registration consumes a matching invite and creates a pending account", async () => {
  const inviteToken = createOpaqueToken();
  let batchStatements = null;
  const db = {
    prepare(sql) {
      return { bind(...values) {
        return {
          values,
          async first() {
            if (sql.includes("lumi_account_invites")) return {
              token_hash: await hashToken(inviteToken),
              invited_email: "client@example.com",
              plan_id: "free"
            };
            return null;
          }
        };
      }};
    },
    async batch(statements) {
      batchStatements = statements;
      return [{ meta: { changes: 1 } }, { meta: { changes: 1 } }];
    }
  };
  const { registerCustomer } = await import("../src/account-auth.js");
  const result = await registerCustomer(db, {
    inviteToken,
    email: "Client@Example.com",
    displayName: "Cliente",
    password: "a strong customer password",
    now: new Date("2026-12-19T00:00:00.000Z")
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, "pending");
  assert.equal(batchStatements.length, 2);
  assert.equal(batchStatements[1].values[1], "client@example.com");
  assert.notEqual(batchStatements[1].values[4], "a strong customer password");
});

test("customer generation reservations are idempotent and enforce balance before provider use", async () => {
  const { reserveGenerationCredits } = await import("../src/account-auth.js");
  let batchCalls = 0;
  const db = {
    prepare(sql) {
      return { bind(...values) {
        return {
          async first() {
            if (sql.includes("lumi_generation_charges")) return null;
            if (sql.includes("SUM(delta)")) return { balance: 60 };
            return null;
          }
        };
      }};
    },
    async batch() {
      batchCalls++;
      return [{ meta: { changes: 1 } }, { meta: { changes: 1 } }];
    }
  };
  const result = await reserveGenerationCredits(db, {
    accountId: "customer-123",
    engineId: "musicapi",
    credits: 20,
    idempotencyKey: "generation-test-0002"
  });
  assert.equal(result.ok, true);
  assert.equal(result.balance, 60);
  assert.equal(batchCalls, 1);
});

test("customer password change verifies the current password and stores a fresh hash", async () => {
  const previous = await hashPassword("old customer password 123");
  let updated = null;
  const db = {
    prepare(sql) {
      return { bind(...values) {
        return {
          async first() {
            if (sql.includes("SELECT password_hash")) return {
              password_hash: previous.passwordHash,
              password_salt: previous.passwordSalt,
              password_iterations: previous.passwordIterations
            };
            return null;
          },
          async run() { updated = values; return { meta: { changes: 1 } }; }
        };
      }};
    }
  };
  const { changeCustomerPassword } = await import("../src/account-auth.js");
  const result = await changeCustomerPassword(db, {
    accountId: "customer-123",
    currentPassword: "old customer password 123",
    newPassword: "new customer password 456",
    now: new Date("2026-12-19T00:00:00.000Z")
  });
  assert.equal(result.ok, true);
  assert.notEqual(updated[0], previous.passwordHash);
  assert.equal(updated[4], "customer-123");
});

test("customer password change rejects a wrong current password without updating", async () => {
  const previous = await hashPassword("old customer password 123");
  let updated = false;
  const db = {
    prepare(sql) {
      return { bind() {
        return {
          async first() {
            if (sql.includes("SELECT password_hash")) return {
              password_hash: previous.passwordHash,
              password_salt: previous.passwordSalt,
              password_iterations: previous.passwordIterations
            };
            return null;
          },
          async run() { updated = true; return { meta: { changes: 1 } }; }
        };
      }};
    }
  };
  const { changeCustomerPassword } = await import("../src/account-auth.js");
  const result = await changeCustomerPassword(db, {
    accountId: "customer-123",
    currentPassword: "wrong current password 123",
    newPassword: "new customer password 456"
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "CURRENT_PASSWORD_INVALID");
  assert.equal(updated, false);
});
