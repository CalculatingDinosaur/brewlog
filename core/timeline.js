/* Timeline helpers. Pure. Events have a fixed `type` (see EVENT_TYPES) and a `label` you choose. */

/* "13:37" → "1:37 PM" for display; times are stored 24-hour */
import { qty, shownNum } from "./units.js";
export function clock12(t) {
  const m = /^(\d{2}):(\d{2})$/.exec(t || ""); if (!m) return t || "";
  const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/* What to show under an event: values recorded on the event win; a mash check with nothing recorded
   borrows the brew's mash readings (pH only for the last check). Nothing is shown when nothing was recorded. */
export function evDetails(e, b) {
  const d = e.details || {}, parts = [];
  if (e.type === "mash_check") {
    const own = d.temp_f != null || d.corners_f != null || d.ph != null;
    const last = b.timeline?.filter(x => x.type === "mash_check").at(-1) === e;
    const t = own ? d.temp_f : b.mash?.rest_middle_f, hi = d.temp_high_f, c = own ? d.corners_f : b.mash?.rest_corners_f;
    const ph = own ? d.ph : (last ? b.mash?.ph : null);
    if (t != null) parts.push(`${hi ? shownNum("temperature", t, 1) + "–" + qty("temperature", hi, 1) : qty("temperature", t, 1)}${c != null ? " middle" : ""}`);
    if (c != null) parts.push(`${qty("temperature", c, 1)} corners`);
    if (ph != null) parts.push(`pH ${(+ph).toFixed(2)}`);
  }
  if (d.runnings) parts.push(d.runnings.map(x => [x.gal != null ? qty("volume", x.gal) : null, x.sg != null ? "@ " + x.sg.toFixed(3) : null, x.ph != null ? "pH " + x.ph : null, x.time ? "(" + clock12(x.time) + ")" : null].filter(Boolean).join(" ")).join("; "));
  if (e.note) parts.push(e.note);
  return parts.join(" · ");
}

/* ---------- next step ---------- */
/* Brew-day steps happen in order: the next one is the step after the latest step you logged (0 if none).
   Steps match by type; "other" steps match by label. */
const stepKey = e => e.type === "other" ? "other:" + (e.label || "").trim().toLowerCase() : e.type;
export function nextStepIndex(steps, timeline) {
  /* Walk the log in order. Each event matches the first step of its kind at or after the current position, so two steps
     of the same type (e.g. "Infused mash" then "Mashed in") are each reached in turn; an event logged again matches
     its latest earlier step without moving backwards. */
  let pos = 0;
  for (const e of timeline || []) {
    const k = stepKey(e);
    let i = steps.findIndex((s, j) => j >= pos && stepKey(s) === k);
    if (i < 0) continue;
    pos = i + 1;
  }
  return pos;
}

/* What each step type means, for choosing a type in Settings */
export const EVENT_TYPE_NAMES = {
  heat_strike: "Heating strike water", strike_ready: "Strike water ready", mash_in: "Mash in", mash_check: "Mash temp / pH check", infusion: "Infusion",
  decoction: "Decoction", vorlauf: "Vorlauf", runnings: "Runnings", heat_sparge: "Heating sparge water", sparge_ready: "Sparge water ready",
  sparge_start: "Sparge start", sparge_end: "Sparge end", heat_boil: "Heating to a boil", boil_start: "Boil start", boil_pause: "Boil paused",
  hop_addition: "Hop addition", whirlpool_start: "Whirlpool start", whirlpool_end: "Whirlpool end", flameout: "Flameout", chill_start: "Chilling start",
  chill_end: "Chilling end", transfer_start: "Transfer start", transfer_end: "Transfer end", pitch: "Pitch yeast", clean_end: "Cleanup done", other: "Other",
};
