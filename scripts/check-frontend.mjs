import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim());

if (scripts.length !== 1) {
  throw new Error(`Expected one inline application script; found ${scripts.length}.`);
}

new vm.Script(scripts[0], { filename: "index.html:inline-script" });
console.log("Frontend inline JavaScript syntax is valid.");
