// Invoicing & order closure (V6 §8). Invoices are generated on the existing Invoice
// screen (live numbering, GST and print layout unchanged); for a V6 order the server
// refuses any quantity above what was dispatched and not yet invoiced.
import { Link } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, useLoad, num } from '../../lib/v6.js';
import { Loading, Status, Table } from './ui.jsx';

export default function Invoicing() {
  const { role } = useAuth();
  const st = useLoad(() => v6.balances(), []);
  const rows = Array.isArray(st.data) ? st.data : [];
  const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  return (
    <V2Page crumb="BLOOMFLEX / INVOICING" title="Invoice & sales order closure"
      subtitle="Invoice only dispatched, not-yet-invoiced quantities at the sales order price; an order is ready to close once fully invoiced."
      actions={['account', 'padmin', 'superadmin'].includes(role) ? <Link className="btn btn-g" to="/invoice">Open invoice screen →</Link> : null}>
      <V2Metrics items={[{ label: 'Dispatched', value: num(sum('dispatched')) }, { label: 'Invoiced', value: num(sum('invoiced')) },
        { label: 'To invoice', value: num(sum('toInvoice')), tone: 'blue' }, { label: 'Fully invoiced orders', value: num(rows.filter((r) => r.state === 'FULLY_INVOICED').length), tone: 'good' }]} />
      <V2Panel title="Sales order financial position">
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.so} empty="No V6 orders." cols={[
            { label: 'SO', render: (r) => <><b>{r.so}</b><div className="v6-muted">{r.customer}</div></> }, { label: 'Order', render: (r) => num(r.orderQty) },
            { label: 'Dispatched', render: (r) => num(r.dispatched) }, { label: 'Invoiced', render: (r) => num(r.invoiced) },
            { label: 'Dispatched, not invoiced', render: (r) => <b>{num(r.toInvoice)}</b> }, { label: 'SO price / unit', render: (r) => r.unitPrice != null ? '₹ ' + num(r.unitPrice, 2) : '—' },
            { label: 'Closure', render: (r) => <Status value={r.closed ? 'COMPLETED' : r.state} /> }]} />
        </Loading>
      </V2Panel>
      <V2Note>Closing an order stays a manual step (Daily Update → Close) until the closure policy is confirmed. Tax, numbering, credit notes and the invoice layout are unchanged.</V2Note>
    </V2Page>
  );
}
