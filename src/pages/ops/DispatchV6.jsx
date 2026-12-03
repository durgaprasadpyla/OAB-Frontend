// Finished goods & dispatch (V6 §8): only QC-released FG of the order can leave, in
// partial or full lots, with vehicle and packing details and a dispatch history.
import { useState } from 'react';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, useLoad, num, idemKey } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function DispatchV6() {
  const bal = useLoad(() => v6.balances(), []);
  const list = useLoad(() => v6.dispatches(), []);
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [f, setF] = useState({});
  const rows = Array.isArray(bal.data) ? bal.data : [];
  const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  function open(r) { setF({ qty: String(Math.min(Number(r.fgAvailable), Number(r.openOrderQty))), vehicle: '', reference: '', packing: '', date: '' }); setDlg({ r, key: idemKey('dsp') }); }
  return (
    <V2Page crumb="BLOOMFLEX / FG & DISPATCH" title="Finished goods & dispatch"
      subtitle="Dispatch QC-released finished goods against sales orders, with delivery and packing details and partial / full status.">
      <V2Metrics items={[{ label: 'FG released by QC', value: num(sum('fgReleased')) }, { label: 'FG available', value: num(sum('fgAvailable')), tone: 'good' },
        { label: 'Dispatched', value: num(sum('dispatched')) }, { label: 'Dispatches', value: num((list.data || []).length) }]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <V2Panel title="FG available by sales order">
        <Loading state={bal}>
          <Table rows={rows} rowKey={(r) => r.so} empty="No V6 orders." cols={[
            { label: 'SO', render: (r) => <><b>{r.so}</b><div className="v6-muted">{r.customer}</div></> }, { label: 'JSS', key: 'spec' },
            { label: 'Order', render: (r) => num(r.orderQty) }, { label: 'FG released', render: (r) => num(r.fgReleased) },
            { label: 'Dispatched', render: (r) => num(r.dispatched) }, { label: 'FG available', render: (r) => <b>{num(r.fgAvailable)}</b> },
            { label: 'Open order', render: (r) => num(r.openOrderQty) }, { label: 'State', render: (r) => <Status value={r.state} /> },
            { label: '', render: (r) => <button className="btn btn-g" disabled={Number(r.fgAvailable) <= 0 || Number(r.openOrderQty) <= 0 || r.closed} onClick={() => open(r)}>Dispatch</button> }]} />
        </Loading>
      </V2Panel>
      <V2Panel title="Dispatch register">
        <Loading state={list}>
          <Table rows={list.data} rowKey={(d) => d.id} empty="No dispatches yet." cols={[{ label: 'Dispatch', render: (d) => <b>{d.dispatchNo}</b> }, { label: 'SO', key: 'so' },
            { label: 'Date', render: (d) => String(d.dispatchDate || '').slice(0, 10) }, { label: 'Qty', render: (d) => num(d.qty) }, { label: 'Invoiced', render: (d) => num(d.invoicedQty) }, { label: 'Vehicle', key: 'vehicle' },
            { label: 'Reference', key: 'reference' }, { label: 'Packing', key: 'packing' }, { label: 'Status', render: (d) => <Status value={d.status} /> }, { label: 'By', key: 'actor' }]} />
        </Loading>
      </V2Panel>
      <Confirm open={!!dlg} title={dlg ? `Dispatch · ${dlg.r.so}` : ''} busy={act.busy} confirmLabel="Post dispatch"
        disabled={!(Number(f.qty) > 0) || !String(f.vehicle || '').trim()} onClose={() => setDlg(null)}
        onConfirm={async () => { const r = await act.run(() => v6.createDispatch({ so: dlg.r.so, ...f, qty: Number(f.qty) }, dlg.key), `Dispatch posted for ${dlg.r.so}.`); if (r) { setDlg(null); bal.reload(); list.reload(); } }}>
        {dlg && <p className="v6-muted">{num(dlg.r.fgAvailable)} QC-released FG available; {num(dlg.r.openOrderQty)} of the order still to dispatch.</p>}
        <div className="v6-form">
          <Field label="Quantity"><input type="number" min="1" aria-label="Dispatch quantity" value={f.qty || ''} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
          <Field label="Dispatch date"><input type="date" aria-label="Dispatch date" value={f.date || ''} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Vehicle / transporter"><input aria-label="Vehicle" value={f.vehicle || ''} onChange={(e) => setF({ ...f, vehicle: e.target.value })} /></Field>
          <Field label="DC / LR reference"><input aria-label="Reference" value={f.reference || ''} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        </div>
        <Field label="Packing details"><textarea rows={2} aria-label="Packing details" value={f.packing || ''} onChange={(e) => setF({ ...f, packing: e.target.value })} /></Field>
      </Confirm>
    </V2Page>
  );
}
