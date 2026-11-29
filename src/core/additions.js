/* Boil additions: parsing what you type and keeping the list in boil order. Pure. */

/* Order: most minutes left first; flameout/whirlpool (0 min) next; anything without a time last.
   Additions with the same time keep the order they were added. */
export function additionKey(a) { return a.time_min != null ? +a.time_min : a.stage ? 0 : -1; }
export function sortAdditions(list) {
  return list.map((a, i) => [a, i]).sort((x, y) => additionKey(y[0]) - additionKey(x[0]) || x[1] - y[1]).map(x => x[0]);
}

/* "15g Citra @ 5", "1 tab Whirlfloc", "Coriander" — a separate minutes box wins over "@ n" in the text */
export function parseAddition(text, minutes = null) {
  const t = (text || "").trim(); if (!t) return null;
  const m = t.match(/^([\d.]+)\s*(g|oz|ml|tsp|tbsp|lb|tab|tabs)?\s+(.+?)(?:\s*@\s*(\d+)\s*(?:min)?)?$/i);
  const at = m ? (m[4] != null ? +m[4] : null) : (t.match(/@\s*(\d+)/) ? +t.match(/@\s*(\d+)/)[1] : null);
  const time = minutes != null && minutes !== "" && Number.isFinite(+minutes) ? +minutes : at;
  const base = m ? { amount: +m[1], unit: (m[2] || "g").toLowerCase(), name: m[3].trim() } : { amount: null, unit: null, name: t.replace(/\s*@\s*\d+\s*(min)?$/i, "").trim() };
  return { ...base, time_min: time, stage: time === 0 ? "Flameout/whirlpool" : null, done_at: null };
}
