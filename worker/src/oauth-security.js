const encoder = new TextEncoder();
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CLIENT_ID_PATTERN = /^[A-Za-z0-9_-]{16,80}$/;
const SCOPE_PATTERN = /^[a-z][a-z0-9:_-]{1,63}$/;

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function constantTimeEqual(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

export function createOAuthSecret() {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function isValidOAuthClientId(value) {
  return typeof value === "string" && CLIENT_ID_PATTERN.test(value);
}

export function normalizeOAuthScopes(value, allowedScopes) {
  if (!Array.isArray(value) || !Array.isArray(allowedScopes) || value.length < 1 || value.length > 10) return null;
  if (allowedScopes.some(scope => typeof scope !== "string" || !SCOPE_PATTERN.test(scope))) return null;
  const allowed = new Set(allowedScopes);
  const scopes = [...new Set(value)];
  if (scopes.length !== value.length || scopes.some(scope => typeof scope !== "string" || !SCOPE_PATTERN.test(scope) || !allowed.has(scope))) return null;
  return scopes.sort();
}

export function isAllowedOAuthRedirect(uri, registeredUris) {
  if (typeof uri !== "string" || uri.length > 2048 || !Array.isArray(registeredUris)) return false;
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) return false;
    // Require both the submitted URI and each registered entry to already be
    // canonical. URL() normalizes equivalent spellings; accepting those here
    // would weaken the promised literal redirect allowlist.
    return uri === parsed.href && registeredUris.some(registered => {
      if (typeof registered !== "string" || registered.length > 2048) return false;
      try {
        const candidate = new URL(registered);
        return candidate.protocol === "https:" &&
          !candidate.username && !candidate.password && !candidate.hash &&
          registered === candidate.href && registered === uri;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function isValidPkceVerifier(verifier) {
  return typeof verifier === "string" && verifier.length >= 43 && verifier.length <= 128 &&
    /^[A-Za-z0-9._~-]+$/.test(verifier);
}

export async function createPkceChallenge(verifier) {
  if (!isValidPkceVerifier(verifier)) return "";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function verifyPkce(verifier, challenge, method = "S256") {
  if (method !== "S256" || typeof challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return false;
  const calculated = await createPkceChallenge(verifier);
  if (!calculated) return false;
  const left = fromBase64Url(calculated);
  const right = fromBase64Url(challenge);
  return !!left && !!right && constantTimeEqual(left, right);
}

export async function hashOAuthSecret(secret) {
  if (typeof secret !== "string" || !TOKEN_PATTERN.test(secret)) return "";
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function parseBearerToken(header) {
  if (typeof header !== "string" || header.length > 512) return "";
  const match = header.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  return match ? match[1] : "";
}

export function oauthNoStoreHeaders() {
  return { "Cache-Control": "no-store", Pragma: "no-cache" };
}
