/* Settings › Water: your water report(s); new brews use the latest */
import { Config } from "../../data/config.js";
import { toast } from "../../ui.js";
import { $, esc, today } from "../../util.js";
import { cfgInput } from "../../views/settings.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "water", order: 50,
  render() {
    const wa = Config.get("water"), wp = wa.profiles.find(p => p.id === wa.default) || wa.profiles[0], wc = wp?.history?.at(-1);
    return `<details class="card"><summary>${icon("drop")}Water</summary>
      ${wp ? `<p class="note">${esc(wp.name)} · ${wp.history?.length || 1} report${(wp.history?.length || 1) > 1 ? "s" : ""}. New brews use the latest values. Editing changes the latest report; “Save as new report” keeps history.</p>
        <div class="grid">${[["ca", "Calcium"], ["mg", "Magnesium"], ["na", "Sodium"], ["cl", "Chloride"], ["so4", "Sulfate"], ["alkalinity_caco3", "Alkalinity as CaCO₃"]].map(([k, l]) => cfgInput("water", `profiles.${wa.profiles.indexOf(wp)}.history.${wp.history.length - 1}.${k}`, l, { unit: "ppm" })).join("")}</div>
        <div class="btns mt"><button class="btn sm" id="wnew">Save as new report (today)</button></div>
        ${wp.history?.length > 1 ? `<table class="mt"><tr><th>From</th><th class="num">Ca</th><th class="num">Mg</th><th class="num">Alk</th></tr>${wp.history.map(h => `<tr><td>${esc(h.valid_from || "")}</td><td class="num">${esc(h.ca)}</td><td class="num">${esc(h.mg)}</td><td class="num">${esc(h.alkalinity_caco3)}</td></tr>`).join("")}</table>` : ""}
        ${wc?.note ? `<p class="note warn">${esc(wc.note)}</p>` : ""}`
      : `<p class="note">No water profile yet.</p><button class="btn sm" id="wcreate">Create one</button>`}
    </details>`;
  },
  bind(m, redraw) {
    const wa = Config.get("water"), wp = wa.profiles.find(p => p.id === wa.default) || wa.profiles[0];
  $("#wnew") && ($("#wnew").onclick = () => { const last = wp.history.at(-1); last.valid_to = today(); wp.history.push({ ...structuredClone(last), valid_from: today(), valid_to: null, source: "entered in BrewLog", note: undefined });
    Config.save("water"); toast("New report started — edit the values"); redraw("Water"); });
  $("#wcreate") && ($("#wcreate").onclick = () => { wa.profiles.push({ id: "water", name: "My water", history: [{ valid_from: today(), valid_to: null, ca: 0, mg: 0, na: 0, cl: 0, so4: 0, alkalinity_caco3: 0, ph: 7 }] }); wa.default = "water"; Config.save("water"); redraw("Water"); });
  } });
