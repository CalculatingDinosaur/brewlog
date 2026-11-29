/* Edit JSON (shown when Settings › Advanced › "Edit JSON on brews" is on): the brew's whole record in a text box.
   Nothing is saved unless it's valid JSON, passes the brew schema and keeps its id; you see what changed before saving,
   and Undo takes it back like any other edit. */
import { changeLine, checkBrewEdit } from "../../core/jsonedit.js";
import { withSections } from "../../brew.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { commit } from "../../editing.js";
import { S } from "../../state.js";
import { ask, toast } from "../../ui.js";
import { esc } from "../../util.js";
import { viewBrew } from "../../views/brew.js";
import { extend } from "../registry.js";

export const jsonEditorOn = () => !!Config.get("brewday").advanced?.json_editor;

function openJsonEditor(b) {
  const original = structuredClone(b), start = JSON.stringify(original, null, 2);
  const d = document.createElement("div"); d.className = "modal";
  d.innerHTML = `<div class="box wide" data-test="json-editor"><p><b>Edit JSON</b> <span class="note">· checked against the brew format before saving; the id can't change</span></p>
    <textarea id="jsont" rows="22" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Brew JSON">${esc(start)}</textarea>
    <div id="jsonerr" class="warn" data-test="json-problems"></div>
    <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn sm" id="jsonfmt">Tidy up</button><button class="btn" id="jsoncancel">Cancel</button><button class="btn pri" id="jsonsave">Save</button></div></div>`;
  document.body.appendChild(d);
  const ta = d.querySelector("#jsont"), err = d.querySelector("#jsonerr"), close = () => d.remove();
  ta.addEventListener("input", () => { err.innerHTML = ""; });
  d.querySelector("#jsonfmt").onclick = () => { try { ta.value = JSON.stringify(JSON.parse(ta.value), null, 2); err.innerHTML = ""; } catch (e) { err.textContent = `Not valid JSON: ${e.message}`; } };
  d.querySelector("#jsoncancel").onclick = async () => { if (ta.value === start || await ask("Discard your JSON edits?", { ok: "Discard" })) close(); };
  d.querySelector("#jsonsave").onclick = async () => {
    const r = checkBrewEdit(ta.value, original, Store.index.brews);
    if (r.problems.length) { err.innerHTML = `<p>Not saved:</p><ul>${r.problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`; return; }
    if (!r.changes.length) { close(); toast("No changes"); return; }
    const lines = r.changes.slice(0, 12).map(changeLine).join("\n") + (r.changes.length > 12 ? `\n…and ${r.changes.length - 12} more` : "");
    const warn = r.warnings.length ? `\n\n⚠ ${r.warnings.join("\n⚠ ")}` : "";
    if (!await ask(`Save ${r.changes.length} change${r.changes.length > 1 ? "s" : ""}?\n\n${lines}${warn}`, { ok: "Save" })) return;
    if (S.cur?.id !== original.id) { close(); return; }
    for (const k of Object.keys(S.cur)) delete S.cur[k];
    Object.assign(S.cur, withSections(r.value));
    commit(); close(); viewBrew(); toast("Saved — Undo takes it back");
  };
  ta.focus();
}

extend("brew.action", { id: "editjson", order: 35, label: "Edit JSON", show: () => jsonEditorOn(), run: b => openJsonEditor(b) });
