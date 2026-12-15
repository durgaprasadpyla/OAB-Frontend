// 3-Day Planner — production runs and their operation slots on each machine, inside the
// machine calendar's windows. Draft runs hold their slots; releasing a run creates (and
// freezes) one production order per route operation.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, hhmm, idemKey, usePerms } from '../../lib/v6.js';
import { AutoMoves, Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';
import { PlanDialog } from './MaterialReadiness.jsx';

const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const todayIso = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** A run is a split part of the order's production order (client 15.12); older runs keep their run number. */
const runName = (r, first) => (r.prodNo ? prodLabel(r) : `${first ? 'Run' : 'run'} ${r.runNo}`);

export default function PlannerV6() {
  const nav = useNavigate();
  const { can } = usePerms();
  const runs = useLoad(() => v6.runs(), []);
  const orders = useLoad(() => v6.orders(false), []);
  const [from, setFrom] = useState(todayIso());
  const pos = useLoad(() => v6.posAfterCheck('DRAFT,RELEASED,MATERIAL_ISSUED,RUNNING,PAUSED,QC_HOLD,QC_CLEARED,COMPLETED'), []);
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [reason, setReason] = useState('');
  const [planFor, setPlanFor] = useState(null);
  const days = [0, 1, 2].map((i) => addDays(from, i));
  const ready = (orders.data || []).filter((o) => Number(o.availableToPlan) > 0);

  const grid = useMemo(() => {
    const m = {};
    for (const p of pos.data || []) {
      if (!days.includes(p.planDate)) continue;
      const k = p.machineCode || '—';
      (m[k] = m[k] || {})[p.planDate] = [...((m[k] || {})[p.planDate] || []), p];
    }
    return m;
  }, [pos.data, days]);

  async function doRelease() {
    const r = await act.run(() => v6.releaseRun(dlg.run.id, dlg.key), `${runName(dlg.run, true)} released — ${dlg.run.operationPos.length} production orders created.`);
    if (r) { setDlg(null); runs.reload(); pos.reload(); }
  }
  async function doCancel() {
    const r = await act.run(() => v6.cancelRun(dlg.run.id, reason), `${runName(dlg.run, true)} cancelled; its quantity is available to plan again.`);
    if (r) { setDlg(null); setReason(''); runs.reload(); pos.reload(); orders.reload(); }
  }

  const all = runs.data || [];
  return (
    <V2Page crumb="BLOOMFLEX / 3-DAY PLANNER" title="Three-day rolling production planner"
      subtitle="Plan exact quantities across route operations, eligible machines and real operating windows. Material-ready quantity stays separate from planned quantity."
      actions={<><input type="date" className="v6-cell" style={{ width: 150 }} aria-label="Planner start date" value={from} onChange={(e) => setFrom(e.target.value || todayIso())} />
        <button className="btn btn-s" onClick={() => nav('/ops/calendar')}>Machine calendar</button></>}>
      <V2Metrics items={[
        { label: 'Orders with quantity to plan', value: num(ready.length) },
        { label: 'Draft runs', value: num(all.filter((r) => r.status === 'DRAFT').length), tone: 'warn' },
        { label: 'Released runs', value: num(all.filter((r) => r.status === 'RELEASED').length), tone: 'blue' },
        { label: 'Operations in view', value: num(Object.values(grid).reduce((a, m) => a + Object.values(m).reduce((b, l) => b + l.length, 0), 0)) },
      ]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <AutoMoves moves={pos.data && pos.data.moves} />
      <div className="v6-grid12">
        <V2Panel title="Ready-to-plan queue" sub="Approved JSS + BOM check + quantity left">
          <div style={{ padding: 10 }}>
            <Loading state={orders}>
              {ready.map((o) => (
                <div key={o.so} className="v6-pick">
                  <b>{o.so} · {o.customer}</b>
                  <small>JSS {o.spec} v{o.jssVersion} · order {num(o.orderQty)} · ready {num(o.materialReadyQty)}</small>
                  <small>scheduled {num(o.scheduledQty)} · available {num(o.availableToPlan)}</small>
                  <div className="v6-row" style={{ marginTop: 6 }}>
                    <button className="btn btn-g" disabled={!o.gate2.open || !can('RUN_PLAN')} title={o.gate2.open ? '' : o.gate2.reason} onClick={() => setPlanFor(o)}>Select quantity →</button>
                  </div>
                </div>
              ))}
              {!ready.length && <div className="v6-empty">Nothing ready to plan.</div>}
            </Loading>
          </div>
        </V2Panel>
        <div>
          <V2Panel title="Machine × day" sub={`${days[0]} – ${days[2]}`}>
            <Loading state={pos}>
              <div className="v6-wrap">
                <table className="v6-table">
                  <thead><tr><th>Machine</th>{days.map((d) => <th key={d}>{d}</th>)}</tr></thead>
                  <tbody>
                    {Object.keys(grid).sort().map((mc) => (
                      <tr key={mc}><td><b>{mc}</b></td>{days.map((d) => (
                        <td key={d}>{(grid[mc][d] || []).sort((a, b) => a.startMin - b.startMin).map((p) => (
                          <div key={p.id} className="v6-pick" style={{ padding: '6px 8px', marginBottom: 4 }} onClick={() => nav('/ops/pos?id=' + p.id)}>
                            <b style={{ fontSize: 12 }}>{p.poNo}</b>
                            <small>{p.so} · {p.operationKey} · {hhmm(p.startMin)}–{hhmm(p.endMin)} · {p.shift}</small>
                            <Status value={p.status} />
                          </div>))}</td>))}</tr>))}
                    {!Object.keys(grid).length && <tr><td colSpan={4} className="v6-empty">No production orders in these three days.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Loading>
          </V2Panel>
          <V2Panel title="Production runs">
            <Loading state={runs}>
              <Table rows={all} rowKey={(r) => r.id} empty="No runs yet." cols={[
                { label: 'Production order', render: (r) => <><b className="v6-nowrap">{prodLabel(r)}</b>{r.prodNo && <div className="v6-muted">{r.runNo}</div>}</> }, { label: 'SO', key: 'so' }, { label: 'JSS', render: (r) => `${r.spec} v${r.jssVersion}` },
                { label: 'Qty', render: (r) => num(r.qty) },
                { label: 'Operations', render: (r) => r.operationPos.map((p) => `${p.operationKey}@${p.machineCode || '—'} ${String(p.planDate).slice(5, 10)} ${hhmm(p.startMin)}`).join(' → ') },
                { label: 'Status', render: (r) => <Status value={r.status} /> },
                { label: '', render: (r) => <div className="v6-row">
                  {can('RUN_RELEASE') && r.status === 'DRAFT' && <button className="btn btn-g" onClick={() => setDlg({ kind: 'release', run: r, key: idemKey('rel') })}>Release</button>}
                  {can('RUN_RELEASE') && ['DRAFT', 'RELEASED'].includes(r.status) && <button className="btn btn-s" onClick={() => setDlg({ kind: 'cancel', run: r })}>Cancel</button>}
                </div> }]} />
            </Loading>
          </V2Panel>
        </div>
      </div>
      <Confirm open={!!dlg && dlg.kind === 'release'} title={dlg ? `Release ${runName(dlg.run)}` : ''} busy={act.busy} confirmLabel="Release run" onConfirm={doRelease} onClose={() => setDlg(null)}>
        {dlg && <p>Releasing creates {dlg.run.operationPos.length} production orders for {num(dlg.run.qty)} units of {dlg.run.so}, frozen on JSS {dlg.run.spec} v{dlg.run.jssVersion}. Machine slots are checked again before release.</p>}
      </Confirm>
      <Confirm open={!!dlg && dlg.kind === 'cancel'} danger title={dlg ? `Cancel ${runName(dlg.run)}` : ''} busy={act.busy} confirmLabel="Cancel run"
        disabled={!reason.trim()} onConfirm={doCancel} onClose={() => { setDlg(null); setReason(''); }}>
        <Field label="Reason (required)"><textarea rows={2} aria-label="Cancel reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Confirm>
      {planFor && <PlanDialog order={planFor} onClose={() => setPlanFor(null)} onDone={() => { setPlanFor(null); runs.reload(); pos.reload(); orders.reload(); }} />}
    </V2Page>
  );
}
