/* Upgrading brew files to the current format. Pure.
   Every file read from storage passes through upgradeBrew(), so older files keep working.
   Each step upgrades one version to the next; add a new step for each future format change. */

export const BREW_SCHEMA = "brewlog/brew@2";

/* Timeline event types: a fixed key for the app, plus a label you can word however you like */
export const EVENT_TYPES = ["heat_strike", "strike_ready", "mash_in", "mash_check", "infusion", "decoction", "vorlauf", "runnings", "heat_sparge",
  "sparge_ready", "sparge_start", "sparge_end", "heat_boil", "boil_start", "boil_pause", "hop_addition", "whirlpool_start", "whirlpool_end",
  "flameout", "chill_start", "chill_end", "transfer_start", "transfer_end", "pitch", "clean_end", "other"];

/* Best guess at an event's type from older free-text labels (used only when upgrading) */
const EVENT_RULES = [
  [/decoction/i, "decoction"], [/^infusion\b|added .*water .*(mash|temp)/i, "infusion"],
  [/(warming|heating) (strike|mash) water/i, "heat_strike"], [/strike water ready/i, "strike_ready"],
  [/mash(ed)? in|infused mash/i, "mash_in"], [/temp(erature)?\b.*\bph\b|\bph\b.*test/i, "mash_check"],
  [/warming sparge water/i, "heat_sparge"], [/sparge water at temp/i, "sparge_ready"],
  [/vorlauf/i, "vorlauf"], [/(first|second)? ?runnings/i, "runnings"],
  [/finished sparg/i, "sparge_end"], [/(started|paused) sparg/i, "sparge_start"],
  [/(heating wort|bringing wort to boil)/i, "heat_boil"],
  [/turned off boil|paused boil|boil .*stopped/i, "boil_pause"], [/boil (re)?start|started boil|initial boil/i, "boil_start"],
  [/(\d+\s*min(ute)?s?\b.*addition|added .*hop)/i, "hop_addition"],
  [/whirlpool (started|start)/i, "whirlpool_start"], [/whirlpool (finished|continued)|turned off chiller/i, "whirlpool_end"],
  [/flame ?out/i, "flameout"], [/chill(ing|er)? (started|turned on|restarted)/i, "chill_start"],
  [/(started racking|started transfer)/i, "transfer_start"], [/finished transfer/i, "transfer_end"],
  [/pitched yeast/i, "pitch"], [/finished clean/i, "clean_end"],
];
export function eventType(label) {
  for (const [re, t] of EVENT_RULES) if (re.test(label || "")) return t;
  return "other";
}

/* "1:37PM" / "13:37" → "13:37"; anything else → null */
export function time24(s) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*([ap]\.?m\.?)?\s*$/i.exec(s || ""); if (!m) return null;
  let h = +m[1]; const ap = (m[3] || "").toLowerCase()[0];
  if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0;
  return h < 24 && +m[2] < 60 ? `${String(h).padStart(2, "0")}:${m[2]}` : null;
}
const toNum = v => v == null || v === "" ? null : Number.isFinite(+v) ? +v : null;
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/* "~6", "<12", "6-8", "12 hours" → hours */
export function hoursFrom(s) {
  if (s == null || s === "") return null; if (Number.isFinite(+s)) return +s;
  const m = String(s).match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?/); if (!m) return null;
  return m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
}

function v1to2(b) {
  const o = structuredClone(b), log = o.log || {};
  /* batch number and favorite are properties of the brew itself */
  o.batch = log.batch ?? o.batch ?? null;
  o.favorite = !!(log.favorite ?? o.favorite);
  if (log.gallons != null && o.knockout?.gal == null) o.knockout = { ...(o.knockout || {}), gal: log.gallons };
  if (o.knockout?.expected) delete o.knockout.expected.volumes;   // worked out live from the equipment
  delete o.log;
  /* dates: a month-only date is the 1st of that month, marked as month precision */
  if (!o.date && o.date_approx) { const [y, m] = String(o.date_approx).split("-"); o.date = `${y}-${(m || "01").padStart(2, "0")}-01`; o.date_precision = m ? "month" : "year"; }
  delete o.date_approx;
  if (!["planned", "brewing", "brewed"].includes(o.status)) o.status = "planned";
  /* efficiency: only what was recorded; calculated values are worked out live */
  const e = o.efficiency || {};
  o.efficiency = Object.fromEntries(Object.entries({ mash_pct: toNum(e.mash_pct ?? e.mash_pct_noted), brewhouse_pct: toNum(e.brewhouse_pct ?? e.brewhouse_pct_beersmith) }).filter(([, v]) => v != null));
  if (o.fermentation) {
    delete o.fermentation.abv_pct; delete o.fermentation.apparent_attenuation_pct;
    for (const ev of o.fermentation.events || []) if (!["dry_hop", "rack", "gravity", "temp", "package", "cold_crash", "addition", "note"].includes(ev.type)) { ev.note = [ev.type, ev.note].filter(Boolean).join(": "); ev.type = "note"; }
  }
  /* water: keep what was added and measured; ions are worked out live */
  if (o.water) {
    const w = o.water;
    if (w.calc?.dilution_pct != null && w.dilution_pct == null) w.dilution_pct = w.calc.dilution_pct;
    delete w.calc;
    for (const part of ["mash", "sparge"]) if (w[part]) delete w[part].as_noted;
    if (w.source_profile) { const p = w.source_profile; if (p.profile && !p.name) p.name = p.profile; delete p.profile; for (const k of Object.keys(p)) if (!["ca", "mg", "na", "cl", "so4", "alkalinity_caco3", "ra", "ph", "name"].includes(k)) delete p[k]; }
  }
  /* mash: separate note fields become one note */
  if (o.mash) { delete o.mash.thermal_mass_suggested; delete o.mash.strike_gal_calc;
    const notes = [o.mash.note, o.mash.strike_note, o.mash.rest_note, o.mash.ph_note].filter(Boolean);
    delete o.mash.strike_note; delete o.mash.rest_note; delete o.mash.ph_note;
    if (notes.length) o.mash.note = notes.join(" · ");
  }
  /* yeast: structured source and numeric lag */
  if (o.yeast) {
    const y = o.yeast, text = y.source || "";
    if (!y.name && y.line) y.name = y.line;
    const lag = hoursFrom(y.lag_h);
    if (y.lag_h != null && lag == null) y.note = [y.note, `lag: ${y.lag_h}`].filter(Boolean).join(" · ");
    y.lag_h = lag;
    y.source = /slurry|repitch|re-pitch|harvest|cake/i.test(text) ? "repitch" : y.no_starter === false ? "starter" : y.no_starter === true ? "fresh" : (["fresh", "starter", "repitch"].includes(text) ? text : null);
    if (text && !["fresh", "starter", "repitch"].includes(text)) y.source_note = y.source_note || text;
    if (y.recipe && !y.lab) { y.lab = y.recipe.lab ?? null; y.product_id = y.recipe.product_id ?? null; }
    delete y.line; delete y.no_starter; delete y.recipe;
    for (const k of ["pitch_temp_f", "pitch_rate", "cell_count_per_ml", "cells_needed", "viability_pct", "generation"]) if (k in y) y[k] = toNum(y[k]);
    if (y.pitch_rate > 1000) y.pitch_rate = y.pitch_rate / 1e6;   // cells/ml/°P → million cells/ml/°P
    delete y.cells_needed; delete y.starter_ml_needed;            // worked out live
  }
  /* recipe: drop import bookkeeping; an unreliable grain bill is flagged generically */
  if (o.recipe) {
    const r = o.recipe, chk = r.screenshot_check;
    if (chk && ["mismatch", "incomplete", "reused"].includes(chk.status)) { r.approximate = true; r.note = r.note || "Grain bill may not match what was brewed"; }
    if (r.title && !r.name) r.name = r.title;
    delete r.screenshot_check; delete r.source; delete r.software; delete r.title;
  }
  /* timeline: fixed types plus your label */
  o.timeline = (o.timeline || []).map(t => clean({
    type: t.type && EVENT_TYPES.includes(t.type) ? t.type : eventType(t.label ?? t.event),
    label: (t.label ?? t.event ?? "").trim() || "Event",
    time: time24(t.time), date: t.date ?? undefined, day_offset: t.day_offset ?? undefined,
    details: t.details ?? undefined, note: t.note ?? undefined }));
  /* where the brew came from: generic, no file names or source text */
  const p = o.provenance || {};
  if (!o.source) o.source = clean({ kind: p.created_in === "BrewLog app" ? "app" : p.beerxml && !p.doc && !p.xls && !p.txt ? "beerxml" : "import",
    imported_at: p.migrated_at ?? p.created_at ?? null, beerxml_name: p.beerxml ?? null });
  delete o.provenance; delete o.raw;
  o.notes = (o.notes || []).filter(n => typeof n === "string" && n.trim());
  /* batch_scale ("full", "1-gallon") is replaced by the batch size itself */
  if (o.batch_scale === "1-gallon" && o.knockout?.gal == null && !o.recipe?.batch_size_gal) o.recipe = { ...(o.recipe || {}), batch_size_gal: 1 };
  delete o.batch_scale;
  /* empty sections are left out rather than stored as null */
  if (o.water) for (const k of ["mash", "sparge", "source_profile"]) if (o.water[k] == null) delete o.water[k];
  /* "2.00 g" → 2 and "g" */
  for (const m of o.recipe?.miscs || []) splitAmount(m);
  /* times are 24-hour HH:MM */
  for (const t of o.timeline) for (const r of t.details?.runnings || []) if (r.time != null) r.time = time24(r.time);
  o.schema = BREW_SCHEMA;
  return o;
}

const STEPS = { "brewlog/brew@1": v1to2, "brewlog/brewday@1": v1to2 };   // brewday@1 was the first name of the v1 format
/* Bring any known older brew up to date. Files already current are returned unchanged. */
export function upgradeBrew(b) {
  if (!b || typeof b !== "object") return null;
  let cur = b, guard = 0;
  while (cur.schema !== BREW_SCHEMA) {
    const step = STEPS[cur.schema || "brewlog/brew@1"];
    if (!step || ++guard > 10) throw new Error(`Unknown brew format: ${cur.schema}`);
    cur = step(cur);
  }
  return tidyV2(cur);
}
/* "2.00 g" → amount 2 and unit "g" */
export function splitAmount(m) {
  if (typeof m.amount !== "string") return m;
  const x = m.amount.match(/^\s*([\d.]+)\s*(.*)$/); m.amount = x ? +x[1] : null; m.unit = m.unit || (x?.[2]?.trim() || null); return m;
}
/* Repairs for brew@2 files written by early builds of this version, before files were checked on read.
   Each fix is narrow and only removes or renames something the app itself used to write. */
function tidyV2(b) {
  const sp = b.water?.source_profile, r = b.recipe;
  const textAmounts = (r?.miscs || []).some(m => typeof m.amount === "string");
  if (!(sp && "profile" in sp) && !(r && ("source" in r || r.style === null)) && !textAmounts) return b;
  b = structuredClone(b);
  for (const m of b.recipe?.miscs || []) splitAmount(m);       // BeerXML imports saved "6.00 g" as text
  if (b.water?.source_profile && "profile" in b.water.source_profile) {
    const p = b.water.source_profile; if (!p.name && typeof p.profile === "string") p.name = p.profile; delete p.profile;
  }
  if (b.recipe) { delete b.recipe.source; if (b.recipe.style === null) b.recipe.style = {}; }
  return b;
}

/* ---------- settings files ---------- */
const DEFAULT_MATCH = { hoppy: "ipa|pale ale|apa|bitter|pilsner|pilsener|kolsch|kölsch", juicy: "hazy|neipa|new england|juicy", balanced: "",
  malty: "brown|amber|marzen|märzen|oktoberfest|dunkel|bock|scotch|shilling|stout|porter|mild|wee heavy|barleywine", soft: "bohemian|czech" };
/* Brew-day steps were plain labels; now each has a type the app understands and a label you choose */
export function upgradeConfig(name, c) {
  if (!c || typeof c !== "object") return c;
  if (name === "brewday" && Array.isArray(c.events) && c.events.some(e => typeof e === "string")) {
    c = { ...c, schema: "brewlog/brewday-defaults@2", events: c.events.map(e => typeof e === "string" ? { type: eventType(e), label: e } : e) };
  }
  /* style matching used to accept patterns; it is plain words now, so a pattern is replaced by the built-in words for that style */
  if (name === "water-guide" && Array.isArray(c.profiles) && c.profiles.some(p => /[()?*+[\]\\{}^$]/.test(p?.match || ""))) {
    c = { ...c, profiles: c.profiles.map(p => /[()?*+[\]\\{}^$]/.test(p?.match || "") ? { ...p, match: DEFAULT_MATCH[p.id] ?? "" } : p) };
  }
  return c;
}
