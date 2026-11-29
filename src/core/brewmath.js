/* ============================================================ brewing math */
export const B = {
  platoToSG: p => 1 + p / (258.6 - (p / 258.2) * 227.1),
  sgToPlato: g => -616.868 + 1111.14 * g - 630.272 * g * g + 135.997 * g ** 3,
  brixToSG: (bx, wcf = 1.04) => B.platoToSG(bx / wcf),
  // Strike temp (thermal-mass method): T_strike = T_rest + (thermalMass / ratio) * (T_rest - T_grain)
  strike: (rest, grain, tm, ratio) => rest + (tm / ratio) * (rest - grain),
  thermalMassFor: (grainF, table) => {   // interpolate a grain-temperature → thermal-mass table (from Settings)
    const pts = (table || []).filter(p => p[0] != null && p[1] != null).sort((a, b) => a[0] - b[0]);
    if (grainF == null || !pts.length) return null;
    if (grainF <= pts[0][0]) return pts[0][1]; if (grainF >= pts.at(-1)[0]) return pts.at(-1)[1];
    for (let i = 0; i < pts.length - 1; i++) { const [a, ta] = pts[i], [b, tb] = pts[i + 1]; if (grainF <= b) return ta + (tb - ta) * (grainF - a) / (b - a); }
  },
  potentialPts: ferms => (ferms || []).reduce((s, f) => s + (f.lb || 0) * ((f.potential_sg || 1.036) - 1) * 1000, 0),
  eff: (ferms, gal, sg) => { const p = B.potentialPts(ferms); return p && gal && sg ? 100 * gal * (sg - 1) * 1000 / p : null; },
  cellsNeeded: (rateMperMlP, gal, sg) => rateMperMlP && gal && sg ? rateMperMlP * 1e6 * gal * 3785.41 * B.sgToPlato(sg) : null, // returns cells (rate is million cells/ml/°P)
  abv: (og, fg) => og && fg ? (og - fg) * 131.25 : null,
  atten: (og, fg) => og && fg ? 100 * (og - fg) / (og - 1) : null,
};
