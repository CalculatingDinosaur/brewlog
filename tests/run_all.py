#!/usr/bin/env python3
"""Run every check. Usage:

    python3 tests/run_all.py                       # code, unit, sample data, screens
    python3 tests/run_all.py --data ~/Dropbox/Apps/<your app name>   # also validate your real data

Needs Python 3 with `playwright` and `jsonschema`, and Chrome/Chromium. eslint runs if Node is installed.
"""
import argparse, os, shutil, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument("--data", help="also validate this BrewLog data folder"); a = ap.parse_args()
steps = []
eslint = shutil.which("eslint") or next((p for p in ["/opt/node22/lib/node_modules/eslint/bin/eslint.js"] if os.path.exists(p)), None)
if eslint: steps.append(("code checks (eslint)", ["node", eslint, "src", "tests"] if eslint.endswith(".js") else [eslint, "src", "tests"]))
else: print("· eslint not found — skipping code checks (npm i -g eslint to enable)")
steps.append(("generated schemas up to date", [sys.executable, os.path.join(ROOT, "tools", "gen_schemas.py"), "--check"]))
steps.append(("preview bundle parses", [sys.executable, os.path.join(ROOT, "tests", "check_bundle.py")]))
steps.append(("module rules (preview build)", [sys.executable, os.path.join(ROOT, "tests", "check_modules.py")]))
steps += [("unit tests", [sys.executable, "tests/run_unit.py"]),
          ("sample data", [sys.executable, "tools/validate.py", "--data", "tests/fixtures/sample-brewery"])]
if a.data: steps.append(("your data", [sys.executable, "tools/validate.py", "--data", a.data, "--quiet"]))
steps.append(("screen tests", [sys.executable, "tests/smoke.py"]))
failed = []
for name, cmd in steps:
    t = time.time(); r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, env={**os.environ, "NODE_PATH": os.environ.get("NODE_PATH", "/opt/node22/lib/node_modules")})
    out = "\n".join(l for l in (r.stdout + r.stderr).splitlines() if l.strip() and "agent-proxy" not in l and "accounts.google" not in l and "Allowed domains" not in l and "Read tool" not in l and "android.clients" not in l)
    print(f"{'✓' if r.returncode == 0 else '✗'} {name} ({time.time() - t:.1f}s)")
    if r.returncode != 0 or name != "code checks (eslint)":
        for l in out.splitlines()[-25:]: print("   ", l)
    if r.returncode != 0: failed.append(name)
print("ALL PASSED" if not failed else f"FAILED: {', '.join(failed)}")
sys.exit(1 if failed else 0)
