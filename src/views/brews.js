import { srmColor } from "../core/recipe.js";
import { daysBetween, servingNow, sinceText } from "../core/taps.js";
import { B } from "../core/brewmath.js";
import { newBrewFrom, previousOf, titleOf } from "../brew.js";
import { icon } from "../icons.js";
import { parseBeerXML } from "../core/beerxml.js";
import { Config } from "../data/config.js";
import { Store } from "../data/store.js";
import { commit, setCurrent } from "../editing.js";
import { go } from "../nav.js";
import { openCard } from "./settings.js";
import { S } from "../state.js";
import { ask, toast } from "../ui.js";
import { $, esc, fmt, fsg, lsGet, lsSet, today, verHTML } from "../util.js";

/* what's pouring from a brew in the list (its serving history lives in the brew file) */
const pouring = e => servingNow(Store.cached(e.id));
const tapLine = e => pouring(e).map(s => `${s.kind === "bottles" ? "bottled" : s.tap ? "on " + esc(s.tap) : "on tap"} · ${daysBetween(s.on, today()) ? sinceText(daysBetween(s.on, today())) : "today"}`).join(", ");
/* "2026-06-01", or "Aug 2005" when only the month is known */
export function showDate(e) {
  if (!e.date) return "undated";
  if (e.date_precision === "month") return new Date(e.date + "T12:00:00").toLocaleString("en-US", { month: "short", year: "numeric" });
  if (e.date_precision === "year") return e.date.slice(0, 4);
  return e.date;
}

/* ---- brew list ---- */
const sysName = id => Config.get("equipment").systems.find(s => s.id === id)?.name || id;
export function viewBrews() {
  const q = lsGet("q", ""), flt = lsGet("filter", "all");
  const list = Store.index.brews.filter(e => (!q || (e.name + (e.version ? ` v${e.version} (v${e.version})` : "") + " " + (e.date || "") + " #" + (e.batch ?? "")).toLowerCase().includes(q.toLowerCase()))
      && (flt === "all" || (flt === "fav" && e.favorite) || (flt === "planned" && e.status !== "brewed") || (flt === "tap" && pouring(e).length)))
    .sort((a, c) => (c.date || "").localeCompare(a.date || ""));
  const chip = (k, l) => `<button class="btn sm ${flt === k ? "pri" : ""}" data-flt="${k}">${l}</button>`;
  $("#main").innerHTML = `
    <div class="btns" style="margin-bottom:10px">
      <button class="btn pri" id="newbx">${icon("import")}Import BeerXML</button>
      <button class="btn gh" id="newblank">${icon("pencil")}Blank</button>
    </div>
    <input class="search" id="q" placeholder="Search ${Store.index.brews.length} brews…" value="${esc(q)}">
    <div class="btns" style="margin-bottom:10px">${chip("all", "All")}${chip("fav", "★ Favorites")}${chip("planned", "Planned")}${chip("tap", "On tap")}</div>
    <div class="card list">${list.slice(0, 400).map(e => `
      <div class="item" data-id="${esc(e.id)}">
        <span class="swatch" ${srmColor(e.srm) ? `style="background:${srmColor(e.srm)}" title="${esc(Math.round(e.srm))} SRM"` : 'data-none="1"'}></span>
        <div class="t"><b>${e.favorite ? '<span class="star">★</span> ' : ""}${esc(e.name)}${verHTML(e.version)}</b>
          <span>${e.batch ? "#" + esc(e.batch) + " · " : ""}${esc(showDate(e))}${e.system ? " · " + esc(sysName(e.system)) : ""}${e.status && e.status !== "brewed" ? " · " + esc(e.status) : ""}${Store.pending.includes(e.id) ? " · ⟳" : ""}</span>${tapLine(e) ? `<span class="ontap" data-test="ontap">${tapLine(e)}</span>` : ""}</div>
        <div class="n">${e.og ? `${fsg(e.og)}${e.fg ? " → " + fsg(e.fg) : ""}` : ""}<br>${e.og && e.fg ? `<b>${fmt(B.abv(e.og, e.fg), 1)}%</b> ABV` : e.mash_eff ? fmt(e.mash_eff, 0) + "% mash" : ""}</div>
      </div>`).join("") || `<p class="note">No brews match.</p>`}</div>
    ${Store.bin.length ? `<p class="note" data-test="bin-note">${icon("trash")} ${Store.bin.length} deleted brew${Store.bin.length > 1 ? "s" : ""} in the recycling bin <button class="btn sm" id="tobin">Open the bin</button></p>` : ""}`;
  $("#tobin")?.addEventListener("click", () => { go("settings"); openCard("Recycling bin"); });
  $("#q").oninput = e => { lsSet("q", e.target.value); clearTimeout(viewBrews.t); viewBrews.t = setTimeout(() => { viewBrews(); const i = $("#q"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $("#main").querySelectorAll("[data-flt]").forEach(el => el.onclick = () => { lsSet("filter", el.dataset.flt); viewBrews(); });
  $("#main").querySelectorAll(".item").forEach(el => el.onclick = () => openBrew(el.dataset.id));
  $("#newbx").onclick = () => pickFile(".xml", importBeerXML);
  $("#newblank").onclick = async () => { const name = await ask("Beer name?", { input: true, ok: "Create" }); if (!name) return;
    const b = newBrewFrom({ name, key: name, date: today() }); Store.saveLocal(b); setCurrent(b); S.prev = await previousOf(b); go("brew"); };
}
export async function openBrew(id) {
  const b = await Store.fetchBrew(id); if (!b) return toast("Couldn't load that brew offline");
  setCurrent(b); S.prev = await previousOf(b); go("brew");
}
/* files you pick are read only up to a sane size: a backup of thousands of brews is a few MB */
export function pickFile(accept, cb, maxBytes = 50 * 1024 * 1024) {
  const f = $("#filepick"); f.accept = accept;
  f.onchange = async () => { const file = f.files[0]; f.value = ""; if (!file) return; if (file.size > maxBytes) return toast("That file is too large to be a BrewLog file"); cb(await file.text(), file.name); };
  f.click();
}
export function importBeerXML(text) {
  let recs; try { recs = parseBeerXML(text); } catch (e) { return toast("Not a BeerXML file"); }
  if (!recs.length) return toast("No recipes in that file");
  const choose = recs.length === 1 ? Promise.resolve(recs[0]) : new Promise(res => {
    $("#main").innerHTML = `<div class="card"><h2>Which recipe?</h2><div class="list">${recs.map((x, i) => `<div class="item" data-i="${i}"><div class="t"><b>${esc(x.name)}${verHTML(x.version)}</b><span>${esc(x.date || "")} · ${x.recipe.fermentables.length} grains · ${x.recipe.hops.length} hops</span></div></div>`).join("")}</div></div>`;
    $("#main").querySelectorAll(".item").forEach(el => el.onclick = () => res(recs[+el.dataset.i]));
  });
  choose.then(async x => {
    // remember equipment from BeerSmith so expected volumes work for future brews too
    if (x.equipment && !Config.get("equipment").systems.some(s => s.id === x.equipment.id)) {
      const eq = Config.get("equipment"); eq.systems.push(x.equipment); if (!eq.default) eq.default = x.equipment.id; Config.save("equipment");
      toast(`Saved equipment “${x.equipment.name}” to Settings`, 3500);
    }
    const b = newBrewFrom(x);
    /* the same recipe on the same date is the same brew: update it rather than add a second one */
    const key = e => `${e.date}|${(e.name || "").trim().toLowerCase()}|${e.version || ""}`;
    const existing = Store.index.brews.find(e => key(e) === key(b));
    if (existing) {
      if (!await ask(`${titleOf(b)} on ${b.date} is already in your log. Update its recipe from this BeerXML? Your brew-day entries are kept.`, { ok: "Update recipe", cancel: "Just open it" })) return openBrew(existing.id);
      const old = await Store.fetchBrew(existing.id); setCurrent(old);
      S.cur.recipe = b.recipe; S.cur.source = { ...(S.cur.source || { kind: "beerxml" }), beerxml_name: x.bx_name || null };
      S.cur.knockout = S.cur.knockout || {}; S.cur.knockout.expected = S.cur.knockout.expected || {};
      if (S.cur.knockout.expected.gal == null) S.cur.knockout.expected.gal = b.knockout.expected.gal;
      commit();
    } else { setCurrent(b); Store.saveLocal(b); }
    S.prev = await previousOf(S.cur); toast("Recipe imported"); go("brew");
  });
}
