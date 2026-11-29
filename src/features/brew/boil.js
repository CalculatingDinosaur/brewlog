/* Boil card: additions in boil order, tap a time to change it, check off as added; boil timer */
import { parseAddition, sortAdditions } from "../../core/additions.js";
import { commit, confirmRemove } from "../../editing.js";
import { S } from "../../state.js";
import { ask } from "../../ui.js";
import { $, esc, hhmm, num } from "../../util.js";
import { renderCalcs } from "../../views/brew.js";
import { hopAmount, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* a logged addition's amount: recipe hops in the hop unit (Settings › Units), anything else as written */
function addAmount(x) {
  const hop = (S.cur.recipe?.hops || []).some(h => String(h.name || "").toLowerCase() === String(x.name || "").toLowerCase());
  return hop ? hopAmount(x.amount, x.unit) : { amount: x.amount, unit: x.unit };
}
export function renderAdds() {
  const a = S.cur.boil.additions = sortAdditions(S.cur.boil.additions);
  $("#adds").innerHTML = a.map((x, i) => `<div class="add" data-test="addition"><input type="checkbox" data-add="${i}" ${x.done_at ? "checked" : ""} aria-label="Added">
    <span class="t">${x.amount != null ? `<b>${esc(addAmount(x).amount)}${esc(addAmount(x).unit || "")}</b> ` : ""}${esc(x.name)}${x.note ? ` <span class="note">${esc(x.note)}</span>` : ""}</span>
    <button class="tm linkish" data-addtime="${i}" aria-label="Change time">${x.time_min ? esc(x.time_min) + " min" : x.time_min === 0 ? esc(x.stage || "Flameout") : x.stage ? esc(x.stage) : "set time"}${x.done_at ? "<br>✓ " + esc(x.done_at) : ""}</button>
    <button class="btn sm" data-adddel="${i}" aria-label="Remove">✕</button></div>`).join("") || `<p class="note">No additions.</p>`;
  $("#adds").querySelectorAll("[data-add]").forEach(el => el.onchange = () => { a[+el.dataset.add].done_at = el.checked ? hhmm() : null; commit(); renderAdds(); });
  $("#adds").querySelectorAll("[data-addtime]").forEach(el => el.onclick = async () => { const x = a[+el.dataset.addtime];
    const v = await ask(`Minutes left in the boil for ${x.name}? (0 = flameout, blank = no time)`, { input: true, ok: "Save", value: x.time_min ?? "" });
    if (v === null) return;
    x.time_min = v === "" ? null : num(v); x.stage = x.time_min === 0 ? (x.stage || "Flameout/whirlpool") : null; commit(); renderAdds(); });
  $("#adds").querySelectorAll("[data-adddel]").forEach(el => el.onclick = async () => { const x = a[+el.dataset.adddel];
    if (await confirmRemove(`${x.amount != null ? x.amount + (x.unit || "") + " " : ""}${x.name}`, () => a.splice(+el.dataset.adddel, 1))) { renderAdds(); renderCalcs(); } });
}
export function boilTick() {
  clearInterval(boilTick.h);
  const el = $("#boiltimer"); if (!el || !S.cur?.boil?.started_at) return;
  const len = S.cur.recipe?.boil_min || 60;
  const upd = () => { const left = len * 60 - (Date.now() - new Date(S.cur.boil.started_at)) / 1000;
    el.textContent = left > 0 ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} left` : "done"; };
  upd(); boilTick.h = setInterval(upd, 1000);
}
extend("brew.card", { id: "boil", order: 70, stage: "day", chip: "Boil",
  render: ({ open }) => `<details class="card" ${open ? "open" : ""}><summary>${icon("boil")}Boil <span class="timer" id="boiltimer" style="margin-left:6px"></span></summary>
    <div id="adds"></div>
    <div class="btns" style="margin-top:8px;flex-wrap:nowrap"><input id="addn" placeholder="Addition, e.g. ${unitOf("hops") === "oz" ? "0.5oz" : "15g"} Citra" style="flex:1"><input id="addmin" inputmode="numeric" placeholder="min" aria-label="Minutes left" style="width:64px"><button class="btn sm" id="addadd">Add</button></div>
  </details>`,
  bind() {
    renderAdds(); boilTick();
    $("#addadd").onclick = () => { const x = parseAddition($("#addn").value, $("#addmin").value.trim()); if (!x) return;
      S.cur.boil.additions.push(x); commit(); renderAdds(); $("#addn").value = ""; $("#addmin").value = ""; };
  } });
