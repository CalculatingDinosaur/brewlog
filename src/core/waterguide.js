/* Water ranges and flavor guidance. Pure. Ranges live in config/water-guide.json (defaults below, from published sources). */

export const DEFAULT_WATER_GUIDE = {
  schema: "brewlog/water-guide@1",
  ions: {
    ca:  { label: "Calcium",   range: [50, 150], note: "Lowers mash pH; helps yeast, clarity and stability. Below ~50 can hurt fermentation; above ~200 tastes minerally." },
    mg:  { label: "Magnesium", range: [5, 30],   note: "Yeast nutrient. Above ~30 can taste sour-bitter or metallic." },
    na:  { label: "Sodium",    range: [0, 150],  note: "Rounds out malt at low levels; salty or harsh above ~150 (many brewers stay under 50)." },
    cl:  { label: "Chloride",  range: [0, 250],  note: "Fuller, rounder, sweeter malt impression." },
    so4: { label: "Sulfate",   range: [50, 350], note: "Drier finish, crisper and more assertive hop bitterness. 50–150 for most beers, 150–350 for very bitter ones." },
    alk: { label: "Alkalinity", range: [0, 200], note: "As CaCO₃. Raises mash pH; dark, roasty grists can handle more, pale beers want little." },
  },
  ratio_bands: [[0, 0.4, "Too malty"], [0.4, 0.6, "Very malty"], [0.6, 0.8, "Malty"], [0.8, 1.5, "Balanced"], [1.5, 2, "Slightly bitter"], [2, 4, "Bitter"], [4, 9, "Very bitter"], [9, null, "Too bitter"]],
  mash_ph: { low: 5.2, high: 5.6, note: "Room-temperature reading. Paler beers toward the low end, dark beers toward the high end." },
  profiles: [
    { id: "general", name: "General ranges only" },
    { id: "hoppy", name: "Hoppy & dry (West Coast IPA, pale ale)", ca: [75, 150], so4: [200, 350], cl: [50, 100], ratio: [2, 4], match: "ipa|pale ale|apa|bitter|pilsner|pilsener|kolsch|kölsch" },
    { id: "juicy", name: "Soft & juicy (hazy / NE IPA)", ca: [100, 200], so4: [75, 150], cl: [100, 200], ratio: [0.5, 1], match: "hazy|neipa|new england|juicy" },
    { id: "balanced", name: "Balanced (all-purpose start)", ca: [50, 100], mg: [5, 25], na: [0, 50], so4: [50, 70], cl: [50, 70], ratio: [0.8, 1.5], match: "" },
    { id: "malty", name: "Malty (amber, brown, Märzen, stout)", ca: [50, 100], so4: [25, 75], cl: [50, 150], ratio: [0.4, 0.8], match: "brown|amber|marzen|märzen|oktoberfest|dunkel|bock|scotch|shilling|stout|porter|mild|wee heavy|barleywine" },
    { id: "soft", name: "Very soft (Bohemian Pilsner)", ca: [7, 15], so4: [5, 10], cl: [5, 10], match: "bohemian|czech" },
  ],
  sources: [
    "Ion ranges: John Palmer, How to Brew ch. 15; BYO “Reading a water report”; Brewer's Friend water guide",
    "Sulfate:chloride bands: John Palmer's water spreadsheet (via BeerSmith); typical 50–250 ppm SO₄, 0–250 ppm Cl (Palmer & Kaminski, Water)",
    "Style targets: Craft Beer & Brewing water calculator (West Coast IPA, NE IPA, Bohemian Pilsner); Brewer's Friend all-purpose profile; malty profile follows Palmer's 1:2 rule of thumb",
  ],
};

export function ratioBand(ratio, bands = DEFAULT_WATER_GUIDE.ratio_bands) {
  if (ratio == null || !Number.isFinite(ratio)) return null;
  return (bands.find(([lo, hi]) => ratio >= lo && (hi == null || ratio < hi)) || bands.at(-1))[2];
}
/* "low", "ok" or "high" against [lo, hi] */
export function ionStatus(v, range) {
  if (v == null || !range) return null;
  return v < range[0] ? "low" : v > range[1] ? "high" : "ok";
}
/* Guess a profile from the recipe's style name (you can always pick another). `match` is plain words separated by | — not a pattern. */
export function profileFor(styleName, guide = DEFAULT_WATER_GUIDE) {
  const s = (styleName || "").toLowerCase();
  for (const id of ["soft", "juicy", "malty", "hoppy"]) {
    const p = guide.profiles.find(x => x.id === id);
    if (p?.match && p.match.toLowerCase().split("|").map(w => w.trim()).some(w => w && s.includes(w))) return id;
  }
  return "balanced";
}
