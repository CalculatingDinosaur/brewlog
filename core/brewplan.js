/* Brew-day planning helpers. Pure.
   weighMeasure: everything to weigh and measure before the brew, in one place.
   lastTime: what happened last time you brewed this, plus a few adjustments that are plain arithmetic
   on that batch (no guessing from patterns). */
import { deltaQty, qtyFixed } from "./units.js";
import { houseEffOf } from "./derive.js";
import { V } from "./volumes.js";
import { SALTS, predictMashPH, waterIons } from "./water.js";

const isNum = v => v != null && v !== "" && Number.isFinite(+v);
const SALT_ORDER = ["gypsum", "cacl2", "epsom", "baking_soda", "chalk"];

/* opts: { sparge: "fly" | "batch" | "none", strike: { gal, temp_f } worked out when none was entered } */
export function weighMeasure(b, vessels = {}, opts = {}) {
  const w = b.water || {}, m = b.mash || {}, l = b.lauter || {};
  const salts = which => SALT_ORDER.map(k => ({ key: k, label: SALTS[k]?.label || k, g: w[which]?.salts_g?.[k] })).filter(x => isNum(x.g) && +x.g > 0);
  const depth = (gal, v) => isNum(gal) && v ? V.inchesFor(v, +gal) : null;
  const strikeGal = m.strike_gal ?? m.strike_gal_calc ?? w.mash?.volume_gal ?? opts.strike?.gal ?? null;
  const spargeGal = opts.sparge === "none" ? null : l.sparge_gal_heated ?? l.sparge_gal_needed ?? w.sparge?.volume_gal ?? null;
  /* hops: boil additions grouped by minutes left (flameout last), then dry hops */
  const hopGroups = new Map(), hopNames = new Set((b.recipe?.hops || []).map(h => String(h.name || "").toLowerCase()));
  for (const a of b.boil?.additions || []) {
    const k = a.time_min != null ? +a.time_min : a.stage ? 0 : null; if (k == null) continue;
    if (!hopGroups.has(k)) hopGroups.set(k, []);
    hopGroups.get(k).push({ name: a.name, amount: a.amount, unit: a.unit || "", hop: hopNames.has(String(a.name || "").toLowerCase()) });
  }
  const dry = (b.recipe?.hops || []).filter(h => h.use === "Dry Hop").map(h => ({ name: h.name, amount: h.g, unit: "g", days: h.dry_hop_days ?? null, hop: true }));
  return {
    mash: { salts: salts("mash"), lactic_ml: isNum(w.mash?.lactic_ml) && +w.mash.lactic_ml > 0 ? +w.mash.lactic_ml : null },
    sparge: { salts: salts("sparge"), lactic_ml: isNum(w.sparge?.lactic_ml) && +w.sparge.lactic_ml > 0 ? +w.sparge.lactic_ml : null },
    strike: { gal: strikeGal, temp_f: m.infusion_target_f ?? m.strike_calc_f ?? opts.strike?.temp_f ?? null, inches: depth(strikeGal, vessels.strike), vessel: vessels.strike?.name ?? null },
    spargeWater: { gal: spargeGal, temp_f: l.sparge_temp_f ?? null, inches: depth(spargeGal, vessels.sparge), vessel: vessels.sparge?.name ?? null },
    grain_lb: m.grain_lb ?? b.recipe?.grain_lb ?? null,
    hopGroups: [...hopGroups].sort((a, c) => c[0] - a[0]).map(([min, items]) => ({ min, items })),
    dry,
  };
}

/* ---------- last time ---------- */
const baseMalt = ferms => (ferms || []).filter(f => isNum(f.lb) && isNum(f.potential_sg) && !/crystal|caramel|cara|chocolate|black|roast|acid/i.test(f.name || ""))
  .sort((a, c) => c.lb - a.lb)[0] || null;

export function lastTime(prev, ph = {}) {
  if (!prev) return null;
  const misses = [], tweaks = [];
  const ko = prev.knockout || {}, m = prev.mash || {}, l = prev.lauter || {};
  /* OG */
  if (isNum(ko.og) && isNum(ko.expected?.og)) {
    const pts = (ko.og - ko.expected.og) * 1000;
    misses.push({ key: "og", text: `OG ${(+ko.og).toFixed(3)} vs target ${(+ko.expected.og).toFixed(3)} (${pts >= 0 ? "+" : "−"}${Math.abs(pts).toFixed(0)} pts)`, ok: Math.abs(pts) < 3 });
    const base = baseMalt(prev.recipe?.fermentables), gal = ko.gal ?? ko.expected?.gal;
    const eff = houseEffOf(prev);
    if (Math.abs(pts) >= 3 && base && isNum(gal) && isNum(eff) && eff > 30) {
      const ppg = (base.potential_sg - 1) * 1000, lb = -pts * gal / (ppg * eff / 100);
      tweaks.push({ key: "grain", lb, text: `${lb > 0 ? "Add" : "Drop"} about ${qtyFixed("grain", Math.abs(lb))} ${base.name} to land on the OG target (at last time's ${eff.toFixed(0)}% brewhouse efficiency)` });
    }
  }
  /* volume into the fermenter */
  if (isNum(ko.gal) && isNum(ko.expected?.gal)) {
    const d = ko.gal - ko.expected.gal;
    misses.push({ key: "vol", text: `${qtyFixed("volume", +ko.gal)} into the fermenter vs ${qtyFixed("volume", +ko.expected.gal)} expected`, ok: Math.abs(d) < 0.25 });
    if (Math.abs(d) >= 0.25) tweaks.push({ key: "vol", gal: -d, text: `${d < 0 ? "Collect" : "Collect less:"} about ${deltaQty("volume", Math.abs(d), 2)} ${d < 0 ? "more " : ""}pre-boil (or adjust boil-off) to hit the volume` });
  }
  if (isNum(l.preboil_actual?.gal) && isNum(l.preboil_expected?.gal) && Math.abs(l.preboil_actual.gal - l.preboil_expected.gal) >= 0.25)
    misses.push({ key: "pre", text: `Pre-boil ${qtyFixed("volume", +l.preboil_actual.gal)} vs ${qtyFixed("volume", +l.preboil_expected.gal)} expected`, ok: false });
  /* mash temperature */
  if (isNum(m.rest_middle_f) && isNum(m.rest_target_f)) {
    const d = m.rest_middle_f - m.rest_target_f;
    misses.push({ key: "rest", text: `Mash rest ${qtyFixed("temperature", +m.rest_middle_f, 1)} vs ${qtyFixed("temperature", +m.rest_target_f, 1)} target`, ok: Math.abs(d) < 1.5 });
    if (Math.abs(d) >= 1.5 && isNum(m.ratio_qt_lb) && isNum(m.thermal_mass)) {
      const ds = -d * (1 + m.thermal_mass / m.ratio_qt_lb);
      tweaks.push({ key: "strike", f: ds, text: `Heat strike water about ${deltaQty("temperature", Math.abs(ds), 1)} ${ds > 0 ? "hotter" : "cooler"} than the calculator says (same grain temp)` });
    }
  }
  /* mash pH */
  const target = ph.target_ph;
  if (isNum(m.ph) && isNum(target)) {
    const d = m.ph - target;
    misses.push({ key: "ph", text: `Mash pH ${(+m.ph).toFixed(2)} vs ${(+target).toFixed(2)} target`, ok: Math.abs(d) < 0.05 });
    const w = prev.water, ferms = prev.recipe?.fermentables, vol = w?.mash?.volume_gal ?? m.strike_gal;
    if (Math.abs(d) >= 0.05 && w?.source_profile && ferms?.length && isNum(vol)) {
      const ions = waterIons(w.source_profile, vol, w.mash?.salts_g || {}, ph), lac = +(w.mash?.lactic_ml || 0);
      const p0 = predictMashPH(ferms, vol, ions, lac, ph), p1 = predictMashPH(ferms, vol, ions, lac + 1, ph);
      const slope = p0 != null && p1 != null ? p0 - p1 : null;      // pH drop per ml of lactic
      if (slope > 0.001) {
        const ml = d / slope;
        if (ml > 0) tweaks.push({ key: "lactic", ml, text: `Add about ${ml.toFixed(1)} ml more lactic acid (88%) in the mash` });
        else if (lac > 0) tweaks.push({ key: "lactic", ml: Math.max(ml, -lac), text: `Use about ${Math.min(-ml, lac).toFixed(1)} ml less lactic acid${-ml > lac ? ", and the mash may still come in low" : ""}` });
        else tweaks.push({ key: "lactic", ml: 0, text: `The mash came in ${Math.abs(d).toFixed(2)} low with no acid; less gypsum/calcium chloride or a little baking soda would raise it` });
      }
    }
  }
  const t = (prev.tasting || []).slice().sort((a, c) => (c.date || "").localeCompare(a.date || ""))[0] || null;
  return { id: prev.id, date: prev.date, version: prev.version, favorite: !!prev.favorite, misses, tweaks, tasting: t, notes: (prev.notes || []).slice(-3) };
}

/* ---------- brew-day countdown ---------- */
/* What's next on the clock: mash rest end, next boil addition, end of boil. Times in ms. */
const at = (date, hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ""); if (!m || !date) return null; const d = new Date(`${date}T00:00:00`); d.setHours(+m[1], +m[2], 0, 0); return d.getTime(); };
export function brewCues(b, now, restMin = 60) {
  const tl = b.timeline || [], cues = [];
  const last = types => [...tl].reverse().find(e => types.includes(e.type));
  const boilStart = b.boil?.started_at ? Date.parse(b.boil.started_at) : null;
  const ended = !!last(["flameout", "transfer_start", "transfer_end"]);
  if (!boilStart) {
    const mi = last(["mash_in"]);
    const moved = last(["vorlauf", "runnings", "sparge_start", "sparge_end", "heat_boil", "boil_start"]);
    const t0 = mi ? at(mi.date || b.date, mi.time) : null;
    if (t0 && !moved) {
      const len = b.recipe?.mash_steps?.[0]?.time_min || restMin;
      cues.push({ key: "mash-end", label: "Mash rest done", at: t0 + len * 60000 });
    }
  } else if (!ended) {
    const len = b.recipe?.boil_min || 60;
    for (const a of b.boil?.additions || []) {
      if (a.done_at) continue;
      const mins = a.time_min != null ? +a.time_min : a.stage ? 0 : null; if (mins == null) continue;
      cues.push({ key: `add:${a.name}:${mins}`, label: `Add ${a.amount != null ? a.amount + (a.unit || "") + " " : ""}${a.name}`, at: boilStart + Math.max(0, len - mins) * 60000 });
    }
    cues.push({ key: "boil-end", label: "Boil done — flameout", at: boilStart + len * 60000 });
  }
  cues.sort((a, c) => a.at - c.at);
  const active = cues.length > 0;
  const due = cues.filter(c => c.at <= now && c.at > now - 10 * 60000);
  const next = cues.find(c => c.at > now) || null;
  return { active, next, due, boilEndsAt: boilStart && !ended ? boilStart + (b.recipe?.boil_min || 60) * 60000 : null };
}
