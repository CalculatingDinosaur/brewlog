/* Where a brew is, and which cards that puts first and open. Pure.
   Cards say which stage they belong to (brew.card `stage`: "plan" | "day" | "after"); brew-day steps say which card they happen in. */

/* the card each brew-day step happens in */
export const STEP_CARD = {
  heat_strike: "mash", strike_ready: "mash", mash_in: "mash", mash_check: "mash", infusion: "mash", decoction: "mash",
  vorlauf: "lauter", runnings: "lauter", heat_sparge: "lauter", sparge_ready: "lauter", sparge_start: "lauter", sparge_end: "lauter",
  heat_boil: "boil", boil_start: "boil", boil_pause: "boil", hop_addition: "boil", whirlpool_start: "boil", whirlpool_end: "boil", flameout: "boil",
  chill_start: "knockout", chill_end: "knockout", transfer_start: "knockout", transfer_end: "knockout", pitch: "yeast",
};
/* which groups come first, by status. While brewing the plan stays near the top (you weigh, add salts and follow the hop schedule all day). */
const GROUPS = { planned: ["plan", "day", "after"], brewing: ["plan", "day", "after"], brewed: ["after", "plan", "day"] };
/* the fixed order, for anyone who'd rather nothing moved: a brew day from start to finish */
export const FIXED_ORDER = ["timeline", "weigh-measure", "recipe", "water", "mash", "lauter", "boil", "knockout", "splits", "yeast", "fermentation", "serving", "tasting", "notes", "family"];

/* cards: [{ id, stage, order }] → the same cards in the order to show them. While brewing, the timeline and then the card
   for the next step lead; the other brew-day cards keep their process order. */
export function orderCards(cards, status, currentId = null, mode = "stage") {
  if (mode === "fixed") { const at = c => { const i = FIXED_ORDER.indexOf(c.id); return i < 0 ? 900 + (c.order ?? 100) : i; }; return [...cards].sort((a, b) => at(a) - at(b)); }
  const groups = GROUPS[status] || GROUPS.planned, rank = c => groups.indexOf(c.stage || "day");
  const lead = c => status !== "brewing" ? 2 : c.id === "timeline" ? 0 : c.id === currentId ? 1 : 2;
  return [...cards].sort((a, b) => lead(a) - lead(b) || rank(a) - rank(b) || (a.order ?? 100) - (b.order ?? 100));
}
/* which cards start open: planning opens the plan, brewing opens the timeline and the current step's card, a finished brew its results */
export function defaultOpen(card, status, currentId = null) {
  if (status === "brewing") return card.id === "timeline" || card.id === currentId;
  if (status === "brewed") return card.stage === "after";
  return card.stage === "plan" || card.id === "timeline";
}
