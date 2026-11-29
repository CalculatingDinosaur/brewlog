import { upgradeConfig } from "../core/migrate.js";
import { CONFIG_SCHEMA_NAMES, checkFile } from "../core/schemacheck.js";
import { DEFAULT_WATER_GUIDE } from "../core/waterguide.js";
import { scheduleSync } from "../data/store.js";
import { lsGet, lsSet } from "../util.js";

/* ============================================================ configuration (lives in Dropbox /config, never in the app code) */
// Generic fallbacks only. Your own vessels, water, equipment and defaults come from /config/*.json in Dropbox.
export const CONFIG_FILES = ["vessels", "equipment", "water", "brewday", "ph-model", "water-guide"];
export const DEFAULT_CONFIG = {
  "water-guide": DEFAULT_WATER_GUIDE,
  vessels: { schema: "brewlog/vessels@1", vessels: [], roles: {} },
  equipment: { schema: "brewlog/equipment@1", default: null, systems: [] },
  water: { schema: "brewlog/water@1", default: null, profiles: [] },
  brewday: { schema: "brewlog/brewday-defaults@2", name_aliases: {}, ratio_qt_lb: 1.25, sparge_temp_f: 168, sparge_gal: null, pitch_rate_m_per_ml_p: 0.75,
    thermal_mass_by_grain_temp_f: [], standard_additions: [],
    events: [["heat_strike", "Started warming strike water"], ["mash_in", "Mashed in"], ["mash_check", "Temp & pH tested"], ["vorlauf", "Started vorlauf"],
      ["sparge_start", "Started sparging"], ["sparge_end", "Finished sparging"], ["boil_start", "Started boil"], ["flameout", "Flameout"],
      ["transfer_end", "Finished transfer to fermenter"], ["pitch", "Pitched yeast"], ["clean_end", "Finished cleaning"]].map(([type, label]) => ({ type, label })) },
  "ph-model": { schema: "brewlog/ph-model@1", enabled: true, target_ph: 5.4, use_calibration: true, manual_offset: 0, excluded_brews: [], included_brews: [],
    malts: { base: { pHdi_at_2L: 5.72, pHdi_per_L_to_10: -0.03, pHdi_per_L_above_10: -0.008, buffer: 40 },
      crystal: { pHdi_intercept: 5.22, pHdi_per_L: -0.00504, buffer: 55 }, roast: { pHdi: 4.6, buffer: 60 },
      adjunct: { pHdi: 6.0, buffer: 15 }, acid: { lactic_pct: 2.0, buffer: 40 } },
    lactic_meq_per_ml: 11.8, chalk_effectiveness: 0.5 },
};
/* A settings file brought up to date and checked; null if it doesn't fit (and the reason is kept in Config.problems) */
function acceptConfig(n, obj) {
  if (obj == null) return null;
  let v; try { v = { ...structuredClone(DEFAULT_CONFIG[n]), ...upgradeConfig(n, obj) }; } catch (e) { Config.problems[n] = [e.message]; return null; }
  const problems = checkFile(CONFIG_SCHEMA_NAMES[n], v);
  if (problems.length) { console.warn("BrewLog: settings file set aside", n, problems); Config.problems[n] = problems.slice(0, 5); return null; }
  delete Config.problems[n]; return v;
}
export const Config = {
  problems: {},           // settings files that didn't pass the checks: name → reasons
  data: {},
  pending: lsGet("config:pending", []),
  get(n) { return this.data[n]; },
  save(n) {
    lsSet("config:" + n, this.data[n]);
    if (!this.pending.includes(n)) this.pending.push(n); lsSet("config:pending", this.pending);
    scheduleSync();
  },
  /* use a settings file from storage, a backup or the preview; returns false (keeping the current one) if it doesn't pass the checks */
  load(n, obj, { remember = true } = {}) { const v = acceptConfig(n, obj); if (!v) return false; this.data[n] = v; if (remember) lsSet("config:" + n, v); return true; },
  vessel(id) { return this.data.vessels.vessels.find(v => v.id === id) || null; },
  roleVessel(role) { return this.vessel(this.data.vessels.roles?.[role]) || this.data.vessels.vessels[0] || null; },
  system(id) { const s = this.data.equipment.systems; return s.find(x => x.id === id) || s.find(x => x.id === this.data.equipment.default) || null; },
  water() {
    const w = this.data.water; const p = w.profiles.find(x => x.id === w.default) || w.profiles[0];
    if (!p) return { ca: 0, mg: 0, na: 0, cl: 0, so4: 0, alkalinity_caco3: 0, ph: 7, name: "none — add one in Settings" };
    const c = p.history?.at(-1) || p;
    return { ca: c.ca, mg: c.mg, na: c.na, cl: c.cl, so4: c.so4, alkalinity_caco3: c.alkalinity_caco3, ph: c.ph ?? null, name: p.name || p.id };
  },
};
for (const n of CONFIG_FILES) Config.data[n] = acceptConfig(n, lsGet("config:" + n, null)) || structuredClone(DEFAULT_CONFIG[n]);
