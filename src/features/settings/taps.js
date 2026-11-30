/* Settings › Taps: your taps, in order. Their names show on brews and in taps.json (for a kegerator display, say). */
import { Config } from "../../data/config.js";
import { ask, toast } from "../../ui.js";
import { esc } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

extend("settings.section", { id: "taps", order: 45,
  render() {
    const taps = Config.get("brewday").taps || [];
    return `<details class="card" data-test="taps-settings"><summary>${icon("glass")}Taps</summary>
      <p class="note">Name your taps to say which beer is on which. BrewLog writes <b>taps.json</b> to your storage on every sync, for other apps such as a kegerator display (format in the README).</p>
      ${taps.map((t, i) => `<div class="btns" style="flex-wrap:nowrap;margin-bottom:6px"><input data-tapname="${i}" value="${esc(t)}" maxlength="40" aria-label="Tap name" style="flex:1"><button class="btn sm" data-tapdel="${i}" aria-label="Remove ${esc(t)}">✕</button></div>`).join("")}
      <button class="btn sm" id="tapadd">${icon("plus")}Tap</button>
    </details>`;
  },
  bind(m, redraw) {
    const bd = Config.get("brewday"), save = () => { Config.save("brewday"); redraw("Taps"); };
    m.querySelectorAll("[data-tapname]").forEach(el => el.onchange = () => {
      const v = el.value.trim(); if (!v || bd.taps.some((t, i) => t === v && i !== +el.dataset.tapname)) { toast("Each tap needs its own name"); el.value = bd.taps[+el.dataset.tapname]; return; }
      bd.taps[+el.dataset.tapname] = v; save(); toast("Saved"); });
    m.querySelectorAll("[data-tapdel]").forEach(el => el.onclick = async () => {
      if (!await ask(`Remove ${bd.taps[+el.dataset.tapdel]}? Beers already logged on it keep the name.`, { ok: "Remove" })) return;
      bd.taps.splice(+el.dataset.tapdel, 1); save(); });
    m.querySelector("#tapadd").onclick = () => { bd.taps = bd.taps || []; let n = bd.taps.length + 1; while (bd.taps.includes(`Tap ${n}`)) n++; bd.taps.push(`Tap ${n}`); save(); };
  } });
