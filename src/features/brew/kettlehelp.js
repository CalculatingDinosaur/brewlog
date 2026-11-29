/* Brew-day kettle helper (in the Lauter card): once the kettle's volume and gravity are in, how much water tops it off to the
   expected pre-boil numbers, and where the boil will land with options if it's off target. Nothing pops up; it's just shown. */
import { equipmentFor } from "../../brew.js";
import { DEFAULT_SUGARS, boilOptions, expectedPreboilSG, predictBoil, topOff } from "../../core/kettle.js";
import { boilMinutes } from "../../core/learned.js";
import { expectedVolumes } from "../../core/volumes.js";
import { Config } from "../../data/config.js";
import { commit } from "../../editing.js";
import { S } from "../../state.js";
import { $, esc, fsg } from "../../util.js";
import { qtyFixed, unitField, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";

const kV = gal => esc(qtyFixed("volume", gal));
/* a sugar amount in the grain unit: small amounts in oz or g */
const amount = lb => unitOf("grain") === "kg" ? (lb < 1 ? `${Math.max(5, Math.round(lb * 453.59237 / 5) * 5)} g` : esc(qtyFixed("grain", lb)))
  : lb < 1 ? `${Math.max(1, Math.round(lb * 16))} oz` : esc(qtyFixed("grain", lb));
const BOIL_SRC = { learned: "learned boil-off", profile: "profile's boil-off", recipe: "recipe's boil-off" };

/* everything the helper needs from the brew and its equipment; null when the kettle readings aren't in yet */
export function kettleState(b) {
  const L = b.lauter || {}, K = b.knockout || {}, a = L.preboil_actual || {};
  if (!Number.isFinite(a.gal) || !Number.isFinite(a.sg)) return null;
  const { eq, sources, profile } = equipmentFor(b), vols = expectedVolumes(eq, b.recipe?.boil_min);
  const og = K.expected?.og ?? b.recipe?.est?.og ?? null, preGal = L.preboil_expected?.gal ?? vols?.pre ?? null;
  const preSG = L.preboil_expected?.sg ?? expectedPreboilSG(preGal, vols?.post ?? K.expected?.gal, og);
  const minutes = boilMinutes(b, profile?.boil_min ?? eq?.boil_min), evapPct = eq?.evap_rate_pct_per_hr;
  const topup = Number.isFinite(L.topup_gal) ? L.topup_gal : 0;
  return { a, og, expected: { gal: preGal, sg: preSG }, topup, minutes, evapPct, source: sources.boil_off,
    top: topup ? null : topOff(a, { gal: preGal, sg: preSG }),
    pred: predictBoil({ gal: a.gal, sg: a.sg, topup, minutes, evapPct }) };
}

function topOffHTML(k) {
  if (k.topup) return `<p class="note">Water added: <b>${kV(k.topup)}</b> → ${kV(k.a.gal + k.topup)} in the kettle.</p>`;
  if (!k.top) return "";
  const ogAfter = add => predictBoil({ gal: k.a.gal, sg: k.a.sg, topup: add, minutes: k.minutes, evapPct: k.evapPct })?.og;
  return `<h3 class="h3">Top off</h3><ul class="results" data-test="topoff">${k.top.options.map(o => `<li>
      Add <b>${kV(o.add)}</b> water → ${kV(o.gal)} at ${fsg(o.sg)} <span class="note">(${o.key === "gravity" ? "expected gravity" : "expected volume"}${ogAfter(o.add) ? ` · OG ≈ ${fsg(ogAfter(o.add))}` : ""})</span>
      <button class="btn sm" data-logwater="${o.add}">Log it</button></li>`).join("")}</ul>
    ${k.top.short ? `<p class="note">Even at the expected volume you're about ${esc(k.top.short)} points short, so water alone can't make it up; see the boil options below.</p>` : ""}`;
}
function boilHTML(k, sugars) {
  if (!k.pred) return `<p class="note">For an end-of-boil estimate, give the brew's equipment profile a boil time and boil-off (Settings › Equipment).</p>`;
  const o = boilOptions(k.pred, { og: k.og }, sugars);
  const head = `<h3 class="h3">End of the boil</h3><p data-test="boil-predict">Expected about <b>${kV(k.pred.post)} at ${fsg(k.pred.og)}</b>${k.og ? ` <span class="note">(target ${fsg(k.og)})</span>` : ""}
    <span class="note">· ${esc(k.minutes)} min boil, ${esc(BOIL_SRC[k.source] || "boil-off")} ${esc(k.evapPct)} %/hr · an estimate</span></p>`;
  if (!o || o.status === "on") return head + (o ? `<p class="note">On target.</p>` : "");
  const line = x => x.key === "boil" ? `Boil <b>${x.minutes} min longer</b> → ${kV(x.gal)} at ${fsg(x.og)} <span class="note">· start the boil timer ${x.minutes} min late so hop additions keep their times</span>`
    : x.key === "sugar" ? `Add <b>${amount(x.lb)} ${esc(x.name.charAt(0).toLowerCase() + x.name.slice(1))}</b> → ${kV(x.gal)} at ${fsg(x.og)}`
    : x.key === "water" ? `Add <b>${kV(x.add)} water</b> → ${kV(x.gal)} at ${fsg(x.og)} <button class="btn sm" data-logwater="${x.add}">Log it</button>`
    : `Or carry on: ${kV(x.gal)} at ${fsg(x.og)}`;
  return head + `<p class="warn">${Math.abs(o.diff)} points ${o.status === "low" ? "low" : "high"}.</p><ul class="results" data-test="boil-options">${o.options.map(x => `<li>${line(x)}</li>`).join("")}</ul>
    ${o.options.some(x => x.key === "sugar") ? `<p class="note">Plain sugars ferment out completely, so they leave the beer a little drier; DME is closest to wort. Sugars shown are set in Settings › Brew-day defaults.</p>` : ""}`;
}
export function renderKettleHelp() {
  const el = $("#kettlehelp"); if (!el || !S.cur) return;
  const k = kettleState(S.cur);
  if (!k) { el.innerHTML = `<p class="note">Enter the kettle volume and gravity for top-off and end-of-boil estimates.</p>`; return; }
  el.innerHTML = topOffHTML(k) + boilHTML(k, Config.get("brewday").sugars || DEFAULT_SUGARS);
  el.querySelectorAll("[data-logwater]").forEach(btn => btn.onclick = () => {
    const L = S.cur.lauter = S.cur.lauter || {}; L.topup_gal = Math.round(((L.topup_gal || 0) + +btn.dataset.logwater) * 100) / 100;
    const box = [...document.querySelectorAll("[data-p]")].find(x => x.dataset.p === "lauter.topup_gal"); if (box) box.value = unitField("gal").show(L.topup_gal);
    commit();
  });
}
extend("brew.refresh", { id: "kettlehelp", order: 65, run: renderKettleHelp });
