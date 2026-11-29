import { r } from "../util.js";

/* ---- vessels: cylinder math ---- */
export const V = {
  inchesFor: (v, gal) => v && gal != null ? gal * 231 / (Math.PI * v.radius_in ** 2) + (v.offset_in || 0) : null,
  gallonsFor: (v, inches) => v && inches != null ? Math.max(0, inches - (v.offset_in || 0)) * Math.PI * v.radius_in ** 2 / 231 : null,
  capacity: v => v?.height_in ? Math.PI * v.radius_in ** 2 * v.height_in / 231 : null,
};

export function expectedVolumes(eq, boilMin) {
  if (!eq?.boil_size_gal) return null;
  const pre = eq.boil_size_gal, mins = boilMin ?? eq.boil_min ?? 60;
  const boiloff = pre * (eq.evap_rate_pct_per_hr || 0) / 100 * mins / 60;
  const post = pre - boiloff;
  const cooling = post * (eq.cooling_loss_pct || 0) / 100;
  const trub = eq.trub_chiller_loss_gal || 0;
  return { pre: r(pre, 2), boiloff: r(boiloff, 2), post: r(post, 2), cooling: r(cooling, 2), trub: r(trub, 2), fermenter: r(post - cooling - trub, 2) };
}
