/* On tap card: kegs and bottlings of this brew. "Put on tap" logs the date (and which tap, if you've named them in
   Settings › Taps); "Kicked" logs when it ran out. These feed the On tap list and taps.json for other apps. */
import { daysBetween, onTap, servingNow, sinceText } from "../../core/taps.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { commit, confirmRemove } from "../../editing.js";
import { S } from "../../state.js";
import { ask, toast } from "../../ui.js";
import { $, esc, today } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

const what = s => `${s.kind === "bottles" ? "Bottled" : "Keg"}${s.split ? ` (${esc(s.split)})` : ""}${s.tap ? ` on <b>${esc(s.tap)}</b>` : ""}`;
export function renderServing() {
  const el = $("#serving"); if (!el) return;
  const b = S.cur, list = b.serving || [], taps = Config.get("brewday").taps || [], splits = (b.splits || []).map(x => x.name).filter(Boolean);
  const freeTap = taps.find(t => !onTap(Store.all(), t, b.id)) ?? null;   // the first empty tap is offered first
  el.innerHTML = `${list.length ? `<ul class="fam-list" data-test="serving">${list.map((s, i) => `<li><div>${what(s)} <span class="note">· ${esc(s.on)}${s.kicked ? ` → ${esc(s.kicked)} · ${sinceText(daysBetween(s.on, s.kicked))}` : ` · ${daysBetween(s.on, today()) ? sinceText(daysBetween(s.on, today())) : "today"}`}</span></div>
      <span class="fam-act">${s.kicked ? "" : `<button class="btn sm" data-kick="${i}">${s.kind === "bottles" ? "All gone" : "Kicked"}</button>`}<button class="btn sm" data-servdel="${i}" aria-label="Remove">✕</button></span></li>`).join("")}</ul>`
      : `<p class="note">Not on tap or bottled yet.</p>`}
    <div class="btns mt">
      <select id="servkind" style="width:auto" aria-label="Keg or bottles"><option value="keg">Keg</option><option value="bottles">Bottles</option></select>
      ${taps.length ? `<select id="servtap" style="width:auto" aria-label="Tap"><option value="">No tap</option>${taps.map(t => `<option ${t === freeTap ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : ""}
      ${splits.length ? `<select id="servsplit" style="width:auto" aria-label="Split"><option value="">Whole batch</option>${splits.map(n => `<option>${esc(n)}</option>`).join("")}</select>` : ""}
      <input type="date" id="servon" value="${today()}" style="width:auto" aria-label="Date">
      <button class="btn sm pri" id="servadd">Put on tap</button></div>
    ${taps.length ? "" : `<p class="note">Name your taps in Settings › Taps to say which one it's on.</p>`}`;
  const kind = $("#servkind"), add = $("#servadd");
  kind.onchange = () => { add.textContent = kind.value === "bottles" ? "Bottled" : "Put on tap"; const t = $("#servtap"); if (t) t.disabled = kind.value === "bottles"; };
  add.onclick = async () => {
    const s = { kind: kind.value, tap: kind.value === "keg" ? ($("#servtap")?.value || null) : null, split: $("#servsplit")?.value || null, on: $("#servon").value || today(), kicked: null };
    const busy = s.tap && onTap(Store.all(), s.tap, b.id);
    if (busy && await ask(`${s.tap} has ${busy.brew.name} on it. Mark that keg kicked today?`, { ok: "Mark it kicked", cancel: "Leave it" })) {
      const other = Store.brew(busy.brew.id), e = servingNow(other).find(x => x.tap === s.tap); if (e) { e.kicked = today(); Store.saveLocal(other); }
    }
    (b.serving = b.serving || []).push(s); commit(); renderServing(); toast(s.kind === "bottles" ? "Bottling logged" : `On ${s.tap || "tap"}`);
  };
  el.querySelectorAll("[data-kick]").forEach(x => x.onclick = () => { list[+x.dataset.kick].kicked = today(); commit(); renderServing(); });
  el.querySelectorAll("[data-servdel]").forEach(x => x.onclick = async () => {
    if (await confirmRemove("this keg or bottling", () => { list.splice(+x.dataset.servdel, 1); if (!list.length) delete b.serving; })) renderServing(); });
}
extend("brew.card", { id: "serving", order: 105, stage: "after", chip: "On tap",
  show: b => b.status === "brewed",
  render: ({ b }) => `<details class="card" data-test="serving-card" ${servingNow(b).length ? "open" : ""}><summary>${icon("glass")}On tap${servingNow(b).length ? ` <span class="note" style="font-weight:400">pouring</span>` : ""}</summary><div id="serving"></div></details>`,
  bind() { renderServing(); } });
