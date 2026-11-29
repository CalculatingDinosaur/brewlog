/* Yeast card: strain, where it came from, pitch rate and temperature */
import { yeastCodeStale } from "../../core/recipe.js";
import { fmtCells, yeastCountDefaults } from "../../core/yeastcount.js";
import { Config } from "../../data/config.js";
import { esc } from "../../util.js";
import { commit, field } from "../../editing.js";
import { setCalc } from "../../views/brew.js";
import { S } from "../../state.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("brew.card", { id: "yeast", order: 90, stage: "day", chip: "Yeast",
  render({ b }) {
    const yc = yeastCountDefaults(Config.get("brewday"));
    return `<details class="card"><summary>${icon("yeast")}Yeast</summary>
    <div class="grid">
      ${field("yeast.name", "Strain", { text: true, wide: true, ph: "e.g. Wyeast 3711" })}
      <div class="f"><label>Source</label><select data-sel="yeast.source">${[["", "–"], ["fresh", "Fresh pack"], ["starter", "Starter"], ["repitch", "Repitched"]].map(([v, l]) => `<option value="${v}" ${(b.yeast.source || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      ${field("yeast.generation", "Generation", {})}
      ${field("yeast.source_note", "Where it came from", { text: true, wide: true, ph: "e.g. slurry from last month's pale ale" })}
      ${field("yeast.pitch_rate", "Pitch rate", { unit: "M/ml/°P", calc: "cells" })}
      ${field("yeast.count.cells", "Cells counted", { ph: "hemocytometer", calc: "density" })}
      ${field("yeast.count.dilution", "Dilution 1 :", { ph: esc(yc.dilution) })}
      ${field("yeast.count.factor", "Slide factor", { ph: esc(yc.factor) })}
      ${field("yeast.count.viability_pct", "Viability", { unit: "%", ph: "100" })}
      ${field("yeast.cell_count_per_ml", "Or cells/ml", { unit: "/ml", calc: "starter" })}
      ${field("yeast.pitch_temp_f", "Pitch temp", { unit: "°F" })}
      ${field("fermentation.temp_f", "Ferm. set", { unit: "°F" })}
      ${field("yeast.lag_h", "Lag", { unit: "h" })}
    </div>
  </details>`;
  },
  /* retyping the strain: the lab and product code copied from the recipe go if the new name doesn't mention that code,
     so a substitute isn't counted as the recipe's yeast (here and in Insights) */
  bind() {
    /* a count uses your usual dilution and slide factor unless you type others; they're saved with it so the brew shows how it was counted */
    document.querySelector("[data-p='yeast.count.cells']")?.addEventListener("change", () => {
      const c = S.cur.yeast.count; if (!c?.cells) return;
      const d = yeastCountDefaults(Config.get("brewday")); let changed = false;
      for (const k of ["dilution", "factor"]) if (c[k] == null) { c[k] = d[k]; changed = true; const el = document.querySelector(`[data-p='yeast.count.${k}']`); if (el) el.value = d[k]; }
      if (changed) commit();
    });
    const box = document.querySelector("[data-p='yeast.name']");
    box?.addEventListener("change", () => { const y = S.cur.yeast; if (yeastCodeStale(y)) { y.lab = null; y.product_id = null; y.form = null; commit(); } });
  } });
extend("brew.refresh", { id: "yeast", run() {
  const c = S.calc;
  setCalc("cells", c.cells_needed ? `need ${(c.cells_needed / 1e9).toFixed(0)} billion cells` : "");
  setCalc("density", c.starter_density ? `= ${fmtCells(c.starter_density)} viable cells/ml${c.starter_ml ? ` · pitch <b>${c.starter_ml} ml</b>` : ""}` : "");
  setCalc("starter", !c.starter_density && c.starter_ml ? `pitch ${c.starter_ml} ml` : "");
} });
