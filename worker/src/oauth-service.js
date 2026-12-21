import {
  createOAuthSecret,
  hashOAuthSecret,
  isAllowedOAuthRedirect,
  isValidOAuthClientId,
  normalizeOAuthScopes,
  verifyPkce
} from "./oauth-security.js";

const ACCESS_TTL_SECONDS = 600;
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30;
const CODE_TTL_SECONDS = 300;

function isoAfter(seconds, now = new Date()) {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

function validState(value) {
  return typeof value === "string" && value.length >= 16 && value.length <= 512 &&
    /^[A-Za-z0-9._~-]+$/.test(value);
}

async function hashState(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function changes(result) {
  return Number(result?.meta?.changes ?? result?.changes ?? 0);
}

function constantTimeStringEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

async function loadClient(db, clientId) {
  if (!isValidOAuthClientId(clientId)) return null;
  return db.prepare(
    "SELECT client_id, client_name, client_secret_hash, redirect_uris_json, allowed_scopes_json, is_confidential, status FROM lumi_oauth_clients WHERE client_id = ? LIMIT 1"
  ).bind(clientId).first();
}

async function authenticateClient(db, clientId, clientSecret) {
  const client = await loadClient(db, clientId);
  if (!client || client.status !== "active") return null;
  if (client.is_confidential === 1) {
    const suppliedHash = await hashOAuthSecret(clientSecret);
    if (!suppliedHash || !client.client_secret_hash || !constantTimeStringEqual(suppliedHash, client.client_secret_hash)) return null;
  }
  return client;
}

function clientConfiguration(client) {
  try {
    const redirects = JSON.parse(client.redirect_uris_json);
    const scopes = JSON.parse(client.allowed_scopes_json);
    if (!Array.isArray(redirects) || !Array.isArray(scopes)) return null;
    return { redirects, scopes };
  } catch {
    return null;
  }
}

function randomId() {
  return createOAuthSecret();
}

/**
 * Called only after the interactive Lumi Music session has been resolved and
 * the user has explicitly approved the displayed client name and scopes.
 * The caller must not derive accountId from request input.
 */
export async function createOAuthAuthorizationCode(db, {
  accountId, clientId, redirectUri, scopes, codeChallenge, codeChallengeMethod,
  state, consentGranted, now = new Date()
}) {
  if (!db || typeof accountId !== "string" || !accountId || consentGranted !== true ||
      !validState(state) || codeChallengeMethod !== "S256" ||
      typeof codeChallenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) {
    return { ok: false, error: "invalid_request" };
  }

  const client = await loadClient(db, clientId);
  if (!client || client.status !== "active") return { ok: false, error: "unauthorized_client" };
  const config = clientConfiguration(client);
  if (!config || !isAllowedOAuthRedirect(redirectUri, config.redirects)) {
    return { ok: false, error: "invalid_redirect_uri" };
  }
  const approvedScopes = normalizeOAuthScopes(scopes, config.scopes);
  if (!approvedScopes) return { ok: false, error: "invalid_scope" };

  const account = await db.prepare(
    "SELECT account_id FROM lumi_accounts WHERE account_id = ? AND status = 'active' LIMIT 1"
  ).bind(accountId).first();
  if (!account) return { ok: false, error: "access_denied" };

  const code = randomId();
  const codeHash = await hashOAuthSecret(code);
  const stateHash = await hashState(state);
  if (!codeHash || !stateHash) return { ok: false, error: "server_error" };

  const result = await db.prepare(
    "INSERT INTO lumi_oauth_authorization_codes (code_hash, client_id, account_id, redirect_uri, code_challenge, code_challenge_method, scopes_json, state_hash, expires_at) VALUES (?, ?, ?, ?, ?, 'S256', ?, ?, ?)"
  ).bind(codeHash, clientId, accountId, redirectUri, codeChallenge,
    JSON.stringify(approvedScopes), stateHash, isoAfter(CODE_TTL_SECONDS, now)).run();

  if (changes(result) !== 1) return { ok: false, error: "server_error" };
  return { ok: true, code, state, redirectUri, expiresIn: CODE_TTL_SECONDS };
}

/**
 * D1 batch executes as a transaction. A unique per-attempt consumed_by marker
 * makes all token inserts conditional on this request winning the one-time
 * authorization-code UPDATE. A losing concurrent exchange inserts no tokens.
 */
export async function exchangeOAuthAuthorizationCode(db, {
  clientId, clientSecret, code, redirectUri, codeVerifier, now = new Date()
}) {
  if (!db || typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code) ||
      typeof redirectUri !== "string") return { ok: false, error: "invalid_grant" };

  const client = await authenticateClient(db, clientId, clientSecret);
  if (!client) return { ok: false, error: "invalid_client" };
  const config = clientConfiguration(client);
  if (!config || !isAllowedOAuthRedirect(redirectUri, config.redirects)) {
    return { ok: false, error: "invalid_grant" };
  }

  const codeHash = await hashOAuthSecret(code);
  const record = await db.prepare(
    "SELECT c.code_hash, c.account_id, c.client_id, c.redirect_uri, c.code_challenge, c.code_challenge_method, c.scopes_json, c.expires_at, a.status AS account_status FROM lumi_oauth_authorization_codes c JOIN lumi_accounts a ON a.account_id = c.account_id WHERE c.code_hash = ? AND c.client_id = ? LIMIT 1"
  ).bind(codeHash, clientId).first();

  if (!record || record.account_status !== "active" || record.redirect_uri !== redirectUri ||
      record.expires_at <= now.toISOString() || !await verifyPkce(codeVerifier, record.code_challenge, record.code_challenge_method)) {
    return { ok: false, error: "invalid_grant" };
  }

  let scopes;
  try { scopes = normalizeOAuthScopes(JSON.parse(record.scopes_json), config.scopes); }
  catch { scopes = null; }
  if (!scopes) return { ok: false, error: "invalid_grant" };

  const accessToken = randomId();
  const refreshToken = randomId();
  const familyId = randomId();
  const consumeMarker = randomId();
  const accessHash = await hashOAuthSecret(accessToken);
  const refreshHash = await hashOAuthSecret(refreshToken);
  const timestamp = now.toISOString();

  const statements = [
    db.prepare(
      "UPDATE lumi_oauth_authorization_codes SET consumed_at = ?, consumed_by = ? WHERE code_hash = ? AND client_id = ? AND redirect_uri = ? AND consumed_at IS NULL AND expires_at > ? AND EXISTS (SELECT 1 FROM lumi_oauth_clients cl WHERE cl.client_id = ? AND cl.status = 'active') AND EXISTS (SELECT 1 FROM lumi_accounts a WHERE a.account_id = lumi_oauth_authorization_codes.account_id AND a.status = 'active')"
    ).bind(timestamp, consumeMarker, codeHash, clientId, redirectUri, timestamp, clientId),
    db.prepare(
      "INSERT INTO lumi_oauth_refresh_families (family_id, client_id, account_id, scopes_json, expires_at) SELECT ?, ?, account_id, ?, ? FROM lumi_oauth_authorization_codes WHERE code_hash = ? AND consumed_by = ?"
    ).bind(familyId, clientId, JSON.stringify(scopes), isoAfter(REFRESH_TTL_SECONDS, now), codeHash, consumeMarker),
    db.prepare(
      "INSERT INTO lumi_oauth_access_tokens (token_hash, client_id, account_id, scopes_json, family_id, expires_at) SELECT ?, ?, account_id, ?, ?, ? FROM lumi_oauth_authorization_codes WHERE code_hash = ? AND consumed_by = ?"
    ).bind(accessHash, clientId, JSON.stringify(scopes), familyId, isoAfter(ACCESS_TTL_SECONDS, now), codeHash, consumeMarker),
    db.prepare(
      "INSERT INTO lumi_oauth_refresh_tokens (token_hash, family_id, expires_at) SELECT ?, ?, ? FROM lumi_oauth_refresh_families WHERE family_id = ?"
    ).bind(refreshHash, familyId, isoAfter(REFRESH_TTL_SECONDS, now), familyId),
    db.prepare(
      "INSERT INTO lumi_oauth_grants (grant_id, client_id, account_id, scopes_json) SELECT ?, ?, account_id, ? FROM lumi_oauth_authorization_codes WHERE code_hash = ? AND consumed_by = ? ON CONFLICT(client_id, account_id) DO UPDATE SET scopes_json = excluded.scopes_json, revoked_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
    ).bind(randomId(), clientId, JSON.stringify(scopes), codeHash, consumeMarker)
  ];

  const result = await db.batch(statements);
  if (changes(result?.[0]) !== 1 || changes(result?.[1]) !== 1 ||
      changes(result?.[2]) !== 1 || changes(result?.[3]) !== 1 || changes(result?.[4]) !== 1) {
    return { ok: false, error: "invalid_grant" };
  }
  return {
    ok: true,
    tokenType: "Bearer",
    accessToken,
    expiresIn: ACCESS_TTL_SECONDS,
    refreshToken,
    scope: scopes.join(" ")
  };
}

/**
 * Refresh tokens are single-use. Reuse revokes the entire family, including
 * access tokens already issued from that family.
 */
export async function rotateOAuthRefreshToken(db, {
  clientId, clientSecret, refreshToken, now = new Date()
}) {
  if (!db || typeof refreshToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(refreshToken)) {
    return { ok: false, error: "invalid_grant" };
  }
  const client = await authenticateClient(db, clientId, clientSecret);
  if (!client) return { ok: false, error: "invalid_client" };

  const oldHash = await hashOAuthSecret(refreshToken);
  const record = await db.prepare(
    "SELECT t.token_hash, t.used_at, t.revoked_at, t.expires_at AS token_expires_at, f.family_id, f.account_id, f.scopes_json, f.expires_at AS family_expires_at, f.revoked_at AS family_revoked_at, g.grant_id AS grant_id, g.scopes_json AS grant_scopes_json, g.revoked_at AS grant_revoked_at, a.status AS account_status FROM lumi_oauth_refresh_tokens t JOIN lumi_oauth_refresh_families f ON f.family_id = t.family_id JOIN lumi_accounts a ON a.account_id = f.account_id LEFT JOIN lumi_oauth_grants g ON g.client_id = f.client_id AND g.account_id = f.account_id WHERE t.token_hash = ? AND f.client_id = ? LIMIT 1"
  ).bind(oldHash, clientId).first();
  if (!record) return { ok: false, error: "invalid_grant" };

  const timestamp = now.toISOString();
  if (record.used_at || record.revoked_at) {
    await revokeOAuthFamily(db, record.family_id, timestamp);
    return { ok: false, error: "invalid_grant" };
  }
  if (record.family_revoked_at || !record.grant_id || record.grant_revoked_at || record.account_status !== "active" ||
      record.token_expires_at <= timestamp || record.family_expires_at <= timestamp) {
    return { ok: false, error: "invalid_grant" };
  }

  let scopes;
  try { scopes = normalizeOAuthScopes(JSON.parse(record.scopes_json), JSON.parse(client.allowed_scopes_json)); }
  catch { scopes = null; }
  if (!scopes) return { ok: false, error: "invalid_grant" };
  let grantedScopes;
  try { grantedScopes = normalizeOAuthScopes(scopes, JSON.parse(record.grant_scopes_json)); }
  catch { grantedScopes = null; }
  if (!grantedScopes) return { ok: false, error: "invalid_grant" };

  const nextAccess = randomId();
  const nextRefresh = randomId();
  const marker = randomId();
  const accessHash = await hashOAuthSecret(nextAccess);
  const nextRefreshHash = await hashOAuthSecret(nextRefresh);
  const batch = await db.batch([
    db.prepare(
      "UPDATE lumi_oauth_refresh_tokens SET used_at = ?, consumed_by = ? WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? AND EXISTS (SELECT 1 FROM lumi_oauth_refresh_families f JOIN lumi_accounts a ON a.account_id = f.account_id LEFT JOIN lumi_oauth_grants g ON g.client_id = f.client_id AND g.account_id = f.account_id WHERE f.family_id = lumi_oauth_refresh_tokens.family_id AND f.revoked_at IS NULL AND f.expires_at > ? AND f.client_id = ? AND a.status = 'active' AND g.grant_id IS NOT NULL AND g.revoked_at IS NULL)"
    ).bind(timestamp, marker, oldHash, timestamp, timestamp, clientId),
    db.prepare(
      "INSERT INTO lumi_oauth_access_tokens (token_hash, client_id, account_id, scopes_json, family_id, expires_at) SELECT ?, f.client_id, f.account_id, f.scopes_json, f.family_id, ? FROM lumi_oauth_refresh_families f JOIN lumi_oauth_refresh_tokens old ON old.family_id = f.family_id WHERE old.token_hash = ? AND old.consumed_by = ?"
    ).bind(accessHash, isoAfter(ACCESS_TTL_SECONDS, now), oldHash, marker),
    db.prepare(
      "INSERT INTO lumi_oauth_refresh_tokens (token_hash, family_id, expires_at) SELECT ?, f.family_id, ? FROM lumi_oauth_refresh_families f JOIN lumi_oauth_refresh_tokens old ON old.family_id = f.family_id WHERE f.family_id = ? AND f.revoked_at IS NULL AND old.token_hash = ? AND old.consumed_by = ?"
    ).bind(nextRefreshHash, isoAfter(REFRESH_TTL_SECONDS, now), record.family_id, oldHash, marker)
  ]);
  if (changes(batch?.[0]) !== 1 || changes(batch?.[1]) !== 1 || changes(batch?.[2]) !== 1) {
    const latest = await db.prepare(
      "SELECT used_at, revoked_at FROM lumi_oauth_refresh_tokens WHERE token_hash = ? LIMIT 1"
    ).bind(oldHash).first();
    if (latest?.used_at && !latest.revoked_at) await revokeOAuthFamily(db, record.family_id, timestamp);
    return { ok: false, error: "invalid_grant" };
  }
  return {
    ok: true,
    tokenType: "Bearer",
    accessToken: nextAccess,
    expiresIn: ACCESS_TTL_SECONDS,
    refreshToken: nextRefresh,
    scope: scopes.join(" ")
  };
}

async function revokeOAuthFamily(db, familyId, timestamp = new Date().toISOString()) {
  await db.batch([
    db.prepare("UPDATE lumi_oauth_refresh_families SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id = ?")
      .bind(timestamp, familyId),
    db.prepare("UPDATE lumi_oauth_refresh_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id = ?")
      .bind(timestamp, familyId),
    db.prepare("UPDATE lumi_oauth_access_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id = ?")
      .bind(timestamp, familyId)
  ]);
}

export async function revokeOAuthToken(db, { clientId, clientSecret, token, now = new Date() }) {
  const client = await authenticateClient(db, clientId, clientSecret);
  if (!client) return { ok: false, error: "invalid_client" };
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    // RFC 7009: invalid tokens are intentionally indistinguishable from success.
    return { ok: true };
  }
  const hash = await hashOAuthSecret(token);
  const refresh = await db.prepare(
    "SELECT f.family_id FROM lumi_oauth_refresh_tokens t JOIN lumi_oauth_refresh_families f ON f.family_id = t.family_id WHERE t.token_hash = ? AND f.client_id = ? LIMIT 1"
  ).bind(hash, clientId).first();
  if (refresh) {
    await revokeOAuthFamily(db, refresh.family_id, now.toISOString());
    return { ok: true };
  }
  await db.prepare(
    "UPDATE lumi_oauth_access_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE token_hash = ? AND client_id = ?"
  ).bind(now.toISOString(), hash, clientId).run();
  return { ok: true };
}

export async function resolveOAuthAccessToken(db, token, requiredScopes = [], now = new Date()) {
  if (!db || typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      !Array.isArray(requiredScopes) || requiredScopes.some(scope => typeof scope !== "string")) return null;
  const hash = await hashOAuthSecret(token);
  const row = await db.prepare(
    "SELECT t.account_id, t.client_id, t.scopes_json, t.expires_at, t.revoked_at, f.revoked_at AS family_revoked_at, g.grant_id AS grant_id, g.scopes_json AS grant_scopes_json, g.revoked_at AS grant_revoked_at, a.role, a.status AS account_status, c.status AS client_status, c.allowed_scopes_json FROM lumi_oauth_access_tokens t JOIN lumi_accounts a ON a.account_id = t.account_id JOIN lumi_oauth_clients c ON c.client_id = t.client_id LEFT JOIN lumi_oauth_refresh_families f ON f.family_id = t.family_id LEFT JOIN lumi_oauth_grants g ON g.client_id = t.client_id AND g.account_id = t.account_id WHERE t.token_hash = ? LIMIT 1"
  ).bind(hash).first();
  if (!row || row.revoked_at || row.family_revoked_at || !row.grant_id || row.grant_revoked_at ||
      row.account_status !== "active" || row.client_status !== "active" ||
      row.expires_at <= now.toISOString()) return null;
  let scopes;
  try { scopes = JSON.parse(row.scopes_json); }
  catch { return null; }
  if (!Array.isArray(scopes) || requiredScopes.some(scope => !scopes.includes(scope))) return null;
  let clientScopes;
  let grantScopes;
  try {
    clientScopes = normalizeOAuthScopes(scopes, JSON.parse(row.allowed_scopes_json));
    grantScopes = normalizeOAuthScopes(scopes, JSON.parse(row.grant_scopes_json));
  } catch {
    return null;
  }
  if (!clientScopes || !grantScopes) return null;
  return {
    accountId: row.account_id,
    role: row.role,
    clientId: row.client_id,
    scopes
  };
}

/** Revoke the user's authorization grant for one connected client. */
export async function revokeOAuthGrant(db, { accountId, clientId, now = new Date() }) {
  if (!db || typeof accountId !== "string" || !accountId || !isValidOAuthClientId(clientId)) {
    return { ok: false, error: "invalid_request" };
  }
  const timestamp = now.toISOString();
  const result = await db.batch([
    db.prepare(
      "UPDATE lumi_oauth_grants SET revoked_at = COALESCE(revoked_at, ?), updated_at = ? WHERE account_id = ? AND client_id = ? AND revoked_at IS NULL"
    ).bind(timestamp, timestamp, accountId, clientId),
    db.prepare(
      "UPDATE lumi_oauth_refresh_families SET revoked_at = COALESCE(revoked_at, ?) WHERE account_id = ? AND client_id = ?"
    ).bind(timestamp, accountId, clientId),
    db.prepare(
      "UPDATE lumi_oauth_refresh_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id IN (SELECT family_id FROM lumi_oauth_refresh_families WHERE account_id = ? AND client_id = ?)"
    ).bind(timestamp, accountId, clientId),
    db.prepare(
      "UPDATE lumi_oauth_access_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE account_id = ? AND client_id = ?"
    ).bind(timestamp, accountId, clientId)
  ]);
  return { ok: true, revoked: changes(result?.[0]) > 0 };
}

/** Safe metadata for the authenticated consent screen; never returns secrets. */
export async function getOAuthClientAuthorizationDetails(db, {
  clientId, redirectUri, scopes
}) {
  const client = await loadClient(db, clientId);
  if (!client || client.status !== "active") return { ok: false, error: "unauthorized_client" };
  const config = clientConfiguration(client);
  if (!config || !isAllowedOAuthRedirect(redirectUri, config.redirects)) {
    return { ok: false, error: "invalid_redirect_uri" };
  }
  const requestedScopes = normalizeOAuthScopes(scopes, config.scopes);
  if (!requestedScopes) return { ok: false, error: "invalid_scope" };
  return {
    ok: true,
    client: { id: client.client_id, name: client.client_name },
    redirectUri,
    scopes: requestedScopes
  };
}
