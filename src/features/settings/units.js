/* Settings › Units: imperial or metric, chosen separately for grain, hops, volumes, temperatures and vessel sizes.
   Only what you see and type changes; brew files keep their units, so switching back and forth is always safe. */
import { UNIT_KINDS, unitsChoice } from "../../core/units.js";
import { Config } from "../../data/config.js";
import { toast } from "../../ui.js";
import { esc } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "units", order: 15,
  render() {
    const c = unitsChoice();
    return `<details class="card" data-test="units-settings"><summary>${icon("scale")}Units</summary>
      <p class="note">What you see and type. Your brew files don't change, so you can switch any time.</p>
      <div class="grid">${Object.entries(UNIT_KINDS).map(([k, d]) => `<div class="f"><label>${esc(d.label)}</label>
        <select data-unitkind="${esc(k)}">${["imperial", "metric"].map(s => `<option value="${s}" ${c[k] === s ? "selected" : ""}>${s === "imperial" ? "Imperial" : "Metric"} (${esc(d[s])})</option>`).join("")}</select></div>`).join("")}</div>
    </details>`;
  },
  bind(m, redraw) {
    m.querySelectorAll("[data-unitkind]").forEach(el => el.onchange = () => {
      const bd = Config.get("brewday"); bd.units = { ...unitsChoice(), [el.dataset.unitkind]: el.value }; Config.save("brewday");
      toast("Saved"); redraw("Units");
    });
  } });
