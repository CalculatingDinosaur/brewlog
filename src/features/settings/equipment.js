/* Settings › Equipment: profiles used for expected volumes and strike temperatures, the numbers learned from your brews on each,
   equipment changes (a new profile that keeps learning what didn't change), and brews pointing at a profile that doesn't exist */
import { LEARNABLE, MIN_BREWS, missingProfiles } from "../../core/learned.js";
import { SPARGE_METHODS, effTargetIs, isAutomated, spargeMethodOf } from "../../core/process.js";
import { expectedVolumes } from "../../core/volumes.js";
import { learnedForProfile } from "../../brew.js";
import { Config } from "../../data/config.js";
import { Store } from "../../data/store.js";
import { setCurrent } from "../../editing.js";
import { S } from "../../state.js";
import { ask, toast } from "../../ui.js";
import { esc, fmt, slug } from "../../util.js";
import { cfgInput } from "../../views/settings.js";
import { qty, qtyFixed } from "../../core/units.js";
import { extend } from "../registry.js";
import { icon } from "../../icons.js";

/* what an equipment change can leave the same, and the learned values that depend on it */
const PARTS = { kettle: "Kettle & chiller", "mash tun": "Mash tun" };
const valuesOf = part => Object.keys(LEARNABLE).filter(k => LEARNABLE[k].part === part);
const USABLE = ["boil_off", "kettle_loss", "thermal_mass"];
const tableText = t => t?.length ? t.map(([f, tm]) => `${esc(qty("temperature", f, 1))} ${esc(tm)}`).join(" · ") : "";

function learnedText(k, l, s, systems) {
  if (!l || l.value == null) return `<span class="note">not yet — needs ${MIN_BREWS} brews with the readings (${l?.n || 0} so far)</span>`;
  const v = l.value, from = l.inherited ? ` <span class="note">(${l.inherited} from ${esc(systems.find(x => x.id === l.from[0])?.name || l.from[0])})</span>` : "";
  const val = k === "boil_off" ? `${fmt(v, 1)} %/hr${s.boil_size_gal ? ` <span class="note">≈ ${esc(qtyFixed("volume", v / 100 * s.boil_size_gal, 2))}/hr</span>` : ""}`
    : k === "kettle_loss" ? esc(qtyFixed("volume", v, 2)) : k === "thermal_mass" ? tableText(v) : `${fmt(v, 1)}%`;
  return `<b>${val}</b> <span class="note">from ${l.n} brew${l.n > 1 ? "s" : ""}</span>${from}`;
}
function profileText(k, s) {
  if (k === "boil_off") return s.evap_rate_pct_per_hr != null ? `${esc(s.evap_rate_pct_per_hr)} %/hr` : "–";
  if (k === "kettle_loss") return s.trub_chiller_loss_gal != null ? esc(qtyFixed("volume", s.trub_chiller_loss_gal, 2)) : "–";
  if (k === "thermal_mass") return tableText(s.thermal_mass_by_grain_temp_f) || `<span class="note">brew-day default table</span>`;
  return "";
}
function learnedHTML(s, i, systems) {
  const l = learnedForProfile(s.id) || {}, use = s.use_learned || {};
  return `<h3 class="h3">Learned from your brews <span class="note">you choose which ones the app uses</span></h3>
    <div class="learned" data-test="learned-${esc(s.id)}">
    ${Object.entries(LEARNABLE).map(([k, d]) => { const ok = l[k]?.value != null, usable = USABLE.includes(k);
      return `<div class="lrow"><div class="lname">${esc(d.label)}</div>
        <div class="lvals">${usable ? `<span class="note">Profile:</span> ${profileText(k, s)} · ` : ""}<span class="note">Learned:</span> ${learnedText(k, l[k], s, systems)}</div>
        ${usable && ok ? `<div class="btns"><label class="chk"><input type="checkbox" data-uselearn="${i}|${k}" ${use[k] ? "checked" : ""}> Use the learned value</label>
          <button class="btn sm" data-copylearn="${i}|${k}">Copy to profile</button></div>` : ""}</div>`; }).join("")}
    </div>`;
}
function changeHTML(s, i, systems) {
  const inh = s.inherits, others = systems.filter(x => x.id !== s.id);
  return `<h3 class="h3">Equipment changes</h3>
    <div class="btns"><label class="note">Continues learning from
      <select data-inhfrom="${i}"><option value="">— nothing (its own brews only)</option>${others.map(o => `<option value="${esc(o.id)}" ${inh?.from === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label></div>
    ${inh ? `<p class="note">for the parts that didn't change: ${Object.entries(PARTS).map(([p, n]) => `<label class="chk"><input type="checkbox" data-inhpart="${i}|${esc(p)}" ${valuesOf(p).every(v => (inh.values || []).includes(v)) ? "checked" : ""}> ${esc(n)}</label>`).join(" ")}</p>` : ""}
    <button class="btn sm" data-eqchange="${i}">New profile for an equipment change…</button>`;
}
function missingHTML(systems) {
  const miss = missingProfiles(Store.all(), systems), none = Store.all().filter(b => b.status === "brewed" && !b.system).length;
  return `${miss.map(m => `<div class="warnbox" data-test="missing-profile"><p class="warn">${m.n} brew${m.n > 1 ? "s use" : " uses"} “${esc(m.id)}”, which isn't a profile here.</p>
      <div class="btns"><button class="btn sm" data-misscreate="${esc(m.id)}">Create it</button>
      ${systems.length ? `<span class="note">or move them to</span> <select data-missto="${esc(m.id)}">${systems.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select><button class="btn sm" data-missmove="${esc(m.id)}">Move</button>` : ""}</div></div>`).join("")}
    ${none ? `<p class="note">${none} brewed batch${none > 1 ? "es have" : " has"} no profile, so ${none > 1 ? "they're" : "it's"} left out of learning.</p>` : ""}`;
}
/* put brews on another profile (they keep everything else) */
function moveBrews(pick, toId) {
  const ids = Store.all().filter(pick).map(b => b.id);
  for (const id of ids) { const b = Store.brew(id); b.system = toId; Store.saveLocal(b); if (S.cur?.id === id) setCurrent(Store.brew(id)); }
  return ids.length;
}
const NUMBERS = ["boil_size_gal", "batch_size_gal", "boil_min", "evap_rate_pct_per_hr", "cooling_loss_pct", "trub_chiller_loss_gal", "thermal_mass_by_grain_temp_f"];
function newProfile(name, copyFrom, extra = {}) {
  const eq = Config.get("equipment"), base = slug(name) || "equipment";
  let id = base, n = 2; while (eq.systems.some(s => s.id === id)) id = `${base}-${n++}`;
  const p = { id, name, ...Object.fromEntries(NUMBERS.filter(k => copyFrom?.[k] != null).map(k => [k, structuredClone(copyFrom[k])])), ...extra };
  eq.systems.push(p); Config.save("equipment"); return p;
}

extend("settings.section", { id: "equipment", order: 40,
  render() {
    const eq = Config.get("equipment"), systems = eq.systems;
    return `<details class="card"><summary>${icon("tools")}Equipment</summary>
      <p class="note">Used for expected volumes and strike temperatures. Profiles imported from BeerXML appear here automatically.</p>
      ${missingHTML(systems)}
      ${systems.map(s => { const i = systems.indexOf(s), ev = expectedVolumes(s);
        return `<div class="eqprof" data-test="profile-${esc(s.id)}"><h3 class="h3">${esc(s.name)} ${eq.default === s.id ? '<span class="chip">default</span>' : `<button class="btn sm" data-eqdef="${esc(s.id)}">Make default</button>`}</h3>
        <div class="grid">
          ${cfgInput("equipment", `systems.${i}.boil_size_gal`, "Pre-boil volume", { unit: "gal" })}
          ${cfgInput("equipment", `systems.${i}.boil_min`, "Boil time", { unit: "min" })}
          ${cfgInput("equipment", `systems.${i}.evap_rate_pct_per_hr`, "Boil-off", { unit: "%/hr" })}
          ${cfgInput("equipment", `systems.${i}.cooling_loss_pct`, "Cooling shrink", { unit: "%" })}
          ${cfgInput("equipment", `systems.${i}.trub_chiller_loss_gal`, "Kettle & chiller loss", { unit: "gal" })}
          ${cfgInput("equipment", `systems.${i}.batch_size_gal`, "Batch size", { unit: "gal" })}
          ${cfgInput("equipment", `systems.${i}.grain_absorption_gal_per_lb`, "Grain absorption", { unit: "gal/lb", hint: "no-sparge strike water; 0.12 is typical" })}
        </div>
        <div class="btns mt"><label class="note">Sparge <select data-eqsparge="${i}">${Object.entries(SPARGE_METHODS).map(([k, n]) => `<option value="${k}" ${k === spargeMethodOf({}, s) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          <label class="note">Recipe efficiency is my <select data-eqeff="${i}" data-test="eq-effis">${[["brewhouse", "brewhouse efficiency"], ["mash", "mash efficiency"]].map(([k, n]) => `<option value="${k}" ${k === effTargetIs(s) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <label class="chk"><input type="checkbox" data-eqauto="${i}" ${isAutomated(s) ? "checked" : ""}> Automated system (the machine runs the mash and boil)</label></div>
        ${ev ? `<p class="calc">→ ${esc(qty("volume", ev.post, 2))} post-boil, ${esc(qty("volume", ev.fermenter, 2))} into the fermenter</p>` : ""}
        ${learnedHTML(s, i, systems)}
        ${changeHTML(s, i, systems)}</div>`; }).join("") || `<p class="note">None yet — import a BeerXML recipe.</p>`}
    </details>`;
  },
  bind(m, redraw) {
    const eq = Config.get("equipment"), sys = eq.systems, again = () => redraw("Equipment"), at = v => v.split("|");
    m.querySelectorAll("[data-eqdef]").forEach(el => el.onclick = () => { eq.default = el.dataset.eqdef; Config.save("equipment"); again(); });
    m.querySelectorAll("[data-eqeff]").forEach(el => el.onchange = () => { sys[+el.dataset.eqeff].recipe_efficiency = el.value; Config.save("equipment"); toast("Saved"); });
    m.querySelectorAll("[data-eqsparge]").forEach(el => el.onchange = () => { sys[+el.dataset.eqsparge].sparge = el.value; Config.save("equipment"); toast("Saved"); });
    m.querySelectorAll("[data-eqauto]").forEach(el => el.onchange = () => { const s = sys[+el.dataset.eqauto]; if (el.checked) s.type = "automated"; else delete s.type;
      Config.save("equipment"); toast(el.checked ? `${s.name}'s brews get the simpler brew page` : "Saved"); again(); });
    m.querySelectorAll("[data-uselearn]").forEach(el => el.onchange = () => { const [i, k] = at(el.dataset.uselearn), s = sys[+i];
      s.use_learned = { ...(s.use_learned || {}), [k]: el.checked }; if (!el.checked) delete s.use_learned[k];
      Config.save("equipment"); toast(el.checked ? `Using the learned ${LEARNABLE[k].label.toLowerCase()} for ${s.name}` : `Using ${s.name}'s own ${LEARNABLE[k].label.toLowerCase()}`); again(); });
    m.querySelectorAll("[data-copylearn]").forEach(el => el.onclick = async () => { const [i, k] = at(el.dataset.copylearn), s = sys[+i], l = learnedForProfile(s.id)?.[k]?.value;
      if (l == null || !await ask(`Replace ${s.name}'s ${LEARNABLE[k].label.toLowerCase()} with the learned value?`, { ok: "Copy" })) return;
      const before = structuredClone(s[LEARNABLE[k].key]);
      s[LEARNABLE[k].key] = k === "thermal_mass" ? structuredClone(l) : Math.round(l * 100) / 100; Config.save("equipment");
      toast("Copied to the profile", 5000, { label: "Undo", fn: () => { s[LEARNABLE[k].key] = before; if (before === undefined) delete s[LEARNABLE[k].key]; Config.save("equipment"); again(); } }); again(); });
    m.querySelectorAll("[data-inhfrom]").forEach(el => el.onchange = () => { const s = sys[+el.dataset.inhfrom];
      if (el.value) s.inherits = { from: el.value, values: s.inherits?.values ?? valuesOf("kettle") }; else delete s.inherits;
      Config.save("equipment"); again(); });
    m.querySelectorAll("[data-inhpart]").forEach(el => el.onchange = () => { const [i, p] = at(el.dataset.inhpart), s = sys[+i];
      const vs = new Set(s.inherits.values || []); for (const v of valuesOf(p)) el.checked ? vs.add(v) : vs.delete(v);
      s.inherits.values = Object.keys(LEARNABLE).filter(v => vs.has(v)); Config.save("equipment"); again(); });
    m.querySelectorAll("[data-eqchange]").forEach(el => el.onclick = async () => { const s = sys[+el.dataset.eqchange];
      const name = await ask(`Name for the new profile? It starts with ${s.name}'s numbers and keeps learning from it for the parts you didn't replace.`, { input: true, value: `${s.name} (new)`, ok: "Next" });
      if (!name) return;
      const since = await ask(`First brew on the new equipment, if you've already brewed on it (YYYY-MM-DD)? Brews on ${s.name} from that day on move to the new profile. Leave empty to move none.`, { input: true, ok: "Create" });
      if (since === null) return;
      if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) { toast("Use a date like 2025-03-01"); return; }
      const p = newProfile(name, s, { inherits: { from: s.id, values: Object.keys(LEARNABLE) } });
      const n = since ? moveBrews(b => b.system === s.id && (b.date || "") >= since, p.id) : 0;
      toast(`Created ${p.name}${n ? ` and moved ${n} brew${n > 1 ? "s" : ""}` : ""}. Untick the parts you replaced under “Equipment changes”.`, 7000); again(); });
    m.querySelectorAll("[data-misscreate]").forEach(el => el.onclick = async () => { const id = el.dataset.misscreate;
      const name = await ask(`Name for the profile “${id}”? It starts with the default profile's numbers; change them to match that equipment.`, { input: true, value: id, ok: "Create" });
      if (!name) return;
      const p = newProfile(name, Config.system(eq.default)), n = p.id === id ? Store.all().filter(b => b.system === id).length : moveBrews(b => b.system === id, p.id);
      toast(`Created ${p.name} with its ${n} brew${n > 1 ? "s" : ""}`); again(); });
    m.querySelectorAll("[data-missmove]").forEach(el => el.onclick = async () => { const id = el.dataset.missmove, to = [...m.querySelectorAll("[data-missto]")].find(x => x.dataset.missto === id).value;
      if (!await ask(`Move every brew on “${id}” to ${sys.find(s => s.id === to)?.name}?`, { ok: "Move" })) return;
      const n = moveBrews(b => b.system === id, to); toast(`Moved ${n} brew${n > 1 ? "s" : ""}`); again(); });
  } });
