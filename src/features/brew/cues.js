/* Brew-day screen cues: a countdown bar, a full-screen flash when something is due, and the screen kept awake.
   No notifications: everything happens on screen while the brew is open. */
import { brewCues } from "../../core/brewplan.js";
import { Config } from "../../data/config.js";
import { S } from "../../state.js";
import { $, esc, lsGet, lsSet } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* ---------- brew-day screen cues: countdown, flash, screen kept awake (no notifications) ---------- */
let cueTimer = null, wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake && navigator.wakeLock && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && cueTimer) tick(); });
const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const clock = t => new Date(t).toTimeString().slice(0, 5);
function flash(cue) {
  if (document.querySelector(".flash")) return;
  const d = document.createElement("div"); d.className = "flash"; d.setAttribute("role", "alert"); d.dataset.test = "flash";
  d.innerHTML = `<div><div class="fl-t">${esc(cue.label)}</div><div class="fl-s">due ${clock(cue.at)} · tap to dismiss</div></div>`;
  d.onclick = () => d.remove(); document.body.appendChild(d);
  try { navigator.vibrate?.([400, 200, 400]); } catch {}
}
function tick() {
  const bar = $("#cuebar");
  if (S.tab !== "brew" || !S.cur || !bar) { stopCues(); return; }
  const restMin = Config.get("brewday").mash_rest_min || 60;
  const c = brewCues(S.cur, Date.now(), restMin);
  const seenKey = "cueSeen:" + S.cur.id, seen = new Set(lsGet(seenKey, []));
  for (const d of c.due) if (!seen.has(d.key)) { seen.add(d.key); lsSet(seenKey, [...seen]); flash(d); break; }
  const on = c.active || S.cur.status === "brewing";
  keepAwake(on);
  bar.hidden = !c.active;
  if (c.active) bar.innerHTML = `${c.next ? `<span class="cue-l">Next</span> <b>${esc(c.next.label)}</b> <span class="cue-t">${mmss(c.next.at - Date.now())}</span> <span class="note">at ${clock(c.next.at)}</span>` : "<b>All done on the clock</b>"}
    ${c.boilEndsAt ? `<span class="note"> · boil ends ${clock(c.boilEndsAt)}</span>` : ""}${wake ? ` <span class="chip" title="Screen stays on while brewing">${icon("sun")} awake</span>` : ""}`;
}
export function startCues() { stopCues(); cueTimer = setInterval(tick, 1000); tick(); }
export function stopCues() { if (cueTimer) clearInterval(cueTimer); cueTimer = null; keepAwake(false); }

extend("brew.opened", { id: "cues", run() { startCues(); } });
