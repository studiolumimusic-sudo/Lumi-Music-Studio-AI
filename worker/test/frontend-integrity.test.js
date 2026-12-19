import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("frontend inline JavaScript parses without executing browser code", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim());

  assert.equal(scripts.length, 1, "expected one inline application script");
  assert.doesNotThrow(() => new vm.Script(scripts[0], { filename: "index.html:inline-script" }));
});

test("frontend does not embed provider secrets or enable the secondary provider", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /MUSICAPI_KEY\\s*[:=]/i);
  assert.doesNotMatch(html, /SOUNDZA_API_KEY\\s*[:=]/i);
  assert.doesNotMatch(html, /api\\.soundza\\.com/i);
});
