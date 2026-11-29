/* Units: what you see and type, imperial or metric, chosen per kind of measurement (Settings › Units).
   Brew files always keep one set of units (lb, g of hops, gal, °F, inches), so switching never changes your data:
   numbers are converted on the way to the screen and back on the way in. Pure, apart from where the choice comes from. */

export const UNIT_KINDS = {
  grain:       { label: "Grain and sugar", imperial: "lb",  metric: "kg",  stored: "lb" },
  hops:        { label: "Hops",            imperial: "oz",  metric: "g",   stored: "g" },
  volume:      { label: "Volumes",         imperial: "gal", metric: "L",   stored: "gal" },
  temperature: { label: "Temperatures",    imperial: "°F",  metric: "°C",  stored: "°F" },
  length:      { label: "Vessel sizes and depths", imperial: "in", metric: "cm", stored: "in" },
};
/* defaults keep the app looking as it always has: hops in grams, everything else imperial */
export const DEFAULT_UNITS = { grain: "imperial", hops: "metric", volume: "imperial", temperature: "imperial", length: "imperial" };

const LB_KG = 0.45359237, OZ_G = 28.349523125, GAL_L = 3.785411784, IN_CM = 2.54, QT_L = 0.946352946;
/* stored unit → the other system: multiply (temperature is handled on its own) */
const UNIT_FACTOR = { grain: LB_KG, hops: 1 / OZ_G, volume: GAL_L, length: IN_CM };
/* how many decimals each unit usually shows */
const UNIT_DP = { lb: 2, kg: 2, oz: 2, g: 0, gal: 2, L: 1, "°F": 0, "°C": 1, in: 1, cm: 1 };

let unitsSource = () => null;
/* where the current choice lives (the app passes its settings; tests can pass anything) */
export function setUnitsSource(fn) { unitsSource = typeof fn === "function" ? fn : () => null; }
export function unitsChoice() {
  const c = unitsSource() || {};
  return Object.fromEntries(Object.keys(UNIT_KINDS).map(k => [k, c[k] === "metric" || c[k] === "imperial" ? c[k] : DEFAULT_UNITS[k]]));
}
const unitSys = kind => unitsChoice()[kind];
const unitIsStored = kind => UNIT_KINDS[kind][unitSys(kind)] === UNIT_KINDS[kind].stored;

/* the unit shown for a kind: "gal" or "L" */
export const unitOf = kind => UNIT_KINDS[kind][unitSys(kind)];

/* stored value → shown value (a number, unrounded) */
export function toShown(kind, v) {
  if (v == null || v === "" || !Number.isFinite(+v)) return null;
  v = +v;
  if (unitIsStored(kind)) return v;
  if (kind === "temperature") return (v - 32) * 5 / 9;
  return v * UNIT_FACTOR[kind];
}
/* shown value → stored value */
export function fromShown(kind, v) {
  if (v == null || v === "" || !Number.isFinite(+v)) return null;
  v = +v;
  if (unitIsStored(kind)) return v;
  if (kind === "temperature") return v * 9 / 5 + 32;
  return v / UNIT_FACTOR[kind];
}
/* a difference (5 °F warmer, 0.5 gal short): no offset for temperature */
export function deltaShown(kind, d) {
  if (d == null || !Number.isFinite(+d)) return null;
  if (unitIsStored(kind)) return +d;
  return kind === "temperature" ? d * 5 / 9 : d * UNIT_FACTOR[kind];
}

const unitRound = (v, dp) => { const p = 10 ** dp; return Math.round(v * p) / p; };
/* the number as text in the shown unit, without the unit: "5.5" */
export function shownNum(kind, v, dp) {
  const s = toShown(kind, v); if (s == null) return "";
  return String(unitRound(s, dp ?? UNIT_DP[unitOf(kind)]));
}
/* the number with its unit: "5.5 gal", "21 L", "152°F", "66.7°C" */
export function qty(kind, v, dp) {
  const n = shownNum(kind, v, dp); if (n === "") return "–";
  const u = unitOf(kind);
  return u.startsWith("°") ? `${n}${u}` : `${n} ${u}`;
}
/* the same with fixed decimals, for tables and calculators: "5.50 gal" */
export function qtyFixed(kind, v, dp) {
  const s = toShown(kind, v); if (s == null) return "–";
  const d = dp ?? UNIT_DP[unitOf(kind)], u = unitOf(kind);
  return u.startsWith("°") ? `${s.toFixed(d)}${u}` : `${s.toFixed(d)} ${u}`;
}
/* a difference with its unit, no sign: "3°F", "1.7°C", "0.25 gal" */
export function deltaQty(kind, d, dp) {
  const s = deltaShown(kind, d); if (s == null) return "–";
  const u = unitOf(kind), n = unitRound(Math.abs(s), dp ?? Math.max(1, UNIT_DP[u]));
  return u.startsWith("°") ? `${n}${u}` : `${n} ${u}`;
}

/* compound units: water-to-grain ratio and grain absorption follow the volume and grain choices */
export function ratioUnit() { return `${unitSys("volume") === "metric" ? "L" : "qt"}/${unitOf("grain")}`; }
/* stored qt/lb → shown */
export function ratioShown(v) {
  if (v == null || !Number.isFinite(+v)) return null;
  const water = unitSys("volume") === "metric" ? QT_L : 1, grain = unitSys("grain") === "metric" ? LB_KG : 1;
  return +v * water / grain;
}
export function ratioStored(v) {
  if (v == null || !Number.isFinite(+v)) return null;
  const water = unitSys("volume") === "metric" ? QT_L : 1, grain = unitSys("grain") === "metric" ? LB_KG : 1;
  return +v * grain / water;
}
export function absorptionUnit() { return `${unitOf("volume")}/${unitOf("grain")}`; }
/* stored gal/lb → shown */
export function absorptionShown(v) {
  if (v == null || !Number.isFinite(+v)) return null;
  return +v * (toShown("volume", 1)) / (toShown("grain", 1));
}
export function absorptionStored(v) {
  if (v == null || !Number.isFinite(+v)) return null;
  return +v * (toShown("grain", 1)) / (toShown("volume", 1));
}

/* a field's unit label → its kind, so a form field converts by naming its stored unit */
export const KIND_OF_UNIT = { lb: "grain", gal: "volume", "°F": "temperature", in: "length", "hop g": "hops" };
/* an amount logged with its own unit (a boil addition: 60 g, 2 oz): shown in the hop unit when it's a hop */
export function hopAmount(amount, unit) {
  if (amount == null || amount === "") return { amount, unit };
  const u = String(unit || "").toLowerCase();
  const g = u === "g" ? +amount : u === "oz" ? +amount * OZ_G : null;
  if (g == null || !Number.isFinite(g)) return { amount, unit };
  return { amount: shownNum("hops", g), unit: unitOf("hops") };
}

/* a form field named by its stored unit ("gal", "°F", "lb", "in", "hop g", "qt/lb", "gal/lb"): how to show it and read it back.
   null for units that don't change (%, min, ppm, ml, g of salts) */
export function unitField(storedUnit) {
  const kind = KIND_OF_UNIT[storedUnit];
  if (kind) return { label: unitOf(kind), show: v => { const s = toShown(kind, v); return s == null ? null : unitRound(s, kind === "temperature" ? 1 : UNIT_DP[unitOf(kind)]); }, store: v => fromShown(kind, v) };
  if (storedUnit === "qt/lb") return { label: ratioUnit(), show: v => { const s = ratioShown(v); return s == null ? null : unitRound(s, 2); }, store: ratioStored };
  if (storedUnit === "gal/lb") return { label: absorptionUnit(), show: v => { const s = absorptionShown(v); return s == null ? null : unitRound(s, 3); }, store: absorptionStored };
  return null;
}
