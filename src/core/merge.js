/* Three-way merge for brew/config JSON. Pure.
   base = the version both devices last agreed on, local = this device, remote = Dropbox.
   - Objects merge key by key. A side that didn't change a value takes the other side's change.
   - Arrays changed on both sides are combined: additions from both are kept and removals from either are honored.
     (An item edited on both sides can show up twice; that's rare and visible, never lost.)
   - A plain value changed differently on both sides is a conflict: the result keeps local, and the conflict is reported.
   - With no base (older copies), a value missing on one side is filled from the other rather than called a conflict. */
const isObj = v => v != null && typeof v === "object" && !Array.isArray(v);
const key = v => JSON.stringify(v);
const same = (a, b) => key(a) === key(b);
const empty = v => v == null || v === "";

export function merge3(base, local, remote) {
  const conflicts = [];
  const go = (b, l, r, path) => {
    if (same(l, r)) return l;
    if (b !== undefined && same(l, b)) return r;
    if (b !== undefined && same(r, b)) return l;
    if (b === undefined && empty(l)) return r;
    if (b === undefined && empty(r)) return l;
    if (isObj(l) && isObj(r)) {
      const bo = isObj(b) ? b : undefined, out = {};
      for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;   // never copy keys that could alter objects' prototypes
        if (k === "updated_at") { out[k] = [l[k], r[k]].filter(Boolean).sort().at(-1) ?? null; continue; }
        const v = go(bo ? bo[k] : undefined, l[k], r[k], [...path, k]);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (Array.isArray(l) && Array.isArray(r)) {
      const bs = new Set((Array.isArray(b) ? b : []).map(key)), ls = new Set(l.map(key)), rs = new Set(r.map(key));
      return [...r.filter(x => ls.has(key(x)) || !bs.has(key(x))), ...l.filter(x => !rs.has(key(x)) && !bs.has(key(x)))];
    }
    conflicts.push({ path, local: l, remote: r });
    return l;
  };
  return { value: go(base, local, remote, []), conflicts };
}
/* Put the remote side's values back for the listed conflicts */
export function takeRemote(value, conflicts) {
  for (const c of conflicts) {
    if (!c.path.length) return structuredClone(c.remote);
    let o = value; for (const k of c.path.slice(0, -1)) o = o[k];
    o[c.path.at(-1)] = structuredClone(c.remote);
  }
  return value;
}
export function describeConflicts(conflicts, max = 5) {
  const show = v => v == null ? "empty" : typeof v === "object" ? "(changed)" : String(v);
  const lines = conflicts.slice(0, max).map(c => `• ${c.path.join(" › ") || "whole file"}: this device ${show(c.local)}, Dropbox ${show(c.remote)}`);
  if (conflicts.length > max) lines.push(`• …and ${conflicts.length - max} more`);
  return lines.join("\n");
}
