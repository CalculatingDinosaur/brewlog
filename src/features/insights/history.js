/* Insights › Brewing history */
import { historyStats, ingredientTotals } from "../../core/history.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { esc } from "../../util.js";
import { showDate } from "../../views/brews.js";
import { insKpi, insTable, insEmpty } from "./ui.js";
import { qty, toShown, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";

/* a big hop total: lb (or kg) rather than thousands of oz (or g) */
const hopsTotal = g => unitOf("hops") === "oz" ? `${(g / 453.59237).toFixed(1)} lb` : `${(g / 1000).toFixed(1)} kg`;
/* ---------- 9: brewing history (every brew you've marked brewed) ---------- */
function historyHTML(flt) {
  const now = new Date(), nowY = now.getFullYear();
  const brews = Store.index.brews.filter(e => e.status === "brewed" && e.date && (!flt.from || +e.date.slice(0, 4) >= +flt.from) && (!flt.to || +e.date.slice(0, 4) <= +flt.to));
  if (!brews.length) return insEmpty("brewed brews");
  const { bs, all, years, ys, months, gal, favs, maxGal, top, big, thisMonth, mile } = historyStats(brews, now.getMonth() + 1, Config.get("brewday").name_aliases);
  const planned = Store.index.brews.filter(e => e.status === "planned");
  const tot = ingredientTotals(brews.map(e => Store.cached(e.id)).filter(Boolean));
  const mn = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"], mmax = Math.max(...months);
  const openId = id => id && Store.index.brews.some(e => e.id === id) ? `data-open="${esc(id)}"` : "";
  return `<p class="note">Every brew marked brewed${flt.from || flt.to ? " (year filter applied)" : ""} · ${esc(ys[0])}–${esc(ys.at(-1))}${all.length > bs.length ? ` · ${all.length - bs.length} without a batch number count toward gallons only` : ""}</p>
    <div class="kpis">${insKpi("Batches", bs.length, `over ${ys.at(-1) - ys[0] + 1} years`)}${(unitOf("volume") === "L" ? insKpi("Litres", Math.round(toShown("volume", gal)).toLocaleString(), `≈ ${Math.round(toShown("volume", gal) / 0.33).toLocaleString()} bottles of 330 ml`)
      : insKpi("Gallons", Math.round(gal).toLocaleString(), `≈ ${Math.round(gal * 8).toLocaleString()} pints (16 oz)`))}${insKpi("★ Favorites", favs, `${Math.round(100 * favs / bs.length)}% of batches`)}
      ${insKpi("Grain", `${Math.round(toShown("grain", tot.grainLb)).toLocaleString()} ${esc(unitOf("grain"))}`, `from ${tot.grainBrews} brews with grain bills`)}
      ${insKpi("Hops", hopsTotal(tot.hopG), `from ${tot.hopBrews} brews with hop lists`)}</div>
    <h3 class="h3">By year <span class="note">bar = gallons, amber = favorites' share</span></h3>
    <div class="yrs" data-test="hist-years"><div class="yr hd"><span class="y">Year</span><span></span><span class="c">Batches</span><span class="c">Gallons</span><span class="c">★</span></div>
      ${ys.map(y => { const Y = years[y]; return `<div class="yr"><span class="y">${y}</span><span class="bar"><i style="width:${(100 * Y.gal / maxGal).toFixed(1)}%"></i><i class="fv" style="width:${(100 * Y.gal / maxGal * Y.fav / Y.n).toFixed(1)}%"></i></span><span class="c">${Y.n}</span><span class="c">${Math.round(Y.gal)}</span><span class="c">${Y.fav || ""}</span></div>`; }).join("")}</div>
    <h3 class="h3">Brew days by month</h3>
    <div class="months">${months.map((c, i) => `<div><i style="height:${mmax ? (100 * c / mmax).toFixed(0) : 0}%"></i><span>${mn[i]}</span><b>${c}</b></div>`).join("")}</div>
    <h3 class="h3">Most brewed</h3>
    ${insTable([["Recipe"], ["Batches", "num"], ["★", "num"], ["Years"]], top.map(f => `<tr><td>${esc(f.name)}</td><td class="num">${f.n}</td><td class="num">${f.fav || ""}</td><td class="note">${esc(Math.min(...f.years))}${Math.max(...f.years) !== Math.min(...f.years) ? "–" + esc(String(Math.max(...f.years)).slice(2)) : ""}</td></tr>`))}
    <h3 class="h3">Milestones</h3>
    <div class="list">${mile.map(b => `<div class="item" ${openId(b.id)}><div class="t"><b>#${b.batch} ${b.favorite ? '<span class="star">★</span> ' : ""}${esc(b.name)}</b><span>${esc(showDate(b))}${b.batch === 1 ? " · where it started" : ""}</span></div></div>`).join("")}
      <div class="item"><div class="t"><b>Busiest year: ${big}</b><span>${years[big].n} batches · ${esc(qty("volume", years[big].gal, 0))}</span></div></div></div>
    ${thisMonth.length ? `<h3 class="h3">Brewed in ${now.toLocaleString(undefined, { month: "long" })} over the years</h3>
      <div class="list">${thisMonth.map(b => `<div class="item" ${openId(b.id)}><div class="t"><b>${b.favorite ? '<span class="star">★</span> ' : ""}${esc(b.name)}</b><span>#${b.batch} · ${esc(b.date)} · ${nowY - +b.date.slice(0, 4)} years ago</span></div></div>`).join("")}</div>` : ""}
    <details class="mt"><summary class="note">All ${favs} favorites</summary><div class="list">${bs.filter(b => b.favorite).reverse().map(b => `<div class="item" ${openId(b.id)}><div class="t"><b>★ ${esc(b.name)}</b><span>#${b.batch} · ${esc(showDate(b))}</span></div></div>`).join("")}</div></details>
    ${planned.length ? `<h3 class="h3">Planned</h3><div class="list">${planned.map(e => `<div class="item" ${openId(e.id)}><div class="t"><b>${esc(e.name)}</b><span>${esc(e.date || "no date")}</span></div></div>`).join("")}</div>` : ""}`;
}

extend("insights.section", { id: "history", title: "Brewing history", order: 5, open: false, render: c => historyHTML(c.flt) });
