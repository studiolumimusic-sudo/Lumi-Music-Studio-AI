import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("frontend inline JavaScript parses without executing browser code", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim());

  assert.equal(scripts.length, 1, "expected one inline application script");
  assert.doesNotThrow(() => new vm.Script(scripts[0], { filename: "index.html:inline-script" }));
});

test("frontend does not embed provider secrets or enable the secondary provider", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /MUSICAPI_KEY\s*[:=]/i);
  assert.doesNotMatch(html, /SOUNDZA_API_KEY\s*[:=]/i);
  assert.doesNotMatch(html, /api\.soundza\.com/i);
  assert.doesNotMatch(html, /innerHTML\s*=/i, "user content must be rendered with textContent or DOM nodes");
  assert.match(html, /lumiGeneratedSongs/);
  assert.match(html, /Privacidade e direitos/);
  assert.match(html, /Créditos e direitos/);
  assert.match(html, /rightsNotes/);
  assert.match(html, /lyricist:previous\.lyricist/);
  assert.match(html, /Confirma o envio e a utilização dos créditos/);
  assert.match(html, /lumiEditingProjectId/);
  assert.match(html, /trackBounds/);
  assert.match(html, /fadeInSeconds/);
  assert.match(html, /Fade de entrada e saída/);
  assert.match(html, /requestedFadeIn\+requestedFadeOut>segmentDuration/);
  assert.match(html, /Histórico de versões/);
  assert.match(html, /generatedMusicFilter/);
  assert.match(html, /updateGeneratedSong/);
  assert.match(html, /lumi-library-backup",version:3/);
  assert.match(html, /audioEditorProcess/);
  assert.match(html, /OfflineAudioContext/);
  assert.match(html, /lumiEncodeWav/);
  assert.match(html, /navigator\.canShare/);
  assert.match(html, /Guardar em Ficheiros/);
  assert.match(html, /decodedMemory>64\*1024\*1024/);
  assert.match(html, /estimatedWorkingBytes>64\*1024\*1024/);
  assert.match(html, /duration>120/);
  assert.match(html, /O processamento acontece neste dispositivo/);
});

test("PWA shell does not cache API, cross-origin, or write requests", async () => {
  const worker = await readFile(new URL("../../sw.js", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../../manifest.webmanifest", import.meta.url), "utf8"));
  assert.match(worker, /request\.method !== "GET"/);
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /request\.mode === "navigate"/);
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
});
