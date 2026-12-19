const encoder = new TextEncoder();
export const PASSWORD_ITERATIONS = 210000;
// Rolling 30-day inactivity window; active sessions are extended on each authenticated request.
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function encodeBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function bytesToHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

export function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "";
  return email;
}

export function createOpaqueToken() {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token) {
  if (typeof token !== "string" || token.length < 32 || token.length > 256) return "";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashPassword(password, saltBytes = crypto.getRandomValues(new Uint8Array(16)), iterations = PASSWORD_ITERATIONS) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new TypeError("A senha deve ter entre 12 e 128 caracteres.");
  }
  if (!(saltBytes instanceof Uint8Array) || saltBytes.length !== 16) {
    throw new TypeError("Salt de senha inválido.");
  }
  if (!Number.isSafeInteger(iterations) || iterations < 100000 || iterations > 1000000) {
    throw new TypeError("Custo de derivação de senha inválido.");
  }
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: saltBytes,
    iterations,
    hash: "SHA-256"
  }, key, 256);
  return {
    passwordHash: encodeBase64Url(new Uint8Array(derived)),
    passwordSalt: encodeBase64Url(saltBytes),
    passwordIterations: iterations
  };
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || !stored ||
      !Number.isSafeInteger(stored.passwordIterations) || stored.passwordIterations < 100000 || stored.passwordIterations > 1000000 ||
      typeof stored.passwordHash !== "string" || typeof stored.passwordSalt !== "string") return false;
  try {
    const salt = decodeBase64Url(stored.passwordSalt);
    if (salt.length !== 16) return false;
    const calculated = await hashPassword(password, salt, stored.passwordIterations);
    return constantTimeEqual(
      decodeBase64Url(calculated.passwordHash),
      decodeBase64Url(stored.passwordHash)
    );
  } catch {
    return false;
  }
}

export async function createAccountSession(db, accountId, now = new Date()) {
  const token = createOpaqueToken();
  const tokenHash = await hashToken(token);
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare(
    "INSERT INTO lumi_account_sessions (token_hash, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).bind(tokenHash, accountId, expiresAt, createdAt).run();
  return { token, expiresAt };
}

export async function resolveAccountSession(db, token, now = new Date()) {
  const tokenHash = await hashToken(token);
  if (!tokenHash) return null;
  const row = await db.prepare(`
    SELECT a.account_id, a.display_name, a.email_normalized, a.role, a.status, a.plan_id,
           p.owner_unlimited,
           COALESCE((SELECT SUM(delta) FROM lumi_credit_ledger WHERE account_id = a.account_id), 0) AS credit_balance
    FROM lumi_account_sessions s
    JOIN lumi_accounts a ON a.account_id = s.account_id
    JOIN lumi_plans p ON p.plan_id = a.plan_id
    WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND a.status = 'active'
    LIMIT 1
  `).bind(tokenHash, now.toISOString()).first();
  if (!row) return null;
  const renewedExpiry = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  const renewal = db.prepare("UPDATE lumi_account_sessions SET expires_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
    .bind(renewedExpiry, tokenHash);
  if (typeof renewal.run === "function") {
    try { await renewal.run(); } catch { /* A renewal failure must not invalidate an otherwise valid session. */ }
  }
  return {
    id: row.account_id,
    displayName: row.display_name,
    email: row.email_normalized,
    role: row.role,
    status: row.status,
    plan: row.plan_id,
    internalCreditsUnlimited: row.owner_unlimited === 1,
    creditBalance: Number(row.credit_balance) || 0
  };
}

export async function createInvitation(db, { createdBy, invitedEmail = null, planId = "free", expiresInHours = 168, now = new Date() }) {
  const email = normalizeEmail(invitedEmail);
  if (!email) return { ok: false, code: "INVALID_EMAIL" };
  if (planId !== "free") return { ok: false, code: "PLAN_NOT_AVAILABLE" };
  const plan = await db.prepare("SELECT plan_id FROM lumi_plans WHERE plan_id = ? AND status = 'active'").bind(planId).first();
  if (!plan) return { ok: false, code: "PLAN_NOT_AVAILABLE" };
  const hours = Number.isSafeInteger(expiresInHours) ? Math.min(168, Math.max(1, expiresInHours)) : 168;
  const token = createOpaqueToken();
  const tokenHash = await hashToken(token);
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
  await db.prepare(
    "INSERT INTO lumi_account_invites (token_hash, created_by, invited_email, plan_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(tokenHash, createdBy, email, planId, expiresAt, createdAt).run();
  return { ok: true, token, expiresAt, invitedEmail: email, planId };
}

export async function registerCustomer(db, { inviteToken, email: rawEmail, displayName, password, now = new Date() }) {
  const email = normalizeEmail(rawEmail);
  const name = typeof displayName === "string" ? displayName.trim() : "";
  if (!email || name.length < 2 || name.length > 80 ||
      typeof password !== "string" || password.length < 12 || password.length > 128) {
    return { ok: false, code: "INVALID_REGISTRATION" };
  }
  const tokenHash = await hashToken(inviteToken);
  if (!tokenHash) return { ok: false, code: "INVITE_INVALID" };
  const invite = await db.prepare(`
    SELECT i.token_hash, i.invited_email, i.plan_id
    FROM lumi_account_invites i
    JOIN lumi_plans p ON p.plan_id = i.plan_id
    WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ? AND p.status = 'active'
      AND i.invited_email = ?
    LIMIT 1
  `).bind(tokenHash, now.toISOString(), email).first();
  if (!invite) return { ok: false, code: "INVITE_INVALID" };
  const accountId = crypto.randomUUID();
  const credentials = await hashPassword(password);
  const timestamp = now.toISOString();
  try {
    const results = await db.batch([
      db.prepare(`
        UPDATE lumi_account_invites
        SET used_at = ?, used_by = ?
        WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
          AND invited_email = ?
      `).bind(timestamp, accountId, tokenHash, timestamp, email),
      db.prepare(`
        INSERT INTO lumi_accounts (
          account_id, email_normalized, display_name, role, status, plan_id,
          password_hash, password_salt, password_iterations, created_at, updated_at
        )
        SELECT ?, ?, ?, 'customer', 'pending', ?, ?, ?, ?, ?, ?
        WHERE EXISTS (
          SELECT 1 FROM lumi_account_invites
          WHERE token_hash = ? AND used_at = ? AND used_by = ?
        )
      `).bind(
        accountId, email, name, invite.plan_id, credentials.passwordHash,
        credentials.passwordSalt, credentials.passwordIterations, timestamp, timestamp,
        tokenHash, timestamp, accountId
      )
    ]);
    if ((results?.[0]?.meta?.changes || 0) !== 1 || (results?.[1]?.meta?.changes || 0) !== 1) {
      return { ok: false, code: "INVITE_INVALID" };
    }
    return { ok: true, accountId, status: "pending" };
  } catch {
    return { ok: false, code: "INVITE_INVALID" };
  }
}

export async function loginCustomer(db, { email: rawEmail, password, now = new Date() }) {
  const email = normalizeEmail(rawEmail);
  if (!email || typeof password !== "string" || password.length > 128) {
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }
  if (password.length < 12) {
    await hashPassword(password.padEnd(12, "x"));
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }
  const row = await db.prepare(`
    SELECT account_id, display_name, email_normalized, role, status, plan_id,
           password_hash, password_salt, password_iterations
    FROM lumi_accounts
    WHERE email_normalized = ? AND role = 'customer'
    LIMIT 1
  `).bind(email).first();
  if (!row) {
    await hashPassword(password.slice(0, 128).padEnd(12, "x"));
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }
  const valid = await verifyPassword(password, {
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    passwordIterations: row.password_iterations
  });
  if (!valid) return { ok: false, code: "INVALID_CREDENTIALS" };
  if (row.status !== "active") return { ok: false, code: "ACCOUNT_NOT_ACTIVE" };
  const session = await createAccountSession(db, row.account_id, now);
  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    account: {
      id: row.account_id,
      displayName: row.display_name,
      email: row.email_normalized,
      role: row.role,
      plan: row.plan_id,
      internalCreditsUnlimited: false
    }
  };
}

export async function revokeAccountSession(db, token, now = new Date()) {
  const tokenHash = await hashToken(token);
  if (!tokenHash) return false;
  const result = await db.prepare(
    "UPDATE lumi_account_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL"
  ).bind(now.toISOString(), tokenHash).run();
  return (result?.meta?.changes || 0) > 0;
}

export async function getAccountCreditBalance(db, accountId) {
  const row = await db.prepare(
    "SELECT COALESCE(SUM(delta), 0) AS balance FROM lumi_credit_ledger WHERE account_id = ?"
  ).bind(accountId).first();
  return Math.max(0, Number(row?.balance) || 0);
}

export async function grantAccountCredits(db, { accountId, amount, idempotencyKey, createdBy, now = new Date() }) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000 ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9:_-]{8,120}$/.test(idempotencyKey)) {
    return { ok: false, code: "INVALID_CREDIT_GRANT" };
  }
  const account = await db.prepare(
    "SELECT account_id FROM lumi_accounts WHERE account_id = ? AND role = 'customer' AND status = 'active'"
  ).bind(accountId).first();
  if (!account) return { ok: false, code: "ACCOUNT_NOT_FOUND" };
  try {
    await db.prepare(`
      INSERT INTO lumi_credit_ledger (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
      VALUES (?, ?, ?, 'grant', NULL, ?, ?, ?)
    `).bind(crypto.randomUUID(), accountId, amount, "grant:" + idempotencyKey, createdBy, now.toISOString()).run();
  } catch {
    return { ok: false, code: "DUPLICATE_CREDIT_GRANT" };
  }
  return { ok: true, balance: await getAccountCreditBalance(db, accountId) };
}

export async function reserveOwnerGenerationRequest(db, {
  accountId, engineId, idempotencyKey, requestHash, now = new Date()
}) {
  if (accountId !== "lumi-owner-v1" ||
      typeof engineId !== "string" || !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(engineId) ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9:_-]{8,120}$/.test(idempotencyKey) ||
      typeof requestHash !== "string" || !/^[a-f0-9]{64}$/.test(requestHash)) {
    return { ok: false, code: "INVALID_OWNER_GENERATION_REQUEST" };
  }
  let ledger;
  try {
    ledger = await db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
    ).bind("lumi_owner_generation_requests").first();
  } catch {
    return { ok: false, code: "OWNER_GENERATION_LEDGER_UNAVAILABLE" };
  }
  if (!ledger) return { ok: false, code: "OWNER_GENERATION_LEDGER_UNAVAILABLE" };
  const requestId = crypto.randomUUID();
  const timestamp = now.toISOString();
  try {
    const result = await db.prepare(`
      INSERT INTO lumi_owner_generation_requests
        (request_id, account_id, idempotency_key, request_hash, engine_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'submitting', ?, ?)
    `).bind(requestId, accountId, idempotencyKey, requestHash, engineId, timestamp, timestamp).run();
    if ((result?.meta?.changes || 0) !== 1) {
      return { ok: false, code: "OWNER_GENERATION_REQUEST_NOT_RESERVED" };
    }
    return { ok: true, requestId };
  } catch {
    return { ok: false, code: "DUPLICATE_OR_UNAVAILABLE_OWNER_GENERATION_LEDGER" };
  }
}

export async function updateOwnerGenerationRequest(db, {
  accountId, requestId, status, taskId = null, now = new Date()
}) {
  if (accountId !== "lumi-owner-v1" ||
      typeof requestId !== "string" ||
      !["pending", "unknown", "failed"].includes(status) ||
      (taskId !== null && (typeof taskId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(taskId)))) {
    return false;
  }
  const result = await db.prepare(`
    UPDATE lumi_owner_generation_requests
    SET status = ?, provider_task_id = ?, updated_at = ?
    WHERE request_id = ? AND account_id = ? AND status = 'submitting'
  `).bind(status, taskId, now.toISOString(), requestId, accountId).run();
  return (result?.meta?.changes || 0) === 1;
}

export async function reserveGenerationCredits(db, { accountId, engineId, credits, idempotencyKey, now = new Date() }) {
  if (!Number.isSafeInteger(credits) || credits < 1 ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9:_-]{8,120}$/.test(idempotencyKey)) {
    return { ok: false, code: "INVALID_GENERATION_RESERVATION" };
  }
  const existing = await db.prepare(
    "SELECT charge_id FROM lumi_generation_charges WHERE idempotency_key = ? LIMIT 1"
  ).bind(idempotencyKey).first();
  if (existing) return { ok: false, code: "DUPLICATE_GENERATION_REQUEST" };
  const chargeId = crypto.randomUUID();
  const debitKey = "generation:" + idempotencyKey;
  const timestamp = now.toISOString();
  try {
    const results = await db.batch([
      db.prepare(`
        INSERT INTO lumi_credit_ledger (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
        SELECT ?, ?, ?, 'generation', ?, ?, ?, ?
        WHERE (SELECT COALESCE(SUM(delta), 0) FROM lumi_credit_ledger WHERE account_id = ?) >= ?
      `).bind(crypto.randomUUID(), accountId, -credits, chargeId, debitKey, accountId, timestamp, accountId, credits),
      db.prepare(`
        INSERT INTO lumi_generation_charges (charge_id, account_id, idempotency_key, engine_id, credits, status, created_at, updated_at)
        SELECT ?, ?, ?, ?, ?, 'reserved', ?, ?
        WHERE EXISTS (SELECT 1 FROM lumi_credit_ledger WHERE idempotency_key = ?)
      `).bind(chargeId, accountId, idempotencyKey, engineId, credits, timestamp, timestamp, debitKey)
    ]);
    if ((results?.[0]?.meta?.changes || 0) !== 1) {
      return { ok: false, code: "INSUFFICIENT_LUMI_CREDITS" };
    }
    if ((results?.[1]?.meta?.changes || 0) !== 1) {
      return { ok: false, code: "DUPLICATE_GENERATION_REQUEST" };
    }
    return { ok: true, chargeId, balance: await getAccountCreditBalance(db, accountId) };
  } catch {
    return { ok: false, code: "DUPLICATE_GENERATION_REQUEST" };
  }
}

export async function attachGenerationTask(db, { accountId, chargeId, taskId, now = new Date() }) {
  if (typeof taskId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) return false;
  const result = await db.prepare(`
    UPDATE lumi_generation_charges
    SET task_id = ?, status = 'pending', updated_at = ?
    WHERE charge_id = ? AND account_id = ? AND status = 'reserved'
  `).bind(taskId, now.toISOString(), chargeId, accountId).run();
  return (result?.meta?.changes || 0) === 1;
}

export async function settleGenerationTask(db, { accountId, taskId, failed = false, now = new Date() }) {
  const charge = await db.prepare(`
    SELECT charge_id, idempotency_key, credits, status
    FROM lumi_generation_charges
    WHERE account_id = ? AND task_id = ? LIMIT 1
  `).bind(accountId, taskId).first();
  if (!charge || charge.status === "refunded") return false;
  if (!failed) {
    await db.prepare(`
      UPDATE lumi_generation_charges SET status = 'succeeded', updated_at = ?
      WHERE charge_id = ? AND status = 'pending'
    `).bind(now.toISOString(), charge.charge_id).run();
    return true;
  }
  const refundKey = "refund:" + charge.idempotency_key;
  await db.batch([
    db.prepare(`
      UPDATE lumi_generation_charges SET status = 'refunded', updated_at = ?
      WHERE charge_id = ? AND status IN ('reserved', 'pending')
    `).bind(now.toISOString(), charge.charge_id),
    db.prepare(`
      INSERT INTO lumi_credit_ledger (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
      SELECT ?, ?, ?, 'refund', ?, ?, 'system', ?
      WHERE EXISTS (SELECT 1 FROM lumi_generation_charges WHERE charge_id = ? AND status = 'refunded')
        AND NOT EXISTS (SELECT 1 FROM lumi_credit_ledger WHERE idempotency_key = ?)
    `).bind(
      crypto.randomUUID(), accountId, charge.credits, charge.charge_id,
      refundKey, now.toISOString(), charge.charge_id, refundKey
    )
  ]);
  return true;
}

export async function refundReservedGeneration(db, { accountId, chargeId, now = new Date() }) {
  const charge = await db.prepare(`
    SELECT charge_id, idempotency_key, credits, status
    FROM lumi_generation_charges
    WHERE account_id = ? AND charge_id = ? LIMIT 1
  `).bind(accountId, chargeId).first();
  if (!charge || charge.status === "refunded" || charge.status === "succeeded") return false;
  const refundKey = "refund:" + charge.idempotency_key;
  await db.batch([
    db.prepare(`
      UPDATE lumi_generation_charges SET status = 'refunded', updated_at = ?
      WHERE charge_id = ? AND status IN ('reserved', 'pending')
    `).bind(now.toISOString(), charge.charge_id),
    db.prepare(`
      INSERT INTO lumi_credit_ledger (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
      SELECT ?, ?, ?, 'refund', ?, ?, 'system', ?
      WHERE EXISTS (SELECT 1 FROM lumi_generation_charges WHERE charge_id = ? AND status = 'refunded')
        AND NOT EXISTS (SELECT 1 FROM lumi_credit_ledger WHERE idempotency_key = ?)
    `).bind(
      crypto.randomUUID(), accountId, charge.credits, charge.charge_id,
      refundKey, now.toISOString(), charge.charge_id, refundKey
    )
  ]);
  return true;
}

export async function revokeOtherAccountSessions(db, accountId, currentToken, now = new Date()) {
  const currentTokenHash = await hashToken(currentToken);
  if (!currentTokenHash) return false;
  await db.prepare(
    "UPDATE lumi_account_sessions SET revoked_at = ? WHERE account_id = ? AND token_hash <> ? AND revoked_at IS NULL"
  ).bind(now.toISOString(), accountId, currentTokenHash).run();
  return true;
}

export async function changeCustomerPassword(db, {
  accountId,
  currentPassword,
  newPassword,
  now = new Date()
}) {
  if (typeof currentPassword !== "string" || currentPassword.length < 12 || currentPassword.length > 128 ||
      typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
    return { ok: false, code: "INVALID_PASSWORD" };
  }
  const row = await db.prepare(
    "SELECT password_hash, password_salt, password_iterations FROM lumi_accounts WHERE account_id = ? AND role = 'customer' AND status = 'active' LIMIT 1"
  ).bind(accountId).first();
  if (!row || !(await verifyPassword(currentPassword, {
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    passwordIterations: row.password_iterations
  }))) {
    return { ok: false, code: "CURRENT_PASSWORD_INVALID" };
  }
  const credentials = await hashPassword(newPassword);
  const result = await db.prepare(
    "UPDATE lumi_accounts SET password_hash = ?, password_salt = ?, password_iterations = ?, updated_at = ? WHERE account_id = ? AND role = 'customer' AND status = 'active'"
  ).bind(
    credentials.passwordHash,
    credentials.passwordSalt,
    credentials.passwordIterations,
    now.toISOString(),
    accountId
  ).run();
  if ((result?.meta?.changes || 0) !== 1) return { ok: false, code: "ACCOUNT_NOT_ACTIVE" };
  return { ok: true };
}

/**
 * Owner sessions use the same opaque, hashed, revocable session store as
 * customer sessions. The owner account is seeded by migration 0002.
 */
function normalizeOwnerAuthVersion(value) {
  const version = Number(value);
  return Number.isSafeInteger(version) && version >= 1 && version <= 2147483647 ? version : null;
}

export async function createOwnerSession(db, now = new Date(), configuredAuthVersion = 1) {
  const authVersion = normalizeOwnerAuthVersion(configuredAuthVersion);
  if (!db || authVersion === null) throw new Error("OWNER_AUTH_VERSION_INVALID");
  const owner = await db.prepare(
    "SELECT account_id FROM lumi_accounts WHERE account_id = ? AND role = 'owner' AND status = 'active' LIMIT 1"
  ).bind("lumi-owner-v1").first();
  if (!owner) throw new Error("OWNER_ACCOUNT_NOT_READY");
  const token = createOpaqueToken();
  const tokenHash = await hashToken(token);
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare(
    "INSERT INTO lumi_account_sessions (token_hash, account_id, expires_at, created_at, auth_version) VALUES (?, ?, ?, ?, ?)"
  ).bind(tokenHash, owner.account_id, expiresAt, createdAt, authVersion).run();
  return { token, expiresAt, authVersion };
}

export async function resolveOwnerSession(db, token, now = new Date(), configuredAuthVersion = 1) {
  const authVersion = normalizeOwnerAuthVersion(configuredAuthVersion);
  if (!db || authVersion === null) return null;
  const tokenHash = await hashToken(token);
  if (!tokenHash) return null;
  try {
    const row = await db.prepare(`
      SELECT a.account_id, a.display_name, a.email_normalized, a.role, a.status, a.plan_id,
             p.owner_unlimited,
             COALESCE((SELECT SUM(delta) FROM lumi_credit_ledger WHERE account_id = a.account_id), 0) AS credit_balance
      FROM lumi_account_sessions s
      JOIN lumi_accounts a ON a.account_id = s.account_id
      JOIN lumi_plans p ON p.plan_id = a.plan_id
      WHERE s.token_hash = ? AND s.auth_version = ? AND s.revoked_at IS NULL
        AND s.expires_at > ? AND a.status = 'active' AND a.role = 'owner'
        AND a.account_id = 'lumi-owner-v1'
      LIMIT 1
    `).bind(tokenHash, authVersion, now.toISOString()).first();
    if (!row) return null;
    return {
      id: row.account_id, displayName: row.display_name, email: row.email_normalized,
      role: row.role, status: row.status, plan: row.plan_id,
      internalCreditsUnlimited: row.owner_unlimited === 1,
      creditBalance: Number(row.credit_balance) || 0
    };
  } catch {
    return null;
  }
}

export async function revokeOwnerSession(db, token, now = new Date()) {
  if (!db) return false;
  return revokeAccountSession(db, token, now);
}

