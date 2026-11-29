/* Splits card: one mash, more than one beer. Shown once a brew is split (Knockout card › Split this batch).
   Each split has its own volume, OG, pH, FG and notes, and its own hops when they differ from the recipe's. */
import { blankSplit, hasOwnHops, removeSplit, splitRecipe, splitsGal } from "../../core/splits.js";
import { commit, confirmRemove, field } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc } from "../../util.js";
import { viewBrew } from "../../views/brew.js";
import { qty } from "../../core/units.js";
import { extend } from "../registry.js";
import { hopTableHTML } from "./recipe.js";
import { icon } from "../../icons.js";

/* split a brew into two (more can be added on the Splits card) */
export function startSplits(b) {
  b.splits = [blankSplit(0), blankSplit(1)];
  commit(); viewBrew();
}

const totalText = b => { const t = splitsGal(b); return t ? `Splits add up to <b>${esc(qty("volume", t))}</b>.` : ""; };
function splitHTML(b, s, i) {
  const rec = splitRecipe(b, s), p = k => `splits.${i}.${k}`;
  return `<section class="split mt" data-test="split">
    <div class="add"><input data-p="${p("name")}" data-text="1" value="${esc(s.name || "")}" aria-label="Split name" style="flex:1;font-weight:600">
      <button class="btn sm" data-splitdel="${i}" aria-label="Remove ${esc(s.name || "split")}">✕</button></div>
    <div class="grid">
      ${field(p("gal"), "Volume", { unit: "gal", noPrev: true })}
      ${field(p("og"), "OG", { sg: true, noPrev: true })}
      ${field(p("ph"), "pH", { noPrev: true })}
      ${field(p("fermentation.fg"), "FG", { sg: true, noPrev: true })}
    </div>
    ${rec.hops.length ? `${hasOwnHops(s) ? "" : `<p class="note mt">Same hops as the recipe.</p>`}${hopTableHTML(rec, "split-hops")}` : ""}
    ${(s.notes || []).map(n => `<p class="note">${esc(n)}</p>`).join("")}
  </section>`;
}

extend("brew.card", { id: "splits", order: 85, stage: "day", chip: "Splits",
  show: b => !!b.splits?.length,
  render({ b, open }) {
    return `<details class="card" data-test="splits-card" ${open ? "open" : ""}><summary>${icon("vessel")}Splits <span class="note" style="font-weight:400">${b.splits.length}</span></summary>
    <p class="note">One mash, separate beers. The mash, lauter and efficiency count once for the whole batch. <span id="splitstotal">${totalText(b)}</span></p>
    <div id="splitlist">${b.splits.map((s, i) => splitHTML(b, s, i)).join("")}</div>
    <div class="btns mt"><button class="btn sm" id="splitadd">Add a split</button></div>
  </details>`;
  },
  bind({ b }) {
    const root = $("#splitlist"); if (!root) return;
    root.querySelectorAll("[data-splitdel]").forEach(el => el.onclick = async () => {
      const i = +el.dataset.splitdel;
      if (await confirmRemove(b.splits[i].name || "this split", () => removeSplit(b, i))) viewBrew();
    });
    $("#splitadd").onclick = () => { b.splits.push(blankSplit(b.splits.length)); commit(); viewBrew(); };
  } });
extend("brew.refresh", { id: "splits", run() { const el = $("#splitstotal"); if (el) el.innerHTML = totalText(S.cur); } });
