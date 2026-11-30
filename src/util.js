import { LS } from "./env.js";
import { toast } from "./ui.js";

/* ============================================================ tiny utils */
export const $ = (s, el = document) => el.querySelector(s);
/* a brew's version beside its name: "(v1.0)", set apart in a lighter style (.ver) */
export const verHTML = v => v ? ` <span class="ver">(v${esc(v)})</span>` : "";
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
export const num = v => { if (v === "" || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
export const r = (v, d = 1) => v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d;
export const fmt = (v, d = 1) => v == null ? "–" : (+v).toFixed(d);
export const fsg = v => v == null ? "–" : (+v).toFixed(3);
export const today = () => new Date().toISOString().slice(0, 10);
export const hhmm = (d = new Date()) => d.toTimeString().slice(0, 5);
export const slug = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");
/* Recipe-name key for matching rebrews. `aliases` (Settings › brew-day defaults) maps spelling variants: { "colour": "color" } */
/* Name aliases (Settings › Name aliases): an entry whose left side is a whole brew name links that name to another
   ("house pale" → "Pale Ale (House)"); otherwise each entry swaps a word wherever it appears ("colour" → "Color").
   Used only when comparing names; what's shown never changes. */
const aliasKey = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const applyAliases = (s, aliases = {}) => {
  const whole = Object.entries(aliases || {}).find(([k]) => aliasKey(k) && aliasKey(k) === aliasKey(s));
  if (whole) return whole[1];
  return Object.entries(aliases || {}).reduce((t, [k, v]) => t.replace(new RegExp(`(^|[^\\w])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "gi"), (m, pre) => pre + v), s || "");
};
export const normName = (s, aliases = {}) => applyAliases(s, aliases).toLowerCase().replace(/[^a-z0-9]/g, "");
const BAD_KEY = k => k === "__proto__" || k === "constructor" || k === "prototype";
export function getp(o, p) { return p.split(".").reduce((a, k) => a == null || BAD_KEY(k) ? undefined : a[k], o); }
export function setp(o, p, v) {
  const ks = p.split("."); if (ks.some(BAD_KEY)) throw new Error("bad path " + p);
  let n = o; ks.slice(0, -1).forEach(k => { if (n[k] == null || typeof n[k] !== "object") n[k] = {}; n = n[k]; }); n[ks.at(-1)] = v;
}
export function lsGet(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch { return d; } }
export function lsSet(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { toast("Phone storage full: " + e.message); } }
