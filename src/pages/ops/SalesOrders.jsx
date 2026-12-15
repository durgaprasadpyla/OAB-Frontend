// Sales Orders linked to an approved JSS version. Orders are still entered on the New PO
// screen (it now refuses a JSS whose Specifications and Route are not approved, and
// freezes the order on that version); this register shows them with their quantities.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { OPS_ROLES } from '../../lib/roles.js';
import { v6, prodLabel, useLoad, num } from '../../lib/v6.js';
import { Loading, Status, Table } from './ui.jsx';

export default function SalesOrders() {
  const { role } = useAuth();
  const nav = useNavigate();
  const [closed, setClosed] = useState(false);
  const [sel, setSel] = useState('');
  const st = useLoad(() => v6.orders(closed), [closed]);
  const rows = Array.isArray(st.data) ? st.data : [];
  const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  return (
    <V2Page crumb="BLOOMFLEX / SALES ORDERS" title="Sales orders · approved JSS + route"
      subtitle="A sales order references an existing JSS at its approved version; planning another run for the order never creates another JSS."
      actions={OPS_ROLES.includes(role) ? <Link className="btn btn-g" to="/po">＋ Enter sales order</Link> : null}>
      <V2Metrics items={[
        { label: 'Sales orders', value: num(rows.length) },
        { label: 'Total demand', value: num(sum('orderQty')) },
        { label: 'Material-ready', value: num(sum('materialReadyQty')) },
        { label: 'Scheduled in runs', value: num(sum('scheduledQty')) },
        { label: 'Dispatched / invoiced', value: `${num(sum('dispatched'))} / ${num(sum('invoiced'))}` },
      ]} />
      <V2Panel title="Sales order register" right={<label className="v6-muted"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> include closed</label>}>
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.so} onRow={(r) => setSel(r.so)} selected={(r) => r.so === sel}
            empty="No V6 sales orders yet. Orders entered after V6 went live appear here."
            cols={[
              { label: 'SO / customer', render: (r) => <><b>{r.so}</b><div className="v6-muted">{r.customer}</div></> },
              { label: 'JSS · version', render: (r) => `${r.spec} · v${r.jssVersion}` },
              { label: 'Job', key: 'jobName' },
              { label: 'Order', render: (r) => num(r.orderQty) },
              { label: 'Ready', render: (r) => num(r.materialReadyQty) },
              { label: 'Scheduled', render: (r) => num(r.scheduledQty) },
              { label: 'Available to plan', render: (r) => num(r.availableToPlan) },
              { label: 'Price / unit', render: (r) => r.unitPrice != null ? '₹ ' + num(r.unitPrice, 2) : '—' },
              { label: 'Due', key: 'due' },
              { label: 'BOM check', render: (r) => <Status value={r.bomApproved ? 'APPROVED' : 'PENDING'} /> },
              { label: 'Status', render: (r) => <Status value={r.closed ? 'COMPLETED' : Number(r.invoiced) >= Number(r.orderQty) ? 'FULLY_INVOICED' : Number(r.dispatched) > 0 ? 'PARTIALLY_DISPATCHED' : 'OPEN'} /> },
            ]} />
        </Loading>
      </V2Panel>
      {sel && <Reconciliation so={sel} onReadiness={() => nav('/ops/readiness?so=' + encodeURIComponent(sel))} />}
    </V2Page>
  );
}

/** Every quantity of one order in one place: order → material → runs → operations → QC → stock → dispatch → invoice. */
function Reconciliation({ so, onReadiness }) {
  const st = useLoad(() => v6.reconciliation(so), [so]);
  const r = st.data;
  return (
    <V2Panel title={`Order reconciliation · ${so}`} sub="Planned, produced, rejected, accepted, posted, dispatched, invoiced and outstanding"
      right={<button className="btn btn-s" onClick={onReadiness}>Material readiness →</button>}>
      <Loading state={st}>
        {r && (<div style={{ padding: 12 }}>
          <div className="v6-form" style={{ marginBottom: 10 }}>
            {[['Ordered', r.orderQty], ['Material-ready', r.materialReadyQty], ['SFG posted', r.sfgPosted], ['FG posted (QC-accepted)', r.fgPosted],
              ['FG in stock', r.fgInStock], ['Dispatched', r.dispatched], ['Invoiced', r.invoiced], ['Dispatched, not invoiced', r.dispatchedNotInvoiced],
              ['Still to produce', r.outstandingToProduce], ['Still to dispatch', r.outstandingToDispatch], ['Still to invoice', r.outstandingToInvoice]].map(([k, v]) =>
              <div key={k} className="v6-kv"><span>{k}</span><b>{num(v)}</b></div>)}
          </div>
          {(r.runs || []).map((run) => (
            <div key={run.id} style={{ marginBottom: 10 }}>
              <div className="v6-row"><b>{prodLabel(run)}</b><span className="v6-muted">{run.prodNo ? `${run.runNo} · ` : ''}{num(run.qty)} planned · JSS v{run.jssVersion}</span><Status value={run.status} /></div>
              <Table rows={run.operations} cols={[{ label: 'Order', key: 'poNo' }, { label: 'Operation', key: 'operationKey' }, { label: 'Planned', render: (o) => num(o.planned) },
                { label: 'Good', render: (o) => num(o.good) }, { label: 'Waste', render: (o) => num(o.waste) }, { label: 'Rejected', render: (o) => num(o.reject) },
                { label: 'QC accepted', render: (o) => num(o.accepted) }, { label: 'Posted', render: (o) => o.posted || '—' }, { label: 'Status', render: (o) => <Status value={o.status} /> }]} />
            </div>))}
          {!(r.runs || []).length && <div className="v6-empty">No production runs yet.</div>}
        </div>)}
      </Loading>
    </V2Panel>
  );
}
