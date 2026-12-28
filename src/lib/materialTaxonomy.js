// 23.12: "In the Super Admin Dashboard dropdown selections, I should be able to add the
// material types and then add the sub group. I should also be able to link the existing
// material types with the subgroup and once I select a material type, only those subgroup
// should be appearing in the dropdown selection. Similarly the specialty should also be
// linked to the material type and the subgroup."
//
// Material Type → Sub Group → Speciality. Each level belongs to the one above it in two
// ways, and the pickers offer the union:
//   • an item in the catalogue already carries the pair (linked automatically — saving
//     an item IS the link, so nothing has to be kept in step), or
//   • the Super Admin linked it by hand under Dashboard → Drop-down selections.
//
// Hand links live in the purchase blob (module 6) beside the items they describe, because
// the PAdmin Item Master — where the pickers are used — reads that blob and not the sales
// one:
//   purchase.materialTaxonomy = { types: ['FILM', …], subGroups: { 'film': ['AF BOPP', …] } }
//   purchase.specialtyLinks   = { 'film|af bopp': ['Antifog', …] }   (lib/specialtyLinks.js)
// Keys are lower-cased so FILM and Film are one material type.

import { linkKey } from './specialtyLinks.js';

const s = (v) => String(v == null ? '' : v).trim();
const k = (v) => s(v).toLowerCase();
const arr = (v) => (Array.isArray(v) ? v : []);
const byName = (a, b) => a.localeCompare(b);

/** Distinct, trimmed, case-insensitive (first spelling wins), sorted. */
export function uniqNames(list) {
  const m = new Map();
  (list || []).forEach((v) => { const t = s(v); if (t && !m.has(k(t))) m.set(k(t), t); });
  return [...m.values()].sort(byName);
}

/** The hand-kept part of the taxonomy, normalised however it was stored. */
export function taxonomyOf(purchase) {
  const t = (purchase && purchase.materialTaxonomy) || {};
  const subGroups = {};
  const raw = t.subGroups && typeof t.subGroups === 'object' ? t.subGroups : {};
  Object.keys(raw).forEach((key) => {
    const list = uniqNames(arr(raw[key]));
    if (list.length) subGroups[k(key)] = list;
  });
  return { types: uniqNames(arr(t.types)), subGroups };
}

/**
 * One row per item code — the Item Master's own row first, then the approved-supplier
 * rows for codes only they carry — so an item supplied by three suppliers counts once.
 */
export function catalogueItems(purchase) {
  const out = [];
  const seen = new Set();
  const take = (r) => {
    if (!r) return;
    const code = s(r.itemCode || r.code);
    if (code) { if (seen.has(code)) return; seen.add(code); }
    out.push(r);
  };
  arr(purchase && purchase.itemsExtra).forEach(take);
  arr(purchase && purchase.asl).forEach(take);
  return out;
}

/** Every material type: those items carry plus those the Super Admin added. */
export function materialTypesOf(rows, tax) {
  return uniqNames([...arr(rows).map((r) => r && r.materialType), ...((tax && tax.types) || [])]);
}

/** Every sub group anywhere: on items, or linked by hand under any material type. */
export function allSubGroupsOf(rows, tax) {
  const hand = Object.values((tax && tax.subGroups) || {}).flat();
  return uniqNames([...arr(rows).map((r) => r && r.subGroup), ...hand]);
}

/** Every speciality anywhere: on items, or linked by hand to any pair. */
export function allSpecialtiesOf(rows, links) {
  const hand = Object.values(links || {}).flat();
  return uniqNames([...arr(rows).map((r) => r && r.specialty), ...hand]);
}

/** `{ subGroup: itemCount }` — the sub groups items already carry under this material type. */
export function subGroupsUsedUnder(rows, materialType) {
  const out = {};
  arr(rows).forEach((r) => {
    if (!r || k(r.materialType) !== k(materialType)) return;
    const sg = s(r.subGroup);
    if (sg) out[sg] = (out[sg] || 0) + 1;
  });
  return out;
}

/** The sub groups linked to a material type by hand. */
export function subGroupsByHand(tax, materialType) {
  return arr(tax && tax.subGroups && tax.subGroups[k(materialType)]);
}

/** The sub groups offered under a material type: on its items, or linked by hand. */
export function subGroupsOf(rows, tax, materialType) {
  if (!s(materialType)) return [];
  return uniqNames([...Object.keys(subGroupsUsedUnder(rows, materialType)), ...subGroupsByHand(tax, materialType)]);
}

/**
 * `Map(lower-cased material type → Set(sub group))` over items + hand links, for the
 * screens that look a material type up many times while rendering.
 */
export function subGroupIndex(rows, tax) {
  const m = new Map();
  const add = (mt, sg) => {
    const a = s(mt), b = s(sg);
    if (!b) return;
    if (!m.has(k(a))) m.set(k(a), new Map());
    const inner = m.get(k(a));
    if (!inner.has(k(b))) inner.set(k(b), b);
  };
  arr(rows).forEach((r) => r && add(r.materialType, r.subGroup));
  Object.entries((tax && tax.subGroups) || {}).forEach(([mt, list]) => arr(list).forEach((sg) => add(mt, sg)));
  const out = new Map();
  m.forEach((inner, key) => out.set(key, new Set(inner.values())));
  return out;
}

/** The sub groups an index holds for a material type, sorted ([] when it has none). */
export function subGroupsIn(index, materialType) {
  const set = index && index.get(k(materialType));
  return set ? [...set].sort(byName) : [];
}

// ── edits: each returns a NEW taxonomy ─────────────────────────────────────────

const clone = (tax) => ({ types: [...((tax && tax.types) || [])], subGroups: { ...((tax && tax.subGroups) || {}) } });

/** Add a material type (a no-op when it is already listed, in any case). */
export function addMaterialType(tax, name) {
  const t = clone(tax);
  const n = s(name);
  if (n && !t.types.some((v) => k(v) === k(n))) t.types = uniqNames([...t.types, n]);
  return t;
}

/** Drop a hand-added material type and the sub groups linked under it. */
export function removeMaterialType(tax, name) {
  const t = clone(tax);
  t.types = t.types.filter((v) => k(v) !== k(name));
  delete t.subGroups[k(name)];
  return t;
}

/**
 * Link (on) or unlink (off) a sub group under a material type. Linking also lists the
 * material type, so a link never points at a type the dropdown cannot show.
 */
export function linkSubGroup(tax, materialType, subGroup, on) {
  let t = clone(tax);
  const mt = s(materialType), sg = s(subGroup);
  if (!mt || !sg) return t;
  if (on) t = addMaterialType(t, mt);
  const cur = arr(t.subGroups[k(mt)]);
  const has = cur.some((v) => k(v) === k(sg));
  const next = on ? (has ? cur : uniqNames([...cur, sg])) : cur.filter((v) => k(v) !== k(sg));
  if (next.length) t.subGroups[k(mt)] = next; else delete t.subGroups[k(mt)];
  return t;
}

/** Specialities with every pair under a material type removed (it is being deleted). */
export function dropSpecialtyLinksUnder(links, materialType, subGroup) {
  const out = { ...(links || {}) };
  if (subGroup != null) { delete out[linkKey(materialType, subGroup)]; return out; }
  const prefix = k(materialType) + '|';
  Object.keys(out).forEach((key) => { if (key.startsWith(prefix)) delete out[key]; });
  return out;
}
