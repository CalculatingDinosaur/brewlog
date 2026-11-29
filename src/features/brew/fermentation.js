/* Fermentation & packaging card: dated events (readings, dry hops, racking…) and FG */
import { commit, confirmRemove, field } from "../../editing.js";
import { S } from "../../state.js";
import { toast } from "../../ui.js";
import { $, esc, fsg, today } from "../../util.js";
import { setCalc } from "../../views/brew.js";
import { qty, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

export function renderFerm() {
  const f = S.cur.fermentation;
  $("#ferm").innerHTML = `<table><tr><th>Date</th><th>What</th><th></th></tr>${f.events.map((e, i) => `<tr><td>${e.date ? esc(e.date) : `<span class="note">planned</span>`}</td>
     <td>${esc(String(e.type || "").replace(/_/g, " "))}${e.name ? " · " + esc(e.name) : ""}${e.g ? " · " + esc(qty("hops", e.g)) : ""}${e.sg ? " · " + fsg(e.sg) : ""}${e.fg ? " · FG " + fsg(e.fg) : ""}${e.ph ? " · pH " + esc(e.ph) : ""}${e.note ? `<br><span class="note">${esc(e.note)}</span>` : ""}</td>
     <td style="white-space:nowrap">${e.date ? "" : `<button class="btn sm" data-fdo="${i}">Done today</button> `}<button class="btn sm" data-fdel="${i}" aria-label="Remove">✕</button></td></tr>`).join("")}</table>
   <div class="btns mt">
     <select id="ft" style="width:auto"><option value="gravity">Gravity reading</option><option value="ph">pH reading</option><option value="dry_hop">Dry hop</option><option value="addition">Addition</option><option value="rack">Rack / transfer</option><option value="cold_crash">Cold crash</option><option value="package">Keg / bottle</option><option value="temp">Temperature change</option><option value="note">Note</option></select>
     <input type="date" id="fd" value="${today()}" style="width:auto">
     <input id="fx" placeholder="e.g. 1.012, ${unitOf("hops") === "oz" ? "3oz" : "100g"} Citra, or pH 4.3" style="flex:1;min-width:140px"><button class="btn sm" id="fadd">Add</button></div>`;
  $("#fadd").onclick = () => { const t = $("#ft").value, x = $("#fx").value.trim(), e = { date: $("#fd").value, type: t };
    /* pH: the number itself for a pH reading, or "pH 4.3" written on any entry (packaging, say) */
    const p = t === "ph" ? x.match(/^\s*(\d(?:\.\d+)?)/) : x.match(/\bph\s*:?\s*(\d(?:\.\d+)?)/i);
    if (p && +p[1] >= 2 && +p[1] <= 8) e.ph = +p[1]; else if (t === "ph") { toast("Enter the pH, like 4.3"); return; }
    const rest = p ? x.replace(p[0], "").trim() : x;
    const g = t === "ph" ? null : rest.match(/1\.\d{3}/); if (g) { e.sg = +g[0]; if (["rack", "package"].includes(t)) { e.fg = e.sg; f.fg = e.sg; } }
    const h = rest.match(/([\d.]+)\s*(g|oz)\s+(.+)/i); if (h) { e.g = h[2].toLowerCase() === "oz" ? Math.round(+h[1] * 28.3495 * 10) / 10 : +h[1]; e.name = h[3]; } else if (rest && !g) e.note = rest;
    f.events.push(e); f.events.sort((a, c) => (a.date || "9").localeCompare(c.date || "9")); commit(); renderFerm(); };
  $("#ferm").querySelectorAll("[data-fdel]").forEach(el => el.onclick = async () => { const e = f.events[+el.dataset.fdel];
    if (await confirmRemove(`the ${String(e.type).replace(/_/g, " ")}${e.date ? " on " + e.date : ""}`, () => f.events.splice(+el.dataset.fdel, 1))) renderFerm(); });
  $("#ferm").querySelectorAll("[data-fdo]").forEach(el => el.onclick = () => { const e = f.events[+el.dataset.fdo]; e.date = today(); delete e.planned; commit(); renderFerm(); });
}
extend("brew.card", { id: "fermentation", order: 100, stage: "after", chip: "Ferment",
  render({ b }) {
    return `<details class="card" ${b.status === "brewed" ? "open" : ""}><summary>${icon("bubbles")}Fermentation & packaging</summary>
    <div id="ferm"></div>
    <div class="grid mt">${field("fermentation.fg", "Final gravity", { sg: true, calc: "att" })}</div>
  </details>`;
  },
  bind() { renderFerm(); } });
extend("brew.refresh", { id: "fermentation", run() { const c = S.calc; setCalc("att", c.abv ? `${c.att}% attenuation · ${c.abv}% ABV` : ""); } });
