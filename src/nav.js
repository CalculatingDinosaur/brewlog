import { titleHTML } from "./brew.js";
import { showRename } from "./editing.js";
import { showSync } from "./data/store.js";
import { S } from "./state.js";
import { $ } from "./util.js";
import { viewBrew } from "./views/brew.js";
import { viewBrews } from "./views/brews.js";
import { viewSettings } from "./views/settings.js";
import { viewInsights } from "./views/insights.js";
import { viewTools } from "./views/tools.js";

/* ============================================================ views */
export function go(t) {
  document.querySelectorAll("[data-tab-only]").forEach(e => { if (e.dataset.tabOnly !== t) { e.remove(); document.body.classList.remove("has-" + e.id); } });   // bars that belong to one tab
  S.tab = t; document.querySelectorAll("nav.tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); render(); scrollTo(0, 0); }
document.querySelectorAll("nav.tabs button").forEach(b => b.onclick = () => go(b.dataset.tab));
export function render() {
  const onBrew = S.tab === "brew" && !!S.cur;
  $("#title").innerHTML = onBrew ? titleHTML(S.cur) : "BrewLog";
  showRename(onBrew);
  ({ brews: viewBrews, brew: viewBrew, tools: viewTools, insights: viewInsights, settings: viewSettings })[S.tab]();
  showSync();
}
