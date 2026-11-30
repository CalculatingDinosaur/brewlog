/* Insights › Connections: each recipe's versions with what changed and what moved, and near-identical grain bills
   under different names (often the same beer, renamed) */
import { lineages, lineageOf, twinsUnderOtherNames } from "../../core/connections.js";
import { mashEffOf } from "../../core/derive.js";
import { esc, verHTML } from "../../util.js";
import { changesText, outcomeText, similarParts } from "../brew/family.js";
import { insEmpty, insOpener } from "./ui.js";
import { extend } from "../registry.js";

const who = b => `${b.batch ? "#" + esc(b.batch) + " " : ""}${esc(b.name)}${verHTML(b.version)} <span class="note">· ${esc(b.date || "undated")}</span>`;
function connectionsHTML(brews, aliases) {
  const fams = lineages(brews, { aliases }), twins = twinsUnderOtherNames(brews, { aliases });
  if (!fams.length && !twins.length) return insEmpty("rebrewed recipes");
  return `${fams.length ? `<h3 class="h3">Recipe lineages <span class="n">${fams.length} recipes brewed 3+ times</span></h3>
    <p class="note">Each version with what changed from the one before, and how it turned out. Tap a brew to open it.</p>
    ${fams.slice(0, 30).map(f => { const line = lineageOf(f.brews[0], brews, { aliases, effOf: mashEffOf });
      return `<details class="rb" data-test="lineage-family"><summary><b>${esc(f.name)}</b> <span class="note">${line.length} brews · ${esc((f.brews[0].date || "").slice(0, 4))}–${esc((f.brews.at(-1).date || "").slice(0, 4))}</span></summary>
        <ol class="fam-list">${line.map(x => `<li ${insOpener(x.brew.id)} class="click"><div>${who(x.brew)}</div>${x.changes.length ? `<div class="note">${changesText(x.changes)}</div>` : ""}${outcomeText(x.outcome) ? `<div class="note">${outcomeText(x.outcome)}</div>` : ""}</li>`).join("")}</ol></details>`; }).join("")}` : ""}
    ${twins.length ? `<h3 class="h3">Near-identical beers, different names</h3><p class="note">Brews with near-identical grain bills, hops and bitterness that count as different recipes. Often the same beer renamed; if so, a name alias would link them.</p>
      <ul class="fam-list" data-test="twins">${twins.map(t => `<li><div><span ${insOpener(t.a.id)} class="click">${who(t.a)}</span><br><span ${insOpener(t.b.id)} class="click">${who(t.b)}</span></div><span class="note">${Math.round(t.sim * 100)}% similar<br>${esc(similarParts(t))}</span></li>`).join("")}</ul>` : ""}`;
}
extend("insights.section", { id: "connections", title: "Connections", order: 85, open: false, render: c => connectionsHTML(c.brews, c.aliases) });
