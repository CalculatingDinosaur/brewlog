/* What's on tap. Each brew keeps its own serving history (brew.serving: kegs and bottlings with dates); from those the app
   writes taps.json next to index.json in your storage: a small, stable file another app (a kegerator display, say) can read.
   Pure. The taps.json format is documented in README.md and checked by schema/taps.schema.json. */
import { srmColor } from "./recipe.js";

export const TAPS_SCHEMA = "brewlog/taps@1";
const DAY = 86400000;

/* what's pouring from this brew now: serving entries put on and not yet kicked */
export const servingNow = b => (b?.serving || []).filter(s => s.on && !s.kicked);
export const daysBetween = (from, to) => from && to ? Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY)) : null;
/* "3 days", "2 weeks", "4 months" */
export function sinceText(days) {
  if (days == null) return "";
  return days < 14 ? `${days} day${days === 1 ? "" : "s"}` : days < 70 ? `${Math.round(days / 7)} weeks` : `${Math.round(days / 30.4)} months`;
}

/* the brew currently on a tap (other than skip), if any: { brew, entry } */
export function onTap(brews, tap, skipId = null) {
  if (!tap) return null;
  for (const b of brews) { if (b.id === skipId) continue; const s = servingNow(b).find(x => x.tap === tap); if (s) return { brew: b, entry: s }; }
  return null;
}

/* taps.json: every configured tap in your order (empty ones included, beer: null), then anything pouring without a named tap */
export function tapsFile(brews, tapNames = [], today) {
  const pouring = brews.flatMap(b => servingNow(b).map(s => ({ b, s })));
  const beer = ({ b, s }) => {
    const og = b.knockout?.og ?? null, fg = b.fermentation?.fg ?? null, srm = b.recipe?.est?.srm ?? null;
    return {
      brew_id: b.id, name: b.name, version: b.version ?? null, batch: b.batch ?? null, split: s.split ?? null,
      style: b.recipe?.style?.name ?? null, kind: s.kind || "keg",
      brewed: b.date ?? null, on_tap: s.on, days_on: daysBetween(s.on, today),
      og, fg, abv: og && fg ? Math.round((og - fg) * 131.25 * 10) / 10 : b.recipe?.est?.abv_pct ?? null,
      ibu: b.recipe?.est?.ibu ?? null, srm, color: srmColor(srm), note: s.note ?? null,
    };
  };
  const named = tapNames.map(t => { const p = pouring.find(x => x.s.tap === t); return { tap: t, beer: p ? beer(p) : null }; });
  const loose = pouring.filter(x => !x.s.tap || !tapNames.includes(x.s.tap)).map(x => ({ tap: x.s.tap || null, beer: beer(x) }));
  return { schema: TAPS_SCHEMA, updated: today, taps: [...named, ...loose] };
}
