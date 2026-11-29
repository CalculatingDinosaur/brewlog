/* Storage connectors: where your BrewLog folder lives.

   Every connector is an object with:
     id, name                       — "dropbox", "Dropbox"
     caps.conditionalWrite          — true when write(…, {ifRev}) is refused if the file changed since that version.
                                      Without it the sync engine checks stat() just before writing (a small race window).
     isConnected()                  — signed in / usable right now
     signIn(), finishSignIn(params) — start sign-in; finish it on return (true if this connector handled the params)
     signOut()
     list(folder)                   — every file under folder, recursively: [{ path, rev }]   (paths like "brews/2026/x.json")
     read(path)                     — { data, rev } or null when missing
     stat(path)                     — { rev } or null when missing
     write(path, data, { ifRev })   — new rev; throws an error with .conflict = true if ifRev no longer matches
     remove(path, { ifRev })        — missing files are fine; throws .conflict if it changed since ifRev

   A new service (OneDrive, Google Drive, …) is one file implementing this, plus one registerConnector() line in main.js. */
import { lsGet, lsSet } from "../../util.js";

const CONNECTORS = new Map();
export function registerConnector(c) { CONNECTORS.set(c.id, c); }
export function connectors() { return [...CONNECTORS.values()]; }
export function connectorById(id) { return CONNECTORS.get(id) || null; }
/* the connector this device uses; older installs that signed in to Dropbox keep using it */
export function activeConnector() {
  const id = lsGet("storage", null) ?? (lsGet("dbx", null)?.refresh_token ? "dropbox" : null);
  return id ? connectorById(id) : null;
}
export function setActiveConnector(id) { lsSet("storage", id); }
export function conflictError(msg = "changed elsewhere") { const e = new Error(msg); e.conflict = true; return e; }
