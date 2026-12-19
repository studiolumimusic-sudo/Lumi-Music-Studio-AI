import { readFile } from "node:fs/promises";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const manifest = JSON.parse(await readFile(new URL("manifest.webmanifest", root), "utf8"));
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim());

if (scripts.length !== 1) {
  throw new Error(`Expected one inline application script; found ${scripts.length}.`);
}

new vm.Script(scripts[0], { filename: "index.html:inline-script" });

if (manifest.name !== "Lumi Music Studio AI" || manifest.start_url !== "./" || manifest.scope !== "./") {
  throw new Error("PWA manifest identity or relative deployment paths are invalid.");
}

if (!html.includes('rel="manifest"') || !html.includes('register("./sw.js")')) {
  throw new Error("PWA manifest or service worker is not connected to the application.");
}

if (html.includes("/api/music/credits?engine_id=") || html.includes("Consultando saldo de créditos...")) {
  throw new Error("The frontend must not query provider credits during the preparation phase.");
}

if (!html.includes('const rawAudioUrl=String(item.audioUrl||"").trim()') ||
    !html.includes('const allowedAudioTypes=new Set(') ||
    !html.includes('const safeName=String(item.name||')) {
  throw new Error("Backup restore must accept locally stored tracks and validate imported audio metadata.");
}

console.log("Frontend syntax and installable-app metadata are valid.");
