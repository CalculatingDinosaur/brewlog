/* Connections between brews: a recipe's versions over time (what changed, and what moved), and close relatives by grain bill
   whatever they're called. Pure: works on full brews; connAmounts stay in stored units (lb, g) and the screens convert them. */
import { familyName } from "./history.js";
import { hopName, maltName, strainName } from "./insights.js";

const connFin = v => v != null && Number.isFinite(+v);
const connKey = s => String(s || "").toLowerCase().trim();

/* grain bill as shares of the total weight, keyed by malt (lots and brackets folded away) */
export function billShares(b) {
  if (b?.recipe?.approximate) return null;                        // a grain bill known to be doubtful isn't compared
  const total = {}, ferms = b?.recipe?.fermentables || [];
  for (const f of ferms) if (connFin(f.lb) && +f.lb > 0) { const k = connKey(maltName(f.name)); total[k] = (total[k] || 0) + +f.lb; }
  const sum = Object.values(total).reduce((a, v) => a + v, 0);
  return sum > 0 ? Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / sum])) : null;
}
/* how alike two grain bills are, 0–1: the share of the bill they have in common */
export function grainSimilarity(a, c) {
  if (!a || !c) return null;
  let s = 0; for (const k in a) if (k in c) s += Math.min(a[k], c[k]);
  return Math.round(s * 1000) / 1000;
}

/* other brews whose grain bills are closest to this one's (min: how alike, 0–1) */
export function relativesOf(b, brews, { min = 0.75, limit = 6, aliases = {} } = {}) {
  const mine = billShares(b); if (!mine || Object.keys(mine).length < 2) return [];
  const fam = connKey(familyName(b.name, aliases));
  return brews.filter(x => x.id !== b.id).map(x => ({ brew: x, sim: grainSimilarity(mine, billShares(x)), sameRecipe: connKey(familyName(x.name, aliases)) === fam }))
    .filter(x => x.sim != null && x.sim >= min).sort((p, q) => q.sim - p.sim || (q.brew.date || "").localeCompare(p.brew.date || "")).slice(0, limit);
}

/* "Cascade (2015) - Pellet" → "Cascade" */
const hopKey = n => hopName(n).replace(/[\s\-–]+$/, "");
const connAmounts = (list, nameOf, amountOf) => { const t = {}; for (const x of list || []) { const a = amountOf(x); if (!connFin(a)) continue; const k = nameOf(x.name); if (!k) continue; t[k] = (t[k] || 0) + +a; } return t; };
/* what changed in the recipe from one brew to the next: grains (lb), hops (g, all additions added up), yeast */
export function recipeChanges(prev, cur) {
  const out = [];
  if (prev?.recipe?.approximate || cur?.recipe?.approximate) return out;   // doubtful grain bills would show changes that never happened
  const cmp = (kind, a, c, step) => {
    const names = new Map(); for (const k of [...Object.keys(a), ...Object.keys(c)]) names.set(connKey(k), k);
    const A = Object.fromEntries(Object.entries(a).map(([k, v]) => [connKey(k), v])), C = Object.fromEntries(Object.entries(c).map(([k, v]) => [connKey(k), v]));
    for (const [k, name] of names) {
      const from = A[k] ?? null, to = C[k] ?? null;
      if (from == null) out.push({ kind, change: "added", name, to });
      else if (to == null) out.push({ kind, change: "dropped", name, from });
      else if (Math.abs(to - from) >= step) out.push({ kind, change: "amount", name, from, to });
    }
  };
  const ga = connAmounts(prev?.recipe?.fermentables, maltName, f => f.lb), gc = connAmounts(cur?.recipe?.fermentables, maltName, f => f.lb);
  if (Object.keys(ga).length && Object.keys(gc).length) cmp("grain", ga, gc, 0.1);
  const ha = connAmounts(prev?.recipe?.hops, hopKey, h => h.g), hc = connAmounts(cur?.recipe?.hops, hopKey, h => h.g);
  if (Object.keys(ha).length && Object.keys(hc).length) cmp("hops", ha, hc, 5);
  const ya = strainName(prev?.yeast?.name || prev?.yeast?.product_id ? prev.yeast : prev?.recipe?.yeasts?.[0]);
  const yc = strainName(cur?.yeast?.name || cur?.yeast?.product_id ? cur.yeast : cur?.recipe?.yeasts?.[0]);
  if (ya && yc && ya !== yc) out.push({ kind: "yeast", change: "swap", from: ya, to: yc });
  return out;
}

/* the results worth following from version to version */
export function outcomesOf(b, effOf = () => null) {
  const t = (b.tasting || []).map(x => x.overall).filter(connFin);
  const og = b.knockout?.og ?? null, fg = b.fermentation?.fg ?? null;
  return { og, fg, abv: connFin(og) && connFin(fg) ? Math.round((og - fg) * 131.25 * 10) / 10 : null, eff: effOf(b), taste: t.length ? Math.round(t.reduce((a, v) => a + v, 0) / t.length * 10) / 10 : null };
}

/* every brew of this recipe in date order, each with what changed since the one before and how its results compare */
export function lineageOf(b, brews, { aliases = {}, effOf } = {}) {
  const fam = connKey(familyName(b.name, aliases)); if (!fam) return [];
  const list = brews.filter(x => connKey(familyName(x.name, aliases)) === fam).sort((p, q) => (p.date || "").localeCompare(q.date || ""));
  return list.map((x, i) => ({ brew: x, changes: i ? recipeChanges(list[i - 1], x) : [], outcome: outcomesOf(x, effOf) }));
}

/* recipes brewed 3+ times, biggest first: the lineages worth browsing */
export function lineages(brews, { aliases = {}, min = 3 } = {}) {
  const fams = new Map();
  for (const b of brews) { const f = familyName(b.name, aliases); if (!f) continue; const k = connKey(f); if (!fams.has(k)) fams.set(k, { name: f, brews: [] }); fams.get(k).brews.push(b); }
  return [...fams.values()].filter(f => f.brews.length >= min).map(f => ({ ...f, brews: f.brews.sort((p, q) => (p.date || "").localeCompare(q.date || "")) }))
    .sort((p, q) => q.brews.length - p.brews.length || p.name.localeCompare(q.name));
}

/* near-identical grain bills under different recipe names: often the same beer, renamed */
export function twinsUnderOtherNames(brews, { min = 0.9, limit = 15, aliases = {} } = {}) {
  const rows = brews.map(b => ({ b, s: billShares(b), f: connKey(familyName(b.name, aliases)) })).filter(x => x.s && Object.keys(x.s).length >= 2);
  const best = new Map();
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const p = rows[i], q = rows[j]; if (p.f === q.f) continue;
    const sim = grainSimilarity(p.s, q.s); if (sim < min) continue;
    const k = [p.f, q.f].sort().join("|"), was = best.get(k);
    if (!was || sim > was.sim) best.set(k, { a: p.b, b: q.b, sim });
  }
  return [...best.values()].sort((p, q) => q.sim - p.sim).slice(0, limit);
}

/* the yeast family around a brew: the brew its yeast came from, and the brews repitched from it */
export function yeastFamily(b, brews) {
  const byId = new Map(brews.map(x => [x.id, x]));
  return { parent: b.yeast?.from_brew ? byId.get(b.yeast.from_brew) || null : null, children: brews.filter(x => x.yeast?.from_brew === b.id).sort((p, q) => (p.date || "").localeCompare(q.date || "")) };
}
