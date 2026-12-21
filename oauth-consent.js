const API = "https://lumi-music-api.studiolumimusic.workers.dev";
const params = new URLSearchParams(window.location.search);
const request = {
  clientId: params.get("client_id") || "",
  redirectUri: params.get("redirect_uri") || "",
  scopes: (params.get("scope") || "").split(" ").filter(Boolean),
  state: params.get("state") || "",
  codeChallenge: params.get("code_challenge") || "",
  codeChallengeMethod: params.get("code_challenge_method") || ""
};
const $ = (id) => document.getElementById(id);
let clientDetails = null;
let loginMode = "customer";
let sessionToken = "";

const scopeDescriptions = {
  "profile:read": "Ver informações básicas da tua conta Lumi.",
  "music:generate": "Solicitar novas gerações musicais usando os recursos da tua conta Lumi Music.",
  "music:tasks:read": "Consultar o estado das gerações solicitadas.",
  "music:library:read": "Consultar as tuas músicas guardadas na biblioteca.",
  "music:download": "Solicitar a transferência das tuas faixas autorizadas."
};

function showStatus(message, isError = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", isError);
}
function showLogin() {
  $("login").classList.remove("hidden");
  $("consent").classList.add("hidden");
}
function showConsent() {
  $("login").classList.add("hidden");
  $("consent").classList.remove("hidden");
}
function validateRequest() {
  return request.clientId.length >= 16 &&
    request.clientId.length <= 80 &&
    /^[A-Za-z0-9_-]+$/.test(request.clientId) &&
    request.redirectUri.startsWith("https://") &&
    request.scopes.length > 0 &&
    request.state.length >= 16 && request.state.length <= 512 &&
    /^[A-Za-z0-9._~-]+$/.test(request.state) &&
    request.codeChallengeMethod === "S256" &&
    /^[A-Za-z0-9_-]{43}$/.test(request.codeChallenge);
}
async function api(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(sessionToken ? { Authorization: "Bearer " + sessionToken } : {})
    },
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir o pedido.");
  return data;
}
async function restoreSession() {
  try {
    const saved = localStorage.getItem("lumiSessionToken") || sessionStorage.getItem("lumiSessionToken") || "";
    if (!saved) return false;
    sessionToken = saved;
    const data = await api("/api/auth/verify", { method: "POST" });
    if (!data.account || typeof data.account.id !== "string") throw new Error("Sessão inválida.");
    localStorage.setItem("lumiSessionToken", saved);
    sessionStorage.removeItem("lumiSessionToken");
    return true;
  } catch (_) {
    sessionToken = "";
    try {
      localStorage.removeItem("lumiSessionToken");
      sessionStorage.removeItem("lumiSessionToken");
    } catch (_) {}
    return false;
  }
}
async function loadAuthorizationDetails() {
  const query = new URLSearchParams({
    client_id: request.clientId,
    redirect_uri: request.redirectUri,
    scope: request.scopes.join(" ")
  });
  const data = await api("/api/integrations/v1/oauth/authorize?" + query.toString(), { method: "GET" });
  clientDetails = data;
  $("client").textContent = data.client.name;
  $("client-caption").textContent = "Esta aplicação pretende aceder à tua conta com as permissões abaixo:";
  const list = $("scopes");
  list.replaceChildren();
  data.scopes.forEach((scope) => {
    const item = document.createElement("li");
    item.textContent = scopeDescriptions[scope] || ("Permissão: " + scope);
    list.appendChild(item);
  });
  showConsent();
  showStatus("Confirma apenas se reconheces esta aplicação e concordas com as permissões.");
}
function redirectWithError(error) {
  if (!clientDetails?.redirect_uri) {
    showStatus("Não foi possível validar o endereço de retorno. Fecha esta página.", true);
    return;
  }
  const callback = new URL(clientDetails.redirect_uri);
  callback.searchParams.set("error", error);
  callback.searchParams.set("state", request.state);
  window.location.assign(callback.href);
}
$("customer-tab").addEventListener("click", () => setLoginMode("customer"));
$("owner-tab").addEventListener("click", () => setLoginMode("owner"));
function setLoginMode(mode) {
  loginMode = mode;
  $("customer-tab").setAttribute("aria-pressed", String(mode === "customer"));
  $("owner-tab").setAttribute("aria-pressed", String(mode === "owner"));
  $("customer-fields").classList.toggle("hidden", mode !== "customer");
  $("owner-fields").classList.toggle("hidden", mode !== "owner");
}
$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("login-button");
  button.disabled = true;
  showStatus("A verificar os dados de acesso…");
  try {
    let response;
    if (loginMode === "owner") {
      response = await fetch(API + "/api/auth/check", {
        method: "POST",
        headers: { Authorization: "Bearer " + $("owner-password").value },
        cache: "no-store"
      });
    } else {
      response = await fetch(API + "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: $("email").value.trim(),
          password: $("password").value
        }),
        cache: "no-store"
      });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.token !== "string" || !data.token) {
      throw new Error(data.error || "Não foi possível iniciar sessão.");
    }
    sessionToken = data.token;
    const verified = await api("/api/auth/verify", { method: "POST" });
    if (!verified.account || typeof verified.account.id !== "string") throw new Error("A sessão não foi confirmada.");
    localStorage.setItem("lumiSessionToken", sessionToken);
    sessionStorage.removeItem("lumiSessionToken");
    $("password").value = "";
    $("owner-password").value = "";
    await loadAuthorizationDetails();
  } catch (error) {
    sessionToken = "";
    showStatus(error.message || "Falha ao iniciar sessão.", true);
  } finally {
    button.disabled = false;
  }
});
$("approve").addEventListener("click", async () => {
  const button = $("approve");
  button.disabled = true;
  $("deny").disabled = true;
  showStatus("A registar a tua autorização…");
  try {
    const result = await api("/api/integrations/v1/oauth/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: request.clientId,
        redirect_uri: clientDetails.redirect_uri,
        scopes: clientDetails.scopes,
        code_challenge: request.codeChallenge,
        code_challenge_method: request.codeChallengeMethod,
        state: request.state,
        consent_granted: true
      })
    });
    if (typeof result.redirect_url !== "string") throw new Error("O servidor não forneceu um retorno seguro.");
    window.location.assign(result.redirect_url);
  } catch (error) {
    showStatus(error.message || "Não foi possível autorizar a integração.", true);
    button.disabled = false;
    $("deny").disabled = false;
  }
});
$("deny").addEventListener("click", () => redirectWithError("access_denied"));

(async function init() {
  if (!validateRequest()) {
    $("client").textContent = "Pedido de autorização inválido";
    $("client-caption").textContent = "O pedido não contém os parâmetros necessários ou utiliza um formato inválido. Nenhum acesso foi concedido.";
    showStatus("Volta à aplicação que iniciou a ligação e tenta novamente.", true);
    return;
  }
  if (await restoreSession()) {
    try {
      await loadAuthorizationDetails();
    } catch (error) {
      showStatus(error.message || "Não foi possível validar a aplicação.", true);
    }
  } else {
    $("client").textContent = "Inicia sessão para continuar";
    $("client-caption").textContent = "A aplicação ainda não recebeu qualquer acesso à tua conta.";
    $("scopes").replaceChildren();
    showLogin();
    showStatus("Primeiro confirma a tua identidade no Lumi Music.");
  }
})();
