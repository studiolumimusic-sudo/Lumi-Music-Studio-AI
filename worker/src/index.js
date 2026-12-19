import { createEngineRegistry } from "./engines/registry.js";
import { createMusicApiAdapter } from "./engines/musicapi.js";
import {
  createInvitation,
  changeCustomerPassword,
  revokeOtherAccountSessions,
  grantAccountCredits,
  loginCustomer,
  registerCustomer,
  resolveAccountSession,
  reserveGenerationCredits,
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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
 
function base64UrlEncode(bytes) {
 let binary = "";
 for (const byte of bytes) binary += String.fromCharCode(byte);
 return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(value) {
 const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
 const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
 return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function signSessionPayload(payload, password) {
 const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
 return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}
async function createSessionToken(password) {
 const expiresAt = Math.floor(Date.now()/1000) + 8*60*60;
 const payload = "v1." + expiresAt + "." + crypto.randomUUID();
 return {token:payload+"."+base64UrlEncode(await signSessionPayload(payload,password)),expiresAt};
}
async function verifySessionToken(token,password) {
 if(!password||typeof token!=="string") return false;
 const parts=token.split(".");
 if(parts.length!==4||parts[0]!=="v1") return false;
 const exp=Number(parts[1]);
 if(!Number.isSafeInteger(exp)||exp<=Math.floor(Date.now()/1000)||! /^[0-9a-f-]{36}$/i.test(parts[2])) return false;
 try {
  const supplied=base64UrlDecode(parts[3]);
  const expected=await signSessionPayload(parts.slice(0,3).join("."),password);
  if(supplied.length!==expected.length)return false;
  let difference=0;
  for(let i=0;i<expected.length;i++)difference|=supplied[i]^expected[i];
  return difference===0;
 } catch { return false; }
}

async function resolveRequestAccount(token, env) {
  if (await verifySessionToken(token, env.LUMI_ACCESS_PASSWORD || "")) {
    return {
      id: "lumi-owner-v1",
      displayName: "Lumi Owner",
      email: null,
      role: "owner",
      status: "active",
      plan: "owner",
      internalCreditsUnlimited: true,
      creditBalance: null
    };
  }
  if (!env.LUMI_DB) return null;
  try {
    return await resolveAccountSession(env.LUMI_DB, token);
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
      const session = await createSessionToken(configuredPassword);
      return json({ok:true,token:session.token,expiresAt:session.expiresAt},200,origin);
    }
    if (url.pathname === "/api/auth/verify" && request.method === "POST") {
      const account = await resolveRequestAccount(suppliedCredential, env);
      return account ? json({ok:true,account},200,origin) : json({error:"Sessão inválida ou expirada."},401,origin);
    }
    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      const account = await resolveRequestAccount(suppliedCredential, env);
      if (!account) return json({error:"Sessão inválida ou expirada."},401,origin);
      if (account.role === "customer" && env.LUMI_DB) {
        await revokeAccountSession(env.LUMI_DB, suppliedCredential);
      }
      return json({ok:true},200,origin);
    }
    // The shared password is accepted only by /api/auth/check. All music and
    // cloud-facing operations require a short-lived signed session token.
    const accountSession = await resolveRequestAccount(suppliedCredential, env);
    const authenticated = !!accountSession;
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

    const engines = createEngineRegistry([
      createMusicApiAdapter({ apiKey: env.MUSICAPI_KEY })
    ]);
    // Read-only catalog exposes capabilities, never credentials or adapter internals.
    if (url.pathname === "/api/music/engines" && request.method === "GET") {
      return json({ ok: true, engines: engines.list() }, 200, origin);
    }

    // Read-only balance check. This endpoint never starts a paid task.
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
      const result = await engines.generate(engineId, payload);
      if (!result.ok) {
        if (reservation) await refundReservedGeneration(env.LUMI_DB,{accountId:accountSession.id,chargeId:reservation.chargeId});
        const message = result.code === "PROVIDER_RATE_LIMITED"
          ? "O motor musical está temporariamente limitado. Os créditos Lumi reservados foram devolvidos."
          : result.code === "PROVIDER_AUTH_FAILED"
            ? "A autenticação do motor musical falhou. O administrador precisa verificar a configuração."
            : "Não foi possível iniciar a geração musical. Os créditos Lumi reservados foram devolvidos.";
        return json({ error: message, code: result.code }, result.httpStatus || 502, origin);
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

    // Paid audio post-processing endpoints. Each action is explicit and requires a clip_id.
    const audioAction = url.pathname.match(/^\/api\/music\/(stems\/basic|stems\/full|download|wav)$/);
    if (audioAction && request.method === "POST") {
      if (accountSession.role !== "owner") return json({error:"Esta operação ainda não está habilitada para contas de cliente."},403,origin);
      if (!env.MUSICAPI_KEY) return json({ error: "O motor de áudio não está configurado." }, 503, origin);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await allowRateLimit(env, "audio-processing:" + clientIp))) {
        return json({ error: "Limite de processamento atingido. Aguarde um minuto e tente novamente." }, 429, origin);
      }
      const rawBody = await request.text();
      if (rawBody.length > 2000) return json({ error: "Pedido muito grande." }, 413, origin);
      let body;
      try { body = JSON.parse(rawBody); }
      catch { return json({ error: "Envie um JSON válido." }, 400, origin); }
      const clipId = typeof body?.clip_id === "string" ? body.clip_id.trim() : "";
      if (!/^[A-Za-z0-9-]{8,100}$/.test(clipId)) {
        return json({ error: "clip_id inválido. Selecione uma música gerada no Lumi." }, 400, origin);
      }
      const upstreamPath = (audioAction[1] === "wav" || audioAction[1] === "download") ? "/sonic/download" : "/sonic/" + audioAction[1];
      try {
        const requestedFormats = audioAction[1] === "wav" ? ["wav"] : audioAction[1] === "download" ? (Array.isArray(body.formats) ? body.formats : ["mp3"]) : null;
        if (requestedFormats && (!requestedFormats.length || requestedFormats.length > 3 || requestedFormats.some(format => !["mp3", "m4a", "wav"].includes(format)))) {
          return json({ error: "Formato inválido. Use mp3, m4a e/ou wav." }, 400, origin);
        }
        const upstreamBody = requestedFormats ? { clip_id: clipId, formats: requestedFormats } : { clip_id: clipId };
        const upstream = await fetch(MUSICAPI_BASE + upstreamPath, {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + env.MUSICAPI_KEY,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(upstreamBody)
        });
        const data = await upstream.json().catch(() => ({}));
        return json(data, upstream.status, origin);
      } catch {
        return json({ error: "Não foi possível comunicar com o serviço de processamento de áudio." }, 502, origin);
      }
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
        }
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    return json({ error: "Rota não encontrada." }, 404, origin);
  }
};
