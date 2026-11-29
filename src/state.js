
/* Shared app state: the brew being edited, the previous brew of the same recipe, undo history, current tab, preview data */
export const S = { cur: null, prev: null, calc: {}, undo: [], redo: [], lastSnap: null, commitT: null, tab: "brews", seed: null };
