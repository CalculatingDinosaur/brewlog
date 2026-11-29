/* The index: one summary line per brew for lists and search, rebuilt from the brew files. Pure — used by the app and tools/build_index.mjs. */
import { houseEffOf, mashEffOf } from "./derive.js";

/* Where a brew's file lives: brews/<year>/<id>.json. A brew keeps its file even if its date later changes. */
export function brewPath(b) { return `brews/${/^\d{4}/.test(b.date || "") ? b.date.slice(0, 4) : "undated"}/${b.id}.json`; }
/* true when a brew has anything recorded beyond its name and date */
export function hasData(b) {
  return !!(b.knockout?.og || b.mash?.rest_middle_f || b.mash?.ph || b.lauter?.preboil_actual?.gal || b.fermentation?.fg || (b.timeline || []).length || b.recipe?.fermentables?.length);
}
/* The summary of one brew for lists and search */
export function indexEntry(b, file = null) {
  return { id: b.id, file: file || brewPath(b), date: b.date ?? null, date_precision: b.date_precision ?? "day", name: b.name, version: b.version ?? null,
    status: b.status, system: b.system ?? null, batch: b.batch ?? null, favorite: !!b.favorite,
    og: b.knockout?.og ?? null, fg: b.fermentation?.fg ?? null, srm: b.recipe?.est?.srm ?? null, gal: b.knockout?.gal ?? b.recipe?.batch_size_gal ?? null,
    mash_eff: mashEffOf(b), brewhouse_eff: houseEffOf(b), mash_ph: b.mash?.ph ?? null,
    has_data: hasData(b), splits: (b.splits || []).length, updated_at: b.updated_at || null };
}
