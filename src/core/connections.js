/* Connections between brews: a recipe's versions over time (what changed, and what moved), and close relatives by grain bill
   whatever they're called. Pure: works on full brews; connAmounts stay in stored units (lb, g) and the screens convert them. */
import { familyName } from "./history.js";
import { hopName, maltName, strainName } from "./insights.js";

/* What kind of malt this is, for comparing recipes: maltster, lot and spelling don't matter, the kind does.
   Crystal/caramel by colour (Crystal 40L = Crystal 40, 2-Row); pale base malts together (2-row, pale ale, Maris Otter, ESB, …);
   pilsner, pale chocolate and chocolate each their own. Anything else: its name without brackets. */
export function maltType(name, lovibond = null) {
  const n = String(name || "").toLowerCase(), num = (n.replace(/\(.*?\)/g, " ").replace(/\blot\s*\S+/g, " ").match(/(\d{1,3})\s*l?\b/) || [])[1];   // a colour, not a lot number
  const t = (key, label) => ({ key, label });
  if (/chocolate/.test(n)) return /pale/.test(n) ? t("pale chocolate", "Pale chocolate") : t("chocolate", "Chocolate");
  if (/cara-?pils|caramel pils|dextrine/.test(n)) return t("carapils", "Carapils");
  if (/caramunich/.test(n)) return t("caramunich", "CaraMunich");
  if (/\b(crystal|caramel)\b|^c-?\d{2,3}\b/.test(n)) {
    const l = num && +num >= 10 ? +num : Number.isFinite(+lovibond) && +lovibond > 0 ? Math.round(+lovibond / 5) * 5 : null;
    return l ? t(`crystal ${l}`, `Crystal ${l}`) : t("crystal", "Crystal");
  }
  if (/special\s*b|especial/.test(n)) return t("special b", "Special B");
  if (/\b(lme|dme|extract)\b/.test(n)) return t(n.replace(/\s*\(.*?\)\s*/g, " ").trim(), String(name).replace(/\s*\(.*?\)\s*/g, " ").trim());
  if (/pils/.test(n)) return t("pilsner", "Pilsner");
  if (/midnight wheat/.test(n)) return t("midnight wheat", "Midnight Wheat");
  if (/wheat/.test(n)) return t("wheat", "Wheat");
  if (/\boats?\b/.test(n)) return t("oats", "Oats");
  if (/munich/.test(n)) return /dark/.test(n) || (num && +num >= 15) ? t("dark munich", "Dark Munich") : t("munich", "Munich");
  if (/mar+is\s*ot+er|golden promise|2-?row|two-row|pale ale|american pale|^pale\b|pale malt|brewer'?s malt|^esb\b|^rahr$/.test(n)) return t("pale", "Pale malt");
  const plain = maltName(name); return t(plain.toLowerCase(), plain);
}
const connFin = v => v != null && Number.isFinite(+v);
const connKey = s => String(s || "").toLowerCase().trim();

/* grain bill as shares of the total weight, keyed by malt (lots and brackets folded away) */
export function billShares(b) {
  if (b?.recipe?.approximate) return null;                        // a grain bill known to be doubtful isn't compared
  const total = {}, ferms = b?.recipe?.fermentables || [];
  for (const f of ferms) if (connFin(f.lb) && +f.lb > 0) { const k = maltType(f.name, f.color_lovibond).key; total[k] = (total[k] || 0) + +f.lb; }
  const sum = Object.values(total).reduce((a, v) => a + v, 0);
  return sum > 0 ? Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / sum])) : null;
}
/* how alike two grain bills are, 0–1: the share of the bill they have in common */
export function grainSimilarity(a, c) {
  if (!a || !c) return null;
  let s = 0; for (const k in a) if (k in c) s += Math.min(a[k], c[k]);
  return Math.round(s * 1000) / 1000;
}

/* The hop variety, for comparing recipes: "Cascade (2015) - Pellet" → "Cascade", "Amarillo AB1234 2024" → "Amarillo",
   "Goldings UK 11-22-333 2023" and "Goldings - E.K." → "East Kent Goldings". Codes that are part of a name (HBC 586) stay. */
export function hopKey(name) {
  let t = hopName(name).replace(/\bhome-?grown\b/gi, " ")
    .split(/\s+/).filter(w => !/^(19|20)\d{2}$/.test(w) && !(/\d/.test(w) && /[a-z-]/i.test(w) && w.replace(/\D/g, "").length >= 3)).join(" ");   // years, lot codes
  t = t.replace(/[\s\-–]+$/, "").replace(/\s+-\s+/g, " ").replace(/\s+/g, " ").trim().replace(/\bhallertauer\b/i, "Hallertau").replace(/^czech\s+saaz$/i, "Saaz");
  if (/goldings/i.test(t)) t = /\b(u\.?s\.?|american)\b/i.test(t) ? "US Goldings" : /\bb\.?c\.?\b/i.test(t) ? "BC Goldings" : "East Kent Goldings";
  return t;
}
/* Related varieties (one family, e.g. East Kent and US Goldings): similar but not the same, so they count half */
const HOP_FAMILIES = [["goldings", /goldings/i], ["hallertau", /hallertau|mittelfr|hersbruck/i], ["tettnang", /tettnang/i], ["fuggle", /fuggle/i], ["saaz", /saaz/i]];
export const hopFamily = key => (HOP_FAMILIES.find(([, re]) => re.test(key)) || [null])[0];
export function hopSimilarity(a, c) {
  if (!a || !c) return null;
  let same = 0; const ra = {}, rc = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(c)])) {
    const m = Math.min(a[k] || 0, c[k] || 0); same += m;
    const f = hopFamily(k); if (!f) continue;
    ra[f] = (ra[f] || 0) + (a[k] || 0) - m; rc[f] = (rc[f] || 0) + (c[k] || 0) - m;
  }
  let kin = 0; for (const f in ra) kin += Math.min(ra[f], rc[f] || 0);
  return Math.round((same + kin / 2) * 1000) / 1000;
}
/* hop bill as shares of total weight, by variety (year, form and lot folded away) */
export function hopShares(b) {
  const total = {};
  for (const h of b?.recipe?.hops || []) if (connFin(h.g) && +h.g > 0) { const k = connKey(hopKey(h.name)); if (k) total[k] = (total[k] || 0) + +h.g; }
  const sum = Object.values(total).reduce((a, v) => a + v, 0);
  return sum > 0 ? Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / sum])) : null;
}
/* what a brew is compared on: grain bill, hop varieties, bitterness */
export const brewFeatures = b => ({ grain: billShares(b), hops: hopShares(b), ibu: connFin(b?.recipe?.est?.ibu) && +b.recipe.est.ibu > 0 ? +b.recipe.est.ibu : null });
/* One score, 0–1: grain bill 60%, hop varieties 20%, bitterness 20% (the lower IBU over the higher, so 35 vs 70 is half).
   A part one of the brews lacks is left out and the rest count for more. null without grain bills to compare. */
export function similarityOf(fa, fb) {
  const grain = grainSimilarity(fa.grain, fb.grain); if (grain == null) return null;
  const hops = fa.hops && fb.hops ? hopSimilarity(fa.hops, fb.hops) : null;
  const ibu = fa.ibu && fb.ibu ? Math.min(fa.ibu, fb.ibu) / Math.max(fa.ibu, fb.ibu) : null;
  const parts = [[0.6, grain], [0.2, hops], [0.2, ibu]].filter(([, v]) => v != null);
  const sim = parts.reduce((a, [w, v]) => a + w * v, 0) / parts.reduce((a, [w]) => a + w, 0);
  return { sim: Math.round(sim * 1000) / 1000, grain, hops: hops == null ? null : Math.round(hops * 1000) / 1000, ibu: [fa.ibu, fb.ibu] };
}
export const brewSimilarity = (a, b) => similarityOf(brewFeatures(a), brewFeatures(b));

/* other brews most like this one (min: score, 0–1) */
export function relativesOf(b, brews, { min = 0.75, limit = 6, aliases = {} } = {}) {
  const mine = brewFeatures(b); if (!mine.grain || Object.keys(mine.grain).length < 2) return [];
  const fam = connKey(familyName(b.name, aliases));
  return brews.filter(x => x.id !== b.id).map(x => ({ brew: x, ...(similarityOf(mine, brewFeatures(x)) || { sim: null }), sameRecipe: connKey(familyName(x.name, aliases)) === fam }))
    .filter(x => x.sim != null && x.sim >= min).sort((p, q) => q.sim - p.sim || (q.brew.date || "").localeCompare(p.brew.date || "")).slice(0, limit);
}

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
  const malt = f => maltType(f.name, f.color_lovibond).label, byMalt = list => (list || []).map(f => ({ ...f, name: malt(f) }));
  const ga = connAmounts(byMalt(prev?.recipe?.fermentables), x => x, f => f.lb), gc = connAmounts(byMalt(cur?.recipe?.fermentables), x => x, f => f.lb);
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
  const rows = brews.map(b => ({ b, f: brewFeatures(b), fam: connKey(familyName(b.name, aliases)) })).filter(x => x.f.grain && Object.keys(x.f.grain).length >= 2);
  const best = new Map();
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const p = rows[i], q = rows[j]; if (p.fam === q.fam) continue;
    const m = similarityOf(p.f, q.f); if (!m || m.sim < min) continue;
    const k = [p.fam, q.fam].sort().join("|"), was = best.get(k);
    if (!was || m.sim > was.sim) best.set(k, { a: p.b, b: q.b, ...m });
  }
  return [...best.values()].sort((p, q) => q.sim - p.sim).slice(0, limit);
}

/* the yeast family around a brew: the brew its yeast came from, and the brews repitched from it */
export function yeastFamily(b, brews) {
  const byId = new Map(brews.map(x => [x.id, x]));
  return { parent: b.yeast?.from_brew ? byId.get(b.yeast.from_brew) || null : null, children: brews.filter(x => x.yeast?.from_brew === b.id).sort((p, q) => (p.date || "").localeCompare(q.date || "")) };
}
