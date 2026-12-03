// Material readiness and split-quantity planning (V6 §4): manual BOM check, the
// verified material-ready quantity, and the four separate quantities. The planner
// ENTERS the quantity to plan — the whole ready balance is never scheduled by itself.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { v6, useLoad, num, idemKey, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function MaterialReadiness() {
  const [params] = useSearchParams();
  const list = useLoad(() => v6.orders(false), []);
  const [so, setSo] = useState(params.get('so') || '');
  useEffect(() => { if (!so && list.data && list.data.length) setSo(list.data[0].so); }, [list.data, so]);
  return (
    <V2Page crumb="BLOOMFLEX / MATERIAL READINESS" title="BOM check & material readiness"
      subtitle="Validate the order's BOM, confirm the material-ready quantity (full or partial) and plan exactly the quantity to produce now.">
      <div className="v6-grid12">
        <V2Panel title="Orders">
          <div style={{ padding: 10 }}>
            <Loading state={list}>
              {(list.data || []).map((o) => (
                <button key={o.so} className={'v6-pick' + (o.so === so ? ' active' : '')} onClick={() => setSo(o.so)}>
                  <b>{o.so} · {o.customer}</b>
                  <small>JSS {o.spec} v{o.jssVersion} · ready {num(o.materialReadyQty)} / {num(o.orderQty)}</small>
                  <small><Status value={o.bomApproved ? 'APPROVED' : 'PENDING'} /> BOM · available {num(o.availableToPlan)}</small>
                </button>
              ))}
              {list.data && !list.data.length && <div className="v6-empty">No open V6 orders.</div>}
            </Loading>
          </div>
        </V2Panel>
        <div>{so ? <OrderReadiness key={so} so={so} onChanged={list.reload} /> : <div className="v6-empty">Pick an order.</div>}</div>
      </div>
    </V2Page>
  );
}

function OrderReadiness({ so, onChanged }) {
  const nav = useNavigate();
  const { can } = usePerms();
  const st = useLoad(() => v6.order(so), [so]);
  const act = useAction();
  const [ready, setReady] = useState('');
  const [bomDlg, setBomDlg] = useState(false);
  const [plan, setPlan] = useState(false);
  const o = st.data;
  useEffect(() => { if (o) setReady(String(o.materialReadyQty ?? 0)); }, [o]);

  return (
    <Loading state={st}>
      {o && (<>
        <V2Metrics items={[
          { label: 'Order quantity', value: num(o.orderQty) },
          { label: 'Material-ready', value: num(o.materialReadyQty), detail: Number(o.materialReadyQty) < Number(o.orderQty) ? 'partial' : 'full' },
          { label: 'Already scheduled', value: num(o.scheduledQty) },
          { label: 'Available to plan', value: num(o.availableToPlan), tone: 'blue' },
          { label: 'Material not ready', value: num(o.materialUnreadyQty), tone: Number(o.materialUnreadyQty) > 0 ? 'warn' : '' },
        ]} />
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        <V2Panel title={`${o.so} · ${o.jobName || ''}`} sub={`JSS ${o.spec} v${o.jssVersion} · ${o.customer} · due ${o.due || '—'}`}
          right={can('RUN_PLAN') ? <button className="btn btn-g" disabled={!o.gate2.open || Number(o.availableToPlan) <= 0} onClick={() => setPlan(true)}>Plan quantity →</button> : null}>
          <div style={{ padding: 14 }}>
            {!o.gate2.open && <V2Note>{o.gate2.reason}</V2Note>}
            <div className="v6-between" style={{ marginBottom: 12 }}>
              <div><b>Manual BOM check</b><div className="v6-muted">{o.bomApproved ? 'Reviewed and approved for this order.' : 'No BOM review recorded for this order.'}</div></div>
              {!o.bomApproved && <button className="btn btn-s" onClick={() => setBomDlg(true)}>Review & approve BOM</button>}
            </div>
            <div className="v6-between">
              <div style={{ maxWidth: 520 }}>
                <b>Verified material-ready quantity</b>
                <div className="v6-muted">Physical rolls are allocated to the order on the Material Readiness (PLAN) screen; allocated material covers {o.materialEligibleQty != null ? num(o.materialEligibleQty) : '—'} units ({o.materialStatus || '—'}).</div>
              </div>
              <div className="v6-row">
                <input className="v6-cell" style={{ width: 120 }} type="number" min="0" step="1" aria-label="Material-ready quantity" value={ready} onChange={(e) => setReady(e.target.value)} />
                <button className="btn btn-b" disabled={act.busy || ready === ''} onClick={async () => { const r = await act.run(() => v6.setReady(so, Number(ready)), 'Material-ready quantity saved.'); if (r) { st.reload(); onChanged(); } }}>Save</button>
              </div>
            </div>
          </div>
        </V2Panel>
        <V2Panel title="Production runs of this order">
          <Table rows={o.runs} rowKey={(r) => r.id} onRow={() => nav('/ops/planner')} empty="No runs planned yet."
            cols={[{ label: 'Run', key: 'runNo' }, { label: 'Quantity', render: (r) => num(r.qty) }, { label: 'Status', render: (r) => <Status value={r.status} /> }]} />
        </V2Panel>
        <Confirm open={bomDlg} title={`Approve the BOM of ${so}`} busy={act.busy} confirmLabel="Approve BOM"
          onClose={() => setBomDlg(false)}
          onConfirm={async () => { const r = await act.run(() => v6.approveBom(so, 'Reviewed in Operations'), 'BOM review recorded.'); if (r) { setBomDlg(false); st.reload(); onChanged(); } }}>
          <p>Confirm that the BOM and route of {so} (JSS {o.spec} v{o.jssVersion}) have been checked against the order.</p>
        </Confirm>
        {plan && <PlanDialog order={o} onClose={() => setPlan(false)} onDone={() => { setPlan(false); st.reload(); onChanged(); nav('/ops/planner'); }} />}
      </>)}
    </Loading>
  );
}

/** Quantity to plan → feasible machine slots (or the reasons) → create a draft run. */
export function PlanDialog({ order, onClose, onDone }) {
  const [qty, setQty] = useState('');
  const [from, setFrom] = useState('');
  const [pv, setPv] = useState(null);
  const act = useAction();
  const [key] = useState(() => idemKey('run'));
  async function preview() {
    setPv(null);
    const r = await act.run(() => v6.preview(order.so, Number(qty), from));
    if (r) setPv(r);
  }
  return (
    <Confirm open title={`Plan a production run · ${order.so}`} busy={act.busy} confirmLabel="Create draft run"
      disabled={!pv || !pv.feasible} onClose={onClose}
      onConfirm={async () => { const r = await act.run(() => v6.createRun(order.so, Number(qty), from, key)); if (r) onDone(r); }}>
      <div className="v6-form">
        <Field label="Order quantity"><input readOnly value={num(order.orderQty)} /></Field>
        <Field label="Material-ready"><input readOnly value={num(order.materialReadyQty)} /></Field>
        <Field label="Already scheduled"><input readOnly value={num(order.scheduledQty)} /></Field>
        <Field label="Available to plan"><input readOnly value={num(order.availableToPlan)} /></Field>
        <Field label="Quantity to plan now"><input type="number" min="1" step="1" max={order.availableToPlan} aria-label="Quantity to plan now" value={qty} onChange={(e) => { setQty(e.target.value); setPv(null); }} /></Field>
        <Field label="Earliest start date"><input type="date" aria-label="Earliest start date" value={from} onChange={(e) => { setFrom(e.target.value); setPv(null); }} /></Field>
      </div>
      <button className="btn btn-b" onClick={preview} disabled={act.busy || !(Number(qty) > 0)}>Find machine slots</button>
      <Banner msg={act.msg} />
      {pv && (<div style={{ marginTop: 10 }}>
        {!pv.feasible && <div className="al al-y" role="alert">Not scheduled: {(pv.errors || []).join(' · ')}</div>}
        <Table rows={pv.operations} cols={[
          { label: 'Op', render: (o) => `${o.stageSeq}. ${o.department}` },
          { label: 'Machine', render: (o) => o.scheduled ? o.machineCode : '—' },
          { label: 'Day / shift', render: (o) => o.scheduled ? `${o.date} · ${o.shift}` : '—' },
          { label: 'Time', render: (o) => o.scheduled ? `${o.start}–${o.end}` : '—' },
          { label: 'Minutes', render: (o) => o.minutes ?? '—' },
          { label: 'Result', render: (o) => o.scheduled ? <Status value="APPROVED" /> : <span className="v6-muted">{o.reason}</span> }]} />
      </div>)}
    </Confirm>
  );
}
