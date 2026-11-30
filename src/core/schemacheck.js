/* Checking a file against its schema before the app uses it. Pure.
   Supports the JSON Schema keywords BrewLog's schemas use: type, properties, patternProperties, required, additionalProperties, items, prefixItems,
   enum, const, pattern, minimum, maximum, exclusiveMinimum, minLength, maxLength, minItems, maxItems.
   Anything read from storage, a backup or an import is checked: a malformed or tampered file is set aside, never shown. */
import { SCHEMAS } from "./schemas.js";

const typeOf = v => v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
const typeOk = (v, t) => t === "number" ? typeof v === "number" && Number.isFinite(v) : t === typeOf(v);
const DANGEROUS = new Set(["__proto__", "constructor", "prototype"]);

/* returns a list of problems ("" path = top level); empty means the value fits */
export function schemaProblems(schema, value, path = "", out = [], limit = 20) {
  const add = msg => { if (out.length < limit) out.push(`${path || "(top)"}: ${msg}`); };
  if (!schema || typeof schema !== "object") return out;
  if (schema.type) {
    const ts = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!ts.some(t => typeOk(value, t))) { add(`should be ${ts.join(" or ")}`); return out; }
  }
  if ("const" in schema && value !== schema.const) add(`should be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) add(`should be one of ${schema.enum.map(x => JSON.stringify(x)).join(", ")}`);
  if (typeof value === "string") {
    if (schema.minLength != null && value.length < schema.minLength) add("is too short");
    if (schema.maxLength != null && value.length > schema.maxLength) add("is too long");
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) add("has the wrong format");
  }
  if (typeof value === "number") {
    if (schema.minimum != null && value < schema.minimum) add(`should be at least ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) add(`should be at most ${schema.maximum}`);
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) add(`should be more than ${schema.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) add("has too few items");
    if (schema.maxItems != null && value.length > schema.maxItems) add("has too many items");
    value.forEach((v, i) => {
      const s = schema.prefixItems?.[i] ?? schema.items;
      if (s) schemaProblems(s, v, `${path}[${i}]`, out, limit);
    });
  } else if (value && typeof value === "object") {
    for (const k of schema.required || []) if (value[k] === undefined) add(`is missing ${k}`);
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;          // as in JSON: a key holding undefined is simply absent
      const p = path ? `${path}.${k}` : k;
      if (DANGEROUS.has(k)) { add(`has a forbidden key ${k}`); continue; }
      const pat = schema.patternProperties && Object.entries(schema.patternProperties).find(([re]) => new RegExp(re).test(k));
      if (schema.properties && k in schema.properties) schemaProblems(schema.properties[k], v, p, out, limit);
      else if (pat) schemaProblems(pat[1], v, p, out, limit);
      else if (schema.additionalProperties === false) { if (out.length < limit) out.push(`${p}: isn't allowed here`); }
      else if (typeof schema.additionalProperties === "object") schemaProblems(schema.additionalProperties, v, p, out, limit);
    }
  }
  return out;
}
/* name: "brew", "index", "vessels", "equipment", "water", "brewday-defaults", "ph-model", "water-guide" */
export function checkFile(name, value) { return schemaProblems(SCHEMAS[name], value); }
export const CONFIG_SCHEMA_NAMES = { vessels: "vessels", equipment: "equipment", water: "water", brewday: "brewday-defaults", "ph-model": "ph-model", "water-guide": "water-guide" };
