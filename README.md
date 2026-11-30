# BrewLog

A brew-day log for phone and laptop. Plain HTML + JavaScript modules: no build step, no server.
Hosted on GitHub Pages; your data lives in storage you choose (a Dropbox app folder, or this device only): `brews/<year>/`, `config/`, `index.json`.
**Nothing personal belongs in this repository**: vessels, water, equipment, defaults and name aliases are config files in your storage.
See [SECURITY.md](SECURITY.md) for how the app protects your data and itself.

## Layout

```
index.html, styles.css         page shell and styles
sw.js, manifest.webmanifest    offline support and "Add to Home screen"
src/
  main.js                      start-up (preview data, storage sign-in return, first sync)
  html.js                      html`` tagged template: escapes every value unless wrapped in raw()
  nav.js                       tab switching
  state.js                     shared state: open brew, previous brew, undo history
  env.js, util.js, ui.js       constants, small helpers, dialogs and toasts
  core/                        pure brewing logic, no screen or storage code → unit-tested
    brewmath.js                gravity, strike temp, efficiency, yeast cells, ABV
    water.js                   salts → ions, residual alkalinity, mash pH model
    volumes.js                 vessel ruler math, expected volumes from equipment
    beerxml.js                 BeerXML import
    timeline.js                timeline event details (recorded values only)
    history.js                 brewing-history statistics, computed from the brew files
    derive.js                  numbers worked out from recorded values (efficiency, ABV, strike…), never saved
    migrate.js                 brings older brew and settings files up to the current format on load
    calibration.js             pH model calibration from measured mashes
    insights.js                metrics across brew days (Insights tab)
    additions.js               boil additions: parse, keep in boil order
    waterguide.js              ion ranges, SO₄:Cl bands, style targets (defaults for config/water-guide.json)
    merge.js                   three-way merge used when two devices change the same brew
    brewplan.js                weigh & measure list, "last time" comparison with calculated tweaks, brew-day countdown
    syncplan.js                decides which files a sync needs to read
    gravity.js                 gravity units per field, Brix/°P → SG, refractometer correction and calibration
    learned.js                 equipment numbers learned per profile (boil-off, kettle loss, thermal mass, efficiency)
    kettle.js                  top-off and end-of-boil math for brew day
    recipe.js                  grain-bill shares, yeast lines, pitched-vs-recipe yeast
    ibu.js                     each hop's IBUs (Rager/Tinseth), scaled to the recipe's total
    yeastcount.js              hemocytometer counts → cells/ml and ml of starter
    stage.js                   brew page card order and which cards open, by stage
    process.js                 sparge method (fly/batch/none), automated systems, brew-day steps per equipment
    results.js                 a finished brew's numbers against its targets
    indexentry.js              one index line per brew (shared with tools/build_index.mjs)
    schemacheck.js             checks a file against its schema before the app uses it
    schemas.js                 GENERATED from schema/ by tools/gen_schemas.py — don't edit
  data/
    localdb.js                 IndexedDB: the copy on this device
    store.js                   brews in memory + on device, sync, merge, files set aside
    config.js                  settings files
    backup.js                  back up to / restore from one file
    dropbox.js                 Dropbox sign-in (PKCE) and HTTP calls
    connectors/                one file per storage service (registry.js holds the contract)
  brew.js                      new brew from recipe, recalculation, previous brew, pH calibration
  editing.js                   form fields, undo/redo, confirm-before-remove
  views/                       screen shells: brews.js, brew.js, tools.js, insights.js, settings.js
  features/                    everything shown inside those screens, one file per card or section
    registry.js                extend(slot, item) / extensions(slot)
    index.js                   imports every feature (the one list to edit when adding one)
    brew/  settings/  insights/
schema/                        JSON Schemas for every data file
tools/
  build_preview.py             single-file preview with a data folder baked in
  build_index.mjs              rebuilds index.json from the brew files
  gen_schemas.py               regenerates src/core/schemas.js after a schema change
  validate.py                  checks a data folder against the schemas and against itself
tests/
  run_all.py                   ← run this after every change
  unit.html / unit.js          math & parsing tests (open unit.html in any browser)
  smoke.py                     screen tests: sample brewery, hostile text in every field, the real app over HTTP
  check_modules.py             the import/export/naming rules the preview bundler needs
  check_bundle.py              builds the one-file preview and checks its script parses
  fixtures/                    made-up sample brewery + BeerXML used by tests and demos
```

## Checking a change

```
python3 tests/run_all.py                    # code checks, unit tests, sample data, screen tests (~20 s)
python3 tests/run_all.py --data <folder>    # also validate a real data folder
```
Needs Python 3 with `playwright` and `jsonschema`, plus Chrome or Chromium. Code checks run when Node + eslint are installed.
The unit tests also run on their own: open `tests/unit.html` from any web server (e.g. your GitHub Pages address + `/tests/unit.html`).

## Previews

```
python3 tools/build_preview.py --data tests/fixtures/sample-brewery --out demo.html   # shareable demo
python3 tools/build_preview.py --data <your data folder> --out my-preview.html         # private: contains your data
```
A preview is one file you double-click. It never talks to Dropbox and keeps edits in that browser.

## Code conventions (the preview bundler relies on these)

- Import with `import { a, b } from "./file.js";` only; export with `export` on top-level declarations.
- Top-level names are unique across all modules.
- `core/` stays pure: no `document`, no storage, no `Config` — settings are passed in as arguments.
- Anything shared between screens lives on `S` in `state.js`.
- Text from data files is always escaped before it goes into HTML: `esc()`, or the `html` template in `src/html.js`.
  `tests/smoke.py` puts HTML into every field of every file and fails if any of it becomes a real element.
- No inline `<script>`, `onclick=` or `eval`: the Content-Security-Policy in `index.html` blocks them.

## Adding a feature

Screens are shells; what appears in them comes from `src/features/`. A feature is one file that calls `extend()`:

```js
import { extend } from "../registry.js";
extend("brew.card", { id: "hydrometer", order: 85,
  render: ctx => `<details class="card"><summary>Hydrometer</summary>…</details>`,
  bind: ctx => { /* wire up inputs */ } });
```
then one `import "./brew/hydrometer.js";` line in `src/features/index.js`. Slots (`order`: lower comes first):

| slot | what it adds | shape |
|---|---|---|
| `brew.card` | a card on the brew page | `{ id, stage, chip, render(ctx) → html, bind(ctx) }` |
| `brew.header` | lines under the top card | `{ id, render(ctx) → html }` |
| `brew.action` | a button in the top card | `{ id, label, run(brew) }` |
| `brew.refresh` | after every edit | `{ id, run(ctx) }` |
| `brew.opened` | after the brew page is drawn | `{ id, run(ctx) }` |
| `settings.section` | a card in Settings | `{ id, render() → html, bind(root, redraw) }` |
| `insights.section` | a section in Insights | `{ id, title, render(brews, ctx) → html, bind?(root, ctx), open? }` |

A brew card's `stage` is `"plan"`, `"day"` or `"after"`: the page puts the plan first for planned brews, the timeline and the next step's
card first while brewing (`src/core/stage.js` maps each step type to its card), and results first for finished brews, and opens cards to match.
`chip` is its short name in the row of jump buttons. Brew `ctx` is `{ b, prev, cal, phOn, open }`; the full contract is at the top of `src/features/registry.js`.
**Look and feel:** use the shared pieces rather than one-off styles: `card`, `grid` + `f` fields, `row` + `u` for a box with its unit,
`btn`/`sm`/`pri` buttons, `note`, `mt` for spacing, and `icon("name")` from `src/icons.js` beside a card's title (always with words).
Corners, text sizes and colours come from the variables at the top of `styles.css`. The screen tests review every screen in both colour schemes
at phone and laptop width for text contrast, units wrapping below their box, things sticking out of cards and words breaking mid-word.

A feature that fails is shown as an error in its own card; the rest of the screen still works.
If it stores something new in a brew, add the field to `schema/brew.schema.json`, run `python3 tools/gen_schemas.py`,
and (for a renamed or moved field) add an upgrade step in `src/core/migrate.js`.

## Releasing

Run `python3 tests/run_all.py`, upload the changed files to the GitHub repo, then bump `CACHE` in `sw.js` so phones drop the old copy.

## Syncing between devices

Each brew remembers the version it last agreed on with Dropbox. If two devices change the same brew, BrewLog
merges them: changes to different fields are all kept, list additions from both sides are kept, and it only asks
("Keep this device's / Keep Dropbox's") when the same value was changed differently on both. Settings files work the same way.
Insights keeps a lighter copy of each brew (without the original note text) on the device so it loads quickly.

## Data format

- **One file per brew:** `brews/<year>/<id>.json` (`brews/undated/` when there's no date), described by `schema/brew.schema.json`
  (`brewlog/brew@2`). The `id` inside the file is permanent; the file name is only a readable label.
- **Brews hold what you recorded.** Efficiency, ABV, strike temperature, predicted pH and similar are worked out when shown
  (`src/core/derive.js`) and never saved, so a better formula improves every past brew automatically.
- **Batch numbers** are given when a brew is first marked brewed. Favorites and batch numbers live only in the brew files.
- **Volumes:** `knockout.gal` is the volume at the OG reading (end of the boil); `knockout.fermenter_gal` (optional) is what went into the fermenter.
- **Gravity** is stored as SG. A reading taken in Brix or °Plato is also kept as read in `readings`, keyed by the field it fills,
  so a later refractometer calibration can recalculate it (Settings › Gravity readings).
- **Equipment profiles** (`config/equipment.json`) can choose learned numbers per value (`use_learned`) and, after an equipment change,
  keep learning the unchanged parts from the profile they replaced (`inherits`). Learned numbers are worked out from the brews, never saved.
- **Timeline steps** have a fixed `type` (mash in, boil start, …) that the app relies on, and a `label` you choose (Settings › Brew-day steps).
- **`index.json` is a cache** of the brew files for fast lists. `node tools/build_index.mjs <folder>` rebuilds it.
- **Older files keep working:** every file read passes through `upgradeBrew()` (`src/core/migrate.js`). A format change adds one
  upgrade step there, plus a test in `tests/unit.js`.
- **The app checks every file it reads** against the same schemas (`src/core/schemacheck.js`). A file that doesn't fit is set
  aside, untouched, and listed in Settings › Storage; it is never shown or overwritten. A settings file that doesn't fit falls back to the defaults.
- **Recycling bin:** a deleted brew moves to `trash/<id>.json` (`brewlog/bin@1`: the whole brew, where it lived, when it was deleted) until it's restored or deleted for good.
- **Serving:** `serving` on a brew lists its kegs and bottlings (`kind`, `tap`, `split`, `on`, `kicked`); taps are named in `config/brewday.json › taps`.
- `python3 tools/validate.py --data <folder>` checks every file against its schema and the files against each other.

### taps.json: what's on tap, for other apps

BrewLog writes `taps.json` to the top of your storage folder whenever what's on tap changes (it's built from the brews' `serving`,
so it's a read-only view: edit the brews, not this file). A kegerator display or any other app can read it. Format
(`schema/taps.schema.json`, `brewlog/taps@1`):

```json
{ "schema": "brewlog/taps@1", "updated": "2026-11-30",
  "taps": [
    { "tap": "Tap 1", "beer": { "brew_id": "2026-09-12_porter-a1b2", "name": "Porter", "version": "2.0", "batch": 42,
        "split": null, "style": "Robust Porter", "kind": "keg", "brewed": "2026-09-12", "on_tap": "2026-10-03", "days_on": 58,
        "og": 1.062, "fg": 1.015, "abv": 6.2, "ibu": 35, "srm": 34, "color": "#2b0a04", "note": null } },
    { "tap": "Tap 2", "beer": null } ] }
```

Every tap named in Settings › Taps is listed in your order (`beer: null` when empty), followed by anything pouring without a named tap.
`days_on` is as of `updated`; a display that runs for days can work it out from `on_tap`. New fields may be added; existing ones keep their meaning.

## Storage and sync

- **Connectors** (`src/data/connectors/`) are the only code that talks to a storage service. Each implements
  `list / read / stat / write / remove` plus sign-in (the contract is at the top of `registry.js`). Dropbox and
  "This device only" ship today; OneDrive or Google Drive would be one new file and one `registerConnector()` line in `main.js`.
- **The copy on the device** is in IndexedDB (`src/data/localdb.js`) and held in memory while the app runs, so lists and Insights are instant and work offline.
- **Syncing** (`src/data/store.js`, planned by the pure `src/core/syncplan.js`): one listing of `brews/` says what changed;
  only those files are read. Writes are conditional on the version last seen, a file the device has never seen is checked
  before writing, and differences are merged three-way (`src/core/merge.js`), asking only when the same value changed on both sides.
  Deletes sync too. `index.json` is written as a cache for other tools; the app rebuilds its own index from the brew files.
- **Backups**: Settings › Storage › Back up to a file writes every brew and settings file into one JSON file; Restore merges one back in.
- **Monthly snapshots**: after the first sync each month, the same backup goes to `backups/brewlog-YYYY-MM.json`; the newest 12 are kept
  (Settings › Storage; 0 turns it off). Restore one with Settings › Storage › Restore or import.
