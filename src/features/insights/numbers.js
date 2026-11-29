/* Insights › Hitting your numbers */
import { numbers } from "../../core/insights.js";
import { Config } from "../../data/config.js";
import { ask, toast } from "../../ui.js";
import { f1, sgn, pc, insTable, insEmpty } from "./ui.js";
import { extend } from "../registry.js";

/* ---------- 1 ---------- */
let lastSuggested = null;
function numbersHTML(brews) {
  const n = numbers(brews, Config.get("brewday").thermal_mass_by_grain_temp_f || []);
  lastSuggested = n.suggestedTable;
  const line = (l, st, unit, d, extra = "") => st.n ? `<tr><td>${l}</td><td class="num">${sgn(st.median, d)}${unit}</td><td class="num">${st.p25 != null ? `${sgn(st.p25, d)} to ${sgn(st.p75, d)}` : "–"}</td><td class="num">${st.n}</td><td class="note">${extra}</td></tr>` : "";
  const rows = [line("Mash rest vs target", n.restMiss, "°F", 1, n.restWithin1 != null ? `${pc(n.restWithin1)} within 1°F` : ""),
    line("Corners cooler than middle", n.cornerLag, "°F", 1), line("Tun reading vs strike target", n.strikeMiss, "°F", 1, "the tun soaks up heat"),
    line("Pre-boil volume vs expected", n.preVol, " gal", 2), line("Pre-boil gravity vs expected", n.preSG, " pts", 0),
    line("Into fermenter vs expected", n.koVol, " gal", 2), line("OG vs target", n.ogMiss, " pts", 0, n.ogWithin2 != null ? `${pc(n.ogWithin2)} within 2 pts` : "")].filter(Boolean);
  if (!rows.length) return insEmpty("mash and gravity readings");
  return `<p class="note">How close brew days land to the plan. Middle half = the range half your brews fall in.</p>
    ${insTable([["Measure"], ["Typical", "num"], ["Middle half", "num"], ["n", "num"], [""]], rows, "numbers-table")}
    ${n.tmBins.length ? `<h3 class="h3">Thermal mass, learned from your mashes <span class="n">n=${n.tm.n}</span></h3>
      <p class="note">For each mash: the thermal mass that would have landed it exactly on the rest temperature it reached, from the water temperature you heated to. Typical ${f1(n.tm.median, 2)} (middle half ${f1(n.tm.p25, 2)}–${f1(n.tm.p75, 2)}).</p>
      ${insTable([["Grain temp"], ["Brews", "num"], ["Learned", "num"], ["Your table", "num"]], n.tmBins.map(b => `<tr><td>${b.lo}–${b.hi - 1}°F</td><td class="num">${b.n}</td><td class="num">${f1(b.tm, 3)}</td><td class="num">${f1(b.current, 3)}</td></tr>`), "t-tm")}
      ${n.suggestedTable.length >= 2 ? `<div class="btns mt"><button class="btn sm" id="tm-apply">Use learned values in my thermal-mass table</button></div><p class="note">Only grain-temperature ranges with 3+ brews are used. You can undo it in Settings.</p>` : ""}` : ""}`;
}
async function applyTM() {
  if (!lastSuggested?.length) return;
  const bd = Config.get("brewday"), old = structuredClone(bd.thermal_mass_by_grain_temp_f || []);
  if (!await ask(`Replace your thermal-mass table with the learned values?\n${lastSuggested.map(([t, v]) => `${t}°F → ${v}`).join("\n")}`, { ok: "Replace" })) return;
  Config.save("brewday", { ...bd, thermal_mass_by_grain_temp_f: lastSuggested });
  toast("Thermal-mass table updated", 5000, { label: "Undo", fn: () => { Config.save("brewday", { ...Config.get("brewday"), thermal_mass_by_grain_temp_f: old }); toast("Restored"); } });
}

extend("insights.section", { id: "numbers", title: "Hitting your numbers", order: 10, open: true, render: c => numbersHTML(c.brews), bind() { const ap = document.getElementById("tm-apply"); if (ap) ap.onclick = applyTM; } });
