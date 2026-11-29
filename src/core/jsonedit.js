/* Editing a brew's JSON by hand (Settings › Advanced): check the edited text before it's saved, and list what changed. Pure.
   A hand edit must still be a valid brew, and may not change what ties files together (id, schema). */
import { checkFile } from "./schemacheck.js";

/* text: what's in the editor; original: the brew as it was; others: index entries of the other brews (for batch numbers)
   returns { value, problems: [] (blocking), warnings: [], changes: [{ path, from, to }] } */
export function checkBrewEdit(text, original, others = []) {
  let value;
  try { value = JSON.parse(text); }
  catch (e) { return { value: null, problems: [`Not valid JSON: ${e.message}`], warnings: [], changes: [] }; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { value: null, problems: ["The brew must be one { … } object"], warnings: [], changes: [] };
  const problems = [];
  if (value.id !== original.id) problems.push(`id can't change (it links this brew's file, splits and repitches): keep "${original.id}"`);
  if (value.schema !== original.schema) problems.push(`schema can't change: keep "${original.schema}"`);
  if (!problems.length) problems.push(...checkFile("brew", value).slice(0, 12));
  const warnings = [];
  if (value.batch != null && value.batch !== original.batch) {
    const clash = others.find(e => e.id !== original.id && e.batch === value.batch);
    if (clash) warnings.push(`Batch #${value.batch} is already used by ${clash.name}${clash.date ? " (" + clash.date + ")" : ""}`);
  }
  return { value: problems.length ? null : value, problems, warnings, changes: problems.length ? [] : diffPaths(original, value) };
}

/* every value that differs between a and b, by path ("knockout.og", "notes.2"); objects and arrays are walked, values compared */
export function diffPaths(a, b, path = "", out = []) {
  const isObj = x => x !== null && typeof x === "object";
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === "updated_at") continue;                          // set on every save anyway
      diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path: path || "(whole brew)", from: a, to: b });
  return out;
}

/* a change as one short line: "knockout.og: 1.054 → 1.056" */
export function changeLine(c) {
  const show = v => v === undefined ? "(none)" : (s => s.length > 40 ? s.slice(0, 37) + "…" : s)(JSON.stringify(v));
  return `${c.path}: ${show(c.from)} → ${show(c.to)}`;
}
