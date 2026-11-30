/* Brewing-history statistics. Pure: takes the brewed brews (index entries), returns numbers for Insights. */
import { maltClass } from "./water.js";
import { applyAliases } from "../util.js";

/* Group recipe names across versions and annotations: "Ruby Red v2 (anniversary batch)" → "Ruby Red".
   `aliases` (config/brewday.json › name_aliases) folds spelling variants together, e.g. { "colour": "Color" }. */
export function familyName(s, aliases = {}) {
  const t = applyAliases(s, aliases).replace(/\(.*?\)/g, " ").replace(/\s+-\s+.*$/, "").replace(/\bv\d+(\.\d+)?\b/gi, "").replace(/\s*&\s*.*$/, "");
  return applyAliases(t, aliases).replace(/\s+/g, " ").trim();
}

/* brews: index entries of brewed brews ({ id, batch, date, date_precision, name, gal, favorite }).
   Batches count numbered brews; gallons and favorites count every brewed brew. month: 1–12 for "brewed this month". */
export function historyStats(brews, month = null, aliases = {}) {
  const bs = brews.filter(b => b.status === undefined || b.status === "brewed").map(b => ({ ...b, gallons: b.gal ?? null }));
  const years = {}, months = Array(12).fill(0), fam = {};
  for (const b of bs) {
    const y = b.date ? +b.date.slice(0, 4) : null; if (y == null) continue;
    const Y = years[y] = years[y] || { n: 0, gal: 0, fav: 0 };
    if (b.batch != null) Y.n++; Y.gal += b.gallons || 0; if (b.favorite) Y.fav++;
    if (b.date_precision !== "year") months[+b.date.slice(5, 7) - 1]++;
    const k = familyName(b.name, aliases); const F = fam[k.toLowerCase()] = fam[k.toLowerCase()] || { name: k, n: 0, fav: 0, years: [], ids: [] };
    F.n++; if (b.favorite) F.fav++; F.years.push(y); F.ids.push(b.id);
  }
  const ys = Object.keys(years).map(Number).sort((a, b) => a - b);
  const numbered = bs.filter(b => b.batch != null);
  const gal = bs.reduce((s, b) => s + (b.gallons || 0), 0), favs = bs.filter(b => b.favorite).length;
  const maxGal = Math.max(...ys.map(y => years[y].gal), 1);
  const top = Object.values(fam).filter(f => f.n > 1).sort((a, b) => b.n - a.n || b.fav - a.fav).slice(0, 12);
  const big = ys.reduce((a, y) => years[y].n > years[a].n ? y : a, ys[0]);
  const thisMonth = month ? bs.filter(b => b.date && b.date_precision !== "year" && +b.date.slice(5, 7) === month).sort((a, b) => a.date.localeCompare(b.date)) : [];
  const last = Math.max(...numbered.map(b => b.batch), 0);
  const mile = numbered.filter(b => b.batch === 1 || b.batch % 50 === 0 || b.batch === last).sort((a, b) => a.batch - b.batch);
  return { bs: numbered, all: bs, years, ys, months, gal, favs, maxGal, top, big, thisMonth, mile };
}

/* Everything that went into the brews: grain (lb; sugars and extracts left out) and hops (g), from brews with a recipe.
   Grain bills marked approximate are left out of the grain total. */
export function ingredientTotals(brews) {
  let grainLb = 0, grainBrews = 0, hopG = 0, hopBrews = 0;
  for (const b of brews) {
    const r = b?.recipe; if (!r) continue;
    const g = (r.fermentables || []).filter(f => maltClass(f) && Number.isFinite(+f.lb)).reduce((a, f) => a + +f.lb, 0);
    if (g > 0 && !r.approximate) { grainLb += g; grainBrews++; }
    const h = (r.hops || []).filter(x => Number.isFinite(+x.g)).reduce((a, x) => a + +x.g, 0);
    if (h > 0) { hopG += h; hopBrews++; }
  }
  return { grainLb, grainBrews, hopG, hopBrews };
}
