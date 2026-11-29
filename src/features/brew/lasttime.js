/* "Last time": the previous brew of this recipe, what it missed, and arithmetic adjustments for this one */
import { lastTime } from "../../core/brewplan.js";
import { Config } from "../../data/config.js";
import { S } from "../../state.js";
import { esc } from "../../util.js";
import { extend } from "../registry.js";

/* ---------- Last time ---------- */
export function lastTimeHTML(prev) {
  const lt = lastTime(prev, Config.get("ph-model"));
  if (!lt) return "";
  const t = lt.tasting;
  return `<details class="lasttime" data-test="last-time" ${S.cur?.status === "planned" ? "open" : ""}><summary class="note">Last time: <b>${esc(prev.date)}</b>${prev.version ? " v" + esc(prev.version) : ""}${lt.favorite ? " ★" : ""}${lt.tweaks.length ? ` · ${lt.tweaks.length} suggestion${lt.tweaks.length > 1 ? "s" : ""}` : ""}</summary>
    ${lt.misses.length ? `<ul class="lt">${lt.misses.map(x => `<li class="${x.ok ? "ok" : "miss"}">${esc(x.text)}</li>`).join("")}</ul>` : `<p class="note">No targets recorded to compare against.</p>`}
    ${t ? `<p class="note">Tasting ${esc(t.date)}: ${t.overall ? "★".repeat(t.overall) + "☆".repeat(5 - t.overall) : ""}${t.again ? ` · brew again: ${esc(t.again)}` : ""}${t.notes ? ` · “${esc(t.notes)}”` : ""}</p>` : ""}
    ${lt.notes.length ? `<p class="note">Notes: ${lt.notes.map(n => `“${esc(n)}”`).join(" ")}</p>` : ""}
    ${lt.tweaks.length ? `<div class="tweaks"><b>For this batch</b><ul>${lt.tweaks.map(x => `<li>${esc(x.text)}</li>`).join("")}</ul><p class="note">Straight arithmetic on last time's numbers — check them against any recipe changes.</p></div>` : ""}
  </details>`;
}

extend("brew.header", { id: "last-time", render: ({ prev }) => prev ? lastTimeHTML(prev) : "" });
