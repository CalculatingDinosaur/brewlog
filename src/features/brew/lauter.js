/* Lauter & sparge card */
import { mashEffOf } from "../../core/derive.js";
import { commit, field } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc, fmt } from "../../util.js";
import { setCalc, viewBrew } from "../../views/brew.js";
import { extend } from "../registry.js";
import { depthText } from "./mash.js";
import { plannedVolumes, processFor } from "../../brew.js";
import { unitField } from "../../core/units.js";
import { SPARGE_METHODS, spargeMethodOf } from "../../core/process.js";
import { icon } from "../../icons.js";

extend("brew.card", { id: "lauter", order: 60, stage: "day", chip: "Lauter",
  render({ b, open }) {
    const { sparge, profile } = processFor(b), sp = sparge !== "none";
    return `<details class="card" ${open ? "open" : ""}><summary>${icon("vessel")}${sp ? "Lauter & sparge" : "Pre-boil"}</summary>
    <div class="btns"><label class="note">Sparge <select id="spargemethod" data-test="sparge-method">${Object.entries(SPARGE_METHODS).map(([k, n]) => `<option value="${k}" ${k === sparge ? "selected" : ""}>${esc(n)}${!b.lauter?.sparge_method && k === sparge ? ` — ${esc(profile?.name || "default")}` : ""}</option>`).join("")}</select></label></div>
    <div class="grid mt">
      ${sp ? `${field("lauter.sparge_gal_heated", "Sparge water heated", { unit: "gal", calc: "spargein" })}
      ${field("lauter.sparge_temp_f", "Sparge temp", { unit: "°F" })}
      ${field("lauter.first_runnings_sg", "First runnings", { sg: true })}
      ${field("lauter.last_runnings_sg", sparge === "batch" ? "Last batch runnings" : "Runnings stopped at", { sg: true })}` : ""}
      ${field("lauter.preboil_expected.gal", "Expected pre-boil", { unit: "gal", calc: "preexpin", ph: unitField("gal").show(plannedVolumes(S.cur).pre) ?? "" })}
      ${field("lauter.preboil_actual.gal", "Actual into kettle", { unit: "gal", calc: "inches" })}
      ${field("lauter.preboil_actual.sg", "Pre-boil gravity", { sg: true, calc: "mash" })}
      ${field("lauter.topup_gal", "Water added", { unit: "gal" })}
    </div>
    <div id="kettlehelp" class="kettlehelp" data-test="kettlehelp"></div>
  </details>`;
  } });
/* changing the method for this one brew; picking the equipment's own method again clears the override */
extend("brew.opened", { id: "sparge-method", run() {
  const sel = $("#spargemethod"); if (!sel) return;
  sel.onchange = () => { const L = S.cur.lauter = S.cur.lauter || {}, eqMethod = spargeMethodOf({}, processFor(S.cur).profile);
    if (sel.value === eqMethod) delete L.sparge_method; else L.sparge_method = sel.value; commit(); viewBrew(); };
} });
extend("brew.refresh", { id: "lauter", run() {
  const b = S.cur, c = S.calc, pm = S.prev ? mashEffOf(S.prev) : null;
  setCalc("spargein", depthText(b.lauter?.sparge_gal_heated, "sparge"));
  setCalc("preexpin", depthText(b.lauter?.preboil_expected?.gal ?? plannedVolumes(b).pre, "kettle"));
  setCalc("inches", depthText(b.lauter?.preboil_actual?.gal, "kettle"));
  setCalc("mash", c.mash_eff ? `mash efficiency ${c.mash_eff}%${pm != null ? ` (prev ${fmt(pm, 1)}%)` : ""}` : "");
} });
