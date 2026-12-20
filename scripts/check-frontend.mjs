import { readFile } from "node:fs/promises";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const manifest = JSON.parse(await readFile(new URL("manifest.webmanifest", root), "utf8"));
const serviceWorker = await readFile(new URL("sw.js", root), "utf8");
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim());

if (scripts.length !== 1) {
  throw new Error("Expected one inline application script; found " + scripts.length + ".");
}

new vm.Script(scripts[0], { filename: "index.html:inline-script" });

if (manifest.name !== "Lumi Music Studio AI" || manifest.short_name !== "Lumi Studio" ||
    manifest.start_url !== "./" || manifest.scope !== "./" || manifest.display !== "standalone") {
  throw new Error("PWA manifest identity, display mode, or relative deployment paths are invalid.");
}

if (!Array.isArray(manifest.icons) || !manifest.icons.some((icon) => icon.sizes === "192x192") ||
    !manifest.icons.some((icon) => icon.type === "image/svg+xml" && icon.sizes === "512x512")) {
  throw new Error("PWA manifest must provide a 192px icon and a scalable SVG icon.");
}

for (const icon of manifest.icons) {
  if (!icon.src || !icon.src.startsWith("./")) {
    throw new Error("PWA icon paths must be relative to the deployed application.");
  }
  await readFile(new URL(icon.src, root));
}

if (!html.includes('name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"') ||
    !html.includes('name="apple-mobile-web-app-capable" content="yes"') ||
    !html.includes('rel="apple-touch-icon" href="./icons/lumi-icon.svg"') ||
    !html.includes('rel="manifest"') || !html.includes('register("./sw.js")')) {
  throw new Error("PWA install metadata, Apple touch icon, or service worker registration is missing.");
}

if (!serviceWorker.includes('const CACHE_NAME = "lumi-shell-v15"') || !serviceWorker.includes('./icons/lumi-icon.svg') ||
    !serviceWorker.includes('url.origin !== self.location.origin') ||
    !serviceWorker.includes('request.method !== "GET"') ||
    !serviceWorker.includes('if (request.mode === "navigate")')) {
  throw new Error("Service worker must be versioned, same-origin, and GET-only.");
}

if (/api\/|Authorization|Bearer\s|localStorage|indexedDB/i.test(serviceWorker)) {
  throw new Error("Service worker must not cache authenticated API or account data.");
}

if (!html.includes("@media(prefers-reduced-motion:reduce)") ||
    !html.includes("env(safe-area-inset-bottom)") ||
    !html.includes("button:focus-visible")) {
  throw new Error("Mobile safe-area, reduced-motion, or keyboard-focus support is missing.");
}

if (!html.includes('id="lumiInstallButton"') ||
    !html.includes('id="lumiInstallStatus"') ||
    !html.includes('window.addEventListener("beforeinstallprompt"') ||
    !html.includes('window.addEventListener("appinstalled"') ||
    !html.includes("lumiInstallPrompt.prompt()") ||
    !html.includes("lumiInstallPrompt.userChoice") ||
    !html.includes("Partilhar") ||
    !html.includes("Adicionar à Tela de Início")) {
  throw new Error("PWA installation must provide a browser install prompt and clear iPhone Safari instructions.");
}

if (!html.includes("async function loadCredits(engineId=\"musicapi\")") ||
    !html.includes('!lumiSessionToken||!["owner","customer"].includes(lumiAccountRole)') ||
    !html.includes('data.source!=="lumi"') ||
    !html.includes("/api/music/credits?engine_id=") ||
    html.includes("A geração para contas de cliente ainda não está habilitada")) {
  throw new Error("Customer balances must be account-scoped and Owner provider balance lookup must remain read-only.");
}
if (!html.includes("data.source!==\"provider\"") ||
    !html.includes("id=\"refreshCreditBalance\"") ||
    !html.includes("Separar voz + instrumental (30 créditos)") ||
    !html.includes("Separação avançada multi-faixas (75 créditos)") ||
    !html.includes("provider_cost_consent=true") ||
    !html.includes("lumiPendingAudio:") ||
    !html.includes("Downloads e exportações finais permanecem reservados.") ||
    !html.includes("Esta consulta não consome créditos.") || !html.includes("Atualizar saldo de créditos")) {
  throw new Error("Stem processing must use explicit Owner consent or customer Lumi credits, while final downloads stay deferred.");
}

if (!html.includes('id="studioGenerationDisclosure"') || !html.includes("Informações completas da música") || !html.includes("generationSummary") || !html.includes("engineResponse")) {
  throw new Error("Generation details must be available in a read-only expandable section.");
}

if (!html.includes('id="playerStudio"') || !html.includes('id="studioMainAudio"') || !html.includes("show('playerStudio')") || !html.includes("studioVersionList") || !html.includes("Ouvir esta versão")) {
  throw new Error("Music generation must open the dedicated player workspace and list generated versions.");
}

if (html.includes('id="audioToolsPreview"') || !html.includes('id="creatorAccountDisclosure"') || !html.includes("Privacidade e direitos")) {
  throw new Error("Music Creator must stay concise and keep account controls and privacy details accessible.");
}
if (!/function saveGeneratedSong\(item\)[\s\S]*?lumiPlayerUpdateQueue\(\)/.test(html) || !html.includes("autoSavedCount") || !html.includes("guardada(s) automaticamente em My Music")) {
  throw new Error("Generated songs must be saved to My Music and refresh the Home player queue.");
}

if (!html.includes("function setOwnerCreditNotice()") ||
    !html.includes('if(lumiAccountRole==="customer")loadCredits(document.getElementById("engineSelect")?.value||"musicapi");else setOwnerCreditNotice();')) {
  throw new Error("Owner balance refresh must not query the provider.");
}

if (!html.includes('const rawAudioUrl=String(item.audioUrl||"").trim()') ||
    !html.includes('const allowedAudioTypes=new Set(') ||
    !html.includes('const safeName=String(item.name||')) {
  throw new Error("Backup restore must accept locally stored tracks and validate imported audio metadata.");
}

if (!html.includes('class="lumi-brand-mark" src="./icons/lumi-icon.svg"')) throw new Error("Lumi premium brand mark is missing from the application header.");


const libraryMotionCss = await readFile(new URL("lumi-library-motion.css", root), "utf8");
if (!html.includes('href="./lumi-library-motion.css?v=1"') ||
    !html.includes("coverUrl:safeGeneratedMediaUrl") ||
    !html.includes("videoUrl:safeGeneratedMediaUrl") ||
    !html.includes("song.image_url") || !html.includes("song.video_url") ||
    !html.includes("lumi-library-caption") ||
    !libraryMotionCss.includes("lumi-library-lyric-scroll") ||
    !libraryMotionCss.includes("prefers-reduced-motion")) {
  throw new Error("Generated cover art, motion previews, lyric captions, and reduced-motion support must be preserved in My Music.");
}

console.log("Frontend syntax, Lumi brand assets, PWA metadata, mobile accessibility, and music-library artwork checks are valid.");
