/* Timeline card: one big button for the next brew-day step, ‹ › to step back or ahead, and everything logged so far */
import { processFor } from "../../brew.js";
import { clock12, evDetails, nextStepIndex } from "../../core/timeline.js";
import { commit, confirmRemove, undo } from "../../editing.js";
import { S } from "../../state.js";
import { toast } from "../../ui.js";
import { $, esc, hhmm, today } from "../../util.js";
import { viewBrew } from "../../views/brew.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* which step the timeline offers next: the step after the last one logged, nudged with ‹ › */
export const stepView = { id: null, offset: 0 };
/* step: { type, label } */
export function logEvent(step) {
  S.cur.timeline.push({ type: step.type, label: step.label, time: hhmm(), date: today() });
  if (step.type === "boil_start" && !S.cur.boil.started_at) S.cur.boil.started_at = new Date().toISOString();
  if (["heat_strike", "strike_ready", "mash_in"].includes(step.type) && S.cur.status === "planned") S.cur.status = "brewing";
  commit(); viewBrew(); toast(`${hhmm()} · ${step.label}`, 3000, { label: "Undo", fn: undo });
}
extend("brew.card", { id: "timeline", order: 20, stage: "day", chip: "Timeline",
  render({ b, open }) {
    const evs = processFor(b).steps;
    if (stepView.id !== b.id) { stepView.id = b.id; stepView.offset = 0; }
    const i = Math.max(0, Math.min(evs.length, nextStepIndex(evs, b.timeline) + stepView.offset));
    return `<details class="card" ${open ? "open" : ""}><summary>${icon("clock")}Timeline</summary>
    <div class="evnext" data-test="next-step">
      <button class="btn evstep" id="evprev" aria-label="Previous step" ${i <= 0 ? "disabled" : ""}>‹</button>
      ${i < evs.length ? `<button class="evgo" data-ev="${i}"><span class="note">Step ${i + 1} of ${evs.length}${stepView.offset ? " · moved " + (stepView.offset > 0 ? "ahead" : "back") : ""}</span><b>${esc(evs[i].label)}</b><span class="note">${evs[i + 1] ? "then " + esc(evs[i + 1].label) : "last step"}</span></button>`
        : `<div class="evgo done"><b>All steps logged</b><span class="note">Use ‹ to log one again, or add another event below</span></div>`}
      <button class="btn evstep" id="evfwd" aria-label="Skip to next step" ${i >= evs.length ? "disabled" : ""}>›</button>
    </div>
    <div class="btns" style="margin-bottom:8px"><input id="evcustom" placeholder="Other event…" style="flex:1"><button class="btn sm" id="evadd">Log now</button></div>
    <div class="tl">${b.timeline.map((e, k) => `<div class="ev"><span class="h">${esc(clock12(e.time))}</span><span style="flex:1">${esc(e.label)}${evDetails(e, b) ? `<br><span class="note">${esc(evDetails(e, b))}</span>` : ""}</span><button class="btn sm" data-evdel="${k}" aria-label="Remove">✕</button></div>`).join("")}</div>
  </details>`;
  },
  bind() {
    const evs = processFor(S.cur).steps, m = $("#main");
    m.querySelectorAll("[data-ev]").forEach(el => el.onclick = () => { stepView.offset = 0; logEvent(evs[+el.dataset.ev]); });
    $("#evprev").onclick = () => { stepView.offset--; viewBrew(); };
    $("#evfwd").onclick = () => { stepView.offset++; viewBrew(); };
    $("#evadd").onclick = () => { const v = $("#evcustom").value.trim(); if (v) logEvent({ type: "other", label: v }); };
    m.querySelectorAll("[data-evdel]").forEach(el => el.onclick = async () => { const e = S.cur.timeline[+el.dataset.evdel];
      if (await confirmRemove(`“${e.label}” from the timeline`, () => S.cur.timeline.splice(+el.dataset.evdel, 1))) viewBrew(); });
  } });

/* Next-step bar: while brewing (or on a planned brew's brew date), the next step sits just above the tabs wherever you are on the page.
   It hides while the Timeline card's own next-step button is on screen, so it's never shown twice. */
let barWatch = null;
function nextBar({ b }) {
  document.getElementById("nextbar")?.remove(); barWatch?.disconnect(); document.body.classList.remove("has-nextbar");
  const evs = processFor(b).steps, i = Math.max(0, Math.min(evs.length, nextStepIndex(evs, b.timeline) + (stepView.id === b.id ? stepView.offset : 0)));
  if (!(b.status === "brewing" || (b.status === "planned" && b.date === today())) || i >= evs.length) return;
  const bar = document.createElement("div");
  bar.id = "nextbar"; bar.className = "nextbar"; bar.dataset.test = "nextbar"; bar.dataset.tabOnly = "brew";
  bar.style.bottom = (document.querySelector("nav.tabs")?.offsetHeight || 48) + "px";
  bar.innerHTML = `<div class="nb-t"><span class="note">Next · step ${i + 1} of ${evs.length}</span><b>${esc(evs[i].label)}</b></div><button class="btn pri" id="nbgo">Log it</button>`;
  document.body.appendChild(bar); document.body.classList.add("has-nextbar");
  bar.querySelector("#nbgo").onclick = () => { stepView.offset = 0; logEvent(evs[i]); };
  const own = document.querySelector("[data-test='next-step']");
  if (own && window.IntersectionObserver) {
    barWatch = new window.IntersectionObserver(([e]) => bar.classList.toggle("hide", e.isIntersecting && !!own.closest("details")?.open));
    barWatch.observe(own);
  }
}
extend("brew.opened", { id: "nextbar", run: nextBar });
