#!/usr/bin/env python3
"""Build a single-file preview of BrewLog with a data folder baked in.

    python3 tools/build_preview.py --data <folder> --out preview.html

<folder> has the same layout as your storage folder: index.json, brews/<year>/, config/.
Use tests/fixtures/sample-brewery for a shareable demo, or your own data for a private preview.
The preview runs from a double-click (no server), keeps edits in that browser only, and never talks to Dropbox.

How bundling works: modules in src/ only use `import { a, b } from "./x.js"` (or `import "./feature.js";`) and `export` on top-level
declarations, and every top-level name is unique across modules. So the bundle is the modules in
dependency order with import lines removed and `export ` dropped, inside one function scope.
"""
import argparse, base64, glob, hashlib, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMPORT = re.compile(r'^import\s*\{([^}]*)\}\s*from\s*"([^"]+)";\s*$', re.M)
SIDE = re.compile(r'^import\s*"([^"]+)";\s*$', re.M)      # a feature module imported for what it registers

def module_order(entry):
    order, seen = [], set()
    def visit(path):
        if path in seen: return
        seen.add(path)
        src = open(path, encoding="utf-8").read()
        for rel in [r for _, r in IMPORT.findall(src)] + SIDE.findall(src):
            visit(os.path.normpath(os.path.join(os.path.dirname(path), rel)))
        order.append(path)
    visit(entry); return order

def bundle():
    parts = []
    for path in module_order(os.path.join(ROOT, "src", "main.js")):
        code = SIDE.sub("", IMPORT.sub("", open(path, encoding="utf-8").read()))
        if re.search(r"^\s*import\s", code, re.M): sys.exit(f"{path}: unsupported import form")
        code = re.sub(r"^export\s+", "", code, flags=re.M)
        parts.append(f"/* ---- {os.path.relpath(path, ROOT)} ---- */\n{code}")
    return "(async () => {\n\"use strict\";\n" + "\n".join(parts) + "\n})();"

def load_data(folder):
    seed = {"index": json.load(open(os.path.join(folder, "index.json"))), "brews": {}, "config": {}}
    for f in glob.glob(os.path.join(folder, "brews", "**", "*.json"), recursive=True):
        b = json.load(open(f)); seed["brews"][b["id"]] = b
    for f in glob.glob(os.path.join(folder, "config", "*.json")):
        seed["config"][os.path.basename(f)[:-5]] = json.load(open(f))
    return seed

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--title", default="BrewLog preview")
    a = ap.parse_args()
    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    css = open(os.path.join(ROOT, "styles.css"), encoding="utf-8").read()
    seed = json.dumps(load_data(a.data), separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "").replace('<link rel="icon" href="icon.svg" type="image/svg+xml">\n', "")
    html = html.replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{css}\n</style>")
    html = html.replace("<title>BrewLog</title>", f"<title>{a.title}</title>")
    js = bundle().replace("</script", "<\\/script")
    boot, code = f"window.BREWLOG_PREVIEW = true; window.BREWLOG_SEED = {seed};", f"\n{js}\n"
    html = html.replace('<script type="module" src="src/main.js"></script>', f'<script>{boot}</script>\n<script>{code}</script>')
    # the page's Content-Security-Policy allows exactly these two inline scripts (by hash) and nothing else
    sha = lambda t: "'sha256-" + base64.b64encode(hashlib.sha256(t.encode("utf-8")).digest()).decode() + "'"
    html = re.sub(r"script-src 'self'", f"script-src {sha(boot)} {sha(code)}", html, count=1)
    html = re.sub(r"connect-src [^;]*;", "connect-src 'none';", html, count=1)   # the preview never talks to storage
    open(a.out, "w", encoding="utf-8").write(html)
    print(f"{a.out}: {len(html)//1024} KB, {len(json.loads(seed.replace('<\\\\/', '</'))['brews'])} brews")

if __name__ == "__main__":
    main()
