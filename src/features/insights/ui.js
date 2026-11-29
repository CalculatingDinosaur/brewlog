/* Small building blocks shared by the Insights sections: number formats, KPI tiles, tables, bars, charts */
import { esc } from "../../util.js";

export const f1 = (v, d = 1) => v == null || !Number.isFinite(+v) ? "–" : (+v).toFixed(d);
export const sgn = (v, d = 1) => { if (v == null) return "–"; const t = Math.abs(v).toFixed(d), z = +t === 0; return (z ? "±" : v > 0 ? "+" : "−") + t; };
export const sgPts = p => (1 + p / 1000).toFixed(3);
export const hm = m => m == null ? "–" : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
export const pc = v => v == null ? "–" : Math.round(100 * v) + "%";
export const insKpi = (l, v, p) => `<div class="kpi"><div class="l">${esc(l)}</div><div class="v">${v}</div><div class="p">${p || ""}</div></div>`;
export const insBar = (v, max, cls = "") => `<span class="ibar ${cls}"><i style="width:${max ? Math.max(0, Math.min(100, 100 * v / max)).toFixed(1) : 0}%"></i></span>`;
export const insTable = (head, rows, test = "") => `<div class="tscroll"><table ${test ? `data-test="${test}"` : ""}><tr>${head.map(h => `<th class="${h[1] || ""}">${h[0]}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
export const insOpener = id => id ? `data-open="${esc(id)}"` : "";
/* tiny bar chart (one bar per year) */
export function insSpark(vals, w = 110, h = 22) {
  const max = Math.max(...vals, 0); if (!max) return "";
  const bw = w / vals.length;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${vals.map((v, i) => v ? `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${(h - h * v / max).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${(h * v / max).toFixed(1)}"/>` : "").join("")}</svg>`;
}
/* predicted vs measured pH scatter */
export function insScatter(pts, lo = 4.9, hi = 6.0, size = 220) {
  const p = v => ((v - lo) / (hi - lo) * size).toFixed(1), q = v => (size - (v - lo) / (hi - lo) * size).toFixed(1);
  return `<svg class="scatter" viewBox="-34 -8 ${size + 42} ${size + 42}" width="100%" style="max-width:300px" role="img" aria-label="Predicted versus measured mash pH">
    <rect x="0" y="0" width="${size}" height="${size}" class="bg"/><line x1="0" y1="${size}" x2="${size}" y2="0" class="diag"/>
    ${[5.0, 5.2, 5.4, 5.6, 5.8].map(t => `<text x="${p(t)}" y="${size + 14}" text-anchor="middle">${t.toFixed(1)}</text><text x="-4" y="${q(t)}" dy="3" text-anchor="end">${t.toFixed(1)}</text>`).join("")}
    <text x="${size / 2}" y="${size + 28}" text-anchor="middle">predicted (before correction)</text><text transform="translate(-28 ${size / 2}) rotate(-90)" text-anchor="middle">measured</text>
    ${pts.map(x => `<circle cx="${p(Math.max(lo, Math.min(hi, x.pred)))}" cy="${q(Math.max(lo, Math.min(hi, x.meas)))}" r="3" class="${x.excluded ? "ex" : ""}"><title>${esc(x.name)} ${esc(x.date)}: predicted ${x.pred.toFixed(2)}, measured ${x.meas.toFixed(2)}</title></circle>`).join("")}
  </svg>`;
}
export const insErr = e => `<p class="warn">Couldn't work this out: ${esc(e.message)}</p>`;
export const insEmpty = what => `<p class="note">Not enough ${what} in the brews you've selected yet.</p>`;
