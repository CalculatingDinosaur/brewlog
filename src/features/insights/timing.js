/* Insights › Brew-day timing */
import { timing } from "../../core/insights.js";
import { esc } from "../../util.js";
import { hm, insKpi, insBar, insTable, insOpener, insEmpty } from "./ui.js";
import { extend } from "../registry.js";

/* ---------- 4 ---------- */
function timingHTML(brews) {
  const t = timing(brews); if (!t.n) return insEmpty("timeline entries");
  return `<p class="note">From the times in each brew's timeline. A gap of more than 3 hours ends the day.</p>
    <div class="kpis">${insKpi("Brew day", hm(t.total.median), `typical · n=${t.total.n}`)}${insKpi("Mash-in → boil", hm(t.mashToBoil.median), `n=${t.mashToBoil.n}`)}${insKpi("Sparge", t.sparge.n ? hm(t.sparge.median) : "–", `n=${t.sparge.n}`)}${insKpi("Boil", t.boil.n ? hm(t.boil.median) : "–", `n=${t.boil.n}`)}${insKpi("First entry", hm(t.start.median), "typical start")}</div>
    <h3 class="h3">By year</h3>${insTable([["Year"], ["n", "num"], ["Typical day", "num"], [""]], t.byYear.map(y => `<tr><td>${y.year}</td><td class="num">${y.n}</td><td class="num">${hm(y.total)}</td><td>${insBar(y.total, Math.max(...t.byYear.map(x => x.total)))}</td></tr>`), "t-time-year")}
    <h3 class="h3">Longest days</h3><div class="list">${t.longest.map(r => `<div class="item" ${insOpener(r.id)}><div class="t"><b>${esc(r.name)}</b><span>${esc(r.date)} · ${hm(r.total)}</span></div></div>`).join("")}</div>`;
}

extend("insights.section", { id: "timing", title: "Brew-day timing", order: 40, open: false, render: c => timingHTML(c.brews) });
