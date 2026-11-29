/* Notes card */
import { commit, confirmRemove } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

export function renderNotes() {
  const n = S.cur.notes;
  $("#notes").innerHTML = n.length ? n.map((t, i) => `<div class="add"><textarea data-note="${i}" rows="${Math.min(6, Math.ceil(String(t).length / 60) || 1)}" style="flex:1">${esc(t)}</textarea><button class="btn sm" data-notedel="${i}" aria-label="Remove">✕</button></div>`).join("") : `<p class="note">No notes yet.</p>`;
  $("#notes").querySelectorAll("[data-note]").forEach(el => el.onchange = () => { n[+el.dataset.note] = el.value.trim(); commit(); });
  $("#notes").querySelectorAll("[data-notedel]").forEach(el => el.onclick = async () => { const t = String(n[+el.dataset.notedel]);
    if (await confirmRemove(`the note “${t.length > 40 ? t.slice(0, 40) + "…" : t}”`, () => n.splice(+el.dataset.notedel, 1))) renderNotes(); });
}
extend("brew.card", { id: "notes", order: 120, stage: "after", chip: "Notes",
  render() {
    return `<details class="card" open><summary>${icon("note")}Notes</summary>
    <div id="notes"></div>
    <div class="btns mt"><textarea id="noten" rows="2" placeholder="Anything worth remembering next time…" style="flex:1"></textarea><button class="btn sm" id="noteadd">Add</button></div>
  </details>`;
  },
  bind() {
    renderNotes();
    $("#noteadd").onclick = () => { const t = $("#noten").value.trim(); if (!t) return; S.cur.notes.push(t); commit(); renderNotes(); $("#noten").value = ""; };
  } });
