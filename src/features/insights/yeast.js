/* Insights › Yeast */
import { yeast } from "../../core/insights.js";
import { esc } from "../../util.js";
import { f1, insKpi, insTable, insOpener, insEmpty } from "./ui.js";
import { extend } from "../registry.js";

/* ---------- 5 ---------- */
function yeastHTML(brews, aliases) {
  const y = yeast(brews); if (!y.n) return insEmpty("yeast details");
  const lagRow = x => `<tr><td>${esc(x.key)}</td><td class="num">${x.n}</td><td class="num">${x.n ? f1(x.median, 0) + " h" : "–"}</td></tr>`;
  return `<div class="kpis">${insKpi("Strains used", y.strains.length, `n=${y.n} brews`)}${insKpi("Typical lag", y.lag.n ? f1(y.lag.median, 0) + " h" : "–", y.lag.n ? `n=${y.lag.n}` : "")}${insKpi("Attenuation", y.att.n ? f1(y.att.median, 0) + "%" : "–", y.att.n ? `where FG was logged · n=${y.att.n}` : "needs FG readings")}</div>
    ${insTable([["Strain"], ["Brews", "num"], ["Repitched", "num"], ["Lag", "num"], ["Atten.", "num"], ["Years"]], y.strains.slice(0, 15).map(s => `<tr><td>${esc(s.strain)}</td><td class="num">${s.n}</td><td class="num">${s.repitched || "·"}</td><td class="num">${s.lag.n ? f1(s.lag.median, 0) + " h" : "–"}</td><td class="num">${s.att.n ? f1(s.att.median, 0) + "%" : "–"}</td><td class="note">${esc(s.first.slice(0, 4))}${s.last.slice(0, 4) !== s.first.slice(0, 4) ? "–" + esc(s.last.slice(2, 4)) : ""}</td></tr>`), "t-strains")}
    <h3 class="h3">Lag time</h3><div class="two">${insTable([["Pitch temp"], ["n", "num"], ["Typical", "num"]], y.lagByPitch.map(lagRow))}${insTable([["Yeast"], ["n", "num"], ["Typical", "num"]], y.lagBySource.map(lagRow))}</div>
    ${y.chains.length ? `<h3 class="h3">Repitch chains</h3><p class="note">Matched from "slurry from …" in your yeast notes.</p><div class="list">${y.chains.map(c => `<div class="item chain"><div class="t"><b>${esc(c[0].strain)} · ${c.length} brews</b><span>${c.map(x => `<a href="#" ${insOpener(x.id)}>${esc(x.name)}</a> <span class="note">${esc(x.date)}</span>`).join(" → ")}</span></div></div>`).join("")}</div>` : ""}`;
}

extend("insights.section", { id: "yeast", title: "Yeast", order: 50, open: false, render: c => yeastHTML(c.brews) });
