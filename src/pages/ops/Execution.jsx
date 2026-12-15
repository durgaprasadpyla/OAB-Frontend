// Production execution (V6 §5, §7): start / pause / resume / stop per production order.
// Stop submits the actual output and places it on QC hold — nothing goes to stock here.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, hhmm, idemKey, usePerms } from '../../lib/v6.js';
import { AutoMoves, Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';

export default function Execution() {
  const nav = useNavigate();
  const { can } = usePerms();
  const st = useLoad(() => v6.posAfterCheck('RELEASED,MATERIAL_ISSUED,RUNNING,PAUSED,QC_HOLD'), []);
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [f, setF] = useState({});
  const rows = Array.isArray(st.data) ? st.data : [];
  const n = (s) => rows.filter((r) => r.status === s).length;

  function open(kind, p) { setF({ operator: p.operator || '', good: '', setup: '0', waste: '0', reject: '0', qcHold: '0', notes: '', reason: '' }); setDlg({ kind, p, key: idemKey(kind) }); }
  async function submit() {
    const { kind, p, key } = dlg;
    const body = kind === 'stop' ? { operator: f.operator, good: Number(f.good), setup: Number(f.setup || 0), waste: Number(f.waste || 0), reject: Number(f.reject || 0), qcHold: Number(f.qcHold || 0), notes: f.notes }
      : kind === 'pause' ? { reason: f.reason } : { operator: f.operator };
    const r = await act.run(() => v6.poCommand(p.id, kind, body, key),
      kind === 'stop' ? `${p.poNo} stopped — output is on QC hold.` : `${p.poNo} ${kind === 'start' ? 'started' : kind === 'pause' ? 'paused' : 'resumed'}.`);
    if (r) { setDlg(null); st.reload(); }
  }
  // Everything the operator accounts for on Stop, shown live against what the order may use.
  const stopTotal = ['good', 'qcHold', 'setup', 'waste', 'reject'].reduce((t, k) => t + (Number(f[k]) || 0), 0);
  const overCap = !!(dlg && dlg.kind === 'stop' && dlg.p.inputCap != null && stopTotal > Number(dlg.p.inputCap));
  const valid = dlg && (dlg.kind === 'pause' ? f.reason.trim() : dlg.kind === 'stop' ? f.good !== '' && f.operator.trim() && !overCap && (Number(f.waste) + Number(f.reject) === 0 || f.notes.trim()) : f.operator.trim() || dlg.kind === 'resume');

  return (
    <V2Page crumb="BLOOMFLEX / PRODUCTION EXECUTION" title="Production entry · start / pause / stop"
      subtitle="Per production order: operator, actual times and output. Stop sends the output to QC hold; a dependent operation waits for accepted output.">
      <V2Metrics items={[{ label: 'Released', value: num(n('RELEASED') + n('MATERIAL_ISSUED')) }, { label: 'Running', value: num(n('RUNNING')), tone: 'blue' },
        { label: 'Paused', value: num(n('PAUSED')), tone: 'warn' }, { label: 'QC hold', value: num(n('QC_HOLD')), tone: 'warn' }]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <AutoMoves moves={st.data && st.data.moves} />
      <V2Panel title="Operator execution board">
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.id} empty="No released production orders." cols={[
            { label: 'Order / SO', render: (p) => <><b>{p.poNo}</b><div className="v6-muted">{p.so} · {p.operationKey}{p.prodNo ? ` · ${prodLabel(p)}` : ''}</div></> },
            { label: 'Machine / slot', render: (p) => <>{p.machineCode}<div className="v6-muted">{p.planDate} · {hhmm(p.startMin)}–{hhmm(p.endMin)}</div></> },
            { label: 'Planned', render: (p) => num(p.plannedQty) },
            { label: 'Can work', render: (p) => num(p.inputCap) },
            { label: 'Material', render: (p) => <Status value={p.status === 'RELEASED' ? 'PENDING' : 'APPROVED'} /> },
            { label: 'Dependencies', render: (p) => <>{<Status value={p.dependenciesMet ? 'COMPLETED' : 'PENDING'} />}{p.prerequisiteLate && <div className="v6-muted" style={{ color: '#b45309' }}>prerequisite late — reschedule</div>}</> },
            { label: 'State', render: (p) => <Status value={p.status} /> },
            { label: 'Actions', render: (p) => <div className="v6-row">
              <button className="btn btn-s" onClick={() => nav('/ops/pos?id=' + p.id)}>Documents</button>
              {can('PO_EXECUTE') && ['RELEASED', 'MATERIAL_ISSUED'].includes(p.status) && <button className="btn btn-g" onClick={() => open('start', p)}>Start</button>}
              {can('PO_EXECUTE') && p.status === 'RUNNING' && <><button className="btn btn-s" onClick={() => open('pause', p)}>Pause</button><button className="btn btn-b" onClick={() => open('stop', p)}>Stop / DPR</button></>}
              {can('PO_EXECUTE') && p.status === 'PAUSED' && <><button className="btn btn-g" onClick={() => open('resume', p)}>Resume</button><button className="btn btn-b" onClick={() => open('stop', p)}>Stop / DPR</button></>}
            </div> }]} />
        </Loading>
      </V2Panel>
      <Confirm open={!!dlg} title={dlg ? `${dlg.kind[0].toUpperCase() + dlg.kind.slice(1)} · ${dlg.p.poNo}` : ''} busy={act.busy} disabled={!valid}
        confirmLabel={dlg && dlg.kind === 'stop' ? 'Stop & submit for QC' : 'Confirm'} onConfirm={submit} onClose={() => setDlg(null)}>
        {dlg && dlg.kind === 'stop' && <p className="v6-muted v6-stop-intro">Records the actual output and sends it to QC. It does not post finished goods.</p>}
        <div className="v6-form">
          {dlg && dlg.kind !== 'pause' && <Field label="Operator"><input aria-label="Operator" value={f.operator} onChange={(e) => setF({ ...f, operator: e.target.value })} /></Field>}
          {dlg && dlg.kind === 'pause' && <Field label="Reason for pausing"><input aria-label="Pause reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>}
        </div>
        {/* client 15.12: Good, Rejected, Setup and QC Hold quantity for each operation */}
        {dlg && dlg.kind === 'stop' && <>
          <div className="v6-stop-group">
            <div className="v6-stop-head">Output</div>
            <div className="v6-form">
              <Field label="Good quantity"><input type="number" min="0" aria-label="Good quantity" value={f.good} onChange={(e) => setF({ ...f, good: e.target.value })} /></Field>
              <Field label="QC hold quantity" hint="Not sure of it? QC decides."><input type="number" min="0" aria-label="QC hold quantity" value={f.qcHold} onChange={(e) => setF({ ...f, qcHold: e.target.value })} /></Field>
            </div>
          </div>
          <div className="v6-stop-group">
            <div className="v6-stop-head">Losses</div>
            <div className="v6-form v6-form-3">
              <Field label="Setup quantity"><input type="number" min="0" aria-label="Setup quantity" value={f.setup} onChange={(e) => setF({ ...f, setup: e.target.value })} /></Field>
              <Field label="Waste"><input type="number" min="0" aria-label="Waste" value={f.waste} onChange={(e) => setF({ ...f, waste: e.target.value })} /></Field>
              <Field label="Rejected"><input type="number" min="0" aria-label="Rejected" value={f.reject} onChange={(e) => setF({ ...f, reject: e.target.value })} /></Field>
            </div>
          </div>
          <div className={'v6-stop-total' + (overCap ? ' over' : '')} role="status">
            Total entered <b>{num(stopTotal)}</b> of <b>{num(dlg.p.inputCap)}</b> this order can use
            {overCap && <> — reduce it by {num(stopTotal - Number(dlg.p.inputCap))}</>}
          </div>
          <Field label="Production notes (required for waste / rejects)"><textarea rows={2} aria-label="Production notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <p className="v6-muted">When the roll-wise DPR has quantities, good, waste and rejected must match it.</p>
        </>}
      </Confirm>
    </V2Page>
  );
}
