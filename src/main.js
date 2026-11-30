import { CONFIG_FILES, Config } from "./data/config.js";
import { activeConnector, connectors, registerConnector, setActiveConnector } from "./data/connectors/registry.js";
import { DropboxConnector } from "./data/connectors/dropbox.js";
import { DeviceConnector } from "./data/connectors/device.js";
import { Store, onAfterSync, pendingCount, scheduleSync, showSync, sync } from "./data/store.js";
import { monthlySnapshot } from "./data/snapshots.js";
import { PREVIEW, REDIRECT_URI } from "./env.js";
import { go, render } from "./nav.js";
import { openBrew } from "./views/brews.js";
import { S } from "./state.js";
import { toast } from "./ui.js";
import { lsGet } from "./util.js";
import { recompute } from "./brew.js";
import { setUnitsSource } from "./core/units.js";
import { setSameVesselSource } from "./core/derive.js";
import { isAutomated } from "./core/process.js";
import "./features/index.js";

/* Settings › Units: every screen asks core/units.js, which reads the choice from the brew-day settings */
setUnitsSource(() => Config.get("brewday")?.units);
setSameVesselSource(id => isAutomated((Config.get("equipment")?.systems || []).find(s => s.id === id)));

/* storage services this build can use (a new one is one file in data/connectors/ and one line here) */
/* once a month after a sync: a full backup in your storage's backups/ folder */
onAfterSync(monthlySnapshot);

registerConnector(DropboxConnector);
registerConnector(DeviceConnector);

/* a sync merged another device's changes into the brew that's open: show the merged version */
addEventListener("brewlog:merged", e => { if (S.cur?.id !== e.detail.id) return; S.cur = e.detail; recompute(S.cur); S.lastSnap = JSON.stringify(S.cur); if (S.tab === "brew") render(); });
/* new or changed brews arrived: refresh lists (the open brew is left alone while you're editing it) */
addEventListener("brewlog:pulled", () => { if (S.tab !== "brew") render(); });

/* brew links: …/brewlog/#brew=<id> opens that brew (Family › Open ↗ uses them; they can be bookmarked) */
const linkedBrew = () => { const m = location.hash.match(/^#brew=([a-z0-9][a-z0-9._-]{2,80})$/); return m && Store.cached(m[1]) ? m[1] : null; };
addEventListener("hashchange", () => { const id = linkedBrew(); if (id) openBrew(id); });
const start = () => { const id = linkedBrew(); return id ? openBrew(id) : go(lsGet("current", null) ? "brew" : "brews"); };

/* ============================================================ boot */
(async function boot() {
  if (PREVIEW) {
    try { S.seed = window.BREWLOG_SEED || await (await fetch("seed.json")).json(); } catch (e) { toast("Couldn't load preview data"); S.seed = { index: { brews: [] }, brews: {} }; }
    await Store.initPreview(S.seed);
    for (const n of CONFIG_FILES) if (!lsGet("config:" + n, null) && S.seed.config?.[n]) Config.load(n, structuredClone(S.seed.config[n]), { remember: false });
    document.body.insertAdjacentHTML("afterbegin", `<div class="banner">Preview with your brew history · changes stay in this browser</div>`);
    return start();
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
  await start();
  if (activeConnector()?.isConnected() && navigator.onLine) await sync();
  else { showSync(); if (pendingCount()) scheduleSync(); }
})();
