/* The on-device copy, in IndexedDB (no practical size limit, unlike localStorage).
   Stores: brews (id → brew), bases (id → last version agreed with storage), meta (key → value), files (path → {data, rev}, used by
   the "This device only" storage). If a browser blocks IndexedDB (some private modes and sandboxed previews), the same calls
   fall back to localStorage so the app still works, with that browser's smaller limit. */
import { LS } from "../env.js";

const DB_NAME = "brewlog", DB_STORES = ["brews", "bases", "meta", "files"];
let dbOpen = null;
function openDB() {
  if (!dbOpen) dbOpen = new Promise((resolve, reject) => {
    try {
      if (!globalThis.indexedDB) throw new Error("no IndexedDB");
      const req = globalThis.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { for (const s of DB_STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("IndexedDB blocked"));
    } catch (e) { reject(e); }
  }).catch(e => { console.warn("BrewLog: IndexedDB unavailable, using localStorage", e); return null; });
  return dbOpen;
}
const tx = (db, store, mode, fn) => new Promise((resolve, reject) => {
  const t = db.transaction(store, mode), s = t.objectStore(store); let out;
  Promise.resolve(fn(s)).then(r => { out = r; });
  t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
});
const req2p = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
/* localStorage fallback keys: brewlog.db:<store>:<key> */
const fbKey = (store, key) => `${LS}db:${store}:${key}`;

export const LocalDB = {
  async ready() { return !!(await openDB()); },
  async get(store, key) {
    const db = await openDB();
    if (!db) { try { const v = localStorage.getItem(fbKey(store, key)); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } }
    return tx(db, store, "readonly", s => req2p(s.get(key)));
  },
  async put(store, key, value) {
    const db = await openDB();
    if (!db) { localStorage.setItem(fbKey(store, key), JSON.stringify(value)); return; }
    return tx(db, store, "readwrite", s => { s.put(value, key); });
  },
  async del(store, key) {
    const db = await openDB();
    if (!db) { try { localStorage.removeItem(fbKey(store, key)); } catch {} return; }
    return tx(db, store, "readwrite", s => { s.delete(key); });
  },
  /* every key and value in a store, as a Map */
  async all(store) {
    const db = await openDB();
    if (!db) {
      const out = new Map(), pre = `${LS}db:${store}:`;
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(pre)) out.set(k.slice(pre.length), JSON.parse(localStorage.getItem(k))); } catch {}
      return out;
    }
    return tx(db, store, "readonly", async s => {
      const [keys, vals] = await Promise.all([req2p(s.getAllKeys()), req2p(s.getAll())]);
      return new Map(keys.map((k, i) => [k, vals[i]]));
    });
  },
  async clear(store) {
    const db = await openDB();
    if (!db) { try { for (const k of Object.keys(localStorage)) if (k.startsWith(`${LS}db:${store}:`)) localStorage.removeItem(k); } catch {} return; }
    return tx(db, store, "readwrite", s => { s.clear(); });
  },
};
