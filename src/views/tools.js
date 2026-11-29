import { B } from "../core/brewmath.js";
import { gravityCfg } from "../core/gravity.js";
import { thermalMassTableFor } from "../core/learned.js";
import { countDensity, fmtCells, starterMlFor, yeastCountDefaults } from "../core/yeastcount.js";
import { V } from "../core/volumes.js";
import { learnedForProfile } from "../brew.js";
import { Config } from "../data/config.js";
import { $, esc, lsGet, lsSet, num } from "../util.js";

export function viewTools() {
  const t = lsGet("tools", { sg: "", p: "", bx: "", wcf: 1.04, rest: 152, grain: 65, ratio: 1.25, lb: 12, rate: 0.75, gal: 5.75, og: 1.055 });
  const vs = Config.get("vessels").vessels;
  const vt = lsGet("voltool", { id: vs[0]?.id, gal: "", inch: "", step: 1 });
  const v = vs.find(x => x.id === vt.id) || vs[0];
  const yc = yeastCountDefaults(Config.get("brewday"));
  const dens = countDensity({ cells: num(t.cc), dilution: num(t.dil ?? yc.dilution), factor: num(t.fac ?? yc.factor), viability_pct: num(t.via ?? 100) });
  const ml = dens ? starterMlFor(B.cellsNeeded(num(t.rate), num(t.gal), num(t.og)), dens.viablePerMl) : null;
  const sg = num(t.sg), p = num(t.p), bx = num(t.bx), wcf = gravityCfg(Config.get("brewday")).refractometer_wcf;
  /* thermal mass: expected from the default equipment (learned table if chosen, else its own or the brew-day table); you can type over it */
  const prof = Config.system(Config.get("equipment").default), tmt = thermalMassTableFor(prof, learnedForProfile(prof?.id), Config.get("brewday").thermal_mass_by_grain_temp_f || []);
  const tmFromTable = B.thermalMassFor(num(t.grain), tmt.table), tmExpected = Math.round((tmFromTable ?? 0.2) * 1000) / 1000;
  const tmWhy = tmFromTable == null ? "a typical value — no thermal-mass table yet" : tmt.source === "learned" ? `learned on ${prof.name}` : tmt.source === "profile" ? `${prof.name}'s table` : "brew-day defaults table";
  const tmOwn = num(t.tm), tm = tmOwn ?? tmExpected;
  const cap = V.capacity(v); const maxG = Math.floor(cap || 15);
  const rows = []; for (let g = vt.step; g <= maxG + 1e-9; g += vt.step) rows.push(g);
  $("#main").innerHTML = `
    <div class="card"><h2>Volume ⇄ ruler depth</h2>
      ${vs.length ? `<div class="grid">
        <div class="f wide"><label>Vessel</label><select id="vsel">${vs.map(x => `<option value="${esc(x.id)}" ${x.id === v.id ? "selected" : ""}>${esc(x.name)} (r ${esc(x.radius_in)}″)</option>`).join("")}</select></div>
        <div class="f"><label>Gallons</label><input inputmode="decimal" id="vgal" value="${esc(vt.gal)}"></div>
        <div class="f"><label>Depth</label><div class="row"><input inputmode="decimal" id="vin" value="${esc(vt.inch)}"><span class="u">in</span></div></div></div>
        <p class="calc" id="vout"></p>
        <details><summary class="note">Ruler table for ${esc(v.name)}${cap ? ` · holds ${cap.toFixed(1)} gal` : ""}</summary>
          <div class="btns" style="margin:6px 0"><button class="btn sm ${vt.step === 1 ? "pri" : ""}" data-step="1">every gallon</button><button class="btn sm ${vt.step === 0.5 ? "pri" : ""}" data-step="0.5">every ½ gallon</button><button class="btn sm ${vt.step === 0.25 ? "pri" : ""}" data-step="0.25">every ¼ gallon</button></div>
          <table><tr><th>Gallons</th><th class="num">Depth (in)</th></tr>${rows.map(g => `<tr><td>${g}</td><td class="num">${V.inchesFor(v, g).toFixed(2)}</td></tr>`).join("")}</table></details>
        <p class="note">Manage vessels in Settings.</p>` : `<p class="note">No vessels yet. Add them in Settings › Vessels.</p>`}
    </div>
    <div class="card"><h2>Gravity</h2><div class="grid">
        <div class="f"><label>SG</label><input inputmode="decimal" data-t="sg" value="${esc(t.sg)}"></div>
        <div class="f"><label>°Plato</label><input inputmode="decimal" data-t="p" value="${esc(t.p)}"></div>
        <div class="f"><label>Brix (refractometer)</label><input inputmode="decimal" data-t="bx" value="${esc(t.bx)}"></div>
        <div class="f"><label>Refractometer correction</label><div class="prev"><b>${esc(wcf)}</b> · change it in Settings › Gravity readings</div></div></div>
        <ul class="results" data-test="gravity-results">${[
          sg ? `<li><b>${sg.toFixed(3)}</b> SG = <b>${B.sgToPlato(sg).toFixed(1)}</b> °P</li>` : "",
          p ? `<li><b>${p}</b> °P = <b>${B.platoToSG(p).toFixed(3)}</b> SG</li>` : "",
          bx ? `<li><b>${bx}</b> Brix = <b>${B.brixToSG(bx, wcf).toFixed(3)}</b> SG <span class="note">unfermented wort only</span></li>` : ""].join("")}</ul></div>
    <div class="card"><h2>Strike water</h2><div class="grid">
        <div class="f"><label>Grain lb</label><input inputmode="decimal" data-t="lb" value="${esc(t.lb)}"></div>
        <div class="f"><label>Ratio qt/lb</label><input inputmode="decimal" data-t="ratio" value="${esc(t.ratio)}"></div>
        <div class="f"><label>Grain °F</label><input inputmode="decimal" data-t="grain" value="${esc(t.grain)}"></div>
        <div class="f"><label>Rest °F</label><input inputmode="decimal" data-t="rest" value="${esc(t.rest)}"></div>
        <div class="f"><label>Thermal mass</label><input inputmode="decimal" id="ttm" value="${esc(tmOwn ?? tmExpected)}">
          <div class="prev" data-test="tm-expected">${tmOwn != null ? `yours · expected ${esc(tmExpected)} <button class="btn sm" id="ttmreset">Use expected</button>` : `expected, from ${esc(tmWhy)}`}</div></div></div>
        <p class="calc">${num(t.lb) * num(t.ratio) / 4 ? (num(t.lb) * num(t.ratio) / 4).toFixed(2) + " gal" : ""} at ${B.strike(num(t.rest), num(t.grain), tm, num(t.ratio)).toFixed(1)}°F</p></div>
    <div class="card"><h2>Yeast cells</h2><div class="grid">
        <div class="f"><label>Rate (M/ml/°P)</label><input inputmode="decimal" data-t="rate" value="${esc(t.rate)}"></div>
        <div class="f"><label>Gallons</label><input inputmode="decimal" data-t="gal" value="${esc(t.gal)}"></div>
        <div class="f"><label>OG</label><input inputmode="decimal" data-t="og" value="${esc(t.og)}"></div></div>
        <p class="calc">${((B.cellsNeeded(num(t.rate), num(t.gal), num(t.og)) || 0) / 1e9).toFixed(0)} billion cells needed</p>
        <h3 class="h3">From a hemocytometer count</h3><div class="grid">
        <div class="f"><label>Cells counted</label><input inputmode="numeric" data-t="cc" value="${esc(t.cc ?? "")}"></div>
        <div class="f"><label>Dilution 1 :</label><input inputmode="numeric" data-t="dil" value="${esc(t.dil ?? yc.dilution)}"></div>
        <div class="f"><label>Slide factor</label><input inputmode="numeric" data-t="fac" value="${esc(t.fac ?? yc.factor)}"></div>
        <div class="f"><label>Viability</label><div class="row"><input inputmode="decimal" data-t="via" value="${esc(t.via ?? 100)}"><span class="u">%</span></div></div></div>
        ${dens ? `<p class="calc" data-test="yeast-count">${fmtCells(dens.perMl)} cells/ml${dens.viablePerMl < dens.perMl ? ` · ${fmtCells(dens.viablePerMl)} viable` : ""}${ml ? ` → add <b>${ml} ml</b> of starter` : ""}</p>` : ""}
        <p class="note">0.75 ale · 1.0 high-gravity ale · 1.5 lager · 2.0 high-gravity lager</p></div>`;
  $("#main").querySelectorAll("[data-t]").forEach(el => el.onchange = () => { t[el.dataset.t] = el.value; lsSet("tools", t); viewTools(); });
  $("#ttm").onchange = e => { const v = num(e.target.value); t.tm = v == null || Math.abs(v - tmExpected) < 0.0005 ? null : v; lsSet("tools", t); viewTools(); };   // typing the expected value back means "follow the expected"
  if ($("#ttmreset")) $("#ttmreset").onclick = () => { t.tm = null; lsSet("tools", t); viewTools(); };
  if (!vs.length) return;
  const out = () => { const g = num($("#vgal").value), i = num($("#vin").value);
    $("#vout").innerHTML = g != null && document.activeElement !== $("#vin") ? `${g} gal → <b>${V.inchesFor(v, g).toFixed(2)} in</b>${cap && g > cap ? ` <span class="warn">(more than the vessel holds)</span>` : ""}`
      : i != null ? `${i} in → <b>${V.gallonsFor(v, i).toFixed(2)} gal</b>` : ""; };
  $("#vgal").oninput = () => { $("#vin").value = ""; vt.gal = $("#vgal").value; vt.inch = ""; lsSet("voltool", vt); out(); };
  $("#vin").oninput = () => { $("#vgal").value = ""; vt.inch = $("#vin").value; vt.gal = ""; lsSet("voltool", vt); out(); };
  $("#vsel").onchange = e => { vt.id = e.target.value; lsSet("voltool", vt); viewTools(); };
  $("#main").querySelectorAll("[data-step]").forEach(el => el.onclick = () => { vt.step = +el.dataset.step; lsSet("voltool", vt); viewTools(); $("#main").querySelector("details:not([open])")?.setAttribute("open", ""); });
  out();
}
