// Invoicing & order closure (V6 §8). Invoices are generated on the Invoice screen (its
// numbering, GST and layout are the live ones); for a V6 order the server accepts only
// quantities dispatched and not yet invoiced, links each invoice to the dispatches it
// bills, and a repeated Generate never bills twice. Orders close here once fully
// invoiced, or short-close with a reason.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, num, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function Invoicing() {
  const { role } = useAuth();
  const { can } = usePerms();
  const nav = useNavigate();
  const st = useLoad(() => v6.balances(), []);
  const act = useAction();
  const [close, setClose] = useState(null);
  const [reason, setReason] = useState('');
  const rows = Array.isArray(st.data) ? st.data : [];
  const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  const canInvoice = ['account', 'padmin', 'superadmin'].includes(role);
  const full = (r) => Number(r.invoiced) >= Number(r.orderQty);
  const links = rows.flatMap((r) => (r.invoices || []).map((l) => ({ ...l, so: r.so })));
  return (
    <V2Page crumb="BLOOMFLEX / INVOICING" title="Invoice & sales order closure"
      subtitle="Invoice only dispatched, not-yet-invoiced quantities at the sales order price; close the order once it is invoiced.">
      <V2Metrics items={[{ label: 'Dispatched', value: num(sum('dispatched')) }, { label: 'Invoiced', value: num(sum('invoiced')) },
        { label: 'Dispatched, not invoiced', value: num(sum('toInvoice')), tone: 'blue' },
        { label: 'Fully invoiced orders', value: num(rows.filter((r) => r.state === 'FULLY_INVOICED').length), tone: 'good' }]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <V2Panel title="Sales order financial position">
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.so} empty="No V6 orders." cols={[
            { label: 'SO', render: (r) => <><b>{r.so}</b><div className="v6-muted">{r.customer}</div></> }, { label: 'Order', render: (r) => num(r.orderQty) },
            { label: 'Dispatched', render: (r) => num(r.dispatched) }, { label: 'Invoiced', render: (r) => num(r.invoiced) },
            { label: 'Dispatched, not invoiced', render: (r) => <b>{num(r.toInvoice)}</b> }, { label: 'SO price / unit', render: (r) => r.unitPrice != null ? '₹ ' + num(r.unitPrice, 2) : '—' },
            { label: 'Status', render: (r) => <Status value={r.closed ? 'COMPLETED' : r.state} /> },
            { label: '', render: (r) => <div className="v6-row">
              {canInvoice && !r.closed && Number(r.toInvoice) > 0 && <button className="btn btn-g" onClick={() => nav('/invoice?so=' + encodeURIComponent(r.so))}>Invoice →</button>}
              {can('ORDER_CLOSE') && !r.closed && <button className="btn btn-s" onClick={() => { setReason(''); setClose(r); }}>{full(r) ? 'Close order' : 'Short-close'}</button>}
            </div> }]} />
        </Loading>
      </V2Panel>
      <V2Panel title="Invoices against dispatches" sub="Each invoice line is linked to the dispatch it bills">
        <Table rows={links} empty="No invoices raised yet." cols={[{ label: 'Invoice', render: (l) => <b>{l.invNo}</b> }, { label: 'SO', key: 'so' },
          { label: 'Dispatch', key: 'dispatchNo' }, { label: 'Quantity', render: (l) => num(l.qty) }, { label: 'When', render: (l) => String(l.ts || '').replace('T', ' ').slice(0, 16) },
          { label: 'By', key: 'actor' }]} />
      </V2Panel>
      <Confirm open={!!close} title={close ? `${full(close) ? 'Close' : 'Short-close'} ${close.so}` : ''} busy={act.busy}
        confirmLabel={close && full(close) ? 'Close order' : 'Short-close order'} danger={close && !full(close)}
        disabled={close && !full(close) && !reason.trim()} onClose={() => setClose(null)}
        onConfirm={async () => { const r = await act.run(() => v6.closeOrder(close.so, reason), `${close.so} closed.`); if (r) { setClose(null); st.reload(); } }}>
        {close && (full(close)
          ? <p>{close.so} is fully invoiced ({num(close.invoiced)} of {num(close.orderQty)}).</p>
          : <><p>{num(close.invoiced)} of {num(close.orderQty)} is invoiced; the remaining {num(Number(close.orderQty) - Number(close.invoiced))} will not be produced or billed.</p>
            <Field label="Reason (required)"><textarea rows={2} aria-label="Close reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field></>)}
      </Confirm>
    </V2Page>
  );
}
