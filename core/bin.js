/* Recycling bin: a deleted brew is kept whole in trash/<id>.json (next to brews/ in your storage) until you restore it
   or delete it for good, so a delete can always be taken back, from any device. Pure. */
import { idFromPath } from "./syncplan.js";

export const BIN_FOLDER = "trash";
export const binPath = id => `${BIN_FOLDER}/${id}.json`;

/* what goes in the bin: the brew as it was, where it lived, and when it was deleted */
export function binEntry(brew, path, now = new Date()) {
  return { schema: "brewlog/bin@1", id: brew.id, deleted_at: now.toISOString(), path: path ?? null, brew };
}

/* listing: [{ path, rev }] of trash/ in storage; ids: what's in the bin here; revs: path → version last seen; busy: ids with bin changes not yet sent
   returns: download — bin files new or changed in storage
            gone — ids this device had seen in storage's bin that are no longer there (restored or emptied on another device) */
export function planBinPull(listing, { ids = [], revs = {}, busy = [] } = {}) {
  const wait = new Set(busy), listed = new Set(listing.map(f => idFromPath(f.path)));
  const download = listing.filter(f => !wait.has(idFromPath(f.path)) && revs[f.path] !== f.rev);
  const gone = ids.filter(id => !wait.has(id) && !listed.has(id) && revs[binPath(id)]);
  return { download, gone };
}

/* newest first, for the bin's list */
export const binOrder = list => [...list].sort((a, c) => (c.deleted_at || "").localeCompare(a.deleted_at || ""));
