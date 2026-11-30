#!/usr/bin/env python3
"""Check a BrewLog data folder: every file against its schema, and the files against each other.

    python3 tools/validate.py --data <folder>

<folder> is laid out like the storage folder: index.json, brews/<year>/<id>.json, config/.
Exit code 1 if anything is wrong. Needs: pip install jsonschema
"""
import argparse, glob, json, os, sys
from jsonschema import Draft202012Validator

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_SCHEMA = {"vessels": "vessels", "equipment": "equipment", "water": "water", "brewday": "brewday-defaults", "ph-model": "ph-model", "water-guide": "water-guide"}

def schema(name):
    return Draft202012Validator(json.load(open(os.path.join(ROOT, "schema", f"{name}.schema.json"))))

def brew_path(b):
    y = b["date"][:4] if b.get("date") else "undated"
    return f"brews/{y}/{b['id']}.json"

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args(); d = args.data
    errors, warnings = [], []
    def check(v, obj, where):
        for e in sorted(v.iter_errors(obj), key=lambda e: list(e.path)):
            errors.append(f"{where}: {'/'.join(map(str, e.path)) or '(top)'}: {e.message[:160]}")

    index = json.load(open(os.path.join(d, "index.json"))); check(schema("index"), index, "index.json")
    brews, bv = {}, schema("brew")
    for f in sorted(glob.glob(os.path.join(d, "brews", "**", "*.json"), recursive=True)):
        rel = os.path.relpath(f, d).replace(os.sep, "/"); b = json.load(open(f)); check(bv, b, rel); brews[rel] = b
    for f in sorted(glob.glob(os.path.join(d, "trash", "*.json"))):        # the recycling bin: the wrapper, and the brew inside it
        rel = os.path.relpath(f, d).replace(os.sep, "/"); x = json.load(open(f)); check(schema("bin"), x, rel)
        if isinstance(x.get("brew"), dict): check(bv, x["brew"], rel + " (brew)")
        if os.path.basename(rel) != f"{x.get('id')}.json": errors.append(f"{rel}: file name does not match id {x.get('id')}")
    tp = os.path.join(d, "taps.json")                                 # what's on tap, written for other apps
    if os.path.exists(tp): check(schema("taps"), json.load(open(tp)), "taps.json")
    cfg = {}
    for name, sch in CONFIG_SCHEMA.items():
        p = os.path.join(d, "config", f"{name}.json")
        if os.path.exists(p): cfg[name] = json.load(open(p)); check(schema(sch), cfg[name], f"config/{name}.json")

    # ---- cross-file consistency ----
    by_id = {}
    for rel, b in brews.items():
        if "id" not in b: continue
        if b["id"] in by_id: errors.append(f"{rel}: id {b['id']} also used by {by_id[b['id']][0]}")
        by_id[b["id"]] = (rel, b)
        if os.path.basename(rel) != f"{b['id']}.json": errors.append(f"{rel}: file name does not match id {b['id']}")
        if not rel.startswith("brews/undated/") and b.get("date") and rel.split("/")[1] != b["date"][:4]:
            warnings.append(f"{rel}: in a different year folder than its date {b['date']} (fine after a date change)")
        if b.get("batch") is not None and b.get("status") != "brewed": errors.append(f"{rel}: has batch #{b['batch']} but is {b.get('status')}")
        y = b.get("yeast") or {}
        if y.get("from_brew") and y["from_brew"] not in by_id and not any(x.get("id") == y["from_brew"] for x in brews.values()):
            errors.append(f"{rel}: yeast comes from unknown brew {y['from_brew']}")
    nums = {}
    for rel, b in brews.items():
        if b.get("batch") is not None:
            if b["batch"] in nums: errors.append(f"batch #{b['batch']} used by both {nums[b['batch']]} and {rel}")
            nums[b["batch"]] = rel
    seen = set()
    for e in index.get("brews", []):
        if e["id"] in seen: errors.append(f"index.json: duplicate id {e['id']}")
        seen.add(e["id"])
        if e["file"] not in brews: errors.append(f"index.json: {e['id']} points to missing {e['file']}"); continue
        b = brews[e["file"]]
        if b.get("id") != e["id"]: errors.append(f"index.json: {e['id']} but {e['file']} has id {b.get('id')}")
        for k, bk in [("favorite", "favorite"), ("batch", "batch"), ("date", "date"), ("status", "status"), ("name", "name")]:
            if (e.get(k) if k != "favorite" else bool(e.get(k))) != (b.get(bk) if k != "favorite" else bool(b.get(bk))):
                errors.append(f"index.json: {k} for {e['id']} is {e.get(k)!r} but the brew file says {b.get(bk)!r}")
    for rel, b in brews.items():
        if b.get("id") not in seen: errors.append(f"{rel}: not listed in index.json")

    if "vessels" in cfg:
        ids = {v["id"] for v in cfg["vessels"]["vessels"]}
        for role, vid in (cfg["vessels"].get("roles") or {}).items():
            if vid and vid not in ids: errors.append(f"config/vessels.json: role {role} uses unknown vessel {vid}")
    if "equipment" in cfg and cfg["equipment"].get("default") and cfg["equipment"]["default"] not in {s["id"] for s in cfg["equipment"]["systems"]}:
        errors.append("config/equipment.json: default system does not exist")
    if "water" in cfg and cfg["water"].get("default") and cfg["water"]["default"] not in {p["id"] for p in cfg["water"]["profiles"]}:
        errors.append("config/water.json: default profile does not exist")
    if "ph-model" in cfg:
        for key in ("excluded_brews", "included_brews"):
            for x in cfg["ph-model"].get(key, []):
                if x not in by_id: warnings.append(f"config/ph-model.json: {key} lists {x}, which isn't a brew")
    if os.path.exists(os.path.join(d, "history")): warnings.append("history/ is no longer used: history comes from the brew files")

    print(f"{d}: {len(brews)} brews, {len(cfg)} config files — {len(errors)} error(s), {len(warnings)} warning(s)")
    for e in errors[:60]: print("  ✗", e)
    if len(errors) > 60: print(f"  … {len(errors) - 60} more")
    if not args.quiet:
        for w in warnings: print("  !", w)
    sys.exit(1 if errors else 0)

if __name__ == "__main__":
    main()
