/* Recipe card: grain bill with each malt's share, hops, yeast (and what was pitched, if different), estimates, BeerXML import */
import { hopIBUs, ibuText } from "../../core/ibu.js";
import { grainShares, pctText, sameYeast, yeastLine } from "../../core/recipe.js";
import { Store } from "../../data/store.js";
import { $, esc, fmt, fsg } from "../../util.js";
import { importBeerXML, pickFile } from "../../views/brews.js";
import { shownNum, toShown, unitOf } from "../../core/units.js";
import { effTargetIs } from "../../core/process.js";
import { processFor } from "../../brew.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* when what you pitched isn't the recipe's yeast (a substitute or a repitch), say so */
function pitchedNote(b) {
  const y = b.yeast, r = b.recipe?.yeasts?.[0];
  if (!y || !r || !(y.name || y.product_id) || (sameYeast(y, r) && y.source !== "repitch")) return "";
  const from = y.from_brew ? Store.cached(y.from_brew) : null;
  const rep = y.source === "repitch" ? ` · repitch${from ? ` from ${from.batch ? "#" + esc(from.batch) + " " : ""}${esc(from.name)}` : ""}` : "";
  return `<p class="note" data-test="pitched-yeast" style="margin:2px 0 0">Pitched: <b>${esc(yeastLine({ ...y, attenuation_pct: null }) || y.name)}</b>${rep}</p>`;
}
const qtyNum2 = lb => { const v = toShown("grain", lb); return v == null ? "–" : v.toFixed(2); };
/* a recipe's hop table with each hop's IBUs (also used for each split's own hops) */
export function hopTableHTML(rec, test = "hop-bill") {
  const ibus = hopIBUs(rec), when = h => h.use === "Dry Hop" ? "Dry hop" : h.use === "Aroma" ? "Flameout" : h.use === "First Wort" ? "First wort" : h.use === "Mash" ? "Mash" : esc(h.time_min) + " min";
  return `<table class="mt" data-test="${esc(test)}"><tr><th>Hop</th><th class="num">${esc(unitOf("hops"))}</th><th class="num">α%</th><th>When</th><th class="num">IBU</th></tr>${rec.hops.map((h, i) => `<tr><td>${esc(h.name)}</td><td class="num">${esc(shownNum("hops", h.g))}</td><td class="num">${fmt(h.alpha_pct, 1)}</td><td>${when(h)}</td><td class="num">${ibuText(ibus[i])}</td></tr>`).join("")}
      ${ibus.some(v => v != null) ? `<tr><th colspan="4">Total${rec.est?.ibu_method ? ` <span class="note">(${esc(rec.est.ibu_method)})</span>` : ""}</th><th class="num">${ibuText(ibus.reduce((a, v) => a + (v || 0), 0))}</th></tr>` : ""}</table>`;
}
extend("brew.card", { id: "recipe", order: 30, stage: "plan", chip: "Recipe",
  render({ b }) {
    const rec = b.recipe || {}, shares = grainShares(rec.fermentables);
    return `<details class="card"><summary>${icon("grain")}Recipe <span class="note" style="font-weight:400">${esc(rec.style?.name || "")}</span></summary>
    ${rec.fermentables?.length ? `<table data-test="grain-bill"><tr><th>Grain</th><th class="num">${esc(unitOf("grain"))}</th><th class="num">%</th><th class="num">SRM</th></tr>${rec.fermentables.map((f, i) => `<tr><td>${esc(f.name)}</td><td class="num">${esc(qtyNum2(f.lb))}</td><td class="num">${pctText(shares[i])}</td><td class="num">${fmt(f.color_srm, 0)}</td></tr>`).join("")}</table>` : `<p class="note">No grain bill. Import the BeerXML from BeerSmith to get predictions and efficiency.</p>`}
    ${rec.hops?.length ? hopTableHTML(rec) : b.splits?.length ? `<p class="note mt" data-test="hops-per-split">Hops are listed with each split.</p>` : ""}
    ${rec.yeasts?.length ? `<p data-test="recipe-yeast" class="mt"><b>Yeast</b> ${rec.yeasts.map(y => esc(yeastLine(y))).join("; ")}</p>` : ""}
    ${pitchedNote(b)}
    ${rec.approximate ? `<p class="note warn" data-test="approximate">Grain bill may not match what was brewed${rec.note ? ` — ${esc(rec.note)}` : ""}. pH calibration leaves this brew out unless you include it in Settings.</p>` : ""}
    ${rec.est ? `<p class="note">Recipe estimate: OG ${fsg(rec.est.og)} · FG ${fsg(rec.est.fg)} · ${fmt(rec.est.ibu, 0)} IBU · ${fmt(rec.est.srm, 0)} SRM · ${fmt(rec.est.abv_pct, 1)}% ABV · target ${effTargetIs(processFor(b).profile)} efficiency ${fmt(rec.efficiency_target_pct, 0)}%</p>` : ""}
    <button class="btn sm" id="reimport">${rec.fermentables?.length ? "Re-import BeerXML" : "Import BeerXML"}</button>
  </details>`;
  },
  bind() { $("#reimport").onclick = () => pickFile(".xml", importBeerXML); } });
