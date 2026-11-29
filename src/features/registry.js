/* Feature registry: screens are assembled from what features register, so adding a feature is adding a file
   (and one import line in features/index.js), not editing the screens.

   Slots (each item may have `order`; lower comes first):
     brew.action   { id, label, run(b), show?(b) }                       buttons in the brew's top card (Summary, Print, …)
     brew.header   { id, render(ctx) → html }                    extra lines under the top card's comparison
     brew.card     { id, render(ctx) → html, bind(ctx), show?(b) } the brew screen's cards (show: only for some brews)
     brew.refresh  { id, run(ctx) }                              after every edit (worked-out numbers, summaries)
     brew.opened   { id, run(ctx) }                              after the brew screen is drawn (timers, screen cues)
     settings.section  { id, render() → html, bind(root, redraw) }
     insights.section  { id, title, render(brews, ctx) → html, bind?(root, ctx), open? }

   ctx for brew slots: { b: the open brew, prev: the previous brew of the same recipe, cal: pH calibration, phOn, open }
   Everything a feature renders must escape data with esc() or the html`` helper (src/html.js). */
import { esc } from "../util.js";

const SLOTS = new Map();
/* run one feature's code; if it throws, the rest of the screen still works and the feature shows what went wrong */
export function safely(fn, fallback) { try { return fn(); } catch (e) { console.error(e); return typeof fallback === "function" ? fallback(e) : fallback; } }
export const failedCard = id => e => `<div class="card"><p class="warn">${esc(id)} couldn't be shown: ${esc(e.message)}</p></div>`;
export function extend(slot, item) {
  if (!SLOTS.has(slot)) SLOTS.set(slot, []);
  const list = SLOTS.get(slot), i = list.findIndex(x => x.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);       // re-registering replaces (handy while developing)
}
export function extensions(slot) { return [...(SLOTS.get(slot) || [])].sort((a, b) => (a.order ?? 100) - (b.order ?? 100)); }
