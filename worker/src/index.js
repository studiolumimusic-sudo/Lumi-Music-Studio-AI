import { createEngineRegistry } from "./engines/registry.js";
import { createMusicApiAdapter } from "./engines/musicapi.js";
import {
  reserveAudioDownload,
  updateAudioDownloadRequest,
  refundAudioDownload,
  normalizeDownloadFiles,
  getAudioDownloadRequest,
  isAllowedProviderFileUrl
} from "./audio-downloads.js";
import {
  createOAuthAuthorizationCode,
  exchangeOAuthAuthorizationCode,
  rotateOAuthRefreshToken,
  revokeOAuthToken,
  revokeOAuthGrant,
  getOAuthClientAuthorizationDetails,
  resolveOAuthAccessToken
} from "./oauth-service.js";
import { parseBearerToken } from "./oauth-security.js";
import { findOAuthTask, listOAuthLibrary, findOAuthTrack, buildOAuthGenerationPayload } from "./oauth-music-resources.js";
import {
  createInvitation,
  changeCustomerPassword,
  revokeOtherAccountSessions,
  grantAccountCredits,
  loginCustomer,
  registerCustomer,
  resolveAccountSession,
  createOwnerSession,
  resolveOwnerSession,
  revokeOwnerSession,
  reserveGenerationCredits,
  reserveOwnerGenerationRequest,
  updateOwnerGenerationRequest,
  attachGenerationTask,
  settleGenerationTask,
  refundReservedGeneration,
  revokeAccountSession,
  getAccountCreditBalance
} from "./account-auth.js";

/**
 * Lumi Music Studio AI — secure MusicAPI gateway
 * Deploy as a Cloudflare Worker.
 *
 * Required Worker secrets/settings:
 *   MUSICAPI_KEY  (secret; never commit)
 *   ALLOWED_ORIGIN (plain variable, exact frontend origin)
 *   LUMI_ACCESS_PASSWORD (secret; shared studio password)
 */
const MUSICAPI_BASE = "https://api.musicapi.ai/api/v1";

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin"
    }
  });
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGIN || "";
  return origin && allowed && origin === allowed ? origin : "";
}
 
export async function resolveRequestAccount(token, env) {
  if (!env.LUMI_DB) return null;
  try {
    const customerOrOwner = await resolveAccountSession(env.LUMI_DB, token);
    if (!customerOrOwner) return null;
    if (customerOrOwner.role === "owner") {
      return await resolveOwnerSession(env.LUMI_DB, token, new Date(), env.LUMI_OWNER_AUTH_VERSION || 1);
    }
    if (customerOrOwner.role === "customer") return customerOrOwner;
    return null;
  } catch {
    return null;
  }
}

export async function allowRateLimit(env, key) {
  // Fail closed: never run a sensitive action without the configured limiter.
  if (!env.CREATE_RATE_LIMITER || typeof env.CREATE_RATE_LIMITER.limit !== "function") return false;
  try {
    const result = await env.CREATE_RATE_LIMITER.limit({ key });
    return result?.success === true;
  } catch {
    return false;
  }
}

async function ownerSessionSchemaReady(env) {
  if (!env.LUMI_DB) return false;
  try {
    const row = await env.LUMI_DB.prepare(
      "SELECT 1 AS ready FROM lumi_schema_migrations WHERE version = ? LIMIT 1"
    ).bind("0003_owner_session_auth_version").first();
    return !!row;
  } catch {
    return false;
  }
}

async function audioDownloadSchemaReady(env) {
  if (!env.LUMI_DB) return false;
  try {
    const row = await env.LUMI_DB.prepare(
      "SELECT 1 AS ready FROM lumi_schema_migrations WHERE version = ? LIMIT 1"
    ).bind("0006_lumi_audio_download_requests").first();
    return !!row;
  } catch {
    return false;
  }
}

async function oauthSchemaReady(env) {
  if (!env.LUMI_DB) return false;
  try {
    const row = await env.LUMI_DB.prepare(
      "SELECT 1 AS ready FROM lumi_schema_migrations WHERE version = ? LIMIT 1"
    ).bind("0007_lumi_oauth_foundation").first();
    return !!row;
  } catch {
    return false;
  }
}

function oauthResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Pragma: "no-cache"
    }
  });
}

function oauthClientCredentials(request, body) {
  const authorization = request.headers.get("Authorization") || "";
  if (authorization.startsWith("Basic ")) {
    try {
      const decoded = atob(authorization.slice(6));
      const separator = decoded.indexOf(":");
      if (separator <= 0) return null;
      const clientId = decoded.slice(0, separator);
      const clientSecret = decoded.slice(separator + 1);
      if (body.client_id && body.client_id !== clientId) return null;
      return { clientId, clientSecret };
    } catch {
      return null;
    }
  }
  if (typeof body.client_id !== "string" || typeof body.client_secret !== "string") return null;
  return { clientId:body.client_id, clientSecret:body.client_secret };
}

async function accountSchemaReady(env) {
  if (!env.LUMI_DB) return false;
  try {
    const row = await env.LUMI_DB.prepare(
      "SELECT 1 AS ready FROM lumi_schema_migrations WHERE version = ? LIMIT 1"
    ).bind("0002_lumi_accounts_and_billing").first();
    return !!row;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    // Health checks may be opened directly in a browser, which sends no Origin header.
    // Keep this read-only endpoint public; music routes below still require the exact allowed origin.
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, service: "Lumi Music Studio AI" }, 200, origin || "*");
    }

    // OAuth token and revocation endpoints are backend-to-backend only:
    // no browser Origin, no CORS grant, and no reuse of interactive sessions.
    if ((url.pathname === "/api/integrations/v1/oauth/token" ||
         url.pathname === "/api/integrations/v1/oauth/revoke") && request.method === "POST") {
      if (request.headers.get("Origin")) return oauthResponse({error:"Endpoint exclusivo para comunicação entre servidores."},403);
      if (!(await oauthSchemaReady(env))) return oauthResponse({error:"A integração OAuth ainda não foi instalada."},503);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await allowRateLimit(env, "oauth:" + url.pathname.split("/").pop() + ":" + clientIp))) {
        return oauthResponse({error:"Muitas tentativas. Aguarde e tente novamente."},429);
      }
      const raw = await request.text();
      if (raw.length > 5000) return oauthResponse({error:"Pedido demasiado grande."},413);
      let body;
      const contentType = request.headers.get("Content-Type") || "";
      try {
        if (contentType.includes("application/x-www-form-urlencoded")) {
          body = Object.fromEntries(new URLSearchParams(raw));
        } else if (contentType.includes("application/json")) {
          body = JSON.parse(raw);
        } else {
          return oauthResponse({error:"Use application/x-www-form-urlencoded."},415);
        }
      } catch {
        return oauthResponse({error:"Parâmetros OAuth inválidos."},400);
      }
      const credentials = oauthClientCredentials(request, body);
      if (!credentials) return oauthResponse({error:"invalid_client"},401);
      if (url.pathname.endsWith("/token")) {
        let result;
        if (body.grant_type === "authorization_code") {
          result = await exchangeOAuthAuthorizationCode(env.LUMI_DB, {
            clientId: credentials.clientId,
            clientSecret: credentials.clientSecret,
            code: body.code,
            redirectUri: body.redirect_uri,
            codeVerifier: body.code_verifier
          });
        } else if (body.grant_type === "refresh_token") {
          result = await rotateOAuthRefreshToken(env.LUMI_DB, {
            clientId: body.client_id,
            clientSecret: credentials.clientSecret,
            refreshToken: body.refresh_token
          });
        } else {
          return oauthResponse({error:"unsupported_grant_type"},400);
        }
        if (!result.ok) {
          const status = result.error === "invalid_client" ? 401 : 400;
          return oauthResponse({error:result.error},status);
        }
        return oauthResponse({
          token_type:result.tokenType,
          access_token:result.accessToken,
          expires_in:result.expiresIn,
          refresh_token:result.refreshToken,
          scope:result.scope
        },200);
      }
      const revoked = await revokeOAuthToken(env.LUMI_DB, {
        clientId:credentials.clientId,
        clientSecret:credentials.clientSecret,
        token:body.token
      });
      return revoked.ok
        ? oauthResponse({},200)
        : oauthResponse({error:revoked.error},401);
    }

    if (!origin) return json({ error: "Origem não autorizada." }, 403);

    const authHeader = request.headers.get("Authorization") || "";
    const suppliedCredential = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const configuredPassword = env.LUMI_ACCESS_PASSWORD || "";
    let passwordAuthenticated = suppliedCredential.length > 0 && suppliedCredential.length === configuredPassword.length;
    if (passwordAuthenticated) {
      let difference = 0;
      for (let i = 0; i < configuredPassword.length; i++) difference |= suppliedCredential.charCodeAt(i) ^ configuredPassword.charCodeAt(i);
      passwordAuthenticated = difference === 0;
    }
    if (url.pathname === "/api/auth/login" && request.method === "POST") {
      if (!(await accountSchemaReady(env))) return json({ error: "Contas individuais ainda não estão configuradas." }, 503, origin);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await allowRateLimit(env, "customer-login:" + clientIp))) {
        return json({ error: "Muitas tentativas. Aguarde um minuto e tente novamente." }, 429, origin);
      }
      const raw = await request.text();
      if (raw.length > 4000) return json({ error: "Pedido muito grande." }, 413, origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({ error: "Dados de acesso inválidos." }, 400, origin); }
      const result = await loginCustomer(env.LUMI_DB, { email: body?.email, password: body?.password });
      if (!result.ok) {
        const status = result.code === "ACCOUNT_NOT_ACTIVE" ? 403 : 401;
        const message = result.code === "ACCOUNT_NOT_ACTIVE"
          ? "A conta ainda aguarda aprovação ou está temporariamente indisponível."
          : "E-mail ou senha inválidos.";
        return json({ error: message }, status, origin);
      }
      return json({ ok: true, token: result.token, expiresAt: result.expiresAt, account: result.account }, 200, origin);
    }

    if (url.pathname === "/api/auth/register" && request.method === "POST") {
      if (!(await accountSchemaReady(env))) return json({ error: "Registo individual ainda não está configurado." }, 503, origin);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await allowRateLimit(env, "customer-register:" + clientIp))) {
        return json({ error: "Muitas tentativas de registo. Aguarde um minuto e tente novamente." }, 429, origin);
      }
      const raw = await request.text();
      if (raw.length > 5000) return json({ error: "Pedido muito grande." }, 413, origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({ error: "Dados de registo inválidos." }, 400, origin); }
      const result = await registerCustomer(env.LUMI_DB, {
        inviteToken: body?.invite_token,
        email: body?.email,
        displayName: body?.display_name,
        password: body?.password
      });
      if (!result.ok) {
        return json({ error: "Convite inválido, expirado ou incompatível com o e-mail informado. Confirme os dados com o administrador." }, 400, origin);
      }
      return json({
        ok: true,
        status: "pending",
        message: "Registo recebido. A conta ficará disponível depois da aprovação do proprietário."
      }, 201, origin);
    }

    if (url.pathname === "/api/auth/check" && request.method === "POST") {
      if (!configuredPassword) return json({ error: "Proteção de acesso não configurada." }, 503, origin);
      // Use a separate key prefix in the existing rate-limit namespace. This
      // gives login attempts their own counter without changing generation quotas
      // or requiring a new Cloudflare binding/namespace.
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await allowRateLimit(env, "auth:" + clientIp))) {
        return json({ error: "Muitas tentativas de acesso. Aguarde um minuto e tente novamente." }, 429, origin);
      }
      if (!passwordAuthenticated) return json({ error: "Senha incorreta." }, 401, origin);
      if (!(await accountSchemaReady(env)) || !(await ownerSessionSchemaReady(env))) {
        return json({error:"A sessão segura do proprietário ainda não está disponível. A migração de versão de sessão é necessária."},503,origin);
      }
      try {
        const session = await createOwnerSession(env.LUMI_DB, new Date(), env.LUMI_OWNER_AUTH_VERSION || 1);
        return json({ok:true,token:session.token,expiresAt:Math.floor(new Date(session.expiresAt).getTime()/1000)},200,origin);
      } catch {
        return json({error:"Não foi possível criar uma sessão segura do proprietário."},503,origin);
      }
    }
    if (url.pathname === "/api/auth/verify" && request.method === "POST") {
      const account = await resolveRequestAccount(suppliedCredential, env);
      return account ? json({ok:true,account},200,origin) : json({error:"Sessão inválida ou expirada."},401,origin);
    }
    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      const account = await resolveRequestAccount(suppliedCredential, env);
      if (!account) return json({error:"Sessão inválida ou expirada."},401,origin);
      if (env.LUMI_DB) {
        if (account.role === "owner") await revokeOwnerSession(env.LUMI_DB, suppliedCredential);
        else await revokeAccountSession(env.LUMI_DB, suppliedCredential);
      }
      return json({ok:true},200,origin);
    }
    // The shared password is accepted only by /api/auth/check. All music and
    // cloud-facing operations require a short-lived signed session token.
    const accountSession = await resolveRequestAccount(suppliedCredential, env);
    const authenticated = !!accountSession;

    // OAuth-only music resources. These are backend-to-backend endpoints:
    // browser Origin is rejected and no Lumi Music interactive session is accepted.
    if (url.pathname.startsWith("/api/integrations/v1/music/")) {
      if (request.headers.get("Origin")) return oauthResponse({error:"Endpoint exclusivo para comunicação entre servidores."},403);
      if (!(await oauthSchemaReady(env))) return oauthResponse({error:"A integração OAuth ainda não foi instalada."},503);
      const token = parseBearerToken(authHeader);
      const path = url.pathname;
      const isOAuthDownloadSubmit = request.method === "POST" && /^\/api\/integrations\/v1\/music\/tracks\/[A-Za-z0-9_-]{8,128}\/download$/.test(path);
      const isOAuthDownloadFile = request.method === "GET" && /^\/api\/integrations\/v1\/music\/downloads\/[0-9a-f-]{36}\/(mp3|m4a|wav)$/i.test(path);
      const requiredScope = request.method === "POST" && path === "/api/integrations/v1/music/generations"
        ? "music:generate"
        : isOAuthDownloadSubmit || isOAuthDownloadFile
          ? "music:download"
          : path === "/api/integrations/v1/music/library"
            ? "music:library:read"
            : path.startsWith("/api/integrations/v1/music/tracks/")
              ? "music:library:read"
              : "music:tasks:read";
      const principal = token
        ? await resolveOAuthAccessToken(env.LUMI_DB, token, [requiredScope])
        : null;
      if (!principal) return oauthResponse({error:"Token OAuth inválido, expirado ou sem a permissão necessária."},401);
      if (!(await allowRateLimit(env, "oauth-music:" + principal.clientId + ":" + principal.accountId))) {
        return oauthResponse({error:"Limite de consultas atingido. Aguarde e tente novamente."},429);
      }
      if (request.method === "POST" && path === "/api/integrations/v1/music/generations") {
        if (!(await allowRateLimit(env, "oauth-generate:" + principal.clientId + ":" + principal.accountId))) {
          return oauthResponse({error:"Limite de gerações atingido. Aguarde e tente novamente."},429);
        }
        const rawBody = await request.text();
        if (rawBody.length > 16000) return oauthResponse({error:"Pedido demasiado grande."},413);
        let body;
        try { body = JSON.parse(rawBody); } catch { return oauthResponse({error:"JSON inválido."},400); }
        const built = buildOAuthGenerationPayload(body);
        if (!built.ok) return oauthResponse({error:"Pedido de geração inválido.",code:built.error},400);
        const engineId = "musicapi";
        const engine = createEngineRegistry([createMusicApiAdapter({apiKey:env.MUSICAPI_KEY})]);
        const selectedEngine = engine.get(engineId);
        if (!selectedEngine || selectedEngine.status !== "active" ||
            !Number.isSafeInteger(selectedEngine.generationCost) || selectedEngine.generationCost < 0) {
          return oauthResponse({error:"O motor musical não está disponível ou o custo não está confirmado."},503);
        }
        const suppliedKey = request.headers.get("Idempotency-Key") || body.idempotency_key || "";
        if (!/^[A-Za-z0-9:_-]{8,120}$/.test(suppliedKey)) {
          return oauthResponse({error:"Envie uma chave Idempotency-Key válida."},400);
        }
        const idempotencyDigest = await crypto.subtle.digest(
          "SHA-256", new TextEncoder().encode(principal.clientId + ":" + principal.accountId + ":" + suppliedKey)
        );
        const idempotencyKey = "oauth:" + [...new Uint8Array(idempotencyDigest)].map(b => b.toString(16).padStart(2,"0")).join("");
        const requestDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(built.payload)));
        const requestHash = [...new Uint8Array(requestDigest)].map(b => b.toString(16).padStart(2,"0")).join("");
        let customerReservation = null;
        let ownerReservation = null;
        if (principal.role === "customer") {
          customerReservation = await reserveGenerationCredits(env.LUMI_DB, {
            accountId:principal.accountId, engineId, credits:selectedEngine.generationCost, idempotencyKey
          });
          if (!customerReservation.ok) {
            const insufficient = customerReservation.code === "INSUFFICIENT_LUMI_CREDITS";
            return oauthResponse({
              error:insufficient ? "Saldo insuficiente de créditos Lumi." : "Este pedido já foi registado ou não pode ser repetido.",
              code:customerReservation.code
            },insufficient ? 402 : 409);
          }
        } else {
          if (body.provider_cost_consent !== true) {
            return oauthResponse({error:"O Owner deve confirmar o custo externo do fornecedor nesta operação.",code:"OWNER_COST_APPROVAL_REQUIRED"},403);
          }
          ownerReservation = await reserveOwnerGenerationRequest(env.LUMI_DB, {
            accountId:principal.accountId, engineId, idempotencyKey, requestHash
          });
          if (!ownerReservation.ok) return oauthResponse({
            error:"Não foi possível reservar este pedido com segurança.",code:ownerReservation.code
          },ownerReservation.code === "OWNER_GENERATION_LEDGER_UNAVAILABLE" ? 503 : 409);
        }
        const result = await engine.generate(engineId, built.payload);
        if (!result.ok) {
          if (customerReservation) await refundReservedGeneration(env.LUMI_DB,{
            accountId:principal.accountId,chargeId:customerReservation.chargeId
          });
          if (ownerReservation) await updateOwnerGenerationRequest(env.LUMI_DB,{
            accountId:principal.accountId,requestId:ownerReservation.requestId,status:"unknown"
          });
          return oauthResponse({
            error:"Não foi possível confirmar a geração no motor musical. Consulte o histórico antes de repetir.",
            code:result.code
          },result.httpStatus||502);
        }
        const taskId = result.data?.task_id || result.data?.id || result.data?.data?.task_id;
        if (typeof taskId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) {
          if (ownerReservation) await updateOwnerGenerationRequest(env.LUMI_DB,{
            accountId:principal.accountId,requestId:ownerReservation.requestId,status:"unknown"
          });
          return oauthResponse({error:"O motor respondeu sem um identificador de tarefa verificável. Não repita o pedido.",code:"TASK_ASSOCIATION_UNKNOWN"},502);
        }
        if (customerReservation && !(await attachGenerationTask(env.LUMI_DB,{
          accountId:principal.accountId,chargeId:customerReservation.chargeId,taskId
        }))) {
          return oauthResponse({error:"A tarefa foi iniciada, mas não foi associada à conta. Não repita o pedido.",code:"TASK_ASSOCIATION_UNKNOWN"},502);
        }
        if (ownerReservation && !(await updateOwnerGenerationRequest(env.LUMI_DB,{
          accountId:principal.accountId,requestId:ownerReservation.requestId,status:"pending",taskId
        }))) {
          await updateOwnerGenerationRequest(env.LUMI_DB,{
            accountId:principal.accountId,requestId:ownerReservation.requestId,status:"unknown"
          });
          return oauthResponse({error:"A tarefa foi iniciada, mas não foi registada com segurança. Não repita o pedido.",code:"TASK_ASSOCIATION_UNKNOWN"},502);
        }
        return oauthResponse({ok:true,generation:{id:taskId,state:"processing",status_url:"/api/integrations/v1/music/generations/"+encodeURIComponent(taskId)}},202);
      }
      if (isOAuthDownloadSubmit) {
        if (!(await audioDownloadSchemaReady(env))) {
          return oauthResponse({error:"O registo seguro de exportações ainda não foi instalado."},503);
        }
        if (!(await allowRateLimit(env,"oauth-download:"+principal.clientId+":"+principal.accountId))) {
          return oauthResponse({error:"Limite de exportações atingido."},429);
        }
        const match=path.match(/^\/api\/integrations\/v1\/music\/tracks\/([A-Za-z0-9_-]{8,128})\/download$/);
        const clipId=match?.[1]||"";
        const track=await findOAuthTrack(env.LUMI_DB,{accountId:principal.accountId,clipId});
        if (!track) return oauthResponse({error:"Esta faixa não pertence à biblioteca autorizada."},404);
        const rawBody=await request.text();
        if (rawBody.length>3000) return oauthResponse({error:"Pedido de exportação demasiado grande."},413);
        let body;
        try { body=rawBody ? JSON.parse(rawBody) : {}; } catch { return oauthResponse({error:"JSON inválido."},400); }
        if (!body || typeof body!=="object" || Array.isArray(body)) return oauthResponse({error:"Pedido inválido."},400);
        const formats=Array.isArray(body.formats)?[...body.formats]:["mp3"];
        if (formats.length<1 || formats.length>3 || formats.some(f=>!["mp3","m4a","wav"].includes(f)) || new Set(formats).size!==formats.length) {
          return oauthResponse({error:"Formato de áudio inválido."},400);
        }
        formats.sort();
        if (principal.role==="owner" && body.provider_cost_consent!==true) {
          return oauthResponse({error:"O Owner deve confirmar o custo externo do fornecedor nesta exportação.",code:"OWNER_COST_APPROVAL_REQUIRED"},403);
        }
        const engineId="musicapi";
        const oauthDownloadEngines=createEngineRegistry([createMusicApiAdapter({apiKey:env.MUSICAPI_KEY})]);
        const selectedEngine=oauthDownloadEngines.get(engineId);
        if (!selectedEngine || selectedEngine.status!=="active" || !selectedEngine.capabilities.includes("download")) {
          return oauthResponse({error:"A exportação não está disponível."},503);
        }
        const suppliedKey=request.headers.get("Idempotency-Key")||body.idempotency_key||"";
        if (!/^[A-Za-z0-9:_-]{8,120}$/.test(suppliedKey)) return oauthResponse({error:"Envie uma chave Idempotency-Key válida."},400);
        const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(principal.clientId+":"+principal.accountId+":"+suppliedKey));
        const idempotencyKey="oauth:"+[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
        const hashBytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({engineId,clipId,formats})));
        const requestHash=[...new Uint8Array(hashBytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
        const reservation=await reserveAudioDownload(env.LUMI_DB,{
          accountId:principal.accountId,role:principal.role,engineId,clipId,formats,idempotencyKey,requestHash
        });
        if (!reservation.ok) {
          const insufficient=reservation.code==="INSUFFICIENT_LUMI_CREDITS";
          const unavailable=reservation.code==="AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE";
          const conflict=["IDEMPOTENCY_KEY_CONFLICT","AUDIO_DOWNLOAD_ALREADY_IN_PROGRESS","AUDIO_DOWNLOAD_RESULT_UNKNOWN","AUDIO_DOWNLOAD_RESULT_UNAVAILABLE"].includes(reservation.code);
          return oauthResponse({error:insufficient?"Saldo insuficiente de créditos Lumi.":"Não foi possível iniciar esta exportação.",code:reservation.code},insufficient?402:unavailable?503:conflict?409:400);
        }
        let files=reservation.completed?reservation.response?.files:null;
        if (!files) {
          const result=await oauthDownloadEngines.processAudio(engineId,"download",{clip_id:clipId,formats});
          if (!result.ok) {
            if (result.code==="PROVIDER_CONNECTION_FAILED") {
              await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"unknown"});
              return oauthResponse({error:"Não foi possível confirmar a resposta do fornecedor. Não repita com outra chave.",code:"PROVIDER_RESULT_UNKNOWN"},502);
            }
            if (principal.role==="customer") {
              const refunded=await refundAudioDownload(env.LUMI_DB,{accountId:principal.accountId,requestId:reservation.requestId,idempotencyKey});
              if (!refunded) {
                await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"unknown"});
                return oauthResponse({error:"Não foi possível confirmar o reembolso. Não repita a operação.",code:"AUDIO_DOWNLOAD_REFUND_UNKNOWN"},503);
              }
            }
            await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"failed"});
            return oauthResponse({error:"O fornecedor recusou a exportação.",code:result.code},result.httpStatus||502);
          }
          if (result.pending || result.httpStatus===202) {
            const saved=await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"pending"});
            if (!saved) {
              await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"unknown"});
              return oauthResponse({error:"O fornecedor prepara o ficheiro, mas o estado não foi confirmado. Não repita com outra chave.",code:"AUDIO_DOWNLOAD_STATE_UNKNOWN"},502);
            }
            return oauthResponse({ok:true,pending:true,request_id:reservation.requestId,retry_after_seconds:20},202);
          }
          files=normalizeDownloadFiles(result.data,formats);
          if (!files.length || files.length!==formats.length) {
            await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"unknown"});
            return oauthResponse({error:"O fornecedor não devolveu todos os ficheiros solicitados.",code:"AUDIO_DOWNLOAD_RESULT_UNKNOWN"},502);
          }
          const saved=await updateAudioDownloadRequest(env.LUMI_DB,{requestId:reservation.requestId,accountId:principal.accountId,status:"completed",response:{files}});
          if (!saved) return oauthResponse({error:"O resultado foi criado, mas não foi guardado com segurança.",code:"AUDIO_DOWNLOAD_RESULT_UNKNOWN"},502);
        }
        return oauthResponse({ok:true,pending:false,request_id:reservation.requestId,files:files.map(file=>({
          format:file.format,download_url:"/api/integrations/v1/music/downloads/"+reservation.requestId+"/"+file.format
        }))},200);
      }
      if (isOAuthDownloadFile) {
        const match=path.match(/^\/api\/integrations\/v1\/music\/downloads\/([0-9a-f-]{36})\/(mp3|m4a|wav)$/i);
        const requestId=match?.[1]||"", format=match?.[2]||"";
        const row=await getAudioDownloadRequest(env.LUMI_DB,{accountId:principal.accountId,requestId});
        if (!row || row.status!=="completed") return oauthResponse({error:"Ficheiro não encontrado ou ainda não concluído."},404);
        let stored;
        try { stored=JSON.parse(row.response_json||"null"); } catch {}
        const file=Array.isArray(stored?.files)?stored.files.find(item=>item?.format===format):null;
        const allowedHosts=(env.MUSICAPI_CDN_HOSTS||"").split(",").map(host=>host.trim().toLowerCase()).filter(Boolean);
        if (!file || !isAllowedProviderFileUrl(file.file_url,allowedHosts)) {
          return oauthResponse({error:"A origem CDN do ficheiro não está autorizada na configuração do servidor."},503);
        }
        let upstream;
        try { upstream=await fetch(file.file_url,{method:"GET",redirect:"manual"}); }
        catch { return oauthResponse({error:"Não foi possível transferir o ficheiro do fornecedor."},502); }
        if (upstream.status!==200 || !upstream.body) {
          try { await upstream.body?.cancel(); } catch {}
          return oauthResponse({error:"O fornecedor não disponibilizou o ficheiro solicitado."},502);
        }
        const mime={mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav"}[format];
        const headers=new Headers({
          "Content-Type":mime,
          "Content-Disposition":'attachment; filename="lumi-'+row.clip_id+'.'+format+'"',
          "Cache-Control":"private, no-store",
          "X-Content-Type-Options":"nosniff",
          "Content-Security-Policy":"default-src 'none'"
        });
        const length=upstream.headers.get("Content-Length");
        if (length && /^[0-9]{1,12}$/.test(length)) headers.set("Content-Length",length);
        return new Response(upstream.body,{status:200,headers});
      }
      if (request.method === "GET" && path === "/api/integrations/v1/music/library") {
        try {
          const limitValue = Number(url.searchParams.get("limit") || 50);
          const clips = await listOAuthLibrary(env.LUMI_DB, {
            accountId:principal.accountId,
            limit:Number.isSafeInteger(limitValue) ? limitValue : 50
          });
          return oauthResponse({ok:true,tracks:clips.map(row => ({
            id:row.clip_id, source_task_id:row.source_task_id, created_at:row.created_at
          }))},200);
        } catch {
          return oauthResponse({error:"A biblioteca desta conta ainda não está disponível."},503);
        }
      }
      const trackMatch = path.match(/^\/api\/integrations\/v1\/music\/tracks\/([A-Za-z0-9_-]{8,128})$/);
      if (request.method === "GET" && trackMatch) {
        try {
          const track = await findOAuthTrack(env.LUMI_DB, {
            accountId:principal.accountId, clipId:trackMatch[1]
          });
          if (!track) return oauthResponse({error:"Faixa não encontrada nesta biblioteca."},404);
          return oauthResponse({ok:true,track:{
            id:track.clip_id,source_task_id:track.source_task_id,created_at:track.created_at
          }},200);
        } catch {
          return oauthResponse({error:"Não foi possível consultar esta faixa."},503);
        }
      }
      const taskMatch = path.match(/^\/api\/integrations\/v1\/music\/generations\/([A-Za-z0-9_-]{1,128})$/);
      if (request.method === "GET" && taskMatch) {
        try {
          const task = await findOAuthTask(env.LUMI_DB, {
            accountId:principal.accountId, role:principal.role, taskId:taskMatch[1]
          });
          if (!task) return oauthResponse({error:"Tarefa não encontrada nesta conta."},404);
          const engines = createEngineRegistry([createMusicApiAdapter({apiKey:env.MUSICAPI_KEY})]);
          const result = await engines.getTask(task.engine_id, task.task_id);
          if (!result.ok) return oauthResponse({error:"Não foi possível consultar a tarefa no motor musical.",code:result.code},result.httpStatus||502);
          const raw = result.data || {};
          const rawItems = Array.isArray(raw.data) ? raw.data : [];
          const tracks = rawItems.filter(item => item && typeof item.clip_id === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(item.clip_id))
            .map(item => ({
              id:item.clip_id,
              title:typeof item.title === "string" ? item.title.slice(0,120) : null,
              duration:typeof item.duration === "number" && Number.isFinite(item.duration) ? item.duration : null
            }));
          const providerState = String(raw.state || raw.status || task.status || "unknown").toLowerCase();
          const state = ["complete","completed","success","succeeded","finished"].includes(providerState) ? "completed"
            : ["failed","error","cancelled","canceled"].includes(providerState) ? "failed"
              : ["queued","pending","processing","running"].includes(providerState) ? "processing" : "unknown";
          if (state === "failed" && principal.role === "customer") {
            await settleGenerationTask(env.LUMI_DB,{accountId:principal.accountId,taskId:task.task_id,failed:true});
          }
          if (state === "completed") {
            if (principal.role === "customer") {
              await settleGenerationTask(env.LUMI_DB,{accountId:principal.accountId,taskId:task.task_id,failed:false});
            }
            const completedAt = new Date().toISOString();
            if (tracks.length) {
              await env.LUMI_DB.batch(tracks.map(track => env.LUMI_DB.prepare(
                "INSERT OR IGNORE INTO lumi_account_clips (clip_id, account_id, source_task_id, created_at) VALUES (?, ?, ?, ?)"
              ).bind(track.id,principal.accountId,task.task_id,completedAt)));
            }
          }
          return oauthResponse({ok:true,generation:{id:task.task_id,state,tracks}},200);
        } catch {
          return oauthResponse({error:"Não foi possível consultar esta tarefa."},503);
        }
      }
      return oauthResponse({error:"Recurso ou método não encontrado."},404);
    }

    if (url.pathname === "/api/integrations/v1/me" && request.method === "GET") {
      if (!(await oauthSchemaReady(env))) return json({error:"A integração OAuth ainda não foi instalada."},503,origin);
      const oauthToken = parseBearerToken(authHeader);
      const principal = oauthToken
        ? await resolveOAuthAccessToken(env.LUMI_DB, oauthToken, ["profile:read"])
        : null;
      if (!principal) return json({error:"Token OAuth inválido, expirado ou sem o scope profile:read."},401,origin);
      return json({
        ok:true,
        account:{id:principal.accountId,role:principal.role},
        client_id:principal.clientId,
        scopes:principal.scopes
      },200,origin);
    }

    if (url.pathname === "/api/integrations/v1/oauth/authorize" && request.method === "GET") {
      if (!accountSession) return json({error:"Entre no Lumi Music antes de autorizar uma integração."},401,origin);
      if (!(await oauthSchemaReady(env))) return json({error:"A integração OAuth ainda não foi instalada."},503,origin);
      const requestedScopes = (url.searchParams.get("scope") || "").split(" ").filter(Boolean);
      const details = await getOAuthClientAuthorizationDetails(env.LUMI_DB, {
        clientId:url.searchParams.get("client_id"),
        redirectUri:url.searchParams.get("redirect_uri"),
        scopes:requestedScopes
      });
      if (!details.ok) return json({error:details.error},400,origin);
      return json({ok:true,client:details.client,redirect_uri:details.redirectUri,scopes:details.scopes},200,origin);
    }

    if (url.pathname === "/api/integrations/v1/oauth/authorize" && request.method === "POST") {
      if (!accountSession) return json({error:"Entre no Lumi Music antes de autorizar uma integração."},401,origin);
      if (!(await oauthSchemaReady(env))) return json({error:"A integração OAuth ainda não foi instalada."},503,origin);
      const raw = await request.text();
      if (raw.length > 5000) return json({error:"Pedido demasiado grande."},413,origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({error:"Pedido OAuth inválido."},400,origin); }
      const result = await createOAuthAuthorizationCode(env.LUMI_DB, {
        accountId:accountSession.id,
        clientId:body?.client_id,
        redirectUri:body?.redirect_uri,
        scopes:Array.isArray(body?.scopes) ? body.scopes : [],
        codeChallenge:body?.code_challenge,
        codeChallengeMethod:body?.code_challenge_method,
        state:body?.state,
        consentGranted:body?.consent_granted === true
      });
      if (!result.ok) return json({error:result.error},400,origin);
      const callback = new URL(result.redirectUri);
      callback.searchParams.set("code",result.code);
      callback.searchParams.set("state",result.state);
      return json({ok:true,redirect_url:callback.href,expires_in:result.expiresIn},201,origin);
    }

    const grantRevokeMatch = url.pathname.match(/^\/api\/integrations\/v1\/oauth\/grants\/([A-Za-z0-9_-]{16,80})$/);
    if (grantRevokeMatch && request.method === "DELETE") {
      if (!accountSession) return json({error:"Entre no Lumi Music para gerir integrações."},401,origin);
      if (!(await oauthSchemaReady(env))) return json({error:"A integração OAuth ainda não foi instalada."},503,origin);
      const result = await revokeOAuthGrant(env.LUMI_DB, {
        accountId:accountSession.id,
        clientId:grantRevokeMatch[1]
      });
      return result.ok ? json({ok:true,revoked:result.revoked},200,origin) : json({error:result.error},400,origin);
    }

    if ((url.pathname.startsWith("/api/music/") || url.pathname.startsWith("/api/account/") || url.pathname.startsWith("/api/admin/")) && !authenticated) {
      return json({error:"Acesso protegido. Entre novamente no Lumi."},401,origin);
    }

    if (url.pathname.startsWith("/api/admin/") && accountSession.role !== "owner") {
      return json({error:"Apenas o proprietário pode administrar contas e créditos."},403,origin);
    }

    if (url.pathname === "/api/admin/invitations" && request.method === "POST") {
      if (!(await accountSchemaReady(env))) return json({error:"A administração de contas ainda não está configurada."},503,origin);
      const raw = await request.text();
      if (raw.length > 2000) return json({error:"Pedido muito grande."},413,origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({error:"Dados do convite inválidos."},400,origin); }
      const invitation = await createInvitation(env.LUMI_DB, {
        createdBy: accountSession.id,
        invitedEmail: body?.email || null,
        planId: "free",
        expiresInHours: body?.expires_in_hours
      });
      if (!invitation.ok) return json({error:"Não foi possível criar o convite. Verifique o e-mail e o plano disponível."},400,origin);
      return json({
        ok:true,
        invite_token:invitation.token,
        invited_email:invitation.invitedEmail,
        expires_at:invitation.expiresAt,
        plan:invitation.planId
      },201,origin);
    }

    if (url.pathname === "/api/admin/accounts" && request.method === "GET") {
      if (!(await accountSchemaReady(env))) return json({error:"A administração de contas ainda não está configurada."},503,origin);
      const status = url.searchParams.get("status");
      const validStatus = ["pending","active","suspended"].includes(status) ? status : null;
      const query = validStatus
        ? "SELECT account_id, email_normalized, display_name, status, plan_id, created_at, COALESCE((SELECT SUM(delta) FROM lumi_credit_ledger WHERE account_id = lumi_accounts.account_id), 0) AS credit_balance FROM lumi_accounts WHERE role = 'customer' AND status = ? ORDER BY created_at DESC LIMIT 200"
        : "SELECT account_id, email_normalized, display_name, status, plan_id, created_at, COALESCE((SELECT SUM(delta) FROM lumi_credit_ledger WHERE account_id = lumi_accounts.account_id), 0) AS credit_balance FROM lumi_accounts WHERE role = 'customer' ORDER BY created_at DESC LIMIT 200";
      const result = validStatus
        ? await env.LUMI_DB.prepare(query).bind(validStatus).all()
        : await env.LUMI_DB.prepare(query).all();
      return json({ok:true,accounts:result.results||[]},200,origin);
    }

    const accountAdminMatch = url.pathname.match(/^\/api\/admin\/accounts\/([A-Za-z0-9-]{36})\/(activate|suspend|credits)$/);
    if (accountAdminMatch && request.method === "POST") {
      if (!(await accountSchemaReady(env))) return json({error:"A administração de contas ainda não está configurada."},503,origin);
      const targetId = accountAdminMatch[1];
      const action = accountAdminMatch[2];
      if (action === "activate" || action === "suspend") {
        const status = action === "activate" ? "active" : "suspended";
        const result = await env.LUMI_DB.prepare(
          "UPDATE lumi_accounts SET status = ?, updated_at = ? WHERE account_id = ? AND role = 'customer'"
        ).bind(status,new Date().toISOString(),targetId).run();
        if ((result?.meta?.changes||0) !== 1) return json({error:"Conta de cliente não encontrada."},404,origin);
        if (action === "suspend") {
          await env.LUMI_DB.prepare(
            "UPDATE lumi_account_sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL"
          ).bind(new Date().toISOString(),targetId).run();
        }
        return json({ok:true,account_id:targetId,status},200,origin);
      }
      const raw = await request.text();
      if (raw.length > 2000) return json({error:"Pedido muito grande."},413,origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({error:"Dados de créditos inválidos."},400,origin); }
      const grant = await grantAccountCredits(env.LUMI_DB, {
        accountId:targetId,
        amount:body?.amount,
        idempotencyKey:body?.idempotency_key,
        createdBy:accountSession.id
      });
      if (!grant.ok) return json({error:"Não foi possível adicionar créditos.",code:grant.code},400,origin);
      return json({ok:true,account_id:targetId,balance:grant.balance},200,origin);
    }

    if (url.pathname === "/api/account/password" && request.method === "POST") {
      if (accountSession.role !== "customer") {
        return json({error:"A alteração de senha por este formulário está disponível apenas para contas de cliente."},403,origin);
      }
      const raw = await request.text();
      if (raw.length > 4000) return json({error:"Pedido muito grande."},413,origin);
      let body;
      try { body = JSON.parse(raw); } catch { return json({error:"Dados de senha inválidos."},400,origin); }
      const result = await changeCustomerPassword(env.LUMI_DB,{
        accountId:accountSession.id,
        currentPassword:body?.current_password,
        newPassword:body?.new_password
      });
      if (!result.ok) {
        const status = result.code === "CURRENT_PASSWORD_INVALID" ? 401 : 400;
        const message = result.code === "CURRENT_PASSWORD_INVALID"
          ? "A senha atual não está correta."
          : "A nova senha deve ter entre 12 e 128 caracteres.";
        return json({error:message,code:result.code},status,origin);
      }
      await revokeOtherAccountSessions(env.LUMI_DB,accountSession.id,suppliedCredential);
      return json({ok:true,message:"Senha alterada. As outras sessões da conta foram terminadas."},200,origin);
    }

    if (url.pathname === "/api/account/me" && request.method === "GET") {
      const accountsEnabled = await accountSchemaReady(env);
      const balance = accountSession.internalCreditsUnlimited
        ? null
        : (accountsEnabled ? await getAccountCreditBalance(env.LUMI_DB, accountSession.id) : accountSession.creditBalance);
      return json({
        ok: true,
        account: {
          id: accountSession.id,
          displayName: accountSession.displayName,
          email: accountSession.email,
          role: accountSession.role,
          plan: accountSession.plan,
          internalCreditsUnlimited: accountSession.internalCreditsUnlimited,
          creditBalance: balance,
          providerCreditsRequired: true,
          individualCustomerAccountsEnabled: accountsEnabled
        }
      }, 200, origin);
    }

    if (url.pathname === "/api/account/credits/history" && request.method === "GET") {
      if (accountSession.role !== "customer") {
        return json({error:"O histórico de créditos Lumi está disponível nas contas de clientes."},403,origin);
      }
      if (!(await accountSchemaReady(env)) || !env.LUMI_DB) {
        return json({error:"O histórico de créditos ainda não está configurado."},503,origin);
      }
      try {
        const [balance, ledger] = await Promise.all([
          getAccountCreditBalance(env.LUMI_DB, accountSession.id),
          env.LUMI_DB.prepare(
            "SELECT entry_id, delta, reason, reference_id, created_at FROM lumi_credit_ledger WHERE account_id = ? ORDER BY created_at DESC LIMIT 50"
          ).bind(accountSession.id).all()
        ]);
        return json({ok:true,balance,entries:ledger.results||[]},200,origin);
      } catch {
        return json({error:"Não foi possível consultar o histórico de créditos."},503,origin);
      }
    }

    // Customers read only their own Lumi ledger; Owner may perform a read-only
    // provider balance lookup. Paid download handling is implemented below the engine registry.

    const engines = createEngineRegistry([
      createMusicApiAdapter({ apiKey: env.MUSICAPI_KEY })
    ]);
    // Provider downloads are account-scoped and idempotent. A 202 retry reuses
    // the same reservation; customers are charged 2 Lumi credits once, Owner
    // requires explicit per-operation provider-cost consent.
    if (url.pathname === "/api/music/download" && request.method === "POST") {
      if (!(await audioDownloadSchemaReady(env))) {
        return json({error:"O registo seguro de exportações ainda não foi instalado.",code:"AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE"},503,origin);
      }
      const rateKey = "download:" + accountSession.id;
      if (!(await allowRateLimit(env, rateKey))) {
        return json({error:"Limite de exportações atingido. Aguarde um pouco e tente novamente."},429,origin);
      }
      const rawBody = await request.text();
      if (rawBody.length > 3000) return json({error:"Pedido de exportação demasiado grande."},413,origin);
      let body;
      try { body = JSON.parse(rawBody); }
      catch { return json({error:"Envie um JSON válido."},400,origin); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({error:"O conteúdo enviado deve ser um objeto JSON."},400,origin);
      }
      const clipId = typeof body.clip_id === "string" ? body.clip_id.trim() : "";
      const formats = Array.isArray(body.formats) ? [...body.formats] : [];
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(clipId) ||
          formats.length < 1 || formats.length > 3 ||
          formats.some(format => !["mp3","m4a","wav"].includes(format)) ||
          new Set(formats).size !== formats.length) {
        return json({error:"Identificador ou formato de áudio inválido.",code:"INVALID_AUDIO_DOWNLOAD_REQUEST"},400,origin);
      }
      formats.sort();
      if (accountSession.role === "customer") {
        let ownedClip = null;
        try {
          ownedClip = await env.LUMI_DB.prepare(
            "SELECT clip_id FROM lumi_account_clips WHERE account_id = ? AND clip_id = ? LIMIT 1"
          ).bind(accountSession.id,clipId).first();
        } catch {
          return json({error:"A verificação de propriedade do áudio ainda não está disponível."},503,origin);
        }
        if (!ownedClip) return json({error:"Esta música não pertence a esta conta ou ainda não foi sincronizada."},404,origin);
      } else if (body.provider_cost_consent !== true) {
        return json({error:"Confirme explicitamente o custo de 2 créditos do fornecedor antes de exportar.",code:"OWNER_COST_APPROVAL_REQUIRED"},403,origin);
      }

      const engineId = typeof body.engine_id === "string" && body.engine_id.trim()
        ? body.engine_id.trim()
        : "musicapi";
      const selectedEngine = engines.get(engineId);
      if (!selectedEngine || selectedEngine.status !== "active" ||
          !selectedEngine.capabilities.includes("download")) {
        return json({error:"A exportação não está disponível neste motor.",code:"ENGINE_NOT_AVAILABLE"},400,origin);
      }
      const idempotencyKey = request.headers.get("Idempotency-Key") || body.idempotency_key || "";
      const requestBytes = new TextEncoder().encode(JSON.stringify({engineId,clipId,formats}));
      const requestDigest = await crypto.subtle.digest("SHA-256",requestBytes);
      const requestHash = Array.from(new Uint8Array(requestDigest),byte => byte.toString(16).padStart(2,"0")).join("");
      const reservation = await reserveAudioDownload(env.LUMI_DB,{
        accountId:accountSession.id,
        role:accountSession.role,
        engineId,
        clipId,
        formats,
        idempotencyKey,
        requestHash
      });
      if (!reservation.ok) {
        const insufficient = reservation.code === "INSUFFICIENT_LUMI_CREDITS";
        const unavailable = reservation.code === "AUDIO_DOWNLOAD_LEDGER_UNAVAILABLE";
        const conflict = [
          "IDEMPOTENCY_KEY_CONFLICT",
          "AUDIO_DOWNLOAD_ALREADY_IN_PROGRESS",
          "AUDIO_DOWNLOAD_RESULT_UNKNOWN",
          "AUDIO_DOWNLOAD_RESULT_UNAVAILABLE"
        ].includes(reservation.code);
        return json({
          error: insufficient
            ? "Saldo insuficiente: esta exportação custa 2 créditos Lumi."
            : unavailable
              ? "O registo seguro de exportações está indisponível."
              : "Este pedido já foi iniciado ou não pode ser repetido com estes dados.",
          code: reservation.code
        }, insufficient ? 402 : unavailable ? 503 : conflict ? 409 : 400, origin);
      }
      if (reservation.completed) {
        return json({ok:true,files:reservation.response.files,cached:true},200,origin);
      }

      const result = await engines.processAudio(engineId,"download",{clip_id:clipId,formats});
      if (!result.ok) {
        if (result.code === "PROVIDER_CONNECTION_FAILED") {
          await updateAudioDownloadRequest(env.LUMI_DB,{
            requestId:reservation.requestId,accountId:accountSession.id,status:"unknown"
          });
          return json({
            error:"Não foi possível confirmar se o fornecedor recebeu o pedido. A reserva foi mantida por segurança; não repita a operação.",
            code:"PROVIDER_RESULT_UNKNOWN"
          },502,origin);
        }
        if (accountSession.role === "customer") {
          const refunded = await refundAudioDownload(env.LUMI_DB,{
            accountId:accountSession.id,requestId:reservation.requestId,idempotencyKey
          });
          if (!refunded) {
            await updateAudioDownloadRequest(env.LUMI_DB,{
              requestId:reservation.requestId,accountId:accountSession.id,status:"unknown"
            });
            return json({
              error:"O fornecedor recusou o pedido, mas não foi possível confirmar a devolução dos créditos. Não repita a operação; o saldo precisa de verificação.",
              code:"AUDIO_DOWNLOAD_REFUND_UNKNOWN"
            },503,origin);
          }
        }
        await updateAudioDownloadRequest(env.LUMI_DB,{
          requestId:reservation.requestId,accountId:accountSession.id,status:"failed"
        });
        return json({
          error:result.code === "PROVIDER_RATE_LIMITED"
            ? "O fornecedor está temporariamente limitado. A reserva de créditos foi devolvida."
            : "O fornecedor recusou a exportação. A reserva de créditos foi devolvida.",
          code:result.code
        },result.httpStatus||502,origin);
      }

      if (result.pending || result.httpStatus === 202) {
        const saved = await updateAudioDownloadRequest(env.LUMI_DB,{
          requestId:reservation.requestId,accountId:accountSession.id,status:"pending"
        });
        if (!saved) {
          await updateAudioDownloadRequest(env.LUMI_DB,{
            requestId:reservation.requestId,accountId:accountSession.id,status:"unknown"
          });
          return json({error:"O fornecedor está a preparar o ficheiro, mas o estado não pôde ser guardado. Não repita com outra chave.",code:"AUDIO_DOWNLOAD_STATE_UNKNOWN"},502,origin);
        }
        return json({ok:true,pending:true},202,origin);
      }

      const files = normalizeDownloadFiles(result.data,formats);
      if (!files.length || files.length !== formats.length) {
        await updateAudioDownloadRequest(env.LUMI_DB,{
          requestId:reservation.requestId,accountId:accountSession.id,status:"unknown"
        });
        return json({
          error:"O fornecedor concluiu a exportação sem devolver todos os ficheiros solicitados. A operação foi preservada para verificação.",
          code:"AUDIO_DOWNLOAD_RESULT_UNKNOWN"
        },502,origin);
      }
      const responsePayload = {files};
      const completed = await updateAudioDownloadRequest(env.LUMI_DB,{
        requestId:reservation.requestId,accountId:accountSession.id,status:"completed",response:responsePayload
      });
      if (!completed) {
        return json({error:"O ficheiro foi preparado, mas não foi possível guardar o resultado com segurança.",code:"AUDIO_DOWNLOAD_RESULT_UNKNOWN"},502,origin);
      }
      return json({ok:true,files},200,origin);
    }

    // Read-only catalog exposes capabilities, never credentials or adapter internals.
    if (url.pathname === "/api/music/engines" && request.method === "GET") {
      return json({ ok: true, engines: engines.list() }, 200, origin);
    }

    // Read-only balance lookup: customer ledger for customers, provider balance for Owner.
    if (url.pathname === "/api/music/credits" && request.method === "GET") {
      const engineId = url.searchParams.get("engine_id") || "musicapi";
      const engine = engines.get(engineId);
      if (!engine || engine.status !== "active") {
        return json({error:"O motor selecionado não está disponível.",code:"ENGINE_NOT_AVAILABLE"},503,origin);
      }
      if (accountSession.role === "customer") {
        if (!env.LUMI_DB) return json({error:"O saldo Lumi ainda não está configurado."},503,origin);
        const balance = await getAccountCreditBalance(env.LUMI_DB, accountSession.id);
        return json({credits:balance,extra_credits:0,source:"lumi",generationCost:engine.generationCost},200,origin);
      }
      const result = await engines.getCredits(engineId);
      if (!result.ok) {
        const status = result.httpStatus || (result.code === "ENGINE_NOT_FOUND" ? 404 : 503);
        return json({ error: "Não foi possível consultar o saldo do motor selecionado.", code: result.code }, status, origin);
      }
      return json({...result.data,source:"provider",generationCost:engine.generationCost}, result.httpStatus || 200, origin);
    }

    if (url.pathname === "/api/music/create" && request.method === "POST") {
      // Apply the short burst limit per customer account; keep a separate Owner/IP bucket.
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const generationLimitKey = accountSession.role === "customer"
        ? "customer:" + accountSession.id
        : "owner:" + clientIp;
      if (!(await allowRateLimit(env, generationLimitKey))) {
        return json({ error: "Limite de gerações atingido. Aguarde um minuto e tente novamente." }, 429, origin);
      }
      const rawBody = await request.text();
      if (rawBody.length > 16000) {
        return json({ error: "Pedido muito grande. Reduza a letra ou a descrição." }, 413, origin);
      }
      let body;
      try { body = JSON.parse(rawBody); }
      catch { return json({ error: "Envie um JSON válido." }, 400, origin); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({ error: "O conteúdo enviado deve ser um objeto JSON." }, 400, origin);
      }

      const custom = body.custom_mode === true;
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (title.length > 80) return json({ error: "O título deve ter no máximo 80 caracteres." }, 400, origin);
      const mv = typeof body.mv === "string" ? body.mv : "sonic-v6-1";
      const allowedModels = new Set([
        "sonic-v4-5", "sonic-v4-5-plus", "sonic-v5", "sonic-v5-5",
        "sonic-v6", "sonic-v6-wild", "sonic-v6-mini", "sonic-v6-1", "sonic-v6-1-wild"
      ]);
      if (!allowedModels.has(mv)) return json({ error: "Modelo não permitido." }, 400, origin);
      if (!title) return json({ error: "Informe o título da música." }, 400, origin);

      const payload = {
        task_type: "create_music",
        custom_mode: custom,
        mv,
        title,
        make_instrumental: body.make_instrumental === true
      };

      if (body.vocal_gender !== undefined) {
        if (body.vocal_gender !== "m" && body.vocal_gender !== "f") {
          return json({ error: "vocal_gender deve ser m (masculina) ou f (feminina)." }, 400, origin);
        }
        payload.vocal_gender = body.vocal_gender;
      }

      if (custom) {
        if (typeof body.prompt !== "string" || !body.prompt.trim()) {
          return json({ error: "Informe a letra da música." }, 400, origin);
        }
        if (body.prompt.length > 5000) {
          return json({ error: "A letra deve ter no máximo 5.000 caracteres." }, 400, origin);
        }
        payload.prompt = body.prompt.trim();
        payload.tags = typeof body.tags === "string" ? body.tags.trim().slice(0, 1000) : "";
      } else {
        if (typeof body.gpt_description_prompt !== "string" || !body.gpt_description_prompt.trim()) {
          return json({ error: "Descreva a música que deseja criar." }, 400, origin);
        }
        if (body.gpt_description_prompt.length > 400) {
          return json({ error: "A descrição deve ter no máximo 400 caracteres." }, 400, origin);
        }
        payload.gpt_description_prompt = body.gpt_description_prompt.trim();
        payload.tags = typeof body.tags === "string" ? body.tags.trim().slice(0, 1000) : "";
      }

      const engineId = typeof body.engine_id === "string" && body.engine_id.trim()
        ? body.engine_id.trim()
        : "musicapi";
      const selectedEngine = engines.get(engineId);
      if (!selectedEngine || selectedEngine.status !== "active") {
        return json({ error: "O motor selecionado não está disponível.", code: "ENGINE_NOT_AVAILABLE" }, 400, origin);
      }
      if (!Number.isSafeInteger(selectedEngine.generationCost) || selectedEngine.generationCost < 0) {
        return json({error:"O custo do motor não está confirmado. Nenhuma geração foi enviada."},503,origin);
      }
      let reservation = null;
      if (accountSession.role === "customer") {
        if (!env.LUMI_DB) return json({error:"O sistema de créditos Lumi ainda não está configurado."},503,origin);
        const idempotencyKey = request.headers.get("Idempotency-Key") || body.idempotency_key;
        reservation = await reserveGenerationCredits(env.LUMI_DB, {
          accountId:accountSession.id,
          engineId,
          credits:selectedEngine.generationCost,
          idempotencyKey
        });
        if (!reservation.ok) {
          const status = reservation.code === "INSUFFICIENT_LUMI_CREDITS" ? 402 : 409;
          const message = status === 402
            ? "Saldo insuficiente de créditos Lumi. Nenhuma geração foi enviada."
            : "Este pedido já foi processado ou não pode ser repetido. Atualize o estúdio antes de tentar novamente.";
          return json({error:message,code:reservation.code},status,origin);
        }
      }
      let ownerRequestReservation = null;
      // Owner generation requires explicit per-request cost consent and a durable
      // D1 idempotency reservation before the provider can be called.
      if (accountSession.role === "owner") {
        const providerCostConsent = body.provider_cost_consent === true;
        const idempotencyKey = request.headers.get("Idempotency-Key") || body.idempotency_key || "";
        if (!providerCostConsent) {
          return json({
            error: "Confirme explicitamente o custo do fornecedor antes de gerar.",
            code: "OWNER_COST_APPROVAL_REQUIRED"
          }, 403, origin);
        }
        if (!/^[A-Za-z0-9:_-]{8,120}$/.test(idempotencyKey)) {
          return json({
            error: "Chave de pedido inválida. Atualize o estúdio e confirme novamente.",
            code: "IDEMPOTENCY_KEY_REQUIRED"
          }, 400, origin);
        }
        if (!env.LUMI_DB) {
          return json({error:"O registo seguro de pedidos ainda não está configurado.",code:"OWNER_GENERATION_LEDGER_UNAVAILABLE"},503,origin);
        }
        const requestBytes = new TextEncoder().encode(JSON.stringify(payload));
        const requestDigest = await crypto.subtle.digest("SHA-256", requestBytes);
        const requestHash = Array.from(new Uint8Array(requestDigest), byte => byte.toString(16).padStart(2,"0")).join("");
        ownerRequestReservation = await reserveOwnerGenerationRequest(env.LUMI_DB, {
          accountId: accountSession.id, engineId, idempotencyKey, requestHash
        });
        if (!ownerRequestReservation.ok) {
          const ledgerUnavailable = ownerRequestReservation.code === "OWNER_GENERATION_LEDGER_UNAVAILABLE";
          return json({
            error: ledgerUnavailable
              ? "O registo seguro de geração ainda não foi instalado. Nenhuma música foi enviada."
              : "Este pedido já foi registado. Não repita a geração; verifique o histórico primeiro.",
            code: ownerRequestReservation.code
          }, ledgerUnavailable ? 503 : 409, origin);
        }
      }
      const result = await engines.generate(engineId, payload);
      if (!result.ok) {
        if (reservation) await refundReservedGeneration(env.LUMI_DB,{accountId:accountSession.id,chargeId:reservation.chargeId});
        if (ownerRequestReservation) {
          await updateOwnerGenerationRequest(env.LUMI_DB, {
            accountId: accountSession.id, requestId: ownerRequestReservation.requestId, status: "unknown"
          });
        }
        const message = result.code === "PROVIDER_RATE_LIMITED"
          ? "O motor musical está temporariamente limitado. Os créditos Lumi reservados foram devolvidos."
          : result.code === "PROVIDER_AUTH_FAILED"
            ? "A autenticação do motor musical falhou. O administrador precisa verificar a configuração."
            : "Não foi possível confirmar o resultado no motor musical. Verifique o histórico antes de tentar novamente.";
        return json({ error: message, code: result.code }, result.httpStatus || 502, origin);
      }
      if (ownerRequestReservation) {
        const ownerTaskId = result.data?.task_id || result.data?.id || result.data?.data?.task_id;
        if (!ownerTaskId || !(await updateOwnerGenerationRequest(env.LUMI_DB, {
          accountId: accountSession.id, requestId: ownerRequestReservation.requestId,
          status: "pending", taskId: String(ownerTaskId)
        }))) {
          await updateOwnerGenerationRequest(env.LUMI_DB, {
            accountId: accountSession.id, requestId: ownerRequestReservation.requestId, status: "unknown"
          });
          return json({error:"O motor recebeu o pedido, mas o Lumi não conseguiu registar a tarefa com segurança. Não repita a geração até verificar o histórico.",code:"OWNER_TASK_ASSOCIATION_UNKNOWN"},502,origin);
        }
      }
      if (reservation) {
        const taskId = result.data?.task_id || result.data?.id || result.data?.data?.task_id;
        if (!taskId || !(await attachGenerationTask(env.LUMI_DB,{
          accountId:accountSession.id,chargeId:reservation.chargeId,taskId:String(taskId)
        }))) {
          await refundReservedGeneration(env.LUMI_DB,{accountId:accountSession.id,chargeId:reservation.chargeId});
          return json({error:"Não foi possível associar a tarefa à conta. Os créditos Lumi foram devolvidos.",code:"TASK_ASSOCIATION_FAILED"},502,origin);
        }
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    const audioAction = url.pathname.match(/^\/api\/music\/(stems\/basic|stems\/full)$/);
    if (audioAction && request.method === "POST") {
      const action = audioAction[1];
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const actionLimitKey = accountSession.role === "customer"
        ? "customer:" + accountSession.id
        : "owner:" + clientIp;
      if (!(await allowRateLimit(env, actionLimitKey))) {
        return json({error:"Limite de processamento atingido. Aguarde um minuto e tente novamente."},429,origin);
      }
      const rawBody = await request.text();
      if (rawBody.length > 3000) return json({error:"Pedido de processamento demasiado grande."},413,origin);
      let body;
      try { body = JSON.parse(rawBody); }
      catch { return json({error:"Envie um JSON válido."},400,origin); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({error:"O conteúdo enviado deve ser um objeto JSON."},400,origin);
      }
      const clipId = typeof body.clip_id === "string" ? body.clip_id.trim() : "";
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(clipId)) {
        return json({error:"Identificador de áudio inválido."},400,origin);
      }
      if (accountSession.role === "customer") {
        if (!env.LUMI_DB) return json({error:"O registo de propriedade de áudio ainda não está configurado."},503,origin);
        let ownedClip = null;
        try {
          ownedClip = await env.LUMI_DB.prepare(
            "SELECT clip_id FROM lumi_account_clips WHERE account_id = ? AND clip_id = ? LIMIT 1"
          ).bind(accountSession.id,clipId).first();
        } catch {
          return json({error:"A verificação de propriedade do áudio ainda não está disponível."},503,origin);
        }
        if (!ownedClip) return json({error:"Esta música não pertence a esta conta ou ainda não foi sincronizada."},404,origin);
      }
      const engineId = typeof body.engine_id === "string" && body.engine_id.trim()
        ? body.engine_id.trim()
        : "musicapi";
      const selectedEngine = engines.get(engineId);
      if (!selectedEngine || selectedEngine.status !== "active") {
        return json({error:"O motor selecionado não está disponível.",code:"ENGINE_NOT_AVAILABLE"},400,origin);
      }
      const operationCost = action === "stems/basic" ? 30 : 75;
      const idempotencyKey = request.headers.get("Idempotency-Key") || body.idempotency_key || "";
      if (!/^[A-Za-z0-9:_-]{8,120}$/.test(idempotencyKey)) {
        return json({error:"Chave de pedido inválida. Atualize o estúdio e confirme novamente.",code:"IDEMPOTENCY_KEY_REQUIRED"},400,origin);
      }

      let customerReservation = null;
      let ownerReservation = null;
      const operationPayload = { action, clip_id: clipId };
      if (accountSession.role === "customer") {
        if (!env.LUMI_DB) return json({error:"O sistema de créditos Lumi ainda não está configurado."},503,origin);
        customerReservation = await reserveGenerationCredits(env.LUMI_DB,{
          accountId:accountSession.id,
          engineId,
          credits:operationCost,
          idempotencyKey
        });
        if (!customerReservation.ok) {
          const insufficient = customerReservation.code === "INSUFFICIENT_LUMI_CREDITS";
          return json({
            error:insufficient
              ? "Saldo insuficiente de créditos Lumi para este processamento."
              : "Este pedido já foi registado ou não pode ser repetido.",
            code:customerReservation.code
          },insufficient?402:409,origin);
        }
      } else {
        if (body.provider_cost_consent !== true) {
          return json({error:"Confirme explicitamente o custo do fornecedor antes de processar faixas.",code:"OWNER_COST_APPROVAL_REQUIRED"},403,origin);
        }
        if (!env.LUMI_DB) return json({error:"O registo seguro de pedidos ainda não está configurado.",code:"OWNER_GENERATION_LEDGER_UNAVAILABLE"},503,origin);
        const requestBytes = new TextEncoder().encode(JSON.stringify(operationPayload));
        const requestDigest = await crypto.subtle.digest("SHA-256",requestBytes);
        const requestHash = Array.from(new Uint8Array(requestDigest),byte=>byte.toString(16).padStart(2,"0")).join("");
        ownerReservation = await reserveOwnerGenerationRequest(env.LUMI_DB,{
          accountId:accountSession.id,engineId,idempotencyKey,requestHash
        });
        if (!ownerReservation.ok) {
          const unavailable = ownerReservation.code === "OWNER_GENERATION_LEDGER_UNAVAILABLE";
          return json({
            error:unavailable
              ? "O registo seguro de pedidos ainda não está disponível."
              : "Este pedido já foi registado. Não repita o processamento.",
            code:ownerReservation.code
          },unavailable?503:409,origin);
        }
      }

      const result = await engines.processAudio(engineId,action,{clip_id:clipId});
      if (!result.ok) {
        if (result.code === "PROVIDER_CONNECTION_FAILED") {
          if (ownerReservation) await updateOwnerGenerationRequest(env.LUMI_DB,{
            accountId:accountSession.id,requestId:ownerReservation.requestId,status:"unknown"
          });
          return json({
            error:"Não foi possível confirmar se o fornecedor recebeu o pedido. Os créditos ficam reservados por segurança; não repita a operação.",
            code:"PROVIDER_RESULT_UNKNOWN"
          },502,origin);
        }
        if (customerReservation) await refundReservedGeneration(env.LUMI_DB,{
          accountId:accountSession.id,chargeId:customerReservation.chargeId
        });
        if (ownerReservation) await updateOwnerGenerationRequest(env.LUMI_DB,{
          accountId:accountSession.id,requestId:ownerReservation.requestId,status:"failed"
        });
        return json({
          error:result.code==="PROVIDER_RATE_LIMITED"
            ? "O fornecedor está temporariamente limitado. Os créditos Lumi foram devolvidos."
            : "O fornecedor recusou o processamento. Nenhuma tarefa foi iniciada e os créditos Lumi foram devolvidos.",
          code:result.code
        },result.httpStatus||502,origin);
      }

      const taskId = result.data?.task_id || result.data?.id || result.data?.data?.task_id;
      if (typeof taskId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) {
        if (ownerReservation) await updateOwnerGenerationRequest(env.LUMI_DB,{
          accountId:accountSession.id,requestId:ownerReservation.requestId,status:"unknown"
        });
        return json({
          error:"O fornecedor respondeu sem um identificador de tarefa verificável. Não repita o pedido até verificar o histórico.",
          code:"PROVIDER_TASK_ASSOCIATION_UNKNOWN"
        },502,origin);
      }
      if (customerReservation && !(await attachGenerationTask(env.LUMI_DB,{
        accountId:accountSession.id,chargeId:customerReservation.chargeId,taskId
      }))) {
        return json({
          error:"O fornecedor recebeu o pedido, mas o Lumi não conseguiu associar a tarefa à conta. Não repita o processamento.",
          code:"TASK_ASSOCIATION_UNKNOWN"
        },502,origin);
      }
      if (ownerReservation && !(await updateOwnerGenerationRequest(env.LUMI_DB,{
        accountId:accountSession.id,requestId:ownerReservation.requestId,status:"pending",taskId
      }))) {
        await updateOwnerGenerationRequest(env.LUMI_DB,{
          accountId:accountSession.id,requestId:ownerReservation.requestId,status:"unknown"
        });
        return json({
          error:"O fornecedor recebeu o pedido, mas o Lumi não conseguiu registar a tarefa. Não repita o processamento.",
          code:"OWNER_TASK_ASSOCIATION_UNKNOWN"
        },502,origin);
      }
      return json(result.data,result.httpStatus||200,origin);
    }

    const taskMatch = url.pathname.match(/^\/api\/music\/task\/([A-Za-z0-9_-]+)$/);
    if (taskMatch && request.method === "GET") {
      const engineId = url.searchParams.get("engine_id") || "musicapi";
      const taskId = taskMatch[1];
      if (accountSession.role === "customer") {
        if (!env.LUMI_DB) return json({error:"O histórico de tarefas ainda não está configurado."},503,origin);
        const ownedTask = await env.LUMI_DB.prepare(
          "SELECT charge_id, engine_id FROM lumi_generation_charges WHERE account_id = ? AND task_id = ? LIMIT 1"
        ).bind(accountSession.id,taskId).first();
        if (!ownedTask || ownedTask.engine_id !== engineId) return json({error:"Tarefa não encontrada nesta conta."},404,origin);
      }
      const result = await engines.getTask(engineId, taskId);
      if (!result.ok) {
        const status = result.httpStatus || (result.code === "ENGINE_NOT_FOUND" ? 404 : 503);
        return json({ error: "Não foi possível consultar a tarefa no motor selecionado.", code: result.code }, status, origin);
      }
      if (accountSession.role === "customer") {
        const state = String(result.data?.state || result.data?.status || "").toLowerCase();
        if (["failed","error","cancelled","canceled"].includes(state)) {
          await settleGenerationTask(env.LUMI_DB,{accountId:accountSession.id,taskId,failed:true});
        } else if (["complete","completed","success","succeeded","finished"].includes(state)) {
          await settleGenerationTask(env.LUMI_DB,{accountId:accountSession.id,taskId,failed:false});
          const completedClips = Array.isArray(result.data?.data)
            ? result.data.data.filter(item => item && typeof item.clip_id === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(item.clip_id))
            : [];
          if (completedClips.length) {
            const timestamp = new Date().toISOString();
            await env.LUMI_DB.batch(completedClips.map(item => env.LUMI_DB.prepare(
              "INSERT OR IGNORE INTO lumi_account_clips (clip_id, account_id, source_task_id, created_at) VALUES (?, ?, ?, ?)"
            ).bind(item.clip_id,accountSession.id,taskId,timestamp)));
          }
        }
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    return json({ error: "Rota não encontrada." }, 404, origin);
  }
};
