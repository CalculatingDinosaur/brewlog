/* Gravity readings: which unit each brew-day field is read in, converting to SG, and keeping what was actually read. Pure.
   A brew stores SG in its usual fields (all the math uses SG) and, for readings taken in Brix or °Plato, what was read in
   `brew.readings[<field path>] = { value, unit, wcf }`, so a later refractometer calibration can recalculate them. */
import { B } from "./brewmath.js";

export const GRAVITY_UNITS = { sg: "SG", plato: "°P", brix: "Brix" };
/* which setting decides each field's default unit: brew-day readings, readings after fermentation, or a recipe target (always SG) */
export const GRAVITY_FIELDS = {
  "lauter.first_runnings_sg": "brewday", "lauter.last_runnings_sg": "brewday", "lauter.preboil_actual.sg": "brewday",
  "knockout.og": "brewday", "knockout.expected.og": "target", "fermentation.fg": "after",
};
export const DEFAULT_GRAVITY = { brewday_unit: "sg", after_unit: "sg", refractometer_wcf: 1.04 };
export const gravityCfg = brewday => ({ ...DEFAULT_GRAVITY, ...(brewday?.gravity || {}) });

export function defaultUnit(path, cfg) {
  const stage = GRAVITY_FIELDS[path];
  return stage === "brewday" ? cfg.brewday_unit : stage === "after" ? cfg.after_unit : "sg";
}
/* a number read in `unit` → SG (4 decimals). Brix uses the refractometer correction; °Plato is a hydrometer scale and doesn't. */
export function toSG(value, unit, wcf = DEFAULT_GRAVITY.refractometer_wcf) {
  if (value == null || !Number.isFinite(value)) return null;
  const sg = unit === "brix" ? B.brixToSG(value, wcf || 1) : unit === "plato" ? B.platoToSG(value) : value;
  return Math.round(sg * 1e4) / 1e4;
}
/* what someone typed into a gravity box: an SG-looking number is SG whatever the picker says; anything else is read in the picker's unit,
   or in the field's default unit if the picker was left on SG */
export function readEntry(value, pickerUnit, fallbackUnit) {
  if (value == null) return { unit: "sg", value: null };
  if (value > 0.98 && value < 1.2) return { unit: "sg", value };
  const unit = pickerUnit !== "sg" ? pickerUnit : fallbackUnit !== "sg" ? fallbackUnit : "plato";
  return { unit, value };
}
/* brews whose Brix readings used a different correction: returns the updated copy, or null when nothing changes */
export function recalcReadings(brew, wcf) {
  const rs = brew?.readings; if (!rs) return null;
  let out = null;
  for (const [path, r] of Object.entries(rs)) {
    if (r?.unit !== "brix" || r.wcf === wcf || !(path in GRAVITY_FIELDS)) continue;
    out = out || structuredClone(brew);
    const sg = toSG(r.value, "brix", wcf), ks = path.split(".");
    let o = out; for (const k of ks.slice(0, -1)) o = o[k] = o[k] || {};
    o[ks.at(-1)] = sg; out.readings[path] = { ...r, wcf };
  }
  return out;
}
/* refractometer calibration: one wort sample read on both instruments → correction factor */
export function wcfFrom(brix, hydrometerSG) {
  if (!(brix > 0) || !(hydrometerSG > 1)) return null;
  const f = brix / B.sgToPlato(hydrometerSG);
  return f > 0.9 && f < 1.2 ? Math.round(f * 1000) / 1000 : null;
}
