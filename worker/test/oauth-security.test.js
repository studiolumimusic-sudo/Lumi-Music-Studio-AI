import test from "node:test";
import assert from "node:assert/strict";
import {
  createOAuthSecret, isValidOAuthClientId, normalizeOAuthScopes,
  isAllowedOAuthRedirect, isValidPkceVerifier, createPkceChallenge,
  verifyPkce, hashOAuthSecret, parseBearerToken, oauthNoStoreHeaders
} from "../src/oauth-security.js";

test("OAuth secrets are high entropy URL-safe opaque values", () => {
  const secret = createOAuthSecret();
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(secret, createOAuthSecret());
});

test("client IDs and scopes are strictly validated", () => {
  assert.equal(isValidOAuthClientId("client_id_1234567890"), true);
  assert.equal(isValidOAuthClientId("short"), false);
  assert.deepEqual(normalizeOAuthScopes(["music:generate", "profile:read"], ["profile:read", "music:generate"]), ["music:generate", "profile:read"]);
  assert.equal(normalizeOAuthScopes(["admin:all"], ["profile:read"]), null);
  assert.equal(normalizeOAuthScopes(["music:generate", "music:generate"], ["music:generate"]), null);
  assert.equal(normalizeOAuthScopes(["music:generate"], ["music:generate", 7]), null);
});

test("redirect URI must exactly match a registered HTTPS URI", () => {
  const allowed = ["https://studio.example.com/oauth/callback"];
  assert.equal(isAllowedOAuthRedirect(allowed[0], allowed), true);
  assert.equal(isAllowedOAuthRedirect("https://studio.example.com.evil.test/oauth/callback", allowed), false);
  assert.equal(isAllowedOAuthRedirect("http://studio.example.com/oauth/callback", allowed), false);
  assert.equal(isAllowedOAuthRedirect("https://user:pass@studio.example.com/oauth/callback", allowed), false);
  assert.equal(isAllowedOAuthRedirect("https://studio.example.com/oauth/callback?next=https://evil.test", allowed), false);
  assert.equal(isAllowedOAuthRedirect("https://studio.example.com:443/oauth/callback", allowed), false);
  assert.equal(isAllowedOAuthRedirect("https://studio.example.com/oauth/callback", ["https://studio.example.com:443/oauth/callback"]), false);
  assert.equal(isAllowedOAuthRedirect("https://studio.example.com/oauth/callback/", allowed), false);
});

test("PKCE accepts S256 only and rejects malformed verifier/challenge", async () => {
  const verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ012";
  assert.equal(isValidPkceVerifier(verifier), true);
  const challenge = await createPkceChallenge(verifier);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await verifyPkce(verifier, challenge, "S256"), true);
  assert.equal(await verifyPkce(verifier + "x", challenge, "S256"), false);
  assert.equal(await verifyPkce(verifier, challenge, "plain"), false);
  assert.equal(await verifyPkce("short", challenge, "S256"), false);
});

test("OAuth secrets are stored as SHA-256 hashes, never plaintext", async () => {
  const secret = createOAuthSecret();
  const hash = await hashOAuthSecret(secret);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, secret);
  assert.equal(await hashOAuthSecret("short"), "");
});

test("bearer parser accepts only exact opaque token shape", () => {
  const token = createOAuthSecret();
  assert.equal(parseBearerToken("Bearer " + token), token);
  assert.equal(parseBearerToken("bearer " + token), "");
  assert.equal(parseBearerToken("Bearer token"), "");
  assert.equal(parseBearerToken("Bearer " + token + " extra"), "");
});

test("OAuth responses carry no-store headers", () => {
  assert.deepEqual(oauthNoStoreHeaders(), { "Cache-Control": "no-store", Pragma: "no-cache" });
});
