/* Insights › Ingredients */
import { ingredients } from "../../core/insights.js";
import { esc } from "../../util.js";
import { insTable, insSpark, insEmpty } from "./ui.js";
import { toShown, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";

/* ---------- 6 ---------- */
function ingrHTML(brews) {
  const g = ingredients(brews), yrs = g.malts.years;
  /* totals come in lb (malts) and g (hops); shown in the units chosen in Settings › Units */
  const kindOf = t => t.unit === "lb" ? "grain" : "hops", sh = (t, v) => Math.round(toShown(kindOf(t), v)).toLocaleString();
  const rows = (t, d) => t.rows.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${sh(t, x.total)} ${esc(unitOf(kindOf(t)))}</td><td>${insSpark(x.byYear)}</td><td class="num note">${d ? sh(t, x.total / d) : ""}</td></tr>`);
  if (!g.malts.rows.length && !g.hops.rows.length) return insEmpty("recipes");
  return `<p class="note">Names are tidied (lot numbers and suppliers dropped). Bars run ${yrs[0]}–${yrs.at(-1)}.</p>
    ${g.malts.rows.length ? `<h3 class="h3">Malts <span class="n">from ${g.maltBrews} recipes</span></h3>${insTable([["Malt"], ["Total", "num"], ["By year"], [`${unitOf("grain")}/yr`, "num"]], rows(g.malts, yrs.length), "t-malts")}` : ""}
    ${g.hops.rows.length ? `<h3 class="h3">Hops <span class="n">from ${g.hopBrews} brews</span></h3>${insTable([["Hop"], ["Total", "num"], ["By year"], [`${unitOf("hops")}/yr`, "num"]], rows(g.hops, yrs.length), "t-hops")}` : ""}`;
}

extend("insights.section", { id: "ingr", title: "Ingredients", order: 60, open: false, render: c => ingrHTML(c.brews) });
