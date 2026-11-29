import { recompute, withSections, titleHTML } from "./brew.js";
import { GRAVITY_UNITS, defaultUnit, gravityCfg, readEntry, toSG } from "./core/gravity.js";
import { Config } from "./data/config.js";
import { Store } from "./data/store.js";
import { S } from "./state.js";
import { unitField } from "./core/units.js";
import { icon } from "./icons.js";
import { ask, toast } from "./ui.js";
import { $, esc, fsg, getp, lsSet, num, setp } from "./util.js";
import { renderCalcs, viewBrew } from "./views/brew.js";

/* ============================================================ form widgets, undo */
export function setCurrent(b) { S.cur = b ? withSections(b) : b; if (S.cur) recompute(S.cur); S.undo = []; S.redo = []; S.lastSnap = S.cur ? JSON.stringify(S.cur) : null; lsSet("current", S.cur?.id ?? null); }
/* Undo/redo: snapshots of the whole brew. A new edit after undoing clears the redo steps. */
export function undo() {
  if (!S.undo.length) return toast("Nothing to undo");
  S.redo.push(S.lastSnap); S.cur = JSON.parse(S.undo.pop()); S.lastSnap = JSON.stringify(S.cur); Store.saveLocal(S.cur); viewBrew();
  toast("Undone", 4000, { label: "Redo", fn: redo });
}
export function redo() {
  if (!S.redo.length) return toast("Nothing to redo");
  S.undo.push(S.lastSnap); S.cur = JSON.parse(S.redo.pop()); S.lastSnap = JSON.stringify(S.cur); Store.saveLocal(S.cur); viewBrew();
  toast("Redone", 3000, { label: "Undo", fn: undo });
}
export function updUndo() {
  const u = $("#undo"), d = $("#redo");
  if (u) { u.disabled = !S.undo.length; u.textContent = S.undo.length ? `↶ Undo (${S.undo.length})` : "↶ Undo"; }
  if (d) { d.disabled = !S.redo.length; d.textContent = S.redo.length ? `↷ Redo (${S.redo.length})` : "↷ Redo"; }
}
export async function confirmRemove(label, fn) {
  if (!await ask(`Remove ${label}?`, { ok: "Remove" })) return false;
  fn(); commit(); toast(`Removed ${label}`, 4000, { label: "Undo", fn: undo }); return true;
}
export function field(path, label, opt = {}) {
  const uf = unitField(opt.unit), shown = x => uf && x != null && x !== "" ? uf.show(x) : x;
  const v = shown(getp(S.cur, path));
  const pv = opt.noPrev ? null : shown(getp(S.prev, opt.prevPath || path));
  const unit = opt.unit ? `<span class="u">${esc(uf ? uf.label : opt.unit)}</span>` : "";
  const prevTxt = pv != null && pv !== "" ? `<div class="prev">prev <b>${esc(opt.sg ? fsg(pv) : pv)}</b> ${esc(S.prev?.date || "")}</div>` : "";
  let input;
  if (opt.sg) {
    /* opens on the unit you read in (Settings › Gravity readings); a reading taken in Brix or °P is shown as read, with its SG under it */
    const raw = S.cur.readings?.[path], unitNow = raw ? raw.unit : v != null ? "sg" : defaultUnit(path, gravityCfg(Config.get("brewday")));
    input = `<div class="row"><input inputmode="decimal" data-p="${esc(path)}" data-sg="1" value="${esc(raw ? raw.value : v == null ? "" : fsg(v))}" placeholder="${unitNow === "sg" ? "1.0__" : esc(GRAVITY_UNITS[unitNow])}">
      <select class="unit" data-sgunit="${esc(path)}" aria-label="Unit">${Object.entries(GRAVITY_UNITS).map(([k, n]) => `<option value="${k}" ${k === unitNow ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div class="prev" data-sgnote="${esc(path)}">${raw ? sgNote(raw, v) : ""}</div>`;
  } else if (opt.text) {
    input = `<input data-p="${path}" data-text="1" value="${esc(v ?? "")}" placeholder="${esc(opt.ph || "")}">`;
  } else if (opt.date) {
    input = `<input type="date" data-p="${path}" data-text="1" value="${esc(v ?? "")}">`;
  } else {
    input = `<div class="row"><input inputmode="decimal" data-p="${esc(path)}" ${uf ? `data-u="${esc(opt.unit)}"` : ""} value="${esc(v ?? "")}" placeholder="${esc(opt.ph || "")}">${unit}</div>`;
  }
  return `<div class="f ${opt.wide ? "wide" : ""}"><label>${esc(label)}</label>${input}${prevTxt}${opt.calc ? `<div class="calc" data-calc="${opt.calc}"></div>` : ""}</div>`;
}
const sgNote = (raw, sg) => `${esc(raw.value)} ${esc(GRAVITY_UNITS[raw.unit])} → <b>${fsg(sg)}</b>${raw.unit === "brix" ? ` <span class="note">(correction ${esc(raw.wcf)})</span>` : ""}`;
/* a gravity box: SG goes in the brew's field; a Brix or °P reading is also kept as read (brew.readings) */
function gravityEntry(root, el, typed) {
  const path = el.dataset.p, cfg = gravityCfg(Config.get("brewday")), pick = [...root.querySelectorAll("[data-sgunit]")].find(s => s.dataset.sgunit === path);
  const note = [...root.querySelectorAll("[data-sgnote]")].find(s => s.dataset.sgnote === path);
  const { unit, value } = readEntry(typed, pick?.value || "sg", defaultUnit(path, cfg));
  const sg = toSG(value, unit, cfg.refractometer_wcf);
  if (unit === "sg" || sg == null) { if (S.cur.readings) { delete S.cur.readings[path]; if (!Object.keys(S.cur.readings).length) delete S.cur.readings; } }
  else (S.cur.readings = S.cur.readings || {})[path] = { value, unit, wcf: unit === "brix" ? cfg.refractometer_wcf : null };
  el.value = sg == null ? "" : unit === "sg" ? fsg(sg) : value; if (pick) pick.value = unit;
  if (note) note.innerHTML = unit !== "sg" && sg != null ? sgNote(S.cur.readings[path], sg) : "";
  return sg;
}
/* rename the open brew (the header's pencil): name and version; its id and file stay the same */
export async function renameBrew() {
  if (!S.cur) return;
  const r = await ask("Edit brew name", { ok: "Save", fields: [{ id: "name", label: "Name", value: S.cur.name }, { id: "version", label: "Version", value: S.cur.version ?? "", ph: "optional, e.g. 1.0" }] });
  if (!r) return;
  if (!r.name) return toast("A brew needs a name");
  const version = r.version.replace(/^v(?=\d)/i, "").slice(0, 40) || null;   // "v1.0" and "1.0" both mean version 1.0
  if (r.name === S.cur.name && version === (S.cur.version ?? null)) return;
  S.cur.name = r.name.slice(0, 120); S.cur.version = version; commit();
  $("#title").innerHTML = titleHTML(S.cur);
}
/* the pencil shows only while a brew is open */
export function showRename(on) {
  const rn = $("#rename"); if (!rn) return;
  rn.hidden = !on; if (!rn.firstChild) rn.innerHTML = icon("pencil"); rn.onclick = renameBrew;
}
export function bindInputs(root) {
  root.querySelectorAll("[data-sgunit]").forEach(s => s.addEventListener("change", () => {   // changing the unit re-reads what's in the box
    const el = [...root.querySelectorAll("[data-p]")].find(x => x.dataset.p === s.dataset.sgunit);
    if (el && el.value.trim()) el.dispatchEvent(new window.Event("change"));
    else if (el) el.placeholder = s.value === "sg" ? "1.0__" : GRAVITY_UNITS[s.value];
  }));
  root.querySelectorAll("[data-p]").forEach(el => {
    el.addEventListener("change", () => {
      let v = el.dataset.text ? (el.value.trim() || null) : num(el.value);
      if (el.dataset.sg) v = gravityEntry(root, el, v);
      else if (el.dataset.u && v != null) v = unitField(el.dataset.u)?.store(v) ?? v;
      setp(S.cur, el.dataset.p, v); commit();
      if (el.dataset.p === "date") $("#title").innerHTML = titleHTML(S.cur);
    });
  });
}
/* Leaving the app (switching apps, locking the phone, closing the tab): finish the box you're typing in — as if you'd tapped out of it —
   then save at once, so a value typed but not yet "entered" isn't lost if the phone closes the app in the background. */
function saveBeforeLeaving() {
  const a = document.activeElement;
  if (a && a.matches?.("input, textarea")) { a.dispatchEvent(new window.Event("change")); a.blur(); }   // not every browser fires "change" on its own here
  if (S.commitT && S.cur) { clearTimeout(S.commitT); S.commitT = null; Store.saveLocal(S.cur); }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveBeforeLeaving(); });
addEventListener("pagehide", saveBeforeLeaving);
export function commit() {
  recompute(S.cur);
  const now = JSON.stringify(S.cur);
  if (S.lastSnap != null && now !== S.lastSnap) { S.undo.push(S.lastSnap); if (S.undo.length > 80) S.undo.shift(); S.redo = []; }
  S.lastSnap = now; updUndo();
  renderCalcs(); clearTimeout(S.commitT); S.commitT = setTimeout(() => { S.commitT = null; Store.saveLocal(S.cur); }, 400);
}
