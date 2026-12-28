// The production order's documents (V6 §6). Everything printed comes from the order
// itself — its SO, JSS version, operation, machine, planned split quantity and frozen
// targets — the operator never picks another job or quantity. The layout follows the
// machine's template: CI Flexo (8 stations), Miyakoshi offset (6 stations, 19 ink keys),
// Thallo offset (offset + flexo, 28 ink keys), MAP, pouching or the generic sheet.
import PrintArea from './PrintArea.jsx';
import { useEffect, useState } from 'react';
import { V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, hhmm, usePerms } from '../../lib/v6.js';
import { Banner, Loading, useAction } from './ui.jsx';

export default function OpDocuments({ id, doc, onChanged }) {
  const st = useLoad(() => v6.documents(id), [id]);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return undefined;
    const t = setTimeout(() => { window.print(); setPrinting(false); }, 50);
    return () => clearTimeout(t);
  }, [printing]);
  const d = st.data;
  return (
    <Loading state={st}>
      {d && (<>
        {doc === 'MDS' && <MdsView d={d} onPrint={() => setPrinting(true)} />}
        {doc === 'DPR' && <DprView d={d} onPrint={() => setPrinting(true)} onSaved={() => { st.reload(); onChanged(); }} />}
        {doc === 'TRAVEL' && <TravelView d={d} onPrint={() => setPrinting(true)} onSaved={st.reload} />}
        {printing && <PrintArea><Paper d={d} doc={doc} /></PrintArea>}
      </>)}
    </Loading>
  );
}

const released = (d) => !['DRAFT', 'CANCELLED'].includes(d.po.status);
const templateBlocked = (d) => (d.mdsBlocked || []).some((b) => /template/i.test(b));

function MdsView({ d, onPrint }) {
  const blocked = d.mdsBlocked || [];
  return (
    <V2Panel title="Technical instructions" sub={d.template ? `${d.template.name} · template ${d.template.templateCode} r${d.template.revision}` : ''}
      right={<button className="btn btn-g" disabled={blocked.length > 0} onClick={onPrint}>⎙ Print approved MDS/TDS</button>}>
      <div style={{ padding: 14 }}>
        {blocked.map((b) => <V2Note key={b}>{b}</V2Note>)}
        <Paper d={d} doc="MDS" />
      </div>
    </V2Panel>
  );
}

/** The ink colour of a station, from the approved data sheet — the client's sheets name it beside the station. */
const colourOf = (d, s) => (d.targets || {})[`station.${s + 1}.color`] || '';

function dprCols(d) { return ((d.template && d.template.fieldSchema && d.template.fieldSchema.dprColumns) || []); }

function DprView({ d, onPrint, onSaved }) {
  const { can } = usePerms();
  const [rows, setRows] = useState(() => (d.dpr && d.dpr.length ? d.dpr : [{}]).map((r) => ({ rollLabel: r.rollLabel || '', good: r.good ?? '', waste: r.waste ?? '', reject: r.reject ?? '', values: r.values || {} })));
  const [ink, setInk] = useState(d.inkKeys || {});
  const act = useAction();
  const cols = dprCols(d);
  const inkKeys = (d.template && d.template.fieldSchema && d.template.fieldSchema.inkKeys) || 0;
  const stations = (d.template && d.template.fieldSchema && d.template.fieldSchema.stations) || null;
  const editable = ['RELEASED', 'MATERIAL_ISSUED', 'RUNNING', 'PAUSED'].includes(d.po.status) && can('PO_EXECUTE');
  const setRow = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? (k.startsWith('v.') ? { ...r, values: { ...r.values, [k.slice(2)]: v } } : { ...r, [k]: v }) : r)));
  const tot = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  async function save() {
    const payload = rows.filter((r) => r.rollLabel || r.good !== '' || Object.keys(r.values).length).map((r) => ({
      rollLabel: r.rollLabel, good: r.good === '' ? null : Number(r.good), waste: r.waste === '' ? null : Number(r.waste), reject: r.reject === '' ? null : Number(r.reject), values: r.values }));
    const r = await act.run(() => v6.saveDpr(d.po.id, payload, ink), 'Production sheet saved.');
    if (r) onSaved();
  }
  return (
    <V2Panel title={`${d.po.operationKey} · roll-wise production record`} sub="Actual readings per physical roll — stored separately from the approved targets"
      right={<div className="v6-row">
        {editable && <button className="btn btn-s" onClick={() => setRows((r) => [...r, { rollLabel: '', good: '', waste: '', reject: '', values: {} }])}>＋ Add roll</button>}
        {editable && <button className="btn btn-b" disabled={act.busy} onClick={save}>Save DPR</button>}
        <button className="btn btn-g" disabled={!released(d) || templateBlocked(d)} title={templateBlocked(d) ? 'The machine document template is not approved yet' : ''} onClick={onPrint}>⎙ Print production sheet</button></div>}>
      <div style={{ padding: 14 }}>
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        {!editable && <p className="v6-muted">Read-only — readings are entered while the production order is released or running, by production.</p>}
        {inkKeys > 0 && stations && (
          <div className="v6-wrap" style={{ marginBottom: 12 }}>
            <h3 style={{ fontSize: 13 }}>Ink-key readings · {inkKeys} keys</h3>
            <table className="v6-table"><thead><tr><th>Station</th>{Array.from({ length: inkKeys }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
              <tbody>{Array.from({ length: stations.count }, (_, s) => (
                <tr key={s}><td>{s + 1} · {(stations.kinds || [])[s]}{colourOf(d, s) && <b> · {colourOf(d, s)}</b>}</td>{Array.from({ length: inkKeys }, (_, k) => (
                  <td key={k}><input className="v6-cell" style={{ minWidth: 34, width: 38 }} aria-label={`Station ${s + 1} key ${k + 1}`} readOnly={!editable}
                    value={ink[`${s}.${k}`] || ''} onChange={(e) => setInk((x) => ({ ...x, [`${s}.${k}`]: e.target.value }))} /></td>))}</tr>))}</tbody></table>
          </div>
        )}
        <div className="v6-wrap">
          <table className="v6-table">
            <thead><tr><th>#</th><th>Roll / barcode</th><th>Good</th><th>Waste</th><th>Rejected</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}><td>{i + 1}</td>
                  <td><input className="v6-cell" aria-label={`Roll ${i + 1}`} readOnly={!editable} value={r.rollLabel} onChange={(e) => setRow(i, 'rollLabel', e.target.value)} /></td>
                  {['good', 'waste', 'reject'].map((k) => <td key={k}><input className="v6-cell" type="number" min="0" aria-label={`${k} ${i + 1}`} readOnly={!editable} value={r[k]} onChange={(e) => setRow(i, k, e.target.value)} /></td>)}
                  {cols.map((c) => <td key={c.key}><input className="v6-cell" aria-label={`${c.label} ${i + 1}`} readOnly={!editable} value={r.values[c.key] || ''} onChange={(e) => setRow(i, 'v.' + c.key, e.target.value)} /></td>)}
                </tr>))}
              <tr><td /><td><b>Total</b></td><td><b>{num(tot('good'))}</b></td><td><b>{num(tot('waste'))}</b></td><td><b>{num(tot('reject'))}</b></td><td colSpan={cols.length} /></tr>
            </tbody>
          </table>
        </div>
        <p className="v6-muted">Good, waste and rejected are in the production order's unit; the totals must match what is submitted on Stop.</p>
      </div>
    </V2Panel>
  );
}

function TravelView({ d, onPrint, onSaved }) {
  const t = d.travelTemplate;
  const cols = (t && t.fieldSchema && t.fieldSchema.dprColumns) || [];
  const [rows, setRows] = useState(() => (d.travelRows && d.travelRows.length ? d.travelRows : [{ rollLabel: '', values: {} }]));
  const act = useAction();
  if (!d.travelCardApplicable) return <V2Panel title="Travel card"><div className="v6-empty">No travel card applies — this run does not go printing → MAP → pouching.</div></V2Panel>;
  return (
    <V2Panel title="Travel card · printing → MAP → pouching" sub={`Run of ${d.po.so} · JSS ${d.po.spec} v${d.po.jssVersion}`}
      right={<div className="v6-row">
        <button className="btn btn-s" onClick={() => setRows((r) => [...r, { rollLabel: '', values: {} }])}>＋ Add roll</button>
        <button className="btn btn-b" disabled={act.busy} onClick={async () => { const r = await act.run(() => v6.saveTravel(d.po.id, rows), 'Travel card saved.'); if (r) onSaved(); }}>Save</button>
        <button className="btn btn-g" disabled={!t || t.approvalStatus !== 'APPROVED'} onClick={onPrint}>⎙ Print travel card</button></div>}>
      <div style={{ padding: 14 }}>
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        {t && t.approvalStatus !== 'APPROVED' && <V2Note>The travel card template is not approved yet — it can be filled in but not issued.</V2Note>}
        <div className="v6-wrap"><table className="v6-table">
          <thead><tr><th>Physical roll</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}><td><input className="v6-cell" aria-label={`Travel roll ${i + 1}`} value={r.rollLabel || ''} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, rollLabel: e.target.value } : x)))} /></td>
              {cols.map((c) => <td key={c.key}><input className="v6-cell" aria-label={`${c.label} ${i + 1}`} value={(r.values || {})[c.key] || ''}
                onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, values: { ...(x.values || {}), [c.key]: e.target.value } } : x)))} /></td>)}</tr>))}</tbody>
        </table></div>
        <p className="v6-muted">Operations of this run: {(d.runPos || []).map((p) => `${p.poNo} ${p.operationKey} (${p.status.toLowerCase()})`).join(' → ')}</p>
      </div>
    </V2Panel>
  );
}

/** The printable sheet — same data the screen shows; blank lines for the operator. */
export function Paper({ d, doc }) {
  const p = d.po, o = d.order || {}, t = d.template, schema = (t && t.fieldSchema) || {}, targets = d.targets || {};
  const title = doc === 'MDS' ? 'Machine / Technical Data Sheet (MDS / TDS)' : doc === 'DPR' ? `${p.operationKey} Production Sheet` : 'Travel Card';
  const st = schema.stations;
  return (
    <article className="v6-paper">
      <div className="banner">
        <div><b>BLOOMFLEX</b><div style={{ fontSize: 9 }}>Controlled shop-floor form</div></div>
        <div style={{ textAlign: 'center' }}><h2>{title}</h2><div>{t ? `${t.name} · ${t.templateCode} r${t.revision}` : ''}</div></div>
        <div style={{ textAlign: 'right' }}><b>{p.poNo}</b><div>{released(d) ? 'RELEASED PRODUCTION ORDER' : 'NOT RELEASED'}</div></div>
      </div>
      <div className="metas">
        {[['Production order', p.poNo], ['Sales order', p.so], ['Customer', o.customer], ['Job', o.jobName], ['JSS / version', `${p.spec} v${p.jssVersion}`],
          ['Operation', p.operationKey], ['Machine', `${p.machineCode || ''} ${p.machineName || ''}`], ['Planned split qty', `${num(p.plannedQty)} of ${num(o.orderQty)}`],
          ['Date / shift', `${p.planDate} · ${p.shift}`], ['Planned time', `${hhmm(p.startMin)}–${hhmm(p.endMin)}`], ['Production order', p.prodNo ? `${prodLabel(p)} · ${p.runNo}` : p.runNo], ['Status', p.status]].map(([k, v]) =>
          <div key={k}><span>{k}</span><b>{v || '—'}</b></div>)}
      </div>
      {doc === 'MDS' && (<>
        {(schema.sections || []).map((s) => (
          <div key={s.key}><div className="sec">{s.title}</div>
            <table><thead><tr><th style={{ width: '40%' }}>Parameter</th><th>Approved target</th><th>Actual / verified</th></tr></thead>
              <tbody>{s.fields.map((f) => <tr key={f.key}><td>{f.label}{f.unit ? ` (${f.unit})` : ''}</td><td><b>{targets[`${s.key}.${f.key}`] || '—'}</b></td><td>&nbsp;</td></tr>)}</tbody></table></div>))}
        {st && st.count > 0 && (<><div className="sec">Print stations · operation and machine specific</div>
          <table><thead><tr><th>Setting</th>{Array.from({ length: st.count }, (_, i) => <th key={i}>{(st.kinds || [])[i]} {i + 1}</th>)}</tr></thead>
            <tbody>{(st.params || []).map((pp) => <tr key={pp.key}><td>{pp.label}</td>{Array.from({ length: st.count }, (_, i) => <td key={i}>{targets[`station.${i + 1}.${pp.key}`] || '—'}</td>)}</tr>)}</tbody></table></>)}
        <div className="sec">Raw materials for this production order</div>
        <table><thead><tr><th>Item</th><th>Material</th><th>Required</th><th>Roll / lot issued</th></tr></thead>
          <tbody>{(p.materials || []).map((m) => <tr key={m.itemCode}><td>{m.itemCode}</td><td>{m.itemName}</td><td>{num(m.requiredQty, 3)} {m.uom}</td>
            <td>{(p.issues || []).filter((x) => x.kind === 'ISSUE' && x.itemCode === m.itemCode).map((x) => x.rollId).join(', ') || ' '}</td></tr>)}
            {!(p.materials || []).length && <tr><td colSpan={4}>No separate input material for this operation</td></tr>}</tbody></table>
      </>)}
      {doc === 'DPR' && (<>
        {schema.inkKeys > 0 && st && (<><div className="sec">Ink-key register · {schema.inkKeys} keys</div>
          <table><thead><tr><th>Station</th>{Array.from({ length: schema.inkKeys }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
            <tbody>{Array.from({ length: st.count }, (_, s) => <tr key={s}><td>{s + 1}{colourOf(d, s) && ` · ${colourOf(d, s)}`}</td>{Array.from({ length: schema.inkKeys }, (_, k) => <td key={k}>{(d.inkKeys || {})[`${s}.${k}`] || ' '}</td>)}</tr>)}</tbody></table></>)}
        <div className="sec">Roll-wise production readings and wastage</div>
        <table><thead><tr><th>#</th><th>Roll</th><th>Good</th><th>Waste</th><th>Rejected</th>{dprCols(d).map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{[...(d.dpr || []), ...Array.from({ length: Math.max(0, 4 - (d.dpr || []).length) }, () => null)].map((r, i) => (
            <tr key={i} style={{ height: 22 }}><td>{i + 1}</td><td>{r ? r.rollLabel : ''}</td><td>{r ? num(r.good) : ''}</td><td>{r ? num(r.waste) : ''}</td><td>{r ? num(r.reject) : ''}</td>
              {dprCols(d).map((c) => <td key={c.key}>{r ? (r.values || {})[c.key] || '' : ''}</td>)}</tr>))}
            <tr><th /><th>Total</th>{['good', 'waste', 'reject'].map((k) => <th key={k}>{(d.dpr || []).length ? num((d.dpr || []).reduce((a, r) => a + (Number(r[k]) || 0), 0)) : ''}</th>)}<th colSpan={Math.max(1, dprCols(d).length)} /></tr></tbody></table>
      </>)}
      {doc === 'TRAVEL' && (<><div className="sec">Roll traceability · printing → MAP → pouching</div>
        <table><thead><tr><th>Roll</th>{((d.travelTemplate && d.travelTemplate.fieldSchema.dprColumns) || []).map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{(d.travelRows || []).map((r, i) => <tr key={i}><td>{r.rollLabel}</td>{((d.travelTemplate && d.travelTemplate.fieldSchema.dprColumns) || []).map((c) => <td key={c.key}>{(r.values || {})[c.key] || ''}</td>)}</tr>)}</tbody></table></>)}
      <div className="sign"><div>Operator</div><div>Machine in-charge / Supervisor</div><div>QA</div></div>
    </article>
  );
}
