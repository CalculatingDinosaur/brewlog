/* Water chemistry and mash pH. Pure functions: no app state, so they can be unit-tested.
   `ph` is the pH-model settings object (config/ph-model.json); every value has a sensible default. */
import { r } from "../util.js";

/* ppm added per gram per US gallon */
export const SALTS = {
  gypsum:      { label: "Gypsum (CaSO₄)",      ca: 61.5,  so4: 147.4 },
  cacl2:       { label: "Calcium chloride",    ca: 72.0,  cl: 127.4 },
  epsom:       { label: "Epsom (MgSO₄)",       mg: 26.1,  so4: 103.0 },
  baking_soda: { label: "Baking soda",         na: 72.3,  hco3: 191.9, alk_meq_g: 11.9 },
  chalk:       { label: "Chalk (CaCO₃)",       ca: 105.8, hco3: 322.0, alk_meq_g: 20.0, chalk: true },
  nacl:        { label: "Salt (NaCl)",         na: 103.9, cl: 160.3 },
};
export const lacticMeq = (ph = {}) => ph.lactic_meq_per_ml ?? 11.8;   // 88% lactic acid, fully dissociated at mash pH

/* Ion profile (ppm) of `vol` gallons of source water after salt additions. Alkalinity is ppm as CaCO3. */
export function waterIons(src, vol, salts, ph = {}) {
  const o = { ca: src?.ca || 0, mg: src?.mg || 0, na: src?.na || 0, cl: src?.cl || 0, so4: src?.so4 || 0,
              alk: src?.alkalinity_caco3 ?? (src?.hco3 != null ? src.hco3 / 1.22 : 0) };
  if (!vol) return o;
  for (const [k, g] of Object.entries(salts || {})) {
    const s = SALTS[k]; if (!s || !g) continue;
    for (const ion of ["ca", "mg", "na", "cl", "so4"]) if (s[ion]) o[ion] += s[ion] * g / vol;
    if (s.alk_meq_g) o.alk += s.alk_meq_g * (s.chalk ? (ph.chalk_effectiveness ?? 0.5) : 1) * g * 50 / (vol * 3.78541);
  }
  return o;
}
/* Kolbach residual alkalinity, ppm as CaCO3 */
export function residualAlk(ions) {
  return ions.alk - (ions.ca / 1.4 + ions.mg / 1.7);
}
/* Proton-deficit mash pH model (after Troester / deLange):
   Σ m_i·b_i·(pH − pHdi_i) = Z_RA − acid  ⇒  pH = (Σ m·b·pHdi + Z − acid) / Σ m·b
   pHdi = malt's distilled-water mash pH, b = buffer capacity (mEq/kg·pH), Z = residual alkalinity (mEq) */
export function maltClass(f, ph = {}) {
  const n = (f.name || "").toLowerCase(), L = f.color_srm ?? 2, t = (f.type || "Grain").toLowerCase();
  const M = ph.malts || {}, g = (k, d) => ({ ...d, ...(M[k] || {}) });
  if (/sugar|honey|syrup|extract|lactose|dextrose|candi/.test(n + t) && !/malt$/.test(n)) return null;
  // Acidulated malt = pale malt carrying ~2% lactic acid by weight: buffers like base malt, plus a fixed amount of acid
  if (/acid/.test(n)) { const c = g("acid", { lactic_pct: 2.0, buffer: 40 }); const base = g("base", { pHdi_at_2L: 5.72 });
    return { k: "acid", pHdi: base.pHdi_at_2L, b: c.buffer, acid_meq_per_kg: (c.lactic_pct ?? 2.0) * 1000 / 100 / 90.08 * 1000 }; }
  if (/roast|black|chocolate|carafa|midnight|blackprinz|debittered/.test(n) || L >= 180) { const c = g("roast", { pHdi: 4.6, buffer: 60 }); return { k: "roast", pHdi: c.pHdi, b: c.buffer }; }
  if (/crystal|caramel|cara(?!fa)|special b|\bc-?\d{2,3}\b|biscuit|honey malt/.test(n) && L > 8) { const c = g("crystal", { pHdi_intercept: 5.22, pHdi_per_L: -0.00504, buffer: 55 }); return { k: "crystal", pHdi: c.pHdi_intercept + c.pHdi_per_L * L, b: c.buffer }; }
  if (/flaked|oats|rolled|torrified|corn|maize|rice|unmalted|raw/.test(n)) { const c = g("adjunct", { pHdi: 6.0, buffer: 15 }); return { k: "adjunct", pHdi: c.pHdi, b: c.buffer }; }
  const c = g("base", { pHdi_at_2L: 5.72, pHdi_per_L_to_10: -0.03, pHdi_per_L_above_10: -0.008, buffer: 40 });
  return { k: "base", pHdi: c.pHdi_at_2L + c.pHdi_per_L_to_10 * (Math.min(L, 10) - 2) + c.pHdi_per_L_above_10 * Math.max(L - 10, 0), b: c.buffer };
}
export function predictMashPH(ferms, mashGal, ions, lacticMl, ph = {}) {
  let mb = 0, mbp = 0, maltAcid = 0;
  for (const f of ferms || []) { const c = maltClass(f, ph); if (!c || !f.lb) continue; const kg = f.lb * 0.453592; mb += kg * c.b; mbp += kg * c.b * c.pHdi; maltAcid += kg * (c.acid_meq_per_kg || 0); }
  if (!mb || !mashGal) return null;
  const Z = residualAlk(ions) / 50 * mashGal * 3.78541;   // mEq
  const acid = (lacticMl || 0) * lacticMeq(ph) + maltAcid;
  return (mbp + Z - acid) / mb;
}
/* Extra lactic (ml) needed to move the predicted mash pH down to `target` */
export function lacticForTarget(ferms, mashGal, ions, target, lacticNow = 0, ph = {}) {
  const p = predictMashPH(ferms, mashGal, ions, lacticNow, ph); if (p == null) return null;
  let mb = 0; for (const f of ferms) { const c = maltClass(f, ph); if (c && f.lb) mb += f.lb * 0.453592 * c.b; }
  return Math.max(0, r((p - target) * mb / lacticMeq(ph), 3));
}
