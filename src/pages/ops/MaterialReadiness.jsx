// Material readiness and split-quantity planning (V6 §4): manual BOM check, the
// verified material-ready quantity, and the four separate quantities. The planner
// ENTERS the quantity to plan — the whole ready balance is never scheduled by itself.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, idemKey, usePerms } from '../../lib/v6.js';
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
  const mat = useLoad(() => v6.orderMaterial(so), [so]);
  const parts = useLoad(() => v6.orderParts(so), [so]);
  const act = useAction();
  const [ready, setReady] = useState('');
  const [reason, setReason] = useState('');
  const [bomDlg, setBomDlg] = useState(false);
  const [plan, setPlan] = useState(false);
  const [alloc, setAlloc] = useState(null);
  const o = st.data;
  useEffect(() => { if (o) { setReady(String(o.materialReadyQty ?? 0)); setReason(o.readyExceptionReason || ''); } }, [o]);
  const covered = o ? Number(o.materialCoveredQty || 0) : 0;
  const over = o && Number(ready) > covered;
  const bomBlocked = !!(o && o.gateBom && !o.gateBom.open);   // client 15.12: JSS BOM approved before material
  const reload = () => { st.reload(); mat.reload(); onChanged(); };

  return (
    <Loading state={st}>
      {o && (<>
        <V2Metrics items={[
          { label: 'Order quantity', value: num(o.orderQty) },
          { label: 'Covered by allocated material', value: num(o.materialCoveredQty), detail: 'rolls allocated + issued to this order' },
          { label: 'Verified material-ready', value: num(o.materialReadyQty), tone: o.readyException ? 'warn' : '',
            detail: o.readyException ? 'authorised exception' : Number(o.materialReadyQty) < Number(o.orderQty) ? 'partial' : 'full' },
          { label: 'Committed to runs', value: num(o.materialCommittedQty), detail: `FG delivered ${num(o.deliveredQty)}` },
          { label: 'Available to plan', value: num(o.availableToPlan), tone: 'blue' },
          { label: 'Material not ready', value: num(o.materialUnreadyQty), tone: Number(o.materialUnreadyQty) > 0 ? 'warn' : '' },
        ]} />
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        <V2Panel title={`${o.so} · ${o.jobName || ''}`} sub={`JSS ${o.spec} v${o.jssVersion} · ${o.customer} · due ${o.due || '—'}`}
          right={can('RUN_PLAN') ? <button className="btn btn-g" disabled={!o.gate2.open || Number(o.availableToPlan) <= 0} onClick={() => setPlan(true)}>Plan quantity →</button> : null}>
          <div style={{ padding: 14 }}>
            {/* Client 15.12: material check needs JSS A + B + C (the BOM tab approved);
                planning needs A + B + C + D (the Machine Data Sheet as well). */}
            {bomBlocked && <V2Note>{o.gateBom.reason}{' '}
              <button type="button" className="btn btn-s v6-note-link" onClick={() => nav(`/ops/jss?spec=${encodeURIComponent(o.spec)}&tab=BOM`)}>Open JSS {o.spec} · BOM →</button></V2Note>}
            {!o.gate2.open && !bomBlocked && <V2Note>{o.gate2.reason}</V2Note>}
            {o.readyException && <V2Note>Material-ready is an authorised exception above the allocated material: “{o.readyExceptionReason}” — {o.readyExceptionBy}, {String(o.readyExceptionAt || '').replace('T', ' ').slice(0, 16)}.</V2Note>}
            <div className="v6-between" style={{ marginBottom: 12 }}>
              <div><b>Manual BOM check</b><div className="v6-muted">{o.bomApproved ? 'Reviewed and approved for this order.' : 'No BOM review recorded for this order.'}</div></div>
              {!o.bomApproved && <button className="btn btn-s" onClick={() => setBomDlg(true)}>Review & approve BOM</button>}
            </div>
            <div className="v6-between">
              <div style={{ maxWidth: 560 }}>
                <b>Verified material-ready quantity</b>
                <div className="v6-muted">Allocated material covers <b>{num(covered)}</b> units. Variance: <b>{num(Number(ready || 0) - covered)}</b>.</div>
                {over && <div className="al al-y" role="alert" style={{ marginTop: 6 }}>
                  {can('READY_OVERRIDE') ? 'This is above the allocated material — record the reason for the authorised exception.' : 'This is above the allocated material. Allocate rolls first.'}</div>}
              </div>
              <div className="v6-row">
                <input className="v6-cell" style={{ width: 120 }} type="number" min="0" step="1" aria-label="Material-ready quantity" value={ready} onChange={(e) => setReady(e.target.value)} />
                {over && can('READY_OVERRIDE') && <input className="v6-cell" style={{ width: 240 }} aria-label="Exception reason" placeholder="Reason for the exception" value={reason} onChange={(e) => setReason(e.target.value)} />}
                <button className="btn btn-b" disabled={act.busy || ready === '' || (bomBlocked && Number(ready) > 0) || (over && (!can('READY_OVERRIDE') || !reason.trim()))}
                  title={bomBlocked ? o.gateBom.reason : ''}
                  onClick={async () => { const r = await act.run(() => v6.setReady(so, Number(ready), over ? reason : undefined), 'Material-ready quantity saved.'); if (r) reload(); }}>Save</button>
              </div>
            </div>
          </div>
        </V2Panel>
        <V2Panel title="BOM requirement and allocated rolls" sub="Required for the full order, rolls held for it, issued net of returns, and the order units this covers">
          <Loading state={mat}>
            <Table rows={mat.data} rowKey={(l) => l.itemId} empty="No BOM lines on the order's JSS version." cols={[
              { label: 'Operation', key: 'operation' }, { label: 'Item', render: (l) => <><b>{l.itemCode}</b><div className="v6-muted">{l.itemName}</div></> },
              { label: 'Required (order)', render: (l) => `${num(l.requiredForOrder, 3)} ${l.uom || ''}` },
              { label: 'Allocated rolls', render: (l) => (l.rolls || []).map((r) => `${r.rollId} (${num(r.qty, 2)})`).join(', ') || '—' },
              { label: 'Allocated', render: (l) => num(l.allocated, 3) }, { label: 'Issued (net)', render: (l) => num(l.issuedNet, 3) },
              { label: 'Units covered', render: (l) => <b>{num(l.unitsCovered)}</b> },
              { label: '', render: (l) => can('RUN_PLAN') && !bomBlocked && (l.freeRolls || []).some((r) => Number(r.free) > 0)
                ? <button className="btn btn-s" onClick={() => setAlloc(l)}>Allocate roll</button> : null }]} />
          </Loading>
        </V2Panel>
        <V2Panel title={o.prodNo ? `Production order ${o.prodNo}` : 'Production order parts'}
          sub="Each part (1/n) runs like its own production order. Material is issued part by part — a part can start on what has arrived while the rest is awaited."
          right={<button className="btn btn-s" onClick={() => nav('/ops/planner')}>3-Day Planner →</button>}>
          <Loading state={parts}>
            {!(parts.data || []).length ? <div className="v6-empty">No part planned yet. Plan a quantity above — each plan becomes the next part of this order's production order.</div> : (
              <div className="v6-parts">
                {parts.data.map((pt) => <PartCard key={pt.id} pt={pt} />)}
              </div>)}
          </Loading>
        </V2Panel>
        <Confirm open={bomDlg} title={`Approve the BOM of ${so}`} busy={act.busy} confirmLabel="Approve BOM"
          onClose={() => setBomDlg(false)}
          onConfirm={async () => { const r = await act.run(() => v6.approveBom(so, 'Reviewed in Operations'), 'BOM review recorded.'); if (r) { setBomDlg(false); reload(); } }}>
          <p>Confirm that the BOM and route of {so} (JSS {o.spec} v{o.jssVersion}) have been checked against the order.</p>
        </Confirm>
        <Confirm open={!!alloc} title={alloc ? `Allocate ${alloc.itemCode} to ${so}` : ''} busy={act.busy} confirmLabel="Allocate" onClose={() => setAlloc(null)}
          disabled={!alloc || !alloc.pick}
          onConfirm={async () => {
            const roll = alloc.freeRolls.find((r) => String(r.unitId) === String(alloc.pick));
            const r = await act.run(() => v6.allocate(so, roll.unitId, Number(roll.free)), `${roll.rollId} allocated to ${so}.`);
            if (r) { setAlloc(null); reload(); }
          }}>
          {alloc && <Field label="Physical roll (whole free quantity is held for this order)">
            <select aria-label="Roll to allocate" value={alloc.pick || ''} onChange={(e) => setAlloc({ ...alloc, pick: e.target.value })}>
              <option value="">Pick a roll…</option>
              {alloc.freeRolls.filter((r) => Number(r.free) > 0).map((r) => <option key={r.unitId} value={r.unitId}>{r.rollId} · {num(r.free, 2)} {r.uom} free · {r.location || ''}</option>)}
            </select></Field>}
        </Confirm>
        {plan && <PlanDialog order={o} onClose={() => setPlan(false)} onDone={() => { setPlan(false); reload(); nav('/ops/planner'); }} />}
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

const PART_MAT = { ISSUED: ['Material issued', 'ok'], PARTLY_ISSUED: ['Part of the material issued', 'part'], NOT_ISSUED: ['Material not issued yet', 'none'], NO_BOM: ['No BOM lines', 'none'] };

/** One split part of the production order and its material: required for the part, issued net of returns, still short. */
function PartCard({ pt }) {
  const [label, tone] = PART_MAT[pt.materialStatus] || [pt.materialStatus, 'none'];
  return (
    <div className={'v6-part-card ' + tone}>
      <div className="v6-part-head">
        <div><b>{prodLabel(pt)}</b><div className="v6-muted">{pt.runNo} · {num(pt.qty)} units</div></div>
        <div className="v6-part-tags"><Status value={pt.status} /><span className={'v6-mat-tag ' + tone}>{label}</span></div>
      </div>
      {pt.material.length > 0 && <table className="v6-table v6-part-mat">
        <thead><tr><th>Item</th><th>Required</th><th>Issued</th><th>Short</th></tr></thead>
        <tbody>{pt.material.map((m) => {
          const req = Number(m.required) || 0;
          const pct = req > 0 ? Math.min(100, Math.round((Number(m.issuedNet) || 0) * 100 / req)) : 0;
          return (
            <tr key={m.itemId}>
              <td><b>{m.itemCode}</b><div className="v6-muted">{m.itemName}</div></td>
              <td>{num(m.required, 3)} {m.uom || ''}</td>
              <td><div className="v6-bar" title={`${pct}% issued`}><i style={{ width: pct + '%' }} /></div>{num(m.issuedNet, 3)}</td>
              <td>{Number(m.short) > 0 ? <b className="v6-warn-text">{num(m.short, 3)}</b> : <span className="v6-muted">—</span>}</td>
            </tr>);
        })}</tbody>
      </table>}
    </div>
  );
}
