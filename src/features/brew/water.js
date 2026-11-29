/* Water card: salts and acid for mash and sparge, resulting ions, predicted mash pH, and the ranges & flavor guide */
import { lacticForTarget, predictMashPH, residualAlk, SALTS, waterIons } from "../../core/water.js";
import { Config } from "../../data/config.js";
import { bindInputs, commit } from "../../editing.js";
import { S } from "../../state.js";
import { toast } from "../../ui.js";
import { $, esc, fmt, num, r } from "../../util.js";
import { qty, unitField, unitOf } from "../../core/units.js";
import { extend } from "../registry.js";
import { bindWaterGuide, waterGuideHTML } from "./waterguide.js";
import { icon } from "../../icons.js";

let wctx = null;
export function renderWater() {
  const { cal, phOn } = wctx, b = S.cur, w = b.water; w.mash = w.mash || { salts_g: {} }; w.sparge = w.sparge || { salts_g: {} };
  w.mash.salts_g = w.mash.salts_g || {}; w.sparge.salts_g = w.sparge.salts_g || {};
  w.source_profile = w.source_profile || Config.water();
  const phc = Config.get("ph-model");
  const mashVol = w.mash.volume_gal ?? b.mash?.strike_gal ?? S.calc?.strike_gal;
  const ions = waterIons(w.source_profile, mashVol, w.mash.salts_g, phc);
  const sIons = waterIons(w.source_profile, w.sparge.volume_gal, w.sparge.salts_g, phc);
  const raw = phOn ? predictMashPH(b.recipe?.fermentables, mashVol, ions, w.mash.lactic_ml, phc) : null;
  const pred = raw == null ? null : raw + (cal?.offset || 0);
  S.phPred = r(pred, 2);   // shown, never saved: the prediction depends on the current model and calibration
  const tgt = phc.target_ph;
  const needAcid = phOn && b.recipe?.fermentables ? lacticForTarget(b.recipe.fermentables, mashVol, ions, tgt - (cal?.offset || 0), w.mash.lactic_ml, phc) : null;
  const pv = S.prev?.water?.mash?.salts_g || {};
  const pw = S.prev?.water, prevVol = pw?.mash?.volume_gal ?? S.prev?.mash?.strike_gal;
  const prevIons = pw?.mash && prevVol ? waterIons(pw.source_profile || Config.water(), prevVol, pw.mash.salts_g, phc) : null;
  const saltRow = (which, k) => { const g = w[which].salts_g?.[k]; const p = which === "mash" ? pv[k] : S.prev?.water?.sparge?.salts_g?.[k];
    return `<div class="f"><label>${SALTS[k].label}</label><div class="row"><input inputmode="decimal" data-salt="${which}.${k}" value="${esc(g ?? "")}" placeholder="0"><span class="u">g</span></div>${p ? `<div class="prev">prev <b>${esc(p)}</b></div>` : ""}</div>`; };
  const ionTiles = o => `<div class="ions">${[["ca", "Ca"], ["mg", "Mg"], ["na", "Na"], ["cl", "Cl"], ["so4", "SO₄"], ["alk", "Alk"]].map(([k, l]) => `<div><b>${fmt(o[k], 0)}</b><span>${l}</span></div>`).join("")}</div>`;
  $("#water").innerHTML = `
    <p class="note" style="margin-top:0">Source: ${esc(w.source_profile.name || "water report")} · Ca ${esc(w.source_profile.ca)} · Mg ${esc(w.source_profile.mg)} · Alk ${esc(w.source_profile.alkalinity_caco3 ?? "?")} as CaCO₃</p>
    <h3 style="font-size:.9rem;margin:6px 0">Mash · ${esc(qty("volume", mashVol))}</h3>
    <div class="grid">${["gypsum", "cacl2", "epsom", "baking_soda", "chalk"].map(k => saltRow("mash", k)).join("")}
      <div class="f"><label>Lactic 88%</label><div class="row"><input inputmode="decimal" data-salt="mash.lactic_ml" value="${esc(w.mash.lactic_ml ?? "")}" placeholder="0"><span class="u">ml</span></div>${S.prev?.water?.mash?.lactic_ml ? `<div class="prev">prev <b>${esc(S.prev.water.mash.lactic_ml)}</b></div>` : ""}</div></div>
    <div class="mt">${ionTiles(ions)}</div>
    <p class="note">SO₄:Cl ${ions.cl ? (ions.so4 / ions.cl).toFixed(1) : "–"} · residual alkalinity ${fmt(residualAlk(ions), 0)} ppm</p>
    ${phOn ? `<div style="display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap">
      <div><div class="note">Predicted mash pH</div><div class="big">${pred == null ? "–" : pred.toFixed(2)}</div></div>
      <div class="note">${cal?.n ? `Corrected using ${cal.n} of your brews (${cal.offset >= 0 ? "+" : ""}${cal.offset.toFixed(2)}${cal.sd ? ", typical error ±" + cal.sd.toFixed(2) : ""})` : "Not calibrated to your system yet — see Settings › pH model"}</div>
    </div>
    ${needAcid != null ? `<p class="note">To reach your ${esc(tgt)} target, add about <b>${needAcid.toFixed(1)} ml</b> more lactic${needAcid > (mashVol || 0) * 1.25 ? ` <span class="warn">(above the ${unitOf("volume") === "L" ? "0.33 ml/L" : "1.25 ml/gal"} taste threshold)</span>` : ""}.</p>` : `<p class="note">Import the BeerXML recipe to predict mash pH.</p>`}` : ""}
    ${waterGuideHTML(ions, prevIons, { pred, meas: b.mash?.ph }, w.style_profile, b.recipe?.style?.name || b.name)}
    <h3 style="font-size:.9rem;margin:14px 0 6px">Sparge · <input data-p="water.sparge.volume_gal" data-u="gal" inputmode="decimal" value="${esc(unitField("gal").show(w.sparge.volume_gal) ?? "")}" style="width:64px;padding:4px 6px"> ${esc(unitOf("volume"))}</h3>
    <div class="grid">${["gypsum", "cacl2", "epsom", "baking_soda"].map(k => saltRow("sparge", k)).join("")}
      <div class="f"><label>Lactic 88%</label><div class="row"><input inputmode="decimal" data-salt="sparge.lactic_ml" value="${esc(w.sparge.lactic_ml ?? "")}" placeholder="0"><span class="u">ml</span></div></div></div>
    <div class="mt">${ionTiles(sIons)}</div>
    <div class="btns mt"><button class="btn sm" id="matchsparge">Sparge = same ppm as mash</button></div>`;
  $("#water").querySelectorAll("[data-salt]").forEach(el => el.onchange = () => {
    const [wh, k] = el.dataset.salt.split("."); const v = num(el.value);
    if (k === "lactic_ml") S.cur.water[wh].lactic_ml = v; else S.cur.water[wh].salts_g[k] = v;
    commit(); renderWater(); });
  bindInputs($("#water"));
  bindWaterGuide(id => { S.cur.water.style_profile = id; commit(); renderWater(); });
  $("#water").querySelector("[data-p='water.sparge.volume_gal']").addEventListener("change", () => renderWater());
  $("#matchsparge").onclick = () => { if (!mashVol || !w.sparge.volume_gal) return toast("Need mash and sparge volumes");
    const f = w.sparge.volume_gal / mashVol; for (const k of ["gypsum", "cacl2", "epsom"]) w.sparge.salts_g[k] = r((w.mash.salts_g[k] || 0) * f, 1);
    commit(); renderWater(); };
}
extend("brew.card", { id: "water", order: 40, stage: "plan", chip: "Water",
  render: ({ b }) => `<details class="card" ${b.status === "planned" ? "open" : ""}><summary>${icon("drop")}Water</summary><div id="water"></div></details>`,
  bind(ctx) { wctx = ctx; renderWater(); } });
