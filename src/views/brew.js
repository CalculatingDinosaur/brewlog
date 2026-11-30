/* The brew screen: a top card (date, status, favorite, undo/redo, key numbers) plus whatever features register
   (see src/features/registry.js). Each card lives in src/features/brew/. */
import { equipmentSwitch, processFor, calibration, previousOf, recompute, setStatus, titleHTML } from "../brew.js";
import { mashEffOf } from "../core/derive.js";
import { Store } from "../data/store.js";
import { bindInputs, commit, field, redo, setCurrent, showRename, undo, updUndo } from "../editing.js";
import { extensions, failedCard, safely } from "../features/registry.js";
import { MANUAL_ONLY_CARDS, effTargetIs } from "../core/process.js";
import { qty } from "../core/units.js";
import { ask } from "../ui.js";
import { resultsFor } from "../core/results.js";
import { defaultOpen, orderCards, STEP_CARD } from "../core/stage.js";
import { nextStepIndex } from "../core/timeline.js";
import { Config } from "../data/config.js";
import { S } from "../state.js";
import { $, esc, fmt, fsg, lsGet, setp } from "../util.js";

let ctx = null;
export function brewCtx() { return ctx; }
/* the card for the next brew-day step (while brewing) */
function currentCard(b) {
  if (b.status !== "brewing") return null;
  const evs = processFor(b).steps, i = nextStepIndex(evs, b.timeline || []);
  return STEP_CARD[evs[i]?.type] || (i >= evs.length ? "knockout" : null);
}
/* Which cards are open: by stage unless you've opened or closed one yourself on this brew (remembered until you leave it).
   When the next step moves to another card, that card opens. */
const cardState = { id: null, current: null, manual: {}, applied: {} };
function applyOpen(m, cards, status, current) {
  if (cardState.id !== S.cur.id) Object.assign(cardState, { id: S.cur.id, current: null, manual: {}, applied: {} });
  if (current && current !== cardState.current) delete cardState.manual[current];
  cardState.current = current;
  for (const c of cards) {
    const d = m.querySelector(`.cardwrap[data-card="${c.id}"] > details`); if (!d) continue;
    d.open = cardState.applied[c.id] = cardState.manual[c.id] ?? defaultOpen(c, status, current);
    d.addEventListener("toggle", () => { if (d.open !== cardState.applied[c.id]) cardState.manual[c.id] = cardState.applied[c.id] = d.open; });
  }
}
/* a card can say it only applies to some brews (brew.card `show(b)`); if that check fails, show the card anyway */
const shown = (c, b) => !c.show || safely(() => c.show(b), true);
/* The chip row: wraps onto more lines where there's room (CSS); where it scrolls sideways it fades at an edge with more chips,
   starts with the current step's chip in view, and a mouse wheel scrolls it sideways. */
function chipRow(row) {
  if (!row) return;
  const fade = () => { row.classList.toggle("more-left", row.scrollLeft > 4); row.classList.toggle("more-right", row.scrollLeft + row.clientWidth < row.scrollWidth - 4); };
  const on = row.querySelector(".on"); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40);
  row.addEventListener("scroll", fade, { passive: true });
  row.addEventListener("wheel", e => { if (row.scrollWidth > row.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); fade(); } }, { passive: false });
  fade();
}
export async function viewBrew() {
  if (!S.cur) { const id = lsGet("current", null); const b = id && Store.brew(id); if (b) { setCurrent(b); S.prev = await previousOf(b); } }
  if (!S.cur) { $("#main").innerHTML = `<div class="card"><p>No brew open. Pick one from <b>Brews</b> or import a BeerXML recipe.</p></div>`; return; }
  const b = S.cur; recompute(b);
  $("#title").innerHTML = titleHTML(b); showRename(true);
  ctx = { b, prev: S.prev, cal: await calibration(), phOn: Config.get("ph-model").enabled, open: b.status !== "brewed" };
  const proc = processFor(b), current = currentCard(b), results = resultsFor(b, { targetPH: Config.get("ph-model").target_ph, effIs: effTargetIs(proc.profile) });
  const cards = orderCards(extensions("brew.card").filter(c => !(proc.automated && MANUAL_ONLY_CARDS.has(c.id)) && shown(c, b)), b.status, current, Config.get("brewday").card_order || "stage");
  const s = b.status, systems = Config.get("equipment").systems;
  $("#main").innerHTML = `
  <div class="stickytop">
    <div id="cuebar" class="cuebar" data-test="cuebar" hidden></div>
    <nav class="jump" data-test="jump" aria-label="Jump to a section">${cards.map(c => `<button class="${c.id === current ? "on" : ""}" data-jump="${esc(c.id)}">${esc(c.chip || c.id)}</button>`).join("")}</nav>
  </div>
  <div class="card">
    <div class="grid">
      ${field("date", "Brew date", { date: true, noPrev: true })}
      <div class="f"><label>Status</label><select id="status">${["planned", "brewing", "brewed"].map(x => `<option ${x === s ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div class="f"><label>Equipment</label><select id="system" data-test="brew-system"><option value="">— none</option>${systems.map(x => `<option value="${esc(x.id)}" ${x.id === b.system ? "selected" : ""}>${esc(x.name)}</option>`).join("")}${b.system && !systems.some(x => x.id === b.system) ? `<option value="${esc(b.system)}" selected>${esc(b.system)} (not set up)</option>` : ""}</select></div>
    </div>
    <div class="btns mt">
      <button class="btn sm ${b.favorite ? "pri" : ""}" id="fav">${b.favorite ? "★ Favorite" : "☆ Mark favorite"}</button>
      <button class="btn sm" id="undo">↶ Undo</button>
      <button class="btn sm" id="redo">↷ Redo</button>
      ${extensions("brew.action").filter(a => shown(a, b)).map(a => `<button class="btn sm" id="${esc(a.id)}" data-action="${esc(a.id)}">${esc(a.label)}</button>`).join("")}
    </div>
    ${b.batch ? `<p class="note mt" data-test="batch">Batch #${esc(b.batch)}${b.date_precision === "month" ? " · only the month is known" : ""}</p>` : b.status === "brewed" ? "" : `<p class="note mt">Gets the next batch number when you mark it brewed.</p>`}
    ${b.status === "brewed" && results.length ? `<div class="kpis results mt" data-test="results" id="results">${resultsHTML(results)}</div>` : `<div class="kpis mt">
      <div class="kpi"><div class="l">Mash eff.</div><div class="v" data-calc="kmash"></div><div class="p">${S.prev ? "prev " + fmt(mashEffOf(S.prev), 1) + "%" : ""}</div></div>
      <div class="kpi"><div class="l">OG</div><div class="v" data-calc="kog"></div><div class="p">target ${fsg(b.knockout?.expected?.og)}</div></div>
      <div class="kpi"><div class="l">Mash pH</div><div class="v" data-calc="kph"></div><div class="p" data-calc="kphp"></div></div>
    </div>`}
    ${extensions("brew.header").map(h => safely(() => h.render(ctx), failedCard(h.id))).join("")}
  </div>
  ${cards.map(c => `<div class="cardwrap" data-card="${esc(c.id)}">${safely(() => c.render(ctx), failedCard(c.id))}</div>`).join("\n")}`;

  const m = $("#main"); bindInputs(m); applyOpen(m, cards, b.status, current);
  document.documentElement.style.setProperty("--hdr", ($("header")?.offsetHeight || 48) + "px");
  chipRow(m.querySelector(".jump"));
  m.querySelectorAll("[data-jump]").forEach(el => el.onclick = () => {
    const w = m.querySelector(`.cardwrap[data-card="${el.dataset.jump}"]`), d = w?.querySelector(":scope > details");
    if (d && !d.open) { d.open = true; cardState.manual[el.dataset.jump] = true; }
    const pinned = ($("header")?.offsetHeight || 0) + (m.querySelector(".stickytop")?.offsetHeight || 0) + 6;
    if (w) scrollTo({ top: w.getBoundingClientRect().top + window.scrollY - pinned, behavior: "smooth" });
  });
  for (const c of cards) safely(() => c.bind?.(ctx));
  renderCalcs(); updUndo();
  $("#status").onchange = e => { setStatus(S.cur, e.target.value); commit(); viewBrew(); };
  $("#system").onchange = async e => {   // expected volumes, strike temp and learning follow the profile
    const next = e.target.value || null, { auto, asks } = equipmentSwitch(S.cur, next);
    S.cur.system = next; for (const c of auto) setp(S.cur, c.path, c.to);
    if (asks.length) {
      const name = Config.get("equipment").systems.find(x => x.id === next)?.name || "this equipment", v = x => x == null ? "–" : qty("volume", x, 2);
      if (await ask(`Update planned numbers for ${name}?\n\n${asks.map(c => `${c.label}: ${v(c.from)} → ${v(c.to)}`).join("\n")}\n\nYou typed these; actual readings aren't changed either way.`, { ok: "Update", cancel: "Keep mine" }))
        for (const c of asks) setp(S.cur, c.path, c.to);
    }
    commit(); viewBrew();
  };
  $("#fav").onclick = () => { S.cur.favorite = !S.cur.favorite; commit(); viewBrew(); };
  m.querySelectorAll("[data-sel]").forEach(el => el.onchange = () => { setp(S.cur, el.dataset.sel, el.value || null); commit(); });
  $("#undo").onclick = undo; $("#redo").onclick = redo;
  for (const a of extensions("brew.action")) { const el = [...m.querySelectorAll("[data-action]")].find(x => x.dataset.action === a.id); if (el) el.onclick = () => a.run(S.cur); }
  for (const o of extensions("brew.opened")) safely(() => o.run(ctx));
}
/* after every edit: worked-out numbers in the top card, then each feature's own */
/* the results strip's tiles (redrawn after each edit, since FG and pH often come in later) */
function resultsHTML(results) {
  return results.map(r => `<div class="kpi ${r.state || ""}"><div class="l">${esc(r.label)}</div><div class="v">${esc(r.value)}</div>
    <div class="p">${r.sub ? esc(r.sub) : ""}${r.state === "off" ? ` <b>${esc(r.by)}</b>` : r.state === "ok" ? " ✓" : ""}</div></div>`).join("");
}
export function renderCalcs() {
  const b = S.cur; if (!b || !ctx) return; const c = recompute(b); ctx.b = b;
  const strip = $("#results"); if (strip) strip.innerHTML = resultsHTML(resultsFor(b, { targetPH: Config.get("ph-model").target_ph, effIs: effTargetIs(processFor(b).profile) }));
  const set = (k, h) => document.querySelectorAll(`[data-calc="${k}"]`).forEach(el => el.innerHTML = h);
  const me = b.efficiency?.mash_pct ?? c.mash_eff;
  set("kmash", me != null ? esc(me) + "%" : "–");
  set("kog", fsg(b.knockout?.og));
  set("kph", Number.isFinite(+b.mash?.ph) && b.mash?.ph != null ? (+b.mash.ph).toFixed(2) : "–");
  set("kphp", Config.get("ph-model").enabled && S.phPred != null ? "predicted " + S.phPred.toFixed(2) : "");
  for (const r of extensions("brew.refresh")) safely(() => r.run(ctx));
}
/* shared by features: write a worked-out value under a field */
export function setCalc(key, h) { document.querySelectorAll(`[data-calc="${key}"]`).forEach(el => el.innerHTML = h); }
