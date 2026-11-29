#!/usr/bin/env python3
"""Build the one-file preview from the sample brewery and check its script parses (a clash or unsupported form breaks the whole page)."""
import os, re, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with tempfile.TemporaryDirectory() as d:
    out = os.path.join(d, "p.html")
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_preview.py"), "--data", os.path.join(ROOT, "tests", "fixtures", "sample-brewery"), "--out", out], check=True, capture_output=True)
    js = max(re.findall(r"<script>(.*?)</script>", open(out, encoding="utf-8").read(), re.S), key=len)
    f = os.path.join(d, "bundle.js"); open(f, "w", encoding="utf-8").write(js)
    r = subprocess.run(["node", "--check", f], capture_output=True, text=True)
    print("preview bundle parses" if r.returncode == 0 else "preview bundle doesn't parse:\n" + "\n".join(r.stderr.splitlines()[:5]))
    sys.exit(r.returncode)
