const TASK_ID = /^[A-Za-z0-9_-]{1,128}$/;
const CLIP_ID = /^[A-Za-z0-9_-]{8,128}$/;

export async function findOAuthTask(db, { accountId, role, taskId }) {
  if (!db || typeof accountId !== "string" || !accountId ||
      !["owner", "customer"].includes(role) ||
      typeof taskId !== "string" || !TASK_ID.test(taskId)) return null;
  if (role === "owner") {
    return db.prepare(
      "SELECT provider_task_id AS task_id, engine_id, status FROM lumi_owner_generation_requests WHERE account_id = ? AND provider_task_id = ? LIMIT 1"
    ).bind(accountId, taskId).first();
  }
  return db.prepare(
    "SELECT task_id, engine_id, status FROM lumi_generation_charges WHERE account_id = ? AND task_id = ? LIMIT 1"
  ).bind(accountId, taskId).first();
}

export async function listOAuthLibrary(db, { accountId, limit = 50 }) {
  if (!db || typeof accountId !== "string" || !accountId) return [];
  const safeLimit = Number.isSafeInteger(limit) ? Math.max(1, Math.min(limit, 100)) : 50;
  const result = await db.prepare(
    "SELECT clip_id, source_task_id, created_at FROM lumi_account_clips WHERE account_id = ? ORDER BY created_at DESC, clip_id DESC LIMIT ?"
  ).bind(accountId, safeLimit).all();
  return Array.isArray(result?.results) ? result.results : [];
}

export async function findOAuthTrack(db, { accountId, clipId }) {
  if (!db || typeof accountId !== "string" || !accountId ||
      typeof clipId !== "string" || !CLIP_ID.test(clipId)) return null;
  return db.prepare(
    "SELECT clip_id, source_task_id, created_at FROM lumi_account_clips WHERE account_id = ? AND clip_id = ? LIMIT 1"
  ).bind(accountId, clipId).first();
}
