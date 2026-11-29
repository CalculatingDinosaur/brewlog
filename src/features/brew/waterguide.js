/* Collapsible "Ranges & flavor guide" under the mash water numbers */
import { DEFAULT_WATER_GUIDE, ionStatus, profileFor, ratioBand } from "../../core/waterguide.js";
import { Config } from "../../data/config.js";
import { esc, fmt, lsGet, lsSet } from "../../util.js";

const pct = (v, max) => Math.max(0, Math.min(100, 100 * v / max)).toFixed(1);
function bar(value, range, target, prevValue, max) {
  return `<div class="gbar">${range ? `<i class="band" style="left:${pct(range[0], max)}%;width:${(pct(range[1], max) - pct(range[0], max)).toFixed(1)}%"></i>` : ""}
    ${target ? `<i class="tgt" style="left:${pct(target[0], max)}%;width:${Math.max(0.8, pct(target[1], max) - pct(target[0], max)).toFixed(1)}%"></i>` : ""}
    ${prevValue != null ? `<i class="prv" style="left:${pct(prevValue, max)}%" title="last time"></i>` : ""}
    ${value != null ? `<i class="val" style="left:${pct(value, max)}%"></i>` : ""}</div>`;
}

/* ions/prevIons: ppm objects; ph: { pred, meas }; profileId: chosen style profile */
export function waterGuideHTML(ions, prevIons, ph, profileId, styleName) {
  const g = { ...DEFAULT_WATER_GUIDE, ...(Config.get("water-guide") || {}) };
  const pid = profileId || profileFor(styleName, g), prof = g.profiles.find(p => p.id === pid) || g.profiles[0];
  const open = lsGet("waterGuideOpen", false);
  const rows = Object.entries(g.ions).map(([k, ion]) => {
    const v = ions[k], t = prof[k], st = ionStatus(v, t || ion.range), pv = prevIons?.[k];
    const max = Math.max(ion.range[1] * 1.4, (t?.[1] || 0) * 1.25, (v || 0) * 1.1, (pv || 0) * 1.1, 10);
    return `<div class="grow" data-test="guide-ion" data-ion="${k}"><div class="gl"><b>${esc(ion.label)}</b> <span class="num">${fmt(v, 0)}</span>
        ${st && st !== "ok" ? `<span class="chip ${st}">${st === "low" ? "below" : "above"} ${t ? "target" : "range"}</span>` : ""}
        ${pv != null && Math.round(pv) !== Math.round(v) ? `<span class="note">last ${fmt(pv, 0)}</span>` : ""}</div>
      ${bar(v, ion.range, t, pv, max)}<div class="note">${esc(ion.note)} <span class="rng">Range ${ion.range[0]}–${ion.range[1]}${t ? ` · target ${t[0]}–${t[1]}` : ""} ppm</span></div></div>`;
  }).join("");
  const ratio = ions.cl ? ions.so4 / ions.cl : null, prevRatio = prevIons?.cl ? prevIons.so4 / prevIons.cl : null;
  const bands = g.ratio_bands, scaleMax = 5, rx = v => pct(Math.min(v, scaleMax), scaleMax);
  const ratioHTML = `<div class="grow" data-test="guide-ratio"><div class="gl"><b>Sulfate : chloride</b> <span class="num">${ratio != null ? ratio.toFixed(2) : "–"}</span> <span class="chip">${esc(ratioBand(ratio, bands) || "–")}</span>
      ${prevRatio != null ? `<span class="note">last ${prevRatio.toFixed(2)}</span>` : ""}</div>
    <div class="gbar ratio">${bands.filter(([lo]) => lo < scaleMax).map(([lo, hi], i) => `<i class="seg s${i}" style="left:${rx(lo)}%;width:${(rx(hi ?? scaleMax) - rx(lo)).toFixed(1)}%"></i>`).join("")}
      ${prof.ratio ? `<i class="tgt" style="left:${rx(prof.ratio[0])}%;width:${(rx(prof.ratio[1]) - rx(prof.ratio[0])).toFixed(1)}%"></i>` : ""}
      ${prevRatio != null ? `<i class="prv" style="left:${rx(prevRatio)}%"></i>` : ""}${ratio != null ? `<i class="val" style="left:${rx(ratio)}%"></i>` : ""}</div>
    <div class="ticks">${[[0.4, "malty"], [1.15, "balanced"], [3, "bitter"], [4.6, "5+"]].map(([v, t]) => `<span style="left:${rx(v)}%">${t}</span>`).join("")}</div>
    <div class="note">Seasoning, not strength: shifts the balance toward malt (chloride) or dry, crisp hops (sulfate). Needs a modest amount of both to mean much.</div></div>`;
  const pr = g.mash_ph, lo = 4.9, hi = 6.0, px = v => pct(v - lo, hi - lo);
  const phHTML = ph.pred != null || ph.meas != null ? `<div class="grow" data-test="guide-ph"><div class="gl"><b>Mash pH</b> ${ph.pred != null ? `<span class="note">predicted</span> <span class="num">${ph.pred.toFixed(2)}</span>` : ""} ${ph.meas != null ? `<span class="note">measured</span> <span class="num">${(+ph.meas).toFixed(2)}</span>` : ""}</div>
    <div class="gbar"><i class="tgt" style="left:${px(pr.low)}%;width:${(px(pr.high) - px(pr.low)).toFixed(1)}%"></i>${ph.meas != null ? `<i class="prv" style="left:${px(+ph.meas)}%"></i>` : ""}${ph.pred != null ? `<i class="val" style="left:${px(ph.pred)}%"></i>` : ""}</div>
    <div class="note">${esc(pr.note)} Target ${pr.low}–${pr.high}.</div></div>` : "";
  return `<details class="wguide" id="wguide" ${open ? "open" : ""} data-test="water-guide"><summary>Ranges & flavor guide</summary>
    <div class="f" style="margin:8px 0"><label>Compare with</label><select id="wprof">${g.profiles.map(p => `<option value="${esc(p.id)}" ${p.id === pid ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div>
    <p class="note legend"><i class="lg band"></i> general range <i class="lg tgt"></i> style target <i class="lg val"></i> this brew <i class="lg prv"></i> last time</p>
    ${rows}${ratioHTML}${phHTML}
    <details><summary class="note">Sources</summary><ul class="note">${(g.sources || []).map(s => `<li>${esc(s)}</li>`).join("")}</ul><p class="note">Ranges and style targets can be edited in your Dropbox config/water-guide.json.</p></details>
  </details>`;
}
export function bindWaterGuide(onProfile) {
  const d = document.getElementById("wguide"); if (!d) return;
  d.addEventListener("toggle", () => lsSet("waterGuideOpen", d.open));
  const sel = document.getElementById("wprof"); if (sel) sel.onchange = () => onProfile(sel.value);
}
