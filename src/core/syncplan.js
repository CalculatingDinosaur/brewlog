/* Deciding what a sync must do, from one folder listing. Pure, so it is tested without any storage service.
   A brew file's name is its id: brews/<year>/<id>.json */

export function idFromPath(path) { return path.split("/").pop().replace(/\.json$/, ""); }

/* listing: [{ path, rev }] of every brew file in storage
   state:   { revs: path → rev last seen, paths: id → path, pending: ids changed here, have: Set of ids here, deleted: [{ id }] deleted here }
   returns: download — files new or changed in storage (and not changed here; those are merged when pushed)
            goneRemotely — ids deleted in storage that this device had synced and hasn't changed since
            unsynced — ids here that storage has never had (to upload) */
export function planPull(listing, { revs = {}, paths = {}, pending = [], have = new Set(), deleted = [] } = {}) {
  const pend = new Set(pending), del = new Set(deleted.map(d => d.id)), listed = new Set();
  const download = [];
  for (const f of listing) {
    const id = idFromPath(f.path); listed.add(id);
    if (del.has(id) || pend.has(id)) continue;
    if (have.has(id) && revs[f.path] === f.rev && (!paths[id] || paths[id] === f.path)) continue;
    download.push(f);
  }
  const goneRemotely = [], unsynced = [];
  for (const id of have) {
    if (listed.has(id)) continue;
    const p = paths[id];
    if (p && revs[p] && !pend.has(id)) goneRemotely.push(id);
    else if (!p || !revs[p]) unsynced.push(id);
  }
  return { download, goneRemotely, unsynced };
}
