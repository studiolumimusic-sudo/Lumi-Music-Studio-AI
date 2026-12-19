import test from "node:test";
import assert from "node:assert/strict";
import {
  createOwnerSession,
  resolveOwnerSession,
  revokeOwnerSession
} from "../src/account-auth.js";

function ownerSessionDb() {
  const sessions = new Map();
  let activeAuthVersion = 1;
  return {
    sessions,
    setAuthVersion(value) { activeAuthVersion = value; },
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              if (sql.includes("FROM lumi_accounts")) {
                return values[0] === "lumi-owner-v1"
                  ? { account_id: "lumi-owner-v1" }
                  : null;
              }
              if (sql.includes("FROM lumi_account_sessions")) {
                const [hash, version, now] = values;
                const row = sessions.get(hash);
                if (!row || row.auth_version !== version || row.revoked_at || row.expires_at <= now) return null;
                return {
                  account_id: "lumi-owner-v1",
                  display_name: "Lumi Owner",
                  email_normalized: null,
                  role: "owner",
                  status: "active",
                  plan_id: "owner",
                  owner_unlimited: 1,
                  credit_balance: 0
                };
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO lumi_account_sessions")) {
                const [token_hash, account_id, expires_at, created_at, auth_version] = values;
                sessions.set(token_hash, { account_id, expires_at, created_at, auth_version, revoked_at: null });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE lumi_account_sessions")) {
                const [revoked_at, token_hash] = values;
                const row = sessions.get(token_hash);
                if (row && !row.revoked_at) {
                  row.revoked_at = revoked_at;
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              return { meta: { changes: 0 } };
            }
          };
        }
      };
    }
  };
}

test("owner session is opaque and resolves only as the seeded owner", async () => {
  const db = ownerSessionDb();
  const session = await createOwnerSession(db, new Date(), 1);
  assert.equal(typeof session.token, "string");
  assert.ok(session.token.length >= 40);
  const account = await resolveOwnerSession(db, session.token, new Date(), 1);
  assert.equal(account?.id, "lumi-owner-v1");
  assert.equal(account?.role, "owner");
  assert.equal(account?.internalCreditsUnlimited, true);
});

test("owner logout revokes the current session immediately", async () => {
  const db = ownerSessionDb();
  const session = await createOwnerSession(db);
  assert.ok(await resolveOwnerSession(db, session.token, new Date(), 1));
  assert.equal(await revokeOwnerSession(db, session.token), true);
  assert.equal(await resolveOwnerSession(db, session.token, new Date(), 1), null);
});

test("owner session creation fails closed if the seeded owner account is unavailable", async () => {
  const db = {
    prepare() {
      return { bind() { return { async first() { return null; } }; } };
    }
  };
  await assert.rejects(() => createOwnerSession(db), /OWNER_ACCOUNT_NOT_READY/);
});

test("Owner password rotation version invalidates every older Owner session", async () => {
  const db = ownerSessionDb();
  const first = await createOwnerSession(db, new Date(), 1);
  assert.ok(await resolveOwnerSession(db, first.token, new Date(), 1));
  assert.equal(await resolveOwnerSession(db, first.token, new Date(), 2), null);
  const second = await createOwnerSession(db, new Date(), 2);
  assert.ok(await resolveOwnerSession(db, second.token, new Date(), 2));
  assert.equal(await resolveOwnerSession(db, second.token, new Date(), 1), null);
});
