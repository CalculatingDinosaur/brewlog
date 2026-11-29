/* Splits: one mash, more than one beer (split boils, split fermentations, parti-gyle). Pure.
   The mash, lauter and the batch's efficiency belong to the brew and count once; each split keeps its own
   volume, OG, pH, hops (when they differ from the recipe's), yeast, fermentation and tasting. */

export const SPLIT_LETTERS = "ABCDEFGH";

/* a new, empty split; hops are left out so the split follows the recipe until it gets its own */
export function blankSplit(index) {
  return { name: `Split ${SPLIT_LETTERS[index] || index + 1}`, gal: null, og: null, ph: null, notes: [] };
}

/* the hops this split was brewed with: its own, or the recipe's */
export function splitHops(b, s) {
  return s?.hops?.length ? s.hops : b?.recipe?.hops || [];
}
export const hasOwnHops = s => !!s?.hops?.length;

/* a recipe-shaped view of one split, for the hop table and IBU maths */
export function splitRecipe(b, s) {
  const r = b?.recipe || {}, own = hasOwnHops(s);
  const est = own ? { ...(r.est || {}), ...(s.est || {}), ibu: s.est?.ibu ?? null } : { ...(r.est || {}), ...(s?.est || {}) };
  return { ...r, hops: splitHops(b, s), est };
}

/* total volume across the splits that have one (null when none do) */
export function splitsGal(b) {
  const v = (b?.splits || []).map(s => s.gal).filter(g => g > 0);
  return v.length ? Math.round(v.reduce((a, g) => a + g, 0) * 100) / 100 : null;
}

/* remove split i; readings taken in Brix or °P for later splits move down with them */
export function removeSplit(b, i) {
  b.splits.splice(i, 1);
  if (b.readings) {
    const moved = {};
    for (const [k, v] of Object.entries(b.readings)) {
      const m = /^splits\.(\d+)\.(.+)$/.exec(k);
      if (!m) { moved[k] = v; continue; }
      const n = +m[1];
      if (n < i) moved[k] = v; else if (n > i) moved[`splits.${n - 1}.${m[2]}`] = v;
    }
    b.readings = moved;
    if (!Object.keys(moved).length) delete b.readings;
  }
  if (!b.splits.length) delete b.splits;
}
