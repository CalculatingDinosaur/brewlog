/* A finished brew's results at a glance, each against its target where there is one. Pure.
   state: "ok" (on target), "off" (missed, with by how much), or null (nothing to compare with). */
import { B } from "./brewmath.js";
import { houseEffOf, mashEffOf } from "./derive.js";

const f3r = v => v.toFixed(3), signed = v => (v > 0 ? "+" : "") + v;
export function resultsFor(b, { targetPH = null } = {}) {
  const og = b.knockout?.og, fg = b.fermentation?.fg, tOG = b.knockout?.expected?.og ?? b.recipe?.est?.og, tFG = b.recipe?.est?.fg;
  const house = houseEffOf(b), tEff = b.recipe?.efficiency_target_pct, ph = b.mash?.ph;
  const pts = (a, t) => Math.round((a - t) * 1000);
  const out = [];
  if (og) out.push({ key: "og", label: "OG", value: f3r(og), ...(tOG ? { sub: `target ${f3r(tOG)}`, state: Math.abs(pts(og, tOG)) <= 2 ? "ok" : "off", by: `${signed(pts(og, tOG))} pts` } : {}) });
  if (fg) out.push({ key: "fg", label: "FG", value: f3r(fg), ...(tFG ? { sub: `est ${f3r(tFG)}`, state: Math.abs(pts(fg, tFG)) <= 2 ? "ok" : "off", by: `${signed(pts(fg, tFG))} pts` } : {}) });
  if (og && fg) out.push({ key: "abv", label: "ABV", value: `${B.abv(og, fg).toFixed(1)}%`, sub: `${Math.round(B.atten(og, fg))}% attenuation` });
  const mash = mashEffOf(b);
  if (mash != null) out.push({ key: "mash", label: "Mash eff.", value: `${mash.toFixed(1)}%` });
  if (house != null) out.push({ key: "house", label: "Brewhouse", value: `${house.toFixed(1)}%`, ...(tEff ? { sub: `target ${tEff}%`, state: Math.abs(house - tEff) <= 3 ? "ok" : "off", by: `${signed(Math.round(house - tEff))}%` } : {}) });
  if (ph) out.push({ key: "ph", label: "Mash pH", value: String(ph), ...(targetPH ? { sub: `target ${targetPH}`, state: Math.abs(ph - targetPH) <= 0.1 ? "ok" : "off", by: signed(Math.round((ph - targetPH) * 100) / 100) } : {}) });
  return out;
}
