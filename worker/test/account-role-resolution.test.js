import test from "node:test";
import assert from "node:assert/strict";
import { resolveRequestAccount } from "../src/index.js";

function dbReturning(role) {
  return {
    prepare() {
      return { bind() { return { async first() {
        return {
          account_id: "account-test",
          display_name: "Test Account",
          email_normalized: "test@example.com",
          role,
          status: "active",
          plan_id: "free",
          owner_unlimited: 0,
          credit_balance: 0
        };
      } }; } };
    }
  };
}

test("request account resolver accepts an authenticated customer role", async () => {
  const account = await resolveRequestAccount("a".repeat(48), { LUMI_DB: dbReturning("customer") });
  assert.equal(account?.role, "customer");
  assert.equal(account?.id, "account-test");
});

test("request account resolver fails closed for unsupported roles", async () => {
  const account = await resolveRequestAccount("b".repeat(48), { LUMI_DB: dbReturning("administrator") });
  assert.equal(account, null);
});
