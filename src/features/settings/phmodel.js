/* Settings › pH model: prediction settings and the calibration learned from your brews */
import { calibration } from "../../brew.js";
import { Config } from "../../data/config.js";
import { $, esc } from "../../util.js";
import { cfgInput } from "../../views/settings.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "ph-model", order: 60,
  render() {
    const ph = Config.get("ph-model");
    return `<details class="card"><summary>${icon("flask")}pH model</summary>
      <p class="note"><b>What it's for:</b> predicting your mash pH <i>before</i> brew day from the grain bill, your water and the salts you plan to add, so you can choose salts and acid ahead of time instead of correcting mid-mash. It also suggests how much lactic acid gets you to your target.<br>
      <b>How it learns:</b> every brew with a BeerXML grain bill <i>and</i> a measured mash pH shows how far off the prediction was. The average miss becomes a correction for your system (meter, malt, water). With one brew that correction is a guess; after five to ten it means something.</p>
      <div class="grid">
        <div class="f"><label>Show predictions</label><label class="sw"><input type="checkbox" data-cfg="ph-model|enabled" ${ph.enabled ? "checked" : ""}> on</label></div>
        ${cfgInput("ph-model", "target_ph", "Target mash pH")}
        <div class="f"><label>Learn from my brews</label><label class="sw"><input type="checkbox" data-cfg="ph-model|use_calibration" ${ph.use_calibration ? "checked" : ""}> on</label></div>
        ${cfgInput("ph-model", "manual_offset", "Extra correction", { hint: "e.g. +0.10 if your meter reads high" })}
      </div>
      <div id="calib" class="note mt">…</div>
      <details class="mt"><summary class="note">Advanced: malt assumptions</summary>
        <p class="note">Distilled-water pH (pHdi) and buffering (mEq/kg·pH) by malt type. Change only with good reason.</p>
        <div class="grid">
          ${cfgInput("ph-model", "malts.base.pHdi_at_2L", "Base malt pHdi at 2°L")}${cfgInput("ph-model", "malts.base.buffer", "Base buffer")}
          ${cfgInput("ph-model", "malts.crystal.pHdi_intercept", "Crystal pHdi intercept")}${cfgInput("ph-model", "malts.crystal.buffer", "Crystal buffer")}
          ${cfgInput("ph-model", "malts.roast.pHdi", "Roast pHdi")}${cfgInput("ph-model", "malts.roast.buffer", "Roast buffer")}
          ${cfgInput("ph-model", "malts.adjunct.pHdi", "Adjunct pHdi")}${cfgInput("ph-model", "malts.adjunct.buffer", "Adjunct buffer")}
          ${cfgInput("ph-model", "malts.acid.lactic_pct", "Acidulated malt lactic %")}${cfgInput("ph-model", "lactic_meq_per_ml", "Lactic mEq/ml")}${cfgInput("ph-model", "chalk_effectiveness", "Chalk effectiveness")}
        </div></details>
    </details>`;
  },
  bind() { drawCalib(); }, onConfigChange() { if ($("#calib")) drawCalib(); } });
export async function drawCalib() {
  const c = await calibration(), ph = Config.get("ph-model"), el = $("#calib"); if (!el) return;
  const sign = v => (v >= 0 ? "+" : "") + v.toFixed(2);
  const pts = c.pts.slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const doubtful = pts.filter(p => p.doubt).length;
  el.innerHTML = pts.length ? `${c.n ? `Learned correction <b>${sign(c.learned)}</b> from ${c.n} brew${c.n > 1 ? "s" : ""}${c.sd ? `, typical error ±${c.sd.toFixed(2)}` : ""}. Total correction in use: <b>${sign(c.offset)}</b>.` : "All brews are unticked."}
      ${c.byPeriod.length > 1 ? `<table class="mt" data-test="calib-periods"><tr><th>Years</th><th class="num">Brews</th><th class="num">Correction</th><th class="num">± typical</th></tr>${c.byPeriod.map(p => `<tr><td>${p.from}–${p.to}</td><td class="num">${p.n}</td><td class="num">${sign(p.offset)}</td><td class="num">${p.sd != null ? p.sd.toFixed(2) : "–"}</td></tr>`).join("")}</table>
        <p class="note">A steady difference between periods usually means a change in how pH was measured (meter, hot vs. cooled sample), not in the beer.</p>` : ""}
      <details class="mt"><summary class="note">Brews used (${pts.length}${doubtful ? `, ${doubtful} left out because the grain bill is doubtful` : ""})</summary>
      <table class="stack mt"><tr><th>Use</th><th>Brew</th><th class="num">Pred.</th><th class="num">Meas.</th></tr>${pts.map(p => `<tr><td><input type="checkbox" data-calx="${esc(p.id)}" data-doubt="${p.doubt ? 1 : 0}" ${p.excluded ? "" : "checked"} aria-label="Use this brew"></td>
        <td>${esc(p.name)} <span class="note">${esc(p.date || "")}</span>${p.doubt ? `<br><span class="note warn">${esc(p.doubt)}</span>` : ""}</td><td class="num">${(p.pred + c.offset).toFixed(2)}</td><td class="num">${p.meas.toFixed(2)}</td></tr>`).join("")}</table>
      <p class="note">Predictions shown include the correction. Untick a brew if its reading was a fluke (e.g. meter not calibrated that day).</p></details>`
    : `No brews yet with both a grain bill and a measured mash pH.`;
  el.querySelectorAll("[data-calx]").forEach(x => x.onchange = () => {
    const id = x.dataset.calx, ex = new Set(ph.excluded_brews || []), inc = new Set(ph.included_brews || []);
    if (x.checked) { ex.delete(id); if (x.dataset.doubt === "1") inc.add(id); } else { ex.add(id); inc.delete(id); }
    ph.excluded_brews = [...ex]; ph.included_brews = [...inc]; Config.save("ph-model"); drawCalib(); });
}
