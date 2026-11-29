/* Each hop's share of the recipe's bitterness. Pure.
   BeerXML only carries the recipe's total IBUs (and the method BeerSmith used), so each hop is worked out with that method
   (Rager or Tinseth) and the column is scaled to add up to the recipe's total. The gravity correction is the same for every hop
   in a recipe, so after scaling only amount, alpha acid, time and use matter. */
const rager = min => (18.11 + 13.86 * Math.tanh((min - 31.32) / 18.27)) / 100;
const tinseth = min => (1 - Math.exp(-0.04 * min)) / 4.15;

/* hop: { g, alpha_pct, time_min, use, form }; boilMin for first-wort and mash hops */
export function hopBitterness(hop, method = "Tinseth", boilMin = 60) {
  if (!(hop?.g > 0) || !(hop.alpha_pct > 0)) return 0;
  const use = String(hop.use || "Boil").toLowerCase();
  if (use.startsWith("dry") || use.startsWith("aroma")) return 0;            // dry hops and flameout/whirlpool: no bitterness by these formulas
  const minutes = use.startsWith("first") || use.startsWith("mash") ? boilMin : hop.time_min || 0;
  const util = (/rager/i.test(method) ? rager : tinseth)(minutes);
  const bonus = (use.startsWith("first") ? 1.1 : use.startsWith("mash") ? 0.2 : 1) * (/pellet/i.test(hop.form || "") ? 1.1 : 1);
  return Math.max(0, util) * hop.alpha_pct * hop.g * bonus;                   // proportional to IBUs; scaled below
}
/* IBUs per hop, in recipe order, adding up to the recipe's total when it has one (null for hops that add none) */
export function hopIBUs(recipe) {
  const hops = recipe?.hops || [], method = recipe?.est?.ibu_method || "Tinseth", boil = recipe?.boil_min || 60;
  const raw = hops.map(h => hopBitterness(h, method, boil)), sum = raw.reduce((a, b) => a + b, 0), total = recipe?.est?.ibu;
  if (!sum) return hops.map(() => null);
  const scale = total > 0 ? total / sum : rawScale(recipe);
  return raw.map(v => v > 0 && scale ? v * scale : null);
}
/* without a recipe total: Tinseth in full (mg/L), using the estimated OG and batch size */
function rawScale(recipe) {
  const og = recipe?.est?.og, gal = recipe?.batch_size_gal;
  if (!(og > 1) || !(gal > 0)) return null;
  return 1.65 * Math.pow(0.000125, og - 1) / 100 * 1000 / (gal * 3.78541);   // × (util · α% · g) gives mg/L
}
export const ibuText = v => v == null ? "–" : v < 10 ? v.toFixed(1) : String(Math.round(v));
