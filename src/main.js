import { CONFIG_FILES, Config } from "./data/config.js";
import { activeConnector, connectors, registerConnector, setActiveConnector } from "./data/connectors/registry.js";
import { DropboxConnector } from "./data/connectors/dropbox.js";
import { DeviceConnector } from "./data/connectors/device.js";
import { Store, pendingCount, scheduleSync, showSync, sync } from "./data/store.js";
import { PREVIEW, REDIRECT_URI } from "./env.js";
import { go, render } from "./nav.js";
import { S } from "./state.js";
import { toast } from "./ui.js";
import { lsGet } from "./util.js";
import { recompute } from "./brew.js";
import { setUnitsSource } from "./core/units.js";
import "./features/index.js";

/* Settings › Units: every screen asks core/units.js, which reads the choice from the brew-day settings */
setUnitsSource(() => Config.get("brewday")?.units);

/* storage services this build can use (a new one is one file in data/connectors/ and one line here) */
registerConnector(DropboxConnector);
registerConnector(DeviceConnector);

/* a sync merged another device's changes into the brew that's open: show the merged version */
addEventListener("brewlog:merged", e => { if (S.cur?.id !== e.detail.id) return; S.cur = e.detail; recompute(S.cur); S.lastSnap = JSON.stringify(S.cur); if (S.tab === "brew") render(); });
/* new or changed brews arrived: refresh lists (the open brew is left alone while you're editing it) */
addEventListener("brewlog:pulled", () => { if (S.tab !== "brew") render(); });

/* ============================================================ boot */
(async function boot() {
  if (PREVIEW) {
    try { S.seed = window.BREWLOG_SEED || await (await fetch("seed.json")).json(); } catch (e) { toast("Couldn't load preview data"); S.seed = { index: { brews: [] }, brews: {} }; }
    await Store.initPreview(S.seed);
    for (const n of CONFIG_FILES) if (!lsGet("config:" + n, null) && S.seed.config?.[n]) Config.load(n, structuredClone(S.seed.config[n]), { remember: false });
    document.body.insertAdjacentHTML("afterbegin", `<div class="banner">Preview with your brew history · changes stay in this browser</div>`);
    return go(lsGet("current", null) ? "brew" : "brews");
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  await Store.init();
  /* returning from a sign-in page */
  const q = new URLSearchParams(location.search);
  for (const c of connectors()) {
    try { if (await c.finishSignIn(q)) { const was = activeConnector(); setActiveConnector(c.id); if (was?.id !== c.id) await Store.startFresh(); toast(`${c.name} connected`); } }
    catch (e) { toast(e.message, 6000); }
  }
  if (q.get("error")) { toast("Sign-in: " + (q.get("error_description") || q.get("error")), 6000); history.replaceState(null, "", REDIRECT_URI); }
  go(lsGet("current", null) ? "brew" : "brews");
  if (activeConnector()?.isConnected() && navigator.onLine) await sync();
  else { showSync(); if (pendingCount()) scheduleSync(); }
})();
