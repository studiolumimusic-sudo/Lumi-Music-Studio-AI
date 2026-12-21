const DOWNLOAD_CREDIT_COST = 2;
const VALID_FORMATS = new Set(["mp3", "m4a", "wav"]);

function validIdempotencyKey(value) {
  return typeof value === "string" && /^[A-Za-z0-9:_-]{8,120}$/.test(value);
}

function validHash(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export async function reserveAudioDownload(db, {
  accountId, role, engineId, clipId, formats, idempotencyKey, requestHash, now = new Date()
}) {
  if (!db || typeof db.prepare !== "function" ||
      typeof accountId !== "string" || !accountId ||
      !["owner", "customer"].includes(role) ||
      typeof engineId !== "string" || !/^[a-z0-9][a-z0-9_-]{1,39}$/.test(engineId) ||
      typeof clipId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(clipId) ||
      !Array.isArray(formats) || formats.length < 1 || formats.length > 3 ||
      formats.some(format => !VALID_FORMATS.has(format)) ||
      new Set(formats).size !== formats.length ||
      !validIdempotencyKey(idempotencyKey) || !validHash(requestHash)) {
    return { ok: false, code: "INVALID_AUDIO_DOWNLOAD_REQUEST" };
  }

  let existing;
  try {
    existing = await db.prepare(
      "SELECT request_id, request_hash, clip_id, formats_json, status, response_json FROM lumi_audio_download_requests WHERE account_id = ? AND idempotency_key = ? LIMIT 1"
    ).bind(accountId, idempotencyKey).first();
  } catch {
    return { ok: false, code: "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE" };
  }

  if (existing) {
    if (existing.request_hash !== requestHash ||
        existing.clip_id !== clipId ||
        existing.formats_json !== JSON.stringify(formats)) {
      return { ok: false, code: "IDEMPOTENCY_KEY_CONFLICT" };
    }
    if (existing.status === "completed") {
      let response = null;
      try { response = JSON.parse(existing.response_json || "null"); } catch {}
      return response
        ? { ok: true, completed: true, response, requestId: existing.request_id }
        : { ok: false, code: "AUDIO_DOWNLOAD_RESULT_UNAVAILABLE" };
    }
    if (existing.status !== "pending") {
      return { ok: false, code: existing.status === "unknown"
        ? "AUDIO_DOWNLOAD_RESULT_UNKNOWN"
        : "AUDIO_DOWNLOAD_ALREADY_IN_PROGRESS" };
    }
    try {
      const updated = await db.prepare(
        "UPDATE lumi_audio_download_requests SET status = 'submitting', updated_at = ? WHERE request_id = ? AND account_id = ? AND status = 'pending'"
      ).bind(now.toISOString(), existing.request_id, accountId).run();
      if ((updated?.meta?.changes || 0) !== 1) {
        return { ok: false, code: "AUDIO_DOWNLOAD_ALREADY_IN_PROGRESS" };
      }
      return { ok: true, requestId: existing.request_id, retry: true, charged: false };
    } catch {
      return { ok: false, code: "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE" };
    }
  }

  const requestId = crypto.randomUUID();
  const timestamp = now.toISOString();
  try {
    const inserted = await db.prepare(`
      INSERT INTO lumi_audio_download_requests
        (request_id, account_id, idempotency_key, request_hash, engine_id, clip_id, formats_json, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'submitting', ?, ?)
    `).bind(
      requestId, accountId, idempotencyKey, requestHash, engineId, clipId,
      JSON.stringify(formats), timestamp, timestamp
    ).run();
    if ((inserted?.meta?.changes || 0) !== 1) {
      return { ok: false, code: "AUDIO_DOWNLOAD_ALREADY_IN_PROGRESS" };
    }
  } catch {
    return { ok: false, code: "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE" };
  }

  if (role === "customer") {
    const ledgerKey = "audio-download:" + accountId + ":" + idempotencyKey;
    try {
      const debit = await db.prepare(`
        INSERT INTO lumi_credit_ledger
          (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
        SELECT ?, ?, ?, 'generation', ?, ?, ?, ?
        WHERE (SELECT COALESCE(SUM(delta), 0) FROM lumi_credit_ledger WHERE account_id = ?) >= ?
      `).bind(
        crypto.randomUUID(), accountId, -DOWNLOAD_CREDIT_COST, requestId,
        ledgerKey, accountId, timestamp, accountId, DOWNLOAD_CREDIT_COST
      ).run();
      if ((debit?.meta?.changes || 0) !== 1) {
        await db.prepare(
          "UPDATE lumi_audio_download_requests SET status = 'failed', updated_at = ? WHERE request_id = ? AND status = 'submitting'"
        ).bind(timestamp, requestId).run();
        return { ok: false, code: "INSUFFICIENT_LUMI_CREDITS" };
      }
    } catch {
      await db.prepare(
        "UPDATE lumi_audio_download_requests SET status = 'unknown', updated_at = ? WHERE request_id = ? AND status = 'submitting'"
      ).bind(timestamp, requestId).run().catch(() => {});
      return { ok: false, code: "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE" };
    }
  }

  return {
    ok: true,
    requestId,
    retry: false,
    charged: role === "customer",
    creditCost: role === "customer" ? DOWNLOAD_CREDIT_COST : 0
  };
}

export async function updateAudioDownloadRequest(db, {
  requestId, accountId, status, response = null, now = new Date()
}) {
  if (!db || typeof requestId !== "string" || typeof accountId !== "string" ||
      !["pending", "completed", "unknown", "failed"].includes(status)) return false;
  const responseJson = status === "completed" ? JSON.stringify(response) : null;
  try {
    const result = await db.prepare(`
      UPDATE lumi_audio_download_requests
      SET status = ?, response_json = ?, updated_at = ?
      WHERE request_id = ? AND account_id = ? AND status = 'submitting'
    `).bind(status, responseJson, now.toISOString(), requestId, accountId).run();
    return (result?.meta?.changes || 0) === 1;
  } catch {
    return false;
  }
}

export async function refundAudioDownload(db, {
  accountId, requestId, idempotencyKey, now = new Date()
}) {
  if (!db || typeof accountId !== "string" || typeof requestId !== "string" ||
      !validIdempotencyKey(idempotencyKey)) return false;
  try {
    const result = await db.prepare(`
      INSERT INTO lumi_credit_ledger
        (entry_id, account_id, delta, reason, reference_id, idempotency_key, created_by, created_at)
      SELECT ?, ?, ?, 'refund', ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM lumi_audio_download_requests
        WHERE request_id = ? AND account_id = ? AND status = 'submitting'
      )
      AND EXISTS (
        SELECT 1 FROM lumi_credit_ledger
        WHERE account_id = ? AND reference_id = ? AND delta = ?
      )
      AND NOT EXISTS (
        SELECT 1 FROM lumi_credit_ledger WHERE idempotency_key = ?
      )
    `).bind(
      crypto.randomUUID(), accountId, DOWNLOAD_CREDIT_COST, requestId,
      "audio-download-refund:" + accountId + ":" + idempotencyKey,
      accountId, now.toISOString(), requestId, accountId, accountId,
      requestId, -DOWNLOAD_CREDIT_COST,
      "audio-download-refund:" + accountId + ":" + idempotencyKey
    ).run();
    return (result?.meta?.changes || 0) === 1;
  } catch {
    return false;
  }
}

export function normalizeDownloadFiles(data, requestedFormats) {
  const source = Array.isArray(data?.data?.files) ? data.data.files :
    Array.isArray(data?.files) ? data.files : [];
  const files = [];
  for (const item of source) {
    if (!item || typeof item !== "object" ||
        typeof item.format !== "string" || !requestedFormats.includes(item.format) ||
        typeof item.file_url !== "string") continue;
    let parsed;
    try { parsed = new URL(item.file_url); } catch { continue; }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) continue;
    if (files.some(file => file.format === item.format)) continue;
    files.push({
      format: item.format,
      file_url: parsed.toString(),
      name: typeof item.name === "string" ? item.name.slice(0, 160) : item.format.toUpperCase()
    });
  }
  return files;
}

export async function getAudioDownloadRequest(db, { accountId, requestId }) {
  if (!db || typeof accountId !== "string" || !accountId ||
      typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) return null;
  try {
    return await db.prepare(
      "SELECT request_id, account_id, clip_id, formats_json, status, response_json, created_at, updated_at FROM lumi_audio_download_requests WHERE account_id = ? AND request_id = ? LIMIT 1"
    ).bind(accountId, requestId).first();
  } catch {
    return null;
  }
}

export function isAllowedProviderFileUrl(value, allowedHosts) {
  if (typeof value !== "string" || !Array.isArray(allowedHosts) || allowedHosts.length === 0) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        url.hash || url.hostname.length > 253) return false;
    const host = url.hostname.toLowerCase();
    return allowedHosts.some(item => typeof item === "string" &&
      item === item.trim().toLowerCase() && item.length > 0 &&
      host === item);
  } catch {
    return false;
  }
}
