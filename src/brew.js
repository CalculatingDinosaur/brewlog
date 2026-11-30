import { sortAdditions } from "./core/additions.js";
import { calibrationPoints, summarize } from "./core/calibration.js";
import { expectedVolumes } from "./core/volumes.js";
import { maltClass } from "./core/water.js";
import { Config } from "./data/config.js";
import { Store } from "./data/store.js";
import { BREW_SCHEMA } from "./core/migrate.js";
import { fullVolumeStrike, isAutomated, methodFromMashName, spargeMethodOf, stepsFor } from "./core/process.js";
import { effectiveEquipment, learnedFor, thermalMassTableFor } from "./core/learned.js";
import { derive } from "./core/derive.js";
import { esc, verHTML } from "./util.js";
import { S } from "./state.js";
import { getp, normName, r, slug, today } from "./util.js";

export function newBrewFrom(x) {
  const d = Config.get("brewday");
  const id = newBrewId(x.date || today(), x.key || x.name, x.version);
  const steps = x.recipe?.mash_steps || [];
  const grainLb = r((x.recipe?.fermentables || []).filter(f => maltClass(f)).reduce((s, f) => s + (f.lb || 0), 0), 2);
  const lactic = x.mash_salts?.lactic_ml || 0; const salts = { ...x.mash_salts }; delete salts.lactic_ml;
  const sys = x.equipment || null;
  const vols = expectedVolumes(sys, x.recipe?.boil_min);
  const y0 = x.recipe?.yeasts?.[0];
  return {
    schema: BREW_SCHEMA, id, name: x.name, version: x.version ?? null, date: x.date || today(), status: "planned", batch: null, favorite: false,
    system: sys?.id || Config.get("equipment").default || "manual",
    recipe: x.recipe || null,
    water: { source_profile: Config.water(), mash: { volume_gal: steps[0]?.infuse_gal ?? null, salts_g: salts, lactic_ml: lactic },
             sparge: { volume_gal: d.sparge_gal ?? null, salts_g: {}, lactic_ml: 0, target_ph: 6.0 } },
    mash: { grain_lb: grainLb || null, ratio_qt_lb: d.ratio_qt_lb ?? null, rest_target_f: steps[0]?.temp_f ?? null, ph_readings: [] },
    lauter: { sparge_temp_f: x.sparge_temp_f ?? d.sparge_temp_f ?? null, ...(methodFromMashName(x.recipe?.mash_profile) ? { sparge_method: methodFromMashName(x.recipe?.mash_profile) } : {}), sparge_gal_heated: d.sparge_gal ?? null, preboil_expected: { gal: vols?.pre ?? x.recipe?.boil_size_gal ?? null, sg: null }, preboil_actual: {} },
    boil: { additions: sortAdditions((x.recipe?.hops || []).filter(h => h.use !== "Dry Hop").map(h => ({ amount: h.g, unit: "g", name: h.name, time_min: h.use === "Aroma" ? 0 : h.time_min, stage: h.use === "Aroma" ? "Flameout/whirlpool" : null, done_at: null }))
      .concat((d.standard_additions || []).map(a => ({ ...a, done_at: null })))), readings: [] },
    knockout: { expected: { gal: vols?.post ?? x.recipe?.batch_size_gal ?? null, og: x.recipe?.est?.og ?? null } },
    efficiency: {},
    yeast: { name: y0 ? [y0.lab, y0.product_id || y0.name].filter(Boolean).join(" ") : null, lab: y0?.lab ?? null, product_id: y0?.product_id ?? null, form: y0?.form ?? null,
             pitch_rate: d.pitch_rate_m_per_ml_p ?? null },
    fermentation: { events: (x.recipe?.hops || []).filter(h => h.use === "Dry Hop").map(h => ({ date: null, type: "dry_hop", name: h.name, g: h.g, planned: true })) },
    timeline: [], notes: [], tasting: [],
    source: { kind: x.bx_name ? "beerxml" : "app", imported_at: new Date().toISOString(), beerxml_name: x.bx_name || null },
  };
}
/* A permanent id: readable, plus a short random part so two devices never pick the same one */
export function newBrewId(date, name, version) {
  const rnd = Math.random().toString(36).slice(2, 6);
  return `${date}_${slug(name || "brew")}${version ? "-v" + slug(String(version)) : ""}-${rnd}`.slice(0, 80);
}
/* Batch numbers count brews you actually brewed: the next number is given when a brew is first marked brewed */
export function nextBatchNumber(exceptId = null) {
  const nums = Store.index.brews.filter(e => e.id !== exceptId).map(e => e.batch).filter(Number.isFinite);
  return nums.length ? Math.max(...nums) + 1 : 1;
}
export function setStatus(b, status) {
  b.status = status;
  if (status === "brewed" && b.batch == null) b.batch = nextBatchNumber(b.id);
}

/* ============================================================ previous brew of same recipe */
export const prevCache = new Map();
/* brews with the same name (aliases applied), newest first: the suggestions for comparing with */
export function compareSuggestions(b) {
  const al = Config.get("brewday").name_aliases, key = normName(b.name, al);
  return Store.index.brews.filter(e => e.id !== b.id && normName(e.name, al) === key).sort((a, c) => (c.date || "").localeCompare(a.date || ""));
}
/* the automatic choice: the newest earlier brew of the same recipe that has brew-day notes */
export function autoCompareId(b) {
  return compareSuggestions(b).find(e => e.status === "brewed" && e.has_data && (e.date || "") < (b.date || "9999"))?.id ?? null;
}
/* what this brew is compared with: the brew you picked (compare_with), none ("none"), or the automatic choice */
export function compareIdOf(b) {
  if (b.compare_with === "none") return null;
  if (b.compare_with && b.compare_with !== b.id && Store.cached(b.compare_with)) return b.compare_with;
  return autoCompareId(b);
}
export async function previousOf(b) {
  const id = compareIdOf(b); if (!id) return null;
  if (prevCache.has(id)) return prevCache.get(id);
  const p = await Store.fetchBrew(id); prevCache.set(id, p); return p;
}

/* ============================================================ pH calibration from your history */
export async function calibration() {
  const ph = Config.get("ph-model");
  const brews = Store.index.brews.filter(e => e.mash_ph).map(e => Store.cached(e.id)).filter(Boolean);
  const pts = calibrationPoints(brews, ph);
  return { ...summarize(pts, ph), pts };
}

/* A brew opened for editing gets any missing sections as empty ones, so every screen can rely on them.
   (A short brew from a batch log, or a file from another tool, may have only a name and a date.) */
export function withSections(b) {
  for (const k of ["water", "mash", "lauter", "knockout", "efficiency", "yeast"]) if (!b[k] || typeof b[k] !== "object") b[k] = {};
  b.boil = b.boil || {}; b.boil.additions = b.boil.additions || [];
  b.fermentation = b.fermentation || {}; b.fermentation.events = b.fermentation.events || [];
  for (const k of ["timeline", "notes", "tasting"]) if (!Array.isArray(b[k])) b[k] = [];
  b.mash.ph_readings = b.mash.ph_readings || [];
  return b;
}
/* Worked-out numbers for the open brew (never saved into the file) */
/* the profile a brew was brewed on (exactly; null if it has none or the profile is gone) */
export const profileOf = b => Config.get("equipment").systems.find(s => s.id === b?.system) || null;
/* learned equipment numbers for one profile, worked out again only when brews or profiles change */
const learnedCache = new Map();
export function learnedForProfile(id) {
  if (!id) return null;
  const key = `${Store.version}|${JSON.stringify(Config.get("equipment").systems)}`, hit = learnedCache.get(id);
  if (hit?.key === key) return hit.value;
  const value = learnedFor(id, Store.all(), Config.get("equipment").systems);
  learnedCache.set(id, { key, value }); return value;
}
/* is the equipment copied into a BeerXML recipe the same as this profile? (by id or name) */
export const sameEquipment = (detail, profile) => !!detail && !!profile && [detail.id, detail.name && slug(detail.name)].includes(profile.id) || (!!detail?.name && !!profile?.name && slug(detail.name) === slug(profile.name));
/* equipment numbers for this brew's expected volumes: the profile you selected (plus learned values you chose).
   The recipe's own BeerXML copy counts only when it's that same equipment, or when the brew has no profile. */
export function equipmentFor(b) {
  const profile = profileOf(b) || Config.system(b?.system), detail = b?.recipe?.equipment_detail;
  const useRecipe = !!detail && (!profile || sameEquipment(detail, profile));
  return { profile, ...effectiveEquipment(useRecipe ? detail : profile, profile, learnedForProfile(profile?.id), useRecipe) };
}
/* the planned volumes this brew's equipment gives: pre-boil and post-boil (gal) */
export function plannedVolumes(b) {
  const v = expectedVolumes(equipmentFor(b).eq, b?.recipe?.boil_min);
  return { pre: v?.pre ?? null, post: v?.post ?? b?.recipe?.batch_size_gal ?? null };
}
export const PLANNED = [["lauter.preboil_expected.gal", "pre", "Expected pre-boil"], ["knockout.expected.gal", "post", "Expected post-boil"]];
/* Moving a brew to other equipment: planned volumes that still match the old equipment follow the new one;
   ones you typed are listed in `asks` for you to confirm. Actual readings are never touched. */
export function equipmentSwitch(b, newSystem) {
  const before = plannedVolumes(b), after = plannedVolumes({ ...b, system: newSystem }), auto = [], asks = [];
  for (const [path, k, label] of PLANNED) {
    const cur = getp(b, path), next = after[k];
    if (next == null || (cur != null && Math.abs(cur - next) < 0.005)) continue;
    if (cur == null || (before[k] != null && Math.abs(cur - before[k]) < 0.005)) auto.push({ path, label, from: cur, to: next });
    else asks.push({ path, label, from: cur, to: next });
  }
  return { auto, asks };
}
/* how this brew is brewed: its equipment, sparge method, whether a machine runs it, its brew-day steps, and (no sparge) the full strike volume */
export function processFor(b) {
  const profile = profileOf(b), sparge = spargeMethodOf(b, profile);
  const grainLb = b?.mash?.grain_lb ?? (b?.recipe?.fermentables || []).reduce((a, f) => a + (f.lb || 0), 0);
  const pre = b?.lauter?.preboil_expected?.gal ?? profile?.boil_size_gal ?? null;
  return { profile, sparge, automated: isAutomated(profile), steps: stepsFor(profile, Config.get("brewday").events || [], sparge),
    fullVolumeGal: sparge === "none" ? fullVolumeStrike(pre, grainLb, profile?.grain_absorption_gal_per_lb ?? undefined) : null };
}
export function recompute(b) {
  const profile = profileOf(b), tm = thermalMassTableFor(profile, learnedForProfile(profile?.id), Config.get("brewday").thermal_mass_by_grain_temp_f || []);
  S.calc = derive(b, tm.table, { fullVolumeGal: processFor(b).fullVolumeGal }); S.calc.tm_source = tm.source;
  const m = b.mash;
  if (m?.ph_readings?.length) m.ph = (m.ph_readings.find(x => x.where === "mash") || m.ph_readings[0]).value;
  return S.calc;
}
export const titleOf = b => b ? `${b.name}${b.version ? ` (v${b.version})` : ""}` : "BrewLog";
/* the same as HTML, with the version in a lighter style */
export const titleHTML = b => b ? `${esc(b.name)}${verHTML(b.version)}` : "BrewLog";
