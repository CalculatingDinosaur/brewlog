/* Backups: every brew and settings file in one JSON file, laid out like the storage folder.
   Restoring merges into what's here (nothing is deleted), then syncs to your storage as usual. */
import { CONFIG_FILES, Config } from "./config.js";
import { brewPath } from "../core/indexentry.js";
import { Store } from "./store.js";
import { binPath } from "../core/bin.js";
import { checkFile } from "../core/schemacheck.js";

export const BACKUP_SCHEMA = "brewlog/backup@1";
export function makeBackup() {
  const files = {};
  for (const b of Store.all()) files[Store.paths[b.id] || brewPath(b)] = b;
  for (const n of CONFIG_FILES) files[`config/${n}.json`] = Config.data[n];
  for (const e of Store.bin) files[binPath(e.id)] = e;          // the recycling bin comes along too
  return { schema: BACKUP_SCHEMA, created: new Date().toISOString(), brews: Store.all().length, files };
}
/* returns { brews, settings } counts; throws on anything that isn't a BrewLog backup or brew file */
export async function restoreBackup(obj) {
  if (obj?.schema !== BACKUP_SCHEMA) {           // a single brew file works too
    const b = Store.accept(obj, "imported file"); if (!b) throw new Error("not a BrewLog file");
    await mergeIn(b); return { brews: 1, settings: 0, skipped: 0 };
  }
  let brews = 0, settings = 0, skipped = 0;
  for (const [path, data] of Object.entries(obj.files || {}).slice(0, 20000)) {
    if (/^brews\/.+\.json$/.test(path)) { const b = Store.accept(data, `backup: ${path}`); if (b) { await mergeIn(b); brews++; } else skipped++; }
    if (/^trash\/.+\.json$/.test(path)) {      // bin entries go back in the bin (never over a brew that's in the log)
      const b = !checkFile("bin", data).length && Store.accept(data.brew, `backup: ${path}`);
      if (b && !Store.cached(b.id) && !Store.bin.some(x => x.id === b.id)) { Store.bin.push({ ...data, brew: b }); Store.binOp("put", b.id); Store.saveMeta(); }
      else if (!b) skipped++;
      continue;
    }
    const m = path.match(/^config\/([\w-]+)\.json$/);
    if (m && CONFIG_FILES.includes(m[1])) { if (Config.load(m[1], data)) { Config.save(m[1]); settings++; } else skipped++; }
  }
  return { brews, settings, skipped };
}
async function mergeIn(b) {
  const here = Store.cached(b.id);
  Store.saveLocal(here ? (await Store.mergeBrew(b.id, here, b, { quiet: true })).value : b);
}
