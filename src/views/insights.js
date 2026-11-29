/* Insights tab: metrics across all brew days, plus brewing history (moved from Tools) */
import { filterBrews, recipeFamilies } from "../core/insights.js";
import { Config } from "../data/config.js";
import { Store } from "../data/store.js";
import { extensions } from "../features/registry.js";
import { insErr } from "../features/insights/ui.js";
import { S } from "../state.js";
import { $, esc, lsGet, lsSet } from "../util.js";
import { openBrew } from "./brews.js";

export async function viewInsights() {
  const m = $("#main");
  m.innerHTML = `<div class="card"><h2>Insights</h2><p class="note" id="insload">Loading your brews…</p></div>`;
  const all = await Store.loadAll((d, n) => { const el = $("#insload"); if (el && n > 20) el.textContent = `Loading your brews… ${d} of ${n}`; });
  if (S.tab !== "insights") return;
  S.insAll = all; drawInsights();
}

/* The filters, then every section features register (src/features/insights/) */
export function drawInsights() {
  const all = S.insAll || [], aliases = Config.get("brewday").name_aliases || {}, sections = extensions("insights.section");
  const flt = lsGet("insFilter", {}), open = lsGet("insOpen", Object.fromEntries(sections.map(s => [s.id, !!s.open])));
  const years = [...new Set(all.map(b => +(b.date || "").slice(0, 4)).filter(Boolean))].sort((a, b) => a - b);
  const systems = [...new Set(all.map(b => b.system || "manual"))].sort();
  const fams = recipeFamilies(all, aliases);
  const brews = filterBrews(all, flt, aliases), allDated = filterBrews(all, {}, aliases), ph = Config.get("ph-model");
  const sysName = id => id === "manual" ? "Manual / not recorded" : Config.get("equipment")?.systems?.find?.(s => s.id === id)?.name || id;
  const ctx = { all, brews, flt, aliases, ph, sysName };
  const sel = (id, label, opts, v) => `<div class="f"><label>${label}</label><select id="${id}"><option value="">${id === "if-recipe" ? "All recipes" : id === "if-system" ? "All systems" : "Any"}</option>${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(v ?? "") === String(k) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
  const body = Object.fromEntries(sections.map(s => { try { return [s.id, s.render(ctx)]; } catch (e) { console.error(e); return [s.id, insErr(e)]; } }));
  $("#main").innerHTML = `<div class="card" data-test="insights-filters"><h2>Insights <span class="sub">${brews.length} of ${allDated.length} brew days</span></h2>
      <div class="grid">${sel("if-from", "From", years.map(y => [y, y]), flt.from)}${sel("if-to", "To", years.map(y => [y, y]), flt.to)}
        ${sel("if-system", "System", systems.map(s => [s, sysName(s)]), flt.system)}${sel("if-recipe", "Recipe", fams.map(f => [f.name, `${f.name} (${f.n})`]), flt.recipe)}</div>
      ${Object.values(flt).some(Boolean) ? `<div class="btns mt"><button class="btn sm" id="if-clear">Clear filters</button></div>` : ""}</div>
    ${sections.map(s => `<details class="card ins" data-sec="${esc(s.id)}" data-test="ins-${esc(s.id)}" ${open[s.id] ? "open" : ""}><summary><h2>${esc(s.title)}</h2></summary>${body[s.id]}</details>`).join("")}`;
  const setF = (k, v) => { const f = lsGet("insFilter", {}); f[k] = v || null; lsSet("insFilter", f); drawInsights(); };
  [["if-from", "from"], ["if-to", "to"], ["if-system", "system"], ["if-recipe", "recipe"]].forEach(([id, k]) => $("#" + id).onchange = e => setF(k, e.target.value));
  const clr = $("#if-clear"); if (clr) clr.onclick = () => { lsSet("insFilter", {}); drawInsights(); };
  $("#main").querySelectorAll("details.ins").forEach(d => d.addEventListener("toggle", () => { const o = lsGet("insOpen", {}); o[d.dataset.sec] = d.open; lsSet("insOpen", o); }));
  $("#main").querySelectorAll("[data-open]").forEach(x => x.onclick = e => { e.preventDefault(); openBrew(x.dataset.open); });
  for (const s of sections) s.bind?.($("#main"), ctx);
}
