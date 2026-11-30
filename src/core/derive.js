/* Numbers worked out from a brew's recorded values. Pure, and never saved into the brew file:
   recorded values (what you measured or noted) are the record; these are recalculated whenever shown. */
import { countDensity, starterMlFor } from "./yeastcount.js";
import { B } from "./brewmath.js";

/* Automated systems (a PicoBrew Z, say) mash and boil in the same keg, so no sugar is lost between them: with no pre-boil
   reading, the end-of-boil OG and volume give the mash efficiency. main.js says which equipment ids are automated. */
let sameVesselSource = () => false;
export function setSameVesselSource(fn) { sameVesselSource = typeof fn === "function" ? fn : () => false; }

const rnd = (v, d = 1) => v == null || !Number.isFinite(v) ? null : +v.toFixed(d);
/* thermalMassTable: [[grain °F, thermal mass], …] from brew-day settings */
/* opts.fullVolumeGal: no sparge — all the water goes in at mash-in, so the strike volume and its (thin) ratio come from that */
export function derive(b, thermalMassTable = [], opts = {}) {
  const ferms = b.recipe?.fermentables, pre = b.lauter?.preboil_actual || {}, ko = b.knockout || {}, m = b.mash || {}, y = b.yeast || {};
  const og = ko.og, fg = b.fermentation?.fg;
  const tmSuggested = m.grain_temp_f != null ? rnd(B.thermalMassFor(m.grain_temp_f, thermalMassTable), 3) : null;
  const tm = m.thermal_mass ?? tmSuggested;
  const rateOg = og || ko.expected?.og, rateGal = ko.gal || ko.expected?.gal;
  const ratio = opts.fullVolumeGal && m.grain_lb ? opts.fullVolumeGal * 4 / m.grain_lb : m.ratio_qt_lb;
  const density = countDensity(y.count);   // a hemocytometer count, if you entered one
  const cells = y.pitch_rate && rateOg && rateGal ? Math.round(B.cellsNeeded(y.pitch_rate, rateGal, rateOg)) : null;
  return {
    mash_eff: rnd(B.eff(ferms, pre.gal, pre.sg) ?? (sameVesselSource(b.system) ? B.eff(ferms, ko.gal, og) : null), 1),
    house_eff: rnd(B.eff(ferms, ko.gal, og), 1),
    att: rnd(B.atten(og, fg), 1), abv: rnd(B.abv(og, fg), 2),
    tm_suggested: tmSuggested,
    strike_f: m.rest_target_f && m.grain_temp_f && tm && ratio ? rnd(B.strike(m.rest_target_f, m.grain_temp_f, tm, ratio), 1) : null,
    strike_gal: opts.fullVolumeGal ?? (m.grain_lb && ratio ? rnd(m.grain_lb * ratio / 4, 2) : null),
    cells_needed: cells, starter_density: density?.viablePerMl ?? null,
    starter_ml: starterMlFor(cells, density?.viablePerMl ?? y.cell_count_per_ml),
  };
}
/* Efficiency as recorded, falling back to what the numbers give */
export const mashEffOf = b => b.efficiency?.mash_pct ?? derive(b).mash_eff;
export const houseEffOf = b => b.efficiency?.brewhouse_pct ?? derive(b).house_eff;
