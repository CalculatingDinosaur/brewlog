/* Equipment numbers learned from your brews, per equipment profile. Pure: pass in the brews and the profiles.
   Nothing learned is saved: it is worked out from the brew files each time, so it improves as you brew and never drifts from them.
   A profile chooses, per value, whether the app uses the learned number or the profile's own (profile.use_learned).
   A profile made for an equipment change can keep learning some values from the profile it replaced (profile.inherits). */
import { B } from "./brewmath.js";
import { houseEffOf, mashEffOf } from "./derive.js";
import { learnedThermalMass } from "./insights.js";

export const MIN_BREWS = 3;          // nothing is shown from fewer brews than this
const RECENT = 15;                    // the most recent brews with a usable reading
const isFin = Number.isFinite;
const medianOf = v => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const minutes = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };

/* How long the boil ran: from the log when both steps have times, else the recipe's boil time, else the profile's */
export function boilMinutes(b, profileMin = null) {
  const at = type => b.timeline?.find(e => e.type === type && e.time)?.time;
  const s = minutes(at("boil_start")), e = minutes(at("flameout"));
  if (s != null && e != null) { const d = e >= s ? e - s : e + 1440 - s; if (d >= 20 && d <= 200) return d; }
  return isFin(b.recipe?.boil_min) && b.recipe.boil_min > 0 ? b.recipe.boil_min : isFin(profileMin) && profileMin > 0 ? profileMin : null;
}
/* Boil-off as % of the starting volume per hour: kettle volume (+ any water added before the boil) against the volume at the OG reading */
export function boilOffPct(b, profile = null) {
  const pre = b.lauter?.preboil_actual?.gal, post = b.knockout?.gal, mins = boilMinutes(b, profile?.boil_min);
  if (!isFin(pre) || !isFin(post) || !mins) return null;
  const start = pre + (isFin(b.lauter?.topup_gal) ? b.lauter.topup_gal : 0);
  const pct = 100 * (start - post) / start / (mins / 60);
  return pct >= 3 && pct <= 40 ? pct : null;     // outside this the readings can't both be right
}
/* What stays behind in the kettle and chiller: volume at the OG reading minus volume into the fermenter */
export function kettleLossGal(b) {
  const post = b.knockout?.gal, ferm = b.knockout?.fermenter_gal;
  if (!isFin(post) || !isFin(ferm)) return null;
  const loss = post - ferm; return loss >= 0 && loss <= 5 ? loss : null;
}

/* What can be learned. `part` is the piece of equipment it depends on (for inheriting after an equipment change);
   `key` is the profile field it can replace; values without a key are shown for information only. */
export const LEARNABLE = {
  boil_off:     { label: "Boil-off", part: "kettle", key: "evap_rate_pct_per_hr", sample: boilOffPct },
  kettle_loss:  { label: "Kettle & chiller loss", part: "kettle", key: "trub_chiller_loss_gal", sample: kettleLossGal },
  thermal_mass: { label: "Mash tun thermal mass", part: "mash tun", key: "thermal_mass_by_grain_temp_f", sample: b => isFin(b.mash?.grain_temp_f) ? learnedThermalMass(b) : null, recent: 60 },
  mash_eff:     { label: "Mash efficiency", part: "mash tun", sample: mashEffOf },
  house_eff:    { label: "Brewhouse efficiency", part: "mash tun", sample: houseEffOf },
};

/* the profiles whose brews count for one value: the profile itself, then any it inherits that value from (a chain, guarded) */
export function sourceProfiles(profileId, value, profiles) {
  const ids = [profileId], byId = new Map(profiles.map(p => [p.id, p]));
  let p = byId.get(profileId);
  while (p?.inherits?.from && (p.inherits.values || []).includes(value) && !ids.includes(p.inherits.from) && ids.length < 6) {
    ids.push(p.inherits.from); p = byId.get(p.inherits.from);
  }
  return ids;
}
/* grain temperature → thermal mass, from per-brew values: the median in each 10°F band with enough brews */
export function thermalMassTable(samples, binF = 10) {
  const bins = new Map();
  for (const { grain, v } of samples) { const lo = Math.floor(grain / binF) * binF; bins.set(lo, [...(bins.get(lo) || []), v]); }
  return [...bins].filter(([, v]) => v.length >= MIN_BREWS).sort((a, b) => a[0] - b[0]).map(([lo, v]) => [lo + binF / 2, Math.round(medianOf(v) * 1000) / 1000]);
}

/* Everything learned for one profile: { boil_off: { value, n, own, inherited, from }, ... } — value null when there isn't enough yet */
export function learnedFor(profileId, brews, profiles) {
  const brewed = brews.filter(b => b.status === "brewed").sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const out = {}, byId = new Map(profiles.map(p => [p.id, p]));
  for (const [k, def] of Object.entries(LEARNABLE)) {
    const ids = sourceProfiles(profileId, k, profiles);
    const rows = [];
    for (const b of brewed) {
      if (!ids.includes(b.system)) continue;
      const v = def.sample(b, byId.get(b.system)); if (!isFin(v)) continue;
      rows.push({ v, own: b.system === profileId, grain: b.mash?.grain_temp_f });
      if (rows.length >= (def.recent || RECENT)) break;
    }
    const own = rows.filter(r => r.own).length, base = { n: rows.length, own, inherited: rows.length - own, from: ids.slice(1) };
    if (k === "thermal_mass") {
      const table = thermalMassTable(rows);
      out[k] = { ...base, value: table.length ? table : null };
    } else out[k] = { ...base, value: rows.length >= MIN_BREWS ? medianOf(rows.map(r => r.v)) : null };
  }
  return out;
}

/* The equipment numbers to use for a brew: the recipe's (BeerXML) or profile's numbers, with learned ones where the profile chose them.
   Returns { eq, sources: { boil_off: "learned" | "profile" | "recipe", kettle_loss: … } }. */
export function effectiveEquipment(base, profile, learned, baseIsRecipe = false) {
  if (!base) return { eq: null, sources: {} };
  const eq = { ...base }, sources = {}, use = profile?.use_learned || {};
  for (const k of ["boil_off", "kettle_loss"]) {
    const def = LEARNABLE[k], l = learned?.[k]?.value;
    if (use[k] && isFin(l)) { eq[def.key] = Math.round(l * 100) / 100; sources[k] = "learned"; }
    else sources[k] = baseIsRecipe ? "recipe" : "profile";
  }
  return { eq, sources };
}
/* The thermal-mass table strike temperatures use: learned (if chosen), the profile's own, or the brew-day default */
export function thermalMassTableFor(profile, learned, brewdayTable = []) {
  if (profile?.use_learned?.thermal_mass && learned?.thermal_mass?.value?.length) return { table: learned.thermal_mass.value, source: "learned" };
  if (profile?.thermal_mass_by_grain_temp_f?.length) return { table: profile.thermal_mass_by_grain_temp_f, source: "profile" };
  return { table: brewdayTable || [], source: "default" };
}
/* brews pointing at a profile that doesn't exist (e.g. after an import): [{ id, n }] */
export function missingProfiles(brews, profiles) {
  const known = new Set(profiles.map(p => p.id)), n = new Map();
  for (const b of brews) if (b.system && !known.has(b.system)) n.set(b.system, (n.get(b.system) || 0) + 1);
  return [...n].map(([id, count]) => ({ id, n: count })).sort((a, b) => b.n - a.n);
}
/* a profile's thermal mass at one grain temperature, for display */
export const thermalMassAt = (table, grainF) => B.thermalMassFor(grainF, table);
