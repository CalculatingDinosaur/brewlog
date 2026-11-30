/* The brews on this device, and syncing them with your storage (Dropbox, this device only, …).

   - Every brew is held in memory for instant reads and saved to IndexedDB (localdb.js) for next time.
   - Storage is reached only through a connector (connectors/registry.js), so syncing never depends on one service.
   - The brew files are the record. The index (lists, search) is rebuilt from them; index.json in storage is only a cache.
   - Each brew remembers the version last agreed with storage ("base"), so changes from two devices are merged (merge.js). */
import { CONFIG_FILES, Config } from "./config.js";
import { activeConnector } from "./connectors/registry.js";
import { LocalDB } from "./localdb.js";
import { LS, PREVIEW } from "../env.js";
import { describeConflicts, merge3, takeRemote } from "../core/merge.js";
import { upgradeBrew } from "../core/migrate.js";
import { checkFile } from "../core/schemacheck.js";
import { planPull, idFromPath } from "../core/syncplan.js";
import { ask, toast } from "../ui.js";
import { $, lsGet, lsSet, today } from "../util.js";

import { brewPath, indexEntry } from "../core/indexentry.js";
import { BIN_FOLDER, binEntry, binPath, planBinPull } from "../core/bin.js";
import { tapsFile } from "../core/taps.js";
const byDateDesc = (a, c) => (c.date || "").localeCompare(a.date || "");

export const Store = {
  brews: new Map(),       // id → brew (current format)
  bases: new Map(),       // id → last version agreed with storage
  paths: {},              // id → file path in storage
  revs: {},               // path → version last seen in storage
  pending: [],            // brew ids changed here, not yet in storage
  deleted: [],            // [{ id, path }] deleted here, not yet removed from storage
  bin: [],                // recycling bin: [{ schema, id, deleted_at, path, brew }] (core/bin.js), kept in storage's trash/ folder
  binOps: [],             // [{ op: "put" | "del", id }] bin changes not yet in storage
  index: { brews: [] },
  unreadable: [],         // [{ where, problems }] files set aside because they didn't pass the checks
  ready: false,

  /* Bring a brew from anywhere up to the current format and check it. Returns the brew, or null (and lists why). */
  accept(raw, where) {
    let b;
    try { b = upgradeBrew(raw); } catch (e) { this.reject(where, [e.message]); return null; }
    const problems = checkFile("brew", b);
    if (problems.length) { this.reject(where, problems); return null; }
    this.unreadable = this.unreadable.filter(x => x.where !== where);
    return b;
  },
  reject(where, problems) {
    console.warn("BrewLog: set aside", where, problems);
    this.unreadable = [...this.unreadable.filter(x => x.where !== where), { where, problems: problems.slice(0, 5) }];
  },

  /* ---------- start-up ---------- */
  async init() {
    await moveFromLocalStorage();
    const [brews, bases, meta] = await Promise.all([LocalDB.all("brews"), LocalDB.all("bases"), LocalDB.all("meta")]);
    for (const [id, raw] of brews) { const b = this.accept(raw, `this device: ${id}`); if (b) this.brews.set(id, b); }
    for (const [id, raw] of bases) { try { const b = upgradeBrew(raw); if (!checkFile("brew", b).length) this.bases.set(id, b); } catch {} }
    this.paths = meta.get("paths") || {}; this.revs = meta.get("revs") || {};
    this.pending = meta.get("pending") || []; this.deleted = meta.get("deleted") || [];
    this.bin = meta.get("bin") || []; this.binOps = meta.get("binOps") || [];
    this.rebuildIndex(); this.ready = true;
  },
  /* Preview: start from the bundled data; brews edited in the preview are merged with it (three-way, same as syncing) */
  async initPreview(seed) {
    await this.init();
    for (const [id, raw] of Object.entries(seed.brews || {})) {
      const sb = this.accept(structuredClone(raw), `preview: ${id}`), local = this.brews.get(id); if (!sb) continue;
      if (local) { const merged = merge3(this.bases.get(id), local, sb).value; this.brews.set(id, merged); LocalDB.put("brews", id, merged); this.setBase(sb); }
      else this.brews.set(id, sb);
    }
    for (const e of seed.index?.brews || []) if (e.file) this.paths[e.id] = e.file;
    this.pending = []; this.rebuildIndex();
  },
  saveMeta() { return Promise.all([LocalDB.put("meta", "paths", this.paths), LocalDB.put("meta", "revs", this.revs), LocalDB.put("meta", "pending", this.pending), LocalDB.put("meta", "deleted", this.deleted), LocalDB.put("meta", "bin", this.bin), LocalDB.put("meta", "binOps", this.binOps)]); },

  /* ---------- reading ---------- */
  brew(id) { const b = this.brews.get(id); return b ? structuredClone(b) : null; },   // a copy to edit
  cached(id) { return this.brews.get(id) || null; },                                   // read-only
  all() { return [...this.brews.values()]; },
  async fetchBrew(id) { return this.brew(id); },
  async loadAll() { return this.all(); },
  version: 0,             // goes up whenever the brews change, so worked-out summaries can be cached
  rebuildIndex() {
    this.version++;
    this.index = { schema: "brewlog/index@2", generated: today(), brews: this.all().map(b => indexEntry(b, this.paths[b.id])).sort(byDateDesc) };
  },

  /* ---------- writing ---------- */
  base(id) { return this.bases.get(id); },
  setBase(b) { if (!b?.id) return; const c = structuredClone(b); this.bases.set(b.id, c); LocalDB.put("bases", b.id, c); },
  saveLocal(b) {
    const before = this.brews.get(b.id);
    if (!this.pending.includes(b.id) && !this.bases.has(b.id) && before) this.setBase(before);   // first edit: remember the agreed version
    b.updated_at = new Date().toISOString();
    const c = structuredClone(b); this.brews.set(b.id, c); LocalDB.put("brews", b.id, c);
    if (!this.paths[b.id]) this.paths[b.id] = brewPath(b);
    if (!this.pending.includes(b.id)) this.pending.push(b.id);
    this.rebuildIndex(); this.saveMeta(); scheduleSync();
  },
  /* delete a brew here and, at the next sync, from storage; toBin keeps it in the recycling bin (false only to undo creating one) */
  removeBrew(id, { toBin = true, brew = null } = {}) {
    const path = this.paths[id], b = brew || this.brews.get(id);
    if (toBin && b) { this.bin = [...this.bin.filter(x => x.id !== id), binEntry(structuredClone(b), path)]; this.binOp("put", id); }
    this.brews.delete(id); this.bases.delete(id); LocalDB.del("brews", id); LocalDB.del("bases", id);
    this.pending = this.pending.filter(x => x !== id);
    if (path && this.revs[path]) this.deleted.push({ id, path });
    delete this.paths[id];
    this.rebuildIndex(); this.saveMeta(); scheduleSync();
  },
  /* used to undo creating a brew that was never synced */
  remove(id) { this.removeBrew(id, { toBin: false }); },

  /* ---------- recycling bin ---------- */
  binOp(op, id) { this.binOps = [...this.binOps.filter(x => x.id !== id), { op, id }]; },
  /* take a brew out of the bin: it comes back as it was when deleted, and is sent to storage at the next sync */
  restoreFromBin(id) {
    const e = this.bin.find(x => x.id === id); if (!e) return null;
    if (this.brews.has(id)) { this.dropFromBin(id); return this.brews.get(id); }   // already back (restored on another device)
    const b = this.accept(structuredClone(e.brew), `recycling bin: ${id}`); if (!b) return null;
    this.deleted = this.deleted.filter(x => x.id !== id);   // a delete not yet sent is simply cancelled
    this.dropFromBin(id); this.saveLocal(b);
    return b;
  },
  /* delete for good: from the bin here and, at the next sync, from storage's trash folder */
  dropFromBin(id) {
    this.bin = this.bin.filter(x => x.id !== id);
    if (this.revs[binPath(id)]) this.binOp("del", id); else this.binOps = this.binOps.filter(x => x.id !== id);
    this.saveMeta(); scheduleSync();
  },
  emptyBin() { for (const e of [...this.bin]) this.dropFromBin(e.id); },

  /* Merge two versions of a brew; asks which to keep only when the same value changed on both sides.
     preferRemote: when there is no shared history, the newer side wins conflicts instead of asking. */
  async mergeBrew(id, local, remote, { quiet = false } = {}) {
    const base = this.base(id), m = merge3(base, local, remote);
    let v = m.value;
    if (m.conflicts.length) {
      const remoteNewer = (remote.updated_at || "") > (local.updated_at || "");
      if (quiet || !base) { if (remoteNewer) v = takeRemote(v, m.conflicts); }
      else if (!await ask(`${local.name || id} was changed here and in ${activeConnector()?.name || "storage"}:\n${describeConflicts(m.conflicts)}\n\nEverything else from both is kept.`,
        { ok: "Keep this device's", cancel: `Keep ${activeConnector()?.name || "storage"}'s` })) v = takeRemote(v, m.conflicts);
    }
    return { value: v, conflicts: m.conflicts };
  },

  /* ---------- syncing ---------- */
  /* Bring this device up to date: one listing of the brews folder says what changed; only those files are read */
  async pull(onProgress = () => {}) {
    const c = activeConnector(); if (!c?.isConnected()) return;
    const listing = await c.list("brews");
    const plan = planPull(listing.filter(f => f.path.endsWith(".json")), { revs: this.revs, paths: this.paths, pending: this.pending, have: new Set(this.brews.keys()), deleted: this.deleted });
    let done = 0;
    const work = [...plan.download];
    const worker = async () => {
      while (work.length) {
        const f = work.shift();
        try {
          const d = await c.read(f.path); if (!d) continue;
          const remote = this.accept(d.data, f.path); if (!remote) continue;
          if (remote.id !== idFromPath(f.path)) { this.reject(f.path, [`the file name doesn't match the id inside (${remote.id})`]); continue; }
          const id = remote.id, local = this.brews.get(id);
          let b = remote;
          if (local && !this.revs[f.path]) b = (await this.mergeBrew(id, local, remote, { quiet: true })).value;   // first contact with a copy we already had
          this.brews.set(id, b); LocalDB.put("brews", id, b); this.setBase(remote);
          this.paths[id] = f.path; this.revs[f.path] = d.rev;
          if (JSON.stringify(b) !== JSON.stringify(remote) && !this.pending.includes(id)) this.pending.push(id);
        } catch (e) { console.warn("Couldn't read", f.path, e); }
        onProgress(++done, plan.download.length);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    for (const id of plan.goneRemotely) {       // deleted on another device and not changed here
      const p = this.paths[id]; this.brews.delete(id); this.bases.delete(id); LocalDB.del("brews", id); LocalDB.del("bases", id);
      delete this.paths[id]; if (p) delete this.revs[p];
    }
    for (const id of plan.unsynced) if (!this.pending.includes(id)) this.pending.push(id);   // here but never uploaded
    await this.pullBin(c);
    for (const n of CONFIG_FILES) {
      if (Config.pending.includes(n)) continue;        // local edits win until uploaded
      try { const f = await c.read(`config/${n}.json`); if (f && Config.load(n, f.data)) { lsSet("cbase:" + n, f.data); this.revs[`config/${n}.json`] = f.rev; } else if (f) toast(`Settings file ${n}.json in storage couldn't be read — see Settings › Storage`, 5000); } catch {}
    }
    this.rebuildIndex(); await this.saveMeta(); lsSet("calib", null);
    if (plan.download.length || plan.goneRemotely.length) window.dispatchEvent(new window.CustomEvent("brewlog:pulled", { detail: plan }));
  },
  /* the bin in storage: new or changed entries are read, and entries gone from storage (restored or emptied elsewhere) leave here */
  async pullBin(c) {
    let listing = [];
    try { listing = (await c.list(BIN_FOLDER)).filter(f => f.path.endsWith(".json")); } catch { return; }   // no bin folder yet
    const plan = planBinPull(listing, { ids: this.bin.map(x => x.id), revs: this.revs, busy: this.binOps.map(x => x.id) });
    for (const f of plan.download) {
      try {
        const d = await c.read(f.path); if (!d) continue;
        const problems = checkFile("bin", d.data), b = problems.length ? null : this.accept(d.data.brew, f.path);
        if (problems.length) { this.reject(f.path, problems); continue; }
        if (!b || b.id !== idFromPath(f.path)) continue;
        this.bin = [...this.bin.filter(x => x.id !== b.id), { ...d.data, brew: b }]; this.revs[f.path] = d.rev;
      } catch (e) { console.warn("Couldn't read", f.path, e); }
    }
    for (const id of plan.gone) { this.bin = this.bin.filter(x => x.id !== id); delete this.revs[binPath(id)]; }
  },
  /* Send changes from this device. Writes are conditional: a file changed elsewhere since we last saw it is merged first. */
  async push() {
    const c = activeConnector(); if (!c?.isConnected()) return;
    /* Never overwrite blindly: a file we have never seen that already exists (e.g. written by another device) is merged first,
       and connectors without conditional writes get the same check just before writing */
    const writeIf = async (path, data, ifRev) => {
      if (!ifRev || !c.caps.conditionalWrite) {
        const now = await c.stat(path);
        if (now && now.rev !== ifRev) { const e = new Error("conflict"); e.conflict = true; throw e; }
      }
      return c.write(path, data, { ifRev });
    };
    for (const id of [...this.pending]) {
      const b = this.brews.get(id); if (!b) { this.pending = this.pending.filter(x => x !== id); continue; }
      const path = this.paths[id] || (this.paths[id] = brewPath(b));
      try { this.revs[path] = await writeIf(path, b, this.revs[path]); this.setBase(b); }
      catch (e) {
        if (!e.conflict) throw e;
        const d = await c.read(path), remote = d && this.accept(d.data, path);
        if (!remote) throw new Error(`${path} in storage couldn't be read, so it wasn't overwritten`);
        const { value, conflicts } = await this.mergeBrew(id, b, remote);
        this.revs[path] = await writeIf(path, value, d.rev);
        this.brews.set(id, value); LocalDB.put("brews", id, value); this.setBase(value);
        window.dispatchEvent(new window.CustomEvent("brewlog:merged", { detail: value }));
        toast(conflicts.length ? "Merged with the other device's changes" : "Combined with changes from another device", 4000);
      }
      this.pending = this.pending.filter(x => x !== id); await this.saveMeta();
    }
    /* the bin goes first, so a deleted brew is safe in trash/ before its file is removed */
    for (const o of [...this.binOps]) {
      const path = binPath(o.id), e = this.bin.find(x => x.id === o.id);
      if (o.op === "put" && e) this.revs[path] = await c.write(path, e, {});
      else if (o.op === "del") { await c.remove(path, {}); delete this.revs[path]; }
      this.binOps = this.binOps.filter(x => x !== o); await this.saveMeta();
    }
    for (const x of [...this.deleted]) {
      try { await c.remove(x.path, { ifRev: this.revs[x.path] }); delete this.revs[x.path]; }
      catch (e) {
        if (!e.conflict) throw e;
        toast("A deleted brew was changed on another device, so it was kept there", 5000);
        if (this.bin.some(y => y.id === x.id)) this.dropFromBin(x.id);   // it lives on in brews/, so it doesn't belong in the bin
      }
      this.deleted = this.deleted.filter(y => y !== x); await this.saveMeta();
    }
    for (const n of [...Config.pending]) {
      const path = `config/${n}.json`;
      try { this.revs[path] = await writeIf(path, Config.data[n], this.revs[path]); lsSet("cbase:" + n, Config.data[n]); }
      catch (e) {
        if (!e.conflict) throw e;
        const d = await c.read(path), m = merge3(lsGet("cbase:" + n, undefined) ?? undefined, Config.data[n], d.data);
        let v = m.value;
        if (m.conflicts.length && !await ask(`Settings (${n}) were changed here and on another device:\n${describeConflicts(m.conflicts)}`, { ok: "Keep this device's", cancel: `Keep ${c.name}'s` })) v = takeRemote(v, m.conflicts);
        this.revs[path] = await writeIf(path, v, d.rev); Config.load(n, v); lsSet("cbase:" + n, v);
      }
      Config.pending = Config.pending.filter(x => x !== n); lsSet("config:pending", Config.pending);
    }
    this.rebuildIndex();
    try { this.revs["index.json"] = await c.write("index.json", this.index, {}); } catch (e) { console.warn("index.json not written", e); }   // a cache for other tools
    /* taps.json: what's on tap, for other apps (a kegerator display); written only when it changes */
    const taps = tapsFile(this.all(), Config.get("brewday").taps || [], today()), tapsText = JSON.stringify(taps);
    if (tapsText !== lsGet("tapsWritten", null)) {
      try { this.revs["taps.json"] = await c.write("taps.json", taps, {}); lsSet("tapsWritten", tapsText); } catch (e) { console.warn("taps.json not written", e); }
    }
    await this.saveMeta();
  },
  /* After switching storage: everything here is new to the new place, so it is all sent (merging with anything already there) */
  async startFresh() { lsSet("tapsWritten", null); lsSet("snapMonth", null); this.revs = {}; this.bases.clear(); await LocalDB.clear("bases"); this.pending = []; this.deleted = []; this.binOps = this.bin.map(e => ({ op: "put", id: e.id })); Config.pending = [...CONFIG_FILES]; lsSet("config:pending", Config.pending); await this.saveMeta(); },
};

/* One-time move of older versions' localStorage copies into IndexedDB */
async function moveFromLocalStorage() {
  let keys = []; try { keys = Object.keys(localStorage).filter(k => k.startsWith(LS)); } catch { return; }
  const brewKeys = keys.filter(k => k.startsWith(LS + "brew:") || k.startsWith(LS + "lite:") || k.startsWith(LS + "base:"));
  if (!brewKeys.length && !keys.includes(LS + "revs")) return;
  if (!await LocalDB.ready()) return;              // stay in localStorage if IndexedDB isn't available
  for (const k of brewKeys) {
    try {
      const v = upgradeBrew(JSON.parse(localStorage.getItem(k))), kind = k.slice(LS.length).split(":")[0];
      if (kind === "base") await LocalDB.put("bases", v.id, v);
      else if (kind === "brew" || !(await LocalDB.get("brews", v.id))) await LocalDB.put("brews", v.id, v);
    } catch (e) { console.warn("Couldn't move", k, e); }
    localStorage.removeItem(k);
  }
  /* older versions kept "/brews/<id>.json"-style paths; the next pull rediscovers paths from the listing */
  const pending = lsGet("pending", []); if (pending.length) await LocalDB.put("meta", "pending", pending);
  for (const k of ["revs", "index", "pending", "history"]) localStorage.removeItem(LS + k);
}

/* ============================================================ sync status and timing */
export let syncTimer;
export function pendingCount() { return Store.pending.length + Store.deleted.length + Store.binOps.length + Config.pending.length; }
export function scheduleSync(ms = 1500) {
  if (PREVIEW) { Store.pending = []; Config.pending = []; return showSync(); }
  clearTimeout(syncTimer); syncTimer = setTimeout(sync, ms); showSync();
}
/* jobs run after each successful sync, with the connector (registered at start-up, so this file needn't know them) */
const afterSync = [];
export function onAfterSync(fn) { afterSync.push(fn); }
export async function sync() {
  const c = activeConnector();
  if (!c?.isConnected() || !navigator.onLine) return showSync();
  showSync("Syncing…");
  try {
    await Store.pull((d, n) => n > 10 && showSync(`Downloading ${d} of ${n}…`)); await Store.push();
    for (const f of afterSync) { try { await f(c); } catch (e) { console.warn("after sync:", e); } }   // e.g. the monthly snapshot
    showSync();
  }
  catch (e) { console.error(e); showSync("Sync failed — will retry"); setTimeout(() => scheduleSync(0), 30000); }
}
export function showSync(msg) {
  const el = $("#sync"); if (!el) return;
  if (msg) return el.textContent = msg;
  const n = pendingCount(), c = activeConnector();
  if (PREVIEW) el.textContent = "Preview";
  else if (!c) el.textContent = "Not saved anywhere yet";
  else if (!c.isConnected()) el.textContent = `${c.name}: sign in`;
  else if (c.id === "device") el.textContent = "On this device";
  else if (!navigator.onLine) el.textContent = `Offline · ${n} to sync`;
  else el.textContent = n ? `${n} to sync` : "Synced ✓";
}
addEventListener("online", () => scheduleSync(0));
addEventListener("offline", () => showSync());
