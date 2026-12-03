// Reports (V6 phase 9): production, machine utilisation, material consumption, QC,
// SFG/FG output, dispatch, invoice and the audit trail — read from the database, with
// an Excel download of what is on screen.
import { useState } from 'react';
import { V2Page, V2Panel } from '../../components/V2Ui.jsx';
import { exportAOA } from '../../lib/xlsx.js';
import { v6, useLoad } from '../../lib/v6.js';
import { Field, Loading, Table } from './ui.jsx';

const REPORTS = [
  ['production', 'Production by order'], ['utilisation', 'Machine utilisation'], ['material-consumption', 'Material consumption by production order'],
  ['trace', 'Traceability (order, dispatch or roll)'], ['qc', 'QC inspections'], ['outputs', 'SFG / FG output movements'], ['dispatch', 'Dispatches'], ['invoices', 'Invoice position'], ['audit', 'Audit trail'],
];

export default function ReportsV6() {
  const [name, setName] = useState('production');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [entity, setEntity] = useState('');
  const st = useLoad(() => (name === 'trace' && !entity ? Promise.resolve(null) : v6.report(name, { from, to, entityId: entity })), [name, from, to, entity]);
  const rows = Array.isArray(st.data) ? st.data : [];
  const cols = rows.length ? Object.keys(rows[0]).filter((k) => k !== 'details' && k !== 'id') : [];
  const show = (v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).replace('T', ' ').replace(/\.\d+Z?$/, ''));
  return (
    <V2Page crumb="BLOOMFLEX / REPORTS" title="Reports & production records"
      subtitle="Production, machines, material, rolls, quality, stock output, dispatch, invoices and audit history."
      actions={<button className="btn btn-s" disabled={!rows.length} onClick={() => exportAOA([cols, ...rows.map((r) => cols.map((c) => show(r[c])))], `BloomFlex_${name}.xlsx`, name.slice(0, 30))}>⬇ Excel</button>}>
      <V2Panel>
        <div className="v6-row" style={{ padding: 12 }}>
          <Field label="Report"><select aria-label="Report" value={name} onChange={(e) => setName(e.target.value)}>{REPORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          {['production', 'utilisation'].includes(name) && <>
            <Field label="From"><input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><input type="date" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} /></Field></>}
          {name === 'audit' && <Field label="Order / JSS / run contains"><input aria-label="Audit filter" value={entity} onChange={(e) => setEntity(e.target.value)} /></Field>}
          {name === 'trace' && <Field label="Sales order, dispatch no. or roll id"><input aria-label="Trace key" defaultValue={entity} onKeyDown={(e) => { if (e.key === 'Enter') setEntity(e.target.value.trim()); }} onBlur={(e) => setEntity(e.target.value.trim())} /></Field>}
        </div>
      </V2Panel>
      <V2Panel title={(REPORTS.find(([k]) => k === name) || [])[1]} sub={name === 'trace' ? '' : `${rows.length} rows`}>
        {name === 'trace' ? (entity ? <Loading state={st}><Trace t={st.data} /></Loading> : <div className="v6-empty">Enter a sales order, dispatch number or roll id.</div>) : <Loading state={st}>
          <Table rows={rows} empty="No records." cols={cols.map((c) => ({ label: c.replace(/([A-Z])/g, ' $1').replace(/_/g, ' '), key: c, render: (r) => show(r[c]) }))} />
        </Loading>}
      </V2Panel>
    </V2Page>
  );
}

/** Genealogy: order → runs → production orders → QC → SFG/FG → rolls (GRN, supplier, batch) → dispatches → invoices. */
function Trace({ t }) {
  if (!t) return null;
  return (
    <div style={{ padding: 12 }}>
      <p className="v6-muted">{t.kind === 'ROLL' ? `Roll ${t.key} was used by:` : t.kind === 'DISPATCH' ? `Dispatch ${t.key} belongs to:` : `Sales order ${t.key}:`}</p>
      {(t.orders || []).map((o) => (
        <div key={o.so} style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 14 }}>Sales order {o.so}</h3>
          {(o.productionOrders || []).map((p) => (
            <div key={p.poNo} className="v6-pick" style={{ cursor: 'default' }}>
              <b>{p.poNo} · {p.operationKey} · {p.machine} · JSS v{p.jssVersion}</b>
              <small>{p.runNo} · operator {p.operator || '—'} · good {p.good ?? '—'} · QC accepted {p.accepted ?? '—'} · {p.status}</small>
              {(p.materials || []).map((m) => <small key={m.rollId}>Roll {m.rollId} ({m.itemCode}) · GRN {m.grnNo || '—'} · {m.supplier || ''} batch {m.batch || '—'} · issued {m.issued} − returned {m.returned} = consumed {m.consumed} {m.uom || ''}</small>)}
              {(p.qc || []).map((q) => <small key={q.eventId}>QC {q.eventId}: {q.decision} by {q.inspector} · accepted {q.accepted} · rejected {q.rejected}{q.reason ? ` (${q.reason})` : ''}</small>)}
              {(p.output || []).map((x) => <small key={x.eventId}>Posted {x.kind} {x.qty} · {x.eventId}</small>)}
            </div>))}
          {(o.dispatches || []).map((d) => <div key={d.dispatchNo} className="v6-muted">Dispatch {d.dispatchNo}: {d.qty} · invoiced {d.invoicedQty} · {d.vehicle || ''} {d.reference || ''}</div>)}
          {(o.invoices || []).map((i, k) => <div key={k} className="v6-muted">Invoice {i.invNo}: {i.qty} against {i.dispatchNo}</div>)}
        </div>))}
    </div>
  );
}
