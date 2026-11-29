/* Insights: metrics across many brew days. Pure — takes brew objects, returns numbers. */
import { unitOf } from "./units.js";
import { B } from "./brewmath.js";
import { familyName } from "./history.js";
import { waterIons } from "./water.js";
import { houseEffOf, mashEffOf } from "./derive.js";

/* ---------- small stats ---------- */
const fin = v => v != null && v !== "" && Number.isFinite(+v);
export function stats(xs) {
  const v = xs.filter(fin).map(Number).sort((a, b) => a - b), n = v.length;
  if (!n) return { n: 0, mean: null, median: null, sd: null, min: null, max: null };
  const mean = v.reduce((a, b) => a + b, 0) / n, q = p => { const i = (n - 1) * p, lo = Math.floor(i); return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo); };
  return { n, mean, median: q(0.5), sd: n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null, min: v[0], max: v[n - 1], p25: q(0.25), p75: q(0.75) };
}
export function corr(pairs) {
  const p = pairs.filter(([x, y]) => fin(x) && fin(y)), n = p.length; if (n < 3) return null;
  const mx = p.reduce((a, [x]) => a + x, 0) / n, my = p.reduce((a, [, y]) => a + y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of p) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
const groupBy = (xs, f) => { const m = new Map(); for (const x of xs) { const k = f(x); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const yearOf = b => b.date ? +b.date.slice(0, 4) : null;

/* ---------- per-brew derived values ---------- */
export const mashEff = mashEffOf;
export const houseEff = houseEffOf;
export const grainLb = b => b.mash?.grain_lb ?? b.recipe?.grain_lb ?? (b.recipe?.fermentables?.length ? b.recipe.fermentables.filter(f => /grain|adjunct/i.test(f.type || "Grain")).reduce((a, f) => a + (+f.lb || 0), 0) || null : null);
export function attenuation(b) { const og = b.knockout?.og, fg = b.fermentation?.fg; return fin(og) && fin(fg) && og > fg ? B.atten(og, fg) : null; }
/* "~6", "<12", "6-8", "12 hours" → hours */
export function lagHours(s) {
  if (s == null) return null; if (fin(s)) return +s;
  const m = String(s).match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?/); if (!m) return null;
  return m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
}
/* "Wyeast 3711 – French Saison" → "Wyeast 3711"; "WLP001 California Ale" → "WLP001"; "US-05" → "US-05" */
export function strainName(y) {
  if (y?.lab && y?.product_id) return `${y.lab} ${y.product_id}`.replace(/^wyeast labs?/i, "Wyeast").replace(/^white labs\s+/i, "");
  const s = (y?.name || "").trim(); if (!s) return null;
  const m = s.match(/\b(wyeast|wy)\s*#?\s*(\d{4})/i) || s.match(/^()([1-3]\d{3})\b/); if (m) return "Wyeast " + m[2];
  if (/\b(safe?ale\s*)?us[- ]?0?5\b|safe?ale\s*0?5\b/i.test(s)) return "US-05";
  if (/\bs-?o?-?0?4\b|safe?ale\s*0?4\b/i.test(s)) return "S-04";
  const ec = s.match(/\b(?:ecy|east coast yeast)\s*0?(\d{1,2})/i); if (ec) return "ECY" + ec[1].padStart(2, "0");
  const mj = s.match(/\bm(\d{2})\b/i); if (mj && /mangrove|^m\d{2}/i.test(s)) return "Mangrove Jack M" + mj[1];
  const w = s.match(/\bwlp\s*-?\s*(\d{3,4})/i); if (w) return "WLP" + w[1];
  const f = s.match(/\b(us|s|t|k|w|be|wb)-?\s*(\d{2,4})\b/i); if (f && /fermentis|safale|saflager|safbrew|\b(us|s|t|k|w|be|wb)-\d/i.test(s)) return f[1].toUpperCase() + "-" + f[2];
  const i = s.match(/\b(imperial)\s+([a-z]\d{2})\b/i); if (i) return "Imperial " + i[2].toUpperCase();
  return s.split(/\s+[–-]\s+|\s*\(/)[0].slice(0, 40);
}
export const isRepitch = y => y?.source === "repitch";

/* time "HH:MM" → minutes; events after midnight roll over */
const mins = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
export function brewDayTimes(b) {
  const ev = (b.timeline || []).map(e => ({ type: e.type, t: mins(e.time) })).filter(x => x.t != null);
  if (ev.length < 2) return null;
  let add = 0; for (let i = 1; i < ev.length; i++) { if (ev[i].t + add < ev[i - 1].t - 120) add += 1440; ev[i].t += add; }
  /* a gap over 3 h ends the brew day (e.g. pitching the next morning) */
  const cut = ev.findIndex((x, i) => i && x.t - ev[i - 1].t > 180); if (cut > 0) ev.length = cut;
  if (ev.length < 2) return null;
  const first = (types, from = 0) => ev.find(x => types.includes(x.type) && x.t >= from)?.t ?? null;
  const total = ev.at(-1).t - ev[0].t;
  const mashIn = first(["mash_in"]), boil = first(["boil_start"], mashIn ?? 0);
  const sp0 = first(["sparge_start"]), sp1 = sp0 != null ? first(["sparge_end"], sp0) : null;
  const flame = first(["flameout"], boil ?? 0);
  return { total, mashToBoil: mashIn != null && boil != null ? boil - mashIn : null, sparge: sp0 != null && sp1 != null ? sp1 - sp0 : null,
    boil: boil != null && flame != null ? flame - boil : null, start: ev[0].t % 1440, events: ev.length };
}

/* ---------- filtering ---------- */
export function filterBrews(brews, { from, to, system, recipe } = {}, aliases = {}) {
  return brews.filter(b => b && b.status === "brewed" && b.date &&
    (!from || yearOf(b) >= +from) && (!to || yearOf(b) <= +to) &&
    (!system || (b.system || "manual") === system) &&
    (!recipe || familyName(b.name, aliases) === recipe));
}
export function recipeFamilies(brews, aliases = {}, min = 2) {
  const g = groupBy(brews.filter(b => b?.date), b => familyName(b.name, aliases));
  return [...g].filter(([, v]) => v.length >= min).map(([k, v]) => ({ name: k, n: v.length })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/* ---------- 1. hitting your numbers ---------- */
/* The thermal mass that would have landed this mash exactly on the rest temperature it reached, given the water temperature
   you heated to (strike_heated_f if recorded, else the calculated strike — your "strike actual" is the tun reading after it drops). */
export function learnedThermalMass(b) {
  const m = b.mash || {}, ratio = m.ratio_qt_lb, s = m.strike_heated_f ?? m.strike_calc_f, rest = m.rest_middle_f, g = m.grain_temp_f;
  if (![ratio, s, rest, g].every(fin) || rest - g < 20 || s <= rest) return null;
  const tm = ratio * (s - rest) / (rest - g);
  return tm > 0.05 && tm < 1 ? tm : null;   // ignore rows that can't be right (typos, step mashes)
}
export function numbers(brews, tmTable = [], binF = 10) {
  const rows = brews.map(b => {
    const m = b.mash || {};
    return { id: b.id, date: b.date, name: b.name, grain: m.grain_temp_f,
      restMiss: fin(m.rest_middle_f) && fin(m.rest_target_f) ? m.rest_middle_f - m.rest_target_f : null,
      cornerLag: fin(m.rest_middle_f) && fin(m.rest_corners_f) ? m.rest_middle_f - m.rest_corners_f : null,
      strikeMiss: fin(m.strike_actual_f) && fin(m.strike_calc_f) ? m.strike_actual_f - m.strike_calc_f : null,
      tm: learnedThermalMass(b), tmUsed: m.thermal_mass,
      preVol: fin(b.lauter?.preboil_actual?.gal) && fin(b.lauter?.preboil_expected?.gal) ? b.lauter.preboil_actual.gal - b.lauter.preboil_expected.gal : null,
      preSG: fin(b.lauter?.preboil_actual?.sg) && fin(b.lauter?.preboil_expected?.sg) ? (b.lauter.preboil_actual.sg - b.lauter.preboil_expected.sg) * 1000 : null,
      koVol: fin(b.knockout?.gal) && fin(b.knockout?.expected?.gal) ? b.knockout.gal - b.knockout.expected.gal : null,
      ogMiss: fin(b.knockout?.og) && fin(b.knockout?.expected?.og) ? (b.knockout.og - b.knockout.expected.og) * 1000 : null };
  });
  const s = k => stats(rows.map(r => r[k]));
  const within = (k, tol) => { const v = rows.map(r => r[k]).filter(fin); return v.length ? v.filter(x => Math.abs(x) <= tol).length / v.length : null; };
  const tmRows = rows.filter(r => r.tm != null && fin(r.grain));
  const bins = [...groupBy(tmRows, r => Math.floor(r.grain / binF) * binF)].sort((a, b) => a[0] - b[0])
    .map(([lo, v]) => { const st = stats(v.map(r => r.tm)); return { lo, hi: lo + binF, n: st.n, tm: st.median, sd: st.sd, current: tmTable.length ? B.thermalMassFor(lo + binF / 2, tmTable) : null }; });
  return { rows, restMiss: s("restMiss"), restWithin1: within("restMiss", 1), cornerLag: s("cornerLag"), strikeMiss: s("strikeMiss"),
    tm: stats(tmRows.map(r => r.tm)), tmBins: bins, suggestedTable: bins.filter(x => x.n >= 3).map(x => [x.lo + binF / 2, +x.tm.toFixed(3)]),
    preVol: s("preVol"), preSG: s("preSG"), koVol: s("koVol"), ogMiss: s("ogMiss"), ogWithin2: within("ogMiss", 2) };
}

/* ---------- 2. efficiency ---------- */
const byKey = (brews, keyFn, valFns) => [...groupBy(brews, keyFn)].map(([k, v]) => ({ key: k, n: v.length, ...Object.fromEntries(Object.entries(valFns).map(([n, f]) => [n, stats(v.map(f))])) }));
export function efficiency(brews) {
  const withEff = brews.filter(b => fin(mashEff(b)) || fin(houseEff(b)));
  const byYear = byKey(withEff, yearOf, { mash: mashEff, house: houseEff }).sort((a, b) => a.key - b.key);
  const bySystem = byKey(withEff, b => b.system || "manual", { mash: mashEff, house: houseEff }).sort((a, b) => b.n - a.n);
  const byGrain = byKey(withEff.filter(b => fin(grainLb(b))), b => Math.floor(grainLb(b) / 3) * 3, { mash: mashEff, house: houseEff }).sort((a, b) => a.key - b.key);
  const fr = withEff.filter(b => fin(b.lauter?.first_runnings_sg));
  return { n: withEff.length, mash: stats(withEff.map(mashEff)), house: stats(withEff.map(houseEff)), byYear, bySystem, byGrain,
    grainCorr: corr(withEff.map(b => [grainLb(b), mashEff(b)])),
    firstRunnings: { n: fr.length, corr: corr(fr.map(b => [b.lauter.first_runnings_sg, mashEff(b)])),
      byBin: byKey(fr, b => Math.floor((b.lauter.first_runnings_sg - 1) * 1000 / 10) * 10, { mash: mashEff }).sort((a, b) => a.key - b.key) },
    lastRunnings: stats(brews.map(b => fin(b.lauter?.last_runnings_sg) ? (b.lauter.last_runnings_sg - 1) * 1000 : null)) };
}

/* ---------- 3. water & pH ---------- */
export const SALT_KEYS = ["gypsum", "cacl2", "epsom", "baking_soda", "chalk"];
export function waterUse(brews, phCfg) {
  const w = brews.filter(b => b.water?.mash?.salts_g);
  const byYear = [...groupBy(w, yearOf)].sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ year: y, n: v.length,
    salts: Object.fromEntries(SALT_KEYS.map(k => [k, stats(v.map(b => b.water.mash.salts_g[k] || 0)).mean])),
    lactic: stats(v.map(b => b.water.mash.lactic_ml || 0)).mean,
    ratio: stats(v.map(b => ratioOf(b, phCfg))).median,
    ph: stats(v.map(b => b.mash?.ph)).median }));
  return { n: w.length, byYear, phMeasured: stats(brews.map(b => b.mash?.ph)), inBand: (() => { const v = brews.map(b => b.mash?.ph).filter(fin); return v.length ? v.filter(x => x >= 5.2 && x <= 5.6).length / v.length : null; })() };
}
export function ratioOf(b, phCfg) {
  const w = b.water; if (!w?.mash?.salts_g || !w.source_profile) return null;
  const vol = w.mash.volume_gal ?? b.mash?.strike_gal; if (!fin(vol)) return null;
  const ions = waterIons(w.source_profile, vol, w.mash.salts_g, phCfg);
  return ions.cl > 1 ? ions.so4 / ions.cl : null;
}

/* ---------- 4. brew-day timing ---------- */
export function timing(brews) {
  const rows = brews.map(b => ({ id: b.id, date: b.date, name: b.name, ...(brewDayTimes(b) || {}) })).filter(r => r.total != null && r.total > 60 && r.total < 20 * 60);
  return { n: rows.length, total: stats(rows.map(r => r.total)), mashToBoil: stats(rows.map(r => r.mashToBoil)), sparge: stats(rows.map(r => r.sparge)),
    boil: stats(rows.map(r => r.boil)), start: stats(rows.map(r => r.start)),
    byYear: [...groupBy(rows, r => +r.date.slice(0, 4))].sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ year: y, n: v.length, total: stats(v.map(r => r.total)).median })),
    longest: [...rows].sort((a, b) => b.total - a.total).slice(0, 5), shortest: [...rows].sort((a, b) => a.total - b.total).slice(0, 3) };
}

/* ---------- 5. yeast ---------- */
export function yeast(brews) {
  const rows = brews.filter(b => strainName(b.yeast)).map(b => ({ id: b.id, date: b.date, name: b.name, strain: strainName(b.yeast), repitch: isRepitch(b.yeast),
    lag: lagHours(b.yeast.lag_h), pitchF: fin(b.yeast.pitch_temp_f) ? +b.yeast.pitch_temp_f : null, att: attenuation(b), fermF: b.fermentation?.temp_f ?? null }));
  const strains = [...groupBy(rows, r => r.strain)].map(([s, v]) => ({ strain: s, n: v.length, repitched: v.filter(r => r.repitch).length,
    lag: stats(v.map(r => r.lag)), att: stats(v.map(r => r.att)), first: v.map(r => r.date).sort()[0], last: v.map(r => r.date).sort().at(-1) }))
    .sort((a, b) => b.n - a.n || a.strain.localeCompare(b.strain));
  const bands = unitOf("temperature") === "°C" ? ["≤18°C", "18–21°C", "21°C+"] : ["≤65°F", "66–70°F", "71°F+"];
  const band = t => t == null ? null : t <= 65 ? bands[0] : t <= 70 ? bands[1] : bands[2];
  const lagByPitch = bands.map(k => ({ key: k, ...stats(rows.filter(r => band(r.pitchF) === k).map(r => r.lag)) }));
  const lagBySource = [["Fresh pitch", false], ["Repitched slurry", true]].map(([k, rp]) => ({ key: k, ...stats(rows.filter(r => r.repitch === rp).map(r => r.lag)) }));
  /* repitch chains: each repitched brew links to the brew its yeast came from (yeast.from_brew) */
  const byId = new Map(rows.map(r => [r.id, r])), parent = new Map(), kids = new Map();
  for (const b of brews) { const from = b.yeast?.from_brew; if (from && byId.has(from) && byId.has(b.id)) { parent.set(b.id, from); if (!kids.has(from)) kids.set(from, []); kids.get(from).push(b.id); } }
  const chainFrom = id => { const out = [byId.get(id)]; let cur = id; for (;;) { const k = kids.get(cur); if (!k) break; cur = [...k].sort((a, c) => byId.get(a).date.localeCompare(byId.get(c).date))[0]; out.push(byId.get(cur)); } return out; };
  const chains = rows.filter(r => !parent.has(r.id) && kids.has(r.id)).map(r => chainFrom(r.id)).filter(c => c.length >= 2).sort((a, c) => c.length - a.length).slice(0, 8);
  return { n: rows.length, strains, lagByPitch, lagBySource, chains, lag: stats(rows.map(r => r.lag)), att: stats(rows.map(r => r.att)) };
}

/* ---------- 6. ingredients ---------- */
export function maltName(n) {
  const s = (n || "").trim();
  if (/mar+is\s*ot+er/i.test(s)) return "Maris Otter";
  const t = s.replace(/\s*\(.*?\)\s*/g, " ").replace(/,\s*$/, "").replace(/\s+/g, " ").trim();
  if (/crystal|caramel|cara|chocolate|black|roast|munich|vienna|wheat|rye|oat/i.test(t)) return t.replace(/,.*$/, "").trim();
  if (/^(pale malt|american pale|brewer'?s malt|2[- ]?row|us 2[- ]?row)/i.test(t)) return "Pale 2-Row";
  if (/^(best\s+)?pils(e|ne)?n?(er)?\b|^pilsner/i.test(t)) return "Pilsner";
  return t.replace(/,.*$/, "").trim();
}
const NOT_HOP = /whirlfloc|irish moss|nutrient|gypsum|salt|chloride|yeast|lactic|acid|sugar|honey|dextrose|lactose|coriander|orange|peel|spice|cinnamon|vanilla|cocoa|coffee|tablet|\btab\b|fining|clarity|campden|zinc|oak|chip|syrup|juice|puree|fruit|ginger|zest|pepper|salt/i;
export function hopName(n) { return (n || "").replace(/\s*\(.*?\)\s*/g, " ").replace(/\b(pellets?|leaf|whole|hops?|cryo|t-?90|t-?45)\b/gi, "").replace(/\s+/g, " ").trim(); }
const toG = (a, u) => !fin(a) ? null : /oz/i.test(u || "") ? a * 28.35 : /lb/i.test(u || "") ? a * 453.6 : /^g?$/i.test(u || "g") ? +a : null;
export function hopsOf(b) {
  const out = [];
  for (const x of b.boil?.additions || []) { const g = toG(x.amount, x.unit); if (g && !NOT_HOP.test(x.name)) out.push({ name: hopName(x.name), g }); }
  for (const h of b.recipe?.hops || []) if (h.use === "Dry Hop" && fin(h.g)) out.push({ name: hopName(h.name), g: +h.g });
  return out.filter(h => h.name);
}
export function ingredients(brews, top = 8) {
  const tally = (list, val) => { const tot = new Map(), yr = new Map();
    for (const [y, items] of list) for (const it of items) { tot.set(it.name, (tot.get(it.name) || 0) + val(it)); const k = it.name + "|" + y; yr.set(k, (yr.get(k) || 0) + val(it)); }
    const names = [...tot].sort((a, b) => b[1] - a[1]).slice(0, top).map(([n]) => n); return { names, tot, yr }; };
  const malts = tally(brews.filter(b => b.recipe?.fermentables?.length).map(b => [yearOf(b), b.recipe.fermentables.filter(f => fin(f.lb)).map(f => ({ name: maltName(f.name), lb: +f.lb }))]), it => it.lb);
  const hops = tally(brews.map(b => [yearOf(b), hopsOf(b)]), it => it.g);
  const years = [...new Set(brews.map(yearOf).filter(Boolean))].sort();
  const table = (t, unit) => ({ unit, years, rows: t.names.map(n => ({ name: n, total: t.tot.get(n), byYear: years.map(y => t.yr.get(n + "|" + y) || 0) })) });
  return { malts: table(malts, "lb"), hops: table(hops, "g"), maltBrews: brews.filter(b => b.recipe?.fermentables?.length).length, hopBrews: brews.filter(b => hopsOf(b).length).length };
}

/* ---------- 7. favorites ---------- */
export function favorites(brews, phCfg) {
  const fav = brews.filter(b => b.favorite), rest = brews.filter(b => !b.favorite);
  const m = [["Mash efficiency", "%", mashEff], ["Original gravity", "pts", b => fin(b.knockout?.og) ? (b.knockout.og - 1) * 1000 : null], ["Apparent attenuation", "%", attenuation],
    ["Mash rest", "°F", b => b.mash?.rest_middle_f], ["Mash pH", "", b => b.mash?.ph], ["Pitch temp", "°F", b => b.yeast?.pitch_temp_f], ["Ferm. temp", "°F", b => b.fermentation?.temp_f],
    ["Lag", "h", b => lagHours(b.yeast?.lag_h)], ["SO₄:Cl", "", b => ratioOf(b, phCfg)], ["Repitched yeast", "% of brews", b => b.yeast ? (isRepitch(b.yeast) ? 100 : 0) : null, "mean"]];
  return { nFav: fav.length, nRest: rest.length, rows: m.map(([label, unit, f, agg = "median"]) => ({ label, unit, agg, fav: stats(fav.map(f)), rest: stats(rest.map(f)) })) };
}

/* ---------- 8. rebrews ---------- */
export function rebrews(brews, aliases = {}) {
  return [...groupBy(brews, b => familyName(b.name, aliases))].filter(([, v]) => v.length >= 2)
    .map(([name, v]) => { v = [...v].sort((a, b) => a.date.localeCompare(b.date));
      return { name, n: v.length, first: v[0].date, last: v.at(-1).date, fav: v.filter(b => b.favorite).length,
        og: stats(v.map(b => fin(b.knockout?.og) ? (b.knockout.og - 1) * 1000 : null)), eff: stats(v.map(mashEff)), ph: stats(v.map(b => b.mash?.ph)), att: stats(v.map(attenuation)),
        brews: v.map(b => ({ id: b.id, date: b.date, version: b.version, fav: !!b.favorite, og: b.knockout?.og, fg: b.fermentation?.fg, eff: mashEff(b), ph: b.mash?.ph, rest: b.mash?.rest_middle_f, att: attenuation(b), yeast: strainName(b.yeast) })) }; })
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
