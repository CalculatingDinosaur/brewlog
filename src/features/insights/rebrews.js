/* Insights › Rebrews */
import { rebrews } from "../../core/insights.js";
import { esc } from "../../util.js";
import { f1, insTable, insOpener, insEmpty } from "./ui.js";
import { extend } from "../registry.js";

/* ---------- 8 ---------- */
function rebrewHTML(brews, aliases, recipe) {
  const rb = rebrews(brews, aliases); if (!rb.length) return insEmpty("rebrewed recipes");
  const rng = (st, d, pre = "") => !st.n ? "–" : st.min === st.max ? pre + f1(st.min, d) : `${pre}${f1(st.min, d)}–${f1(st.max, d)}`;
  return `<p class="note">Recipes brewed more than once, with the spread between batches. Tap a recipe for each batch.</p>
    ${rb.slice(0, 40).map(x => `<details class="rb" ${recipe === x.name ? "open" : ""}><summary><b>${esc(x.name)}</b> <span class="note">${x.n} batches${x.fav ? ` · ${x.fav}★` : ""} · ${esc(x.first.slice(0, 4))}–${esc(x.last.slice(0, 4))} · OG ${rng(x.og, 0, "")} pts · eff ${rng(x.eff, 0)}%${x.ph.n ? ` · pH ${rng(x.ph, 2)}` : ""}</span></summary>
      ${insTable([["Date"], ["Ver"], ["OG", "num"], ["FG", "num"], ["Atten.", "num"], ["Eff", "num"], ["Rest", "num"], ["pH", "num"], ["Yeast"]], x.brews.map(b => `<tr ${insOpener(b.id)} class="click"><td>${b.fav ? '<span class="star">★</span> ' : ""}${esc(b.date)}</td><td>${esc(b.version || "")}</td><td class="num">${b.og ? (+b.og).toFixed(3) : "–"}</td><td class="num">${b.fg ? (+b.fg).toFixed(3) : "–"}</td><td class="num">${b.att != null ? f1(b.att, 0) + "%" : "–"}</td><td class="num">${b.eff != null ? f1(b.eff, 0) + "%" : "–"}</td><td class="num">${b.rest != null ? f1(b.rest, 1) : "–"}</td><td class="num">${b.ph != null ? f1(b.ph, 2) : "–"}</td><td class="note">${esc(b.yeast || "")}</td></tr>`), "t-rebrew")}</details>`).join("")}`;
}

extend("insights.section", { id: "rebrew", title: "Rebrews", order: 80, open: false, render: c => rebrewHTML(c.brews, c.aliases, c.flt.recipe) });
