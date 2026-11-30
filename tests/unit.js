/* BrewLog unit tests. Open tests/unit.html in a browser (served over http, e.g. GitHub Pages or `npx serve`).
   Expected values come from real brew-day notes and spreadsheets where possible, so a change that
   breaks the math shows up here immediately. */
import { B } from "../src/core/brewmath.js";
import { V, expectedVolumes } from "../src/core/volumes.js";
import { waterIons, residualAlk, maltClass, predictMashPH, lacticForTarget } from "../src/core/water.js";
import { parseBeerXML } from "../src/core/beerxml.js";
import { clock12, evDetails, nextStepIndex } from "../src/core/timeline.js";
import { upgradeBrew, upgradeConfig, eventType, time24, hoursFrom, BREW_SCHEMA, EVENT_TYPES } from "../src/core/migrate.js";
import { derive, setSameVesselSource } from "../src/core/derive.js";
import { planPull, idFromPath } from "../src/core/syncplan.js";
import { DropboxConnector } from "../src/data/connectors/dropbox.js";
import { Dbx } from "../src/data/dropbox.js";
import { familyName, historyStats } from "../src/core/history.js";
import { calibrationPoints, summarize } from "../src/core/calibration.js";
import { esc, slug, normName, num, getp, setp } from "../src/util.js";
import { sortAdditions, parseAddition } from "../src/core/additions.js";
import { merge3, takeRemote } from "../src/core/merge.js";
import { stats, corr, lagHours, strainName, maltName, hopName, brewDayTimes, learnedThermalMass, rebrews, yeast as yeastStats, favorites, filterBrews } from "../src/core/insights.js";
import { weighMeasure, lastTime, brewCues } from "../src/core/brewplan.js";
import { DEFAULT_WATER_GUIDE, ratioBand, ionStatus, profileFor } from "../src/core/waterguide.js";
import { checkFile, schemaProblems } from "../src/core/schemacheck.js";
import { safely, failedCard } from "../src/features/registry.js";
import { learnedFor, boilOffPct, boilMinutes, kettleLossGal, sourceProfiles, effectiveEquipment, thermalMassTableFor, missingProfiles, thermalMassTable } from "../src/core/learned.js";
import { topOff, predictBoil, boilOptions, expectedPreboilSG, DEFAULT_SUGARS } from "../src/core/kettle.js";
import { grainShares, pctText, yeastLine, sameYeast, yeastCodeStale } from "../src/core/recipe.js";
import { orderCards, defaultOpen, STEP_CARD } from "../src/core/stage.js";
import { hopIBUs, hopBitterness, ibuText } from "../src/core/ibu.js";
import { countDensity, starterMlFor, fmtCells } from "../src/core/yeastcount.js";
import { blankSplit, splitRecipe, splitsGal, removeSplit } from "../src/core/splits.js";
import { setUnitsSource, qty, qtyFixed, deltaQty, toShown, fromShown, unitField, hopAmount, ratioUnit } from "../src/core/units.js";
import { binEntry, binPath, planBinPull, binOrder } from "../src/core/bin.js";
import { checkBrewEdit, diffPaths, changeLine } from "../src/core/jsonedit.js";
import { hopSimilarity, billShares, grainSimilarity, recipeChanges, lineageOf, relativesOf, twinsUnderOtherNames, yeastFamily, maltType, hopKey, brewSimilarity } from "../src/core/connections.js";
import { tapsFile, servingNow, onTap, sinceText, daysBetween } from "../src/core/taps.js";
import { snapshotsToRemove } from "../src/data/snapshots.js";
import { spargeMethodOf, methodFromMashName, stepsFor, fullVolumeStrike, AUTOMATED_STEPS } from "../src/core/process.js";
import { resultsFor } from "../src/core/results.js";
import { srmColor } from "../src/core/recipe.js";
import { toSG, readEntry, defaultUnit, gravityCfg, recalcReadings, wcfFrom } from "../src/core/gravity.js";

const results = [];
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, msg: e.message }); }
}
async function testAsync(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, msg: e.message }); }
}
function eq(actual, expected, tol = 0) {
  const ok = typeof expected === "number" ? Math.abs(actual - expected) <= tol : JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) throw new Error(`expected ${JSON.stringify(expected)}${tol ? " ±" + tol : ""}, got ${JSON.stringify(actual)}`);
}

/* ---------- gravity, strike, efficiency, yeast ---------- */
test("13 °P → 1.053 SG (from real brew notes)", () => eq(B.platoToSG(13), 1.0527, 0.0005));
test("1.063 SG → 15.4 °P (from real brew notes)", () => eq(B.sgToPlato(1.063), 15.4, 0.1));
test("20.5 °P first runnings → 1.085 SG", () => eq(B.platoToSG(20.5), 1.085, 0.001));
test("Brix with wort correction 1.04: 14 Brix → 1.055", () => eq(B.brixToSG(14), 1.0555, 0.001));
test("Strike temp: rest 150, grain 70°F, TM 0.38, 1.25 qt/lb → 174.31°F (from real brew notes)", () => eq(B.strike(150, 70, 0.38, 1.25), 174.32, 0.02));
const TM = [[40, 0.42], [58, 0.375], [67, 0.31], [90, 0.25]];
test("Thermal mass table: exact point 67°F → 0.31", () => eq(B.thermalMassFor(67, TM), 0.31, 1e-9));
test("Thermal mass table: interpolates 78.5°F → 0.28", () => eq(B.thermalMassFor(78.5, TM), 0.28, 1e-9));
test("Thermal mass table: clamps below 40°F", () => eq(B.thermalMassFor(20, TM), 0.42));
test("Thermal mass: no table → null", () => eq(B.thermalMassFor(60, []), null));
const IPA = [{ lb: 10, potential_sg: 1.0368 }, { lb: 1.25, potential_sg: 1.0368 }, { lb: 0.75, potential_sg: 1.03312 }, { lb: 0.5, potential_sg: 1.035834 }];
test("Mash efficiency: 7.5 gal @ 1.053 → 87.0% (matches note)", () => eq(B.eff(IPA, 7.5, 1.053), 87.0, 0.1));
test("Brewhouse efficiency: 5.75 gal @ 1.063 → 79.3% (matches BeerSmith)", () => eq(B.eff(IPA, 5.75, 1.063), 79.3, 0.1));
test("Efficiency without data → null", () => eq(B.eff(IPA, null, 1.05), null));
test("Cells: 0.75 M/ml/°P, 5.75 gal @ 13.8 °P → 225 billion (real note: 225,278,100,000)", () => eq(B.cellsNeeded(0.75, 5.75, B.platoToSG(13.8)) / 1e9, 225.3, 0.3));
test("ABV and attenuation: 1.063 → 1.007", () => { eq(B.abv(1.063, 1.007), 7.35, 0.01); eq(B.atten(1.063, 1.007), 88.9, 0.1); });

/* ---------- vessels and volumes ---------- */
const K15 = { radius_in: 9, height_in: 14, offset_in: 0 }, K5 = { radius_in: 6, height_in: 10, offset_in: 0 };   // made-up vessels
test("Big kettle (r 9 in): 9 gal → 8.17 in", () => eq(V.inchesFor(K15, 9), 8.17, 0.005));
test("Big kettle: 7.5 gal → 6.81 in", () => eq(V.inchesFor(K15, 7.5), 6.81, 0.005));
test("Big kettle: 13 gal → 11.80 in", () => eq(V.inchesFor(K15, 13), 11.80, 0.005));
test("Small pot (r 6 in): 3.5 gal → 7.15 in", () => eq(V.inchesFor(K5, 3.5), 7.15, 0.005));
test("Inches → gallons is the inverse", () => eq(V.gallonsFor(K15, V.inchesFor(K15, 6.25)), 6.25, 1e-9));
test("Offset is added to ruler depth and removed on the way back", () => { const v = { ...K15, offset_in: 1 }; eq(V.inchesFor(v, 9), 9.17, 0.005); eq(V.gallonsFor(v, 9.1700), 9, 0.01); });
test("Capacity of the big kettle ≈ 15.4 gal", () => eq(V.capacity(K15), 15.42, 0.05));
const EQ = { boil_size_gal: 7.5, boil_min: 60, evap_rate_pct_per_hr: 20, cooling_loss_pct: 4, trub_chiller_loss_gal: 0 };
test("Expected volumes from BeerSmith-style equipment → 5.76 gal into fermenter", () => { const v = expectedVolumes(EQ); eq(v.post, 6.00, 0.01); eq(v.boiloff, 1.50, 0.01); eq(v.fermenter, 5.76, 0.01); });
test("Expected volumes: trub loss 0.25 → 5.51 gal", () => eq(expectedVolumes({ ...EQ, trub_chiller_loss_gal: 0.25 }).fermenter, 5.51, 0.01));
test("Expected volumes: no equipment → null", () => eq(expectedVolumes(null), null));

/* ---------- water chemistry ---------- */
const WATER = { ca: 30, mg: 6, na: 12, cl: 18, so4: 22, alkalinity_caco3: 80 };   // made-up tap water
test("Published salt values: 1 g/gal gypsum → Ca 61.5, SO₄ 147.4; CaCl₂·2H₂O → Ca 72.0, Cl 127.4", () => {
  const z = { ca: 0, mg: 0, na: 0, cl: 0, so4: 0, alkalinity_caco3: 0 };
  eq(waterIons(z, 1, { gypsum: 1 }).ca, 61.5); eq(waterIons(z, 1, { gypsum: 1 }).so4, 147.4); eq(waterIons(z, 1, { cacl2: 1 }).ca, 72.0); eq(waterIons(z, 1, { cacl2: 1 }).cl, 127.4); });
test("Salts: 3.5 g gypsum + 2 g CaCl₂ in 3.91 gal → Ca 121.9, Cl 83.2, SO₄ 153.9", () => {
  const i = waterIons(WATER, 3.91, { gypsum: 3.5, cacl2: 2 }); eq(i.ca, 121.9, 0.1); eq(i.cl, 83.2, 0.1); eq(i.so4, 153.9, 0.1); });
// Cross-check done once against John Palmer's RA sheet with real water: sulfate and chloride matched exactly; Palmer credits CaCl₂ with ~1.4 ppm less calcium.
test("Residual alkalinity (Kolbach) of that water → −10.6 ppm", () => eq(residualAlk(waterIons(WATER, 3.91, { gypsum: 3.5, cacl2: 2 })), -10.6, 0.1));
test("No volume → source water unchanged", () => eq(waterIons(WATER, null, { gypsum: 5 }).ca, 30));
test("Chalk effectiveness setting changes alkalinity", () => eq(waterIons(WATER, 4, { chalk: 2 }, { chalk_effectiveness: 1 }).alk - waterIons(WATER, 4, { chalk: 2 }, { chalk_effectiveness: 0.5 }).alk, 66.0, 0.5));
test("Malt classes", () => {
  eq(maltClass({ name: "Pale Malt, 2-Row", color_srm: 2 }).k, "base"); eq(maltClass({ name: "Pale Malt, 2-Row", color_srm: 2 }).pHdi, 5.72, 1e-9);
  eq(maltClass({ name: "Crystal 40", color_srm: 40 }).k, "crystal"); eq(maltClass({ name: "Crystal 40", color_srm: 40 }).pHdi, 5.018, 0.001);
  eq(maltClass({ name: "Carafa Special II", color_srm: 415 }).k, "roast"); eq(maltClass({ name: "Oats, Flaked", color_srm: 1 }).k, "adjunct");
  eq(maltClass({ name: "Acidulated Malt", color_srm: 2 }).k, "acid"); eq(maltClass({ name: "Cane Sugar", type: "Sugar" }), null); });
test("Acidulated malt carries ~2% lactic: 222 mEq/kg, so 0.5 lb ≈ 1.7 ml of 88% lactic", () => {
  eq(maltClass({ name: "Acidulated Malt", color_srm: 2 }).acid_meq_per_kg, 222.0, 0.1);
  const g = [{ name: "Pilsner", lb: 9, color_srm: 2 }], ions = waterIons(WATER, 3.5, {});
  eq(predictMashPH([...g, { name: "Acidulated Malt", lb: 0.5, color_srm: 2 }], 3.5, ions, 0), predictMashPH([...g, { name: "Pilsner", lb: 0.5, color_srm: 2 }], 3.5, ions, 222 * 0.2268 / 11.8), 0.002); });
test("Malt settings override defaults", () => eq(maltClass({ name: "Black Malt", color_srm: 500 }, { malts: { roast: { pHdi: 4.4 } } }).pHdi, 4.4));
const OATS = [{ name: "Maris Otter Ale Malt", lb: 6, color_srm: 3.3 }, { name: "Oats, Flaked", lb: 3.5, color_srm: 1 }, { name: "Munich Dark 30L", lb: 1, color_srm: 35 },
  { name: "Carafa Special II", lb: 0.5, color_srm: 415 }, { name: "Crystal, Medium", lb: 0.5, color_srm: 90.6 }, { name: "Roasted Barley", lb: 0.25, color_srm: 300 }];
const PRED = 5.55;   // current model output for this grist and water
const OATS_IONS = waterIons(WATER, 3.67, { gypsum: 2, cacl2: 3, baking_soda: 3 });
test("Predicted mash pH, example oatmeal stout → 5.55 (locks the model; any change to it must be deliberate)", () => eq(predictMashPH(OATS, 3.67, OATS_IONS, 2), PRED, 0.005));
test("More lactic lowers predicted pH", () => { if (!(predictMashPH(OATS, 3.67, OATS_IONS, 4) < predictMashPH(OATS, 3.67, OATS_IONS, 2))) throw new Error("not lower"); });
test("Lactic for target lands on target", () => { const ml = lacticForTarget(OATS, 3.67, OATS_IONS, 5.4, 2); eq(predictMashPH(OATS, 3.67, OATS_IONS, 2 + ml), 5.4, 0.01); });
test("Lactic for target already below → 0", () => eq(lacticForTarget(OATS, 3.67, OATS_IONS, 6.0, 2), 0));
test("No grain bill → no prediction", () => eq(predictMashPH([], 3.67, OATS_IONS, 0), null));

/* ---------- pH calibration ---------- */
const CB = (id, date, ph, extra = {}) => ({ id, name: id, date, mash: { ph }, water: { source_profile: WATER, mash: { volume_gal: 3.5, salts_g: {}, lactic_ml: 0 } },
  recipe: { fermentables: [{ name: "Pale Malt", lb: 10, color_srm: 2 }], ...extra } });
const P0 = predictMashPH([{ name: "Pale Malt", lb: 10, color_srm: 2 }], 3.5, waterIons(WATER, 3.5, {}), 0);
test("Calibration: learned correction is the average miss", () => {
  const pts = calibrationPoints([CB("a", "2012-01-01", P0 - 0.3), CB("b", "2013-01-01", P0 - 0.1)]);
  const s = summarize(pts, { use_calibration: true }); eq(s.n, 2); eq(s.learned, -0.2, 1e-9); eq(s.offset, -0.2, 1e-9); });
test("Calibration: brews without grain bill, water volume or pH are skipped", () => {
  eq(calibrationPoints([{ ...CB("a", "2012-01-01", 5.3), recipe: null }, { ...CB("b", "2012-01-01", null) }, { ...CB("c", "2012-01-01", 5.3), water: {} }]).length, 0); });
test("Calibration: grain bills marked approximate are left out unless included", () => {
  const b = CB("x", "2012-01-01", 5.0, { approximate: true });
  eq(calibrationPoints([b])[0].excluded, true); eq(calibrationPoints([b], { included_brews: ["x"] })[0].excluded, false);
  eq(calibrationPoints([CB("y", "2012-01-01", 5.0, {})])[0].excluded, false); });
test("Calibration: unticked brews don't count; manual offset adds on; learning can be off", () => {
  const pts = calibrationPoints([CB("a", "2012-01-01", P0 - 0.3), CB("b", "2013-01-01", P0 - 0.1)], { excluded_brews: ["b"] });
  eq(summarize(pts, { use_calibration: true, manual_offset: 0.05 }).offset, -0.25, 1e-9); eq(summarize(pts, { use_calibration: false, manual_offset: 0.05 }).offset, 0.05, 1e-9); });
test("Calibration: grouped by 3-year periods", () => {
  const s = summarize(calibrationPoints([CB("a", "2010-05-01", P0 - 0.3), CB("b", "2011-05-01", P0 - 0.3), CB("c", "2016-05-01", P0 - 0.1)]), {});
  eq(s.byPeriod.map(p => [p.from, p.n, +p.offset.toFixed(2)]), [[2010, 2, -0.3], [2016, 1, -0.1]]); });

/* ---------- BeerXML (made-up fixture) ---------- */
let SAMPLE = null;
try { const x = new XMLHttpRequest(); x.open("GET", "fixtures/sample-recipe.xml", false); x.send(); SAMPLE = parseBeerXML(x.responseText)[0]; } catch (e) { /* reported below */ }
test("BeerXML: name, date and version from 20260301_SamplePale_v2.0", () => { eq(SAMPLE.name, "Sample Pale"); eq(SAMPLE.date, "2026-03-01"); eq(SAMPLE.version, "2.0"); eq(SAMPLE.key, "SamplePale"); });
test("BeerXML: metric → lb, gal, g", () => { eq(SAMPLE.recipe.fermentables[0].lb, 10, 0.001); eq(SAMPLE.recipe.batch_size_gal, 6.0, 0.01); eq(SAMPLE.recipe.hops[0].g, 28); });
test("BeerXML: hop uses — boil minutes, flameout, dry hop days", () => { const h = SAMPLE.recipe.hops; eq(h[0].time_min, 60); eq(h[1].use, "Aroma"); eq(h[2].dry_hop_days, 3); eq(h[2].time_min, undefined); });
test("BeerXML: equipment (7.5 gal, 20%/h) → expected volume 5.51 gal", () => { eq(SAMPLE.equipment.trub_chiller_loss_gal, 0.25, 0.01); eq(expectedVolumes(SAMPLE.equipment).fermenter, 5.51, 0.01); });
test("BeerXML: mash salts and lactic", () => eq(SAMPLE.mash_salts, { gypsum: 2, lactic_ml: 1 }));
test("BeerXML: estimates and style", () => { eq(SAMPLE.recipe.est.og, 1.052); eq(SAMPLE.recipe.style.code, "18B"); eq(SAMPLE.recipe.yeasts[0].product_id, "US-05"); });
test("BeerXML: mash step °C → °F", () => eq(SAMPLE.recipe.mash_steps[0].temp_f, 152, 0.1));

/* ---------- timeline details ---------- */
const BREW = { mash: { rest_middle_f: 152, rest_corners_f: 149, ph: 5.31 }, timeline: [] };
test("Timeline: recorded temp/pH shown", () => eq(evDetails({ type: "mash_check", label: "Temperature and PH tested", details: { temp_f: 150, ph: 5.6 } }, BREW), "150°F · pH 5.60"));
test("Timeline: a mash check with nothing recorded falls back to mash data", () => { const e = { type: "mash_check", label: "Temp & pH tested" }; eq(evDetails(e, { ...BREW, timeline: [e] }), "152°F middle · 149°F corners · pH 5.31"); });
test("Timeline: runnings shown only when recorded, times shown 12-hour", () => eq(evDetails({ type: "sparge_start", label: "Started Sparging", details: { runnings: [{ gal: 6.43, sg: 1.018, time: "15:30" }] } }, {}), "6.43 gal @ 1.018 (3:30 PM)"));
test("Timeline: plain event has no details", () => eq(evDetails({ type: "sparge_start", label: "Started Sparging" }, {}), ""));
test("clock12: 24-hour times shown as 12-hour", () => eq(["00:05", "09:30", "12:00", "23:59"].map(clock12), ["12:05 AM", "9:30 AM", "12:00 PM", "11:59 PM"]));

/* ---------- history ---------- */
test("Recipe families: versions, notes in brackets, suffixes", () => {
  eq(familyName("Ruby Red v2 (10th anniversary)"), "Ruby Red"); eq(familyName("Night Owl Porter - Barrel Version"), "Night Owl Porter");
  eq(familyName("Pale Ale & Starter Wort"), "Pale Ale"); eq(familyName("Kolsch v1.3"), "Kolsch"); });
test("Name aliases from settings fold spelling variants together", () => {
  eq(familyName("Colour Ale v1.3", { colour: "Color" }), "Color Ale"); eq(normName("Grey Ale!", { grey: "gray" }), "grayale"); eq(normName("Grey Ale!"), "greyale"); });
const LOG = [{ id: "a", batch: 1, name: "Pale", date: "2020-03-01", gal: 5, favorite: true, status: "brewed" }, { id: "b", batch: 2, name: "Pale v2", date: "2020-11-02", gal: 10, favorite: false, status: "brewed" },
  { id: "c", batch: 3, name: "Stout", date: "2021-11-01", date_precision: "month", gal: 5, favorite: false, status: "brewed" },
  { id: "d", batch: null, name: "Barrel project", date: "2021-06-05", gal: 15, favorite: false, status: "brewed" }, { id: "e", batch: null, name: "Idea", date: null, status: "planned" }];
test("History from the brews: totals, years, months", () => { const s = historyStats(LOG, 11); eq(s.gal, 35); eq(s.ys, [2020, 2021]); eq(s.months[10], 2); eq(s.thisMonth.length, 2); eq(s.top[0].name, "Pale"); eq(s.top[0].n, 2); });
test("History: batches count numbered brews; planned brews are left out", () => { const s = historyStats(LOG); eq(s.bs.length, 3); eq(s.all.length, 4); eq(s.years[2021].n, 1); eq(s.favs, 1); eq(s.mile.map(b => b.batch), [1, 3]); });

/* ---------- boil additions ---------- */
test("Additions sort by minutes left, flameout then untimed last, ties keep entry order", () => {
  const a = [{ name: "late", time_min: 10 }, { name: "fo", time_min: 0, stage: "Flameout/whirlpool" }, { name: "none" }, { name: "bitter", time_min: 60 }, { name: "adhoc30", time_min: 30 }, { name: "late2", time_min: 10 }];
  eq(sortAdditions(a).map(x => x.name), ["bitter", "adhoc30", "late", "late2", "fo", "none"]); });
test("Parse '15g Citra @ 5'", () => { const x = parseAddition("15g Citra @ 5"); eq([x.amount, x.unit, x.name, x.time_min], [15, "g", "Citra", 5]); });
test("Minutes box wins over @ in the text; 0 = flameout", () => { eq(parseAddition("1 oz Cascade @ 5", "30").time_min, 30); eq(parseAddition("Whirlfloc", "0").stage, "Flameout/whirlpool"); eq(parseAddition("Whirlfloc").time_min, null); });

/* ---------- three-way merge ---------- */
const BASE = { id: "x", og: 1.05, notes: ["a"], mash: { ph: null, temp: 152 }, batch: null };
test("Merge: changes on different fields from both devices are all kept", () => {
  const m = merge3(BASE, { ...BASE, og: 1.052 }, { ...BASE, mash: { ph: 5.3, temp: 152 } });
  eq(m.conflicts.length, 0); eq(m.value.og, 1.052); eq(m.value.mash.ph, 5.3); });
test("Merge: the same value changed differently is a conflict; local kept, remote on request", () => {
  const m = merge3(BASE, { ...BASE, og: 1.052 }, { ...BASE, og: 1.049 });
  eq(m.conflicts.map(c => c.path.join(".")), ["og"]); eq(m.value.og, 1.052); eq(takeRemote(m.value, m.conflicts).og, 1.049); });
test("Merge: lists combine additions from both and honor removals", () => {
  const m = merge3({ n: ["a", "b"] }, { n: ["a", "b", "c"] }, { n: ["b", "d"] }); eq(m.value.n, ["b", "d", "c"]); });
test("Merge without a base fills empty values from the other side (new batch number survives an old local edit)", () => {
  const m = merge3(undefined, { ...BASE, og: 1.052 }, { ...BASE, batch: 211 });
  eq(m.value.batch, 211); eq(m.value.og, 1.052); eq(m.conflicts.length, 1); });
test("Merge keeps the newest updated_at", () => eq(merge3({}, { updated_at: "2026-01-02" }, { updated_at: "2026-01-05" }).value.updated_at, "2026-01-05"));

/* ---------- water guide ---------- */
test("SO4:Cl bands (Palmer spreadsheet)", () => { eq(ratioBand(0.3), "Too malty"); eq(ratioBand(1), "Balanced"); eq(ratioBand(1.5), "Slightly bitter"); eq(ratioBand(3), "Bitter"); eq(ratioBand(12), "Too bitter"); eq(ratioBand(null), null); });
test("Ion status vs range", () => { eq(ionStatus(40, [50, 150]), "low"); eq(ionStatus(100, [50, 150]), "ok"); eq(ionStatus(220, [50, 150]), "high"); });
test("Style profile guesses", () => { eq(profileFor("American IPA"), "hoppy"); eq(profileFor("Hazy IPA"), "juicy"); eq(profileFor("Oatmeal Stout"), "malty"); eq(profileFor("Bohemian Pilsener"), "soft"); eq(profileFor("Saison"), "balanced"); });
test("Default water-guide config has sources and every profile has a name", () => { eq(DEFAULT_WATER_GUIDE.sources.length > 0, true); eq(DEFAULT_WATER_GUIDE.profiles.every(p => p.name), true); });

/* ---------- insights ---------- */
test("stats: median, middle half, sd", () => { const st = stats([1, 2, 3, 4, null, "x"]); eq([st.n, st.median, st.p25, st.p75], [4, 2.5, 1.75, 3.25]); eq(st.sd, 1.291, 0.001); });
test("corr: perfect and none", () => { eq(corr([[1, 2], [2, 4], [3, 6]]), 1, 1e-9); eq(corr([[1, 1]]), null); });
test("lag hours from notes ('~6', '<12', '6-8', '12')", () => eq(["~6", "<12", "6-8", "12", null].map(lagHours), [6, 12, 7, 12, null]));
test("yeast strain names are tidied", () => eq(["Wyeast 3711 – French Saison", "1968 London ESB", "Safale US-05", "SafAle US05", "Safale 04 English", "2 Packets SO-4", "WLP029 Kolsch", "East Coast Yeast 07", "ECY08", "Mangrove Jack M07"].map(n => strainName({ name: n })),
  ["Wyeast 3711", "Wyeast 1968", "US-05", "US-05", "S-04", "S-04", "WLP029", "ECY07", "ECY08", "Mangrove Jack M07"]));
test("malt names are tidied (lots, suppliers dropped; pale 2-row merged; Maris Otter kept)", () => eq(["Pale Malt (NW - Lot 156)", "American Pale", "Pale Malt, 2-Row (Rahr)", "Pale Malt (Marris Otter)", "BEST Pilsen", "Crystal 40, 2-Row, (Great Western)", "Chocolate Malt (Pale)"].map(maltName),
  ["Pale 2-Row", "Pale 2-Row", "Pale 2-Row", "Maris Otter", "Pilsner", "Crystal 40", "Chocolate Malt"]));
test("hop names drop form words", () => eq(hopName("Citra Pellets (T-90)"), "Citra"));
test("yeast strain from lab + product code", () => { eq(strainName({ lab: "Wyeast", product_id: "1968", name: "London ESB" }), "Wyeast 1968"); eq(strainName({ lab: "Fermentis", product_id: "US-05" }), "Fermentis US-05"); });
test("repitch chains follow yeast.from_brew links", () => {
  const Y = [{ id: "a", date: "2020-01-01", name: "A", status: "brewed", yeast: { lab: "Wyeast", product_id: "1968", source: "starter" } },
             { id: "b", date: "2020-02-01", name: "B", status: "brewed", yeast: { lab: "Wyeast", product_id: "1968", source: "repitch", from_brew: "a" } },
             { id: "c", date: "2020-03-01", name: "C", status: "brewed", yeast: { lab: "Wyeast", product_id: "1968", source: "repitch", from_brew: "b" } }];
  const y = yeastStats(Y); eq(y.chains.length, 1); eq(y.chains[0].map(r => r.id), ["a", "b", "c"]); eq(y.strains[0].repitched, 2); });
test("brew-day times: total, mash-in → boil, sparge; a 3 h+ gap ends the day", () => {
  const E = (type, time) => ({ type, label: type, time });
  const t = brewDayTimes({ timeline: [E("heat_strike", "08:00"), E("mash_in", "09:00"), E("sparge_start", "10:15"), E("sparge_end", "11:05"),
    E("boil_start", "11:40"), E("flameout", "12:40"), E("clean_end", "14:00"), E("pitch", "07:30")] });
  eq([t.total, t.mashToBoil, t.sparge, t.boil], [360, 160, 50, 60]); });
test("brew-day times roll past midnight", () => eq(brewDayTimes({ timeline: [{ type: "mash_in", time: "22:00" }, { type: "boil_start", time: "23:30" }, { type: "flameout", time: "00:30" }] }).total, 150));
test("learned thermal mass: heated 175.5, rest 151, grain 65, 1.25 qt/lb → 0.356", () => eq(learnedThermalMass({ mash: { ratio_qt_lb: 1.25, strike_calc_f: 175.5, rest_middle_f: 151, grain_temp_f: 65 } }), 0.356, 0.001));
test("learned thermal mass ignores impossible rows", () => eq(learnedThermalMass({ mash: { ratio_qt_lb: 1.25, strike_calc_f: 150, rest_middle_f: 151, grain_temp_f: 65 } }), null));
const IB = [{ id: "a", date: "2020-01-01", name: "Pale v1", status: "brewed", favorite: true, knockout: { og: 1.050 } }, { id: "b", date: "2021-01-01", name: "Pale", status: "brewed", favorite: false, knockout: { og: 1.054 } },
  { id: "c", date: "2022-05-01", name: "Stout", status: "brewed", system: "big", favorite: false }, { id: "d", date: null, name: "Idea", status: "planned" }];
test("filters: year range, system, recipe; undated and planned are skipped", () => {
  eq(filterBrews(IB).length, 3); eq(filterBrews(IB, { from: 2021 }).map(b => b.id), ["b", "c"]); eq(filterBrews(IB, { system: "big" }).map(b => b.id), ["c"]); eq(filterBrews(IB, { recipe: "Pale" }).map(b => b.id), ["a", "b"]); });
test("rebrews group by recipe family with OG range in points", () => { const r = rebrews(filterBrews(IB)); eq([r.length, r[0].name, r[0].n, r[0].fav, Math.round(r[0].og.min), Math.round(r[0].og.max)], [1, "Pale", 2, 1, 50, 54]); });
test("favorites compares ★ with the rest", () => { const f = favorites(filterBrews(IB), {}); const og = f.rows.find(r => r.label === "Original gravity"); eq([f.nFav, f.nRest, Math.round(og.fav.median), Math.round(og.rest.median)], [1, 2, 50, 54]); });

/* ---------- weigh & measure, last time, brew-day countdown ---------- */
const PB = { name: "Plan", mash: { strike_gal: 4.0, infusion_target_f: 168.5, grain_lb: 12 }, lauter: { sparge_gal_heated: 5, sparge_temp_f: 176 },
  water: { mash: { salts_g: { gypsum: 3.5, cacl2: 2, epsom: 0 }, lactic_ml: 1.5 }, sparge: { salts_g: {}, lactic_ml: 0 } },
  boil: { additions: [{ name: "Citra", amount: 15, unit: "g", time_min: 5 }, { name: "Magnum", amount: 14, unit: "g", time_min: 60 }, { name: "Citra", amount: 30, unit: "g", time_min: 0, stage: "Flameout/whirlpool" }, { name: "Whirlfloc", amount: 1, unit: "tab", time_min: 15 }] },
  recipe: { hops: [{ name: "Mosaic", g: 60, use: "Dry Hop", dry_hop_days: 3 }] } };
test("Weigh & measure: salts above zero only, lactic, water with ruler depth", () => {
  const w = weighMeasure(PB, { strike: K5, sparge: K15 });
  eq(w.mash.salts.map(x => [x.key, x.g]), [["gypsum", 3.5], ["cacl2", 2]]); eq(w.mash.lactic_ml, 1.5); eq(w.sparge.lactic_ml, null);
  eq(w.strike.inches, V.inchesFor(K5, 4.0), 1e-9); eq(w.spargeWater.temp_f, 176); });
test("Weigh & measure: hops grouped by time, flameout last, dry hops listed", () => {
  const w = weighMeasure(PB); eq(w.hopGroups.map(b => b.min), [60, 15, 5, 0]); eq(w.dry[0].name, "Mosaic"); });
const PREV = { id: "p", date: "2025-03-01", knockout: { og: 1.052, gal: 5.5, expected: { og: 1.056, gal: 5.75 } },
  efficiency: { brewhouse_pct: 75 }, recipe: { fermentables: [{ name: "Pale 2-Row", lb: 10, potential_sg: 1.037 }, { name: "Crystal 40", lb: 1, potential_sg: 1.034 }] },
  mash: { rest_middle_f: 149.5, rest_target_f: 152, ratio_qt_lb: 1.25, thermal_mass: 0.35, ph: 5.5 },
  tasting: [{ date: "2025-04-01", overall: 3 }, { date: "2025-05-01", overall: 4, again: "yes" }], notes: ["a", "b"] };
test("Last time: OG 4 pts low → add 4×5.5/(37×0.75) ≈ 0.79 lb base malt (not the crystal)", () => {
  const t = lastTime(PREV, { target_ph: 5.4 }).tweaks.find(x => x.key === "grain"); eq(t.lb, 4 * 5.5 / (37 * 0.75), 0.005); eq(/Pale 2-Row/.test(t.text), true); });
test("Last time: 0.25 gal short → collect 0.25 gal more", () => eq(lastTime(PREV, {}).tweaks.find(x => x.key === "vol").gal, 0.25, 1e-9));
test("Last time: rest 2.5°F low → strike 2.5 × (1 + 0.35/1.25) = 3.2°F hotter", () => eq(lastTime(PREV, {}).tweaks.find(x => x.key === "strike").f, 3.2, 0.01));
test("Last time: newest tasting, misses flagged, small misses give no tweak", () => {
  const lt = lastTime(PREV, { target_ph: 5.4 }); eq(lt.tasting.overall, 4); eq(lt.misses.find(m => m.key === "og").ok, false);
  const ok = lastTime({ ...PREV, knockout: { og: 1.055, gal: 5.7, expected: { og: 1.056, gal: 5.75 } } }, {}); eq(ok.tweaks.filter(x => x.key === "grain" || x.key === "vol").length, 0); });
test("Last time: pH tweak uses the mash pH model (more lactic when it came in high)", () => {
  const p = { ...PREV, mash: { ...PREV.mash, strike_gal: 4 }, water: { source_profile: WATER, mash: { volume_gal: 4, salts_g: {}, lactic_ml: 0 } } };
  const t = lastTime(p, { target_ph: 5.4 }).tweaks.find(x => x.key === "lactic"); eq(t != null && t.ml > 0, true); });
const T0 = new Date("2026-03-01T10:00:00").getTime();
test("Countdown: mash rest ends 60 min after mash-in", () => {
  const c = brewCues({ date: "2026-03-01", timeline: [{ type: "mash_in", label: "Mashed In", time: "10:00", date: "2026-03-01" }] }, T0 + 50 * 60000);
  eq([c.active, c.next.key, (c.next.at - T0) / 60000], [true, "mash-end", 60]); });
test("Countdown: next boil addition, then flameout; done additions skipped; due within 10 min", () => {
  const b = { recipe: { boil_min: 60 }, boil: { started_at: new Date(T0).toISOString(), additions: [{ name: "Magnum", time_min: 60, done_at: "10:00" }, { name: "Citra", amount: 15, unit: "g", time_min: 5 }] }, timeline: [] };
  const c = brewCues(b, T0 + 50 * 60000); eq([c.next.label, (c.next.at - T0) / 60000], ["Add 15g Citra", 55]);
  eq(brewCues(b, T0 + 56 * 60000).due.map(x => x.key), ["add:Citra:5"]); });
test("Countdown stops after flameout", () => eq(brewCues({ boil: { started_at: new Date(T0).toISOString(), additions: [] }, timeline: [{ type: "flameout", label: "Flameout", time: "11:00" }] }, T0).active, false));

test("Next step follows the last step logged, matched by type (labels can differ)", () => {
  const EV = [{ type: "heat_strike", label: "Heating strike water" }, { type: "mash_in", label: "Dough in" }, { type: "mash_check", label: "Check" }, { type: "other", label: "Add rice hulls" }, { type: "sparge_start", label: "Sparge" }];
  eq(nextStepIndex(EV, []), 0); eq(nextStepIndex(EV, [{ type: "mash_in", label: "Mashed In" }]), 2);
  eq(nextStepIndex(EV, [{ type: "mash_check", label: "x" }, { type: "other", label: "Something else" }]), 3);
  eq(nextStepIndex(EV, [{ type: "other", label: "add rice hulls " }]), 4); eq(nextStepIndex(EV, [{ type: "sparge_start", label: "y" }]), 5); });
test("Next step: two steps of the same type are each reached in turn", () => {
  const EV = [{ type: "mash_in", label: "Infused mash" }, { type: "mash_in", label: "Mashed in" }, { type: "mash_check", label: "Check" }];
  eq(nextStepIndex(EV, [{ type: "mash_in" }]), 1); eq(nextStepIndex(EV, [{ type: "mash_in" }, { type: "mash_in" }]), 2);
  eq(nextStepIndex(EV, [{ type: "mash_in" }, { type: "mash_in" }, { type: "mash_check" }, { type: "mash_check" }]), 3); });

/* ---------- upgrading older files (v1 → v2) ---------- */
const V1 = { schema: "brewlog/brewday@1", id: "2020-01-01_x", name: "X", date: null, date_approx: "2005-08", status: "not_brewed", batch_scale: "1-gallon",
  log: { batch: 7, favorite: true, gallons: 5 }, efficiency: { mash_pct_noted: 80, mash_pct_calc: 79, definitions: {} },
  fermentation: { fg: 1.01, abv_pct: 5, apparent_attenuation_pct: 80, events: [{ type: "weird", note: "n" }] },
  water: { calc: { tool: "Palmer", dilution_pct: 20 }, mash: { salts_g: { gypsum: 2 }, as_noted: { gypsum: 1 } }, sparge: null, source_profile: { ca: 30, profile: "Tap", extra: 1 } },
  mash: { rest_note: "a", strike_note: "b", thermal_mass_suggested: 0.3 }, recipe: { title: "T", source: "screenshot", software: "ProMash", screenshot_check: { status: "mismatch" }, miscs: [{ name: "Salt", amount: "2.00 g" }] },
  yeast: { line: "Wyeast 1968", source: "Slurry from Test Stout 3/4/2011", lag_h: "~6", pitch_rate: 750000, cells_needed: 1, recipe: { lab: "Wyeast", product_id: "1968" } },
  timeline: [{ event: "Mashed In", time: "9:05AM", time_raw: "9:05 AM", meridiem_inferred: true }, { event: "Turned off boil for the game", time: "13:00" }],
  provenance: { doc: "x.docx", warnings: ["w"] }, raw: { doc_text: "secret" }, notes: ["ok", ""] };
const V2 = upgradeBrew(V1);
test("Upgrade: batch and favorite move to the brew; log removed", () => { eq([V2.batch, V2.favorite, V2.log], [7, true, undefined]); eq(V2.knockout.gal, 5); });
test("Upgrade: month-only dates become the 1st with month precision", () => eq([V2.date, V2.date_precision, V2.date_approx], ["2005-08-01", "month", undefined]));
test("Upgrade: unknown statuses become planned", () => eq(V2.status, "planned"));
test("Upgrade: only recorded efficiency is kept; calculated values are dropped", () => { eq(V2.efficiency, { mash_pct: 80 }); eq(V2.fermentation.abv_pct, undefined); });
test("Upgrade: water keeps additions and dilution, drops calculator output and import bookkeeping", () => {
  eq(V2.water.calc, undefined); eq(V2.water.dilution_pct, 20); eq(V2.water.mash.as_noted, undefined); eq(V2.water.sparge, undefined); eq(V2.water.source_profile, { ca: 30, name: "Tap" }); });
test("Upgrade: mash notes combined, suggestions dropped", () => { eq(V2.mash.note, "b · a"); eq(V2.mash.thermal_mass_suggested, undefined); });
test("Upgrade: approximate grain bill flagged generically; import fields gone", () => { eq(V2.recipe.approximate, true); eq([V2.recipe.source, V2.recipe.screenshot_check, V2.recipe.name], [undefined, undefined, "T"]); eq(V2.recipe.miscs[0], { name: "Salt", amount: 2, unit: "g" }); });
test("Upgrade: yeast gets a structured source, numeric lag and pitch rate in million cells", () => {
  eq([V2.yeast.name, V2.yeast.source, V2.yeast.lag_h, V2.yeast.pitch_rate, V2.yeast.lab, V2.yeast.product_id], ["Wyeast 1968", "repitch", 6, 0.75, "Wyeast", "1968"]); eq(/Test Stout/.test(V2.yeast.source_note), true); eq(V2.yeast.cells_needed, undefined); });
test("Upgrade: timeline events get a type and a label; times are 24-hour", () => eq(V2.timeline.map(t => [t.type, t.label, t.time]), [["mash_in", "Mashed In", "09:05"], ["boil_pause", "Turned off boil for the game", "13:00"]]));
test("Upgrade: no source files or raw text survive", () => { eq([V2.provenance, V2.raw, V2.batch_scale], [undefined, undefined, undefined]); eq(V2.source.kind, "import"); eq(V2.notes, ["ok"]); eq(upgradeBrew({ ...V1, log: {} }).recipe.batch_size_gal, 1); });
test("Upgrade: current files pass through unchanged", () => { eq(V2.schema, BREW_SCHEMA); eq(JSON.stringify(upgradeBrew(V2)), JSON.stringify(V2)); });
test("Event types from old labels", () => eq(["Started warming strike water", "Infused Mash", "Temperature and PH tested", "Started Vorlauf", "Sparge water at temp", "Finished Sparging", "Started Boil", "Whirlpool Started @ 180F", "Flameout", "Started Racking", "Pitched yeast", "Sang a song"].map(eventType),
  ["heat_strike", "mash_in", "mash_check", "vorlauf", "sparge_ready", "sparge_end", "boil_start", "whirlpool_start", "flameout", "transfer_start", "pitch", "other"]));
test("time24 and hoursFrom", () => { eq(["1:37PM", "12:05 am", "12:30PM", "07:00", "25:00", "x"].map(time24), ["13:37", "00:05", "12:30", "07:00", null, null]); eq(["~6", "<12", "6-8", 4, ""].map(hoursFrom), [6, 12, 7, 4, null]); });
test("Settings upgrade: plain step labels become typed steps", () => eq(upgradeConfig("brewday", { events: ["Mashed in", "Rice hulls"] }).events, [{ type: "mash_in", label: "Mashed in" }, { type: "other", label: "Rice hulls" }]));
test("Unknown formats are refused, not guessed", () => { let ok = false; try { upgradeBrew({ schema: "someone/else@9" }); } catch { ok = true; } eq(ok, true); });

/* ---------- worked-out numbers (never saved) ---------- */
test("derive: efficiency, attenuation, ABV and strike from recorded values", () => {
  const d = derive({ recipe: { fermentables: [{ name: "Pale", lb: 10, potential_sg: 1.037 }] }, lauter: { preboil_actual: { gal: 7, sg: 1.045 } }, knockout: { og: 1.05, gal: 5.5 },
    fermentation: { fg: 1.01 }, mash: { rest_target_f: 152, grain_temp_f: 65, ratio_qt_lb: 1.25, thermal_mass: 0.3, grain_lb: 10 } });
  eq(d.mash_eff, 85.1, 0.1); eq(d.att, 80, 0.1); eq(d.abv, 5.25, 0.05); eq(d.strike_f, 172.9, 0.1); eq(d.strike_gal, 3.13, 0.01); });

/* ---------- sync planning ---------- */
const L = [{ path: "brews/2025/a.json", rev: "2" }, { path: "brews/2025/b.json", rev: "5" }, { path: "brews/2026/c.json", rev: "1" }, { path: "brews/2026/e.json", rev: "9" }];
const ST = { revs: { "brews/2025/a.json": "2", "brews/2025/b.json": "4", "brews/2024/d.json": "3" }, paths: { a: "brews/2025/a.json", b: "brews/2025/b.json", d: "brews/2024/d.json" },
  pending: ["e"], have: new Set(["a", "b", "d", "e", "f"]), deleted: [] };
test("Sync plan: only new or changed files are downloaded", () => eq(planPull(L, ST).download.map(f => f.path), ["brews/2025/b.json", "brews/2026/c.json"]));
test("Sync plan: a file changed here is not downloaded (it is merged when sent)", () => eq(planPull(L, ST).download.some(f => f.path.endsWith("e.json")), false));
test("Sync plan: a synced brew missing from storage was deleted there", () => eq(planPull(L, ST).goneRemotely, ["d"]));
test("Sync plan: a brew storage never had is sent, not deleted", () => eq(planPull(L, ST).unsynced, ["f"]));
test("Sync plan: a brew deleted here isn't downloaded again", () => eq(planPull(L, { ...ST, deleted: [{ id: "c" }] }).download.map(f => f.path), ["brews/2025/b.json"]));
test("Sync plan: a deleted brew changed here is kept", () => eq(planPull(L, { ...ST, pending: ["e", "d"] }).goneRemotely, []));
test("A brew's id is its file name", () => eq(idFromPath("brews/2026/2026-06-01_black-ipa-x1y2.json"), "2026-06-01_black-ipa-x1y2"));

/* ---------- Dropbox connector (Dropbox's answers faked) ---------- */
const withRpc = async (fake, fn) => { const real = Dbx.rpc; Dbx.rpc = fake; try { return await fn(); } finally { Dbx.rpc = real; } };
const dbxErr = (status, text) => { const e = new Error(text); e.status = status; return e; };
await testAsync("Dropbox: listing follows pages and gives folder-relative paths", () => withRpc(async (ep, body) => ep === "files/list_folder"
    ? { entries: [{ ".tag": "file", path_display: "/brews/2026/a.json", rev: "r1" }, { ".tag": "folder", path_display: "/brews/2026" }], has_more: true, cursor: "c1" }
    : { entries: [{ ".tag": "file", path_display: "/brews/2025/b.json", rev: "r2" }], has_more: false },
  async () => eq(await DropboxConnector.list("brews"), [{ path: "brews/2026/a.json", rev: "r1" }, { path: "brews/2025/b.json", rev: "r2" }])));
await testAsync("Dropbox: a missing folder lists as empty", () => withRpc(async () => { throw dbxErr(409, "path/not_found"); }, async () => eq(await DropboxConnector.list("brews"), [])));
await testAsync("Dropbox: stat of a missing file is null", () => withRpc(async () => { throw dbxErr(409, "path/not_found"); }, async () => eq(await DropboxConnector.stat("x.json"), null)));
await testAsync("Dropbox: deleting a missing file is fine; a changed one is a conflict", () => withRpc(async (ep, body) => { throw dbxErr(409, body.parent_rev ? "path_write/conflict" : "path_lookup/not_found"); }, async () => {
  await DropboxConnector.remove("gone.json"); let conflict = false; try { await DropboxConnector.remove("x.json", { ifRev: "old" }); } catch (e) { conflict = !!e.conflict; } eq(conflict, true); }));

/* ---------- utilities ---------- */
test("esc() escapes markup", () => eq(esc(`<b a="1">'&`), "&lt;b a=&quot;1&quot;&gt;&#39;&amp;"));
test("slug()", () => eq(slug("Night Owl Porter v4.0"), "night-owl-porter-v4.0"));
test("num() rejects blanks and junk", () => { eq(num(""), null); eq(num("abc"), null); eq(num("5.5"), 5.5); });
test("getp/setp nested paths", () => { const o = {}; setp(o, "a.b.c", 3); eq(getp(o, "a.b.c"), 3); eq(getp(o, "a.x.y"), undefined); });

/* ---------- report ---------- */

/* ---------- checking files on read (security) ---------- */
test("Schema: an upgraded brew passes the brew schema", () => { eq(checkFile("brew", V2), []); });
test("Schema: unknown fields, wrong types and bad formats are reported", () => {
  const p = checkFile("brew", { ...V2, extra: 1, batch: "7", date: "next tuesday" });
  eq([p.some(x => x.startsWith("extra:")), p.some(x => x.startsWith("batch:")), p.some(x => x.startsWith("date:"))], [true, true, true]);
});
test("Schema: integer, enum, const, min/max and array length", () => {
  eq(schemaProblems({ type: "integer" }, 2.5).length, 1); eq(schemaProblems({ type: "number" }, 3).length, 0);
  eq(schemaProblems({ type: "number" }, NaN).length, 1); eq(schemaProblems({ enum: ["a", null] }, null).length, 0);
  eq(schemaProblems({ const: "x" }, "y").length, 1); eq(schemaProblems({ minimum: 1, maximum: 5 }, 6).length, 1);
  eq(schemaProblems({ type: "array", minItems: 2, maxItems: 2 }, [1]).length, 1);
  eq(schemaProblems({ type: "array", prefixItems: [{ type: "number" }, { type: "string" }] }, [1, 2]).length, 1);
});
test("Schema: keys that could alter prototypes are refused even where extra keys are allowed", () => {
  const o = JSON.parse('{"systems":[],"__proto__":{"polluted":1}}');
  eq(checkFile("equipment", o).some(x => x.includes("forbidden key __proto__")), true); eq({}.polluted, undefined);
});
test("Schema: a key holding undefined counts as absent, as in JSON", () => { eq(checkFile("brew", { ...V2, version: undefined }), []); });
test("Upgrade: early v2 files with stray fields are repaired, not set aside", () => {
  const early = { ...structuredClone(V2), water: { source_profile: { ca: 10, profile: "Well" } }, recipe: { ...(V2.recipe || {}), source: "beerxml", style: null } };
  const u = upgradeBrew(early); eq([u.water.source_profile.name, "profile" in u.water.source_profile, "source" in u.recipe, u.recipe.style], ["Well", false, false, {}]);
  eq(checkFile("brew", u), []); eq(early.recipe.source, "beerxml");
});
test("Guards: getp/setp refuse prototype paths", () => {
  let threw = false; try { setp({}, "__proto__.polluted", 1); } catch { threw = true; }
  eq([threw, {}.polluted, getp({}, "constructor.prototype")], [true, undefined, undefined]);
});
test("Guards: merging never copies __proto__", () => {
  const evil = JSON.parse('{"a":1,"__proto__":{"polluted":1}}');
  const m = merge3({ a: 0 }, { a: 0 }, evil); eq([{}.polluted, Object.getPrototypeOf(m.value ?? m) === Object.prototype], [undefined, true]);
});
test("Water guide: style matching uses plain words, never patterns", () => {
  eq(profileFor("West Coast IPA"), "hoppy"); eq(profileFor("Czech Premium Pale Lager"), "soft"); eq(profileFor("German Pilsner"), "hoppy");
  const g = { ...DEFAULT_WATER_GUIDE, profiles: [{ id: "x", name: "x", match: "(a+)+$" }] }; eq(profileFor("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!", g) !== "x", true);
});
test("Water guide: an old pattern in your settings is replaced by plain words", () => {
  const c = upgradeConfig("water-guide", { ...DEFAULT_WATER_GUIDE, profiles: [{ id: "hoppy", name: "Hoppy", match: "ipa|pils?ner(?! bohem)" }, { id: "mine", name: "Mine", match: "saison|farmhouse" }] });
  eq(c.profiles.map(p => p.match), [DEFAULT_WATER_GUIDE.profiles.find(p => p.id === "hoppy").match, "saison|farmhouse"]);
});
test("Settings: the built-in defaults pass their own schemas", () => { for (const n of ["water-guide"]) eq(checkFile(n, DEFAULT_WATER_GUIDE), []); });
test("Features: one that throws is contained, and its error is escaped", () => {
  const html = safely(() => { throw new Error("<b>boom</b>"); }, failedCard("x<i>"));
  eq([html.includes("&lt;b&gt;boom"), html.includes("x&lt;i&gt;"), safely(() => 5, 0)], [true, true, 5]);
});
/* ---------- gravity readings ---------- */
test("Gravity: Brix uses the refractometer correction, °P doesn't, SG passes through", () => {
  eq([toSG(10.2, "brix", 1) === toSG(10.2, "plato"), toSG(10.2, "brix", 1.04) < toSG(10.2, "plato"), toSG(1.041, "sg"), toSG(10.2, "plato")], [true, true, 1.041, 1.0409]);
});
test("Gravity: an SG-looking number is SG whatever the picker says; other numbers use the picker, else the field's default", () => {
  eq([readEntry(1.041, "brix", "brix").unit, readEntry(10.2, "brix", "sg").unit, readEntry(10.2, "sg", "brix").unit, readEntry(10.2, "sg", "sg").unit], ["sg", "brix", "brix", "plato"]);
});
test("Gravity: default units per field come from the settings; targets are always SG", () => {
  const c = gravityCfg({ gravity: { brewday_unit: "brix", after_unit: "sg" } });
  eq([defaultUnit("knockout.og", c), defaultUnit("lauter.preboil_actual.sg", c), defaultUnit("fermentation.fg", c), defaultUnit("knockout.expected.og", c)], ["brix", "brix", "sg", "sg"]);
  eq(gravityCfg({}).refractometer_wcf, 1.04);
});
test("Gravity: recalculating with a new correction changes only Brix readings taken with another one", () => {
  const b = { id: "x", knockout: { og: 1.0396 }, fermentation: { fg: 1.010 }, readings: { "knockout.og": { value: 10.2, unit: "brix", wcf: 1.04 }, "fermentation.fg": { value: 2.6, unit: "plato", wcf: null } } };
  const u = recalcReadings(b, 1.02); eq([u.knockout.og, u.readings["knockout.og"].wcf, u.fermentation.fg, b.knockout.og], [toSG(10.2, "brix", 1.02), 1.02, 1.010, 1.0396]);
  eq(recalcReadings(u, 1.02), null); eq(recalcReadings({ id: "y" }, 1.02), null);
});
test("Gravity: calibration from one sample read on both instruments", () => { eq([Math.abs(wcfFrom(12, toSG(12, "brix", 1.04)) - 1.04) <= 0.002, Math.abs(wcfFrom(12, toSG(12, "brix", 1.0)) - 1) <= 0.002], [true, true]); eq(wcfFrom(10, 0.99), null); eq(wcfFrom(30, 1.010), null); });
test("Schema: kept readings pass the brew schema; an unknown field path doesn't", () => {
  eq(checkFile("brew", { ...V2, readings: { "knockout.og": { value: 10.2, unit: "brix", wcf: 1.04 } } }), []);
  eq(checkFile("brew", { ...V2, readings: { "mash.ph": { value: 5, unit: "brix" } } }).length > 0, true);
});
/* ---------- learned equipment numbers ---------- */
const lb = (id, date, sys, pre, post, extra = {}) => ({ id, date, status: "brewed", system: sys, recipe: { boil_min: 60 }, lauter: { preboil_actual: { gal: pre } }, knockout: { gal: post }, ...extra });
test("Learned: boil time from the log, else the recipe", () => {
  eq(boilMinutes({ timeline: [{ type: "boil_start", time: "14:00" }, { type: "flameout", time: "15:15" }], recipe: { boil_min: 60 } }), 75);
  eq(boilMinutes({ timeline: [{ type: "boil_start", time: "14:00" }, { type: "flameout", time: "14:05" }], recipe: { boil_min: 60 } }), 60);
  eq(boilMinutes({ timeline: [{ type: "boil_start", time: "23:30" }, { type: "flameout", time: "00:30" }] }), 60);
  eq([boilMinutes({ recipe: {} }, 75), boilMinutes({ recipe: { boil_min: 0 } }, null)], [75, null]);
});
test("Learned: boil-off counts water added before the boil, and ignores impossible readings", () => {
  eq(+boilOffPct(lb("a", "2024-01-01", "x", 8, 6)).toFixed(1), 25); eq(+boilOffPct(lb("a", "2024-01-01", "x", 7, 6, { lauter: { preboil_actual: { gal: 7 }, topup_gal: 1 } })).toFixed(1), 25);
  eq(boilOffPct(lb("a", "2024-01-01", "x", 6, 8)), null); eq(boilOffPct(lb("a", "2024-01-01", "x", 8, 2)), null);
});
test("Learned: kettle loss needs the into-fermenter volume", () => { eq(kettleLossGal({ knockout: { gal: 6, fermenter_gal: 5.4 } }).toFixed(2), "0.60"); eq(kettleLossGal({ knockout: { gal: 6 } }), null); });
test("Learned: nothing from fewer than 3 brews; the median of the most recent otherwise", () => {
  const ps = [{ id: "x", name: "X" }];
  eq(learnedFor("x", [lb("a", "2024-01-01", "x", 8, 6), lb("b", "2024-02-01", "x", 8, 6)], ps).boil_off.value, null);
  const l = learnedFor("x", [lb("a", "2024-01-01", "x", 8, 6), lb("b", "2024-02-01", "x", 8, 6.4), lb("c", "2024-03-01", "x", 8, 5.6), lb("d", "2024-03-01", "y", 8, 4)], ps).boil_off;
  eq([+l.value.toFixed(1), l.n, l.own, l.inherited], [25, 3, 3, 0]);
});
test("Learned: a profile for an equipment change keeps learning the unchanged parts from the one it replaced", () => {
  const ps = [{ id: "v1", name: "V1" }, { id: "v2", name: "V2", inherits: { from: "v1", values: ["boil_off", "kettle_loss"] } }];
  eq([sourceProfiles("v2", "boil_off", ps), sourceProfiles("v2", "thermal_mass", ps), sourceProfiles("v1", "boil_off", ps)], [["v2", "v1"], ["v2"], ["v1"]]);
  const brews = [lb("a", "2020-01-01", "v1", 8, 6), lb("b", "2020-02-01", "v1", 8, 6), lb("c", "2025-03-01", "v2", 8, 6)];
  const l = learnedFor("v2", brews, ps); eq([l.boil_off.n, l.boil_off.own, l.boil_off.inherited, l.boil_off.from], [3, 1, 2, ["v1"]]);
  const loop = [{ id: "a", inherits: { from: "b", values: ["boil_off"] } }, { id: "b", inherits: { from: "a", values: ["boil_off"] } }];
  eq(sourceProfiles("a", "boil_off", loop), ["a", "b"]);
});
test("Learned: thermal mass table by grain temperature, only bands with 3 brews", () => {
  eq(thermalMassTable([{ grain: 61, v: 0.3 }, { grain: 64, v: 0.32 }, { grain: 68, v: 0.34 }, { grain: 75, v: 0.2 }]), [[65, 0.32]]);
});
test("Learned: used only where the profile chose it; otherwise the profile's or the recipe's numbers", () => {
  const learned = { boil_off: { value: 23.94 }, kettle_loss: { value: null } }, base = { evap_rate_pct_per_hr: 21, trub_chiller_loss_gal: 0.5 };
  eq(effectiveEquipment(base, { use_learned: { boil_off: true, kettle_loss: true } }, learned), { eq: { evap_rate_pct_per_hr: 23.94, trub_chiller_loss_gal: 0.5 }, sources: { boil_off: "learned", kettle_loss: "profile" } });
  eq(effectiveEquipment(base, {}, learned, true).sources, { boil_off: "recipe", kettle_loss: "recipe" });
  eq(thermalMassTableFor({ use_learned: { thermal_mass: true } }, { thermal_mass: { value: [[65, 0.3]] } }, [[60, 0.2]]), { table: [[65, 0.3]], source: "learned" });
  eq(thermalMassTableFor({}, {}, [[60, 0.2]]).source, "default"); eq(thermalMassTableFor({ thermal_mass_by_grain_temp_f: [[50, 0.4]] }, {}, []).source, "profile");
});
test("Learned: brews on a profile that doesn't exist are found", () => {
  eq(missingProfiles([{ system: "manual" }, { system: "manual" }, { system: "x" }, { system: null }], [{ id: "x" }]), [{ id: "manual", n: 2 }]);
});
/* ---------- kettle helpers ---------- */
test("Top-off: short on volume, strong on gravity → water to match gravity or volume", () => {
  const t = topOff({ gal: 6.9, sg: 1.050 }, { gal: 7.5, sg: 1.044 });
  eq(t.options.map(o => [o.key, o.add, o.gal, o.sg]), [["gravity", 0.94, 7.84, 1.044], ["volume", 0.6, 7.5, 1.046]]); eq(t.short, 0);
});
test("Top-off: short on both → only the volume option, and how many points are missing", () => {
  const t = topOff({ gal: 6.9, sg: 1.044 }, { gal: 7.5, sg: 1.044 }); eq([t.options.map(o => o.key), t.short], [["volume"], 26]);
  eq(topOff({ gal: 7.6, sg: 1.044 }, { gal: 7.5, sg: 1.044 }), null);
});
test("Pre-boil: predicted OG, and boil longer / sugar / accept when low", () => {
  const p = predictBoil({ gal: 7.5, sg: 1.044, minutes: 60, evapPct: 100 / 6 });
  eq([p.post, p.og], [6.25, 1.0528]);
  const o = boilOptions(p, { og: 1.056 });
  eq([o.status, o.options[0].key, o.options[0].minutes, o.options[0].gal], ["low", "boil", 17, 5.89]);
  eq(o.options.filter(x => x.key === "sugar").map(x => [x.name.split(" ")[0], x.lb]), [["Table", 0.43], ["Corn", 0.48], ["Dry", 0.45]]);
  eq(o.options.at(-1), { key: "accept", gal: 6.25, og: 1.0528 });
});
test("Pre-boil: high → add water; on target → nothing to do; water already added counts", () => {
  const hi = boilOptions(predictBoil({ gal: 7.5, sg: 1.050, minutes: 60, evapPct: 100 / 6 }), { og: 1.056 });
  eq([hi.status, hi.options[0].key, hi.options[0].add], ["high", "water", 0.45]);
  eq(boilOptions(predictBoil({ gal: 7.5, sg: 1.044, minutes: 60, evapPct: 100 / 6 }), { og: 1.0528 }).status, "on");
  eq(predictBoil({ gal: 6.9, sg: 1.050, topup: 0.6, minutes: 60, evapPct: 100 / 6 }).og, 1.0552);
});
test("Pre-boil: expected pre-boil gravity from the target OG when a brew has none", () => { eq(expectedPreboilSG(7.5, 6.25, 1.0528), 1.044); eq(DEFAULT_SUGARS.filter(s => s.show).length, 3); });
test("BeerXML: misc amounts come in as a number and a unit; the recipe's sparge temperature is read", () => {
  const xml = `<RECIPES><RECIPE><NAME>T</NAME><BATCH_SIZE>22.7</BATCH_SIZE><BOIL_TIME>60</BOIL_TIME><MISCS><MISC><NAME>Calcium Chloride</NAME><DISPLAY_AMOUNT>6.00 g</DISPLAY_AMOUNT><AMOUNT>0.006</AMOUNT><USE>Mash</USE><TIME>60</TIME></MISC></MISCS>
    <MASH><NAME>Single</NAME><SPARGE_TEMP>75.5555556</SPARGE_TEMP></MASH></RECIPE></RECIPES>`;
  const x = parseBeerXML(xml)[0]; eq([x.recipe.miscs[0].amount, x.recipe.miscs[0].unit, x.recipe.miscs[0].time_min, x.sparge_temp_f], [6, "g", 60, 168]);
});
test("Upgrade: brews imported with text amounts (\"6.00 g\") are repaired on read, not set aside", () => {
  const u = upgradeBrew({ ...structuredClone(V2), recipe: { ...(V2.recipe || {}), miscs: [{ name: "Lactic Acid", amount: "4.00 ml", use: "Mash" }] } });
  eq([u.recipe.miscs[0].amount, u.recipe.miscs[0].unit, checkFile("brew", u)], [4, "ml", []]);
});
/* ---------- recipe helpers ---------- */
test("Grain bill: each malt's share by weight", () => {
  const sh = grainShares([{ lb: 10 }, { lb: 1 }, { lb: 0.08 }, { lb: null }]);
  eq(sh.map(pctText), ["90%", "9.0%", "0.7%", ""]); eq(grainShares([]), []); eq(grainShares([{ lb: 0 }]).map(pctText), [""]);
});
test("Yeast: one readable line, and whether what was pitched is the recipe's", () => {
  eq(yeastLine({ name: "London ESB Ale", lab: "Lallemand", product_id: "", form: "Dry", attenuation_pct: 69 }), "London ESB Ale · Lallemand · dry · 69% attenuation");
  eq(yeastLine({ name: "Safale US-05", lab: "DCL/Fermentis", product_id: "US-05" }), "Safale US-05 · DCL/Fermentis");
  const r = { name: "Safale American", lab: "DCL/Fermentis", product_id: "US-05" };
  eq([sameYeast({ name: "DCL/Fermentis US-05" }, r), sameYeast({ name: "US05" }, r), sameYeast({ name: "WLP001" }, r), sameYeast({ name: "" }, r)], [true, true, false, true]);
});
test("Yeast: a retyped strain drops the recipe's product code only if it no longer mentions it", () => {
  eq([yeastCodeStale({ name: "WLP001", product_id: "US-05" }), yeastCodeStale({ name: "Fermentis US-05 (2 packs)", product_id: "US-05" }), yeastCodeStale({ name: "x", product_id: null })], [true, false, false]);
});
/* ---------- brew page by stage ---------- */
const CARDS = [{ id: "weigh-measure", stage: "plan", order: 10 }, { id: "timeline", stage: "day", order: 20 }, { id: "recipe", stage: "plan", order: 30 },
  { id: "mash", stage: "day", order: 50 }, { id: "boil", stage: "day", order: 70 }, { id: "tasting", stage: "after", order: 110 }];
test("Stage: planned leads with the plan, brewing with the timeline and the current step's card, brewed with results", () => {
  eq(orderCards(CARDS, "planned").map(c => c.id), ["weigh-measure", "recipe", "timeline", "mash", "boil", "tasting"]);
  eq(orderCards(CARDS, "brewing", "boil").map(c => c.id), ["timeline", "boil", "weigh-measure", "recipe", "mash", "tasting"]);
  eq(orderCards(CARDS, "brewing", "boil", "fixed").map(c => c.id), ["timeline", "weigh-measure", "recipe", "mash", "boil", "tasting"]);
  eq(orderCards(CARDS, "brewed").map(c => c.id), ["tasting", "weigh-measure", "recipe", "timeline", "mash", "boil"]);
});
test("Stage: which cards start open", () => {
  const open = (st, cur) => CARDS.filter(c => defaultOpen(c, st, cur)).map(c => c.id);
  eq([open("planned"), open("brewing", "mash"), open("brewed")], [["weigh-measure", "timeline", "recipe"], ["timeline", "mash"], ["tasting"]]);
});
test("Stage: every brew-day step type except clean-up and other maps to a card", () => {
  eq(EVENT_TYPES.filter(t => !STEP_CARD[t]), ["clean_end", "other"]);
});
/* ---------- IBUs per hop, yeast counts ---------- */
test("IBU: per-hop shares add up to the recipe's total; late and dry hops add none", () => {
  const rec = { boil_min: 60, est: { ibu: 66, ibu_method: "Rager", og: 1.066 }, batch_size_gal: 6,
    hops: [{ g: 28, alpha_pct: 12, time_min: 60, use: "Boil", form: "Pellet" }, { g: 28, alpha_pct: 6, time_min: 15, use: "Boil", form: "Pellet" },
           { g: 56, alpha_pct: 6, time_min: 0, use: "Aroma" }, { g: 56, alpha_pct: 6, time_min: 5, use: "Dry Hop" }] };
  const v = hopIBUs(rec);
  eq([Math.round(v[0] + v[1]), v[0] > v[1] * 3, v[2], v[3], ibuText(v[2])], [66, true, null, null, "–"]);
});
test("IBU: Tinseth in full when the recipe has no total, and the method changes the shape", () => {
  const v = hopIBUs({ boil_min: 60, est: { og: 1.050 }, batch_size_gal: 5.28, hops: [{ g: 28.35, alpha_pct: 10, time_min: 60, use: "Boil", form: "Leaf" }] });
  eq(Math.round(v[0]), 33);   // by hand: 1.65 × 0.000125^0.05 × (1 − e^−2.4) / 4.15 × 2835 mg / 20 L ≈ 32.7
  eq(hopBitterness({ g: 10, alpha_pct: 10, time_min: 10 }, "Rager") / hopBitterness({ g: 10, alpha_pct: 10, time_min: 60 }, "Rager") < 0.4, true);
});
test("Yeast count: counted × dilution × slide factor, scaled by viability; ml of starter to pitch", () => {
  const d = countDensity({ cells: 600, dilution: 100, factor: 10000, viability_pct: 90 });
  eq([d.perMl, d.viablePerMl, fmtCells(d.perMl), fmtCells(2.19e11), starterMlFor(2.19e11, 6e8)], [6e8, 5.4e8, "600 M", "219 B", 365]);
  eq([countDensity({ cells: 0 }), countDensity({ cells: 50, viability_pct: 0 })], [null, null]);
});
/* ---------- sparge methods, automated systems, results ---------- */
test("Process: sparge method from the brew, else its equipment, else none for automated and fly otherwise", () => {
  eq([spargeMethodOf({}, null), spargeMethodOf({}, { type: "automated" }), spargeMethodOf({}, { sparge: "batch" }), spargeMethodOf({ lauter: { sparge_method: "none" } }, { sparge: "fly" })], ["fly", "none", "batch", "none"]);
  eq(["Single Infusion, Light Body, Batch Sparge", "BIAB, Medium Body", "Single Infusion, Light Body, No Mash Out"].map(methodFromMashName), ["batch", "none", null]);
});
test("Derive: on automated equipment, mash efficiency falls back to the end-of-boil reading; a pre-boil reading wins", () => {
  const ferms = [{ name: "Pale", lb: 10, potential_sg: 1.037 }], ko = { og: 1.05, gal: 5.55 };
  setSameVesselSource(id => id === "machine");
  const auto = derive({ system: "machine", recipe: { fermentables: ferms }, knockout: ko }).mash_eff;
  const manual = derive({ system: "kettle", recipe: { fermentables: ferms }, knockout: ko }).mash_eff;
  const pre = derive({ system: "machine", recipe: { fermentables: ferms }, knockout: ko, lauter: { preboil_actual: { gal: 6, sg: 1.04 } } }).mash_eff;
  setSameVesselSource(null);
  eq([auto, manual, pre], [75, null, 64.9]);
});
test("Process: steps — the equipment's own list, the short automated list, or the default; no sparge steps without a sparge", () => {
  const d = [{ type: "heat_strike", label: "a" }, { type: "vorlauf", label: "b" }, { type: "sparge_start", label: "c" }, { type: "boil_start", label: "d" }];
  eq([stepsFor(null, d).length, stepsFor(null, d, "none").map(e => e.type), stepsFor({ type: "automated" }, d), stepsFor({ events: [{ type: "other", label: "x" }] }, d).length],
     [4, ["heat_strike", "boil_start"], AUTOMATED_STEPS, 1]);
  eq([fullVolumeStrike(7, 10), fullVolumeStrike(7, 10, 0.1), fullVolumeStrike(null, 10)], [8.2, 8, null]);
});
test("Derive: no sparge puts all the water in at mash-in, with the thinner ratio in the strike temperature", () => {
  const b = { mash: { grain_lb: 10, ratio_qt_lb: 1.25, rest_target_f: 152, grain_temp_f: 65 } };
  const fly = derive(b, [[65, 0.3]]), none = derive(b, [[65, 0.3]], { fullVolumeGal: 8.2 });
  eq([fly.strike_gal, none.strike_gal, none.strike_f < fly.strike_f], [3.13, 8.2, true]);
});
test("Results: on or off target, and by how much", () => {
  const r = resultsFor({ knockout: { og: 1.052, expected: { og: 1.056 } }, fermentation: { fg: 1.012 }, recipe: { est: { fg: 1.011 } }, mash: { ph: 5.38 } }, { targetPH: 5.4 });
  eq(r.map(x => [x.key, x.state ?? null, x.by ?? null]), [["og", "off", "-4 pts"], ["fg", "ok", "+1 pts"], ["abv", null, null], ["ph", "ok", "-0.02"]]);
});
test("SRM colour: pale is light, dark is near black", () => { eq([srmColor(2), srmColor(10), srmColor(20), srmColor(13.5), srmColor(90), srmColor(null)], ["#f0c566", "#af4300", "#681200", "#932b00", "#000000", null]); });
test("Splits: a split follows the recipe's hops until it has its own; IBUs come from its own total", () => {
  const b = { recipe: { boil_min: 60, est: { ibu: 40, og: 1.050 }, hops: [{ name: "Warrior", g: 10, alpha_pct: 16, use: "Boil", time_min: 60 }] },
    splits: [blankSplit(0), { name: "Whirlpool", gal: 5.5, hops: [{ name: "Mosaic", g: 60, alpha_pct: 12, use: "Aroma", time_min: 0 }], est: { ibu: 0 } }] };
  const a = splitRecipe(b, b.splits[0]), w = splitRecipe(b, b.splits[1]);
  eq([b.splits[0].name, a.hops.length, a.est.ibu, Math.round(hopIBUs(a)[0]), w.hops[0].name, hopIBUs(w)[0], splitsGal(b)], ["Split A", 1, 40, 40, "Mosaic", null, 5.5]);
});
test("Splits: removing one moves later splits' Brix readings down and drops its own", () => {
  const b = { splits: [blankSplit(0), blankSplit(1), blankSplit(2)], readings: { "knockout.og": { value: 12, unit: "brix" }, "splits.0.og": { value: 1, unit: "brix" }, "splits.2.og": { value: 3, unit: "plato" } } };
  removeSplit(b, 0);
  eq([b.splits.map(x => x.name), Object.keys(b.readings).sort()], [["Split B", "Split C"], ["knockout.og", "splits.1.og"]]);
  removeSplit(b, 0); removeSplit(b, 0); eq([b.splits, Object.keys(b.readings)], [undefined, ["knockout.og"]]);
});
test("Schema: a split brew with its own hops and a split's Brix reading passes; an unknown reading key doesn't", () => {
  const ok = { ...V2, splits: [{ name: "Whirlpool", gal: 5, og: 1.050, ph: 5.5, hops: [{ name: "Citra", g: 100, use: "Aroma", time_min: 0 }], est: { ibu: 0 } }], readings: { "splits.0.og": { value: 12.4, unit: "plato" } } };
  eq(checkFile("brew", ok), []);
  eq(checkFile("brew", { ...ok, readings: { "splits.x.og": { value: 1, unit: "brix" } } }).length > 0, true);
});
test("Units: defaults keep the app as it was (lb, g of hops, gal, °F, in)", () => {
  setUnitsSource(() => null);
  eq([qty("grain", 10), qty("hops", 28.35), qty("volume", 5.5), qty("temperature", 152), qty("length", 12), ratioUnit()], ["10 lb", "28 g", "5.5 gal", "152°F", "12 in", "qt/lb"]);
});
test("Units: metric shows converted numbers and reads them back to the stored unit", () => {
  setUnitsSource(() => ({ grain: "metric", hops: "imperial", volume: "metric", temperature: "metric", length: "metric" }));
  eq([qty("grain", 10), qty("hops", 28.349523125), qty("volume", 5.5), qty("temperature", 152), qty("length", 12), deltaQty("temperature", 9), ratioUnit()],
    ["4.54 kg", "1 oz", "20.8 L", "66.7°C", "30.5 cm", "5°C", "L/kg"]);
  eq([+fromShown("temperature", 66.7).toFixed(1), +fromShown("volume", 20.8).toFixed(2), +unitField("qt/lb").store(unitField("qt/lb").show(1.25)).toFixed(2), unitField("%")], [152.1, 5.49, 1.25, null]);
  eq([hopAmount(60, "g"), hopAmount(2, "oz"), hopAmount(5, "tsp")], [{ amount: "2.12", unit: "oz" }, { amount: "2", unit: "oz" }, { amount: 5, unit: "tsp" }]);
  eq([qtyFixed("volume", null), toShown("grain", "")], ["–", null]);
  setUnitsSource(() => null);
});
test("Bin: an entry keeps the whole brew and where it lived; it passes its schema", () => {
  const e = binEntry(V2, "brews/2026/x.json", new Date("2026-11-29T10:00:00Z"));
  eq([e.id, e.path, e.deleted_at, e.brew === V2, binPath("abc"), checkFile("bin", e)], [V2.id, "brews/2026/x.json", "2026-11-29T10:00:00.000Z", true, "trash/abc.json", []]);
});
test("Bin: syncing reads new bin files, leaves ones waiting to be sent, and drops ones emptied elsewhere", () => {
  const p = planBinPull([{ path: "trash/a.json", rev: "1" }, { path: "trash/b.json", rev: "2" }, { path: "trash/c.json", rev: "5" }],
    { ids: ["b", "d", "e"], revs: { "trash/b.json": "2", "trash/d.json": "1" }, busy: ["c"] });
  eq([p.download.map(f => f.path), p.gone], [["trash/a.json"], ["d"]]);
  eq(binOrder([{ deleted_at: "2026-01-01" }, { deleted_at: "2026-03-01" }]).map(x => x.deleted_at), ["2026-03-01", "2026-01-01"]);
});
test("Edit JSON: a valid edit lists exactly what changed", () => {
  const ed = structuredClone(V2); ed.notes = [...(ed.notes || []), "fixed by hand"]; ed.knockout = { ...(ed.knockout || {}), og: 1.061 };
  const r = checkBrewEdit(JSON.stringify(ed), V2, []);
  eq([r.problems, r.value?.knockout?.og, r.changes.map(c => c.path).sort()], [[], 1.061, ["knockout.og", `notes.${(V2.notes || []).length}`].sort()]);
  eq(changeLine({ path: "knockout.og", from: 1.054, to: 1.056 }), "knockout.og: 1.054 → 1.056");
});
test("Edit JSON: bad JSON, a changed id or a schema problem is refused; a used batch number warns", () => {
  eq(checkBrewEdit("{ nope", V2).problems[0].startsWith("Not valid JSON"), true);
  eq(checkBrewEdit(JSON.stringify({ ...V2, id: "something-else" }), V2).problems[0].startsWith("id can't change"), true);
  eq(checkBrewEdit(JSON.stringify({ ...V2, batch: "seven" }), V2).problems.length > 0, true);
  const w = checkBrewEdit(JSON.stringify({ ...V2, batch: 12 }), { ...V2, batch: 11 }, [{ id: "other", batch: 12, name: "Other Ale", date: "2020-01-01" }]);
  eq([w.problems, w.warnings], [[], ["Batch #12 is already used by Other Ale (2020-01-01)"]]);
  eq(diffPaths({ a: 1, updated_at: "x" }, { a: 1, updated_at: "y" }), []);
});
test("Connections: grain bills compare by share, lots folded away; doubtful bills are left out", () => {
  const A = { recipe: { fermentables: [{ name: "Pale Malt (Lot 123)", lb: 8 }, { name: "Crystal 60L", lb: 2 }] } };
  const B = { recipe: { fermentables: [{ name: "Pale Malt (Lot 789)", lb: 4 }, { name: "Crystal 60L", lb: 1 }] } };
  const C = { recipe: { fermentables: [{ name: "Pilsner", lb: 9 }, { name: "Crystal 60L", lb: 1 }] } };
  eq([grainSimilarity(billShares(A), billShares(B)), grainSimilarity(billShares(A), billShares(C)), billShares({ recipe: { ...A.recipe, approximate: true } })], [1, 0.1, null]);
});
test("Connections: what changed between versions, and the family in date order", () => {
  const v1 = { id: "a", name: "Brown Ale", version: "1", date: "2020-01-01", recipe: { fermentables: [{ name: "Pale", lb: 8 }, { name: "Crystal", lb: 1 }], hops: [{ name: "Fuggle (2019) - Pellet", g: 30 }] }, yeast: { name: "Wyeast 1968" } };
  const v2 = { id: "b", name: "Brown Ale", version: "2", date: "2021-01-01", recipe: { fermentables: [{ name: "Pale", lb: 8.5 }, { name: "Chocolate", lb: 0.3 }], hops: [{ name: "Fuggle (2020) - Pellet", g: 30 }] }, yeast: { name: "US-05" }, knockout: { og: 1.050 }, fermentation: { fg: 1.012 }, tasting: [{ date: "2021-02-01", overall: 4 }] };
  const ch = recipeChanges(v1, v2).map(c => `${c.kind}:${c.change}:${c.name || c.to}`);
  eq(ch.sort(), ["grain:added:Chocolate", "grain:amount:Pale malt", "grain:dropped:Crystal", "yeast:swap:US-05"]);
  const line = lineageOf(v2, [v2, { id: "c", name: "Stout", date: "2020-06-01" }, v1]);
  eq([line.map(x => x.brew.id), line[1].outcome], [["a", "b"], { og: 1.05, fg: 1.012, abv: 5, eff: null, taste: 4 }]);
});
test("Connections: relatives, twins under other names, and the yeast family", () => {
  const bill = [{ name: "Pale", lb: 9 }, { name: "Munich", lb: 1 }];
  const x = { id: "x", name: "Lager", recipe: { fermentables: bill } }, y = { id: "y", name: "Lager Classic", recipe: { fermentables: bill } }, z = { id: "z", name: "Stout", recipe: { fermentables: [{ name: "Pale", lb: 6 }, { name: "Roast", lb: 4 }] }, yeast: { from_brew: "x" } };
  eq([relativesOf(x, [x, y, z]).map(r => r.brew.id), twinsUnderOtherNames([x, y, z]).map(t => [t.a.id, t.b.id, t.sim])], [["y"], [["x", "y", 1]]]);
  eq([yeastFamily(z, [x, y, z]).parent.id, yeastFamily(x, [x, y, z]).children.map(c => c.id)], ["x", ["z"]]);
});
test("Taps: taps.json lists every named tap in order, empty ones too, then anything on an unnamed tap; it passes its schema", () => {
  const a = { id: "a", name: "Porter", version: "2.0", batch: 42, date: "2026-06-01", knockout: { og: 1.063 }, fermentation: { fg: 1.007 }, recipe: { est: { ibu: 65, srm: 28.4 }, style: { name: "Robust Porter" } },
    serving: [{ kind: "keg", tap: "Tap 2", on: "2026-06-20", kicked: null }] };
  const b = { id: "b", name: "Helles", date: "2026-05-01", serving: [{ kind: "keg", tap: "Tap 1", on: "2026-05-20", kicked: "2026-06-10" }, { kind: "bottles", tap: null, on: "2026-05-20", kicked: null }] };
  const f = tapsFile([a, b], ["Tap 1", "Tap 2"], "2026-06-27");
  eq(f.taps.map(t => [t.tap, t.beer && t.beer.name, t.beer && t.beer.days_on]), [["Tap 1", null, null], ["Tap 2", "Porter", 7], [null, "Helles", 38]]);
  eq([f.taps[1].beer.abv, f.taps[1].beer.batch, f.taps[1].beer.brewed, f.taps[2].beer.kind], [7.4, 42, "2026-06-01", "bottles"]);
  eq([servingNow(b).length, onTap([a, b], "Tap 2").brew.id, onTap([a, b], "Tap 1"), sinceText(3), sinceText(21), sinceText(120)], [1, "a", null, "3 days", "3 weeks", "4 months"]);
  eq(checkFile("brew", { ...V2, serving: [{ kind: "keg", tap: "Tap 1", on: "2026-01-01", kicked: null }] }), []);
});
test("Snapshots: keep the newest N monthly files, leave anything else alone", () => {
  eq(snapshotsToRemove(["backups/brewlog-2026-01.json", "backups/brewlog-2026-03.json", "backups/brewlog-2026-02.json", "backups/notes.txt"], 2), ["backups/brewlog-2026-01.json"]);
  eq([snapshotsToRemove(["backups/brewlog-2026-01.json"], 12), daysBetween("2026-01-01", "2026-01-15")], [[], 14]);
});
test("Similarity: malts compare by kind (crystal by colour, pale base malts together; pilsner and chocolates apart)", () => {
  const k = n => maltType(n).key;
  eq([k("Crystal 40L"), k("Crystal 40, 2-Row, (Great Western)"), k("Crystal 60L"), k("Pale Malt (NW - Lot 123)"), k("Finest Maris Otter® Ale Malt (Crisp)"), k("Brewer's Malt, 2-Row, Premium (Great Western)"), k("American Pale")],
     ["crystal 40", "crystal 40", "crystal 60", "pale", "pale", "pale", "pale"]);
  eq([k("Pilsener"), k("Chocolate Malt (Pale)"), k("Chocolate Malt"), k("Munich Malt (Lot 456)"), k("Munich Dark 30L"), k("Special B (Especial)"), k("Rolled Oats")],
     ["pilsner", "pale chocolate", "chocolate", "munich", "dark munich", "special b", "oats"]);
  eq([hopKey("Cascade (2015) - Pellet"), hopKey("Amarillo AB1234 2024"), hopKey("Goldings UK 11-22-333 2023"), hopKey("Goldings - E.K."), hopKey("Krush HBC 586 XY01234 2024")], ["Cascade", "Amarillo", "East Kent Goldings", "East Kent Goldings", "Krush HBC 586"]);
});
test("Similarity: one score from grain bill, hop varieties and bitterness; 10 vs 70 IBU pulls it well down", () => {
  const bill = [{ name: "Pale Malt", lb: 9 }, { name: "Crystal 40L", lb: 1 }], bill2 = [{ name: "2-Row (Rahr)", lb: 9 }, { name: "Crystal 40, 2-Row", lb: 1 }];
  const a = { recipe: { fermentables: bill, hops: [{ name: "Cascade (2015)", g: 50 }], est: { ibu: 35 } } };
  const b = { recipe: { fermentables: bill2, hops: [{ name: "Cascade - Pellet", g: 80 }], est: { ibu: 35 } } };
  const c = { recipe: { fermentables: bill, hops: [{ name: "Warrior", g: 30 }], est: { ibu: 70 } } }, d = { recipe: { fermentables: bill } };
  eq([brewSimilarity(a, b).sim, brewSimilarity(a, c).sim, brewSimilarity(a, d).sim, brewSimilarity(a, c).ibu], [1, 0.7, 1, [35, 70]]);
  const lo = { recipe: { fermentables: bill, hops: [{ name: "Cascade", g: 10 }], est: { ibu: 10 } } }, hi = { recipe: { fermentables: bill, hops: [{ name: "Cascade", g: 90 }], est: { ibu: 70 } } };
  eq(brewSimilarity(lo, hi).sim < 0.85, true);
});
test("Results: the efficiency target goes on mash or brewhouse, as the equipment says", () => {
  const b = { recipe: { efficiency_target_pct: 84 }, efficiency: { mash_pct: 82, brewhouse_pct: 74 } };
  const r1 = resultsFor(b), r2 = resultsFor(b, { effIs: "mash" }), get = (r, k) => r.find(x => x.key === k);
  eq([get(r1, "house").sub, get(r1, "mash").sub, get(r2, "mash").sub, get(r2, "mash").state, get(r2, "house").sub], ["target 84%", undefined, "target 84%", "ok", undefined]);
});
test("Hops: related varieties (one family) count half; Czech Saaz is Saaz", () => {
  eq([hopSimilarity({ "east kent goldings": 1 }, { "us goldings": 1 }), hopSimilarity({ "east kent goldings": 0.5, cascade: 0.5 }, { "us goldings": 0.5, cascade: 0.5 }), hopSimilarity({ cascade: 1 }, { mosaic: 1 }), hopKey("Czech Saaz")], [0.5, 0.75, 0, "Saaz"]);
});
test("Aliases: a whole name links to another; a word swaps wherever it appears; display untouched", () => {
  const al = { colour: "Color", "house pale": "Pale Ale (House)" };
  eq([normName("Colour Ale", al), normName("House Pale", al) === normName("Pale Ale (House)", al), familyName("House Pale v2", al), familyName("Pale Ale (House)", al), normName("Housemade Pale", al)],
     ["colorale", true, "Pale Ale", "Pale Ale", "housemadepale"]);
});
const fails = results.filter(r => !r.ok);
document.getElementById("sum").textContent = `${results.length - fails.length} of ${results.length} passed`;
document.getElementById("sum").className = fails.length ? "fail" : "pass";
document.getElementById("out").innerHTML = results.map(r => `<li class="${r.ok ? "pass" : "fail"}">${r.ok ? "✓" : "✗"} ${esc(r.name)}${r.ok ? "" : ` — <code>${esc(r.msg)}</code>`}</li>`).join("");
window.__unit = { total: results.length, failed: fails };
