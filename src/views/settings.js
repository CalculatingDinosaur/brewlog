/* Settings: assembled from the sections features register (src/features/settings/) */
import { unitField } from "../core/units.js";
import { Config } from "../data/config.js";
import { LocalDB } from "../data/localdb.js";
import { LS, PREVIEW } from "../env.js";
import { extensions, failedCard, safely } from "../features/registry.js";
import { ask, toast } from "../ui.js";
import { $, esc, getp, lsSet, num, setp } from "../util.js";

/* an input bound to a settings file value: data-cfg="file|path" */
export function cfgInput(file, path, label, opt = {}) {
  const uf = unitField(opt.unit), raw = getp(Config.get(file), path), v = uf && raw != null && raw !== "" ? uf.show(raw) : raw;
  return `<div class="f ${opt.wide ? "wide" : ""}"><label>${esc(label)}</label><div class="row"><input ${opt.text ? "" : 'inputmode="decimal"'} data-cfg="${esc(file)}|${esc(path)}" ${opt.text ? 'data-text="1"' : ""} ${uf ? `data-u="${esc(opt.unit)}"` : ""} value="${esc(v ?? "")}" placeholder="${esc(opt.ph || "")}">${opt.unit ? `<span class="u">${esc(uf ? uf.label : opt.unit)}</span>` : ""}</div>${opt.hint ? `<div class="prev">${esc(opt.hint)}</div>` : ""}</div>`;
}
export function bindCfg(root, after) {
  root.querySelectorAll("[data-cfg]").forEach(el => el.onchange = () => {
    const [file, path] = el.dataset.cfg.split("|");
    let v = el.type === "checkbox" ? el.checked : el.dataset.text ? (el.value.trim() || null) : num(el.value);
    if (el.dataset.u && v != null) v = unitField(el.dataset.u)?.store(v) ?? v;
    setp(Config.get(file), path, v); Config.save(file); lsSet("calib", null); toast("Saved"); after?.();
  });
}
export function openCard(word) { [...document.querySelectorAll("details.card")].find(d => d.querySelector("summary")?.textContent.includes(word))?.setAttribute("open", ""); }
export function viewSettings() {
  const sections = extensions("settings.section");
  $("#main").innerHTML = `
    ${PREVIEW ? `<div class="card"><h2>Preview mode</h2><p class="note">A test copy loaded with your brews and settings. Storage is switched off; changes stay in this browser. <button class="btn sm" id="resetprev">Reset preview</button></p></div>` : ""}
    ${sections.map(s => safely(() => s.render(), failedCard(s.id))).join("\n")}`;
  const m = $("#main"), redraw = word => { viewSettings(); if (word) openCard(word); };
  bindCfg(m, () => { for (const s of sections) s.onConfigChange?.(); });
  for (const s of sections) safely(() => s.bind?.(m, redraw));
  $("#resetprev") && ($("#resetprev").onclick = async () => { if (!await ask("Clear everything you've entered in the preview?", { ok: "Reset" })) return;
    try { Object.keys(localStorage).filter(k => k.startsWith(LS)).forEach(k => localStorage.removeItem(k)); } catch {}
    await Promise.all(["brews", "bases", "meta", "files"].map(st => LocalDB.clear(st)));
    location.reload(); });
}
