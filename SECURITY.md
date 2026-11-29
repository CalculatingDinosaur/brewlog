# Security

BrewLog is a static web app: no server of its own and no accounts of its own. Your brews live in storage you choose
(a Dropbox app folder, or this device only) and on the device itself. The aim is ordinary good practice, not a bank vault:
no way for a file, a link or another site to run code in the app, read your data, or damage it.

## What the app protects against, and how

**Text in your files becoming code (cross-site scripting).** Brews can come from BeerXML files, backups and other devices,
so their text is never trusted.
- Every value from a file goes into the page escaped (`esc()` in `src/util.js`, or the `html` template in `src/html.js`).
- A **Content-Security-Policy** in `index.html` allows scripts only from the app's own address: no inline scripts, no
  `onclick=` attributes, no `eval`, no plugins, no forms posting elsewhere. Network calls may go only to the app itself and Dropbox's API.
  The one-file preview pins its two inline scripts by hash and allows no network calls at all.
- `tests/smoke.py` puts HTML into every text field of every brew and settings file, renders every screen, the print sheet
  and the summary, and fails if any of it becomes a real element.

**Malformed or tampered files.** Every brew and settings file is checked against its JSON Schema (`schema/`, the same
rules `tools/validate.py` uses) each time it is read from storage, a backup or an import. A file that doesn't fit is set aside
untouched and listed in Settings › Storage. It is never shown or synced over. A settings file that doesn't fit falls back to the defaults.
- Keys like `__proto__` are refused by the checks, and the merge and field-path code skips them, so a crafted file can't change how objects behave.
- Files over 5 MB from storage, and picked files over 50 MB, are refused.
- Style matching in the water guide uses plain words, not patterns, so a settings file can't hang the app with a slow pattern.
- The app never runs code or loads anything named inside a data file.

**Storage sign-in.** Dropbox uses OAuth with PKCE, so no app secret exists in the code or anywhere else. The app key in
`src/env.js` is public by design. The app asks only for its own app folder, not your whole Dropbox.
- A random `state` value is checked when Dropbox sends you back, so a sign-in link started somewhere else can't attach a different account.
- Tokens are kept in this browser's storage for this site only. "Sign out" in Settings removes them.
- `<meta name="referrer" content="no-referrer">` keeps the page address (which briefly holds the sign-in code) out of any request headers.

**Losing data.** Writes are conditional on the version last seen, a file the device has never seen is checked before it is
written, and changes from two devices are merged rather than overwritten. Deleting has Undo, and Settings › Storage can back up everything to one file.

**Offline copy.** The service worker caches only complete answers from the app's own address, never another site's or an error page.

## What it does not protect against

- Someone with your unlocked phone or computer, or your Dropbox account, can read your brews. They aren't encrypted at rest beyond what the device and Dropbox provide.
- A browser extension you install can read any page, including this one.
- Brew data is not secret, so it isn't treated like a password. The design keeps it intact and keeps it from turning into code.

## The public repository

Nothing personal belongs here: no names, places, water reports, equipment measurements, beer names or real brew files.
Those live in your storage's `config/` and `brews/` folders. Previews built from real data (`tools/build_preview.py --data <your folder>`)
contain that data and must not be committed. The test fixtures are a made-up brewery.

## Reporting a problem

Open an issue without exploit details, and ask for a private contact.

## Checklist for changes

- Escape every value from data with `esc()` or the `html` template. Never use `innerHTML` with unescaped text.
- No inline scripts or `on…=` attributes; bind events in JavaScript.
- New field in a brew or settings file: add it to `schema/`, then run `python3 tools/gen_schemas.py`.
- New storage service: talk to its API only from a connector in `src/data/connectors/`, and add its API address to `connect-src` in the policy.
- `python3 tests/run_all.py` passes, including the hostile-text test.
