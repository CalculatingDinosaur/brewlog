/* Tasting card: quick scores and notes, whenever you taste it (no reminders) */
import { commit, confirmRemove } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc, today } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* ---------- tasting notes ---------- */
const SCALES = [["aroma", "Aroma"], ["flavor", "Flavor"], ["mouthfeel", "Body"], ["clarity", "Clarity"]];
let draft = null;
export function renderTasting() {
  const b = S.cur, list = b.tasting = b.tasting || [];
  const el = $("#tasting"); if (!el) return;
  draft = draft && draft.id === b.id ? draft : { id: b.id, t: { date: today(), overall: null, aroma: null, flavor: null, mouthfeel: null, clarity: null, again: null, notes: "" } };
  const t = draft.t, seg = (k, n = 5) => `<div class="seg" data-k="${k}">${Array.from({ length: n }, (_, i) => `<button type="button" data-v="${i + 1}" class="${t[k] === i + 1 ? "on" : ""}">${i + 1}</button>`).join("")}</div>`;
  el.innerHTML = `${list.length ? `<div class="list">${list.map((x, i) => `<div class="item" data-test="tasting"><div class="t"><b>${x.overall ? "★".repeat(x.overall) + "☆".repeat(5 - x.overall) : "–"} <span class="note">${esc(x.date)}</span></b>
        <span>${SCALES.filter(([k]) => x[k]).map(([k, l]) => `${l} ${x[k]}`).join(" · ")}${x.again ? ` · brew again: ${esc(x.again)}` : ""}</span>${x.notes ? `<span>${esc(x.notes)}</span>` : ""}</div><button class="btn sm" data-tdel="${i}" aria-label="Remove">✕</button></div>`).join("")}</div>` : ""}
    <div class="tform">
      <div class="f"><label>Date</label><input type="date" id="tdate" value="${esc(t.date)}"></div>
      <div class="f"><label>Overall</label><div class="stars" data-k="overall">${[1, 2, 3, 4, 5].map(v => `<button type="button" data-v="${v}" aria-label="${v} stars">${t.overall >= v ? "★" : "☆"}</button>`).join("")}</div></div>
      ${SCALES.map(([k, l]) => `<div class="f"><label>${l} <span class="note">1 poor · 5 great</span></label>${seg(k)}</div>`).join("")}
      <div class="f"><label>Brew it again?</label><div class="seg" data-k="again">${["yes", "maybe", "no"].map(v => `<button type="button" data-v="${v}" class="${t.again === v ? "on" : ""}">${v}</button>`).join("")}</div></div>
      <div class="f wide"><label>Notes</label><textarea id="tnotes" rows="2" placeholder="What stood out? (the keyboard mic works here)">${esc(t.notes)}</textarea></div>
      <div class="btns"><button class="btn pri sm" id="tsave">Save tasting</button></div>
    </div>`;
  el.querySelectorAll("[data-k] [data-v]").forEach(btn => btn.onclick = () => {
    const k = btn.parentElement.dataset.k, v = k === "again" ? btn.dataset.v : +btn.dataset.v;
    t.notes = $("#tnotes").value; t.date = $("#tdate").value || t.date;
    t[k] = t[k] === v ? null : v; renderTasting(); });
  $("#tsave").onclick = () => {
    t.notes = $("#tnotes").value.trim(); t.date = $("#tdate").value || today();
    if (!t.overall && !SCALES.some(([k]) => t[k]) && !t.again && !t.notes) return;
    list.push({ ...t, notes: t.notes || null }); list.sort((a, c) => (a.date || "").localeCompare(c.date || ""));
    draft = null; commit(); renderTasting(); };
  el.querySelectorAll("[data-tdel]").forEach(btn => btn.onclick = async () => {
    const i = +btn.dataset.tdel; if (await confirmRemove(`the ${list[i].date} tasting`, () => list.splice(i, 1))) renderTasting(); });
}

extend("brew.card", { id: "tasting", order: 110, stage: "after", chip: "Tasting",
  render: ({ b }) => `<details class="card" id="tastecard" data-test="tasting-card" ${b.tasting.length ? "open" : ""}><summary>${icon("glass")}Tasting${b.tasting.length ? ` <span class="note" style="font-weight:400">${b.tasting.length}</span>` : ""}</summary><div id="tasting"></div></details>`,
  bind() { renderTasting(); } });
