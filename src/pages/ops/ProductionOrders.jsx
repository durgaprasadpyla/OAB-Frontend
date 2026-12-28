// Operation-level production orders (V6 §5): one per scheduled route operation, with its
// frozen JSS version, machine, materials, execution, QC and output. Documents (MDS/TDS,
// DPR, travel card) open from here — from the production order's own context.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel, V2Note } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, hhmm, STATUS_LABEL, usePerms, idemKey } from '../../lib/v6.js';
import { AutoMoves, Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';
import DailyReports from './DailyReportPrinting.jsx';
import { dailyForm } from '../../lib/dailyReport.js';
import OpDocuments from './OpDocuments.jsx';
import OutputRolls from './OutputRolls.jsx';
import AlternateMaterial, { useAlternates } from './AlternateMaterial.jsx';

const FLOW = ['RELEASED', 'MATERIAL_ISSUED', 'RUNNING', 'QC_HOLD', 'QC_CLEARED', 'COMPLETED'];

export default function ProductionOrders() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const list = useLoad(() => v6.posAfterCheck(status), [status]);
  const id = params.get('id') || (list.data && list.data[0] && String(list.data[0].id)) || '';
  const rows = list.data || [];
  const count = (s) => rows.filter((r) => r.status === s).length;
  const waiting = useAltQueue(list.data);
  return (
    <V2Page crumb="BLOOMFLEX / PRODUCTION ORDERS" title="Operation-level production orders"
      subtitle="Every scheduled route operation has its own production order, machine, materials, execution, QC and completion.">
      <V2Metrics items={[
        { label: 'Production orders', value: num(rows.length) },
        { label: 'Awaiting material', value: num(count('RELEASED')) },
        { label: 'Running / paused', value: num(count('RUNNING') + count('PAUSED')), tone: 'blue' },
        { label: 'QC hold', value: num(count('QC_HOLD')), tone: count('QC_HOLD') ? 'warn' : '' },
        { label: 'Completed', value: num(count('COMPLETED')), tone: 'good' },
      ]} />
      <AutoMoves moves={list.data && list.data.moves} />
      {waiting.length > 0 && (
        <div className="al al-y" role="status" aria-label="Alternate materials waiting for approval">
          <span><b>{waiting.length} alternate material{waiting.length === 1 ? '' : 's'} waiting for your approval:</b>{' '}
            {waiting.map((a, i) => (<span key={a.id}>{i ? ' · ' : ''}
              <button className="v6-linkbtn" onClick={() => setParams({ id: String(a.operationPoId) })}>{a.poNo}: {a.stdItemCode} → {a.altItemCode}</button></span>))}
          </span>
        </div>)}
      <div className="v6-grid12">
        <V2Panel title="Production orders" right={<select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>{Object.keys(STATUS_LABEL).filter((k) => ['DRAFT', ...FLOW, 'PAUSED', 'REJECTED', 'CANCELLED'].includes(k)).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
        </select>}>
          <div style={{ padding: 10, maxHeight: '75vh', overflow: 'auto' }}>
            <Loading state={list}>
              {rows.map((p) => (
                <button key={p.id} className={'v6-pick' + (String(p.id) === id ? ' active' : '')} onClick={() => setParams({ id: String(p.id) })}>
                  <b>{p.poNo} · {p.operationKey}</b>
                  {p.prodNo && <small className="v6-part">{prodLabel(p)}</small>}
                  <small>{p.so} · {num(p.plannedQty)} · {p.machineCode || '—'} · {p.planDate} {hhmm(p.startMin)}</small>
                  <Status value={p.status} />
                </button>
              ))}
              {!rows.length && <div className="v6-empty">No production orders. Release a run in the 3-Day Planner.</div>}
            </Loading>
          </div>
        </V2Panel>
        <div>{id ? <PoDetail key={id} id={Number(id)} onChanged={list.reload} /> : null}</div>
      </div>
    </V2Page>
  );
}

export function PoContext({ p }) {
  return (
    <div className="v6-context">
      <div><small>Production order</small><strong>{p.poNo}</strong>{p.prodNo && <span className="v6-part">{prodLabel(p)}</span>}</div>
      <div><small>Sales order / JSS</small><strong>{p.so} · {p.spec} v{p.jssVersion}</strong></div>
      <div><small>Operation / machine</small><strong>{p.operationKey} · {p.machineCode || '—'} {p.machineName ? `(${p.machineName})` : ''}</strong></div>
      <div><small>Planned split quantity</small><strong>{num(p.plannedQty)} units {p.inputCap != null && Number(p.inputCap) !== Number(p.plannedQty) ? `· may work ${num(p.inputCap)}` : ''}</strong></div>
      <div><small>Schedule</small><strong>{p.planDate} · shift {p.shift} · {hhmm(p.startMin)}–{hhmm(p.endMin)}</strong></div>
      <div><small>Status</small><Status value={p.status} /></div>
    </div>
  );
}

/** Alternate-material requests still missing an approval this login can give (QC or PM side). */
function useAltQueue(refresh) {
  const { can } = usePerms();
  const qc = can('ALT_APPROVE_QC'), pm = can('ALT_APPROVE_PM');
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!qc && !pm) { setRows([]); return undefined; }
    let live = true;
    v6.pendingAlternates().then((r) => { if (live) setRows((Array.isArray(r) ? r : []).filter((a) => (qc && !a.qcBy) || (pm && !a.pmBy))); }).catch(() => {});
    return () => { live = false; };
  }, [qc, pm, refresh]);
  return rows;
}

function PoDetail({ id, onChanged }) {
  const st = useLoad(() => v6.po(id), [id]);
  const { can } = usePerms();
  const act = useAction();
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [move, setMove] = useState(null);
  const [tab, setTab] = useState('overview');
  useEffect(() => { setTab('overview'); }, [id]);
  const p = st.data;
  return (
    <Loading state={st}>
      {p && (<>
        <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
        <V2Panel title={`${p.poNo} · ${p.operationKey}`} sub={`${p.prodNo ? prodLabel(p) + ' · ' : ''}Run ${p.runNo} · ${p.customer || ''}`}
          right={can('RUN_RELEASE') && ['DRAFT', 'RELEASED', 'MATERIAL_ISSUED'].includes(p.status)
            ? <div className="v6-row">
              <button className="btn btn-s" onClick={() => setMove({ machineId: '', date: '', start: '' })}>Reschedule</button>
              <button className="btn btn-s" onClick={() => setCancel(true)}>Cancel production order</button></div> : null}>
          <div style={{ padding: 14 }}>
            <PoContext p={p} />
            {p.prerequisiteLate && <div className="al al-y" role="alert">A prerequisite will not be ready by the planned start — this order cannot start before it is QC-cleared. Reschedule it.</div>}
            <div className="v6-steps">
              {FLOW.map((s) => <span key={s} className={'step' + (p.status === s || (s === 'RUNNING' && p.status === 'PAUSED') ? ' on' : '')}>{STATUS_LABEL[s]}</span>)}
            </div>
            <div className="v6-tabs" role="tablist" style={{ marginTop: 12 }}>
              {[['overview', 'Overview'], ['MDS', 'Machine data sheet (MDS/TDS)'], ['DPR', 'Production sheet / DPR'],
                ...(dailyForm(p) ? [['DAILY', `Daily report – ${dailyForm(p).name}`]] : []), ['TRAVEL', 'Travel card']].map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={'v6-tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
          </div>
        </V2Panel>
        {tab === 'overview' ? <PoOverview p={p} onChanged={() => { st.reload(); onChanged(); }} />
          : tab === 'DAILY' && dailyForm(p) ? <DailyReports key={p.id} p={p} />
            : <OpDocuments id={id} doc={tab} onChanged={() => { st.reload(); onChanged(); }} />}
        <Confirm open={!!move} title={`Reschedule ${p.poNo}`} busy={act.busy} confirmLabel="Reschedule" onClose={() => setMove(null)}
          onConfirm={async () => {
            const body = move.date && move.start ? { machineId: move.machineId ? Number(move.machineId) : undefined, date: move.date, start: move.start } : {};
            const r = await act.run(() => v6.reschedule(p.id, body), `${p.poNo} rescheduled; dependent orders that would start too early were moved after it.`);
            if (r) { setMove(null); st.reload(); onChanged(); }
          }}>
          {move && <>
            <p className="v6-muted">Leave the date empty to take the earliest free window after its prerequisites (plus the operation's handoff time). Dependent orders follow automatically.</p>
            <div className="v6-form">
              <Field label="Machine id (optional)"><input aria-label="Machine id" value={move.machineId} onChange={(e) => setMove({ ...move, machineId: e.target.value })} placeholder={String(p.machineId || '')} /></Field>
              <Field label="Date"><input type="date" aria-label="Reschedule date" value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value })} /></Field>
              <Field label="Start"><input type="time" aria-label="Reschedule start" value={move.start} onChange={(e) => setMove({ ...move, start: e.target.value })} /></Field>
            </div></>}
        </Confirm>
        <Confirm open={cancel} danger title={`Cancel ${p.poNo}`} busy={act.busy} confirmLabel="Cancel production order" disabled={!reason.trim()}
          onClose={() => { setCancel(false); setReason(''); }}
          onConfirm={async () => { const r = await act.run(() => v6.poCommand(p.id, 'cancel', { reason }, idemKey('cancel')), `${p.poNo} cancelled.`); if (r) { setCancel(false); setReason(''); st.reload(); onChanged(); } }}>
          <p className="v6-muted">Material issued to this order must be returned to stores first. Its machine time is released.</p>
          <Field label="Reason (required)"><textarea rows={2} aria-label="Cancel reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </Confirm>
      </>)}
    </Loading>
  );
}

function PoOverview({ p, onChanged }) {
  const alts = useAlternates(p.id);
  const altOf = (code) => alts.rows.find((a) => a.status === 'APPROVED' && a.altItemCode === code);
  return (<>
    <div className="v6-grid2">
      <V2Panel title="Dependencies" sub={p.dependenciesMet ? 'All prerequisites completed' : 'Waiting for prerequisite production orders'}>
        <Table rows={p.dependencies} empty="First operation — no prerequisites." cols={[
          { label: 'Order', key: 'poNo' }, { label: 'Operation', key: 'operationKey' }, { label: 'Status', render: (d) => <Status value={d.status} /> },
          { label: 'Accepted', render: (d) => num(d.acceptedQty) }]} />
      </V2Panel>
      <V2Panel title="Execution & QC">
        <div style={{ padding: 12 }}>
          {[['Operator', p.operator], ['Actual start', String(p.actualStart || '—').replace('T', ' ').slice(0, 16)], ['Actual end', String(p.actualEnd || '—').replace('T', ' ').slice(0, 16)],
            ['Good / waste / rejected', p.reportedGood != null ? `${num(p.reportedGood)} / ${num(p.reportedWaste)} / ${num(p.reportedReject)}` : '—'],
            ['Setup / QC hold', p.reportedGood != null ? `${num(p.reportedSetup)} / ${num(p.reportedQcHold)}` : '—'],
            ['QC accepted', num(p.acceptedQty)], ['Output posted', (p.output || []).map((o) => `${o.kind} ${num(o.qty)} · ${o.eventId}`).join(', ') || '—'],
            ['Notes', p.notes || '—']].map(([k, v]) => <div key={k} className="v6-kv"><span>{k}</span><b>{v || '—'}</b></div>)}
          {p.statusReason && <V2Note>{p.statusReason}</V2Note>}
        </div>
      </V2Panel>
    </div>
    <V2Panel title="Materials for this operation" sub="BOM snapshot of the frozen JSS version, for this production order's quantity">
      <Table rows={p.materials} empty="No separate input BOM for this operation." cols={[
        { label: 'Item', render: (m) => { const a = altOf(m.itemCode); return <span>{m.itemCode}{a && <span className="v6-alt-tag" title={`Alternate for ${a.stdItemCode} — ${a.remark}`}>alternate for {a.stdItemCode}</span>}</span>; } },
        { label: 'Material', key: 'itemName' }, { label: 'Required', render: (m) => `${num(m.requiredQty, 3)} ${m.uom || ''}` },
        { label: 'Rolls issued', render: (m) => (p.issues || []).filter((t) => t.kind === 'ISSUE' && t.itemCode === m.itemCode).map((t) => `${t.rollId} (${num(t.qty, 2)})`).join(', ') || 'Not issued' }]} />
      <Table rows={p.consumption} empty="" cols={[{ label: 'Roll', key: 'rollId' }, { label: 'Item', key: 'itemCode' }, { label: 'Issued', render: (c) => num(c.issued, 3) },
        { label: 'Returned', render: (c) => num(c.returned, 3) }, { label: 'Consumed', render: (c) => <b>{num(c.consumed, 3)} {c.uom || ''}</b> }]} />
    </V2Panel>
    <AlternateMaterial p={p} alts={alts.rows} onChanged={() => { alts.reload(); if (onChanged) onChanged(); }} />
    <OutputRolls p={p} />
    <V2Panel title="History">
      <Table rows={p.events} empty="No events." cols={[{ label: 'When', render: (e) => String(e.ts || '').replace('T', ' ').slice(0, 16) }, { label: 'Event', key: 'type' },
        { label: 'From → to', render: (e) => `${e.fromStatus || '—'} → ${e.toStatus || '—'}` }, { label: 'Operator', key: 'operator' }, { label: 'By', key: 'actor' }, { label: 'Note', key: 'note' }]} />
    </V2Panel>
  </>);
}
