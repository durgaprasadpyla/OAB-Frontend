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
  ['qc', 'QC inspections'], ['outputs', 'SFG / FG output movements'], ['dispatch', 'Dispatches'], ['invoices', 'Invoice position'], ['audit', 'Audit trail'],
];

export default function ReportsV6() {
  const [name, setName] = useState('production');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [entity, setEntity] = useState('');
  const st = useLoad(() => v6.report(name, { from, to, entityId: entity }), [name, from, to, entity]);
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
        </div>
      </V2Panel>
      <V2Panel title={(REPORTS.find(([k]) => k === name) || [])[1]} sub={`${rows.length} rows`}>
        <Loading state={st}>
          <Table rows={rows} empty="No records." cols={cols.map((c) => ({ label: c.replace(/([A-Z])/g, ' $1').replace(/_/g, ' '), key: c, render: (r) => show(r[c]) }))} />
        </Loading>
      </V2Panel>
    </V2Page>
  );
}
