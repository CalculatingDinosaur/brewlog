/* Insights › What your favorites have in common */
import { favorites } from "../../core/insights.js";
import { esc } from "../../util.js";
import { f1, sgPts, insTable, insEmpty } from "./ui.js";
import { qty } from "../../core/units.js";
import { extend } from "../registry.js";

/* ---------- 7 ---------- */
function favHTML(brews, ph) {
  const f = favorites(brews, ph); if (!f.nFav || !f.nRest) return insEmpty("favorites and non-favorites");
  const v = (st, row) => !st.n ? "–" : row.unit === "pts" ? sgPts(st.median) : row.agg === "mean" ? Math.round(st.mean) + "%"
    : row.unit === "°F" ? esc(qty("temperature", st.median, 1))
    : f1(st.median, row.label === "Mash pH" || row.label === "SO₄:Cl" ? 2 : 0) + (row.unit && row.unit !== "pts" && row.agg !== "mean" ? row.unit : "");
  return `<p class="note"><b>Patterns, not proof.</b> Favorites (★ in your brew log) compared with everything else. Small differences and small counts are noise, and style mix matters more than any single number.</p>
    ${insTable([["Typical"], ["★ favorites", "num"], ["n", "num"], ["Others", "num"], ["n", "num"]], f.rows.filter(r => r.fav.n || r.rest.n).map(r => `<tr><td>${esc(r.label)}</td><td class="num"><b>${v(r.fav, r)}</b></td><td class="num note">${r.fav.n}</td><td class="num">${v(r.rest, r)}</td><td class="num note">${r.rest.n}</td></tr>`), "t-favs")}`;
}

extend("insights.section", { id: "favs", title: "What your favorites have in common", order: 70, open: false, render: c => favHTML(c.brews, c.ph) });
