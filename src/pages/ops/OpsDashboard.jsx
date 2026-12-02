import { useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, useLoad, num, hhmm } from '../../lib/v6.js';
import { Loading, Status, Table } from './ui.jsx';

const STEPS = [
  ['Sales order', 'orders', 'Approved JSS specifications and route'],
  ['Material readiness', 'readiness', 'BOM check, rolls allocated, ready quantity'],
  ['Plan run → production orders', 'planner', 'One production order per route operation'],
  ['Material issue', 'stores', 'Whole rolls issued against the production order'],
  ['Production', 'execution', 'Start / pause / stop, roll-wise DPR'],
  ['QC release', 'qc', 'Hold, clear or reject'],
  ['SFG / FG', 'pos', 'Accepted output posted once'],
  ['Master reconfirmation', 'reviews', 'Actuals vs BOM / route / MDS'],
  ['Dispatch', 'dispatch', 'QC-released finished goods only'],
  ['Invoice & close', 'invoicing', 'Dispatched quantity only'],
];

export default function OpsDashboard() {
  const nav = useNavigate();
  const st = useLoad(() => v6.dashboard(), []);
  const d = st.data || {};
  const po = d.poByStatus || {};
  return (
    <V2Page crumb="BLOOMFLEX / OPERATIONS" title="Operations dashboard"
      subtitle="Job specification through production orders, quality release, dispatch and invoicing.">
      <Loading state={st}>
        <V2Metrics items={[
          { label: 'Open V6 sales orders', value: num(d.openOrders) },
          { label: 'JSS open for orders', value: num(d.jssGate1), detail: `${num(d.jssPendingApprovals)} tab approvals pending` },
          { label: 'Production orders running', value: num((po.RUNNING || 0) + (po.PAUSED || 0)), tone: 'blue' },
          { label: 'On QC hold', value: num(po.QC_HOLD), tone: po.QC_HOLD ? 'warn' : '' },
          { label: 'FG released', value: num(d.fgPosted), detail: `SFG ${num(d.sfgPosted)} · dispatched ${num(d.dispatched)}` },
        ]} />
        <V2Panel title="Order-to-invoice flow" sub="Steps 3–8 repeat for every route operation">
          <div className="v6-steps" style={{ padding: 14 }}>
            {STEPS.map(([t, k, s], i) => (
              <button key={t} className="v6-pick" style={{ width: 'auto', marginBottom: 0 }} onClick={() => nav('/ops/' + k)} title={s}>
                <b>{i + 1}. {t}</b><small>{s}</small>
              </button>
            ))}
          </div>
        </V2Panel>
        <div className="v6-grid2">
          <V2Panel title="Production orders by status">
            <Table cols={[{ label: 'Status', render: (r) => <Status value={r.s} /> }, { label: 'Orders', key: 'n' }]}
              rows={Object.entries(po).filter(([, n]) => n > 0).map(([s, n]) => ({ s, n }))} empty="No production orders yet." />
          </V2Panel>
          <V2Panel title={`Today's production orders · ${d.today || ''}`}>
            <Table rowKey={(r) => r.id} onRow={(r) => nav('/ops/pos?id=' + r.id)}
              cols={[{ label: 'Order', key: 'poNo' }, { label: 'SO', key: 'so' }, { label: 'Operation', key: 'operationKey' },
                { label: 'Machine', key: 'machineCode' }, { label: 'Time', render: (r) => `${hhmm(r.startMin)}–${hhmm(r.endMin)}` },
                { label: 'Status', render: (r) => <Status value={r.status} /> }]}
              rows={d.todayPos} empty="Nothing scheduled today." />
          </V2Panel>
        </div>
        <V2Panel title="Masters and documents">
          <div className="v6-row" style={{ padding: 14 }}>
            <span className="v6-muted">Master reviews pending: <b>{num(d.reviewsPending)}</b></span>
            <span className="v6-muted">· Machine document templates approved: <b>{num(d.templatesApproved)}</b> (draft {num(d.templatesDraft)})</span>
            <span className="v6-muted">· Runs: draft <b>{num(d.runsDraft)}</b>, released <b>{num(d.runsReleased)}</b></span>
          </div>
        </V2Panel>
      </Loading>
    </V2Page>
  );
}
