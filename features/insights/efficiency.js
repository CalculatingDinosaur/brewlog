/* Insights › Efficiency */
import { efficiency } from "../../core/insights.js";
import { esc } from "../../util.js";
import { f1, sgPts, insKpi, insBar, insTable, insEmpty } from "./ui.js";
import { shownNum, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";

/* ---------- 2 ---------- */
function effHTML(brews, sysName) {
  const e = efficiency(brews); if (!e.n) return insEmpty("efficiency numbers");
  const maxY = Math.max(...e.byYear.map(y => y.mash.median || 0), 1);
  const row = (k, x) => `<tr><td>${k}</td><td class="num">${x.n}</td><td class="num">${f1(x.mash.median, 0)}%</td><td>${insBar(x.mash.median || 0, maxY)}</td><td class="num">${x.house.n ? f1(x.house.median, 0) + "%" : "–"}</td></tr>`;
  const r = e.firstRunnings.corr, desc = c => c == null ? "not enough data" : Math.abs(c) < 0.2 ? "little or no link" : Math.abs(c) < 0.45 ? `a modest ${c > 0 ? "positive" : "negative"} link` : `a clear ${c > 0 ? "positive" : "negative"} link`;
  return `<div class="kpis">${insKpi("Mash efficiency", f1(e.mash.median, 0) + "%", `middle half ${f1(e.mash.p25, 0)}–${f1(e.mash.p75, 0)}% · n=${e.mash.n}`)}${insKpi("Brewhouse", e.house.n ? f1(e.house.median, 0) + "%" : "–", e.house.n ? `into the fermenter · n=${e.house.n}` : "")}${insKpi("Last runnings", e.lastRunnings.n ? sgPts(Math.round(e.lastRunnings.median)) : "–", e.lastRunnings.n ? `typical · n=${e.lastRunnings.n}` : "")}</div>
    <h3 class="h3">By year</h3>${insTable([["Year"], ["n", "num"], ["Mash", "num"], [""], ["Brewhouse", "num"]], e.byYear.map(y => row(y.key, y)), "t-eff-year")}
    ${e.bySystem.length > 1 ? `<h3 class="h3">By system</h3>${insTable([["System"], ["n", "num"], ["Mash", "num"], [""], ["Brewhouse", "num"]], e.bySystem.map(y => row(esc(sysName(y.key)), y)))}` : ""}
    <h3 class="h3">By grain bill size</h3><p class="note">Bigger grain bills often lose efficiency. Your data shows ${desc(e.grainCorr)}.</p>
    ${insTable([["Grain"], ["n", "num"], ["Mash", "num"], [""], ["Brewhouse", "num"]], e.byGrain.map(y => row(`${shownNum("grain", y.key, 1)}–${shownNum("grain", y.key + 3, 1)} ${unitOf("grain")}`, y)))}
    ${e.firstRunnings.n >= 5 ? `<h3 class="h3">First runnings vs mash efficiency <span class="n">n=${e.firstRunnings.n}</span></h3><p class="note">${desc(r)[0].toUpperCase() + desc(r).slice(1)}${r != null ? ` (r = ${r.toFixed(2)})` : ""}. Thicker first runnings usually mean a bigger beer, not a better mash, so read this with the grain-bill table.</p>
      ${insTable([["First runnings"], ["n", "num"], ["Mash", "num"], [""]], e.firstRunnings.byBin.map(b => `<tr><td>${sgPts(b.key)}–${sgPts(b.key + 9)}</td><td class="num">${b.n}</td><td class="num">${f1(b.mash.median, 0)}%</td><td>${insBar(b.mash.median || 0, 100)}</td></tr>`))}` : ""}`;
}

extend("insights.section", { id: "eff", title: "Efficiency", order: 20, open: true, render: c => effHTML(c.brews, c.sysName) });
