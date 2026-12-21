import test from "node:test";
import assert from "node:assert/strict";
import {
  reserveAudioDownload,
  updateAudioDownloadRequest,
  normalizeDownloadFiles
} from "../src/audio-downloads.js";

function fakeDb({ balance = 10 } = {}) {
  const requests = new Map();
  const ledger = new Map();
  let currentBalance = balance;
  return {
    requests,
    ledger,
    get balance() { return currentBalance; },
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              if (sql.includes("FROM lumi_audio_download_requests")) {
                return requests.get(values[1]) || null;
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO lumi_audio_download_requests")) {
                const [request_id, account_id, idempotency_key, request_hash, engine_id, clip_id, formats_json, , created_at, updated_at] = values;
                if ([...requests.values()].some(row => row.account_id === account_id && row.idempotency_key === idempotency_key)) {
                  return { meta: { changes: 0 } };
                }
                requests.set(idempotency_key, {
                  request_id, account_id, idempotency_key, request_hash, engine_id, clip_id,
                  formats_json, status: "submitting", response_json: null, created_at, updated_at
                });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("INSERT INTO lumi_credit_ledger")) {
                const [entry_id, account_id, delta, reference_id, idempotency_key] = values;
                if (currentBalance < Math.abs(delta) || ledger.has(idempotency_key)) return { meta: { changes: 0 } };
                currentBalance += delta;
                ledger.set(idempotency_key, { entry_id, account_id, delta, reference_id });
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE lumi_audio_download_requests")) {
                if (sql.includes("status = 'pending'")) {
                  const [updated_at, request_id, account_id] = values;
                  const row = [...requests.values()].find(item => item.request_id === request_id && item.account_id === account_id);
                  if (!row || row.status !== "pending") return { meta: { changes: 0 } };
                  row.status = "submitting"; row.updated_at = updated_at;
                  return { meta: { changes: 1 } };
                }
                const [status, response_json, updated_at, request_id, account_id] = values;
                const row = [...requests.values()].find(item => item.request_id === request_id && item.account_id === account_id);
                if (!row || row.status !== "submitting") return { meta: { changes: 0 } };
                row.status = status; row.response_json = response_json; row.updated_at = updated_at;
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 0 } };
            }
          };
        }
      };
    }
  };
}

const request = {
  accountId: "customer-1",
  role: "customer",
  engineId: "musicapi",
  clipId: "clip-12345678",
  formats: ["mp3", "wav"],
  idempotencyKey: "download-test-0001",
  requestHash: "a".repeat(64)
};

test("customer download reserves 2 Lumi credits exactly once", async () => {
  const db = fakeDb({ balance: 10 });
  const result = await reserveAudioDownload(db, request);
  assert.equal(result.ok, true);
  assert.equal(result.charged, true);
  assert.equal(result.creditCost, 2);
  assert.equal(db.balance, 8);
});

test("provider 202 retry reuses the reservation without another debit", async () => {
  const db = fakeDb({ balance: 10 });
  const first = await reserveAudioDownload(db, request);
  await updateAudioDownloadRequest(db, {
    requestId: first.requestId, accountId: request.accountId, status: "pending"
  });
  const retry = await reserveAudioDownload(db, request);
  assert.equal(retry.ok, true);
  assert.equal(retry.retry, true);
  assert.equal(retry.charged, false);
  assert.equal(db.balance, 8);
});

test("completed download request replays the stored result without a new charge", async () => {
  const db = fakeDb({ balance: 10 });
  const first = await reserveAudioDownload(db, request);
  const response = { files: [{ format: "mp3", file_url: "https://cdn.example/song.mp3", name: "MP3" }] };
  await updateAudioDownloadRequest(db, {
    requestId: first.requestId, accountId: request.accountId, status: "completed", response
  });
  const replay = await reserveAudioDownload(db, request);
  assert.equal(replay.ok, true);
  assert.equal(replay.completed, true);
  assert.deepEqual(replay.response, response);
  assert.equal(db.balance, 8);
});

test("same idempotency key cannot be reused for another clip or format set", async () => {
  const db = fakeDb();
  await reserveAudioDownload(db, request);
  const result = await reserveAudioDownload(db, { ...request, clipId: "clip-87654321" });
  assert.deepEqual(result, { ok: false, code: "IDEMPOTENCY_KEY_CONFLICT" });
  assert.equal(db.balance, 8);
});

test("insufficient customer balance stops the download before provider use", async () => {
  const db = fakeDb({ balance: 1 });
  const result = await reserveAudioDownload(db, request);
  assert.equal(result.ok, false);
  assert.equal(result.code, "INSUFFICIENT_LUMI_CREDITS");
  assert.equal(db.balance, 1);
});

test("Owner download reservations do not debit Lumi credits", async () => {
  const db = fakeDb({ balance: 10 });
  const result = await reserveAudioDownload(db, {
    ...request, accountId: "lumi-owner-v1", role: "owner"
  });
  assert.equal(result.ok, true);
  assert.equal(result.charged, false);
  assert.equal(db.balance, 10);
});

test("download file normalization accepts only requested HTTPS files", () => {
  const files = normalizeDownloadFiles({
    data: { files: [
      { format: "mp3", file_url: "https://cdn.example/song.mp3" },
      { format: "wav", file_url: "http://cdn.example/song.wav" },
      { format: "flac", file_url: "https://cdn.example/song.flac" },
      { format: "wav", file_url: "https://cdn.example/song.wav" }
    ]}
  }, ["mp3", "wav"]);
  assert.deepEqual(files.map(file => file.format), ["mp3", "wav"]);
});

import { getAudioDownloadRequest, isAllowedProviderFileUrl } from "../src/audio-downloads.js";

test("provider file URLs require an exact configured HTTPS host", () => {
  const hosts = ["cdn.musicapi.ai"];
  assert.equal(isAllowedProviderFileUrl("https://cdn.musicapi.ai/audio/file.mp3",hosts),true);
  assert.equal(isAllowedProviderFileUrl("http://cdn.musicapi.ai/file.mp3",hosts),false);
  assert.equal(isAllowedProviderFileUrl("https://evil-cdn.musicapi.ai/file.mp3",hosts),false);
  assert.equal(isAllowedProviderFileUrl("https://cdn.musicapi.ai.evil.test/file.mp3",hosts),false);
  assert.equal(isAllowedProviderFileUrl("https://user@cdn.musicapi.ai/file.mp3",hosts),false);
  assert.equal(isAllowedProviderFileUrl("https://cdn.musicapi.ai:8443/file.mp3",hosts),false);
  assert.equal(isAllowedProviderFileUrl("https://cdn.musicapi.ai/file.mp3",[]),false);
});

test("download request lookup is bound to the OAuth account", async () => {
  const calls=[];
  const db={prepare(sql){return {bind(...values){calls.push({sql,values});return {first:async()=>({request_id:values[1],account_id:values[0],status:"completed"})}}}}};
  const row=await getAudioDownloadRequest(db,{accountId:"account-a",requestId:"123e4567-e89b-12d3-a456-426614174000"});
  assert.equal(row.account_id,"account-a");
  assert.deepEqual(calls[0].values,["account-a","123e4567-e89b-12d3-a456-426614174000"]);
  assert.match(calls[0].sql,/account_id = \? AND request_id = \?/);
  assert.equal(await getAudioDownloadRequest(db,{accountId:"account-b",requestId:"invalid"}),null);
  assert.equal(calls.length,1);
});
