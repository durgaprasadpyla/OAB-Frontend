import { useEffect, useMemo, useState } from 'react';
import { useData } from '../data.jsx';
import { custGroupOf, groupOptions } from '../lib/master.js';
import { useAuth } from '../auth.jsx';
import { fmtDate, inr } from '../lib/format.js';
import { platesTotal } from '../lib/sales.js';
import { ddList } from '../lib/dropdowns.js';
import { materialOptions, specialtyOptions, micronChoices, micronChoiceHint } from '../lib/jssSpec.js';
import { useApi } from '../lib/useApi.js';
import { boughtItems } from '../lib/productionItems.js';

/** ¶6: Substrate 1 / 2 / 3 read as what they are. */
const SUBSTRATE_LABELS = ['Primary', 'Secondary', 'Third'];

/**
 * ¶22: what counts as "any changes are made at all" on a CSA. Identity, the three
 * substrates with their speciality and micron, and the measurements — the things the
 * plant reviews. Timestamps and ids are not compared.
 */
const CSA_COMPARED = [
  'party_kind', 'company_name', 'product_desc', 'dispatch_type',
  ...[1, 2, 3].flatMap((n) => [`substrate${n}`, `substrate${n}_specialty`, `substrate${n}_val`]),
  'ink_gsm', 'adhesive_gsm', 'plate_cost', 'cylinder_cost', 'remarks', 'plant_comment_req',
  // Issues 26.10: the Specifications sheet and the QC's copy of the requisition
  'spec', 'request',
];
/** A field as compared for "did anything change" — objects by their content. */
const cmp = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));
import CsaRequestCard from './CsaRequestCard.jsx';
import {
  CSA_BLANK, DISPATCH_TYPES, YES_NO,
  csaPendingForQc, csaPendingForPlant, csaDoneForPlant, csaSampleDate, csaDaysSince,
  ageColor, csaCompanyItem, csaStructure, substrateList, substrateUnit,
  buildCsaReport, markSkuCsaReceived, answerCsaReport, csaStatusLabel, csaLayers, csaRequestCopy,
} from '../lib/csa.js';
import SpecSheet, { SpecSummary } from './SpecSheet.jsx';
import { blankSheet, sheetFromRequest, sheetErrors, sheetOf } from '../lib/specSheet.js';
import { DESPATCH_FIELDS, despatchKind, tentativeUom } from '../lib/repFlow.js';
import { useFreshModule } from '../lib/useFreshModule.js';
import { csaDispatchForm, requestedFilmWidth, widthKey } from '../lib/csaFields.js';
import { subLayersFromStructure } from './SubstrateLayers.jsx';

// CSA panels shared by QC and PM over the sales blob (module 12).
//   <CsaPanel role="qc" />    QC writes the report from a pending sample
//   <CsaPanel role="pm" />    the plant comments on it and prices the plates

export default function CsaPanel({ role = 'qc', onConvertToJss = null }) {
  return role === 'pm' ? <PlantCsa /> : <QcCsa onConvertToJss={onConvertToJss} />;
}

/**
 * Issues 26.10: a new report for a rep's sample starts from everything the rep sent —
 * the dispatch form, the requisition (editable here) and the pouch / sleeve / roll
 * measurements and packing instructions, already on the Specifications sheet.
 */
export function csaFormForSku(sku) {
  const req = csaRequestCopy(sku);
  return {
    ...CSA_BLANK,
    dispatch_type: String((sku && (sku.dispatch_form || sku.dispatch_type)) || (req && req.despatch_form) || ''),
    request: req,
    spec: { ...blankSheet(), ...sheetFromRequest(req && req.details) },
  };
}

function Age({ days }) {
  return <span style={{ color: ageColor(days), fontWeight: 700 }}>{days}d</span>;
}

const flagged = (v) => v === true || String(v || '').toLowerCase() === 'yes';
/** "Sample received" / "Sample sent" as the rep marked them — highlighted for QC. */
export function SampleFlags({ sku }) {
  const rec = flagged(sku && sku.sample_received);
  const sent = flagged(sku && sku.sample_sent);
  return (
    <div style={{ display: 'flex', gap: 4, marginTop: 3, flexWrap: 'wrap' }} aria-label={`Sample status of ${(sku && sku.sku_name) || ''}`}>
      <span className={'tag ' + (rec ? 'tg' : 'tgr')} style={{ fontSize: 9 }}>{rec ? '✓ Sample received' : 'Sample not received'}</span>
      <span className={'tag ' + (sent ? 'tg' : 'tgr')} style={{ fontSize: 9 }}>{sent ? '✓ Sample sent' : 'Sample not sent'}</span>
    </div>
  );
}

/* ─────────────────────────── QC side ─────────────────────────── */
function QcCsa({ onConvertToJss }) {
  const { mods, save } = useData();
  const { user } = useAuth();
  const sales = mods.sales || {};
  // The Item Master backs the substrate dropdowns (¶5) — the same list the JSS is
  // built from, so a CSA and the spec it becomes name the same film.
  const itemsApi = useApi('/api/master/items');
  const items = useMemo(() => boughtItems(itemsApi.data), [itemsApi.data]);
  // Issues 26.10: the printing / lamination machines the Specifications sheet offers
  const machinesApi = useApi('/api/master/machines');
  const machines = useMemo(() => (Array.isArray(machinesApi.data) ? machinesApi.data : []), [machinesApi.data]);

  const [draft, setDraft] = useState(null);   // { skuId, form } — skuId '' = direct
  const [viewing, setViewing] = useState(null);   // a report shown read-only
  const [reapprove, setReapprove] = useState(null);   // ¶22: the edit waiting for its note
  const [q, setQ] = useState('');               // history search
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const pending = useMemo(() => csaPendingForQc(sales), [sales]);
  // Issues 2.0: group / customer / status filters on every QC table.
  const [fGroup, setFGroup] = useState('');
  const [fCust, setFCust] = useState('');
  const [fStatus, setFStatus] = useState('');
  const groups = useMemo(() => groupOptions(mods.customers, mods.jss), [mods.customers, mods.jss]);
  const csaCustNames = useMemo(() => {
    let pool = (sales.qc_reports || []);
    if (fGroup) pool = pool.filter((r) => custGroupOf(csaCompanyItem(sales, r).company, mods.customers) === fGroup);
    return [...new Set(pool.map((r) => String(csaCompanyItem(sales, r).company || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [sales, fGroup, mods.customers]);
  useEffect(() => { if (fCust && !csaCustNames.includes(fCust)) setFCust(''); }, [csaCustNames, fCust]);
  const csaStatuses = useMemo(
    () => [...new Set((sales.qc_reports || []).map((r) => csaStatusLabel(r.status)).filter(Boolean))].sort(),
    [sales]);
  const reports = useMemo(() => {
    let list = (sales.qc_reports || []).slice()
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    if (fGroup) list = list.filter((r) => custGroupOf(csaCompanyItem(sales, r).company, mods.customers) === fGroup);
    if (fCust) list = list.filter((r) => String(csaCompanyItem(sales, r).company || '').trim() === fCust);
    if (fStatus) list = list.filter((r) => csaStatusLabel(r.status) === fStatus);
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((r) => {
      const ci = csaCompanyItem(sales, r);
      return [ci.company, ci.item, csaStructure(r)].some((v) => String(v || '').toLowerCase().includes(s));
    });
  }, [sales, q, fGroup, fCust, fStatus, mods.customers]);
  const leadName = (id) => ((sales.leads || []).find((l) => l.id === id) || {}).client_name || '—';

  // Re-approve: QC edited the report after the plant answered — flag it for
  // re-review so it re-enters the plant's pending queue. (legacy qcResubmit)
  /** ¶21: a report picked with the radio comes back into the form above, filled in. */
  function editReport(r) {
    const form = { ...CSA_BLANK };
    Object.keys(form).forEach((k) => { if (r[k] != null) form[k] = r[k]; });
    // a report written before 26.10 has no sheet — it opens on a blank one
    form.spec = sheetOf(r.spec);
    if (r.source !== 'direct' && !r.request) {
      const sk = (sales.skus || []).find((x) => x.id === r.sku_id);
      form.request = csaRequestCopy(sk);
    }
    // 30.09 QT2: linkDirectCsa writes sku_id onto a DIRECT report once the desk quotes
    // it — it is still a direct report (company, product, responsible person), so it
    // opens in the direct form; read off sku_id it rebuilt as a Sales-OS report, blanked
    // those fields and counted every untouched save as a change for the plant.
    setDraft({ skuId: r.source === 'direct' ? '' : (r.sku_id || ''), form, editId: r.id });
    setReapprove(null);
    setMsg(null);
  }

  /**
   * 29.09 ¶21-¶22: a CSA picked with the radio comes back into this form, and saving
   * an edited one asks what changed and sends it to the plant again.
   *
   * "Upon editing a particular CSA report, if any changes are made at all, on saving,
   * the reapprove pop-up should populate. The comments will be given by the QC as to
   * what changes he has made in the CSA. And again the CSA will be sent to the plant
   * for plant comments."
   */
  async function submit() {
    // Issues 26.10: "the film width … should not be more than the maximum possible film
    // width given by the super admin for that particular printing machine … it should not
    // allow it"
    const errs = sheetErrors(sales, draft.form.spec, machines);
    if (errs.length) { setMsg({ t: 'r', text: errs.join(' ') }); return; }
    // Editing an existing report: nothing to save unless something actually moved.
    if (draft.editId) {
      const before = (sales.qc_reports || []).find((x) => x.id === draft.editId) || {};
      const after = buildCsaReport(draft.form, { sales, skuId: draft.skuId, user });
      const changed = CSA_COMPARED.filter((k) => cmp(before[k]) !== cmp(after[k]));
      if (!changed.length) {
        setDraft(null);
        setMsg({ t: 'y', text: 'Nothing changed — the report is as it was.' });
        return;
      }
      setReapprove({ id: draft.editId, form: draft.form, skuId: draft.skuId, changed, note: '' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const report = buildCsaReport(draft.form, { sales, skuId: draft.skuId, user });
      // 30.09: built on the server's copy and re-applied once if another login saved
      // the sales blob first (data.jsx retry) — the report is added only once
      await save('sales', (prev) => {
        const cur = prev || {};
        const reports = cur.qc_reports || [];
        return {
          ...cur,
          qc_reports: reports.some((x) => x.id === report.id) ? reports : [...reports, report],
          skus: markSkuCsaReceived(cur.skus, draft.skuId),
        };
      }, { retry: true });
      setDraft(null);
      setMsg({ t: 'g', text: '✅ CSA report saved and sent to the plant.' });
    } catch (e) {
      setMsg({ t: 'r', text: e.message || String(e) });
    } finally { setBusy(false); }
  }

  /** Write the edit, with the QC's note, and put it back in front of the plant. */
  async function saveReapproval() {
    if (!reapprove) return;
    if (!String(reapprove.note || '').trim()) {
      setMsg({ t: 'r', text: 'Say what you changed — the plant reviews this note.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const rebuilt = buildCsaReport(reapprove.form, { sales, skuId: reapprove.skuId, user });
      await save('sales', (prev) => ({
        ...(prev || {}),
        qc_reports: ((prev && prev.qc_reports) || []).map((x) => (x.id === reapprove.id ? {
          ...x, ...rebuilt, id: x.id, created_at: x.created_at,
          // a report linked to its SKU after it was raised (a direct CSA the desk
          // quoted) keeps that link
          sku_id: x.sku_id || rebuilt.sku_id, lead_id: x.lead_id || rebuilt.lead_id,
          // …and stays a DIRECT report: its source and the identity only it carries
          ...(x.source === 'direct' ? {
            source: 'direct',
            company_name: rebuilt.company_name ?? x.company_name,
            product_desc: rebuilt.product_desc ?? x.product_desc,
            responsible_person: rebuilt.responsible_person ?? x.responsible_person,
            party_kind: rebuilt.party_kind ?? x.party_kind,
          } : {}),
          needs_pm_review: true, status: 'Pending Plant', plant_comments: '',
          // 30.09 QT1: a report the desk already quoted comes back to the desk
          // flagged "edited", so the quotation is re-checked against the change
          needs_quote_review: !!(x.needs_quote_review || x.quoted_at || x.status === 'Quoted'),
          qc_reapprove_note: String(reapprove.note).trim(), qc_reapproved_at: new Date().toISOString(),
        } : x)),
      }), { retry: true });
      setReapprove(null);
      setDraft(null);
      setMsg({ t: 'g', text: '✅ CSA updated and sent to the plant for re-review.' });
    } catch (e) {
      setMsg({ t: 'r', text: e.message || String(e) });
    } finally { setBusy(false); }
  }

  if (reapprove) {
    // ¶22: the note the plant will read, before the edit is written.
    return (
      <div className="card" aria-label="Re-approve the CSA report">
        <div className="ctitle">✎ Re-approve — what did you change?</div>
        <div className="pg-sub" style={{ marginTop: 0 }}>
          {reapprove.changed.length} field(s) changed. The report goes back to the plant for fresh comments,
          and the plant’s previous answer is cleared.
        </div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="fg">
          <label>Your comments for the plant *</label>
          <textarea rows={3} value={reapprove.note} aria-label="Re-approve comments"
            placeholder="e.g. changed the primary substrate to CC PET 12 mic after the trial"
            onChange={(e) => setReapprove((v) => ({ ...v, note: e.target.value }))} />
        </div>
        <div className="act">
          <button className="btn btn-g" onClick={saveReapproval} disabled={busy}>✓ Save and send to the plant</button>
          <button className="btn btn-s" onClick={() => { setReapprove(null); setMsg(null); }} disabled={busy}>Cancel</button>
        </div>
      </div>
    );
  }

  if (draft) {
    return (
      <CsaForm
        draft={draft} setDraft={setDraft} sales={sales} msg={msg} busy={busy}
        customers={mods.customers || []} items={items} machines={machines}
        onCancel={() => { setDraft(null); setMsg(null); }} onSubmit={submit}
      />
    );
  }

  if (viewing) {
    return <CsaReportView report={viewing} sales={sales} machines={machines} onClose={() => setViewing(null)} />;
  }

  return (
    <>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>🧪 Samples pending analysis <span className="tag tgr">{pending.length}</span></div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={() => setDraft({ skuId: '', form: { ...CSA_BLANK } })}>＋ Direct CSA report</button>
        </div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="pg-sub" style={{ marginTop: 0 }}>
          A sample appears here once the rep has marked it both received and sent, and no report exists yet.
        </div>
        <div className="tw sy" style={{ maxHeight: 300 }}>
          <table>
            {/* ¶8-¶9: "Job name" everywhere, "Dispatch location" spelt one way, and
                the target price is Sales' figure — not something QC works from. */}
            <thead><tr><th style={{ minWidth: 160 }}>Customer or lead</th><th>Job name</th><th>Dispatch</th><th>Dispatch location</th><th style={{ textAlign: 'right' }}>Tentative qty</th><th>Sample date</th><th style={{ textAlign: 'center' }}>Waiting</th><th style={{ width: 150 }}></th></tr></thead>
            <tbody>
              {pending.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>No samples pending from Sales</td></tr>
                : pending.map((sk) => {
                  const d = csaSampleDate(sk);
                  return (
                    <tr key={sk.id} style={{ background: '#fff8e1' }}>
                      <td style={{ fontWeight: 700 }}>
                        {leadName(sk.lead_id)}
                        {/* Issues 26.10: "when I selected that the sample has been received and the
                            sample is sent, that should be highlighted in the QC login" */}
                        <SampleFlags sku={sk} />
                      </td>
                      <td>{sk.sku_name || '—'}</td>
                      <td style={{ fontSize: 11 }}>{sk.dispatch_form || sk.dispatch_type || '—'}</td>
                      <td style={{ fontSize: 11 }}>{(sk.csa_request || {}).despatch_location || '—'}</td>
                      <td style={{ fontSize: 11, textAlign: 'right' }}>{sk.csa_request ? `${Number(sk.csa_request.tentative_qty || 0).toLocaleString('en-IN')} ${sk.csa_request.tentative_uom || tentativeUom(sk.csa_request.despatch_form, sk.csa_request.details)}`.trim() : '—'}</td>
                      <td style={{ fontSize: 11 }}>{d ? fmtDate(String(d).slice(0, 10)) : '—'}</td>
                      <td style={{ textAlign: 'center' }}><Age days={csaDaysSince(d)} /></td>
                      <td style={{ textAlign: 'center' }}>
                        <button className="btn btn-g" style={{ height: 26, fontSize: 11 }} aria-label={`Add CSA report for ${sk.sku_name}`}
                          onClick={() => setDraft({ skuId: sk.id, form: csaFormForSku(sk) })}>Add CSA Report</button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>CSA history <span className="tag tgr">{reports.length}</span></div>
          <span style={{ flex: 1 }} />
          <select value={fGroup} onChange={(e) => setFGroup(e.target.value)} aria-label="Filter CSA by group">
            <option value="">All Groups</option>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <select value={fCust} onChange={(e) => setFCust(e.target.value)} aria-label="Filter CSA by customer">
            <option value="">All Customers</option>
            {csaCustNames.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter CSA by status">
            <option value="">All Statuses</option>
            {csaStatuses.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
          <input placeholder="Search customer / item / structure…" value={q} aria-label="Search CSA history" onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
        </div>
        <div className="tw sy" style={{ maxHeight: 340 }}>
          <table>
            {/* 29.09 ¶21: "there shall be a radio button selection. Once a radio button is
                selected against a line item, then on the top page the CSA report generation
                page should be auto-filled with the data that was already added for editing." */}
            <thead><tr><th style={{ width: 34, textAlign: 'center' }}>Edit</th><th style={{ minWidth: 150 }}>Customer or lead</th><th>Job name</th><th>Structure</th><th>Source</th><th>Raised</th><th>Status</th><th>Plant comments</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
            <tbody>
              {reports.length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>{q ? 'No matching reports' : 'No reports yet'}</td></tr>
                : reports.map((r) => {
                  const ci = csaCompanyItem(sales, r);
                  const direct = r.source === 'direct';
                  return (
                    <tr key={r.id}>
                      <td style={{ textAlign: 'center', verticalAlign: 'top' }}>
                        <input type="radio" name="csa-edit-sel" checked={!!draft && draft.editId === r.id}
                          aria-label={`Edit CSA for ${ci.item}`} onChange={() => editReport(r)} />
                      </td>
                      <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{ci.company}</td>
                      <td style={{ fontSize: 11 }}>{ci.item}</td>
                      <td style={{ fontSize: 11 }}>{csaStructure(r)}</td>
                      <td><span className={'tag ' + (direct ? 'ty' : 'tb')} style={{ fontSize: 9 }}>{direct ? 'Direct / Walk-in' : 'Sales OS'}</span></td>
                      <td style={{ fontSize: 11 }}>{r.created_at ? fmtDate(String(r.created_at).slice(0, 10)) : '—'}</td>
                      <td><span className={'tag ' + (r.status === 'Pending Plant' ? 'ty' : r.status === 'Quoted' ? 'tg' : 'tb')}>{csaStatusLabel(r.status)}</span></td>
                      <td style={{ fontSize: 11, whiteSpace: 'normal' }}>{r.plant_comments || <span style={{ color: 'var(--i3)' }}>awaiting plant</span>}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button className="btn btn-s" style={{ height: 22, fontSize: 10, padding: '0 6px' }} aria-label={`View CSA for ${ci.item}`} onClick={() => setViewing(r)}>View</button>{' '}
                        {/* Issues 26.10: "Convert this particular CSA to JSS" — every field filled in the JSS form, all editable */}
                        {onConvertToJss && (
                          <button className="btn btn-b" style={{ height: 22, fontSize: 10, padding: '0 6px' }} aria-label={`Convert CSA for ${ci.item} to JSS`}
                            title="Open the JSS spec entry with everything on this CSA filled in"
                            onClick={() => onConvertToJss(r)}>→ JSS</button>
                        )}{' '}
                        <span style={{ fontSize: 10, color: 'var(--i3)' }} title="Pick the radio on the left to edit this report">edit ←</span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** The SKU as the report shows it: the QC's corrected copy of the requisition, where one was saved. */
function withQcRequest(sku, report) {
  return sku && report && report.request ? { ...sku, csa_request: { ...(sku.csa_request || {}), ...report.request } } : sku;
}

/* ─────────────────────────── Read-only report view ─────────────────────────── */
// Port of legacy qcCsaView: the CSA report shown read-only, with the plant's
// answer (or an "awaiting plant" note) below it.
function CsaReportView({ report: r, sales, machines = [], onClose }) {
  const ci = csaCompanyItem(sales, r);
  const rows = [
    // ¶6: the same names the form uses, with the speciality where one was recorded
    ...[1, 2, 3].map((n) => [
      `${SUBSTRATE_LABELS[n - 1]} Substrate`,
      [r[`substrate${n}`], r[`substrate${n}_specialty`]].filter(Boolean).join(' · '),
    ]),
    ['Ink GSM', r.ink_gsm], ['Adhesive GSM', r.adhesive_gsm], ['Coating', r.coating],
    ['Film Width', r.film_width ? r.film_width + 'mm' : ''], ['Pouch Height', r.pouch_height ? r.pouch_height + 'mm' : ''],
    ['Pouch Width', r.pouch_width ? r.pouch_width + 'mm' : ''], ['Seal Width', r.seal_width ? r.seal_width + 'mm' : ''],
    ['GSM', r.gsm], ['Pouch Weight', r.pouch_weight ? r.pouch_weight + 'g' : ''], ['Pouches/kg', r.pouches_per_kg],
    ['Glue / tape', r.glue_tape], ['Printed', r.printed],
    ['Print Repeat', r.print_repeat ? r.print_repeat + 'mm' : ''], ['Sleeve Repeat', r.sleeve_repeat ? r.sleeve_repeat + 'mm' : ''],
    // Issues 17.10 §8: the roll / bag / sleeve measurements
    ['Core', r.core_in ? r.core_in + ' in' : ''], ['Per Reel', r.per_reel_kg ? r.per_reel_kg + ' kg' : ''],
    ['Gusset', r.gusset ? r.gusset + 'mm' : ''], ['Lay-flat Width', r.lay_flat ? r.lay_flat + 'mm' : ''],
  ].filter((f) => f[1] && String(f[1]) !== '0' && String(f[1]) !== '0mm');
  if (r.source === 'direct' && r.responsible_person) rows.unshift(['Responsible Person', r.responsible_person]);

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>🧪 CSA Report — {ci.item}</div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={onClose}>✕ Close</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        {ci.company}{r.dispatch_type ? ' · ' + r.dispatch_type : ''}
        {' · '}<span className="tag tgr" style={{ fontSize: 9 }}>{r.source === 'direct' ? 'Direct / Walk-in' : 'Sales OS'}</span>
      </div>
      <CsaRequestCard sku={withQcRequest((sales.skus || []).find((x) => x.id === r.sku_id), r)} compact />
      <div className="g2">
        {rows.map((f, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed var(--bd)', padding: '4px 0' }}>
            <span style={{ color: 'var(--i3)', fontSize: 12 }}>{f[0]}</span>
            <span style={{ fontWeight: 700, fontSize: 12 }}>{String(f[1])}</span>
          </div>
        ))}
      </div>
      <SpecSummary sales={sales} layers={csaLayers(r)} sheet={r.spec} dispatchForm={r.dispatch_type} machines={machines} />
      {r.remarks && <div className="al al-b" style={{ marginTop: 12 }}>QC remarks: {r.remarks}</div>}
      {r.plant_comment_req && <div className="al al-y" style={{ marginTop: 12 }}>QC asked: {r.plant_comment_req}</div>}
      {r.plant_comments
        ? <div className="al al-b" style={{ marginTop: 8 }}>🏭 Plant: {r.plant_comments}</div>
        : <div className="pg-sub" style={{ marginTop: 8, color: '#E67E22' }}>⏳ Awaiting plant review</div>}
    </div>
  );
}

/* ─────────────────────────── The CSA form ─────────────────────────── */
function CsaForm({ draft, setDraft, sales, msg, busy, onCancel, onSubmit, customers = [], items = [], machines = [] }) {
  const direct = !draft.skuId;
  const f = draft.form;
  const set = (k, v) => setDraft((d) => ({ ...d, form: { ...d.form, [k]: v } }));
  const sku = (sales.skus || []).find((x) => x.id === draft.skuId);
  const lead = sku && (sales.leads || []).find((l) => l.id === sku.lead_id);

  // Some More Issues 24.09 ¶5: "while they are selecting substrates, again the
  // drop-downs should be from the item master sub-material type of all the materials
  // under film or paper" — the same list the JSS is built from, so a CSA and the spec
  // it becomes describe the same film. The saved substrate list stays as a fallback
  // for a site whose Item Master has no film in it yet.
  const fromMaster = materialOptions(items);
  const subs = fromMaster.length ? fromMaster.map((name) => ({ name })) : substrateList(sales);

  // ¶7: "let us not give the QC the ability to enter a company name, let us just have
  // radio button selection for customer or lead — drop-down selections similar to the
  // JSS creation page."
  const party = f.party_kind === 'lead' ? 'lead' : 'customer';
  const custNames = [...new Set((customers || []).map((c) => String((c && c.customer) || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const leadNames = [...new Set((sales.leads || []).map((l) => String((l && (l.client_name || l.company_name)) || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const partyOptions = party === 'lead' ? leadNames : custNames;

  // Issues 17.10 §8: the measurements follow the dispatch form — a roll is not asked
  // for pouch height or pouches per kg. Unknown form → every field.
  const dispatchForm = direct ? csaDispatchForm(null, f) : (String(f.dispatch_type || '').trim() || csaDispatchForm(sku, f));

  // the widths the rep's requisition structure already names ("… · 435 mm + …")
  const reqLayers = sku && (Array.isArray(sku.structure_layers) && sku.structure_layers.length
    ? sku.structure_layers : subLayersFromStructure(sku.structure));
  const reqWidth = requestedFilmWidth(reqLayers);
  useEffect(() => {
    // a NEW report starts on the width the rep asked for; an edit keeps what was saved
    if (!draft.editId && reqWidth && !widthKey(draft.form.film_width)) set('film_width', reqWidth);
  }, [reqWidth]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>
          🧪 {direct ? 'Direct CSA report' : `CSA report — ${lead ? lead.client_name : ''} · ${sku ? sku.sku_name : ''}`}
        </div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={onCancel}>← Back</button>
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {sku && <CsaRequestCard sku={sku} />}

      {direct && (
        <>
          <div className="fbar" style={{ gap: 14, margin: '4px 0' }}>
            <span style={{ fontSize: 11, fontWeight: 700 }}>This CSA is for</span>
            {[['customer', 'A customer'], ['lead', 'A lead']].map(([v, label]) => (
              <label key={v} className="cb" style={{ fontSize: 12 }}>
                <input type="radio" name="csa-party-kind" checked={party === v} aria-label={label}
                  onChange={() => setDraft((d) => ({ ...d, form: { ...d.form, party_kind: v, company_name: '' } }))} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className="g4">
            <S label={party === 'lead' ? 'Lead *' : 'Customer *'} v={f.company_name}
              on={(v) => set('company_name', v)} opts={partyOptions} />
            {/* ¶8: "Only the text field can be the Job name. Let us have the
                nomenclature the same all over the tool." */}
            <T label="Job name *" v={f.product_desc} on={(v) => set('product_desc', v)} />
            <S label="Dispatch type" v={f.dispatch_type} on={(v) => set('dispatch_type', v)} opts={ddList(sales, 'despatch')} />
            <S label="Responsible person *" v={f.responsible_person} on={(v) => set('responsible_person', v)} opts={ddList(sales, 'responsible')} />
          </div>
        </>
      )}

      {/* ¶6: Primary / Secondary / Third Substrate, each with the speciality the
          Item Master records for it, and the micron under its own plain label. */}
      <div className="ctitle" style={{ marginTop: 12 }}>Structure</div>
      {[1, 2, 3].map((n) => {
        const label = SUBSTRATE_LABELS[n - 1];
        const chosen = f[`substrate${n}`];
        const specialties = specialtyOptions(items, chosen);
        /** ¶20: the microns the Item Master records for this substrate, narrowed by the speciality chosen. */
        const mc = micronChoices(items, chosen, f[`substrate${n}_specialty`]);
        // a saved report holds 0 for "no micron" — an empty choice, not an option called 0
        const rawMic = f[`substrate${n}_val`];
        const micron = rawMic == null || rawMic === 0 ? '' : String(rawMic);
        const unit = fromMaster.length ? 'Micron' : substrateUnit(sales, chosen);
        return (
          <div className="g4" key={n}>
            <div className="fg">
              <label>{label} Substrate</label>
              <select value={chosen} aria-label={`${label} Substrate`}
                onChange={(e) => { set(`substrate${n}`, e.target.value); set(`substrate${n}_specialty`, ''); set(`substrate${n}_val`, ''); }}>
                <option value="">—</option>
                {subs.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
                {chosen && !subs.some((x) => x.name === chosen) && <option value={chosen}>{chosen}</option>}
              </select>
            </div>
            <div className="fg">
              <label>{label} Speciality</label>
              <select value={f[`substrate${n}_specialty`] || ''} aria-label={`${label} Speciality`}
                disabled={!chosen || specialties.length === 0}
                onChange={(e) => { set(`substrate${n}_specialty`, e.target.value); set(`substrate${n}_val`, ''); }}>
                <option value="">{chosen && specialties.length === 0 ? '— none recorded —' : '—'}</option>
                {specialties.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            {/* 29.09 ¶20: "the microns also should be a dropdown selection based on the
                item under specialty selected from the item master." Typed microns did not
                have to match anything the Item Master holds, so a CSA could specify a film
                nobody stocks. */}
            {/* 30.09 §QC (RED): it still came up as a number spinner, because the
                dropdown appeared only when the Item Master recorded a micron for that
                exact substrate + speciality — and the client's LDPE - NATURAL / GUSSET
                items record none. Whenever the substrates come from the Item Master the
                micron is now ALWAYS a dropdown: the exact list, else the substrate's
                microns, else every film / paper micron — with a line saying which. The
                typed number survives only for a site with no film in the Item Master. */}
            <div className="fg">
              <label>{unit}</label>
              {fromMaster.length ? (
                <>
                  <select value={micron} aria-label={`${label} Substrate ${unit}`}
                    disabled={!chosen || (!mc.options.length && !micron)}
                    onChange={(e) => set(`substrate${n}_val`, e.target.value)}>
                    <option value="">{!chosen ? '—' : mc.options.length ? '— select —' : '— no micron in the Item Master —'}</option>
                    {/* a value recorded before the master changed stays selectable */}
                    {micron !== '' && !mc.options.includes(micron)
                      && <option value={micron}>{micron}</option>}
                    {mc.options.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  {chosen && mc.basis !== 'item' && (
                    <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 2 }} aria-label={`${label} micron note`}>
                      {micronChoiceHint(mc.basis, chosen, f[`substrate${n}_specialty`])}
                    </div>
                  )}
                </>
              ) : (
                <input type="number" step="0.1" value={micron} aria-label={`${label} Substrate ${unit}`}
                  onChange={(e) => set(`substrate${n}_val`, e.target.value)} />
              )}
            </div>
            <div />
          </div>
        );
      })}

      {/* Issues 26.10: the rep's requisition, editable by QC — the dispatch form included */}
      {!direct && (
        <CsaRequestEditor form={f} sales={sales}
          onDispatch={(v) => set('dispatch_type', v)}
          onChange={(request) => set('request', request)} />
      )}

      {/* Issues 26.10: "let us change the 'Measurements' header to 'Specifications'" */}
      <div className="ctitle" style={{ marginTop: 12 }}>
        Specifications
        <span className="tag tgr" style={{ marginLeft: 8, fontSize: 9 }} aria-label="Specifications for dispatch form">
          {!dispatchForm ? 'Dispatch form not set' : `Dispatch form: ${dispatchForm}`}
        </span>
      </div>
      <SpecSheet sales={sales} layers={csaLayers(f)} sheet={f.spec} onChange={(sheet) => set('spec', sheet)}
        dispatchForm={dispatchForm} machines={machines} idPrefix="csa"
        lockTracks={!!draft.editId && ((sales.qc_reports || []).find((x) => x.id === draft.editId) || {}).status === 'Quoted'} />

      <div className="fg">
        <label>QC remarks</label>
        <textarea rows={2} value={f.remarks ?? ''} aria-label="QC remarks" onChange={(e) => set('remarks', e.target.value)} />
      </div>

      <div className="fg">
        <label>Comment requested from the plant</label>
        <textarea rows={2} value={f.plant_comment_req} aria-label="Comment requested from the plant" onChange={(e) => set('plant_comment_req', e.target.value)} />
      </div>

      <div className="fbar">
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" onClick={onSubmit} disabled={busy}>{busy ? 'Saving…' : '✓ Save CSA report'}</button>
      </div>
    </div>
  );
}

/**
 * Issues 26.10: "all the details that are mentioned by the sales rep should also be
 * present in the editable format in here - including the despatch form". QC's copy of
 * the requisition; the rep's own stays on the SKU as sent.
 */
function CsaRequestEditor({ form, sales, onDispatch, onChange }) {
  const req = form.request || { despatch_location: '', tentative_qty: '', tentative_date: '', details: {} };
  const details = req.details || {};
  const kind = despatchKind(form.dispatch_type);
  const fields = DESPATCH_FIELDS[kind] || [];
  const shown = fields.filter((fd) => !fd.when || String(details[fields[0].k] || '') === fd.when);
  const put = (patch) => onChange({ ...req, ...patch });
  const putD = (k, v) => onChange({ ...req, details: { ...details, [k]: v } });
  const uom = tentativeUom(form.dispatch_type, details);
  const forms = ddList(sales, 'despatch').map((d) => (Array.isArray(d) ? d[0] : d));
  return (
    <div style={{ marginTop: 10, padding: '8px 10px', border: '1px solid var(--bd)', borderRadius: 8 }} aria-label="Requisition from the sales rep (editable)">
      <div className="ctitle" style={{ fontSize: 12, margin: 0 }}>📨 From the sales rep — correct anything here</div>
      <div className="g4">
        <div className="fg">
          <label>Dispatch form</label>
          <select value={form.dispatch_type || ''} aria-label="CSA dispatch form" onChange={(e) => onDispatch(e.target.value)}>
            <option value="">—</option>
            {form.dispatch_type && !forms.includes(form.dispatch_type) && <option value={form.dispatch_type}>{form.dispatch_type}</option>}
            {forms.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className="fg"><label>Dispatch location</label>
          <input value={req.despatch_location || ''} aria-label="CSA dispatch location" onChange={(e) => put({ despatch_location: e.target.value })} /></div>
        <div className="fg"><label>Tentative quantity{uom ? ` (${uom})` : ''}</label>
          <input type="number" min="0" step="any" value={req.tentative_qty ?? ''} aria-label="CSA tentative quantity"
            onChange={(e) => put({ tentative_qty: e.target.value, tentative_uom: uom })} /></div>
        <div className="fg"><label>Tentative dispatch date</label>
          <input type="date" value={req.tentative_date || ''} aria-label="CSA tentative dispatch date" onChange={(e) => put({ tentative_date: e.target.value })} /></div>
        {shown.map((fd) => (
          <div className="fg" key={fd.k}>
            <label>{fd.label}</label>
            {fd.type === 'radio' || fd.type === 'select' ? (
              <select value={details[fd.k] || ''} aria-label={`CSA ${fd.label}`} onChange={(e) => putD(fd.k, e.target.value)}>
                <option value="">—</option>
                {fd.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input type={fd.type === 'number' ? 'number' : 'text'} step="any" value={details[fd.k] ?? ''} aria-label={`CSA ${fd.label}`}
                onChange={(e) => putD(fd.k, e.target.value)} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function T({ label, v, on }) {
  return <div className="fg"><label>{label}</label><input value={v ?? ''} aria-label={label.replace(' *', '')} onChange={(e) => on(e.target.value)} /></div>;
}
function N({ label, v, on, aria }) {
  return <div className="fg"><label>{label}</label><input type="number" step="0.1" value={v ?? ''} aria-label={aria || label} onChange={(e) => on(e.target.value)} /></div>;
}
function S({ label, v, on, opts }) {
  return (
    <div className="fg">
      <label>{label}</label>
      <select value={v ?? ''} aria-label={label.replace(' *', '')} onChange={(e) => on(e.target.value)}>
        <option value="">—</option>
        {opts.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

/* ─────────────────────────── Plant (PM) side ─────────────────────────── */
function PlantCsa() {
  const { mods, save } = useData();
  const { user } = useAuth();
  const sales = mods.sales || {};
  // 30.09: the plant opens this tab after QC has written the report in another login
  useFreshModule('sales');

  const [openId, setOpenId] = useState(null);
  const [comments, setComments] = useState('');
  const [plate, setPlate] = useState({ ci_per: '', ci_n: '', off_per: '', off_n: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const pending = useMemo(() => csaPendingForPlant(sales), [sales]);
  const done = useMemo(() => csaDoneForPlant(sales), [sales]);

  function open(r) {
    setOpenId(r.id);
    setComments(r.plant_comments || '');
    setPlate({ ...(r.plates || { ci_per: '', ci_n: '', off_per: '', off_n: '' }) });
    setMsg(null);
  }

  async function submit(r) {
    if (!comments.trim()) { setMsg({ t: 'r', text: 'Enter your comments before submitting.' }); return; }
    setBusy(true);
    try {
      await save('sales', (prev) => ({
        ...(prev || {}),
        qc_reports: answerCsaReport((prev && prev.qc_reports) || [], r.id, { comments, plates: plate, user }),
      }), { retry: true });
      setOpenId(null);
      // 30.09 QT1: the plant's answer goes on to the quote desk, not back to QC
      setMsg({ t: 'g', text: '✅ Comments pushed to the Quotation desk.' });
    } catch (e) { setMsg({ t: 'r', text: 'Save failed: ' + (e.message || e) }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <div className="card">
        <div className="ctitle">🧪 CSA awaiting plant comment <span className="tag tgr">{pending.length}</span></div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="tw sy" style={{ maxHeight: 400 }}>
          <table>
            <thead><tr><th style={{ minWidth: 150 }}>Customer or lead</th><th>Job name</th><th>Structure</th><th>Raised</th><th style={{ width: 120, textAlign: 'center' }}></th></tr></thead>
            <tbody>
              {pending.length === 0 ? <tr><td colSpan={5} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>Nothing pending</td></tr>
                : pending.map((r) => (
                  <PlantCsaRow
                    key={r.id} r={r} sales={sales} actionable open={openId === r.id}
                    onOpen={() => (openId === r.id ? setOpenId(null) : open(r))}
                    comments={comments} setComments={setComments}
                    plate={plate} setPlate={setPlate} busy={busy} onSubmit={() => submit(r)}
                  />
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="ctitle">Answered <span className="tag tgr">{done.length}</span></div>
        <div className="tw sy" style={{ maxHeight: 320 }}>
          <table>
            <thead><tr><th style={{ minWidth: 150 }}>Customer or lead</th><th>Job name</th><th>Structure</th><th>Raised</th><th style={{ width: 120, textAlign: 'center' }}>Plate cost</th></tr></thead>
            <tbody>
              {done.length === 0 ? <tr><td colSpan={5} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>Nothing answered yet</td></tr>
                : done.map((r) => (
                  <PlantCsaRow key={r.id} r={r} sales={sales} actionable={false} open={false} />
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/**
 * One CSA row for the plant, plus its expanded answer form.
 *
 * Defined at module scope on purpose: a component declared inside PlantCsa's
 * body would be a NEW component type on every render, so React would unmount
 * and remount this subtree on each keystroke and the inputs would lose what was
 * being typed.
 */
function PlantCsaRow({
  r, sales, actionable, open, onOpen, comments, setComments, plate, setPlate, busy, onSubmit,
}) {
  const ci = csaCompanyItem(sales, r);
  const days = csaDaysSince(r.created_at);
  return (
    <>
      <tr style={r.needs_pm_review ? { background: '#fffaf0' } : undefined}>
        <td style={{ fontWeight: 700 }}>{ci.company}</td>
        <td style={{ fontSize: 11 }}>{ci.item}</td>
        <td style={{ fontSize: 11 }}>{csaStructure(r)}</td>
        <td style={{ fontSize: 11 }}>
          {r.created_at ? fmtDate(String(r.created_at).slice(0, 10)) : '—'} {actionable && <Age days={days} />}
        </td>
        <td style={{ textAlign: 'center' }}>
          {actionable
            ? <button className="btn btn-g" style={{ height: 26, fontSize: 11 }} aria-label={`Answer CSA for ${ci.item}`} onClick={onOpen}>{open ? 'Close' : 'Comment'}</button>
            : <span style={{ fontSize: 11 }}>₹{inr(platesTotal(r.plates))}</span>}
        </td>
      </tr>
      {open && (
        <tr><td colSpan={5} style={{ background: 'var(--bg)', padding: 14 }}>
          {r.remarks && <div className="al al-b" style={{ marginTop: 0 }}>QC remarks: {r.remarks}</div>}
          {r.plant_comment_req && <div className="al al-y" style={{ marginTop: 0 }}>QC asked: {r.plant_comment_req}</div>}
          <div className="fg">
            <label>Plant comments *</label>
            <textarea rows={3} value={comments} aria-label="Plant comments" onChange={(e) => setComments(e.target.value)} />
          </div>
          <div className="ctitle" style={{ marginTop: 4 }}>Plate cost</div>
          <div className="g4" style={{ alignItems: 'end' }}>
            <N label="CI ₹ per plate" v={plate.ci_per} on={(v) => setPlate({ ...plate, ci_per: v })} aria="CI per plate" />
            <N label="CI plates" v={plate.ci_n} on={(v) => setPlate({ ...plate, ci_n: v })} aria="CI plates" />
            <N label="Offset ₹ per plate" v={plate.off_per} on={(v) => setPlate({ ...plate, off_per: v })} aria="Offset per plate" />
            <N label="Offset plates" v={plate.off_n} on={(v) => setPlate({ ...plate, off_n: v })} aria="Offset plates" />
          </div>
          <div className="fbar">
            <span style={{ fontSize: 12, fontWeight: 700 }}>Total plate cost: ₹{inr(platesTotal(plate))}</span>
            <span style={{ flex: 1 }} />
            <button className="btn btn-g" onClick={onSubmit} disabled={busy}>{busy ? 'Saving…' : '✓ Push to Quote'}</button>
          </div>
        </td></tr>
      )}
    </>
  );
}
