/* How a brew is brewed on its equipment: sparge method (fly, batch or none), automated systems, and the brew-day steps that go with them. Pure. */

export const SPARGE_METHODS = { fly: "Fly sparge", batch: "Batch sparge", none: "No sparge (full volume / BIAB)" };
export const DEFAULT_ABSORPTION = 0.12;   // gal of water the grain keeps, per lb (a typical value; set it on the profile)
const SPARGE_STEPS = new Set(["vorlauf", "runnings", "heat_sparge", "sparge_ready", "sparge_start", "sparge_end"]);
/* cards that don't apply when a machine runs the mash and boil */
export const MANUAL_ONLY_CARDS = new Set(["weigh-measure", "water", "mash", "lauter", "boil"]);
/* a short brew day for automated systems, used until the profile has its own steps */
export const AUTOMATED_STEPS = [
  { type: "mash_in", label: "Started the brew" }, { type: "flameout", label: "Brew finished" },
  { type: "transfer_end", label: "Chilled and transferred" }, { type: "pitch", label: "Pitched yeast" },
];

export const isAutomated = profile => profile?.type === "automated";
/* the brew's own choice, else its equipment's, else no sparge for automated systems and fly sparge otherwise */
export function spargeMethodOf(b, profile) {
  return b?.lauter?.sparge_method || profile?.sparge || (isAutomated(profile) ? "none" : "fly");
}
/* BeerXML has no sparge field, but BeerSmith's mash profile names often say ("…, Batch Sparge", "BIAB, …") */
export function methodFromMashName(name) {
  const s = String(name || "").toLowerCase();
  return /batch sparge/.test(s) ? "batch" : /fly sparge/.test(s) ? "fly" : /no sparge|biab|full volume/.test(s) ? "none" : null;
}
/* the brew-day steps for a brew: its equipment's own list, else the short automated list, else the default list —
   without sparge steps when there's no sparge */
export function stepsFor(profile, defaults = [], method = "fly") {
  const list = profile?.events?.length ? profile.events : isAutomated(profile) ? AUTOMATED_STEPS : defaults;
  return method === "none" ? list.filter(e => !SPARGE_STEPS.has(e.type)) : list;
}
/* no sparge: all the water goes in at mash-in — the pre-boil volume plus what the grain keeps */
export function fullVolumeStrike(preboilGal, grainLb, absorption = DEFAULT_ABSORPTION) {
  return Number.isFinite(preboilGal) && Number.isFinite(grainLb) && preboilGal > 0 && grainLb > 0 ? Math.round((preboilGal + grainLb * absorption) * 100) / 100 : null;
}

/* What a recipe's efficiency target means on this equipment: "brewhouse" (the BeerXML convention, the default) or "mash"
   (some brewers set BeerSmith's or ProMash's efficiency to their mash efficiency). The results compare the target with that one. */
export const effTargetIs = profile => profile?.recipe_efficiency === "mash" ? "mash" : "brewhouse";
