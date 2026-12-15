// Client 15.12 (JSS flow, Change 1): "BOM – entry sheet must display the data from the
// Specifications (Part A) below the field." The client first asked for the BOM to be
// filled in from the specification, then corrected it: "it should not be filled by
// default; it should display below from the Part A". So this is READ-ONLY — the person
// entering the BOM sees the job's specification while choosing materials, and nothing
// is copied into a BOM line.
//
// One component for both places the BOM is worked on: the QC JSS editor (where BOM
// lines are entered) and the BOM tab of Operations › JSS Master. Both hold the same JSS
// record (the Specifications tab is a capture of that row), so both pass it straight in.
import { layersOfSpec } from '../lib/jssSpec.js';
import { sheetOf, LAYER_NAMES } from '../lib/specSheet.js';
import '../spec-ref.css';

const s = (v) => String(v == null ? '' : v).trim();
const filled = (v) => s(v) !== '' && s(v) !== '0';

/** The job's own figures, in the order the specification sheet shows them. */
const JOB_FIELDS = [
  ['gsm', 'Total GSM'], ['ups', "UP's"], ['width', 'Width', 'mm'], ['height', 'Height', 'mm'],
  ['gusset', 'Gusset', 'mm'], ['pouchWeight', 'Pouch weight', 'g'], ['qtyPerBag', 'Qty per bag'],
];

/** The Specifications sheet (Issues 26.10) — only what was filled in is shown. */
const SHEET_FIELDS = [
  ['single_repeat', 'Print repeat', 'mm'], ['single_width', 'Single width', 'mm'],
  ['ink_gsm', 'Ink GSM'], ['adhesive_gsm2', 'Adhesive GSM (lamination 1)'], ['adhesive_gsm3', 'Adhesive GSM (lamination 2)'],
  ['coating', 'Coating'], ['print_direction', 'Print direction'],
  ['pouch_height', 'Pouch height', 'mm'], ['pouch_width', 'Pouch width', 'mm'], ['flap', 'Flap', 'mm'],
  ['seal_type', 'Seal type'], ['seal_a', 'Seal A', 'mm'], ['seal_b', 'Seal B', 'mm'], ['bottom_seal', 'Bottom seal', 'mm'],
  ['gusset_type', 'Gusset type'], ['gusset_each', 'Gusset (each)', 'mm'], ['gusset_total', 'Gusset (total)', 'mm'],
  ['sleeve_height', 'Sleeve height', 'mm'], ['sleeve_width', 'Sleeve width', 'mm'], ['overlap', 'Overlap', 'mm'], ['open_width', 'Open width', 'mm'],
  ['label_height', 'Label height', 'mm'], ['label_width', 'Label width', 'mm'], ['bleed_h', 'Bleed (height)', 'mm'], ['bleed_w', 'Bleed (width)', 'mm'],
  ['core_in', 'Core', 'in'], ['per_reel_kg', 'Per reel', 'kg'], ['packing', 'Packing'],
];
/** Yes / No choices: shown only when they are Yes, so a "No" default is not noise. */
const SHEET_FLAGS = [['with_glue', 'With glue'], ['zipper', 'Zipper'], ['reverse_glue', 'Reverse glue']];

const withUnit = (v, unit) => (unit ? `${s(v)} ${unit}` : s(v));

export default function SpecReference({ spec, title = 'Specifications (Part A), for reference' }) {
  if (!spec) return null;
  const sheet = sheetOf(spec.specSheet);
  const layers = layersOfSpec(spec)
    .map((l, i) => ({ ...l, name: LAYER_NAMES[i], gsm: s(sheet.layer_gsm[i]) }))
    .filter((l) => s(l.material));
  const head = [['Job', spec.jobName], ['Customer', spec.customer], ['Job type', spec.jobType], ['Dispatch form', spec.dispatchForm]]
    .filter(([, v]) => filled(v));
  const job = JOB_FIELDS.filter(([k]) => filled(spec[k])).map(([k, l, u]) => [l, withUnit(spec[k], u)]);
  const more = [
    ...SHEET_FIELDS.filter(([k]) => filled(sheet[k])).map(([k, l, u]) => [l, withUnit(sheet[k], u)]),
    ...SHEET_FLAGS.filter(([k]) => s(sheet[k]).toLowerCase() === 'yes').map(([, l]) => [l, 'Yes']),
  ];
  const nothing = !head.length && !layers.length && !job.length && !more.length && !filled(spec.qcRemarks);

  return (
    <section className="spec-ref" aria-label="Specification reference">
      <div className="spec-ref-title">{title}{filled(spec.spec) ? ` · ${s(spec.spec)}` : ''}</div>
      {nothing && <div className="spec-ref-empty">No specification recorded for this JSS yet.</div>}
      {head.length > 0 && (
        <div className="spec-ref-kv">{head.map(([l, v]) => <span key={l}>{l} <b>{s(v)}</b></span>)}</div>
      )}
      {layers.length > 0 && (
        <table className="spec-ref-table">
          <thead><tr><th>Substrate</th><th>Material</th><th>Speciality</th><th>Micron</th><th>Film width (mm)</th><th>GSM</th></tr></thead>
          <tbody>
            {layers.map((l) => (
              <tr key={l.name}>
                <td>{l.name}</td><td>{l.material}</td><td>{l.specialty || '—'}</td>
                <td>{l.microns || '—'}</td><td>{l.width || '—'}</td><td>{l.gsm || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {job.length > 0 && (
        <div className="spec-ref-kv">{job.map(([l, v]) => <span key={l}>{l} <b>{v}</b></span>)}</div>
      )}
      {more.length > 0 && (
        <div className="spec-ref-kv">{more.map(([l, v]) => <span key={l}>{l} <b>{v}</b></span>)}</div>
      )}
      {filled(spec.qcRemarks) && <div className="spec-ref-kv"><span>QC remarks <b>{s(spec.qcRemarks)}</b></span></div>}
    </section>
  );
}
