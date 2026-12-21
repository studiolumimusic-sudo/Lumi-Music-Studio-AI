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

/** Validate and map the public integration schema to the internal Sonic payload. */
export function buildOAuthGenerationPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok:false, error:"invalid_request" };
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > 80) return { ok:false, error:"invalid_title" };
  const mode = body.mode === "lyrics" ? "lyrics" : body.mode === "description" ? "description" : "";
  if (!mode) return { ok:false, error:"invalid_mode" };
  if (body.instrumental !== undefined && typeof body.instrumental !== "boolean") {
    return { ok:false, error:"invalid_instrumental" };
  }
  if (body.vocal_gender !== undefined && body.vocal_gender !== null &&
      !["m", "f"].includes(body.vocal_gender)) return { ok:false, error:"invalid_vocal_gender" };
  const tags = Array.isArray(body.tags) ? body.tags : [];
  if (tags.length > 20 || tags.some(tag => typeof tag !== "string" || tag.trim().length > 80)) {
    return { ok:false, error:"invalid_tags" };
  }
  const payload = {
    task_type:"create_music",
    custom_mode:mode === "lyrics",
    mv:"sonic-v6-1",
    title,
    make_instrumental:body.instrumental === true,
    tags:tags.map(tag => tag.trim()).filter(Boolean).join(", ").slice(0,1000)
  };
  if (body.vocal_gender !== undefined && body.vocal_gender !== null) payload.vocal_gender = body.vocal_gender;
  if (mode === "lyrics") {
    if (typeof body.lyrics !== "string" || !body.lyrics.trim() || body.lyrics.length > 5000) {
      return { ok:false, error:"invalid_lyrics" };
    }
    payload.prompt = body.lyrics.trim();
  } else {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.length > 400) {
      return { ok:false, error:"invalid_description" };
    }
    payload.gpt_description_prompt = body.description.trim();
  }
  return { ok:true, payload };
}
