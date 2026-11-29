#!/usr/bin/env python3
"""Run tests/unit.html in headless Chrome and print the results. Exit code 1 on any failure."""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv
def chrome(p):
    exe = os.environ.get("CHROME") or next((x for x in ["/usr/bin/google-chrome", "/usr/bin/chromium"] if os.path.exists(x)), None)
    return p.chromium.launch(executable_path=exe, args=["--no-sandbox"]) if exe else p.chromium.launch()
if __name__ == "__main__":
    srv = serve(); errs = []
    with sync_playwright() as p:
        br = chrome(p); pg = br.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{srv.server_port}/tests/unit.html"); pg.wait_for_function("window.__unit", timeout=15000)
        res = pg.evaluate("window.__unit"); br.close()
    print(f"unit: {res['total'] - len(res['failed'])}/{res['total']} passed")
    for f in res["failed"]: print("  ✗", f["name"], "—", f["msg"])
    for e in errs: print("  page error:", e)
    sys.exit(1 if res["failed"] or errs else 0)
