/* pH model calibration from your own brews. Pure: give it brew files and the pH settings.
   A brew counts when it has a grain bill, a mash water volume and a measured mash pH. */
import { waterIons, predictMashPH } from "./water.js";

/* A grain bill marked approximate is left out unless you tick it back in */
export function calibrationPoints(brews, ph = {}) {
  const pts = [];
  for (const b of brews) {
    if (b?.mash?.ph == null || !b.recipe?.fermentables?.length || !b.water?.mash?.volume_gal) continue;
    const ions = waterIons(b.water.source_profile, b.water.mash.volume_gal, b.water.mash.salts_g, ph);
    const pred = predictMashPH(b.recipe.fermentables, b.water.mash.volume_gal, ions, b.water.mash.lactic_ml, ph);
    if (pred == null) continue;
    const why = b.recipe.approximate ? (b.recipe.note || "grain bill marked approximate") : null;
    const excluded = (ph.excluded_brews || []).includes(b.id) || (!!why && !(ph.included_brews || []).includes(b.id));
    pts.push({ id: b.id, name: b.name, date: b.date, year: +(b.date || "0").slice(0, 4), pred, meas: +b.mash.ph,
               doubt: why, excluded });
  }
  return pts;
}

/* Average miss (measured − predicted) and spread, overall and by period */
export function summarize(pts, ph = {}, periodYears = 3) {
  const used = pts.filter(p => !p.excluded);
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sdOf = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const res = used.map(p => p.meas - p.pred);
  const learned = mean(res) ?? 0, sd = sdOf(res);
  const periods = {};
  for (const p of used) { const k = Math.floor(p.year / periodYears) * periodYears; (periods[k] = periods[k] || []).push(p.meas - p.pred); }
  const byPeriod = Object.keys(periods).map(Number).sort((a, b) => a - b)
    .map(k => ({ from: k, to: k + periodYears - 1, n: periods[k].length, offset: mean(periods[k]), sd: sdOf(periods[k]) }));
  const offset = (ph.use_calibration ? learned : 0) + (ph.manual_offset || 0);
  return { offset, learned, sd, n: used.length, byPeriod };
}
