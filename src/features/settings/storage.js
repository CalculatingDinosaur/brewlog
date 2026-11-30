/* Settings › Storage: where your brews live, signing in, and backups */
import { makeBackup, restoreBackup } from "../../data/backup.js";
import { Config } from "../../data/config.js";
import { activeConnector, connectorById, connectors, setActiveConnector } from "../../data/connectors/registry.js";
import { Store, pendingCount, showSync, sync } from "../../data/store.js";
import { PREVIEW, REDIRECT_URI } from "../../env.js";
import { ask, download, toast } from "../../ui.js";
import { $, esc } from "../../util.js";
import { extend } from "../registry.js";
import { pickFile } from "../../views/brews.js";
import { cfgInput } from "../../views/settings.js";
import { icon } from "../../icons.js";

/* files that didn't pass the checks, so you can fix or delete them */
function problemsHTML() {
  const items = [...Store.unreadable, ...Object.entries(Config.problems).map(([n, problems]) => ({ where: `config/${n}.json (using the built-in defaults)`, problems }))];
  return items.length ? `<details class="warnbox" data-test="unreadable"><summary class="warn">${items.length} file${items.length > 1 ? "s" : ""} couldn't be read and ${items.length > 1 ? "were" : "was"} set aside</summary>
    <ul class="note">${items.map(x => `<li><b>${esc(x.where)}</b>: ${x.problems.map(esc).join("; ")}</li>`).join("")}</ul>
    <p class="note">These files are left untouched in storage. Fix them in a text editor, or restore them from a backup.</p></details>` : "";
}
export function storageCardHTML() {
  const c = activeConnector();
  const choice = connectors().map(x => `<option value="${esc(x.id)}" ${c?.id === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("");
  return `<div class="card" data-test="storage"><h2>${icon("storage")}Storage</h2>
    ${PREVIEW ? `<p class="note">The preview keeps changes in this browser only.</p>` : `
    <div class="f"><label>Keep my brews in</label><select id="stsel"><option value="" ${c ? "" : "selected"}>Choose…</option>${choice}</select></div>
    ${c && !c.isConnected() ? `<button class="btn pri" id="stsignin">Sign in to ${esc(c.name)}</button>` : ""}
    ${c?.isConnected() ? `<p class="ok">${c.id === "device" ? "Saved on this device only. Back up now and then, or switch to a cloud service to use more than one device."
        : `Connected to ${esc(c.name)}: brews in <b>brews/&lt;year&gt;/</b>, settings in <b>config/</b>.`}</p>
      <div class="btns">${c.id !== "device" ? `<button class="btn pri" id="stsync">Sync now</button><button class="btn" id="stsignout">Sign out</button>` : ""}</div>` : ""}
    ${c?.id === "dropbox" ? `<p class="note">Redirect URI for the Dropbox app console:<br><code style="word-break:break-all">${esc(REDIRECT_URI)}</code></p>` : ""}`}
    <p class="note">${Store.all().length} brews on this device · ${pendingCount()} changes waiting to sync</p>
    ${problemsHTML()}
    <div class="btns"><button class="btn" id="stbackup">Back up to a file</button><button class="btn" id="strestore">Restore or import…</button></div>
    ${PREVIEW ? "" : `<div class="grid mt">${cfgInput("brewday", "snapshots_keep", "Monthly snapshots to keep", { ph: "12", hint: "a full backup in backups/ once a month; 0 turns it off" })}</div>`}
  </div>`;
}
export function bindStorage(redraw) {
  const sel = $("#stsel");
  if (sel) sel.onchange = async () => {
    const was = activeConnector(), next = connectorById(sel.value);
    if (!next) return redraw();
    if (was && was.id !== next.id && !await ask(`Switch from ${was.name} to ${next.name}? Your brews here are copied to ${next.name} and merged with anything already there. Nothing is deleted from ${was.name}.`, { ok: "Switch" })) return redraw();
    if (was?.isConnected() && was.id !== next.id) was.signOut();
    setActiveConnector(next.id); await Store.startFresh();
    if (next.isConnected()) { await sync(); toast(`Using ${next.name}`); } else next.signIn();
    redraw();
  };
  $("#stsignin") && ($("#stsignin").onclick = () => activeConnector()?.signIn());
  $("#stsignout") && ($("#stsignout").onclick = async () => {
    const c = activeConnector(); if (!await ask(`Sign out of ${c.name} on this device? Your files there are not touched, and your brews stay on this device.`, { ok: "Sign out" })) return;
    c.signOut(); showSync(); redraw(); });
  $("#stsync") && ($("#stsync").onclick = async () => { await sync(); redraw(); });
  $("#stbackup").onclick = () => {
    const d = new Date().toISOString().slice(0, 10);
    download(`brewlog-backup-${d}.json`, JSON.stringify(makeBackup()), "application/json");
  };
  $("#strestore").onclick = () => pickFile(".json", async text => {
    try {
      const r = await restoreBackup(JSON.parse(text));
      toast(`Restored ${r.brews} brew${r.brews === 1 ? "" : "s"}${r.settings ? ` and ${r.settings} settings files` : ""}${r.skipped ? ` · ${r.skipped} set aside (see Settings › Storage)` : ""}`, 5000); redraw();
    } catch { toast("That isn't a BrewLog backup or brew file"); }
  });
}
extend("settings.section", { id: "storage", order: 10, render: storageCardHTML, bind: (m, redraw) => bindStorage(() => redraw()) });
