import { createEngineRegistry } from "./engines/registry.js";
import { createMusicApiAdapter } from "./engines/musicapi.js";
import {
  createInvitation,
  grantAccountCredits,
  loginCustomer,
  registerCustomer,
  resolveAccountSession,
  reserveGenerationCredits,
  attachGenerationTask,
  settleGenerationTask,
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
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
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
  return resolveAccountSession(env.LUMI_DB, token);
}

async function allowRateLimit(env, key) {
  if (!env.CREATE_RATE_LIMITER) return true;
  const result = await env.CREATE_RATE_LIMITER.limit({ key });
  return result.success === true;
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
      if (!env.LUMI_DB) return json({ error: "Contas individuais ainda não estão configuradas." }, 503, origin);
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
      if (!env.LUMI_DB) return json({ error: "Registo individual ainda não está configurado." }, 503, origin);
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
      const { success } = await env.CREATE_RATE_LIMITER.limit({ key: "auth:" + clientIp });
      if (!success) {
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
    const authenticated = await verifySessionToken(suppliedCredential,configuredPassword);
    if ((url.pathname.startsWith("/api/music/") || url.pathname.startsWith("/api/account/")) && !authenticated) {
      return json({error:"Acesso protegido. Entre novamente no Lumi."},401,origin);
    }

    // The current legacy studio credential is the sole owner credential.
    // Customer identities will be introduced separately; never infer owner status in the browser.
    if (url.pathname === "/api/account/me" && request.method === "GET") {
      return json({
        ok: true,
        account: {
          id: "lumi-owner-v1",
          role: "owner",
          plan: "owner",
          internalCreditsUnlimited: true,
          providerCreditsRequired: true,
          individualCustomerAccountsEnabled: false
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
      const result = await engines.getCredits(engineId);
      if (!result.ok) {
        const status = result.httpStatus || (result.code === "ENGINE_NOT_FOUND" ? 404 : 503);
        return json({ error: "Não foi possível consultar o saldo do motor selecionado.", code: result.code }, status, origin);
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    if (url.pathname === "/api/music/create" && request.method === "POST") {
      // Temporary protection while the frontend has no authenticated user accounts.
      // IP-based limits can affect users sharing the same network.
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env.CREATE_RATE_LIMITER.limit({ key: clientIp });
      if (!success) {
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
      const result = await engines.generate(engineId, payload);
      if (!result.ok) {
        const message = result.code === "PROVIDER_RATE_LIMITED"
          ? "O motor musical está temporariamente limitado. Aguarde e tente novamente."
          : result.code === "PROVIDER_AUTH_FAILED"
            ? "A autenticação do motor musical falhou. O administrador precisa verificar a configuração."
            : "Não foi possível iniciar a geração musical. Tente novamente mais tarde.";
        return json({ error: message, code: result.code }, result.httpStatus || 502, origin);
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    // Paid audio post-processing endpoints. Each action is explicit and requires a clip_id.
    const audioAction = url.pathname.match(/^\/api\/music\/(stems\/basic|stems\/full|download|wav)$/);
    if (audioAction && request.method === "POST") {
      if (!env.MUSICAPI_KEY) return json({ error: "O motor de áudio não está configurado." }, 503, origin);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env.CREATE_RATE_LIMITER.limit({ key: clientIp });
      if (!success) {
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

    const taskMatch = url.pathname.match(/^\/api\/music\/task\/([A-Za-z0-9-]+)$/);
    if (taskMatch && request.method === "GET") {
      const engineId = url.searchParams.get("engine_id") || "musicapi";
      const result = await engines.getTask(engineId, taskMatch[1]);
      if (!result.ok) {
        const status = result.httpStatus || (result.code === "ENGINE_NOT_FOUND" ? 404 : 503);
        return json({ error: "Não foi possível consultar a tarefa no motor selecionado.", code: result.code }, status, origin);
      }
      return json(result.data, result.httpStatus || 200, origin);
    }

    return json({ error: "Rota não encontrada." }, 404, origin);
  }
};
