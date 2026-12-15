// How a JSS master row (module 2) is written from the spec form — ONE set of rules for
// every screen that adds or edits a JSS: QC's Add JSS Spec, the Super Admin / JSS
// login's JSS editor, and (15.12) the Operations → JSS Master page itself. Three
// copies of these rules is how one screen ends up saving a spec another reads
// differently, so they live here.
import { layerFields, layerCountFor, typedRollWidth } from './jssSpec.js';
import { jssWithSheet } from './specSheet.js';
import { pouchWeightQC } from './calc.js';
import { specKey, specIndex } from './specs.js';

const s = (v) => String(v == null ? '' : v).trim();
const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

/** The dispatch forms offered when the Super Admin's dispatch-type master is empty / unreachable. */
export const DISPATCH_FORMS = ['Pouch', 'Bulk Bag', 'Roll', 'Label'];
export const JSS_STATUSES = ['Active', 'Sample', 'Inactive', 'Redundant'];

/** What a spec carries onto the OAB rows on it (POST /api/oab-rows/sync-spec). */
export const SPEC_IDENTITY = ['customer', 'subBrand', 'jobName', 'dispatchForm', 'jobType'];

/** Auto spec code = 'A' + (max numeric suffix among existing /^A(\d+)$/ specs) + 1. */
export function nextSpecOf(jss) {
  const suffixes = (jss || [])
    .map((j) => { const m = /^A(\d+)$/.exec(String((j && j.spec) || '')); return m ? parseInt(m[1], 10) : null; })
    .filter((n) => n != null);
  return 'A' + ((suffixes.length ? Math.max(...suffixes) : 0) + 1);
}

/** The boxes a NEW spec still needs, named the way the form names them. */
export function newSpecMissing(form) {
  const f = form || {};
  const layers = (f.layers || []).slice(0, layerCountFor(f.jobType));
  const missing = [];
  if (!s(f.customer)) missing.push('Customer');
  if (!s(f.jobName)) missing.push('Job Name');
  if (!f.dispatchForm) missing.push('Dispatch Form');
  if (!s(f.jobType)) missing.push('Job Type');
  if (!layerFields(layers).material) missing.push('Primary Material');
  return missing;
}

/**
 * A NEW spec's row (no `sno` / `spec` yet — those are numbered on the server's copy).
 * The layers are composed into material / mic / structure, the Specifications sheet
 * fills what was left blank, and the pouch weight falls back to the derived figure.
 */
export function newSpecRow(form, sales) {
  const f = form || {};
  const layers = (f.layers || []).slice(0, layerCountFor(f.jobType));
  const rollW = typedRollWidth(f);
  const baseRow = {
    jobType: s(f.jobType),
    group: s(f.group),
    customer: s(f.customer),
    subBrand: s(f.subBrand),
    jobName: s(f.jobName),
    gsm: parseFloat(f.gsm) || '',
    filmWidth: parseFloat(f.filmWidth) || '',
    ups: parseInt(f.ups, 10) || '',
    width: parseFloat(f.width) || '',
    height: parseFloat(f.height) || '',
    gusset: s(f.gusset),
    // 07.12: the unit the job is invoiced in
    ...(s(f.uom) ? { uom: s(f.uom) } : {}),
    ...(s(f.qcRemarks) ? { qcRemarks: s(f.qcRemarks) } : {}),
    dispatchForm: f.dispatchForm,
    status: f.status,
    // material / mic / structure and the per-layer fields, from the layers above
    ...layerFields(layers),
    // 15.12: a Roll's film width typed in its dispatch specs wins over the primary's
    ...(rollW ? { filmWidth: rollW } : {}),
  };
  // Issues 26.10: the sheet goes with the spec, and fills the figures left blank
  const row = jssWithSheet(sales, baseRow, layers, f.specSheet);
  // Packing standard: pcs per bag — drives the AUTO-GENERATED packing list.
  const qpb = parseInt(f.qtyPerBag, 10);
  if (qpb > 0) row.qtyPerBag = qpb;
  // Manual pouch weight wins; otherwise the sheet's figure, then the derived one.
  const manual = parseFloat(f.pouchWeight);
  const auto = pouchWeightQC({ height: f.height, gusset: f.gusset, width: f.width, gsm: f.gsm });
  const pw = (Number.isFinite(manual) && manual > 0) ? manual
    : num(row.pouchWeight) > 0 ? num(row.pouchWeight)
      : (Number.isFinite(auto) && auto > 0 ? Number(auto.toFixed(6)) : 0);
  if (pw > 0) row.pouchWeight = pw;
  return row;
}

/**
 * An EDITED spec's row, from the form holding it (its working `layers` included) and
 * the row as the master held it. Returns { row } or { error } — the error names what
 * is missing in the words the editors have always used.
 */
export function editedSpecRow(form, original, sales) {
  const f = form || {};
  const spec = s(f.spec);
  if (!spec) return { error: 'A Spec No. is required.' };
  if (!s(f.jobName)) return { error: 'A Job Name is required.' };
  // The layers the form is holding, composed into the Material string every other
  // screen reads. With no layer picked at all, the row keeps the material it came
  // with — writing the empty composition over it would silently lose the spec's film.
  const layers = (f.layers || []).slice(0, layerCountFor(f.jobType));
  const composed = layers.some((l) => s(l && l.material)) ? layerFields(layers) : {};
  const material = composed.material || s(f.material);
  // Material is required the way QC requires it — but an OLD row that never had one
  // must not be held hostage over it. Clearing one that IS there is refused.
  if (!material && s(original && original.material)) return { error: 'Material cannot be cleared — pick the film this spec runs on.' };
  if (!s(f.dispatchForm)) return { error: 'A Dispatch Form is required.' };
  // `layers` is the form's own working copy — the spec row keeps the composed fields.
  const { layers: _draft, ...rest } = f;   // eslint-disable-line no-unused-vars
  const rollW = typedRollWidth(f);
  // Issues 26.10: the Specifications sheet is kept with the spec and fills its blanks
  const row = jssWithSheet(sales, { ...rest, spec, ...composed, material, ...(rollW ? { filmWidth: rollW } : {}) }, layers, f.specSheet);
  return { row };
}

/**
 * Put `row` in place of the master row every screen reads for `code` (specs.js picks
 * one when a code is on more than one row). Returns a new list; an unknown code
 * leaves the list as it was.
 */
export function replaceSpecRow(list, code, row) {
  const arr = Array.isArray(list) ? list : [];
  const hit = specIndex(arr)[specKey(code)];
  const at = hit ? arr.indexOf(hit) : arr.findIndex((r) => specKey(r && r.spec) === specKey(code));
  if (at < 0) return arr;
  return arr.map((r, i) => (i === at ? row : r));
}

/** The identity payload POST /api/oab-rows/sync-spec takes for the given codes. */
export function identityPayload(list, codes) {
  const idx = specIndex(Array.isArray(list) ? list : []);
  return [...new Set((codes || []).map(specKey).filter(Boolean))]
    .map((k) => idx[k]).filter(Boolean)
    .map((j) => ({ spec: j.spec, ...Object.fromEntries(SPEC_IDENTITY.map((x) => [x, String(j[x] ?? '')])) }));
}
