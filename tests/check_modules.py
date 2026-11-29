#!/usr/bin/env python3
"""Module rules the single-file preview build depends on (see tools/build_preview.py):
top-level names must be unique across src/, imports must be plain `import { a, b } from "./x.js";`,
and exports must be on declarations (`export function …`, `export const …`), never lists or re-exports."""
import glob, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
seen, bad = {}, []
for f in sorted(glob.glob(os.path.join(ROOT, "src", "**", "*.js"), recursive=True)):
    rel = os.path.relpath(f, ROOT); src = open(f, encoding="utf-8").read()
    for m in re.finditer(r"^(?:export\s+)?(?:async\s+)?(?:const|let|var|function|class)\s+(\w+)", src, re.M):
        seen.setdefault(m.group(1), []).append(rel)
    for line in re.findall(r"^import\b.*$", src, re.M):
        if not (re.fullmatch(r'import\s*\{[\w$\s,]+\}\s*from\s*"\.{1,2}/[^"]+\.js";', line.strip()) or re.fullmatch(r'import\s*"\.{1,2}/[^"]+\.js";', line.strip())):
            bad.append(f"{rel}: unsupported import form `{line.strip()}`")
    for line in re.findall(r"^export\s*(?:\{|\*|default\b).*$", src, re.M):   # export only on declarations: no lists, re-exports or defaults
        bad.append(f"{rel}: unsupported export form `{line.strip()}`")
dups = [f"`{k}` is declared in {', '.join(v)}" for k, v in seen.items() if len(v) > 1]
for x in dups + bad: print("  ✗", x)
print(f"modules: {len(seen)} top-level names, {len(dups)} clash(es), {len(bad)} unsupported import(s)")
sys.exit(1 if dups or bad else 0)
