import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const css = await readFile(new URL("lumi-sophisticated.css", root), "utf8");
const js = await readFile(new URL("lumi-sophisticated.js", root), "utf8");

test("new presentation layer is wired without replacing the stable application", () => {
  assert.match(html, /lumi-sophisticated\.css\?v=1/);
  assert.match(html, /lumi-sophisticated\.js\?v=1/);
  assert.match(html, /id="accessGate"/);
  assert.match(html, /id="customerLoginForm"/);
  assert.match(html, /id="customerEmail"/);
  assert.match(html, /id="customerPassword"/);
});

test("visual layer is strictly scoped to the authenticated workspace", () => {
  assert.match(css, /body\.lumi-sophisticated-ready/);
  assert.doesNotMatch(css, /#accessGate|\.lumi-entry-gate|\.lumi-entry-form|#customerLoginForm/);
  assert.match(css, /@media\(max-width:820px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.lumi-home-stage/);
  assert.match(css, /\.lumi-home-player/);
});

test("activation waits until the secure access gate is removed", () => {
  let gate = {};
  let observerCallback;
  let disconnected = false;
  const classNames = new Set();
  const body = {
    dataset: {},
    classList: {
      contains: name => classNames.has(name),
      add: name => classNames.add(name)
    }
  };
  const context = {
    document: {
      body,
      getElementById: id => id === "accessGate" ? gate : null
    },
    MutationObserver: class {
      constructor(callback) { observerCallback = callback; }
      observe() {}
      disconnect() { disconnected = true; }
    },
    window: { addEventListener() {} }
  };
  vm.runInNewContext(js, context, { filename: "lumi-sophisticated.js" });
  assert.equal(classNames.has("lumi-sophisticated-ready"), false);
  gate = null;
  observerCallback();
  assert.equal(classNames.has("lumi-sophisticated-ready"), true);
  assert.equal(body.dataset.lumiExperience, "sophisticated-v1");
  assert.equal(disconnected, true);
});

test("activation layer contains no authentication or account-storage operations", () => {
  assert.doesNotMatch(js, /fetch\s*\(|localStorage|sessionStorage|lumiSessionToken|customerLoginForm|accessPassword/);
});
