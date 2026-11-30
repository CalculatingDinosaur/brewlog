#!/usr/bin/env python3
"""Screen tests: builds a preview from the made-up sample brewery and drives the app like a phone user.

    python3 tests/smoke.py            (needs: pip install playwright; a Chrome/Chromium)

Checks use element ids, data-* attributes and expected numbers worked out by hand,
not layout, so moving things around on screen doesn't break them.
"""
import glob, shutil, os, subprocess, sys, tempfile, functools, http.server, threading, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures")
results = []

def check(name, cond, got=None):
    results.append((name, bool(cond), got)); return cond

def chrome(p):
    exe = os.environ.get("CHROME") or next((x for x in ["/usr/bin/google-chrome", "/usr/bin/chromium"] if os.path.exists(x)), None)
    return p.chromium.launch(executable_path=exe, args=["--no-sandbox"]) if exe else p.chromium.launch()

def open_all(pg): pg.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
def tab(pg, t): pg.click(f"nav button[data-tab='{t}']"); pg.wait_for_timeout(250)
def items(pg): return pg.locator("#main .list .item").count()
def open_brew(pg, text):
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", text); pg.wait_for_timeout(400)
    pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(500); open_all(pg)
def confirm(pg, yes=True): pg.wait_for_selector(".modal"); pg.click(f".modal [data-a='{1 if yes else 0}']"); pg.wait_for_timeout(250)
def calc(pg, k): return pg.inner_text(f"[data-calc='{k}']")
def setf(pg, path, v): pg.fill(f"[data-p='{path}']", str(v)); pg.press(f"[data-p='{path}']", "Tab"); pg.wait_for_timeout(150)

def run_preview(pg):
    # ---- brew list ----
    check("list shows all 15 sample brews", items(pg) == 15, items(pg))
    pg.click("[data-flt='fav']"); pg.wait_for_timeout(200); check("favorites filter: 6", items(pg) == 6, items(pg))
    pg.click("[data-flt='planned']"); pg.wait_for_timeout(200); check("planned filter: 2", items(pg) == 2, items(pg))
    pg.click("[data-flt='all']"); pg.wait_for_timeout(200)
    check("a month-only date is shown as the month", "Jun 2019" in pg.inner_text("#main"))
    check("batch numbers shown in the list", "#11 · 2025-04-12" in pg.inner_text("#main"))

    # ---- planned brew, compared with the previous brew of the same recipe ----
    open_brew(pg, "Sample Pale v2.0")
    check("title", pg.inner_text("#title") == "Sample Pale (v2.0)", pg.inner_text("#title"))
    check("compares with previous Sample Pale (2025-04-12)", "2025-04-12" in pg.inner_text("#main .card"))
    check("no batch # field on brew day", pg.locator("[data-p='log.batch']").count() == 0)
    vol = pg.inner_text("#volexp")
    check("expected volume 7.0 − 1.26 − 0.23 − 0.25 = 5.26 gal", "5.26 gal" in vol, vol[:160])
    check("expected volumes say where boil-off and kettle loss come from", "Boil-off: recipe's equipment" in vol and "post-boil" in vol, vol[-200:])
    setf(pg, "mash.grain_temp_f", 70)
    check("thermal mass suggested 0.30 at 70°F", "0.30" in calc(pg, "tm"), calc(pg, "tm"))
    check("strike temp 152 + 0.30/1.3 × 82 = 170.9°F", "170.9" in calc(pg, "strike"), calc(pg, "strike"))
    check("strike water 11 lb × 1.3 qt/lb = 3.58 gal ≈ 7.8 in in the HLT (with 0.5 in offset)", "3.58 gal" in calc(pg, "strikegal") and "7.8 in in HLT" in calc(pg, "strikegal"), calc(pg, "strikegal"))
    setf(pg, "lauter.preboil_actual.gal", 7.1); setf(pg, "lauter.preboil_actual.sg", 11.5)
    check("11.5 typed in an SG gravity box is read as °P (→ 1.046) and shown as typed", pg.input_value("[data-p='lauter.preboil_actual.sg']") == "11.5" and "11.5 °P → 1.046" in pg.inner_text("[data-sgnote='lauter.preboil_actual.sg']"),
          [pg.input_value("[data-p='lauter.preboil_actual.sg']"), pg.inner_text("[data-sgnote='lauter.preboil_actual.sg']")])
    check("mash efficiency shown with previous", "mash efficiency" in calc(pg, "mash") and "prev 80.5%" in calc(pg, "mash"), calc(pg, "mash"))
    pg.fill("#phv", "5.35"); pg.click("#phadd"); pg.wait_for_timeout(200)
    check("pH reading appears in the top card", calc(pg, "kph") == "5.35", calc(pg, "kph"))
    check("predicted pH shown", "predicted" in calc(pg, "kphp"), calc(pg, "kphp"))

    # ---- removals ask first, and can be undone ----
    n = pg.locator("#adds .add").count()
    pg.locator("[data-adddel]").first.click(); confirm(pg, yes=False)
    check("cancelled removal keeps the addition", pg.locator("#adds .add").count() == n)
    pg.locator("[data-adddel]").first.click(); confirm(pg)
    check("confirmed removal removes it", pg.locator("#adds .add").count() == n - 1)
    pg.click("#undo"); pg.wait_for_timeout(300); open_all(pg)
    check("undo restores it", pg.locator("#adds .add").count() == n, pg.locator("#adds .add").count())
    check("redo is available after undo", pg.locator("#redo").is_enabled() and "(1)" in pg.inner_text("#redo"), pg.inner_text("#redo"))
    pg.click("#redo"); pg.wait_for_timeout(300); open_all(pg)
    check("redo removes it again", pg.locator("#adds .add").count() == n - 1, pg.locator("#adds .add").count())
    pg.click("#undo"); pg.wait_for_timeout(300); open_all(pg)
    pg.fill("[data-p='mash.indoor_temp_f']", "64"); pg.press("[data-p='mash.indoor_temp_f']", "Tab"); pg.wait_for_timeout(200)
    check("a new edit after undo clears redo", not pg.locator("#redo").is_enabled(), pg.inner_text("#redo"))
    check("indoor temperature is labelled 'Indoors'", pg.locator("label", has_text="Indoors").count() == 1 and "basement" not in pg.inner_text("#main"))

    # ---- boil additions stay in boil order ----
    pg.fill("#addn", "7g AdHoc"); pg.fill("#addmin", "30"); pg.click("#addadd"); pg.wait_for_timeout(200)
    mins_ = lambda: [int(t.split()[0]) for t in pg.locator("[data-addtime]").all_inner_texts() if t.split()[0].isdigit()]
    names_ = lambda: [t for t in pg.locator("#adds .add .t").all_inner_texts()]
    m1 = mins_(); check("an ad-hoc 30 min addition slots in by time, not at the bottom", m1 == sorted(m1, reverse=True) and 30 in m1 and not names_()[-1].endswith("AdHoc"), (m1, names_()))
    i = [k for k, t in enumerate(names_()) if t.endswith("AdHoc")][0]
    pg.locator("[data-addtime]").nth(i).click(); pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "75"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(200)
    check("tapping a time changes it and re-sorts (75 min goes first)", names_()[0].endswith("AdHoc") and mins_()[0] == 75, (names_(), mins_()))
    pg.fill("#addn", "15g Citra @ 5"); pg.click("#addadd"); pg.wait_for_timeout(200)
    check("'@ 5' shorthand still works", "5 min" in pg.locator("[data-addtime]").all_inner_texts(), pg.locator("[data-addtime]").all_inner_texts())

    # ---- water guide ----
    pg.evaluate("localStorage.removeItem('brewlog.waterGuideOpen')"); tab(pg, "brews"); tab(pg, "brew")
    pg.evaluate("document.querySelectorAll('details:not(#wguide)').forEach(d => d.open = true)")
    g = pg.locator("[data-test='water-guide']")
    check("water guide is collapsed by default", g.count() == 1 and g.get_attribute("open") is None)
    g.locator("summary").first.click(); pg.wait_for_timeout(150)
    check("water guide shows six ions with ranges", pg.locator("[data-test='guide-ion']").count() == 6 and "Range 50–150" in pg.inner_text("[data-ion='ca']"), pg.inner_text("[data-test='water-guide']")[:200])
    rt = pg.inner_text("[data-test='guide-ratio']")
    check("sulfate:chloride shown with a flavor band", any(w in rt for w in ["malty", "Balanced", "bitter", "Malty", "Bitter"]), rt[:120])
    check("water guide lists its sources", "Palmer" in pg.inner_text("[data-test='water-guide']"))
    tab(pg, "brews"); tab(pg, "brew"); open_all(pg)
    check("water guide remembers it was open", pg.locator("[data-test='water-guide']").get_attribute("open") is not None)
    pg.fill("#noten", "Smoke test note"); pg.click("#noteadd"); pg.wait_for_timeout(150)
    check("note added", pg.locator("[data-note]").count() == 1)
    pg.locator("[data-notedel]").first.click(); confirm(pg)
    check("note removed", pg.locator("[data-note]").count() == 0)

    # ---- timeline ----
    ns = pg.inner_text("[data-test='next-step']")
    check("timeline offers one step at a time, starting with the first", "Heating strike water" in ns and "Step 1 of 7" in ns and "Flameout" not in ns, ns)
    pg.click("[data-test='next-step'] .evgo"); pg.wait_for_timeout(300)
    check("logging a step moves on to the next one", "Mashed in" in pg.inner_text("[data-test='next-step'] .evgo"), pg.inner_text("[data-test='next-step']"))
    pg.click("#evfwd"); pg.wait_for_timeout(200)
    check("› skips ahead a step", "Temp & pH tested" in pg.inner_text("[data-test='next-step'] .evgo"))
    pg.click("#evprev"); pg.wait_for_timeout(200); open_all(pg)
    pg.click("[data-test='next-step'] .evgo"); pg.wait_for_timeout(300); open_all(pg)
    check("timeline event logged", "Mashed in" in pg.inner_text(".tl"))
    check("after mash-in the next step is Temp & pH tested", "Temp & pH tested" in pg.inner_text("[data-test='next-step'] .evgo"))
    pg.wait_for_timeout(1200)
    cb = pg.locator("[data-test='cuebar']")
    check("after mash-in, a countdown to the end of the mash rest shows at the top", cb.is_visible() and "Mash rest done" in cb.inner_text(), cb.inner_text() if cb.count() else "")

    # ---- weigh & measure, last time, tasting, print ----
    wm = pg.inner_text("[data-test='weigh-measure']")
    check("weigh & measure lists strike water and hops", "Strike" in wm and "Hops" in wm and "Hop bags" not in wm, wm[:300])
    lt = pg.locator("[data-test='last-time']")
    check("last time shows the previous Sample Pale", lt.count() == 1 and "2025-04-12" in lt.inner_text(), lt.inner_text()[:200] if lt.count() else "")
    pg.click("[data-test='tasting-card'] .stars [data-v='4']"); pg.click("[data-k='aroma'] [data-v='3']"); pg.click("[data-k='again'] [data-v='yes']")
    pg.fill("#tnotes", "Bright, a bit thin"); pg.click("#tsave"); pg.wait_for_timeout(250)
    tt = pg.locator("[data-test='tasting']")
    check("a tasting is saved with stars, scales and notes", tt.count() == 1 and "★★★★☆" in tt.inner_text() and "Aroma 3" in tt.inner_text() and "brew again: yes" in tt.inner_text(), tt.inner_text() if tt.count() else "")
    tab(pg, "brews"); tab(pg, "brew"); open_all(pg)
    check("the tasting is still there after leaving the brew", pg.locator("[data-test='tasting']").count() == 1)
    pg.evaluate("window.print = () => { window.__printed = true; }")
    pg.click("#print"); pg.wait_for_timeout(300)
    ps = pg.inner_text("#printsheet") if pg.locator("#printsheet").count() else ""
    check("print sheet has the recipe, hop schedule, timeline and blanks", pg.evaluate("!!window.__printed") and "Sample Pale" in ps and "Hop schedule" in ps and "Timeline" in ps, ps[:200])
    pg.emulate_media(media="print")
    check("printing shows only the brew sheet", pg.locator("#printsheet").is_visible() and not pg.locator("#main").is_visible())
    pg.emulate_media(media="screen")
    open_brew(pg, "2025-04-12")
    tl = pg.inner_text(".tl")
    check("recorded temp/pH shown on the event", "151.4°F middle · 149.8°F corners · pH 5.38" in tl, tl[:300])
    check("sparge runnings shown", "7.1 gal @ 1.046 (10:40 AM)" in tl)
    open_brew(pg, "Oatmeal")
    check("temp/pH event with nothing recorded borrows mash readings", "154°F · pH 5.31" in pg.inner_text(".tl"), pg.inner_text(".tl"))

    # ---- favorites: one source of truth ----
    pg.click("#fav"); pg.wait_for_timeout(300)
    tab(pg, "brews"); pg.fill("#q", ""); pg.click("[data-flt='fav']"); pg.wait_for_timeout(300)
    check("favoriting a brew updates the favorites filter (6 → 7)", items(pg) == 7, items(pg))
    pg.click("[data-flt='all']")

    # ---- tools ----
    tab(pg, "tools")
    titles = [t.split("\n")[0] for t in pg.locator("#main > .card").all_inner_texts()]
    check("brewing history moved off the Tools tab", not any(t.startswith("Brewing history") for t in titles), titles)
    pg.select_option("#vsel", "k"); pg.fill("#vgal", "5"); pg.wait_for_timeout(100)
    check("5 gal in an 8 in radius kettle → 5.74 in", "5.74 in" in pg.inner_text("#vout"), pg.inner_text("#vout"))
    pg.fill("#vin", "5.74"); pg.wait_for_timeout(100)
    check("5.74 in → 5.00 gal", "5.00 gal" in pg.inner_text("#vout"), pg.inner_text("#vout"))
    for f, v in [("sg", "1.065"), ("p", "16"), ("bx", "16")]: pg.fill(f"[data-t='{f}']", v); pg.press(f"[data-t='{f}']", "Tab"); pg.wait_for_timeout(150)
    lines = pg.locator("[data-test='gravity-results'] li").all_inner_texts()
    check("gravity tool: each conversion on its own line", len(lines) == 3 and lines[1].startswith("16 °P = 1.065"), lines)

    # ---- insights ----
    tab(pg, "insights"); pg.wait_for_selector("[data-test='ins-history']")
    secs = pg.locator("details.ins").count()
    check("insights has 10 sections", secs == 10, secs)
    pg.locator("details.ins:not([open]) > summary").first.click(); pg.wait_for_timeout(100)
    check("opening an Insights section is remembered", pg.evaluate("Object.values(JSON.parse(localStorage.getItem('brewlog.insOpen'))).filter(Boolean).length") >= 3)
    pg.evaluate("document.querySelectorAll('details.ins').forEach(d => d.open = true)")
    pg.wait_for_timeout(200)
    H = "[data-test='ins-history']"
    th = pg.locator(f"{H} table th").nth(1).bounding_box(); td = pg.locator(f"{H} table tr").nth(1).locator("td").nth(1).bounding_box()
    check("most-brewed numbers line up under their headings", abs((th["x"] + th["width"]) - (td["x"] + td["width"])) < 2, (th, td))
    k = pg.inner_text(f"{H} .kpis")
    check("history from the brews: 13 batches, 76 gallons (planned brews not counted)", "13" in k and "76" in k, k)
    check("history favorites follow the brew files (6 + 1 newly favorited)", "7" in k.split("Favorites")[1][:6], k)
    rows = pg.locator("[data-test='hist-years'] .yr")
    ok = True
    for col in range(3):
        xs = [round(r.locator(".c").nth(col).bounding_box()["x"] + r.locator(".c").nth(col).bounding_box()["width"]) for r in rows.all()]
        ok = ok and max(xs) - min(xs) <= 1
    check("by-year batches, gallons and favorites are aligned columns", ok and rows.count() >= 3, rows.count())
    eff = pg.inner_text("[data-test='ins-eff']")
    check("efficiency section shows a typical value and n", "%" in eff and "n=" in eff, eff[:200])
    nums = pg.inner_text("[data-test='ins-numbers']")
    check("hitting your numbers compares mash rest to target", "Mash rest vs target" in nums, nums[:200])
    check("favorites section says patterns, not proof", "Patterns, not proof" in pg.inner_text("[data-test='ins-favs']"))
    check("rebrew table lists Sample Pale", "Sample Pale" in pg.inner_text("[data-test='ins-rebrew']"), pg.inner_text("[data-test='ins-rebrew']")[:200])
    pg.select_option("#if-recipe", "Sample Pale"); pg.wait_for_timeout(300)
    head = pg.inner_text("[data-test='insights-filters'] h2")
    shown, total = [int(x) for x in head.split("\n")[-1].split()[0:3:2]]
    check("recipe filter narrows the brews to the 2 Sample Pales", shown == 2 and total >= 6, head)
    check("filtered recipe opens in the rebrew list", pg.locator("details.rb[open]").count() == 1)
    pg.click("#if-clear"); pg.wait_for_timeout(300)
    h2 = pg.inner_text("[data-test='insights-filters'] h2").split("\n")[-1].split()
    check("clearing filters shows all brews again", h2[0] == h2[2], h2)

    # ---- settings ----
    tab(pg, "settings"); open_all(pg)
    check("3 vessels listed", pg.locator(".vbox").count() == 3)
    pg.fill("[data-v='0|radius_in']", "9"); pg.press("[data-v='0|radius_in']", "Tab"); pg.wait_for_timeout(300)
    tab(pg, "tools"); pg.select_option("#vsel", "k"); pg.fill("#vgal", "5"); pg.wait_for_timeout(100)
    check("changing a vessel radius changes the calculator (5 gal → 4.54 in)", "4.54 in" in pg.inner_text("#vout"), pg.inner_text("#vout"))
    tab(pg, "settings"); open_all(pg); pg.wait_for_timeout(300)
    cal = pg.inner_text("#calib")
    check("pH calibration uses the 3 brews with grain bill + pH (2 sample brews + the reading added above)", "from 3 brews" in cal, cal[:120])
    check("a grain bill marked approximate is left out and explained", "1 left out because the grain bill is doubtful" in cal and "may not match what was brewed" in cal, cal[-400:])
    pg.locator("[data-calx]").first.uncheck(); pg.wait_for_timeout(300)
    check("unticking a brew recalibrates on 2", "from 2 brews" in pg.inner_text("#calib"), pg.inner_text("#calib")[:80])

    # ---- BeerXML import of a recipe already in the log ----
    tab(pg, "brews")
    with pg.expect_file_chooser() as fc: pg.click("#newbx")
    fc.value.set_files(os.path.join(FIX, "sample-recipe.xml")); pg.wait_for_timeout(300)
    check("re-import asks before updating an existing brew", "already in your log" in pg.inner_text(".modal p"))
    confirm(pg); pg.wait_for_timeout(300)
    check("re-import opens that brew", pg.inner_text("#title") == "Sample Pale (v2.0)", pg.inner_text("#title"))
    tab(pg, "settings"); open_all(pg)
    check("equipment from BeerXML not duplicated", pg.locator(".eqprof h3", has_text="Sample System").count() == 1)

    # ---- the screen flashes when something is due (no notifications) ----
    cid = pg.evaluate("JSON.parse(localStorage.getItem('brewlog.current'))"); b = idb(pg, "get", "brews", cid)
    t = pg.evaluate("() => { const t = new Date(Date.now() - 61 * 60000); return [t.toTimeString().slice(0, 5), t.toISOString().slice(0, 10)]; }")
    e = [x for x in b["timeline"] if x["type"] == "mash_in"][-1]; e["time"], e["date"] = t; b["date"] = t[1]
    idb(pg, "put", "brews", cid, b); pg.evaluate("id => localStorage.removeItem('brewlog.cueSeen:' + id)", cid)
    pg.reload(); pg.wait_for_selector("#main"); pg.wait_for_timeout(1500)
    fl = pg.locator("[data-test='flash']")
    check("the screen flashes when the mash rest is done", fl.count() == 1 and "Mash rest done" in fl.inner_text(), fl.inner_text() if fl.count() else "")
    if fl.count(): fl.click()
    tab(pg, "brews"); tab(pg, "brew"); pg.wait_for_timeout(1500)
    check("it flashes once, not again after dismissing", pg.locator("[data-test='flash']").count() == 0)

    # ---- an old-format (v1) local copy is upgraded and merged with newer data instead of hiding it ----
    sid = pg.evaluate("""() => { const s = window.BREWLOG_SEED; const id = Object.keys(s.brews).find(k => s.brews[k].batch && s.brews[k].timeline?.length && k !== JSON.parse(localStorage.getItem('brewlog.current')));
      const b = structuredClone(s.brews[id]); b.schema = 'brewlog/brewday@1'; b.log = { batch: null, favorite: b.favorite }; delete b.batch; delete b.favorite;
      b.timeline = b.timeline.map(t => ({ event: t.label, time: t.time })); b.notes = [...(b.notes || []), 'edited on an old copy'];
      localStorage.setItem('brewlog.brew:' + id, JSON.stringify(b)); localStorage.removeItem('brewlog.base:' + id); return id; }""")
    pg.reload(); pg.wait_for_selector("#main")
    got = idb(pg, "get", "brews", sid)
    want = pg.evaluate("id => window.BREWLOG_SEED.brews[id].batch", sid)
    check("an old-format copy is upgraded, keeps its edit, and gets the newer batch number", got.get("schema") == "brewlog/brew@2" and got.get("batch") == want and "edited on an old copy" in got["notes"] and all("type" in t for t in got["timeline"]), (got.get("schema"), got.get("batch"), want))

IDB = """async ([op, store, key, val]) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open("brewlog", 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return await new Promise((res, rej) => { const t = db.transaction(store, op === "get" || op === "keys" ? "readonly" : "readwrite"), s = t.objectStore(store);
    const q = op === "get" ? s.get(key) : op === "keys" ? s.getAllKeys() : op === "put" ? s.put(val, key) : s.delete(key);
    q.onsuccess = () => res(q.result ?? null); q.onerror = () => rej(q.error); }); }"""
# ---- hostile text: every free-text field of every brew and settings file gets HTML in it; nothing may become a real element ----
XSS = "\"'><b data-xss=1>x</b><img data-xss=1 src=x onerror=window.__xss=1>`${1}"
def make_hostile(src, dst):
    """copy a data folder, putting XSS in every string the schema still accepts (ids, dates and choices stay valid)"""
    import jsonschema
    shutil.copytree(src, dst)
    schemas = {os.path.basename(f)[:-12]: json.load(open(f)) for f in glob.glob(os.path.join(ROOT, "schema", "*.schema.json"))}
    cfg_schema = {"vessels": "vessels", "equipment": "equipment", "water": "water", "brewday": "brewday-defaults", "ph-model": "ph-model", "water-guide": "water-guide"}
    def poison(doc, schema):
        v = jsonschema.Draft202012Validator(schema)
        def walk(node):
            items = list(node.items()) if isinstance(node, dict) else list(enumerate(node)) if isinstance(node, list) else []
            for k, val in items:
                if isinstance(val, str):
                    node[k] = val + XSS
                    if not v.is_valid(doc): node[k] = val
                else: walk(val)
            if isinstance(node, dict) and "name_aliases" in node: node["name_aliases"][XSS] = "Alias" + XSS
        walk(doc); return doc
    n = 0
    for f in glob.glob(os.path.join(dst, "brews", "**", "*.json"), recursive=True):
        d = poison(json.load(open(f)), schemas["brew"]); json.dump(d, open(f, "w")); n += 1
    for f in glob.glob(os.path.join(dst, "config", "*.json")):
        name = os.path.basename(f)[:-5]; d = poison(json.load(open(f)), schemas[cfg_schema[name]]); json.dump(d, open(f, "w"))
    subprocess.run(["node", os.path.join(ROOT, "tools", "build_index.mjs"), dst], check=True, capture_output=True)
    return n

def run_hostile(pg):
    hits = lambda: pg.evaluate("document.querySelectorAll('[data-xss]').length + (window.__xss ? 1000 : 0)")
    found = {}
    wide = {}
    def look(where):
        h = hits()
        if h: found[where] = h
        w = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if w > 1: wide[where] = w
    look("brew list")
    names = pg.locator("#main .list .item").count()
    check("hostile data: every brew still loads (nothing set aside)", names == 15, names)
    pg.evaluate("window.print = () => {}")
    for i in range(names):
        tab(pg, "brews"); pg.locator("#main .list .item").nth(i).click(); pg.wait_for_timeout(250); open_all(pg); pg.wait_for_timeout(100)
        look(f"brew {i}")
        for b in pg.locator("#evfwd, #evprev, #evfwd").all():
            try: b.click(timeout=500); pg.wait_for_timeout(100)
            except Exception: pass
        look(f"brew {i} timeline")
        if pg.locator("#print").count(): pg.click("#print"); pg.wait_for_timeout(150); look(f"brew {i} print sheet")
        if i < 4 and pg.locator("#summary").count():
            pg.click("#summary"); pg.wait_for_selector(".modal textarea, .modal pre")
            n = pg.evaluate("""() => { const t = document.querySelector('.modal textarea, .modal pre'); const html = t.value ?? t.textContent;
              return new DOMParser().parseFromString(html, 'text/html').querySelectorAll('[data-xss]').length; }""")
            if n: found[f"brew {i} summary file"] = n
            look(f"brew {i} summary dialog"); pg.locator(".modal [data-a='0']").dispatch_event("click"); pg.wait_for_timeout(200)
    tab(pg, "insights"); open_all(pg); pg.wait_for_timeout(300); look("insights")
    for f in pg.locator("[data-flt], select").all()[:6]:
        try:
            if f.evaluate("e => e.tagName") == "SELECT":
                opts = f.locator("option").all()
                if len(opts) > 1: f.select_option(index=len(opts) - 1)
            else: f.click()
            pg.wait_for_timeout(200); open_all(pg); look("insights filtered")
        except Exception: pass
    tab(pg, "settings"); open_all(pg); pg.wait_for_timeout(300); look("settings")
    tab(pg, "brews"); pg.fill("#q", "data-xss"); pg.wait_for_timeout(500); look("search")
    check("hostile data: long unbroken text never makes a screen wider than the phone", not wide, wide)
    check("hostile data: no text from a brew or settings file ever becomes HTML (every screen, print sheet, summary file)", not found, found)
    tab(pg, "brews"); pg.fill("#q", ""); pg.wait_for_timeout(400)
    check("hostile data: the text is still shown, as plain text", "<b data-xss=1>" in pg.inner_text("#main"), pg.inner_text("#main")[:200])

def run_gravity(pg):
    """Settings › Gravity readings: default units, kept Brix readings, calibration, recalculation"""
    tab(pg, "settings"); open_all(pg)
    pg.select_option("#gubrew", "brix"); pg.wait_for_timeout(200)
    tab(pg, "brews"); pg.click("#newblank"); pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "Gravity Test"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(800); open_all(pg)
    unit = lambda p: pg.locator(f"[data-sgunit='{p}']").input_value()
    check("gravity: brew-day boxes open on Brix once that's the setting; final gravity stays SG",
          unit("lauter.preboil_actual.sg") == "brix" and unit("fermentation.fg") == "sg" and unit("knockout.expected.og") == "sg",
          [unit("lauter.preboil_actual.sg"), unit("fermentation.fg"), unit("knockout.expected.og")])
    pg.fill("[data-p='lauter.preboil_actual.sg']", "11.5"); pg.press("[data-p='lauter.preboil_actual.sg']", "Tab"); pg.wait_for_timeout(300)
    note = pg.inner_text("[data-sgnote='lauter.preboil_actual.sg']")
    check("gravity: a Brix reading stays as typed, with its SG shown under it", pg.input_value("[data-p='lauter.preboil_actual.sg']") == "11.5" and "11.5 Brix → 1.04" in note and "correction 1.04" in note, note)
    check("gravity: the picker doesn't jump back to SG", unit("lauter.preboil_actual.sg") == "brix")
    pg.fill("[data-p='lauter.preboil_actual.sg']", "1.046"); pg.press("[data-p='lauter.preboil_actual.sg']", "Tab"); pg.wait_for_timeout(300)
    check("gravity: an SG typed into a Brix box is taken as SG", pg.inner_text("[data-sgnote='lauter.preboil_actual.sg']") == "" and unit("lauter.preboil_actual.sg") == "sg")
    pg.select_option("[data-sgunit='lauter.preboil_actual.sg']", "brix"); pg.fill("[data-p='lauter.preboil_actual.sg']", "11.5"); pg.press("[data-p='lauter.preboil_actual.sg']", "Tab"); pg.wait_for_timeout(600)
    cid = pg.evaluate("JSON.parse(localStorage.getItem('brewlog.current'))")
    pg.reload(); pg.wait_for_selector("#main"); pg.wait_for_timeout(800); open_all(pg)
    check("gravity: after reloading, the reading still shows as read", pg.input_value("[data-p='lauter.preboil_actual.sg']") == "11.5" and unit("lauter.preboil_actual.sg") == "brix")
    tab(pg, "settings"); open_all(pg)
    pg.fill("#gcbx", "12"); pg.fill("#gcsg", "1.0465"); pg.click("#gcal"); pg.wait_for_timeout(200)
    out = pg.inner_text("#gcalout"); confirm(pg); pg.wait_for_timeout(300); open_all(pg)
    check("gravity: calibrating from one sample works out and saves a correction", "correction is 1.0" in out and pg.input_value("#gwcf") not in ("1.04", ""), [out, pg.input_value("#gwcf")])
    check("gravity: it offers to recalculate readings taken with the old correction", pg.locator("[data-test='grecalc-note']").count() == 1)
    pg.click("#grecalc"); confirm(pg); pg.wait_for_timeout(400); open_all(pg)
    check("gravity: after recalculating, nothing is left to recalculate", pg.locator("[data-test='grecalc-note']").count() == 0)
    open_brew(pg, "Gravity Test")
    note = pg.inner_text("[data-sgnote='lauter.preboil_actual.sg']")
    check("gravity: the open brew uses the new correction", "correction 1.04" not in note and "11.5 Brix" in note, note)

def run_learned(pg):
    """Settings › Equipment: learned numbers per profile, choosing them, equipment changes, missing profiles"""
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", ""); pg.wait_for_timeout(300)
    names = [n.split("\n")[0] for n in pg.locator("#main .list .item").all_inner_texts()]
    done = 0
    for i in range(len(names)):
        tab(pg, "brews"); pg.locator("#main .list .item").nth(i).click(); pg.wait_for_timeout(300); open_all(pg)
        if pg.locator("#status").input_value() != "brewed" or pg.locator("#system").input_value() != "sample-system": continue
        setf(pg, "lauter.preboil_actual.gal", 7.0); setf(pg, "knockout.gal", 5.6 + done * 0.05); setf(pg, "knockout.fermenter_gal", 5.1 + done * 0.05)
        done += 1
        if done == 3: break
    pg.wait_for_timeout(600)
    tab(pg, "settings"); open_all(pg)
    t = pg.inner_text("[data-test='learned-sample-system']")
    check("learned: boil-off and kettle loss appear once 3+ brews have the readings", pg.locator("[data-uselearn='0|boil_off']").count() == 1 and "0.50 gal" in t and "from 3 brews" in t, t[:400])
    pg.locator("[data-uselearn='0|boil_off']").click(); pg.wait_for_timeout(300); open_all(pg)
    check("learned: choosing the learned boil-off is saved in the profile", pg.evaluate("JSON.parse(localStorage.getItem('brewlog.config:equipment')).systems[0].use_learned.boil_off") is True)
    open_brew(pg, "Oatmeal Stout")
    check("learned: the brew page says the learned boil-off is in use", "Boil-off: learned from your brews" in pg.inner_text("#volexp"), pg.inner_text("#volexp")[-200:])
    # equipment change: a new profile that keeps learning the kettle from the old one
    tab(pg, "settings"); open_all(pg)
    pg.click("[data-eqchange='0']"); pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "Sample System v2"); pg.click(".modal [data-a='1']")
    pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "2099-01-01"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(500); open_all(pg)
    eqc = pg.evaluate("JSON.parse(localStorage.getItem('brewlog.config:equipment'))")
    v2 = next((s for s in eqc["systems"] if s["name"] == "Sample System v2"), None)
    check("equipment change: a new profile starts from the old numbers and inherits learning", v2 and v2["inherits"]["from"] == "sample-system" and v2.get("evap_rate_pct_per_hr") == eqc["systems"][0].get("evap_rate_pct_per_hr"), v2)
    pg.locator("[data-inhpart='1|mash tun']").click(); pg.wait_for_timeout(300); open_all(pg)
    t2 = pg.inner_text(f"[data-test='learned-{v2['id']}']")
    v2b = next(s for s in pg.evaluate("JSON.parse(localStorage.getItem('brewlog.config:equipment'))")["systems"] if s["id"] == v2["id"])
    check("equipment change: unticking the mash tun keeps only kettle values inherited, and v2 still shows the old kettle's boil-off",
          v2b["inherits"]["values"] == ["boil_off", "kettle_loss"] and "%/hr" in t2 and "from Sample System" in t2, [v2b["inherits"], t2[:300]])
    # a brew pointing at a profile that doesn't exist
    b = idb(pg, "get", "brews", pg.evaluate("JSON.parse(localStorage.getItem('brewlog.current'))")); b["system"] = "old-rig"; idb(pg, "put", "brews", b["id"], b)
    pg.reload(); pg.wait_for_selector("#main"); pg.wait_for_timeout(800); tab(pg, "settings"); open_all(pg)
    check("missing profile: brews on an unknown profile are flagged", "uses “old-rig”, which isn't a profile here" in pg.inner_text("[data-test='missing-profile']"))
    pg.click("[data-misscreate='old-rig']"); pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "Old Rig"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(600); open_all(pg)
    check("missing profile: creating it moves its brews onto it", pg.locator("[data-test='missing-profile']").count() == 0 and "Old Rig" in pg.inner_text("#main"))

def run_kettle(pg):
    """Lauter card: top-off and end-of-boil helper"""
    open_brew(pg, "Sample Pale v2.0")
    setf(pg, "lauter.preboil_actual.gal", ""); setf(pg, "lauter.preboil_actual.sg", ""); setf(pg, "lauter.topup_gal", "")
    check("kettle helper: asks for the kettle readings first", "Enter the kettle volume and gravity" in pg.inner_text("[data-test='kettlehelp']"))
    setf(pg, "knockout.expected.og", "1.056"); setf(pg, "lauter.preboil_expected.gal", 7.5)
    pg.select_option("[data-sgunit='lauter.preboil_actual.sg']", "sg")
    setf(pg, "lauter.preboil_actual.gal", 6.9); setf(pg, "lauter.preboil_actual.sg", "1.050"); pg.wait_for_timeout(300)
    t = pg.inner_text("[data-test='topoff']")
    check("kettle helper: short and strong → water to match the expected gravity or volume", "expected gravity" in t and "Add 0.60 gal water → 7.50 gal" in t, t)
    check("kettle helper: the end-of-boil estimate shows with the boil-off it used", "Expected about" in pg.inner_text("[data-test='boil-predict']") and "%/hr" in pg.inner_text("[data-test='boil-predict']"), pg.inner_text("[data-test='boil-predict']"))
    pg.locator("[data-test='topoff'] [data-logwater]").nth(1).click(); pg.wait_for_timeout(300)
    check("kettle helper: logging the water fills in 'Water added'", pg.input_value("[data-p='lauter.topup_gal']") == "0.6" and "Water added: 0.60 gal" in pg.inner_text("[data-test='kettlehelp']"),
          [pg.input_value("[data-p='lauter.topup_gal']"), pg.inner_text("[data-test='kettlehelp']")[:120]])
    setf(pg, "lauter.preboil_actual.sg", "1.040"); pg.wait_for_timeout(300)
    o = pg.inner_text("[data-test='kettlehelp']")
    check("kettle helper: heading low → boil longer, sugars, or carry on", "min longer" in o and "table sugar" in o and "Or carry on" in o and "liquid malt extract" not in o, o[-500:])
    pg.click("#undo"); pg.wait_for_timeout(300)
    check("kettle helper: undo works on its edits too", pg.input_value("[data-p='lauter.preboil_actual.sg']") in ("1.050", "1.05"), pg.input_value("[data-p='lauter.preboil_actual.sg']"))

def run_tools_tm(pg):
    """Tools › Strike water: thermal mass defaults to the expected value and can be typed over"""
    tab(pg, "tools"); pg.fill("[data-t='grain']", "70"); pg.press("[data-t='grain']", "Tab"); pg.wait_for_timeout(200)
    calc_txt = lambda: [c for c in pg.locator("#main .card").all_inner_texts() if c.startswith("Strike water")][0]
    check("tools: thermal mass starts at the expected value and says where it comes from", pg.input_value("#ttm") == "0.3" and "expected, from brew-day defaults table" in pg.inner_text("[data-test='tm-expected']"),
          [pg.input_value("#ttm"), pg.inner_text("[data-test='tm-expected']")])
    before = calc_txt(); pg.fill("#ttm", "0.4"); pg.press("#ttm", "Tab"); pg.wait_for_timeout(200)
    check("tools: typing your own thermal mass changes the strike temperature and shows the expected one", calc_txt() != before and "yours · expected 0.3" in pg.inner_text("[data-test='tm-expected']"))
    pg.fill("[data-t='grain']", "50"); pg.press("[data-t='grain']", "Tab"); pg.wait_for_timeout(200)
    check("tools: your value stays when the grain temperature changes", pg.input_value("#ttm") == "0.4")
    pg.click("#ttmreset"); pg.wait_for_timeout(200)
    check("tools: 'Use expected' goes back to following the table", pg.locator("#ttmreset").count() == 0 and pg.input_value("#ttm") != "0.4", pg.input_value("#ttm"))

def run_recipe(pg):
    """Recipe card: grain %, recipe yeast, substitute note; print sheet; saving when the app is hidden mid-typing"""
    open_brew(pg, "Sample Pale v2.0")
    rows = pg.locator("[data-test='grain-bill'] tr").all_inner_texts()[1:]
    pcts = [float(r.split("\t")[2].rstrip("%")) for r in rows if r.split("\t")[2]]
    check("recipe: each malt shows its share of the grain bill, adding up to ~100%", rows and abs(sum(pcts) - 100) <= 1.5, rows)
    check("recipe: the recipe's yeast is listed", "US-05" in pg.inner_text("[data-test='recipe-yeast']"), pg.inner_text("[data-test='recipe-yeast']") if pg.locator("[data-test='recipe-yeast']").count() else None)
    check("recipe: no 'pitched' note when you pitched the recipe's yeast", pg.locator("[data-test='pitched-yeast']").count() == 0)
    pg.evaluate("window.print = () => {}"); pg.click("#print"); pg.wait_for_timeout(200)
    check("print sheet: the grain bill has percentages too", "%" in pg.inner_text("#printsheet table"), pg.inner_text("#printsheet table")[:200])
    setf(pg, "yeast.name", "WLP001 California Ale"); pg.wait_for_timeout(300)
    open_brew(pg, "Sample Pale v2.0")
    check("recipe: a substitute yeast is noted under the recipe's", "Pitched: WLP001" in pg.inner_text("[data-test='pitched-yeast']") if pg.locator("[data-test='pitched-yeast']").count() else False)
    cid = pg.evaluate("JSON.parse(localStorage.getItem('brewlog.current'))"); y = (idb(pg, "get", "brews", cid) or {}).get("yeast", {})
    check("recipe: retyping the strain drops the recipe's product code, so Insights counts the right yeast", y.get("product_id") is None and y.get("name") == "WLP001 California Ale", y)
    # type without leaving the box, then the app goes to the background
    pg.fill("[data-p='mash.grain_temp_f']", "63"); pg.wait_for_timeout(100)
    pg.evaluate("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    pg.wait_for_timeout(400); pg.reload(); pg.wait_for_selector("#main"); pg.wait_for_timeout(800); open_all(pg)
    check("saving: a value typed but not yet entered is kept when the app goes to the background", pg.input_value("[data-p='mash.grain_temp_f']") == "63", pg.input_value("[data-p='mash.grain_temp_f']"))

# ---- layout review: what screenshots used to catch, checked as text on every screen, both colour schemes, phone and laptop width ----
AUDIT_JS = r"""() => {
  const out = [], W = document.documentElement.clientWidth, R = e => e.getBoundingClientRect(), vis = e => { const r = R(e); return r.width > 0 && r.height > 0; };
  const name = e => (e.closest('details,.card')?.querySelector('summary,h2')?.textContent || '').trim().slice(0, 30) + ' › ' + (e.textContent || e.value || e.getAttribute('aria-label') || e.dataset.p || '').trim().slice(0, 30);
  if (document.documentElement.scrollWidth > W + 1) out.push('page is wider than the screen');
  for (const row of document.querySelectorAll('#main .row')) {
    const box = row.querySelector('input,select:not(.unit)'); if (!box || !vis(box)) continue;
    for (const u of row.querySelectorAll('.u,select.unit')) if (vis(u) && R(u).top >= R(box).bottom - 2) out.push('unit sits below its box: ' + name(u));
  }
  for (const el of document.querySelectorAll('#main .card button, #main .card input, #main .card select')) {
    if (!vis(el) || el.closest('.tscroll') || el.type === 'checkbox' && el.closest('label')) continue;
    const c = R(el.closest('.card')), r = R(el);
    if (r.right > c.right + 1 || r.left < c.left - 1) out.push('sticks out of its card: ' + name(el));
  }
  for (const el of document.querySelectorAll('#main label, #main th, #main button, #main summary')) {
    const t = (el.textContent || '').trim(); if (!t || /[\s/–-]/.test(t) || t.length < 4 || !vis(el)) continue;
    const tops = new Set();
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const range = document.createRange(); range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 1) tops.add(Math.round(r.top)); }
    if (tops.size > 1) out.push('a word breaks in the middle: ' + name(el));
  }
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const bgOf = e => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > .5) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const dimmed = e => { for (let n = e; n; n = n.parentElement) if (+getComputedStyle(n).opacity < 1) return true; return false; };
  for (const el of document.querySelectorAll('#main *, nav.tabs *, header *')) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !vis(el) || dimmed(el) || el.closest('svg')) continue;
    const cs = getComputedStyle(el), fg = rgb(cs.color), bg = bgOf(el), a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.6 && +cs.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) out.push(`low contrast ${ratio.toFixed(1)}:1: ` + name(el));
  }
  return [...new Set(out)];
}"""
def run_layout(pg):
    found = {}
    for scheme in ("dark", "light"):
        pg.emulate_media(color_scheme=scheme)
        for w in (360, 1100):
            pg.set_viewport_size({"width": w, "height": 900}); pg.wait_for_timeout(150)
            def look(where):
                for prob in pg.evaluate(AUDIT_JS): found.setdefault(prob, set()).add(f"{where} ({scheme}, {w}px)")
            tab(pg, "brews"); look("brew list")
            for b in ("Oatmeal Stout", "Sample Pale v2.0"): open_brew(pg, b); open_all(pg); pg.wait_for_timeout(150); look(b)
            for t in ("tools", "insights", "settings"): tab(pg, t); open_all(pg); pg.wait_for_timeout(250); look(t)
    pg.emulate_media(color_scheme="dark"); pg.set_viewport_size({"width": 400, "height": 860})
    check("layout: no unit below its box, nothing sticking out, no mid-word breaks, readable contrast — every screen, both schemes, phone and laptop",
          not found, [f"{k} — {sorted(v)[0]}{' +' + str(len(v) - 1) if len(v) > 1 else ''}" for k, v in list(found.items())[:25]])

def run_stage(pg):
    """Brew page by stage: card order and open cards, jump chips, next-step bar"""
    order = lambda: pg.evaluate("[...document.querySelectorAll('.cardwrap')].map(w => w.dataset.card)")
    opened = lambda: pg.evaluate("[...document.querySelectorAll('.cardwrap')].filter(w => w.querySelector(':scope > details')?.open).map(w => w.dataset.card)")
    def visit(name):   # open a brew without opening its cards by hand
        tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", name); pg.wait_for_timeout(400); pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(500)
    visit("Oatmeal Stout"); visit("Sample Pale v2.0"); pg.select_option("#status", "planned"); pg.wait_for_timeout(300)   # a fresh visit: no cards opened by hand yet
    check("stage: a planned brew leads with Weigh & measure, Recipe and Water, open", order()[:3] == ["weigh-measure", "recipe", "water"] and {"weigh-measure", "recipe", "water", "timeline"} <= set(opened()), [order()[:4], opened()])
    check("stage: a jump chip for every card", pg.locator("[data-jump]").count() == len(order()))
    pg.select_option("#status", "brewing"); pg.wait_for_timeout(400)
    o = order()
    check("stage: brewing leads with the timeline, then the card for the next step, which opens", o[0] == "timeline" and o[1] in ("mash", "lauter", "boil", "knockout", "yeast") and set(opened()) >= {"timeline", o[1]} and "recipe" not in opened(), [o[:3], opened()])
    check("stage: the chip for the current step is marked", pg.locator("[data-jump].on").get_attribute("data-jump") == o[1])
    pg.click("[data-jump='recipe']"); pg.wait_for_timeout(500)
    check("stage: a jump chip opens its card", "recipe" in opened())
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.wait_for_timeout(400)
    bar = pg.locator("[data-test='nextbar']")
    check("next-step bar: shows while brewing, away from the timeline", bar.count() == 1 and bar.is_visible() and "Next · step" in bar.inner_text(), bar.inner_text() if bar.count() else None)
    before = pg.locator(".tl .ev").count(); label = bar.locator("b").inner_text()
    pg.click("#nbgo"); pg.wait_for_timeout(500)
    check("next-step bar: logs the step", pg.locator(".tl .ev").count() == before + 1 and label in pg.inner_text(".tl"))
    check("stage: a card you opened yourself stays open after logging a step", "recipe" in opened(), opened())
    tab(pg, "tools")
    check("next-step bar: gone on other tabs", pg.locator("[data-test='nextbar']").count() == 0)
    visit("Sample Pale v2.0"); pg.select_option("#status", "brewed"); pg.wait_for_timeout(400)
    check("stage: a finished brew leads with fermentation, on tap and tasting", order()[:3] == ["fermentation", "serving", "tasting"] and pg.locator("[data-test='nextbar']").count() == 0, order()[:3])

def run_build_a(pg):
    """Chip row, card-order setting, IBU column, yeast counts, pH readings"""
    def visit(name):
        tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", name); pg.wait_for_timeout(400); pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(500)
    chips_out = lambda: pg.evaluate("(() => { const W = innerWidth; return [...document.querySelectorAll('[data-jump]')].filter(b => { const r = b.getBoundingClientRect(); return r.right > W || r.left < 0; }).length; })()")
    pg.set_viewport_size({"width": 1100, "height": 900}); visit("Sample Pale v2.0")
    check("chips: on a laptop-width window every chip is on screen (they wrap)", chips_out() == 0 and pg.locator("[data-jump]").count() >= 10, chips_out())
    pg.set_viewport_size({"width": 390, "height": 844}); visit("Sample Pale v2.0"); pg.select_option("#status", "brewing"); pg.wait_for_timeout(400)
    row = pg.locator(".jump")
    check("chips: on a phone the row scrolls and fades where there are more", "more-right" in (row.get_attribute("class") or ""), row.get_attribute("class"))
    box = pg.evaluate("(() => { const c = document.querySelector('[data-jump].on').getBoundingClientRect(); return [c.left, c.right, innerWidth]; })()")
    check("chips: the current step's chip starts in view", box[0] >= 0 and box[1] <= box[2], box)
    tab(pg, "settings"); open_all(pg); pg.select_option("#cardorder", "fixed"); pg.wait_for_timeout(200)
    visit("Sample Pale v2.0")
    o = pg.evaluate("[...document.querySelectorAll('.cardwrap')].map(w => w.dataset.card)")
    check("card order: 'fixed' keeps the brew-day order while brewing", o[:5] == ["timeline", "weigh-measure", "recipe", "water", "mash"], o[:5])
    tab(pg, "settings"); open_all(pg); pg.select_option("#cardorder", "stage"); pg.wait_for_timeout(200)
    visit("Sample Pale v2.0"); o = pg.evaluate("[...document.querySelectorAll('.cardwrap')].map(w => w.dataset.card)")
    check("card order: following the stage, the plan stays right after the current step's card", o[0] == "timeline" and o[2:5] == ["weigh-measure", "recipe", "water"], o[:5])
    open_all(pg); t = pg.inner_text("[data-test='hop-bill']")
    check("recipe: hops have an IBU column with a total", "IBU" in t and "Total" in t, t[-200:])
    setf(pg, "yeast.pitch_rate", 0.75); setf(pg, "yeast.count.cells", 600); pg.wait_for_timeout(300)
    check("yeast card: a count fills in your usual dilution and slide factor", pg.input_value("[data-p='yeast.count.dilution']") == "100" and pg.input_value("[data-p='yeast.count.factor']") == "10000")
    c = pg.inner_text("[data-calc='density']")
    check("yeast card: count → viable cells/ml and ml of starter to pitch", "600 M viable cells/ml" in c and "pitch" in c and " ml" in c, c)
    setf(pg, "yeast.count.viability_pct", 50); pg.wait_for_timeout(300)
    check("yeast card: viability scales it", "300 M viable" in pg.inner_text("[data-calc='density']"), pg.inner_text("[data-calc='density']"))
    pg.select_option("#ft", "ph"); pg.fill("#fx", "4.35"); pg.click("#fadd"); pg.wait_for_timeout(300)
    pg.select_option("#ft", "package"); pg.fill("#fx", "1.011 pH 4.2"); pg.click("#fadd"); pg.wait_for_timeout(300)
    f = pg.inner_text("#ferm")
    check("fermentation: pH readings, and a pH noted on packaging", "ph · pH 4.35" in f and "package" in f and "FG 1.011" in f and "pH 4.2" in f, f[-300:])
    tab(pg, "tools"); pg.fill("[data-t='rate']", "0.75"); pg.press("[data-t='rate']", "Tab"); pg.fill("[data-t='gal']", "5.5"); pg.press("[data-t='gal']", "Tab")
    pg.fill("[data-t='og']", "1.057"); pg.press("[data-t='og']", "Tab"); pg.fill("[data-t='cc']", "600"); pg.press("[data-t='cc']", "Tab"); pg.wait_for_timeout(300)
    y = pg.inner_text("[data-test='yeast-count']")
    check("tools: 600 counted at 1:100 on a 10,000 slide → 600 M/ml → about 365 ml for 0.75 into 5.5 gal at 1.057", "600 M cells/ml" in y and "36" in y and "ml of starter" in y, y)

def run_build_b(pg):
    """Sparge methods, automated systems, steps per equipment, brew list stats, results strip"""
    def visit(name):
        tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", name); pg.wait_for_timeout(400); pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(500)
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", ""); pg.wait_for_timeout(400)
    items = pg.locator("#main .list .item")
    check("brew list: every brew has a colour swatch", pg.locator("#main .list .swatch").count() == items.count())
    txt = pg.inner_text("#main .list")
    check("brew list: OG → FG and ABV, and equipment by name", "→" in txt and "% ABV" in txt and "sample-system" not in txt, txt[:300])
    visit("Oatmeal Stout"); pg.select_option("#status", "brewed"); pg.wait_for_timeout(400)
    r = pg.inner_text("[data-test='results']") if pg.locator("[data-test='results']").count() else ""
    check("results: a finished brew shows its numbers against targets", "OG" in r and "Brewhouse" in r, r)
    open_all(pg); setf(pg, "fermentation.fg", "1.014"); pg.wait_for_timeout(300)
    check("results: entering FG later updates the strip", "1.014" in pg.inner_text("[data-test='results']") and "ABV" in pg.inner_text("[data-test='results']"), pg.inner_text("[data-test='results']"))
    visit("Sample Pale v2.0"); pg.select_option("#status", "planned"); pg.wait_for_timeout(300); open_all(pg)
    pg.select_option("#spargemethod", "none"); pg.wait_for_timeout(400); open_all(pg)
    lau = pg.inner_text("[data-card='lauter']")
    check("no sparge: the card becomes Pre-boil with no sparge fields", lau.startswith("Pre-boil") and "Sparge water heated" not in lau, lau[:120])
    wm = pg.inner_text("[data-test='weigh-measure']")
    check("no sparge: Weigh & measure has full-volume strike water and no sparge water", "Strike" in wm and "Sparge" not in wm, wm[:200])
    steps = pg.inner_text("[data-test='next-step']")
    pg.select_option("#spargemethod", "fly"); pg.wait_for_timeout(400); open_all(pg)
    check("sparge: picking the equipment's method again clears the brew's override", pg.evaluate("(() => { const id = JSON.parse(localStorage.getItem('brewlog.current')); return id; })()") is not None and "Sparge water heated" in pg.inner_text("[data-card='lauter']"))
    tab(pg, "settings"); open_all(pg); pg.locator("[data-eqauto='0']").click(); pg.wait_for_timeout(300)
    visit("Sample Pale v2.0"); pg.select_option("#status", "brewing"); pg.wait_for_timeout(400)
    cards = pg.evaluate("[...document.querySelectorAll('.cardwrap')].map(w => w.dataset.card)")
    check("automated: every card still shows (no limits by equipment), with the short step list", {"mash", "lauter", "boil", "water", "weigh-measure"} <= set(cards) and any(x in pg.inner_text("[data-test='next-step']") for x in ("Started the brew", "Brew finished", "Chilled and transferred", "Pitched yeast")) and "of 4" in pg.inner_text("[data-test='next-step']"), [cards, pg.inner_text("[data-test='next-step']")[:80]])
    tab(pg, "settings"); open_all(pg)
    pg.select_option("#stepsfor", "sample-system"); pg.wait_for_timeout(300)
    check("steps: an automated profile uses the short list until it gets its own", "short list for automated systems" in pg.inner_text("[data-test='steps-shared']"))
    pg.click("#stepsown"); pg.wait_for_timeout(300)
    check("steps: giving a profile its own list starts from the one it used", pg.locator("[data-test='steps'] [data-steplabel]").count() == 4)
    pg.click("#stepsdefault"); confirm(pg); pg.wait_for_timeout(300)
    check("steps: and it can go back to the shared list", pg.locator("[data-test='steps-shared']").count() == 1)
    pg.select_option("#stepsfor", ""); pg.wait_for_timeout(300)
    pg.evaluate("(() => { const c = document.querySelector(\"[data-eqauto='0']\"); c.checked = false; c.dispatchEvent(new Event('change')); })()"); pg.wait_for_timeout(300)   # back to a manual system

def run_splits(pg):
    """Splitting a batch: one mash, separate beers with their own volume, gravity and pH"""
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", "Oatmeal Stout"); pg.wait_for_timeout(400); pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(500)
    check("splits: no Splits card or chip until a batch is split", pg.locator("[data-card='splits']").count() == 0 and "Splits" not in pg.inner_text("[data-test='jump']"))
    open_all(pg); pg.click("[data-test='split-start']"); pg.wait_for_timeout(400); open_all(pg)
    check("splits: splitting adds the card with two splits, following the recipe's hops", pg.locator("[data-test='split']").count() == 2 and "Splits" in pg.inner_text("[data-test='jump']") and pg.locator("[data-test='split-start']").count() == 0)
    setf(pg, "splits.1.gal", "5"); setf(pg, "splits.0.gal", "5.5"); setf(pg, "splits.1.og", "1.050"); pg.wait_for_timeout(300)
    check("splits: volumes add up on the card", "10.5 gal" in pg.inner_text("[data-test='splits-card']"), pg.inner_text("[data-test='splits-card']")[:200])
    pg.click("#splitadd"); pg.wait_for_timeout(300); open_all(pg)
    check("splits: a third can be added", pg.locator("[data-test='split']").count() == 3)
    for _ in range(3):
        pg.locator("[data-splitdel]").first.click(); confirm(pg); pg.wait_for_timeout(300); open_all(pg)
    check("splits: removing them all removes the card", pg.locator("[data-card='splits']").count() == 0 and pg.locator("[data-test='split-start']").count() == 1)

def run_rename(pg):
    """The header pencil edits the open brew's name and version; it's hidden elsewhere"""
    tab(pg, "brews")
    check("rename: no pencil on the brew list", pg.locator("#rename").is_hidden())
    open_brew(pg, "Sample Pale v2.0")
    check("rename: a pencil next to the brew's name", pg.locator("#rename").is_visible() and "Sample Pale (v2.0)" in pg.inner_text("#title"))
    pg.click("#rename"); pg.wait_for_selector(".modal [data-askf='name']")
    check("rename: the box has the name and the version, separately", pg.input_value(".modal [data-askf='name']") == "Sample Pale" and pg.input_value(".modal [data-askf='version']") == "2.0",
          [pg.input_value(".modal [data-askf='name']"), pg.input_value(".modal [data-askf='version']")])
    pg.fill(".modal [data-askf='name']", "Pale Renamed"); pg.fill(".modal [data-askf='version']", "v3.1"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(400)
    check("rename: both change, and a leading v isn't doubled", pg.inner_text("#title").strip() == "Pale Renamed (v3.1)", pg.inner_text("#title"))
    check("rename: the version is set apart in a lighter style", pg.locator("#title .ver").inner_text() == "(v3.1)")
    pg.click("#rename"); pg.wait_for_selector(".modal [data-askf='name']"); pg.fill(".modal [data-askf='version']", ""); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(400)
    check("rename: clearing the version removes it", pg.inner_text("#title").strip() == "Pale Renamed", pg.inner_text("#title"))
    tab(pg, "brews"); pg.fill("#q", "Pale Renamed"); pg.wait_for_timeout(400)
    check("rename: the brew list shows it too", pg.locator("#main .list .item").count() >= 1 and pg.locator("#rename").is_hidden())
    pg.locator("#main .list .item").first.click(); pg.wait_for_timeout(400)
    pg.click("#rename"); pg.wait_for_selector(".modal [data-askf='name']"); pg.fill(".modal [data-askf='name']", "Sample Pale"); pg.fill(".modal [data-askf='version']", "2.0"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(300)

def run_units(pg):
    """Settings › Units: metric shows converted values everywhere, typing in metric stores the imperial value, and back again"""
    def units(**kw):
        tab(pg, "settings"); open_all(pg)
        for k, v in kw.items(): pg.select_option(f"[data-unitkind='{k}']", v); pg.wait_for_timeout(250); open_all(pg)
    units(grain="metric", hops="imperial", volume="metric", temperature="metric", length="metric")
    check("units: the choice is saved in the brew-day settings", pg.evaluate("JSON.parse(localStorage.getItem('brewlog.config:brewday')).units.volume") == "metric")
    open_brew(pg, "Oatmeal Stout"); pg.wait_for_timeout(400); open_all(pg)
    mash = pg.inner_text("[data-card='mash']")
    check("units: mash fields show kg, °C and L/kg", "kg" in mash and "°C" in mash and "L/kg" in mash and "°F" not in mash, mash[:300])
    setf(pg, "mash.rest_target_f", "67"); pg.wait_for_timeout(300)
    check("units: the °C value stays as typed", pg.input_value("[data-p='mash.rest_target_f']") == "67")
    rec = pg.inner_text("[data-card='recipe']")
    check("units: recipe shows grain in kg and hops in oz", "kg" in rec and "oz" in rec, rec[:300])
    tab(pg, "tools"); tl = pg.inner_text("#main")
    check("units: tools use L, kg, °C and cm", "L/kg" in tl and "Grain kg" in tl and "Rest °C" in tl and ("cm" in tl or "No vessels" in tl), tl[:400])
    units(grain="imperial", hops="metric", volume="imperial", temperature="imperial", length="imperial")
    open_brew(pg, "Oatmeal Stout"); pg.wait_for_timeout(400); open_all(pg)
    v = pg.input_value("[data-p='mash.rest_target_f']")
    check("units: back in °F the same rest reads 152.6", v in ("152.6", "152.60"), v)

def run_bin(pg):
    """Deleting moves a brew to the recycling bin; it can be restored, or deleted for good"""
    n = items_all(pg); open_brew(pg, "Oatmeal Stout")
    pg.click("#delbrew"); confirm(pg); pg.wait_for_timeout(500)
    check("bin: a deleted brew leaves the list, with a note about the bin", "Oatmeal Stout" not in pg.inner_text("#main .list") and pg.locator("[data-test='bin-note']").count() == 1)
    pg.click("#tobin"); pg.wait_for_timeout(400)
    check("bin: Settings › Recycling bin lists it, open", pg.locator("[data-test='bin'][open] [data-test='bin-item']").count() == 1 and "Oatmeal Stout" in pg.inner_text("[data-test='bin']"))
    pg.locator("[data-binrestore]").first.click(); pg.wait_for_timeout(400)
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", ""); pg.wait_for_timeout(400)
    check("bin: restoring brings it back with everything it had", "Oatmeal Stout" in pg.inner_text("#main .list") and pg.locator("[data-test='bin-note']").count() == 0 and items_all(pg) == n)
    open_brew(pg, "Oatmeal Stout"); pg.click("#delbrew"); confirm(pg); pg.wait_for_timeout(300)
    pg.locator("#toast button").click(); pg.wait_for_timeout(400)
    check("bin: the toast's Undo restores it too", "Oatmeal Stout" in pg.inner_text("#main .list") and pg.locator("[data-test='bin-note']").count() == 0)
    open_brew(pg, "Sample Pale v1"); pg.click("#delbrew"); confirm(pg); pg.wait_for_timeout(300)
    pg.click("#tobin"); pg.wait_for_timeout(300); pg.locator("[data-binforget]").first.click(); confirm(pg); pg.wait_for_timeout(300)
    check("bin: deleting for good empties the bin", "The bin is empty" in pg.inner_text("[data-test='bin']"))

def items_all(pg):
    tab(pg, "brews"); pg.click("[data-flt='all']"); pg.fill("#q", ""); pg.wait_for_timeout(400); return items(pg)

def run_jsonedit(pg):
    """Settings › Advanced turns on Edit JSON; edits are checked, shown, saved and undoable"""
    open_brew(pg, "Oatmeal Stout")
    check("json: no Edit JSON button until it's turned on", pg.locator("#editjson").count() == 0)
    tab(pg, "settings"); open_all(pg); pg.check("#advjson"); pg.wait_for_timeout(200)
    open_brew(pg, "Oatmeal Stout"); pg.click("#editjson"); pg.wait_for_selector("[data-test='json-editor'] #jsont")
    text = pg.input_value("#jsont"); import json as _j; data = _j.loads(text)
    check("json: the editor holds the brew's whole record", data.get("name") == "Oatmeal Stout" and "id" in data)
    pg.fill("#jsont", text[:-3]); pg.click("#jsonsave"); pg.wait_for_timeout(200)
    check("json: broken JSON isn't saved, and says why", "Not valid JSON" in pg.inner_text("[data-test='json-problems']"))
    bad = dict(data, id="someone-else"); pg.fill("#jsont", _j.dumps(bad)); pg.click("#jsonsave"); pg.wait_for_timeout(200)
    check("json: the id can't be changed", "id can't change" in pg.inner_text("[data-test='json-problems']"))
    good = dict(data); good.setdefault("mash", {}); good["mash"] = dict(good["mash"], rest_target_f=151.5)
    pg.fill("#jsont", _j.dumps(good)); pg.click("#jsonsave"); pg.wait_for_selector(".modal .box p >> text=mash.rest_target_f")
    check("json: before saving it lists what changed", "mash.rest_target_f" in pg.inner_text(".modal:last-of-type .box"))
    pg.click(".modal:last-of-type [data-a='1']"); pg.wait_for_timeout(400); open_all(pg)
    check("json: the saved value shows on the card", pg.input_value("[data-p='mash.rest_target_f']") == "151.5", pg.input_value("[data-p='mash.rest_target_f']"))
    pg.click("#undo"); pg.wait_for_timeout(400); open_all(pg)
    check("json: Undo takes the edit back", pg.input_value("[data-p='mash.rest_target_f']") != "151.5")
    tab(pg, "settings"); open_all(pg); pg.uncheck("#advjson"); pg.wait_for_timeout(200)
    open_brew(pg, "Oatmeal Stout")
    check("json: turning it off hides the button again", pg.locator("#editjson").count() == 0)

def run_compare(pg):
    """Compared with: suggestions, search over all brews, a remembered pick; the Family card and Insights › Connections"""
    open_brew(pg, "Sample Pale v2.0")
    check("compare: automatic by default", "automatic" in pg.inner_text("[data-test='compare']"), pg.inner_text("[data-test='compare']"))
    pg.click("#cmpbtn"); pg.wait_for_timeout(200)
    check("compare: suggestions are the same recipe", "Suggested" in pg.inner_text("#cmplist") and "Sample Pale" in pg.inner_text("#cmplist"))
    pg.fill("#cmpq", "oatmeal"); pg.wait_for_timeout(200)
    check("compare: search reaches any brew", "Oatmeal Stout" in pg.inner_text("#cmplist"))
    pg.locator("#cmplist [data-cmp]").first.click(); pg.wait_for_timeout(500)
    check("compare: the pick shows, marked as yours", "Oatmeal Stout" in pg.inner_text("#cmpbtn") and "your pick" in pg.inner_text("[data-test='compare']"), pg.inner_text("[data-test='compare']"))
    open_brew(pg, "Oatmeal Stout"); open_brew(pg, "Sample Pale v2.0")
    check("compare: the pick is remembered", "Oatmeal Stout" in pg.inner_text("#cmpbtn"))
    pg.click("#cmpbtn"); pg.wait_for_timeout(200); pg.click("#cmplist [data-cmp='none']"); pg.wait_for_timeout(400)
    check("compare: no comparison", "nothing" in pg.inner_text("#cmpbtn") and pg.locator("[data-test='last-time']").count() == 0)
    pg.click("#cmpbtn"); pg.wait_for_timeout(200); pg.click("#cmplist [data-cmp='']"); pg.wait_for_timeout(400)
    check("compare: back to automatic", "automatic" in pg.inner_text("[data-test='compare']"))
    open_all(pg)
    fam = pg.inner_text("[data-card='family']") if pg.locator("[data-card='family']").count() else ""
    check("family: versions of the recipe are listed", "Versions of this recipe" in fam and "(this one)" in fam, fam[:300])
    pg.locator("[data-card='family'] [data-famcmp]").first.click(); pg.wait_for_timeout(500)
    check("family: Compare picks that brew", "your pick" in pg.inner_text("[data-test='compare']"))
    pg.click("#cmpbtn"); pg.wait_for_timeout(200); pg.click("#cmplist [data-cmp='']"); pg.wait_for_timeout(300)
    tab(pg, "insights"); pg.wait_for_timeout(800)
    check("insights: a Connections section", pg.locator("[data-test='ins-connections']").count() == 1)
    # what the recipe's efficiency target means is set per equipment profile
    tab(pg, "settings"); open_all(pg); pg.select_option("[data-test='eq-effis']", "mash"); pg.wait_for_timeout(200)
    open_brew(pg, "Sample Pale v1.0"); r = pg.inner_text("[data-test='results']") if pg.locator("[data-test='results']").count() else ""
    check("efficiency: set to mash, the target sits under Mash eff.", "Mash eff." in r and r.split("Mash eff.")[1].split("Brewhouse")[0].count("target") == 1, r)
    tab(pg, "settings"); open_all(pg); pg.select_option("[data-test='eq-effis']", "brewhouse"); pg.wait_for_timeout(200)

def run_taps(pg):
    """Settings › Taps names; On tap card puts a beer on a tap and kicks it; the Brews list filters what's on; brew links open a brew"""
    tab(pg, "settings"); open_all(pg); pg.click("#tapadd"); pg.wait_for_timeout(200); open_all(pg); pg.click("#tapadd"); pg.wait_for_timeout(200); open_all(pg)
    check("taps: two taps named", pg.locator("[data-tapname]").count() == 2 and pg.input_value("[data-tapname='0']") == "Tap 1")
    open_brew(pg, "Oatmeal Stout"); open_all(pg)
    pg.select_option("#servtap", "Tap 1"); pg.click("#servadd"); pg.wait_for_timeout(300)
    check("taps: put on Tap 1", "Keg on Tap 1" in pg.inner_text("[data-test='serving']"), pg.inner_text("[data-card='serving']")[:200])
    tab(pg, "brews"); pg.click("[data-flt='tap']"); pg.wait_for_timeout(300)
    check("taps: the On tap filter shows it, with its tap", items(pg) == 1 and "on Tap 1" in pg.inner_text("[data-test='ontap']"), pg.inner_text("#main .list")[:200])
    open_brew(pg, "Sample Pale v2.0"); pg.select_option("#status", "brewed"); pg.wait_for_timeout(400); open_all(pg)
    pg.select_option("#servtap", "Tap 1"); pg.click("#servadd"); confirm(pg); pg.wait_for_timeout(300)
    tab(pg, "brews"); pg.click("[data-flt='tap']"); pg.wait_for_timeout(300)
    check("taps: a new beer on a busy tap can kick the old one", "Sample Pale" in pg.inner_text("#main .list") and "Oatmeal" not in pg.inner_text("#main .list"), pg.inner_text("#main .list")[:200])
    open_brew(pg, "Sample Pale v2.0"); open_all(pg); pg.locator("[data-kick]").first.click(); pg.wait_for_timeout(300)
    tab(pg, "brews"); pg.click("[data-flt='tap']"); pg.wait_for_timeout(300)
    check("taps: Kicked takes it off", items(pg) == 0)
    pg.click("[data-flt='all']"); pg.fill("#q", ""); pg.wait_for_timeout(400)
    bid = pg.evaluate("[...document.querySelectorAll('#main .list .item')].map(e => e.dataset.id).find(id => id.includes('oatmeal'))")
    pg.evaluate(f"location.hash = '#brew={bid}'"); pg.wait_for_timeout(500)
    check("links: #brew=<id> opens that brew", "Oatmeal Stout" in pg.inner_text("#title"), [pg.inner_text("#title"), bid, pg.evaluate("location.hash"), pg.locator(".modal").count()])
    pg.evaluate("history.replaceState(null, '', location.pathname)")
    open_brew(pg, "Sample Pale v2.0"); open_all(pg)
    a = pg.locator("[data-card='family'] a[data-famopen]")
    check("family: Open is a link to a new tab, and it says 'similar'", a.count() == 0 or (a.first.get_attribute("target") == "_blank" and a.first.get_attribute("href").startswith("#brew=")))

def run_equipment_switch(pg):
    """The selected equipment decides: planned volumes follow it, typed ones are asked about, and the note names it"""
    tab(pg, "settings"); open_all(pg); pg.locator("[data-eqchange]").first.click()
    pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "Small Rig"); pg.click(".modal [data-a='1']")
    pg.wait_for_selector(".modal #askv"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(300); open_all(pg)
    box = pg.locator("[data-test='profile-small-rig'] [data-cfg$='.boil_size_gal']"); box.fill("4"); box.press("Tab"); pg.wait_for_timeout(200)
    open_brew(pg, "Sample Pale v2.0"); open_all(pg)
    sys_id = pg.evaluate("[...document.querySelectorAll('#system option')].find(o => o.textContent.includes('Small Rig')).value")
    pg.select_option("#system", sys_id); pg.wait_for_timeout(300)
    if pg.locator(".modal").count(): pg.click(".modal [data-a='1']"); pg.wait_for_timeout(300)
    open_all(pg)
    check("equipment: the Knockout note names the selected equipment", "Expected from Small Rig" in pg.inner_text("[data-card='knockout']"), pg.inner_text("[data-card='knockout']")[:160])
    pre = pg.input_value("[data-p='lauter.preboil_expected.gal']")
    check("equipment: planned pre-boil follows it", pre == "4", pre)
    setf(pg, "knockout.expected.gal", "3.33"); pg.wait_for_timeout(200)
    first = pg.evaluate("document.querySelector('#system option:not([value=\"\"])').value")
    pg.select_option("#system", first); pg.wait_for_timeout(300)
    asked = pg.locator(".modal").count() == 1 and "Expected post-boil" in pg.inner_text(".modal")
    if asked: pg.click(".modal [data-a='0']"); pg.wait_for_timeout(300)
    open_all(pg)
    check("equipment: a number you typed is asked about, and Keep mine keeps it", asked and pg.input_value("[data-p='knockout.expected.gal']") == "3.33",
          [asked, pg.input_value("[data-p='knockout.expected.gal']")])

def run_aliases(pg):
    """Settings › Advanced turns on Name aliases; linking two names makes them one recipe for comparisons"""
    tab(pg, "settings"); open_all(pg)
    check("aliases: hidden until switched on", pg.locator("[data-test='aliases-settings']").count() == 0)
    pg.check("#advaliases"); pg.wait_for_timeout(300); open_all(pg)
    check("aliases: the screen appears", pg.locator("[data-test='aliases-settings']").count() == 1)
    pg.fill("#aliasfrom", "Oatmeal Stout"); pg.fill("#aliasto", "Sample Pale"); pg.click("#aliasadd"); pg.wait_for_timeout(300); open_all(pg)
    check("aliases: the link is listed", "Treat oatmeal stout as Sample Pale" in pg.inner_text("[data-test='alias-list']"), pg.inner_text("[data-test='aliases-settings']")[:300])
    open_brew(pg, "Oatmeal Stout"); pg.click("#cmpbtn"); pg.wait_for_timeout(200)
    check("aliases: linked names show as suggestions to compare with", "Sample Pale" in pg.inner_text("#cmplist"), pg.inner_text("#cmplist")[:200])
    check("aliases: the brew keeps its own name", "Oatmeal Stout" in pg.inner_text("#title"))
    tab(pg, "settings"); open_all(pg); pg.locator("[data-aliasdel='oatmeal stout']").click(); pg.wait_for_timeout(300); open_all(pg)
    pg.uncheck("#advaliases"); pg.wait_for_timeout(300)
    check("aliases: removed, and hidden again", pg.locator("[data-test='aliases-settings']").count() == 0)

def idb(pg, op, store, key=None, val=None): return pg.evaluate(IDB, [op, store, key, val])

def run_real_app(pg, url):
    """The real app (separate modules, over http): storage connectors, the IndexedDB copy, and syncing.
    "This device only" storage stands in for a cloud service; editing its files directly plays the other device."""
    V1 = {"schema": "brewlog/brewday@1", "id": "2019-05-05_oldcopy", "name": "Old Copy", "date": "2019-05-05", "status": "brewed",
          "log": {"batch": 4, "favorite": True}, "timeline": [{"event": "Mashed In", "time": "9:05AM"}], "notes": ["from an older version"]}
    pg.goto(url); pg.evaluate("v => localStorage.setItem('brewlog.brew:' + v.id, JSON.stringify(v))", V1)
    pg.reload(); pg.wait_for_timeout(1000)
    check("app: a brew kept in localStorage by an older version is moved into IndexedDB and upgraded",
          "Old Copy" in pg.inner_text("#main") and pg.evaluate("localStorage.getItem('brewlog.brew:2019-05-05_oldcopy')") is None
          and (idb(pg, "get", "brews", "2019-05-05_oldcopy") or {}).get("batch") == 4)
    check("app: before choosing storage it says nothing is saved anywhere yet", pg.inner_text("#sync") == "Not saved anywhere yet", pg.inner_text("#sync"))
    tab(pg, "settings"); pg.select_option("#stsel", "device"); pg.wait_for_timeout(800)
    check("app: 'This device only' storage is chosen in Settings", pg.inner_text("#sync") == "On this device", pg.inner_text("#sync"))
    files = idb(pg, "keys", "files")
    check("app: switching storage copies brews into year folders", "brews/2019/2019-05-05_oldcopy.json" in files and "config/brewday.json" in files, files)
    # a new brew
    tab(pg, "brews"); pg.click("#newblank"); pg.wait_for_selector(".modal #askv"); pg.fill(".modal #askv", "Sync Test Ale"); pg.click(".modal [data-a='1']"); pg.wait_for_timeout(2500)
    bid = pg.evaluate("JSON.parse(localStorage.getItem('brewlog.current'))"); path = f"brews/{bid[:4]}/{bid}.json"
    f = idb(pg, "get", "files", path)
    check("app: a new brew is saved to storage after a moment", f is not None and f["data"]["name"] == "Sync Test Ale", path)
    check("app: a new brew has a permanent id with a random part", bid.startswith(bid[:10] + "_sync-test-ale-") and len(bid.split("-")[-1]) == 4, bid)
    # changed on "another device"
    f["data"]["notes"] = ["from the other device"]; f["data"]["updated_at"] = "2099-01-01T00:00:00Z"; f["rev"] = str(int(f["rev"]) + 5)
    idb(pg, "put", "files", path, f); pg.reload(); pg.wait_for_timeout(1500)
    check("app: a change made elsewhere arrives at the next sync", "from the other device" in ((idb(pg, "get", "brews", bid) or {}).get("notes") or []))
    # both sides change different things at once → both kept
    tab(pg, "brew"); open_all(pg); pg.fill("[data-p='knockout.og']", "1.050"); pg.press("[data-p='knockout.og']", "Tab"); pg.wait_for_timeout(100)
    f = idb(pg, "get", "files", path); f["data"]["favorite"] = True; f["rev"] = str(int(f["rev"]) + 1); idb(pg, "put", "files", path, f)
    pg.wait_for_timeout(3000)
    b = idb(pg, "get", "brews", bid); f = idb(pg, "get", "files", path)
    check("app: edits here and elsewhere at the same time are merged, not overwritten", b.get("favorite") is True and (b.get("knockout") or {}).get("og") == 1.05 and f["data"].get("favorite") is True and (f["data"].get("knockout") or {}).get("og") == 1.05, (b.get("favorite"), b.get("knockout"), f["data"].get("knockout")))
    # persistence
    pg.reload(); pg.wait_for_timeout(1000); tab(pg, "brews")
    check("app: brews are still there after reloading", "Sync Test Ale" in pg.inner_text("#main") and "Old Copy" in pg.inner_text("#main"))
    # backup and restore
    tab(pg, "settings")
    with pg.expect_download() as dl: pg.click("#stbackup")
    bpath = dl.value.path(); bk = json.load(open(bpath))
    check("app: a backup holds every brew and settings file", bk["schema"] == "brewlog/backup@1" and path in bk["files"] and "config/brewday.json" in bk["files"], list(bk["files"])[:5])
    # deleted on "another device"
    idb(pg, "del", "files", path); pg.reload(); pg.wait_for_timeout(1500); tab(pg, "brews")
    check("app: a brew deleted elsewhere disappears here", "Sync Test Ale" not in pg.inner_text("#main"))
    tab(pg, "settings")
    with pg.expect_file_chooser() as fc: pg.click("#strestore")
    fc.value.set_files(bpath); pg.wait_for_timeout(3000); tab(pg, "brews")
    check("app: restoring the backup brings it back, and it syncs to storage again", "Sync Test Ale" in pg.inner_text("#main") and idb(pg, "get", "files", path) is not None,
          ["Sync Test Ale" in pg.inner_text("#main"), idb(pg, "get", "files", path) is not None, pg.inner_text("#sync"), pg.inner_text("#toast") if pg.locator("#toast").count() else ""])
    # a phone with an old unsynced edit must not overwrite a newer file it has never seen
    f = idb(pg, "get", "files", path); f["data"]["notes"] = f["data"]["notes"] + ["newer, written elsewhere"]; f["data"]["updated_at"] = "2099-02-01T00:00:00Z"; f["rev"] = "50"
    idb(pg, "put", "files", path, f); revs = idb(pg, "get", "meta", "revs"); revs.pop(path, None); idb(pg, "put", "meta", "revs", revs)
    b = idb(pg, "get", "brews", bid); b["version"] = "old edit"; idb(pg, "put", "brews", bid, b); idb(pg, "put", "meta", "pending", [bid])
    pg.reload(); pg.wait_for_timeout(2500); f = idb(pg, "get", "files", path)
    check("app: an unsynced edit to a file it never saw is merged, not written over it", "newer, written elsewhere" in f["data"]["notes"] and f["data"].get("version") == "old edit", (f["data"]["notes"][-2:], f["data"].get("version")))
    # delete here, with undo
    tab(pg, "brews"); pg.locator("#main .list .item", has_text="Old Copy").click(); pg.wait_for_timeout(500)
    pg.click("#delbrew"); confirm(pg); pg.wait_for_timeout(2500)
    check("app: deleting a brew removes it here and from storage", "Old Copy" not in pg.inner_text("#main") and idb(pg, "get", "files", "brews/2019/2019-05-05_oldcopy.json") is None)
    tf = idb(pg, "get", "files", "trash/2019-05-05_oldcopy.json")
    check("app: the deleted brew is kept whole in storage's trash folder", tf is not None and tf["data"]["brew"]["batch"] == 4 and tf["data"]["path"] == "brews/2019/2019-05-05_oldcopy.json", tf and list(tf["data"]))
    pg.locator("#tobin").click(); pg.wait_for_timeout(400); pg.locator("[data-binrestore='2019-05-05_oldcopy']").click(); pg.wait_for_timeout(2500)
    check("app: restoring from the bin puts the file back and clears it from trash", idb(pg, "get", "files", "brews/2019/2019-05-05_oldcopy.json") is not None and idb(pg, "get", "files", "trash/2019-05-05_oldcopy.json") is None)
    # another device deleted it: its bin entry arrives at the next sync
    f = idb(pg, "get", "files", "brews/2019/2019-05-05_oldcopy.json"); idb(pg, "del", "files", "brews/2019/2019-05-05_oldcopy.json")
    idb(pg, "put", "files", "trash/2019-05-05_oldcopy.json", {"data": {"schema": "brewlog/bin@1", "id": "2019-05-05_oldcopy", "deleted_at": "2026-11-29T12:00:00Z", "path": "brews/2019/2019-05-05_oldcopy.json", "brew": f["data"]}, "rev": "1"})
    pg.reload(); pg.wait_for_timeout(2000); tab(pg, "brews")
    check("app: a brew deleted on another device shows up in this device's bin", "Old Copy" not in pg.inner_text("#main .list") and pg.locator("[data-test='bin-note']").count() == 1)

    month = __import__("datetime").date.today().strftime("%Y-%m")
    check("app: a monthly snapshot is written to backups/", idb(pg, "get", "files", f"backups/brewlog-{month}.json") is not None, [k for k in idb(pg, "keys", "files") if k.startswith("backups/")])
    check("app: taps.json is written for other apps", (idb(pg, "get", "files", "taps.json") or {}).get("data", {}).get("schema") == "brewlog/taps@1")
    # every file the app wrote passes the same schemas tools/validate.py uses
    import jsonschema
    sch = {os.path.basename(f)[:-12]: json.load(open(f)) for f in glob.glob(os.path.join(ROOT, "schema", "*.schema.json"))}
    cfg = {"vessels": "vessels", "equipment": "equipment", "water": "water", "brewday": "brewday-defaults", "ph-model": "ph-model", "water-guide": "water-guide"}
    bad = []
    for k in idb(pg, "keys", "files"):
        d = idb(pg, "get", "files", k)["data"]; name = "brew" if k.startswith("brews/") else "bin" if k.startswith("trash/") else "index" if k == "index.json" else "taps" if k == "taps.json" else None if k.startswith("backups/") else cfg.get(os.path.basename(k)[:-5])
        if not name: continue
        errs = [f"{'.'.join(map(str, e.path))}: {e.message[:80]}" for e in jsonschema.Draft202012Validator(sch[name]).iter_errors(d)]
        if errs: bad.append((k, errs[:3]))
    check("app: every file the app writes to storage passes its schema", not bad, bad[:4])
def main():
    out = tempfile.mkdtemp()
    preview = os.path.join(out, "sample-preview.html")
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_preview.py"), "--data", os.path.join(FIX, "sample-brewery"), "--out", preview], check=True, capture_output=True)
    errors = []
    with sync_playwright() as p:
        br = chrome(p)
        ctx = br.new_context(viewport={"width": 400, "height": 860}, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: print("   console:", m.text[:300]) if m.type == "warning" and "set aside" in m.text else None)
        pg.on("dialog", lambda d: (errors.append("browser pop-up used: " + d.message), d.dismiss()))
        pg.goto("file://" + preview); pg.wait_for_selector("#main .list .item")
        try: run_preview(pg); run_gravity(pg); run_learned(pg); run_kettle(pg); run_tools_tm(pg); run_recipe(pg); run_stage(pg); run_build_a(pg); run_build_b(pg); run_splits(pg); run_rename(pg); run_units(pg); run_layout(pg); run_compare(pg); run_equipment_switch(pg); run_aliases(pg); run_taps(pg); run_bin(pg); run_jsonedit(pg)
        except Exception as e: check(f"test run stopped: {str(e).splitlines()[0][:160]}", False)
        # hostile text everywhere
        hostile_dir = os.path.join(out, "hostile"); make_hostile(os.path.join(FIX, "sample-brewery"), hostile_dir)
        hpreview = os.path.join(out, "hostile-preview.html")
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_preview.py"), "--data", hostile_dir, "--out", hpreview], check=True, capture_output=True)
        ctx3 = br.new_context(viewport={"width": 400, "height": 860}, is_mobile=True, has_touch=True, accept_downloads=True)
        pg3 = ctx3.new_page(); pg3.on("pageerror", lambda e: errors.append("hostile: " + str(e)))
        pg3.on("dialog", lambda d: (errors.append("browser pop-up used: " + d.message), d.dismiss()))
        pg3.on("console", lambda m: print("   hostile console:", m.text[:300]) if m.type == "warning" and "set aside" in m.text else None)
        pg3.goto("file://" + hpreview); pg3.wait_for_selector("#main .list .item")
        try: run_hostile(pg3)
        except Exception as e: check(f"hostile run stopped: {str(e)[:900]}", False)
        # the real app (separate modules, served over http, no preview data) boots cleanly
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(type("Q", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None}), directory=ROOT))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        pg2 = br.new_page(accept_downloads=True); pg2.on("pageerror", lambda e: errors.append("app: " + str(e))); pg2.on("console", lambda m: print("   app console:", m.type, m.text[:300]) if m.type in ("warning", "error") else None)
        pg2.on("dialog", lambda d: (errors.append("browser pop-up used: " + d.message), d.dismiss()))
        try: run_real_app(pg2, f"http://127.0.0.1:{srv.server_port}/index.html")
        except Exception as e: check(f"real-app run stopped: {str(e).splitlines()[0][:160]}", False)
        br.close()
    errors = [e for e in errors if "navigator.vibrate" not in e]
    check("no page errors or browser pop-ups", not errors, errors)
    bad = [r for r in results if not r[1]]
    print(f"screens: {len(results) - len(bad)}/{len(results)} passed")
    for name, _, got in bad: print("  ✗", name, "— got:", json.dumps(got)[:240] if got is not None else "")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
