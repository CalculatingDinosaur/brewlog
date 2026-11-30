/* "Compared with": which brew this one is compared with (the grey "prev" values, Last time, the tiles).
   Automatic by default (the newest earlier brew of the same recipe); tap to pick any brew, with same-name suggestions first
   and a search over all of them. The choice is saved on the brew (compare_with), so every device compares the same way. */
import { autoCompareId, compareIdOf, compareSuggestions, previousOf } from "../../brew.js";
import { Store } from "../../data/store.js";
import { commit } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc, verHTML } from "../../util.js";
import { viewBrew } from "../../views/brew.js";
import { extend } from "../registry.js";

const label = e => `${e.batch ? "#" + esc(e.batch) + " " : ""}${esc(e.name)}${verHTML(e.version)} <span class="note">· ${esc(e.date || "undated")}</span>`;
const haystack = e => `${e.name} ${e.version ? "v" + e.version : ""} ${e.date || ""} #${e.batch ?? ""}`.toLowerCase();

function rowsHTML(b, q) {
  const sugg = compareSuggestions(b), suggIds = new Set(sugg.map(e => e.id)), cur = compareIdOf(b);
  const later = e => (e.date || "") > (b.date || "9999") ? ` <span class="note">(later)</span>` : "";
  const row = e => `<button class="cmprow ${e.id === cur ? "on" : ""}" data-cmp="${esc(e.id)}">${label(e)}${later(e)}${q && suggIds.has(e.id) ? ` <span class="note">· suggested</span>` : ""}</button>`;
  if (!q) return `${sugg.length ? `<div class="note cmph">Suggested · same recipe</div>${sugg.slice(0, 15).map(row).join("")}` : `<p class="note">No other brews with this name. Search to pick any brew.</p>`}
    <div class="note cmph">Or</div>
    <button class="cmprow ${b.compare_with ? "" : "on"}" data-cmp="">Automatic <span class="note">· newest earlier brew of this recipe</span></button>
    <button class="cmprow ${b.compare_with === "none" ? "on" : ""}" data-cmp="none">No comparison</button>`;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = Store.index.brews.filter(e => e.id !== b.id && words.every(w => haystack(e).includes(w)));
  hits.sort((a, c) => (suggIds.has(c.id) - suggIds.has(a.id)) || (c.date || "").localeCompare(a.date || ""));
  return hits.length ? hits.slice(0, 40).map(row).join("") + (hits.length > 40 ? `<p class="note">${hits.length - 40} more — keep typing to narrow it down</p>` : "") : `<p class="note">No brews match.</p>`;
}

/* pick what to compare with: an id, "none", or "" for automatic */
export async function setCompare(choice) {
  const b = S.cur; if (!b) return;
  b.compare_with = choice || null; if (!b.compare_with) delete b.compare_with;
  commit(); S.prev = await previousOf(b); viewBrew();
}

extend("brew.header", { id: "compare", order: 0,
  render({ b, prev }) {
    const chosen = b.compare_with && b.compare_with !== "none" && compareIdOf(b) === b.compare_with;
    const what = b.compare_with === "none" ? "nothing" : prev ? `${prev.batch ? "#" + esc(prev.batch) + " " : ""}${esc(prev.name)}${verHTML(prev.version)} · ${esc(prev.date || "undated")}` : "no earlier brew";
    return `<div class="compare mt" data-test="compare"><span class="note">Compared with</span>
      <button class="btn sm cmpbtn" id="cmpbtn" aria-expanded="false">${what} ▾</button>
      <span class="note">${chosen ? "your pick" : b.compare_with === "none" ? "" : autoCompareId(b) ? "automatic" : ""}</span>
      <div id="cmppanel" class="cmppanel" hidden><input id="cmpq" placeholder="Search all brews: name, year, #batch" autocomplete="off"><div id="cmplist"></div></div></div>`;
  } });
extend("brew.opened", { id: "compare", run() {
  const btn = $("#cmpbtn"), panel = $("#cmppanel"); if (!btn || !panel) return;
  const draw = () => { $("#cmplist").innerHTML = rowsHTML(S.cur, $("#cmpq").value.trim());
    $("#cmplist").querySelectorAll("[data-cmp]").forEach(el => el.onclick = () => setCompare(el.dataset.cmp)); };
  btn.onclick = () => { panel.hidden = !panel.hidden; btn.setAttribute("aria-expanded", String(!panel.hidden)); if (!panel.hidden) { draw(); $("#cmpq").focus(); } };
  $("#cmpq").oninput = draw;
} });
