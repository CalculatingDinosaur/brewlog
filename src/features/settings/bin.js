/* Settings › Recycling bin: deleted brews, kept in your storage's trash folder until you restore them or delete them for good */
import { binOrder } from "../../core/bin.js";
import { titleOf } from "../../brew.js";
import { Store } from "../../data/store.js";
import { ask, toast } from "../../ui.js";
import { esc } from "../../util.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

const when = iso => (iso || "").slice(0, 10);
extend("settings.section", { id: "bin", order: 12,
  render() {
    const list = binOrder(Store.bin);
    return `<details class="card" data-test="bin"><summary>${icon("trash")}Recycling bin${list.length ? ` <span class="note" style="font-weight:400">${list.length}</span>` : ""}</summary>
      <p class="note">Deleted brews wait here, on every device, until you restore them or delete them for good.</p>
      ${list.length ? `<div class="list">${list.map(e => `<div class="item" data-test="bin-item"><div class="t"><b>${esc(titleOf(e.brew))}</b>
          <span>${e.brew.batch ? "#" + esc(e.brew.batch) + " · " : ""}${esc(e.brew.date || "undated")} · deleted ${esc(when(e.deleted_at))}</span></div>
          <div class="btns" style="flex-wrap:nowrap"><button class="btn sm" data-binrestore="${esc(e.id)}">Restore</button><button class="btn sm" data-binforget="${esc(e.id)}" aria-label="Delete ${esc(titleOf(e.brew))} for good">✕</button></div></div>`).join("")}</div>
        <div class="btns mt"><button class="btn sm" id="binempty">Empty the bin</button></div>` : `<p class="note">The bin is empty.</p>`}
    </details>`;
  },
  bind(m, redraw) {
    const again = () => redraw("Recycling bin");
    m.querySelectorAll("[data-binrestore]").forEach(el => el.onclick = () => {
      const b = Store.restoreFromBin(el.dataset.binrestore);
      toast(b ? `Restored ${titleOf(b)}` : "That brew couldn't be restored"); again();
    });
    m.querySelectorAll("[data-binforget]").forEach(el => el.onclick = async () => {
      const e = Store.bin.find(x => x.id === el.dataset.binforget); if (!e) return;
      if (!await ask(`Delete ${titleOf(e.brew)} for good? This can't be undone.`, { ok: "Delete for good" })) return;
      Store.dropFromBin(e.id); toast("Deleted for good"); again();
    });
    const empty = m.querySelector("#binempty");
    if (empty) empty.onclick = async () => {
      if (!await ask(`Delete all ${Store.bin.length} brews in the bin for good? This can't be undone.`, { ok: "Empty the bin" })) return;
      Store.emptyBin(); toast("Bin emptied"); again();
    };
  } });
