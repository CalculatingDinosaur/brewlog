/* Family card: this recipe's versions over time (what changed, and what moved), where its yeast came from and went,
   and the brews with the closest grain bills whatever they're called. Each can be opened or picked to compare with. */
import { lineageOf, relativesOf, yeastFamily } from "../../core/connections.js";
import { mashEffOf } from "../../core/derive.js";
import { qty } from "../../core/units.js";
import { titleHTML } from "../../brew.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { S } from "../../state.js";
import { esc, fsg } from "../../util.js";
import { extend } from "../registry.js";
import { setCompare } from "./compare.js";
import { icon } from "../../icons.js";

/* what changed since the version before, in the units chosen in Settings › Units */
export function changesText(changes) {
  const amt = c => c.kind === "grain" ? (v => qty("grain", v)) : (v => qty("hops", v));
  return changes.map(c => c.kind === "yeast" ? `yeast ${esc(c.from)} → ${esc(c.to)}`
    : c.change === "added" ? `+ ${esc(c.name)} ${esc(amt(c)(c.to))}`
    : c.change === "dropped" ? `− ${esc(c.name)}`
    : `${esc(c.name)} ${esc(amt(c)(c.from))} → ${esc(amt(c)(c.to))}`).join(" · ");
}
/* what went into a similarity score: "grain 95% · hops 60% · 35 vs 40 IBU" */
export function similarParts(m) {
  return [`grain ${Math.round(m.grain * 100)}%`, m.hops != null ? `hops ${Math.round(m.hops * 100)}%` : "", m.ibu?.[0] && m.ibu?.[1] ? `${Math.round(m.ibu[0])} vs ${Math.round(m.ibu[1])} IBU` : ""].filter(Boolean).join(" · ");
}
/* the results that moved: OG, ABV, mash efficiency, tasting */
export function outcomeText(o) {
  return [o.og ? `OG ${fsg(o.og)}` : "", o.abv != null ? `${o.abv}%` : "", o.eff != null ? `eff ${Math.round(o.eff)}%` : "", o.taste != null ? `★ ${o.taste}` : ""].filter(Boolean).join(" · ");
}

let memo = { key: null, value: null };
function familyOf(b) {
  const k = `${b.id}|${b.name}|${Store.version}|${JSON.stringify(Config.get("brewday").name_aliases || {})}`;   // aliases change who's family
  if (memo.key === k) return memo.value;
  const brews = Store.all().map(x => x.id === b.id ? b : x), aliases = Config.get("brewday").name_aliases || {};
  const value = { line: lineageOf(b, brews, { aliases, effOf: mashEffOf }), rel: relativesOf(b, brews, { aliases }), yeast: yeastFamily(b, brews) };
  memo = { key: k, value }; return value;
}
const brewLine = x => `${x.batch ? "#" + esc(x.batch) + " " : ""}${titleHTML(x)} <span class="note">· ${esc(x.date || "undated")}</span>`;
const actions = x => `<span class="fam-act"><a class="btn sm" href="#brew=${esc(x.id)}" target="_blank" rel="noopener" data-famopen="${esc(x.id)}">Open ↗</a><button class="btn sm" data-famcmp="${esc(x.id)}" ${S.prev?.id === x.id ? "disabled" : ""}>${S.prev?.id === x.id ? "Compared" : "Compare"}</button></span>`;

extend("brew.card", { id: "family", order: 125, stage: "after", chip: "Family",
  show: b => { const f = familyOf(b); return f.line.length > 1 || f.rel.length > 0 || !!f.yeast.parent || f.yeast.children.length > 0; },
  render({ b }) {
    const f = familyOf(b);
    const versions = f.line.length > 1 ? `<h3 class="h3">Versions of this recipe <span class="note">${f.line.length} brews</span></h3>
      <ol class="fam-list" data-test="lineage">${f.line.map(x => `<li class="${x.brew.id === b.id ? "on" : ""}"><div>${brewLine(x.brew)}${x.brew.id === b.id ? ` <span class="note">(this one)</span>` : ""}</div>
        ${x.changes.length ? `<div class="note">${changesText(x.changes)}</div>` : ""}${outcomeText(x.outcome) ? `<div class="note">${outcomeText(x.outcome)}</div>` : ""}
        ${x.brew.id === b.id ? "" : actions(x.brew)}</li>`).join("")}</ol>` : "";
    const y = f.yeast, yeast = y.parent || y.children.length ? `<h3 class="h3">Yeast</h3><ul class="fam-list" data-test="yeast-family">
      ${y.parent ? `<li><div>Came from ${brewLine(y.parent)}</div>${actions(y.parent)}</li>` : ""}
      ${y.children.map(c => `<li><div>Passed on to ${brewLine(c)}</div>${actions(c)}</li>`).join("")}</ul>` : "";
    const rel = f.rel.length ? `<h3 class="h3">Most similar beers <span class="note">by grain bill, hops and bitterness, whatever they're called</span></h3><ul class="fam-list" data-test="relatives">
      ${f.rel.map(r => `<li><div>${brewLine(r.brew)} <span class="note">· <b>${Math.round(r.sim * 100)}% similar</b>${r.sameRecipe ? " · same recipe" : ""}</span><div class="note">${esc(similarParts(r))}</div></div>${actions(r.brew)}</li>`).join("")}</ul>` : "";
    return `<details class="card" data-test="family-card"><summary>${icon("steps")}Family</summary>${versions}${yeast}${rel}
      <p class="note">Grain bills marked approximate aren't compared.</p></details>`;
  },
  bind() {
    document.querySelectorAll("[data-famcmp]").forEach(el => el.onclick = () => setCompare(el.dataset.famcmp));
  } });
