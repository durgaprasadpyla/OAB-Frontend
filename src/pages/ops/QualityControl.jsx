// QC release per production order (V6 §8): inspect held output against the frozen JSS
// and machine targets, then clear (accepted quantity) or reject (reason). A cleared order
// is completed here: its accepted output is posted once — SFG or, for the final
// operation, FG. Rejected output never enters stock.
import { useState } from 'react';
import { V2Page, V2Metrics, V2Panel } from '../../components/V2Ui.jsx';
import { v6, prodLabel, useLoad, num, idemKey, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, Table, useAction } from './ui.jsx';
import { NEW_ROLL, RollSplit, rollSplitOk, rollsBody } from './OutputRolls.jsx';

/** Readable names for the machine-sheet targets: "Film thickness (µm)", "Station 2 · Ink color". */
function targetLabels(schema) {
  const out = {};
  if (!schema) return out;
  for (const s of schema.sections || []) for (const f of s.fields || []) out[`${s.key}.${f.key}`] = f.label + (f.unit ? ` (${f.unit})` : '');
  const st = schema.stations;
  if (st) for (let i = 1; i <= (st.count || 0); i += 1) for (const p of st.params || []) out[`station.${i}.${p.key}`] = `Station ${i} · ${p.label}`;
  return out;
}

/** The last operation of the route makes finished goods. */
const isFg = (p) => String((p && p.outputItem) || '').endsWith('/FG');

export default function QualityControl() {
  const { can } = usePerms();
  const st = useLoad(() => v6.pos('QC_HOLD,QC_CLEARED,REJECTED'), []);
  const qcr = useLoad(() => v6.report('qc'), []);
  const act = useAction();
  const [dlg, setDlg] = useState(null);
  const [f, setF] = useState({});
  const [rolls, setRolls] = useState([]);
  const rows = Array.isArray(st.data) ? st.data : [];

  async function inspect(p) {
    const d = await act.run(() => v6.po(p.id));
    if (!d) return;
    const tg = (d.snapshot && d.snapshot.mdsSetting && d.snapshot.mdsSetting.values) || {};
    const label = targetLabels(d.snapshot && d.snapshot.template && d.snapshot.template.fieldSchema);
    setF({ decision: 'CLEARED', inspector: '', acceptedQty: String(d.reportedGood ?? ''), reason: '',   // QC-hold output is QC's call: not pre-accepted
      checks: Object.entries(tg).map(([k, v]) => ({ parameter: label[k] || k, target: v, observed: '', ok: true })) });
    setDlg({ kind: 'qc', p: d, key: idemKey('qc') });
  }
  async function submit() {
    const { kind, p, key } = dlg;
    const r = kind === 'qc'
      ? await act.run(() => v6.poCommand(p.id, 'qc', { decision: f.decision, inspector: f.inspector, acceptedQty: Number(f.acceptedQty), reason: f.reason, checks: f.checks }, key),
        `${p.poNo}: QC ${f.decision === 'CLEARED' ? 'cleared' : 'rejected'}.`)
      : await act.run(() => v6.poCommand(p.id, 'complete', { rolls: rollsBody(rolls) }, key), `${p.poNo} completed — ${rolls.length} output roll${rolls.length === 1 ? '' : 's'} booked.`);
    if (r) { setDlg(null); st.reload(); qcr.reload(); }
  }
  const partial = dlg && dlg.kind === 'qc' && f.decision === 'CLEARED' && Number(f.acceptedQty) < Number(dlg.p.reportedGood || 0) + Number(dlg.p.reportedQcHold || 0);
  const valid = dlg && (dlg.kind === 'complete' ? rollSplitOk(dlg.p.acceptedQty, rolls, isFg(dlg.p)) : (f.inspector.trim() && (f.decision === 'REJECTED' ? f.reason.trim() : Number(f.acceptedQty) > 0 && (!partial || f.reason.trim()))));

  return (
    <V2Page crumb="BLOOMFLEX / QUALITY CONTROL" title="QC release · operation-wise"
      subtitle="Held output is checked against the approved JSS and machine targets, then cleared or rejected. Clearance and completion post the accepted quantity once.">
      <V2Metrics items={[{ label: 'On QC hold', value: num(rows.filter((r) => r.status === 'QC_HOLD').length), tone: 'warn' },
        { label: 'Cleared, to complete', value: num(rows.filter((r) => r.status === 'QC_CLEARED').length), tone: 'blue' },
        { label: 'Rejected', value: num(rows.filter((r) => r.status === 'REJECTED').length), tone: 'danger' },
        { label: 'Inspections', value: num((qcr.data || []).length) }]} />
      <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
      <V2Panel title="QC release register">
        <Loading state={st}>
          <Table rows={rows} rowKey={(r) => r.id} empty="No production output awaiting QC." cols={[
            { label: 'Order', render: (p) => <><b>{p.poNo}</b><div className="v6-muted">SO {p.so}{p.prodNo ? ` · ${prodLabel(p)}` : ''}</div></> },
            { label: 'JSS / operation', render: (p) => `${p.spec} v${p.jssVersion} · ${p.operationKey}` },
            { label: 'Reported good', render: (p) => num(p.reportedGood) }, { label: 'QC hold', render: (p) => num(p.reportedQcHold) },
            { label: 'Setup', render: (p) => num(p.reportedSetup) }, { label: 'Waste', render: (p) => num(p.reportedWaste) },
            { label: 'Accepted', render: (p) => num(p.acceptedQty) }, { label: 'State', render: (p) => <Status value={p.status} /> },
            { label: '', render: (p) => !can('QC_DECIDE') ? null : p.status === 'QC_HOLD' ? <button className="btn btn-g" onClick={() => inspect(p)}>Inspect / decide</button>
              : p.status === 'QC_CLEARED' ? <button className="btn btn-b" onClick={() => { setRolls([{ ...NEW_ROLL, qty: String(p.acceptedQty ?? '') }]); setDlg({ kind: 'complete', p, key: idemKey('complete') }); }}>Complete → stock</button> : null }]} />
        </Loading>
      </V2Panel>
      <V2Panel title="Inspection history">
        <Loading state={qcr}>
          <Table rows={qcr.data} empty="No inspections yet." cols={[{ label: 'Event', key: 'eventId' }, { label: 'Order', key: 'poNo' }, { label: 'Operation', key: 'operationKey' },
            { label: 'Decision', render: (r) => <Status value={r.decision} /> }, { label: 'Inspector', key: 'inspector' }, { label: 'Accepted', render: (r) => num(r.accepted) },
            { label: 'Rejected', render: (r) => num(r.rejected) }, { label: 'Reason', key: 'reason' }]} />
        </Loading>
      </V2Panel>
      <Confirm open={!!dlg && dlg.kind === 'complete'} title={dlg ? `Complete ${dlg.p.poNo}` : ''} busy={act.busy} disabled={!valid} confirmLabel="Complete & book the rolls" onConfirm={submit} onClose={() => setDlg(null)}>
        {dlg && dlg.kind === 'complete' && (<>
          <p style={{ marginTop: 0 }}>The {num(dlg.p.acceptedQty)} accepted of {dlg.p.so} become rolls of this operation's item{dlg.p.outputItem && <> — <b>{dlg.p.outputItem}</b></>}{isFg(dlg.p) ? ' — finished goods' : ' — ready for the next operation'}, each with its sticker. Set-up, wastage and anything not accepted go to the waste item. This cannot be repeated.</p>
          <RollSplit accepted={dlg.p.acceptedQty} rolls={rolls} setRolls={setRolls} fg={isFg(dlg.p)} />
        </>)}
      </Confirm>
      <Confirm open={!!dlg && dlg.kind === 'qc'} title={dlg ? `QC inspection · ${dlg.p.poNo}` : ''} busy={act.busy} disabled={!valid}
        confirmLabel="Record QC decision" danger={f.decision === 'REJECTED'} onConfirm={submit} onClose={() => setDlg(null)}>
        {dlg && dlg.kind === 'qc' && (<>
          <p className="v6-muted" style={{ margin: '0 0 8px' }}>JSS {dlg.p.spec} v{dlg.p.jssVersion} · {dlg.p.operationKey} on {dlg.p.machineCode}</p>
          {/* 15.12: what the operator reported, at a glance — QC may accept good + QC hold */}
          <div className="v6-qc-figs" aria-label="Reported output">
            {[['Good', dlg.p.reportedGood], ['QC hold', dlg.p.reportedQcHold], ['Setup', dlg.p.reportedSetup], ['Waste', dlg.p.reportedWaste], ['Rejected', dlg.p.reportedReject]].map(([l, v]) => (
              <div key={l}><span>{l}</span><b>{num(v || 0)}</b></div>))}
            <div className="cap"><span>Can accept</span><b>{num(Number(dlg.p.reportedGood || 0) + Number(dlg.p.reportedQcHold || 0))}</b></div>
          </div>
          <div className="v6-form">
            <Field label="Decision"><select aria-label="QC decision" value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })}>
              <option value="CLEARED">Clear (accept)</option><option value="REJECTED">Reject</option></select></Field>
            <Field label="Inspector"><input aria-label="Inspector" value={f.inspector} onChange={(e) => setF({ ...f, inspector: e.target.value })} /></Field>
            {f.decision === 'CLEARED' && <Field label="Accepted quantity"><input type="number" min="0" aria-label="Accepted quantity" value={f.acceptedQty} onChange={(e) => setF({ ...f, acceptedQty: e.target.value })} /></Field>}
          </div>
          {(f.decision === 'REJECTED' || partial) && <Field label="Rejection reason (required)"><textarea rows={2} aria-label="Rejection reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>}
          {f.checks && f.checks.length > 0 && (
            <div className="v6-wrap" style={{ maxHeight: 260 }}>
              <table className="v6-table"><thead><tr><th>Check</th><th>Target</th><th>Observed</th><th>OK</th></tr></thead>
                <tbody>{f.checks.map((c, i) => (
                  <tr key={c.parameter}><td>{c.parameter}</td><td>{c.target}</td>
                    <td><input className="v6-cell" aria-label={`Observed ${c.parameter}`} value={c.observed} onChange={(e) => setF({ ...f, checks: f.checks.map((x, j) => (j === i ? { ...x, observed: e.target.value } : x)) })} /></td>
                    <td><input type="checkbox" aria-label={`OK ${c.parameter}`} checked={c.ok} onChange={(e) => setF({ ...f, checks: f.checks.map((x, j) => (j === i ? { ...x, ok: e.target.checked } : x)) })} /></td></tr>))}</tbody></table>
            </div>)}
        </>)}
      </Confirm>
    </V2Page>
  );
}
