/* Safe HTML templates: html`<b>${name}</b>` escapes every value; values that are already safe HTML are wrapped
   with raw(), and arrays are joined. Use it for new screens; older screens call esc() on each value. */
import { esc } from "./util.js";

const SAFE = Symbol("safe-html");
export function raw(s) { return { [SAFE]: String(s ?? "") }; }
function part(v) {
  if (v == null || v === false) return "";
  if (Array.isArray(v)) return v.map(part).join("");
  if (typeof v === "object" && SAFE in v) return v[SAFE];
  return esc(v);
}
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return raw(out);
}
/* the string inside an html`` result, for assigning to innerHTML */
export function htmlString(h) { return typeof h === "object" && h && SAFE in h ? h[SAFE] : esc(h); }
