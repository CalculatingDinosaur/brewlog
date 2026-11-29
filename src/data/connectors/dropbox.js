/* Dropbox connector (app folder, PKCE sign-in; see ../dropbox.js for the sign-in and HTTP calls) */
import { Dbx } from "../dropbox.js";
import { conflictError } from "./registry.js";

const dbxPath = p => "/" + p.replace(/^\/+/, "");
export const DropboxConnector = {
  id: "dropbox", name: "Dropbox", caps: { conditionalWrite: true },
  isConnected() { return Dbx.connected(); },
  signIn() { return Dbx.login(); },
  async finishSignIn(params) { if (!params.get("code")) return false; await Dbx.finishLogin(params.get("code"), params.get("state")); return true; },
  signOut() { Dbx.logout(); },
  async list(folder) {
    let r;
    try { r = await Dbx.rpc("files/list_folder", { path: dbxPath(folder), recursive: true }); }
    catch (e) { if (e.status === 409) return []; throw e; }          // folder doesn't exist yet
    const out = [];
    for (;;) {
      for (const e of r.entries) if (e[".tag"] === "file") out.push({ path: e.path_display.slice(1), rev: e.rev });
      if (!r.has_more) break;
      r = await Dbx.rpc("files/list_folder/continue", { cursor: r.cursor });
    }
    return out;
  },
  read(path) { return Dbx.download(dbxPath(path)); },
  async stat(path) {
    try { const m = await Dbx.rpc("files/get_metadata", { path: dbxPath(path) }); return { rev: m.rev }; }
    catch (e) { if (e.status === 409) return null; throw e; }
  },
  write(path, data, { ifRev } = {}) { return Dbx.upload(dbxPath(path), data, ifRev); },
  async remove(path, { ifRev } = {}) {
    try { await Dbx.rpc("files/delete_v2", { path: dbxPath(path), ...(ifRev ? { parent_rev: ifRev } : {}) }); }
    catch (e) { if (e.status === 409 && /not_found/.test(e.message)) return; if (e.status === 409) throw conflictError(); throw e; }
  },
};
