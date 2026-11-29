/* Counting yeast with a hemocytometer: cells counted × starter dilution × slide factor = cells per ml, scaled by viability. Pure. */
export const DEFAULT_YEAST_COUNT = { dilution: 100, factor: 10000 };
export const yeastCountDefaults = brewday => ({ ...DEFAULT_YEAST_COUNT, ...(brewday?.yeast_count || {}) });

/* count: { cells, dilution, factor, viability_pct } → { perMl, viablePerMl } (null when there's no count) */
export function countDensity(count, defaults = DEFAULT_YEAST_COUNT) {
  const cells = count?.cells;
  if (!Number.isFinite(cells) || cells <= 0) return null;
  const dil = count.dilution ?? defaults.dilution, fac = count.factor ?? defaults.factor, via = count.viability_pct ?? 100;
  if (!(dil > 0) || !(fac > 0) || !(via > 0)) return null;
  const perMl = cells * dil * fac;
  return { perMl, viablePerMl: perMl * Math.min(via, 100) / 100 };
}
/* ml of starter that holds the cells needed */
export const starterMlFor = (cellsNeeded, viablePerMl) => cellsNeeded > 0 && viablePerMl > 0 ? Math.round(cellsNeeded / viablePerMl) : null;
/* 600000000 → "600 M", 1.2e9 → "1.2 B" */
export const fmtCells = n => n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)} B` : `${Math.round(n / 1e6)} M`;
