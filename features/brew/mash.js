/* Mash card: temperatures, strike water, thermal mass, pH readings */
import { V } from "../../core/volumes.js";
import { Config } from "../../data/config.js";
import { commit, confirmRemove, field } from "../../editing.js";
import { S } from "../../state.js";
import { toast } from "../../ui.js";
import { $, esc, hhmm, num, setp } from "../../util.js";
import { setCalc } from "../../views/brew.js";
import { fromShown, qty, qtyFixed, ratioShown, ratioUnit, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* "≈ 7.8 in in HLT" for a volume in the vessel used for that role */
export function depthText(gal, role) { const v = Config.roleVessel(role); const i = V.inchesFor(v, gal); return i ? `≈ ${qty("length", i)} in ${esc(v.name)}` : ""; }
export function renderPH() {
  const rs = S.cur.mash.ph_readings;
  $("#phr").innerHTML = rs.length ? `<table>${rs.map((x, i) => `<tr><td>${esc(x.time)}</td><td>${esc(x.where)}</td><td class="num"><b>${Number.isFinite(+x.value) ? (+x.value).toFixed(2) : "–"}</b></td><td class="num">${x.sample_temp_f ? esc(qty("temperature", x.sample_temp_f)) : ""}</td><td><button class="btn sm" data-phdel="${i}" aria-label="Remove">✕</button></td></tr>`).join("")}</table>`
    : `<p class="note">${S.cur.mash.ph ? "Mash pH " + esc(S.cur.mash.ph) : "No readings yet."}${S.prev?.mash?.ph ? ` Last time: <b>${esc(S.prev.mash.ph)}</b>` : ""}</p>`;
  $("#phr").querySelectorAll("[data-phdel]").forEach(el => el.onclick = async () => { const x = rs[+el.dataset.phdel];
    if (await confirmRemove(`the ${x.where} pH reading (${x.value})`, () => rs.splice(+el.dataset.phdel, 1))) renderPH(); });
}
extend("brew.card", { id: "mash", order: 50, stage: "day", chip: "Mash",
  render({ open }) {
    return `<details class="card" ${open ? "open" : ""}><summary>${icon("flame")}Mash</summary>
    <div class="grid">
      ${field("mash.grain_lb", "Grain", { unit: "lb" })}
      ${field("mash.grain_temp_f", "Grain temp", { unit: "°F" })}
      ${field("mash.outside_temp_f", "Outside", { unit: "°F" })}
      ${field("mash.indoor_temp_f", "Indoors", { unit: "°F" })}
      ${field("mash.thermal_mass", "Thermal mass", { calc: "tm", ph: "auto" })}
      ${field("mash.ratio_qt_lb", "Ratio", { unit: "qt/lb" })}
      ${field("mash.rest_target_f", "Rest target", { unit: "°F" })}
      ${field("mash.strike_gal", "Strike water", { unit: "gal", calc: "strikegal" })}
      ${field("mash.infusion_target_f", "Infusion target", { unit: "°F", calc: "strike" })}
      ${field("mash.strike_actual_f", "Actual strike", { unit: "°F" })}
      ${field("mash.rest_middle_f", "Rest: middle", { unit: "°F" })}
      ${field("mash.rest_corners_f", "Rest: corners", { unit: "°F" })}
      ${field("mash.temp_30min_f", "30 min temp", { unit: "°F" })}
    </div>
    <h3 style="font-size:.9rem;margin:14px 0 6px">pH readings</h3>
    <div id="phr"></div>
    <div class="btns"><input id="phv" inputmode="decimal" placeholder="pH" style="width:90px"><input id="pht" inputmode="decimal" placeholder="sample ${esc(unitOf("temperature"))}" style="width:110px">
      <select id="phw" style="width:auto"><option>mash</option><option>30 min</option><option>first runnings</option><option>kettle</option><option>knockout</option></select>
      <button class="btn sm" id="phadd">Add</button></div>
  </details>`;
  },
  bind() {
    renderPH();
    $("#phadd").onclick = () => { const v = num($("#phv").value); if (v == null || v < 3 || v > 8) return toast("pH between 3 and 8");
      S.cur.mash.ph_readings.push({ time: hhmm(), value: v, sample_temp_f: fromShown("temperature", num($("#pht").value)), where: $("#phw").value });
      if ($("#phw").value === "30 min") S.cur.mash.ph_30min = v;
      if ($("#phw").value === "kettle") setp(S.cur, "lauter.preboil_actual.ph", v); if ($("#phw").value === "knockout") setp(S.cur, "knockout.ph", v);
      commit(); renderPH(); $("#phv").value = ""; };
  } });
extend("brew.refresh", { id: "mash", run() {
  const m = S.cur.mash, c = S.calc;
  setCalc("tm", c.tm_suggested ? `suggest ${c.tm_suggested.toFixed(2)} for ${esc(qty("temperature", m.grain_temp_f))} grain${c.tm_source === "learned" ? " (learned on this equipment)" : c.tm_source === "profile" ? " (this equipment's table)" : ""}` : "");
  setCalc("strikegal", [c.strike_gal ? `= ${esc(qty("volume", c.strike_gal))} at ${esc(+ratioShown(m.ratio_qt_lb)?.toFixed(2))} ${esc(ratioUnit())}` : "", depthText(m.strike_gal ?? c.strike_gal, "strike")].filter(Boolean).join(" · "));
  setCalc("strike", c.strike_f ? `strike calc ${esc(qtyFixed("temperature", c.strike_f, 1))}` : "");
} });
