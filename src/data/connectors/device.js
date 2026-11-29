/* "This device only": the BrewLog folder kept in this browser's IndexedDB. Nothing leaves the device;
   use Settings › Storage › Back up to keep a copy elsewhere. */
import { LocalDB } from "../localdb.js";
import { conflictError } from "./registry.js";

export const DeviceConnector = {
  id: "device", name: "This device only", caps: { conditionalWrite: true },
  isConnected() { return true; },
  signIn() {}, async finishSignIn() { return false; }, signOut() {},
  async list(folder) {
    const pre = folder.replace(/\/?$/, "/");
    return [...await LocalDB.all("files")].filter(([p]) => p.startsWith(pre)).map(([path, v]) => ({ path, rev: v.rev }));
  },
  async read(path) { const v = await LocalDB.get("files", path); return v ? { data: structuredClone(v.data), rev: v.rev } : null; },
  async stat(path) { const v = await LocalDB.get("files", path); return v ? { rev: v.rev } : null; },
  async write(path, data, { ifRev } = {}) {
    const cur = await LocalDB.get("files", path);
    if (ifRev && cur && cur.rev !== ifRev) throw conflictError();
    const rev = String((+(cur?.rev) || 0) + 1);
    await LocalDB.put("files", path, { data: structuredClone(data), rev });
    return rev;
  },
  async remove(path, { ifRev } = {}) {
    const cur = await LocalDB.get("files", path);
    if (cur && ifRev && cur.rev !== ifRev) throw conflictError();
    await LocalDB.del("files", path);
  },
};
