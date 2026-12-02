// Sales Orders linked to an approved JSS version. Orders are still entered on the New PO
// screen (it now refuses a JSS whose Specifications and Route are not approved, and
// freezes the order on that version); this register shows them with their quantities.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { OPS_ROLES } from '../../lib/roles.js';
import { v6, useLoad, num } from '../../lib/v6.js';
import { Loading, Status, Table } from './ui.jsx';

export default function SalesOrders() {
  const { role } = useAuth();
  const nav = useNavigate();
  const [closed, setClosed] = useState(false);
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
          <Table rows={rows} rowKey={(r) => r.so} onRow={(r) => nav('/ops/readiness?so=' + encodeURIComponent(r.so))}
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
      <V2Note tone="blue">Orders created before V6 went live stay on their existing planning screens.</V2Note>
    </V2Page>
  );
}
