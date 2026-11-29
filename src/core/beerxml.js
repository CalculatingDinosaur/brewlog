import { num, r, slug } from "../util.js";
import { splitAmount } from "./migrate.js";

/* ============================================================ BeerXML import */
export function parseBeerXML(text) {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  const T = (e, t) => e.getElementsByTagName(t)[0]?.textContent?.trim() ?? null;
  const N = (e, t) => num(T(e, t));
  const kids = (e, t) => [...e.getElementsByTagName(t)];
  const L = v => v == null ? null : r(v / 3.78541, 2);
  return kids(doc, "RECIPE").map(rx => {
    const name = T(rx, "NAME") || "";
    const m = name.match(/^(\d{8})_(.+)$/); const date = m ? `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6)}` : null;
    const rest = m ? m[2] : name; const vm = rest.match(/_v(\d+(?:\.\d+)?)(.*)$/);
    const version = vm ? vm[1] : null; const base = vm ? rest.slice(0, vm.index) : rest;
    const st = rx.getElementsByTagName("STYLE")[0], w = rx.getElementsByTagName("WATER")[0], eq = rx.getElementsByTagName("EQUIPMENT")[0];
    const pretty = base.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").trim();
    const equipment = eq ? { id: slug(T(eq, "NAME") || "equipment"), name: T(eq, "NAME"), source: "BeerXML",
      batch_size_gal: L(N(eq, "BATCH_SIZE")), boil_size_gal: L(N(eq, "BOIL_SIZE")), boil_min: N(eq, "BOIL_TIME"),
      evap_rate_pct_per_hr: r(N(eq, "EVAP_RATE"), 2), cooling_loss_pct: N(eq, "COOLING_LOSS_PCT"),
      trub_chiller_loss_gal: L(N(eq, "TRUB_CHILLER_LOSS")), lauter_deadspace_gal: L(N(eq, "LAUTER_DEADSPACE")), top_up_gal: L(N(eq, "TOP_UP_WATER")) } : null;
    return {
      bx_name: name, date, version, name: pretty, key: base, equipment,
      recipe: {
        equipment: equipment?.name || null, equipment_detail: equipment,
        style: st ? { name: T(st, "NAME"), guide: T(st, "STYLE_GUIDE"), code: (T(st, "CATEGORY_NUMBER") || "") + (T(st, "STYLE_LETTER") || "") } : {},
        batch_size_gal: L(N(rx, "BATCH_SIZE")), boil_size_gal: L(N(rx, "BOIL_SIZE")), boil_min: N(rx, "BOIL_TIME"),
        efficiency_target_pct: N(rx, "EFFICIENCY"),
        fermentables: kids(rx, "FERMENTABLE").map(f => ({ name: T(f, "NAME"), lb: r(N(f, "AMOUNT") / 0.453592, 3), color_srm: N(f, "COLOR"), potential_sg: N(f, "POTENTIAL"), supplier: T(f, "SUPPLIER"), type: T(f, "TYPE") })),
        hops: kids(rx, "HOP").map(h => { const use = T(h, "USE"), t = N(h, "TIME") || 0, o = { name: T(h, "NAME"), g: r(N(h, "AMOUNT") * 1000, 1), alpha_pct: N(h, "ALPHA"), use, form: T(h, "FORM") };
          if (use === "Dry Hop") o.dry_hop_days = t ? r(t / 1440, 1) : null; else o.time_min = t; return o; }),
        miscs: kids(rx, "MISC").map(x => splitAmount({ name: T(x, "NAME"), amount: T(x, "DISPLAY_AMOUNT"), use: T(x, "USE"), type: T(x, "TYPE"), time_min: N(x, "TIME") })),
        yeasts: kids(rx, "YEAST").map(y => ({ name: T(y, "NAME"), lab: T(y, "LABORATORY"), product_id: (T(y, "PRODUCT_ID") || "").replace(/^[\s-]+|[\s-]+$/g, "") || null, form: T(y, "FORM"), attenuation_pct: N(y, "ATTENUATION") })),
        mash_profile: T(rx.getElementsByTagName("MASH")[0] || rx, "NAME"),
        mash_steps: kids(rx, "MASH_STEP").map(s => ({ name: T(s, "NAME"), temp_f: r(N(s, "STEP_TEMP") * 9 / 5 + 32, 1), time_min: N(s, "STEP_TIME"), infuse_gal: r(N(s, "INFUSE_AMOUNT") / 3.78541, 2) })),
        est: { og: num((T(rx, "EST_OG") || "").replace("SG", "")), fg: num((T(rx, "EST_FG") || "").replace("SG", "")), ibu: num((T(rx, "IBU") || "").split(" ")[0]), ibu_method: T(rx, "IBU_METHOD") || null, srm: num((T(rx, "EST_COLOR") || "").split(" ")[0]), abv_pct: num((T(rx, "EST_ABV") || "").replace("%", "")) },
      },
      sparge_temp_f: (m => m && N(m, "SPARGE_TEMP") != null ? r(N(m, "SPARGE_TEMP") * 9 / 5 + 32, 1) : null)(rx.getElementsByTagName("MASH")[0]),
      water_profile: w ? { name: T(w, "NAME"), ca: N(w, "CALCIUM"), mg: N(w, "MAGNESIUM"), na: N(w, "SODIUM"), cl: N(w, "CHLORIDE"), so4: N(w, "SULFATE"), hco3: N(w, "BICARBONATE") } : null,
      mash_salts: Object.fromEntries(kids(rx, "MISC").filter(x => T(x, "USE") === "Mash").map(x => {
        const n = (T(x, "NAME") || "").toLowerCase(), amt = N(x, "AMOUNT");
        const k = /gypsum/.test(n) ? "gypsum" : /chloride/.test(n) ? "cacl2" : /epsom/.test(n) ? "epsom" : /baking soda/.test(n) ? "baking_soda" : /chalk/.test(n) ? "chalk" : /lactic/.test(n) ? "lactic_ml" : null;
        return k ? [k, r(amt * 1000, 2)] : null; }).filter(Boolean)),
    };
  });
}
/* Expected volumes from an equipment profile (BeerXML convention: evaporation is % of boil volume per hour) */
