/* Kettle math for brew day: topping off to the expected pre-boil numbers, and where the boil will land with what to do if it's off.
   Pure. Gravity "points" are (SG − 1) × 1000 per gallon; the sugar in the kettle doesn't change in the boil, only the water does. */
const isNumK = Number.isFinite;
const rndK = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
export const pts = (gal, sg) => isNumK(gal) && isNumK(sg) ? gal * (sg - 1) * 1000 : null;
const sgOf = (points, gal) => gal > 0 ? rndK(1 + points / gal / 1000, 4) : null;
const galFor = (points, sg) => sg > 1 ? points / ((sg - 1) * 1000) : null;

/* Approximate strength of sugars you might add, in gravity points per pound per gallon (check your bag) */
export const DEFAULT_SUGARS = [
  { name: "Table sugar", ppg: 46, show: true },
  { name: "Corn sugar (dextrose)", ppg: 42, show: true },
  { name: "Dry malt extract (DME)", ppg: 44, show: true },
  { name: "Liquid malt extract", ppg: 36, show: false },
  { name: "Honey", ppg: 35, show: false },
];

/* Expected pre-boil gravity when the brew doesn't have one: the target OG's sugar spread over the pre-boil volume */
export function expectedPreboilSG(preGal, postGal, og) {
  return isNumK(preGal) && isNumK(postGal) && isNumK(og) && preGal > 0 ? sgOf(pts(postGal, og), preGal) : null;
}

/* Stopped the runnings short on volume but strong on gravity: how much water brings it to the expected gravity, or volume.
   actual/expected: { gal, sg }. Returns null when there's nothing to top off. */
export function topOff(actual, expected) {
  const a = pts(actual?.gal, actual?.sg), e = pts(expected?.gal, expected?.sg);
  if (a == null || e == null || actual.gal >= expected.gal - 0.05) return null;
  const options = [];
  const toGravity = galFor(a, expected.sg) - actual.gal;
  if (toGravity > 0.05) options.push({ key: "gravity", add: rndK(toGravity, 2), gal: rndK(actual.gal + toGravity, 2), sg: expected.sg });
  const toVolume = expected.gal - actual.gal;
  options.push({ key: "volume", add: rndK(toVolume, 2), gal: rndK(expected.gal, 2), sg: sgOf(a, expected.gal) });
  return { options, short: a < e - 1 ? rndK(e - a, 0) : 0 };   // short: points missing even at the expected volume
}

/* Where the boil lands: kettle volume and gravity now, plus water already added, boiled for `minutes` losing `evapPct` % of the starting volume an hour */
export function predictBoil({ gal, sg, topup = 0, minutes, evapPct }) {
  if (!isNumK(gal) || !isNumK(sg) || !isNumK(minutes) || !isNumK(evapPct)) return null;
  const start = gal + (isNumK(topup) ? topup : 0), perMin = start * evapPct / 100 / 60, post = start - perMin * minutes;
  if (post <= 0) return null;
  return { start: rndK(start, 2), post: rndK(post, 2), og: sgOf(pts(gal, sg), post), points: pts(gal, sg), perMin };
}

/* What to do if the predicted OG is off target. target: { og }. Returns { status: "on" | "low" | "high", options: [...] } */
export function boilOptions(pred, target, sugars = DEFAULT_SUGARS) {
  if (!pred || !isNumK(target?.og)) return null;
  const diff = (pred.og - target.og) * 1000;
  if (Math.abs(diff) < 1) return { status: "on", diff: rndK(diff, 1), options: [] };
  const need = galFor(pred.points, target.og), options = [];
  if (diff < 0) {
    const extraMin = (pred.post - need) / pred.perMin;
    if (extraMin >= 1 && extraMin <= 120) options.push({ key: "boil", minutes: Math.round(extraMin), gal: rndK(need, 2), og: target.og });
    const deficit = (target.og - 1) * 1000 * pred.post - pred.points;
    for (const s of sugars.filter(x => x.show && x.ppg > 0)) options.push({ key: "sugar", name: s.name, lb: rndK(deficit / s.ppg, 2), gal: pred.post, og: target.og });
  } else {
    options.push({ key: "water", add: rndK(need - pred.post, 2), gal: rndK(need, 2), og: target.og });
  }
  options.push({ key: "accept", gal: pred.post, og: pred.og });
  return { status: diff < 0 ? "low" : "high", diff: rndK(diff, 1), options };
}
