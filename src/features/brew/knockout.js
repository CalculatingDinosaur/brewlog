/* Knockout card: post-boil volume and OG (taken together at the end of the boil), what went into the fermenter, and expected volumes */
import { expectedVolumes } from "../../core/volumes.js";
import { equipmentFor, plannedVolumes } from "../../brew.js";
import { LEARNABLE } from "../../core/learned.js";
import { field } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc } from "../../util.js";
import { setCalc } from "../../views/brew.js";
import { qty, unitField } from "../../core/units.js";
import { extend } from "../registry.js";
import { depthText } from "./mash.js";
import { startSplits } from "./splits.js";
import { icon } from "../../icons.js";

const SRC = { learned: "learned from your brews", profile: "profile", recipe: "recipe's equipment" };
export function renderVolumes() {
  const el = $("#volexp"); if (!el) return;
  const { eq, sources, profile } = equipmentFor(S.cur), vols = expectedVolumes(eq, S.cur.recipe?.boil_min);
  const learnedUsed = Object.entries(sources).filter(([, s]) => s === "learned").map(([k]) => LEARNABLE[k].label.toLowerCase());
  el.innerHTML = vols ? `Expected from ${esc(profile?.name || S.cur.recipe?.equipment || "equipment profile")}: ${esc(qty("volume", vols.pre))} pre-boil − ${esc(qty("volume", vols.boiloff))} boil-off = <b>${esc(qty("volume", vols.post))} post-boil</b> − ${esc(qty("volume", vols.cooling))} cooling shrink − ${esc(qty("volume", vols.trub))} kettle & chiller loss = <b>${esc(qty("volume", vols.fermenter))}</b> into the fermenter.
      <br><span class="note">Boil-off: ${esc(SRC[sources.boil_off])} · kettle loss: ${esc(SRC[sources.kettle_loss])}${learnedUsed.length ? "" : profile ? " · learned numbers can be switched on in Settings › Equipment" : ""}</span>`
    : `No equipment profile for this brew. Import the BeerXML, or pick a profile, to get expected volumes from boil-off and losses.`;
}
extend("brew.card", { id: "knockout", order: 80, stage: "day", chip: "Knockout",
  render({ b, open }) {
    return `<details class="card" ${open ? "open" : ""}><summary>${icon("chill")}Knockout</summary>
    <div class="grid">
      ${field("knockout.expected.gal", "Expected post-boil", { unit: "gal", ph: unitField("gal").show(plannedVolumes(b).post) ?? "" })}
      ${field("knockout.expected.og", "Expected OG", { sg: true })}
      ${field("knockout.gal", "Post-boil volume", { unit: "gal", calc: "koin" })}
      ${field("knockout.og", "OG", { sg: true, calc: "bh" })}
      ${field("knockout.fermenter_gal", "Into fermenter", { unit: "gal", ph: "optional" })}
    </div>
    <div id="volexp" class="note mt"></div>
    ${b.splits?.length ? "" : `<div class="btns mt"><button class="btn sm" id="splitstart" data-test="split-start">Split into separate beers</button></div>`}
  </details>`;
  },
  bind() { renderVolumes(); const el = $("#splitstart"); if (el) el.onclick = () => startSplits(S.cur); } });
extend("brew.refresh", { id: "knockout", run() {
  setCalc("bh", S.calc.house_eff ? `brewhouse ${S.calc.house_eff}%` : "");
  setCalc("koin", depthText(S.cur.knockout?.gal, "kettle"));
} });
