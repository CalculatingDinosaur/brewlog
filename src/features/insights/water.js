/* Insights › Water & mash pH */
import { calibrationPoints, summarize } from "../../core/calibration.js";
import { waterUse } from "../../core/insights.js";
import { f1, sgn, pc, insKpi, insTable, insScatter } from "./ui.js";
import { extend } from "../registry.js";

/* ---------- 3 ---------- */
function waterHTML(brews, ph) {
  const w = waterUse(brews, ph);
  const pts = calibrationPoints(brews, ph), cal = summarize(pts, ph);
  const saltLbl = { gypsum: "Gypsum", cacl2: "CaCl₂", epsom: "Epsom", baking_soda: "Soda", chalk: "Chalk" };
  const ratioTxt = v => v == null ? "–" : v > 9 ? "9+" : v.toFixed(1);
  return `<div class="kpis">${insKpi("Measured mash pH", w.phMeasured.n ? f1(w.phMeasured.median, 2) : "–", w.phMeasured.n ? `typical · n=${w.phMeasured.n}` : "no readings")}${insKpi("In 5.2–5.6", pc(w.inBand), "of measured mashes")}${insKpi("Model miss", cal.n ? sgn(cal.offset, 2) : "–", cal.n ? `±${f1(cal.sd, 2)} · n=${cal.n}` : "")}</div>
    ${pts.length ? `<h3 class="h3">Predicted vs measured <span class="n">n=${pts.length}</span></h3><p class="note">Dots on the diagonal are perfect predictions; dots below it mean your mash came in lower than the model expected. Faded dots are left out of the calibration (Settings › pH model).</p>${insScatter(pts)}
      ${cal.byPeriod?.length ? insTable([["Years"], ["n", "num"], ["Miss", "num"], ["±", "num"]], cal.byPeriod.map(p => `<tr><td>${p.from}–${p.to}</td><td class="num">${p.n}</td><td class="num">${sgn(p.offset, 2)}</td><td class="num">${f1(p.sd, 2)}</td></tr>`), "t-calib") : ""}` : ""}
    ${w.byYear.length ? `<h3 class="h3">Mash salts by year <span class="n">average grams per brew · n=${w.n}</span></h3>
      ${insTable([["Year"], ["n", "num"], ...Object.values(saltLbl).map(l => [l, "num"]), ["Lactic ml", "num"], ["SO₄:Cl", "num"], ["pH", "num"]],
        w.byYear.map(y => `<tr><td class="nw">${y.year}</td><td class="num">${y.n}</td>${Object.keys(saltLbl).map(k => `<td class="num">${y.salts[k] ? f1(y.salts[k], 1) : "·"}</td>`).join("")}<td class="num">${y.lactic ? f1(y.lactic, 1) : "·"}</td><td class="num">${ratioTxt(y.ratio)}</td><td class="num">${f1(y.ph, 2)}</td></tr>`), "t-salts")}
      <p class="note">SO₄:Cl is the typical ratio in the mash that year. Very low-chloride water makes the ratio jump with small gypsum additions.</p>` : ""}`;
}

extend("insights.section", { id: "water", title: "Water & mash pH", order: 30, open: false, render: c => waterHTML(c.brews, c.ph) });
