import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const css = await readFile(new URL("lumi-home-player-polish.css", root), "utf8");
const worker = await readFile(new URL("sw.js", root), "utf8");

test("Home player loads the isolated metallic visual layer after existing styles", () => {
  const minimal = html.indexOf('href="./lumi-minimal-controls.css?v=1"');
  const polish = html.indexOf('href="./lumi-home-player-polish.css?v=2"');
  assert.ok(minimal >= 0 && polish > minimal);
  assert.match(worker, /lumi-shell-v17/);
  assert.match(worker, /lumi-home-player-polish\.css\?v=2/);
});

test("Home transport controls remain symbol-only and keep their accessible labels", () => {
  assert.match(html, /id="lumiPlayerPrev" aria-label="Música anterior"[^>]*>⏮<\/button>/);
  assert.match(html, /id="lumiPlayerToggle" class="lumi-player-play" aria-label="Reproduzir"[^>]*>▶<\/button>/);
  assert.match(html, /id="lumiPlayerNext" aria-label="Próxima música"[^>]*>⏭<\/button>/);
  assert.match(html, /id="lumiPlayerToggle"/);
});

test("Home player polish removes control shells and preserves reduced-motion support", () => {
  assert.match(css, /#home \.lumi-player-controls button/);
  assert.match(css, /border:0!important/);
  assert.match(css, /background:transparent!important/);
  assert.match(css, /lumi-home-player-metal-sweep/);
  assert.match(css, /radial-gradient/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css, /\.lumi-player-controls button\s*\{[^}]*border-radius:\s*50%/);
});
