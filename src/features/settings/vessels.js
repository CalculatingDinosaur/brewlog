/* Settings › Vessels: sizes for volume ⇄ ruler depth, and which vessel is used for what */
import { V } from "../../core/volumes.js";
import { Config } from "../../data/config.js";
import { ask, toast } from "../../ui.js";
import { $, esc, num } from "../../util.js";
import { fromShown, qtyFixed, unitField, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";

const L = inch => inch == null || inch === "" ? "" : unitField("in").show(inch);
import { icon } from "../../icons.js";

extend("settings.section", { id: "vessels", order: 20,
  render() {
    const ves = Config.get("vessels");
    return `<details class="card" open><summary>${icon("vessel")}Vessels</summary>
      <p class="note">Inside radius (half the diameter) and usable depth. Offset = liquid hidden below where your ruler starts, e.g. under a false bottom.</p>
      <div id="vlist">${ves.vessels.map((v, i) => `<div class="vbox">
        <div class="btns" style="flex-wrap:nowrap"><input data-v="${i}|name" value="${esc(v.name)}" aria-label="Vessel name" style="flex:1;font-weight:600"><button class="btn sm" data-vdel="${i}" aria-label="Remove ${esc(v.name)}">✕</button></div>
        <div class="grid g3 mt">
          <div class="f"><label>Radius</label><div class="row"><input inputmode="decimal" data-v="${i}|radius_in" value="${esc(L(v.radius_in))}"><span class="u">${esc(unitOf("length"))}</span></div></div>
          <div class="f"><label>Depth</label><div class="row"><input inputmode="decimal" data-v="${i}|height_in" value="${esc(L(v.height_in))}" placeholder="–"><span class="u">${esc(unitOf("length"))}</span></div></div>
          <div class="f"><label>Offset</label><div class="row"><input inputmode="decimal" data-v="${i}|offset_in" value="${esc(L(v.offset_in ?? 0))}"><span class="u">${esc(unitOf("length"))}</span></div></div>
        </div>
        <div class="prev">${V.capacity(v) ? "holds " + esc(qtyFixed("volume", V.capacity(v), 1)) + " · " : ""}${v.radius_in ? `1 ${esc(unitOf("volume"))} ≈ ${esc(qtyFixed("length", V.inchesFor({ ...v, offset_in: 0 }, fromShown("volume", 1)), 2))}` : "enter the radius"}</div></div>`).join("")}</div>
      <button class="btn sm mt" id="vadd">${icon("plus")}Add vessel</button>
      <div class="grid mt">${[["strike", "Strike water heated in"], ["sparge", "Sparge water heated in"], ["kettle", "Boil kettle"]].map(([k, l]) => `<div class="f"><label>${l}</label><select data-role="${k}"><option value="">—</option>${ves.vessels.map(v => `<option value="${esc(v.id)}" ${ves.roles?.[k] === v.id ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select></div>`).join("")}</div>
    </details>`;
  },
  bind(m, redraw) {
    const ves = Config.get("vessels"), again = () => redraw("Vessels");
  m.querySelectorAll("[data-v]").forEach(el => el.onchange = () => { const [i, k] = el.dataset.v.split("|");
    ves.vessels[+i][k] = k === "name" ? el.value.trim() : num(el.value) == null ? null : unitField("in").store(num(el.value)); Config.save("vessels"); toast("Saved"); again(); });
  m.querySelectorAll("[data-vdel]").forEach(el => el.onclick = async () => { const v = ves.vessels[+el.dataset.vdel];
    if (!await ask(`Remove the vessel “${v.name}”?`, { ok: "Remove" })) return;
    const snap = structuredClone(ves); ves.vessels.splice(+el.dataset.vdel, 1); for (const k in ves.roles) if (ves.roles[k] === v.id) ves.roles[k] = null;
    Config.save("vessels"); again();
    toast(`Removed ${v.name}`, 4000, { label: "Undo", fn: () => { Config.data.vessels = snap; Config.save("vessels"); again(); } }); });
  $("#vadd").onclick = () => { ves.vessels.push({ id: "v" + Date.now().toString(36), name: "New vessel", radius_in: null, height_in: null, offset_in: 0 }); Config.save("vessels"); again(); };
  m.querySelectorAll("[data-role]").forEach(el => el.onchange = () => { ves.roles = ves.roles || {}; ves.roles[el.dataset.role] = el.value || null; Config.save("vessels"); toast("Saved"); });
  } });
