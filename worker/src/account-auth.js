const encoder = new TextEncoder();
export const PASSWORD_ITERATIONS = 210000;
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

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

export async function hashPassword(password, saltBytes = crypto.getRandomValues(new Uint8Array(16))) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new TypeError("A senha deve ter entre 12 e 128 caracteres.");
  }
  if (!(saltBytes instanceof Uint8Array) || saltBytes.length !== 16) {
    throw new TypeError("Salt de senha inválido.");
  }
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: saltBytes,
    iterations: PASSWORD_ITERATIONS,
    hash: "SHA-256"
  }, key, 256);
  return {
    passwordHash: encodeBase64Url(new Uint8Array(derived)),
    passwordSalt: encodeBase64Url(saltBytes),
    passwordIterations: PASSWORD_ITERATIONS
  };
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || !stored || stored.passwordIterations !== PASSWORD_ITERATIONS ||
      typeof stored.passwordHash !== "string" || typeof stored.passwordSalt !== "string") return false;
  try {
    const salt = decodeBase64Url(stored.passwordSalt);
    if (salt.length !== 16) return false;
    const calculated = await hashPassword(password, salt);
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
