#!/usr/bin/env node
/* Rebuild index.json from the brew files (the index is only a cache of them).
     node tools/build_index.mjs <data folder>
   Uses the app's own code, so the index matches what the app would write. */
import fs from "fs";
import path from "path";
globalThis.window = {}; globalThis.location = { origin: "", pathname: "" };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { upgradeBrew } = await import("../src/core/migrate.js");
const { indexEntry } = await import("../src/core/indexentry.js");
const dir = process.argv[2];
if (!dir) { console.error("usage: node tools/build_index.mjs <data folder>"); process.exit(2); }
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);
const brews = walk(path.join(dir, "brews")).map(f => {
  const b = upgradeBrew(JSON.parse(fs.readFileSync(f, "utf8")));
  return indexEntry(b, path.relative(dir, f).split(path.sep).join("/"));
}).sort((a, c) => (c.date || "").localeCompare(a.date || ""));
fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ schema: "brewlog/index@2", generated: new Date().toISOString().slice(0, 10), brews }, null, 1));
console.log(`index.json: ${brews.length} brews`);
