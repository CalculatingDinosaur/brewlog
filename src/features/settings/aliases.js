/* Settings › Name aliases (shown when Settings › Advanced › "Name aliases" is on): which brew names count as the same recipe.
   Linking two names joins them for comparisons, Family and Insights; names on screen never change. Suggestions come from
   brews with near-identical grain bills, hops and bitterness under different names. */
import { twinsUnderOtherNames } from "../../core/connections.js";
import { familyName } from "../../core/history.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { prevCache } from "../../brew.js";
import { toast } from "../../ui.js";
import { esc } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

export const aliasesOn = () => !!Config.get("brewday").advanced?.aliases;
const aliases = () => Config.get("brewday").name_aliases || {};
const fam = n => familyName(n, aliases()).toLowerCase();

/* suggested links: twins whose names don't already count as one recipe; the name brewed more often is the one kept */
function suggestions() {
  const count = {}; for (const e of Store.index.brews) count[fam(e.name)] = (count[fam(e.name)] || 0) + 1;
  return twinsUnderOtherNames(Store.all(), { aliases: aliases() }).filter(t => fam(t.a.name) !== fam(t.b.name)).slice(0, 8)
    .map(t => (count[fam(t.a.name)] || 0) >= (count[fam(t.b.name)] || 0) ? { from: t.b.name, to: t.a.name, sim: t.sim } : { from: t.a.name, to: t.b.name, sim: t.sim });
}
function save(next) {
  const bd = Config.get("brewday"); bd.name_aliases = next; Config.save("brewday"); prevCache.clear();
}

extend("settings.section", { id: "aliases", order: 84,
  render() {
    if (!aliasesOn()) return "";
    const al = aliases(), names = [...new Set(Store.index.brews.map(e => e.name))].sort((a, b) => a.localeCompare(b)), sug = suggestions();
    return `<details class="card" data-test="aliases-settings"><summary>${icon("steps")}Name aliases</summary>
      <p class="note">Names that count as the same recipe, for "Compared with", Family and Insights. Brews keep their own names on screen. A single word works too (colour → Color).</p>
      ${Object.keys(al).length ? `<ul class="fam-list" data-test="alias-list">${Object.entries(al).map(([k, v]) => `<li><div>Treat <b>${esc(k)}</b> as <b>${esc(v)}</b></div><span class="fam-act"><button class="btn sm" data-aliasdel="${esc(k)}" aria-label="Remove">✕</button></span></li>`).join("")}</ul>` : `<p class="note">No aliases yet.</p>`}
      <datalist id="brewnames">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="btns mt" style="align-items:center"><span class="note">Treat</span><input id="aliasfrom" list="brewnames" placeholder="this name" style="flex:1;min-width:140px">
        <span class="note">as</span><input id="aliasto" list="brewnames" placeholder="this name" style="flex:1;min-width:140px"><button class="btn sm pri" id="aliasadd">Link</button></div>
      ${sug.length ? `<h3 class="h3">Suggested <span class="note">near-identical beers under different names</span></h3><ul class="fam-list" data-test="alias-suggestions">
        ${sug.map((x, i) => `<li><div>${esc(x.from)} → <b>${esc(x.to)}</b> <span class="note">· ${Math.round(x.sim * 100)}% similar</span></div><span class="fam-act"><button class="btn sm" data-aliassug="${i}">Link</button></span></li>`).join("")}</ul>` : ""}
    </details>`;
  },
  bind(m, redraw) {
    if (!aliasesOn() || !m.querySelector("[data-test='aliases-settings']")) return;
    const again = () => redraw("Name aliases"), sug = suggestions();
    const link = (from, to) => {
      from = from.trim(); to = to.trim();
      if (!from || !to) return toast("Fill in both names");
      if (fam(from) === fam(to)) return toast("Those already count as the same recipe");
      save({ ...aliases(), [from.toLowerCase()]: to }); toast(`${from} now counts as ${to}`); again();
    };
    m.querySelector("#aliasadd").onclick = () => link(m.querySelector("#aliasfrom").value, m.querySelector("#aliasto").value);
    m.querySelectorAll("[data-aliassug]").forEach(el => el.onclick = () => { const x = sug[+el.dataset.aliassug]; if (x) link(x.from, x.to); });
    m.querySelectorAll("[data-aliasdel]").forEach(el => el.onclick = () => { const next = { ...aliases() }; delete next[el.dataset.aliasdel]; save(next); toast("Removed"); again(); });
  } });
