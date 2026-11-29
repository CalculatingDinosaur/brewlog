/* Settings › Brew-day defaults: ratios and temperatures for new brews, thermal mass, standard additions, brew-day steps */
import { DEFAULT_SUGARS } from "../../core/kettle.js";
import { isAutomated, stepsFor } from "../../core/process.js";
import { yeastCountDefaults } from "../../core/yeastcount.js";
import { EVENT_TYPE_NAMES } from "../../core/timeline.js";
import { Config } from "../../data/config.js";
import { ask, toast } from "../../ui.js";
import { $, esc, num } from "../../util.js";
import { cfgInput } from "../../views/settings.js";
import { unitField, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* whose steps the editor shows: "" = the default list, or an equipment profile's own list */
let stepsOwner = "";
function stepsTarget() {
  const bd = Config.get("brewday"), p = stepsOwner && Config.get("equipment").systems.find(s => s.id === stepsOwner);
  if (!p) { stepsOwner = ""; return { own: true, list: bd.events = bd.events || [], file: "brewday" }; }
  return { own: !!p.events?.length, list: p.events || [], file: "equipment", name: p.name, automated: isAutomated(p) };
}
const sugars = bd => structuredClone(bd.sugars?.length ? bd.sugars : DEFAULT_SUGARS);
extend("settings.section", { id: "brewday", order: 30,
  render() {
    const bd = Config.get("brewday"), yc = yeastCountDefaults(bd), st = stepsTarget();
    return `<details class="card"><summary>${icon("steps")}Brew-day defaults</summary>
      <div class="grid">
        ${cfgInput("brewday", "ratio_qt_lb", "Mash ratio", { unit: "qt/lb" })}
        ${cfgInput("brewday", "sparge_temp_f", "Sparge temp", { unit: "°F" })}
        ${cfgInput("brewday", "sparge_gal", "Sparge water", { unit: "gal" })}
        ${cfgInput("brewday", "pitch_rate_m_per_ml_p", "Pitch rate", { unit: "M/ml/°P" })}
      </div>
      <h3 class="h3">Thermal mass by grain temperature</h3>
      <div id="tmt">${(bd.thermal_mass_by_grain_temp_f || []).map(([f, tm], i) => `<div class="btns" style="margin-bottom:6px"><div class="row" style="width:120px"><input inputmode="decimal" data-tm="${i}|0" value="${esc(unitField("°F").show(f) ?? "")}"><span class="u">${esc(unitOf("temperature"))}</span></div><div class="row" style="width:120px"><input inputmode="decimal" data-tm="${i}|1" value="${esc(tm)}"><span class="u">TM</span></div><button class="btn sm" data-tmdel="${i}" aria-label="Remove">✕</button></div>`).join("") || `<p class="note">No table — strike temp uses the thermal mass you type in.</p>`}</div>
      <button class="btn sm" id="tmadd">${icon("plus")}Row</button>
      <h3 class="h3">Standard additions <span class="note">added to every new brew, one per line, e.g. “2 g Yeast Nutrient @ 10”</span></h3>
      <textarea id="stdadds" rows="3">${esc((bd.standard_additions || []).map(a => `${a.amount != null ? a.amount + " " + (a.unit || "") + " " : ""}${a.name} @ ${a.time_min}`).join("\n"))}</textarea>
      <h3 class="h3">Brew page card order</h3>
      <select id="cardorder" data-test="card-order"><option value="stage" ${(bd.card_order || "stage") === "stage" ? "selected" : ""}>Follow the brew's stage — what's next moves up</option>
        <option value="fixed" ${bd.card_order === "fixed" ? "selected" : ""}>Fixed brew-day order — nothing moves</option></select>
      <p class="note">Either way, the card for the next step opens and its chip is highlighted.</p>
      <h3 class="h3">Yeast counts <span class="note">your usual starter dilution and hemocytometer factor</span></h3>
      <div class="grid">
        <div class="f"><label>Dilution</label><div class="row"><span class="u">1 :</span><input inputmode="numeric" id="ycdil" value="${esc(yc.dilution)}"></div></div>
        <div class="f"><label>Slide factor</label><div class="row"><input inputmode="numeric" id="ycfac" value="${esc(yc.factor)}"></div><div class="prev">10,000 for the standard center grid</div></div>
      </div>
      <h3 class="h3">Sugars for gravity corrections <span class="note">shown when a boil is heading low; strength in points per lb per gallon</span></h3>
      <div class="sugars" data-test="sugars">${sugars(bd).map((s, i) => `<label class="chk"><input type="checkbox" data-sugshow="${i}" ${s.show ? "checked" : ""}> ${esc(s.name)}</label>
        <div class="row"><input inputmode="decimal" data-sugppg="${i}" value="${esc(s.ppg)}" aria-label="${esc(s.name)} strength"><span class="u">ppg</span></div>`).join("")}</div>
      <h3 class="h3">Brew-day steps <span class="note">in order; the type tells the app what the step means, the label is yours</span></h3>
      <div class="btns"><label class="note">Steps for <select id="stepsfor" data-test="steps-for"><option value="">All equipment (default)</option>${Config.get("equipment").systems.map(s => `<option value="${esc(s.id)}" ${s.id === stepsOwner ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label></div>
      ${st.own ? "" : `<p class="note mt" data-test="steps-shared">${esc(st.name)} uses ${st.automated ? "the short list for automated systems" : "the default list"}. <button class="btn sm" id="stepsown">Give it its own list</button></p>`}
      ${st.own ? `<div id="steps" data-test="steps">${st.list.map((e, i) => `<div class="step">
        <input data-steplabel="${i}" value="${esc(e.label)}" aria-label="Step label">
        <select data-steptype="${i}" aria-label="Step type">${Object.entries(EVENT_TYPE_NAMES).map(([k, n]) => `<option value="${k}" ${e.type === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
        <button class="btn sm" data-stepup="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button class="btn sm" data-stepdel="${i}" aria-label="Remove">✕</button></div>`).join("")}</div>
      <div class="btns"><button class="btn sm" id="stepadd">${icon("plus")}Step</button>${stepsOwner ? `<button class="btn sm" id="stepsdefault">Use the shared list again</button>` : ""}</div>` : ""}
    </details>`;
  },
  bind(m, redraw) {
    const bd = Config.get("brewday"), again = () => redraw("Brew-day");
  m.querySelectorAll("[data-tm]").forEach(el => el.onchange = () => { const [i, j] = el.dataset.tm.split("|"); bd.thermal_mass_by_grain_temp_f[+i][+j] = +j === 0 ? unitField("°F").store(num(el.value)) : num(el.value);
    bd.thermal_mass_by_grain_temp_f.sort((a, b) => a[0] - b[0]); Config.save("brewday"); toast("Saved"); });
  m.querySelectorAll("[data-tmdel]").forEach(el => el.onclick = async () => { if (!await ask("Remove this thermal mass row?", { ok: "Remove" })) return;
    bd.thermal_mass_by_grain_temp_f.splice(+el.dataset.tmdel, 1); Config.save("brewday"); again(); });
  $("#tmadd").onclick = () => { bd.thermal_mass_by_grain_temp_f = bd.thermal_mass_by_grain_temp_f || []; bd.thermal_mass_by_grain_temp_f.push([70, 0.3]); Config.save("brewday"); again(); };
  $("#stdadds").onchange = e => { bd.standard_additions = e.target.value.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
      const mm = l.match(/^(?:([\d.]+)\s*(g|oz|ml|tsp|tbsp|tabs?|tablets?)?\s+)?(.+?)\s*@\s*(\d+)/i);
      return mm ? { amount: mm[1] ? +mm[1] : null, unit: mm[1] ? (mm[2] || "g") : null, name: mm[3].trim(), time_min: +mm[4] } : { amount: null, unit: null, name: l, time_min: null }; });
    Config.save("brewday"); toast("Saved"); };
  m.querySelectorAll("[data-sugshow]").forEach(el => el.onchange = () => { bd.sugars = sugars(bd); bd.sugars[+el.dataset.sugshow].show = el.checked; Config.save("brewday"); toast("Saved"); });
  m.querySelectorAll("[data-sugppg]").forEach(el => el.onchange = () => { const v = num(el.value); if (!(v > 0 && v < 60)) { toast("Usually between 30 and 46"); return; }
    bd.sugars = sugars(bd); bd.sugars[+el.dataset.sugppg].ppg = v; Config.save("brewday"); toast("Saved"); });
  $("#cardorder").onchange = e => { bd.card_order = e.target.value; Config.save("brewday"); toast("Saved"); };
  const ycSave = (k, el) => { const v = num(el.value); if (!(v >= 1)) { toast("Use a whole number like 100"); return; } bd.yeast_count = { ...yeastCountDefaults(bd), [k]: v }; Config.save("brewday"); toast("Saved"); };
  $("#ycdil").onchange = e => ycSave("dilution", e.target); $("#ycfac").onchange = e => ycSave("factor", e.target);
  const st = stepsTarget(), steps = st.list, save = () => Config.save(st.file);
  $("#stepsfor").onchange = e => { stepsOwner = e.target.value; again(); };
  if ($("#stepsown")) $("#stepsown").onclick = () => { const p = Config.get("equipment").systems.find(s => s.id === stepsOwner); p.events = structuredClone(stepsFor(p, bd.events || [])); Config.save("equipment"); again(); };
  if ($("#stepsdefault")) $("#stepsdefault").onclick = async () => { if (!await ask("Go back to the shared list of steps for this equipment? Its own list is removed.", { ok: "Use shared list" })) return;
    delete Config.get("equipment").systems.find(s => s.id === stepsOwner).events; Config.save("equipment"); again(); };
  m.querySelectorAll("[data-steplabel]").forEach(el => el.onchange = () => { const v = el.value.trim(); if (!v) return; steps[+el.dataset.steplabel].label = v; save(); toast("Saved"); });
  m.querySelectorAll("[data-steptype]").forEach(el => el.onchange = () => { steps[+el.dataset.steptype].type = el.value; save(); toast("Saved"); });
  m.querySelectorAll("[data-stepup]").forEach(el => el.onclick = () => { const i = +el.dataset.stepup; [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; save(); again(); });
  m.querySelectorAll("[data-stepdel]").forEach(el => el.onclick = async () => { const i = +el.dataset.stepdel;
    if (await ask(`Remove the step “${steps[i].label}”? Brews that already logged it keep it.`, { ok: "Remove" })) { steps.splice(i, 1); save(); again(); } });
  if ($("#stepadd")) $("#stepadd").onclick = () => { steps.push({ type: "other", label: "New step" }); save(); again(); };
  } });
