/* Small recipe helpers shared by the brew page, print sheet and summary. Pure. */

/* each fermentable's share of the grain bill by weight, in %, in the same order (null when there's no weight) */
export function grainShares(ferms) {
  const lbs = (ferms || []).map(f => Number.isFinite(f?.lb) && f.lb > 0 ? f.lb : 0), total = lbs.reduce((a, b) => a + b, 0);
  return lbs.map(lb => total > 0 && lb > 0 ? 100 * lb / total : null);
}
/* 77% · 8.5% · 0.6% : whole numbers once it's 10% or more */
export const pctText = p => p == null ? "" : p >= 9.95 ? `${Math.round(p)}%` : `${(Math.round(p * 10) / 10).toFixed(1)}%`;

/* "London ESB Ale · Lallemand · dry · 69% attenuation" */
export function yeastLine(y) {
  if (!y) return "";
  const nameHasCode = y.product_id && (y.name || "").includes(y.product_id);
  const lab = [y.lab, nameHasCode ? null : y.product_id].filter(Boolean).join(" ");
  return [y.name, lab || null, y.form ? String(y.form).toLowerCase() : null,
    Number.isFinite(y.attenuation_pct) ? `${Math.round(y.attenuation_pct)}% attenuation` : null].filter(Boolean).join(" · ");
}
/* is the pitched yeast the recipe's yeast? Goes by the strain you typed: it matches if it names the recipe yeast's product code or name. */
export const normYeast = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function sameYeast(pitched, recipe) {
  const p = normYeast(pitched?.name); if (!p || !recipe) return true;
  return [recipe.product_id, recipe.name, [recipe.lab, recipe.product_id].filter(Boolean).join(" ")].map(normYeast).filter(c => c.length >= 3)
    .some(c => p.includes(c) || c.includes(p));
}
/* after you retype the strain: the lab and product code copied from the recipe no longer apply if the new name doesn't mention that code */
export function yeastCodeStale(y) {
  return !!(y?.product_id && y.name && !normYeast(y.name).includes(normYeast(y.product_id)));
}

/* a beer's colour from its SRM, for a small swatch. Points from the SRM → HTML colour chart by Fallout Shelter Brewing
   (as published by the Brookston Beer Bulletin), which follows the BJCP descriptors: straw 2–3, gold 5–6, amber 6–9, copper 10–17,
   brown 19–22, black 30+. Values between points are blended. */
const SRM_POINTS = [
  [0, "ffffff"], [0.5, "fbf0cb"], [1, "f7e1a1"], [1.5, "f4d380"], [2, "f0c566"], [2.5, "edb950"], [3, "e9ad3f"], [3.5, "e5a231"],
  [4, "e19726"], [4.5, "dd8d1d"], [5, "d98416"], [5.5, "d57b11"], [6, "d1730c"], [6.5, "cd6c08"], [7, "c86505"], [7.5, "c45e03"],
  [8, "c05801"], [8.5, "bc5200"], [9, "b74d00"], [9.5, "b34800"], [10, "af4300"], [10.5, "ab3f00"], [11, "a73b00"], [11.5, "a33700"],
  [12, "9f3400"], [12.5, "9b3000"], [13, "972d00"], [14, "8f2800"], [15, "882300"], [16, "811f00"], [17, "7b1b00"], [18, "741800"],
  [19, "6e1500"], [20, "681200"], [21, "631000"], [22, "5e0e00"], [23, "590c00"], [24, "540b00"], [25, "500900"], [26, "4c0800"],
  [27, "480700"], [28, "440600"], [29, "410500"], [30, "3d0500"], [31, "3a0400"], [32, "370400"], [33, "340300"], [34, "320300"],
  [35, "2f0200"], [36, "2d0200"], [37, "2a0200"], [38, "280100"], [39, "260100"], [40, "240100"], [50, "160000"], [65, "0d0000"],
  [80, "000000"]];
export function srmColor(srm) {
  if (!Number.isFinite(srm) || srm <= 0) return null;
  const i = SRM_POINTS.findIndex(([v]) => v >= srm);
  if (i === -1) return "#000000";
  if (i === 0 || SRM_POINTS[i][0] === srm) return "#" + SRM_POINTS[i][1];
  const [v0, h0] = SRM_POINTS[i - 1], [v1, h1] = SRM_POINTS[i], t = (srm - v0) / (v1 - v0);
  const ch = (h, k) => parseInt(h.slice(k, k + 2), 16);
  return "#" + [0, 2, 4].map(k => Math.round(ch(h0, k) + (ch(h1, k) - ch(h0, k)) * t).toString(16).padStart(2, "0")).join("");
}
