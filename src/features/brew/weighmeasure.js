/* Weigh & measure card: everything to weigh and measure before the brew, in one place */
import { weighMeasure } from "../../core/brewplan.js";
import { Config } from "../../data/config.js";
import { S } from "../../state.js";
import { $, esc, lsGet, lsSet } from "../../util.js";
import { derive } from "../../core/derive.js";
import { processFor } from "../../brew.js";
import { hopAmount, qty } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

export const g1 = v => +(+v).toFixed(1);
export const amtText = x => `${x.amount != null ? `${g1(x.amount)}${esc(x.unit || "")} ` : ""}${esc(x.name)}`;
/* a hop amount in the hop unit (Settings › Units) */
export const hopText = x => amtText(x.hop ? { ...x, ...hopAmount(x.amount, x.unit) } : x);
export const hopTimeLabel = min => min > 0 ? `${min} min` : "Flameout";

/* ---------- Weigh & measure ---------- */
export function planData(b) {
  const c = b === S.cur ? S.calc : derive(b, [], { fullVolumeGal: processFor(b).fullVolumeGal });
  return weighMeasure(b, { strike: Config.roleVessel("strike"), sparge: Config.roleVessel("sparge") },
    { sparge: processFor(b).sparge, strike: { gal: c?.strike_gal ?? null, temp_f: c?.strike_f ?? null } });
}
export function weighMeasureHTML(b) {
  const w = planData(b);
  const salts = (lbl, x) => x.salts.length || x.lactic_ml ? `<div class="wm-g"><b>${lbl}</b> ${[...x.salts.map(s => `${g1(s.g)} g ${esc(s.label)}`), x.lactic_ml ? `${g1(x.lactic_ml)} ml lactic` : null].filter(Boolean).join(" · ")}</div>` : "";
  const water = (lbl, x) => x.gal ? `<div class="wm-g"><b>${lbl}</b> ${esc(qty("volume", x.gal))}${x.temp_f ? ` → ${esc(qty("temperature", x.temp_f, 1))}` : ""}${x.inches ? ` <span class="note">· ${esc(qty("length", x.inches))} in ${esc(x.vessel)}</span>` : ""}</div>` : "";
  const parts = [water("Strike", w.strike), water("Sparge", w.spargeWater), w.grain_lb ? `<div class="wm-g"><b>Grain</b> ${esc(qty("grain", w.grain_lb))}</div>` : "",
    salts("Mash salts", w.mash), salts("Sparge salts", w.sparge),
    w.hopGroups.length ? `<div class="wm-g"><b>Hops</b><ul class="wm-hops">${w.hopGroups.map(hg => `<li><span class="wm-t">${hopTimeLabel(hg.min)}</span> ${hg.items.map(hopText).join(" + ")}</li>`).join("")}</ul></div>` : "",
    w.dry.length ? `<div class="wm-g"><b>Dry hops</b> ${w.dry.map(x => hopText(x) + (x.days ? ` <span class="note">(${x.days} days)</span>` : "")).join(" · ")}</div>` : ""].filter(Boolean);
  return parts.length ? parts.join("") : `<p class="note">Nothing to weigh yet — add a recipe, water salts or volumes.</p>`;
}


extend("brew.card", { id: "weigh-measure", order: 10, stage: "plan", chip: "Weigh",
  render() { return `<details class="card" id="wmcard" data-test="weigh-measure" ${lsGet("wmOpen", true) ? "open" : ""}><summary>${icon("scale")}Weigh & measure</summary><div id="wm" class="wm"></div></details>`; },
  bind() { $("#wmcard").addEventListener("toggle", e => lsSet("wmOpen", e.target.open)); } });
extend("brew.refresh", { id: "weigh-measure", run() { const el = $("#wm"); if (el) el.innerHTML = weighMeasureHTML(S.cur); } });
