#!/usr/bin/env python3
"""Regenerate tests/fixtures/sample-brewery: a small, made-up brewery used by the screen tests and the demo preview.
Nothing here is real data. The brews are written in the old v1 format and brought up to date by the app's own upgrade
(src/core/migrate.js), so this also exercises the upgrade path. Then `python3 tools/validate.py --data tests/fixtures/sample-brewery`."""
import json, os, re, shutil, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(HERE, "sample-brewery")
shutil.rmtree(OUT, ignore_errors=True); [os.makedirs(os.path.join(OUT, x)) for x in ("brews", "config")]
def w(path, obj): json.dump(obj, open(os.path.join(OUT, path), "w"), indent=2)

w("config/vessels.json", {"schema": "brewlog/vessels@1", "vessels": [
    {"id": "k", "name": "Kettle 15 gal", "radius_in": 8.0, "height_in": 17, "offset_in": 0},
    {"id": "h", "name": "HLT 8 gal", "radius_in": 6.0, "height_in": 16, "offset_in": 0.5},
    {"id": "p", "name": "Stock pot", "radius_in": 5.0, "height_in": None, "offset_in": 0}],
  "roles": {"strike": "h", "sparge": "h", "kettle": "k"}})
w("config/equipment.json", {"schema": "brewlog/equipment@1", "default": "sample-system", "systems": [
    {"id": "sample-system", "name": "Sample System", "batch_size_gal": 5.5, "boil_size_gal": 7.0, "boil_min": 60, "evap_rate_pct_per_hr": 18.0,
     "cooling_loss_pct": 4.0, "trub_chiller_loss_gal": 0.25, "lauter_deadspace_gal": 0}]})
w("config/water.json", {"schema": "brewlog/water@1", "default": "tap", "profiles": [{"id": "tap", "name": "Sample tap water", "history": [
    {"valid_from": "2020-01-01", "valid_to": "2024-12-31", "ca": 35, "mg": 8, "na": 15, "cl": 20, "so4": 25, "alkalinity_caco3": 110, "ph": 7.6},
    {"valid_from": "2025-01-01", "valid_to": None, "ca": 30, "mg": 6, "na": 12, "cl": 18, "so4": 22, "alkalinity_caco3": 80, "ph": 7.4}]}]})
w("config/brewday.json", {"schema": "brewlog/brewday-defaults@2", "ratio_qt_lb": 1.3, "sparge_temp_f": 170, "sparge_gal": 6, "pitch_rate_m_per_ml_p": 0.75,
    "thermal_mass_by_grain_temp_f": [[45, 0.4], [70, 0.3], [85, 0.25]],
    "standard_additions": [{"amount": 1, "unit": "tab", "name": "Whirlfloc", "time_min": 15}],
    "events": [{"type": t, "label": l} for t, l in [("heat_strike", "Heating strike water"), ("mash_in", "Mashed in"), ("mash_check", "Temp & pH tested"),
               ("sparge_start", "Started sparging"), ("boil_start", "Started boil"), ("flameout", "Flameout"), ("pitch", "Pitched yeast")]]})
w("config/water-guide.json", json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "water-guide.json"))))
w("config/ph-model.json", {"schema": "brewlog/ph-model@1", "enabled": True, "target_ph": 5.4, "use_calibration": True, "manual_offset": 0, "excluded_brews": [], "included_brews": [],
    "malts": {"base": {"pHdi_at_2L": 5.72, "pHdi_per_L_to_10": -0.03, "pHdi_per_L_above_10": -0.008, "buffer": 40}, "crystal": {"pHdi_intercept": 5.22, "pHdi_per_L": -0.00504, "buffer": 55},
              "roast": {"pHdi": 4.6, "buffer": 60}, "adjunct": {"pHdi": 6.0, "buffer": 15}, "acid": {"lactic_pct": 2.0, "buffer": 40}}, "lactic_meq_per_ml": 11.8, "chalk_effectiveness": 0.5})

TAP = {"ca": 30, "mg": 6, "na": 12, "cl": 18, "so4": 22, "alkalinity_caco3": 80, "ph": 7.4, "profile": "Sample tap water"}
PALE = {"source": "beerxml", "equipment": "Sample System", "style": {"name": "American Pale Ale", "guide": "BJCP 2021", "code": "18B"},
        "batch_size_gal": 5.5, "boil_size_gal": 7.0, "boil_min": 60, "efficiency_target_pct": 78,
        "fermentables": [{"name": "Pale Malt, 2-Row", "lb": 10.0, "color_srm": 2, "potential_sg": 1.0368}, {"name": "Crystal 40", "lb": 0.75, "color_srm": 40, "potential_sg": 1.0322}],
        "hops": [{"name": "Cascade", "g": 28, "alpha_pct": 6.5, "use": "Boil", "time_min": 60}, {"name": "Cascade", "g": 42, "alpha_pct": 6.5, "use": "Aroma", "time_min": 0},
                 {"name": "Citra", "g": 56, "alpha_pct": 12, "use": "Dry Hop", "dry_hop_days": 3}],
        "yeasts": [{"name": "Safale American", "lab": "DCL/Fermentis", "product_id": "US-05", "form": "Dry", "attenuation_pct": 76.5}],
        "mash_steps": [{"name": "Mash In", "temp_f": 152, "time_min": 60, "infuse_gal": 3.5}], "est": {"og": 1.052, "fg": 1.012, "ibu": 38, "srm": 6, "abv_pct": 5.2},
        "equipment_detail": {"id": "sample-system", "name": "Sample System", "boil_size_gal": 7.0, "boil_min": 60, "evap_rate_pct_per_hr": 18.0, "cooling_loss_pct": 4.0, "trub_chiller_loss_gal": 0.25}}
STOUT = {"source": "beerxml", "style": {"name": "Oatmeal Stout", "guide": "BJCP 2021", "code": "16B"}, "batch_size_gal": 5.5, "boil_size_gal": 7.0, "boil_min": 60,
         "fermentables": [{"name": "Maris Otter", "lb": 8, "color_srm": 3, "potential_sg": 1.0375}, {"name": "Oats, Flaked", "lb": 1.5, "color_srm": 1, "potential_sg": 1.033},
                          {"name": "Chocolate Malt", "lb": 0.75, "color_srm": 350, "potential_sg": 1.028}, {"name": "Roasted Barley", "lb": 0.5, "color_srm": 300, "potential_sg": 1.025}],
         "hops": [{"name": "East Kent Goldings", "g": 45, "alpha_pct": 5, "use": "Boil", "time_min": 60}], "est": {"og": 1.056, "fg": 1.015}}
def brew(id, name, date, status, **kw):
    b = {"schema": "brewlog/brewday@1", "id": id, "name": name, "version": None, "date": date, "status": status, "system": "sample-system", "batch_scale": "full",
         "recipe": None, "water": {}, "mash": {}, "lauter": {}, "boil": {"additions": []}, "knockout": {}, "efficiency": {}, "yeast": {},
         "fermentation": {"events": []}, "timeline": [], "notes": [], "log": {"batch": None, "favorite": False}, "provenance": {"source": "sample", "warnings": []}, "raw": {}}
    b.update(kw); return b
brews = [
  brew("2025-04-12_samplepale-v1.0", "Sample Pale", "2025-04-12", "brewed", version="1.0", recipe=PALE,
       water={"source_profile": TAP, "mash": {"volume_gal": 3.5, "salts_g": {"gypsum": 3, "cacl2": 1}, "lactic_ml": 1}, "sparge": {"volume_gal": 6, "salts_g": {"gypsum": 4}, "lactic_ml": 1}},
       mash={"grain_lb": 10.75, "grain_temp_f": 66, "ratio_qt_lb": 1.3, "thermal_mass": 0.31, "rest_target_f": 152, "strike_gal": 3.5, "strike_actual_f": 165, "rest_middle_f": 151.4,
             "rest_corners_f": 149.8, "ph": 5.38, "ph_readings": [{"time": "09:20", "value": 5.38, "where": "mash", "sample_temp_f": 72}]},
       lauter={"sparge_gal_heated": 6, "sparge_temp_f": 170, "first_runnings_sg": 1.078, "last_runnings_sg": 1.010, "preboil_expected": {"gal": 7.0, "sg": None}, "preboil_actual": {"gal": 7.1, "sg": 1.046}},
       boil={"additions": [{"amount": 28, "unit": "g", "name": "Cascade", "time_min": 60, "done_at": "10:45"}, {"amount": 1, "unit": "tab", "name": "Whirlfloc", "time_min": 15, "done_at": "11:30"},
                           {"amount": 42, "unit": "g", "name": "Cascade", "time_min": 0, "stage": "Flameout/whirlpool", "done_at": "11:45"}]},
       knockout={"gal": 5.3, "og": 1.053, "expected": {"gal": 5.2, "og": 1.052}}, efficiency={"mash_pct_noted": 80.5},
       yeast={"name": "DCL/Fermentis US-05", "pitch_rate": 0.75, "pitch_temp_f": 64, "lag_h": "10"},
       fermentation={"temp_f": 66, "fg": 1.011, "events": [{"date": "2025-04-15", "type": "dry_hop", "name": "Citra", "g": 56}, {"date": "2025-04-22", "type": "rack", "fg": 1.011}]},
       timeline=[{"time": "08:30", "event": "Heating strike water"}, {"time": "09:05", "event": "Mashed in"},
                 {"time": "09:20", "event": "Temperature and PH tested", "details": {"temp_f": 151.4, "corners_f": 149.8, "ph": 5.38}},
                 {"time": "10:10", "event": "Started Sparging", "details": {"runnings": [{"gal": 7.1, "sg": 1.046, "time": "10:40AM"}]}},
                 {"time": "10:45", "event": "Started boil"}, {"time": "11:45", "event": "Flameout"}, {"time": "12:30", "event": "Pitched yeast"}],
       notes=["Hit mash temp after a 5 minute wait.", "Next time: a little more crystal."], log={"batch": 11, "favorite": True, "gallons": 5}),
  brew("2025-10-05_oatmealstout", "Oatmeal Stout", "2025-10-05", "brewed", recipe=STOUT,
       water={"source_profile": TAP, "mash": {"volume_gal": 3.4, "salts_g": {"cacl2": 2, "baking_soda": 1}, "lactic_ml": 0}},
       mash={"grain_lb": 10.75, "ph": 5.31, "rest_middle_f": 154}, lauter={"preboil_actual": {"gal": 7.0, "sg": 1.047}},
       knockout={"gal": 5.2, "og": 1.057}, fermentation={"fg": 1.016, "events": []},
       timeline=[{"time": "09:00", "event": "Mashed in"}, {"time": "09:15", "event": "Temp & pH tested"}], log={"batch": 12, "favorite": False, "gallons": 5}),
  brew("2026-01-10_winterwarmer", "Winter Warmer", "2026-01-10", "brewed", notes=["Spiced with orange peel and cinnamon at flameout."], log={"batch": 13, "favorite": True, "gallons": 5}),
  brew("2026-03-01_samplepale-v2.0", "Sample Pale", "2026-03-01", "planned", version="2.0", recipe={**PALE, "fermentables": [PALE["fermentables"][0], {**PALE["fermentables"][1], "lb": 1.0}]},
       water={"source_profile": TAP, "mash": {"volume_gal": 3.6, "salts_g": {"gypsum": 3, "cacl2": 1}, "lactic_ml": 1}, "sparge": {"volume_gal": 6, "salts_g": {}, "lactic_ml": 0}},
       mash={"grain_lb": 11.0, "ratio_qt_lb": 1.3, "rest_target_f": 152, "ph_readings": []}, lauter={"sparge_temp_f": 170, "sparge_gal_heated": 6, "preboil_expected": {"gal": 7.0, "sg": None}, "preboil_actual": {}},
       boil={"additions": [{"amount": 28, "unit": "g", "name": "Cascade", "time_min": 60, "done_at": None}, {"amount": 1, "unit": "tab", "name": "Whirlfloc", "time_min": 15, "done_at": None},
                           {"amount": 42, "unit": "g", "name": "Cascade", "time_min": 0, "stage": "Flameout/whirlpool", "done_at": None}]},
       knockout={"expected": {"gal": 5.2, "og": 1.053}}, yeast={"name": "DCL/Fermentis US-05", "pitch_rate": 0.75},
       fermentation={"events": [{"date": None, "type": "dry_hop", "name": "Citra", "g": 56, "planned": True}]}, log={"batch": None, "favorite": False}),
  brew("2019-06_hefe", "Hefe", None, "brewed", date_approx="2019-06", system=None, log={"batch": 3, "favorite": True, "gallons": 5},
       provenance={"source": "brew log", "note": "No brew-day notes; created from the batch log", "warnings": ["date written as '6/??/2019'"]}),
  brew("2024-02-02_testlager", "Test Lager", "2024-02-02", "not_brewed"),
  brew("2024-06-01_samplekolsch", "Sample Kolsch", "2024-06-01", "brewed",
       recipe={"source": "screenshot", "software": "ProMash", "fermentables": [{"name": "Pilsener", "lb": 8.5, "potential_sg": 1.037, "color_lovibond": 2, "color_srm": 1.9, "type": "Grain"},
               {"name": "Acidulated Malt", "lb": 0.25, "potential_sg": 1.027, "color_lovibond": 2, "color_srm": 1.9, "type": "Grain"}],
               "screenshot_check": {"status": "mismatch", "why": "notes say 10.0 lb of grain; screenshot shows 8.75 lb — probably a different version of the recipe", "grain_lb": 8.75, "notes_grain_lb": 10.0}},
       water={"source_profile": TAP, "mash": {"volume_gal": 3.2, "salts_g": {"cacl2": 1}, "lactic_ml": 0}}, mash={"grain_lb": 10.0, "ph": 5.42}),
]
names = ["First Pale", "Amber", "Hefe", "Brown Ale", "Sample Pale", "Porter", "Amber", "Saison", "Brown Ale", "Kolsch", "Sample Pale", "Oatmeal Stout", "Winter Warmer"]
dates = ["2018-03-04", "2018-09-15", None, "2019-11-02", "2020-04-18", "2020-11-21", "2021-05-08", "2022-07-16", "2023-11-04", "2024-06-01", "2025-04-12", "2025-10-05", "2026-01-10"]
favs = {2, 3, 5, 8, 11, 13}
# batches that only ever existed in a batch log become short brew records, the same as a real migration
have = {b["log"]["batch"] for b in brews if b.get("log", {}).get("batch")}
for i, (n, d) in enumerate(zip(names, dates)):
    if i + 1 in have or i + 1 == 10: continue
    brews.append(brew(f"{d}_{re.sub(r'[^a-z0-9]+', '', n.lower())}", n, d, "brewed", log={"batch": i + 1, "favorite": (i + 1) in favs, "gallons": 10 if i in (4, 7) else 5},
                      provenance={"source": "brew log", "warnings": []}))
next(b for b in brews if b["id"] == "2024-06-01_samplekolsch")["log"] = {"batch": 10, "favorite": False, "gallons": 5}
tmp = tempfile.mkdtemp()
for b in brews: json.dump(b, open(os.path.join(tmp, b["id"] + ".json"), "w"))
up = os.path.join(tmp, "up.mjs")
open(up, "w").write(f"""import fs from "fs"; import path from "path";
const {{ upgradeBrew }} = await import({json.dumps(os.path.join(ROOT, "src", "core", "migrate.js"))});
for (const f of fs.readdirSync({json.dumps(tmp)}).filter(f => f.endsWith(".json"))) {{
  const b = upgradeBrew(JSON.parse(fs.readFileSync(path.join({json.dumps(tmp)}, f), "utf8")));
  const dir = path.join({json.dumps(os.path.join(OUT, "brews"))}, b.date ? b.date.slice(0, 4) : "undated"); fs.mkdirSync(dir, {{ recursive: true }});
  fs.writeFileSync(path.join(dir, b.id + ".json"), JSON.stringify(b, null, 2));
}}""")
subprocess.run(["node", up], check=True); shutil.rmtree(tmp)
subprocess.run(["node", os.path.join(ROOT, "tools", "build_index.mjs"), OUT], check=True)
print("sample brewery written to", OUT)
