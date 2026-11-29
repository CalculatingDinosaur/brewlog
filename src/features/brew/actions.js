/* Buttons in the brew's top card: Summary, Print sheet, Delete, Export JSON */
import { lastTime } from "../../core/brewplan.js";
import { derive, houseEffOf, mashEffOf } from "../../core/derive.js";
import { grainShares, pctText, yeastLine } from "../../core/recipe.js";
import { clock12, evDetails } from "../../core/timeline.js";
import { SALTS } from "../../core/water.js";
import { processFor, titleOf } from "../../brew.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { go } from "../../nav.js";
import { S } from "../../state.js";
import { ask, download, toast } from "../../ui.js";
import { esc, fmt, fsg, lsSet, slug } from "../../util.js";
import { extend } from "../registry.js";
import { amtText, hopTimeLabel, g1, planData, weighMeasureHTML } from "./weighmeasure.js";

/* ---- summary export (at-a-glance HTML) ---- */
export function summaryHTML(b) {
  const row = (l, v) => v == null || v === "" || v === "–" ? "" : `<tr><th>${esc(l)}</th><td>${v}</td></tr>`;
  const w = b.water || {}, s = w.mash?.salts_g || {}, c = derive(b), shares = grainShares(b.recipe?.fermentables);
  return `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.name)} ${esc(b.date)}</title>
<style>body{font:15px/1.45 system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;color:#1d1f1c}h1{margin:0}h2{font-size:1rem;margin:22px 0 6px;border-bottom:1px solid #ccc}table{border-collapse:collapse;width:100%}th{text-align:left;font-weight:600;color:#555;width:42%;padding:3px 6px 3px 0}td{padding:3px 0}.m{color:#666}</style>
<h1>${b.favorite ? "★ " : ""}${esc(b.name)}${b.version ? " v" + esc(b.version) : ""}</h1><p class="m">${b.batch ? "Batch #" + esc(b.batch) + " · " : ""}${esc(b.date)} · ${esc(Config.get("equipment").systems.find(x => x.id === b.system)?.name || b.system || "")} · ${esc(b.recipe?.style?.name || "")}</p>
<h2>Numbers</h2><table>${row("OG", fsg(b.knockout?.og) + (b.knockout?.expected?.og ? ` (target ${fsg(b.knockout.expected.og)})` : ""))}${row("FG", fsg(b.fermentation?.fg))}${row("ABV", c.abv ? c.abv + "%" : null)}
${row("Mash efficiency", mashEffOf(b) != null ? esc(mashEffOf(b)) + "%" : null)}${row("Brewhouse efficiency", houseEffOf(b) != null ? esc(houseEffOf(b)) + "%" : null)}
${row("Mash pH", b.mash?.ph ? esc(b.mash.ph) : null)}${row("Rest", b.mash?.rest_middle_f ? `${esc(b.mash.rest_middle_f)}°F middle${b.mash.rest_corners_f ? ", " + esc(b.mash.rest_corners_f) + "°F corners" : ""} (target ${esc(b.mash.rest_target_f)}°F)` : null)}
${row("Pre-boil", b.lauter?.preboil_actual?.gal ? `${esc(b.lauter.preboil_actual.gal)} gal @ ${fsg(b.lauter.preboil_actual.sg)}` : null)}${row("Post-boil", b.knockout?.gal ? esc(b.knockout.gal) + " gal" : null)}${row("Into fermenter", b.knockout?.fermenter_gal ? esc(b.knockout.fermenter_gal) + " gal" : null)}</table>
<h2>Water (mash)</h2><table>${Object.entries(s).filter(([, g]) => g).map(([k, g]) => row(SALTS[k]?.label || k, esc(g) + " g")).join("")}${row("Lactic", w.mash?.lactic_ml ? esc(w.mash.lactic_ml) + " ml" : null)}</table>
<h2>Grain</h2><table>${(b.recipe?.fermentables || []).map((f, i) => row(f.name, fmt(f.lb, 2) + " lb" + (shares[i] != null ? " · " + pctText(shares[i]) : ""))).join("")}</table>
<h2>Hops & additions</h2><table>${(b.boil?.additions || []).map(a => row(`${a.amount ?? ""}${a.unit || ""} ${a.name}`, a.time_min != null ? esc(a.time_min) + " min" : esc(a.stage || ""))).join("")}</table>
<h2>Yeast & fermentation</h2><table>${row("Recipe yeast", b.recipe?.yeasts?.length ? esc(b.recipe.yeasts.map(yeastLine).join("; ")) : null)}${row("Pitched", esc(b.yeast?.name || ""))}${row("Pitch", b.yeast?.pitch_temp_f ? esc(b.yeast.pitch_temp_f) + "°F" : null)}${row("Lag", b.yeast?.lag_h ? esc(b.yeast.lag_h) + " h" : null)}
${(b.fermentation?.events || []).map(e => row(e.date || "planned", esc(String(e.type).replace(/_/g, " ") + (e.name ? " · " + e.name : "") + (e.g ? " · " + e.g + " g" : "") + (e.fg ? " · FG " + fsg(e.fg) : "") + (e.ph ? " · pH " + e.ph : "")))).join("")}</table>
<h2>Timeline</h2><table>${(b.timeline || []).map(e => row(clock12(e.time), esc(e.label) + (evDetails(e, b) ? ` <span class="m">${esc(evDetails(e, b))}</span>` : ""))).join("")}</table>
${b.splits?.length ? `<h2>Splits</h2><table>${b.splits.map(sp => row(sp.name || "Split", [sp.gal ? esc(sp.gal) + " gal" : "", sp.og ? "OG " + fsg(sp.og) : "", sp.ph ? "pH " + esc(sp.ph) : "", sp.fermentation?.fg ? "FG " + fsg(sp.fermentation.fg) : "", sp.hops?.length ? esc(sp.hops.map(h => `${h.g ?? ""}g ${h.name}`).join(", ")) : ""].filter(Boolean).join(" · "))).join("")}</table>` : ""}
${b.notes?.length ? `<h2>Notes</h2>${b.notes.map(n => `<p>${esc(n)}</p>`).join("")}` : ""}`;
}

/* ---------- printable brew sheet ---------- */
export function printSheetHTML(b, prev) {
  const w = planData(b), lt = lastTime(prev, Config.get("ph-model")), r = b.recipe || {}, m = b.mash || {}, shares = grainShares(r.fermentables);
  const blank = (l, have) => `<tr><th>${esc(l)}</th><td>${have != null && have !== "" ? esc(have) : ""}</td><td class="bl"></td></tr>`;
  const events = processFor(b).steps;
  return `<h1>${esc(b.name)}${b.version ? " v" + esc(b.version) : ""}</h1>
  <p>${esc(b.date || "")}${r.style?.name ? " · " + esc(r.style.name) : ""}${r.est ? ` · OG ${fsg(r.est.og)} · FG ${fsg(r.est.fg)} · ${Math.round(r.est.ibu || 0)} IBU` : ""}</p>
  <div class="cols"><section><h2>Weigh & measure</h2>${weighMeasureHTML(b)}</section>
  ${r.fermentables?.length ? `<section><h2>Grain bill</h2><table>${r.fermentables.map((f, i) => `<tr><td>${esc(f.name)}</td><td class="num">${(+f.lb).toFixed(2)} lb</td><td class="num">${pctText(shares[i])}</td></tr>`).join("")}</table></section>` : ""}</div>
  <h2>Mash</h2><table class="fill"><tr><th></th><th>Plan</th><th>Actual</th></tr>
    ${blank("Grain temp", m.grain_temp_f != null ? m.grain_temp_f + "°F" : "")}${blank("Strike water", w.strike.gal ? `${g1(w.strike.gal)} gal @ ${w.strike.temp_f ? g1(w.strike.temp_f) + "°F" : "?"}` : "")}
    ${blank("Rest (middle / corners)", m.rest_target_f ? m.rest_target_f + "°F" : "")}${blank("Mash pH", Config.get("ph-model").target_ph)}${blank("30 min temp", "")}</table>
  <h2>Lauter & boil</h2><table class="fill"><tr><th></th><th>Plan</th><th>Actual</th></tr>
    ${blank("Sparge water", w.spargeWater.gal ? `${g1(w.spargeWater.gal)} gal${w.spargeWater.temp_f ? " @ " + g1(w.spargeWater.temp_f) + "°F" : ""}` : "")}${blank("First runnings", "")}
    ${blank("Pre-boil volume / gravity", b.lauter?.preboil_expected?.gal ? `${g1(b.lauter.preboil_expected.gal)} gal${b.lauter.preboil_expected.sg ? " · " + fsg(b.lauter.preboil_expected.sg) : ""}` : "")}
    ${blank("Post-boil / OG", b.knockout?.expected?.gal ? `${g1(b.knockout.expected.gal)} gal · ${fsg(b.knockout.expected.og)}` : "")}${blank("Pitch temp / yeast", b.yeast?.name || b.recipe?.yeasts?.[0]?.name || "")}</table>
  ${w.hopGroups.length ? `<h2>Hop schedule</h2><table class="fill">${w.hopGroups.map(hg => `<tr><td class="box">☐</td><th>${hopTimeLabel(hg.min)}</th><td>${hg.items.map(amtText).join(" + ")}</td></tr>`).join("")}</table>` : ""}
  <h2>Timeline</h2><table class="fill tl2">${events.map(e => `<tr><td class="bl t"></td><td>${esc(e.label)}</td></tr>`).join("")}<tr><td class="bl t"></td><td></td></tr><tr><td class="bl t"></td><td></td></tr></table>
  ${lt?.tweaks.length ? `<h2>From last time (${esc(lt.date)})</h2><ul>${lt.tweaks.map(x => `<li>${esc(x.text)}</li>`).join("")}</ul>` : ""}
  <h2>Notes</h2><div class="lines"></div>`;
}
export function printSheet(b, prev) {
  let el = document.getElementById("printsheet");
  if (!el) { el = document.createElement("div"); el.id = "printsheet"; document.body.appendChild(el); }
  el.innerHTML = printSheetHTML(b, prev);
  setTimeout(() => window.print(), 50);
}

const fileName = b => slug(`${b.date || "undated"} ${b.name}${b.version ? " v" + b.version : ""}`) || "brew";
extend("brew.action", { id: "summary", order: 10, label: "Summary", run: b => download(`${fileName(b)}.html`, summaryHTML(b), "text/html") });
extend("brew.action", { id: "print", order: 20, label: "Print sheet", run: b => printSheet(b, S.prev) });
extend("brew.action", { id: "delbrew", order: 30, label: "Delete", async run(cur) {
  const b = structuredClone(cur);
  if (!await ask(`Delete ${titleOf(b)}${b.date ? " from " + b.date : ""}? It's removed from this device and from your storage at the next sync.${b.batch ? ` Batch #${b.batch} stays used.` : ""}`, { ok: "Delete" })) return;
  Store.removeBrew(b.id); S.cur = null; lsSet("current", null); go("brews");
  toast(`Deleted ${titleOf(b)}`, 6000, { label: "Undo", fn: () => { Store.restoreBrew(b); go("brews"); } });
} });
extend("brew.action", { id: "export", order: 40, label: "Export JSON", run: b => download(`${fileName(b)}.json`, JSON.stringify(b, null, 2), "application/json") });
