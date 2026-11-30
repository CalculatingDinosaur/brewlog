/* Monthly snapshots: once a month, after a sync, a full backup goes to backups/brewlog-YYYY-MM.json in your storage
   (the same format as Settings › Storage › Back up, so restoring one is "Restore or import…"). The newest ones are kept
   (Settings › Storage; 12 unless you change it, 0 for none); older snapshots are removed. */
import { Config } from "./config.js";
import { makeBackup } from "./backup.js";
import { lsGet, lsSet } from "../util.js";

export const SNAPSHOT_FOLDER = "backups";
const month = (d = new Date()) => d.toISOString().slice(0, 7);
export const snapshotPath = m => `${SNAPSHOT_FOLDER}/brewlog-${m}.json`;
export const keepSnapshots = () => { const k = Config.get("brewday").snapshots_keep; return Number.isFinite(k) && k >= 0 ? Math.min(120, Math.floor(k)) : 12; };

/* which snapshot files to remove: everything past the newest `keep` (names sort by month) */
export function snapshotsToRemove(paths, keep) {
  const ours = paths.filter(p => /^backups\/brewlog-\d{4}-\d{2}\.json$/.test(p)).sort().reverse();
  return ours.slice(keep);
}

export async function monthlySnapshot(c, now = new Date()) {
  const keep = keepSnapshots(), m = month(now);
  if (!keep || lsGet("snapMonth", null) === m) return;   // off, or already done this month
  const have = (await c.list(SNAPSHOT_FOLDER)).map(f => f.path);
  if (!have.includes(snapshotPath(m))) { await c.write(snapshotPath(m), makeBackup(), {}); have.push(snapshotPath(m)); }
  for (const p of snapshotsToRemove(have, keep)) await c.remove(p, {});
  lsSet("snapMonth", m);
}
