/* Settings › Gravity readings: which unit each gravity box opens on, and the refractometer correction (with a one-sample calibration) */
import { GRAVITY_UNITS, gravityCfg, recalcReadings, wcfFrom } from "../../core/gravity.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { setCurrent } from "../../editing.js";
import { S } from "../../state.js";
import { ask, toast } from "../../ui.js";
import { $, esc, num } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

const unitSelect = (id, cur) => `<select id="${id}">${Object.entries(GRAVITY_UNITS).map(([k, n]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${n}${k === "brix" ? " (refractometer)" : k === "sg" ? " (hydrometer)" : ""}</option>`).join("")}</select>`;
/* brews holding Brix readings taken with a different correction than the current one */
const stale = wcf => Store.all().filter(b => recalcReadings(b, wcf));
function saveGravity(patch) {
  const bd = Config.get("brewday"); bd.gravity = { ...gravityCfg(bd), ...patch }; Config.save("brewday");
}
extend("settings.section", { id: "gravity", order: 35,
  render() {
    const g = gravityCfg(Config.get("brewday")), n = stale(g.refractometer_wcf).length;
    return `<details class="card" data-test="gravity-settings"><summary>${icon("gauge")}Gravity readings</summary>
      <p class="note">Each gravity box opens on the unit you read in. Brix and °P readings are converted to SG, and what you read is kept with it.</p>
      <div class="grid">
        <div class="f"><label>Brew-day readings</label>${unitSelect("gubrew", g.brewday_unit)}<div class="prev">runnings, pre-boil, OG</div></div>
        <div class="f"><label>After fermentation</label>${unitSelect("guafter", g.after_unit)}<div class="prev">final gravity</div></div>
        <div class="f"><label>Refractometer correction</label><div class="row"><input id="gwcf" inputmode="decimal" value="${esc(g.refractometer_wcf)}"></div><div class="prev">1.04 is typical; calibrate below</div></div>
      </div>
      <h3 class="h3">Calibrate <span class="note">read one wort sample (before fermentation) with both</span></h3>
      <div class="grid">
        <div class="f"><label>Refractometer</label><div class="row"><input id="gcbx" inputmode="decimal" placeholder="Brix"><span class="u">Brix</span></div></div>
        <div class="f"><label>Hydrometer</label><div class="row"><input id="gcsg" inputmode="decimal" placeholder="1.0__"><span class="u">SG</span></div></div>
      </div>
      <div class="btns"><button class="btn sm" id="gcal">Work out correction</button></div>
      <p class="note" id="gcalout" data-test="gcal-out"></p>
      ${n ? `<p class="note" data-test="grecalc-note">${n} brew${n > 1 ? "s have" : " has"} Brix readings taken with a different correction. <button class="btn sm" id="grecalc">Recalculate with ${esc(g.refractometer_wcf)}</button></p>` : ""}
    </details>`;
  },
  bind(m, redraw) {
    const again = () => redraw("Gravity readings");
    $("#gubrew").onchange = e => { saveGravity({ brewday_unit: e.target.value }); toast("Saved"); };
    $("#guafter").onchange = e => { saveGravity({ after_unit: e.target.value }); toast("Saved"); };
    $("#gwcf").onchange = e => { const v = num(e.target.value);
      if (!(v >= 0.9 && v <= 1.2)) { toast("The correction is usually between 1.00 and 1.10"); e.target.value = gravityCfg(Config.get("brewday")).refractometer_wcf; return; }
      saveGravity({ refractometer_wcf: v }); toast("Saved — new Brix readings use it"); again(); };
    $("#gcal").onclick = async () => {
      const f = wcfFrom(num($("#gcbx").value), num($("#gcsg").value));
      if (f == null) { $("#gcalout").textContent = "Those two readings don't give a sensible correction — check both and try again."; return; }
      $("#gcalout").textContent = `Your refractometer's correction is ${f}.`;
      if (await ask(`Use ${f} as your refractometer correction?`, { ok: "Use it" })) { saveGravity({ refractometer_wcf: f }); toast("Saved"); again(); }
    };
    if ($("#grecalc")) $("#grecalc").onclick = async () => {
      const wcf = gravityCfg(Config.get("brewday")).refractometer_wcf, list = stale(wcf);
      if (!await ask(`Recalculate the SG of Brix readings in ${list.length} brew${list.length > 1 ? "s" : ""} with correction ${wcf}? Their OG and efficiency will change slightly. Undo isn't available for this.`, { ok: "Recalculate" })) return;
      for (const b of list) { const u = recalcReadings(b, wcf); Store.saveLocal(u); if (S.cur?.id === u.id) setCurrent(Store.brew(u.id)); }
      toast(`Recalculated ${list.length} brew${list.length > 1 ? "s" : ""}`); again();
    };
  } });
