// Client 15.12: Daily Production Report – Printing, in the client's paper format
// (BLM/PRD/F/05 rev 00). One report per production order, date and shift. Production
// fills it in and submits it; someone else checks it and someone else again approves it.
// Every total (input, output, wastage, balance, defective rolls, downtime, power) is
// worked out — on screen as you type, and again by the server, which is what is kept.
import PrintArea from './PrintArea.jsx';
import { useEffect, useMemo, useState } from 'react';
import { V2Panel } from '../../components/V2Ui.jsx';
import { useAuth } from '../../auth.jsx';
import { v6, prodLabel, useLoad, num, usePerms } from '../../lib/v6.js';
import { Banner, Confirm, Field, Loading, Status, useAction } from './ui.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const n = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? 0 : Number(v));
const blankIn = () => ({ rollLabel: '', weightKg: '', metres: '', start: '', end: '' });
const blankOut = () => ({ rollLabel: '', weightKg: '', metres: '', flag: '', flagDetails: '' });

/** Same sums as the server (DailyReportService.totals). */
export function reportTotals(f) {
  const inKg = f.inputs.reduce((a, r) => a + n(r.weightKg), 0);
  const outKg = f.outputs.reduce((a, r) => a + n(r.weightKg), 0);
  const waste = Object.values(f.wastage || {}).reduce((a, v) => a + n(v), 0);
  const mins = (a, b) => {
    const p = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
    const s = p(a), e = p(b);
    if (s === null || e === null) return null;
    return e >= s ? e - s : e + 1440 - s;
  };
  return {
    inputKg: inKg, inputMetres: f.inputs.reduce((a, r) => a + n(r.metres), 0),
    outputKg: outKg, outputMetres: f.outputs.reduce((a, r) => a + n(r.metres), 0),
    wastageKg: waste, balanceKg: inKg - outKg - waste,
    outputRolls: f.outputs.filter((r) => r.rollLabel || r.weightKg !== '').length,
    defectiveRolls: f.outputs.filter((r) => r.flag).length,
    downtimeMin: f.downtime.reduce((a, d) => a + n(d.minutes), 0),
    powerUnits: f.powerStart === '' || f.powerEnd === '' ? null : n(f.powerEnd) - n(f.powerStart),
    jobMinutes: mins(f.jobStart, f.jobEnd),
  };
}

const s = (v) => (v === null || v === undefined ? '' : String(v));
function toForm(r) {
  return {
    version: r.version, jobStart: s(r.jobStart), jobEnd: s(r.jobEnd), powerStart: s(r.powerStart), powerEnd: s(r.powerEnd),
    machineSpeed: s(r.machineSpeed), meters: s(r.meters), substrate: s(r.substrate), widthMm: s(r.widthMm), thicknessMic: s(r.thicknessMic),
    treatment: s(r.treatment),
    inputs: (r.inputs || []).map((x) => ({ rollLabel: s(x.rollLabel), weightKg: s(x.weightKg), metres: s(x.metres), start: s(x.start), end: s(x.end) })),
    outputs: (r.outputs || []).map((x) => ({ rollLabel: s(x.rollLabel), weightKg: s(x.weightKg), metres: s(x.metres), flag: s(x.flag), flagDetails: s(x.flagDetails) })),
    wastage: { ...(r.wastage || {}) },
    downtime: (r.downtime || []).map((d) => ({ code: s(d.code), minutes: s(d.minutes), note: s(d.note) })),
    inks: (r.inks || []).map((x) => ({ station: s(x.station), color: s(x.color), anilox: s(x.anilox), viscosity: s(x.viscosity) })),
    team: (r.team || []).map((x) => ({ name: s(x.name), role: s(x.role) })),
    remarks: s(r.remarks), reconciliation: s(r.reconciliation),
  };
}

/** A signature time in the user's own time zone (the server sends UTC). */
const when = (v) => (v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '');
const hm = (m) => (m === null || m === undefined ? '—' : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);

export default function DailyReportPrinting({ p }) {
  const { can } = usePerms();
  const list = useLoad(() => v6.dailyReports(p.id), [p.id]);
  const codes = useLoad(() => v6.dailyReportCodes(), []);
  const [sel, setSel] = useState(null);
  const [date, setDate] = useState(today());
  const [shift, setShift] = useState('A');
  const act = useAction();
  const rows = list.data || [];
  useEffect(() => { if (sel === null && rows.length) setSel(rows[rows.length - 1].id); }, [rows, sel]);
  const canStart = can('PO_EXECUTE') && !['DRAFT', 'CANCELLED'].includes(p.status);
  async function create() {
    const r = await act.run(() => v6.createDailyReport(p.id, date, shift), `Report for ${date} shift ${shift} started — the rolls issued to ${p.poNo} and the inks of its machine data sheet are filled in.`);
    if (r) { list.reload(); setSel(r.id); }
  }
  return (
    <div className="dpr-wrap">
      <V2Panel title="Daily reports" sub={`${(codes.data && codes.data.docNo) || 'BLM/PRD/F/05'} · one per date and shift`}>
        <div style={{ padding: 10 }}>
          <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
          {canStart && (
            <div className="dpr-new">
              <input type="date" aria-label="Report date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
              <select aria-label="Report shift" value={shift} onChange={(e) => setShift(e.target.value)}>
                {['A', 'B', 'G'].map((x) => <option key={x} value={x}>Shift {x}</option>)}
              </select>
              <button className="btn btn-g" disabled={act.busy || !date} onClick={create}>＋ New report</button>
            </div>)}
          {p.status === 'DRAFT' && <p className="v6-muted">Reports start once the production order is released.</p>}
          <Loading state={list}>
            {!rows.length && <div className="v6-empty">No report yet for {p.poNo}.</div>}
            {[...rows].reverse().map((r) => (
              <button key={r.id} className={'v6-pick' + (r.id === sel ? ' active' : '')} onClick={() => setSel(r.id)}>
                <b>{r.reportDate} · Shift {r.shift}</b>
                <small>In {num(r.totals.inputKg, 1)} kg · Out {num(r.totals.outputKg, 1)} kg · Waste {num(r.totals.wastageKg, 1)} kg</small>
                <Status value={r.status} />
              </button>))}
          </Loading>
        </div>
      </V2Panel>
      <div>{sel ? <ReportEditor key={sel} id={sel} codes={codes.data} onChanged={list.reload} onDeleted={() => { setSel(null); list.reload(); }} /> : null}</div>
    </div>
  );
}

function ReportEditor({ id, codes, onChanged, onDeleted }) {
  const st = useLoad(() => v6.dailyReport(id), [id]);
  const r = st.data;
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [ret, setRet] = useState(null);
  const [del, setDel] = useState(false);
  const [printing, setPrinting] = useState(false);
  const act = useAction();
  const { can } = usePerms();
  const { user } = useAuth();
  useEffect(() => { if (r) { setF(toForm(r)); setDirty(false); } }, [r]);
  useEffect(() => {
    if (!printing) return undefined;
    const t = setTimeout(() => { window.print(); setPrinting(false); }, 50);
    return () => clearTimeout(t);
  }, [printing]);
  const t = useMemo(() => (f ? reportTotals(f) : null), [f]);
  if (!r || !f) return <Loading state={st}>{null}</Loading>;
  const editable = r.status === 'DRAFT' && can('PO_EXECUTE');
  const W = (codes && codes.wastage) || {};
  const D = (codes && codes.downtime) || {};
  const FL = (codes && codes.flags) || {};
  const upd = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const setRow = (key, i, k, v) => upd({ [key]: f[key].map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const addRow = (key, blank) => upd({ [key]: [...f[key], blank] });
  const delRow = (key, i) => upd({ [key]: f[key].filter((_, j) => j !== i) });
  const after = (res) => { if (res) { st.reload(); onChanged(); } return res; };
  async function save(quiet) {
    const res = await act.run(() => v6.saveDailyReport(id, f), quiet ? undefined : 'Report saved.');
    after(res);
    return res;
  }
  async function submit() {
    if (dirty && !(await save(true))) return;
    after(await act.run(() => v6.dailyReportAction(id, 'submit'), 'Report submitted for checking.'));
  }
  const step = async (a, msg) => after(await act.run(() => v6.dailyReportAction(id, a), msg));
  const mine = (who) => who && who === user;
  const cell = (props) => <input className="v6-cell" readOnly={!editable} {...props} />;
  const numCell = (props) => cell({ type: 'number', min: 0, step: 'any', className: 'v6-cell nospin dpr-num', ...props });
  const po = r.po || {};
  return (
    <>
      <V2Panel title={`Daily Production Report – Printing · ${r.reportDate} · Shift ${r.shift}`}
        sub={`${po.poNo} · ${prodLabel(po) || ''} · ${r.machineCode ? `${r.machineCode} ${r.machineName || ''}` : ''}`}
        right={<div className="v6-row"><Status value={r.status} />
          <button className="btn btn-s" onClick={() => setPrinting(true)}>⎙ Print</button></div>}>
        <div className="dpr-body">
          <Banner msg={act.msg} onClose={() => act.setMsg(null)} />
          {r.status === 'DRAFT' && r.returnReason && <div className="al al-y" role="alert">Returned for correction: {r.returnReason}</div>}
          {!editable && r.status === 'DRAFT' && <p className="v6-muted">Read-only — production fills in this report.</p>}

          <div className="dpr-head">
            <div className="dpr-ro"><span>Customer</span><b>{po.customer || '—'}</b></div>
            <div className="dpr-ro"><span>SKU name</span><b>{po.jobName || po.spec}</b></div>
            <div className="dpr-ro"><span>Sale order / S.O. qty</span><b>{po.so} · {num(po.orderQty)}</b></div>
            <div className="dpr-ro"><span>Production order</span><b>{po.poNo}</b></div>
            <Field label="Job start time">{cell({ type: 'time', 'aria-label': 'Job start time', value: f.jobStart, onChange: (e) => upd({ jobStart: e.target.value }) })}</Field>
            <Field label="Job completed time" hint={t.jobMinutes !== null ? hm(t.jobMinutes) : ''}>{cell({ type: 'time', 'aria-label': 'Job completed time', value: f.jobEnd, onChange: (e) => upd({ jobEnd: e.target.value }) })}</Field>
            <Field label="Power reading start">{numCell({ 'aria-label': 'Power reading start', value: f.powerStart, onChange: (e) => upd({ powerStart: e.target.value }) })}</Field>
            <Field label="Power reading end" hint={t.powerUnits !== null ? `Consumed ${num(t.powerUnits, 2)} units` : ''}>{numCell({ 'aria-label': 'Power reading end', value: f.powerEnd, onChange: (e) => upd({ powerEnd: e.target.value }) })}</Field>
            <Field label="Substrate used">{cell({ 'aria-label': 'Substrate used', value: f.substrate, onChange: (e) => upd({ substrate: e.target.value }) })}</Field>
            <Field label="Width (mm)">{numCell({ 'aria-label': 'Width', value: f.widthMm, onChange: (e) => upd({ widthMm: e.target.value }) })}</Field>
            <Field label="Thickness (µm)">{numCell({ 'aria-label': 'Thickness', value: f.thicknessMic, onChange: (e) => upd({ thicknessMic: e.target.value }) })}</Field>
            <Field label="Treatment">{cell({ 'aria-label': 'Treatment', value: f.treatment, placeholder: 'e.g. 42 dyne', onChange: (e) => upd({ treatment: e.target.value }) })}</Field>
            <Field label="Meters">{numCell({ 'aria-label': 'Meters', value: f.meters, onChange: (e) => upd({ meters: e.target.value }) })}</Field>
            <Field label="Machine speed (m/min)">{numCell({ 'aria-label': 'Machine speed', value: f.machineSpeed, onChange: (e) => upd({ machineSpeed: e.target.value }) })}</Field>
          </div>

          <div className="dpr-rolls">
            <section>
              <h4>Input details</h4>
              <table className="v6-table dpr-table">
                <thead><tr><th>Roll no.</th><th>I/P weight (kg)</th><th>I/P mtr</th><th>Start</th><th>End</th>{editable && <th />}</tr></thead>
                <tbody>{f.inputs.map((x, i) => (
                  <tr key={i}>
                    <td>{cell({ 'aria-label': `Input roll ${i + 1}`, value: x.rollLabel, onChange: (e) => setRow('inputs', i, 'rollLabel', e.target.value) })}</td>
                    <td>{numCell({ 'aria-label': `Input weight ${i + 1}`, value: x.weightKg, onChange: (e) => setRow('inputs', i, 'weightKg', e.target.value) })}</td>
                    <td>{numCell({ 'aria-label': `Input metres ${i + 1}`, value: x.metres, onChange: (e) => setRow('inputs', i, 'metres', e.target.value) })}</td>
                    <td>{cell({ type: 'time', 'aria-label': `Input start ${i + 1}`, value: x.start, onChange: (e) => setRow('inputs', i, 'start', e.target.value) })}</td>
                    <td>{cell({ type: 'time', 'aria-label': `Input end ${i + 1}`, value: x.end, onChange: (e) => setRow('inputs', i, 'end', e.target.value) })}</td>
                    {editable && <td><button className="dpr-x" aria-label={`Remove input roll ${i + 1}`} onClick={() => delRow('inputs', i)}>×</button></td>}
                  </tr>))}
                  <tr className="dpr-tot"><td>I/P net total</td><td>{num(t.inputKg, 3)}</td><td>{num(t.inputMetres, 2)}</td><td colSpan={editable ? 3 : 2} /></tr>
                </tbody>
              </table>
              {editable && <button className="btn btn-s" onClick={() => addRow('inputs', blankIn())}>＋ Input roll</button>}
            </section>
            <section>
              <h4>Output details</h4>
              <table className="v6-table dpr-table dpr-out">
                <thead><tr><th>Roll no.</th><th>O/P weight (kg)</th><th>O/P mtr</th><th>Flag</th><th>Flag details</th>{editable && <th />}</tr></thead>
                <tbody>{f.outputs.map((x, i) => (
                  <tr key={i} className={x.flag ? 'dpr-flagged' : ''}>
                    <td>{cell({ 'aria-label': `Output roll ${i + 1}`, value: x.rollLabel, onChange: (e) => setRow('outputs', i, 'rollLabel', e.target.value) })}</td>
                    <td>{numCell({ 'aria-label': `Output weight ${i + 1}`, value: x.weightKg, onChange: (e) => setRow('outputs', i, 'weightKg', e.target.value) })}</td>
                    <td>{numCell({ 'aria-label': `Output metres ${i + 1}`, value: x.metres, onChange: (e) => setRow('outputs', i, 'metres', e.target.value) })}</td>
                    <td><select className="v6-cell" aria-label={`Output flag ${i + 1}`} disabled={!editable} value={x.flag} onChange={(e) => setRow('outputs', i, 'flag', e.target.value)}>
                      <option value="">—</option>{Object.entries(FL).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}</select></td>
                    <td>{cell({ 'aria-label': `Flag details ${i + 1}`, value: x.flagDetails, onChange: (e) => setRow('outputs', i, 'flagDetails', e.target.value) })}</td>
                    {editable && <td><button className="dpr-x" aria-label={`Remove output roll ${i + 1}`} onClick={() => delRow('outputs', i)}>×</button></td>}
                  </tr>))}
                  <tr className="dpr-tot"><td>Net total O/P</td><td>{num(t.outputKg, 3)}</td><td>{num(t.outputMetres, 2)}</td><td colSpan={editable ? 3 : 2}>{t.defectiveRolls} defective roll{t.defectiveRolls === 1 ? '' : 's'}</td></tr>
                </tbody>
              </table>
              {editable && <button className="btn btn-s" onClick={() => addRow('outputs', blankOut())}>＋ Output roll</button>}
            </section>
          </div>

          <div className="dpr-summary" role="status" aria-label="Report totals">
            <div><span>I/P net total</span><b>{num(t.inputKg, 1)} kg</b></div>
            <div><span>Net total O/P</span><b>{num(t.outputKg, 1)} kg</b></div>
            <div><span>Wastage</span><b>{num(t.wastageKg, 1)} kg</b></div>
            <div className={t.balanceKg < 0 ? 'bad' : ''}><span>Balance</span><b>{num(t.balanceKg, 1)} kg</b></div>
            <div><span>Defective rolls</span><b>{t.defectiveRolls}</b></div>
            <div><span>Total downtime</span><b>{t.downtimeMin} min</b></div>
          </div>
          {t.balanceKg < 0 && <div className="al al-r" role="alert">Output plus wastage is more than the input — check the weights before submitting.</div>}

          <div className="dpr-two dpr-wd">
            <section>
              <h4>Wastage (kg)</h4>
              <div className="dpr-waste">
                {Object.entries(W).map(([k, l]) => (
                  <label key={k}><span>{l}</span>{numCell({ 'aria-label': `Wastage ${l}`, value: s(f.wastage[k]), onChange: (e) => upd({ wastage: { ...f.wastage, [k]: e.target.value } }) })}</label>))}
                <label className="tot"><span>Total</span><b>{num(t.wastageKg, 3)}</b></label>
              </div>
            </section>
            <section>
              <h4>Down time analysis</h4>
              <table className="v6-table dpr-table dpr-dt">
                <thead><tr><th>Reason</th><th>Minutes</th><th>Note</th>{editable && <th />}</tr></thead>
                <tbody>{f.downtime.map((d, i) => (
                  <tr key={i}>
                    <td><select className="v6-cell" aria-label={`Downtime reason ${i + 1}`} disabled={!editable} value={d.code} onChange={(e) => setRow('downtime', i, 'code', e.target.value)}>
                      <option value="">—</option>{Object.entries(D).map(([k, l]) => <option key={k} value={k}>{k}. {l}</option>)}</select></td>
                    <td>{numCell({ 'aria-label': `Downtime minutes ${i + 1}`, value: d.minutes, onChange: (e) => setRow('downtime', i, 'minutes', e.target.value) })}</td>
                    <td>{cell({ 'aria-label': `Downtime note ${i + 1}`, value: d.note, onChange: (e) => setRow('downtime', i, 'note', e.target.value) })}</td>
                    {editable && <td><button className="dpr-x" aria-label={`Remove downtime ${i + 1}`} onClick={() => delRow('downtime', i)}>×</button></td>}
                  </tr>))}
                  {!f.downtime.length && <tr><td colSpan={4} className="v6-muted">No downtime recorded.</td></tr>}
                  <tr className="dpr-tot"><td>Total downtime</td><td>{t.downtimeMin} min</td><td colSpan={editable ? 2 : 1} /></tr>
                </tbody>
              </table>
              {editable && <button className="btn btn-s" onClick={() => addRow('downtime', { code: '', minutes: '', note: '' })}>＋ Downtime</button>}
            </section>
          </div>

          <div className="dpr-two">
            <section>
              <h4>Colour · anilox · viscosity</h4>
              <table className="v6-table dpr-table dpr-ink">
                <thead><tr><th>Station</th><th>Colour</th><th>Anilox</th><th>Viscosity</th>{editable && <th />}</tr></thead>
                <tbody>{f.inks.map((x, i) => (
                  <tr key={i}>
                    <td>{cell({ 'aria-label': `Station ${i + 1}`, value: x.station, className: 'v6-cell dpr-st', onChange: (e) => setRow('inks', i, 'station', e.target.value) })}</td>
                    <td>{cell({ 'aria-label': `Colour ${i + 1}`, value: x.color, onChange: (e) => setRow('inks', i, 'color', e.target.value) })}</td>
                    <td>{cell({ 'aria-label': `Anilox ${i + 1}`, value: x.anilox, onChange: (e) => setRow('inks', i, 'anilox', e.target.value) })}</td>
                    <td>{cell({ 'aria-label': `Viscosity ${i + 1}`, value: x.viscosity, onChange: (e) => setRow('inks', i, 'viscosity', e.target.value) })}</td>
                    {editable && <td><button className="dpr-x" aria-label={`Remove station ${i + 1}`} onClick={() => delRow('inks', i)}>×</button></td>}
                  </tr>))}
                  {!f.inks.length && <tr><td colSpan={5} className="v6-muted">No stations — add the colours run.</td></tr>}
                </tbody>
              </table>
              {editable && <button className="btn btn-s" onClick={() => addRow('inks', { station: String(f.inks.length + 1), color: '', anilox: '', viscosity: '' })}>＋ Station</button>}
            </section>
            <section>
              <h4>Team</h4>
              <table className="v6-table dpr-table dpr-team">
                <thead><tr><th>#</th><th>Name</th><th>Role</th>{editable && <th />}</tr></thead>
                <tbody>{f.team.map((x, i) => (
                  <tr key={i}><td>{i + 1}</td>
                    <td>{cell({ 'aria-label': `Team member ${i + 1}`, value: x.name, onChange: (e) => setRow('team', i, 'name', e.target.value) })}</td>
                    <td>{cell({ 'aria-label': `Team role ${i + 1}`, value: x.role, placeholder: 'Operator / helper', onChange: (e) => setRow('team', i, 'role', e.target.value) })}</td>
                    {editable && <td><button className="dpr-x" aria-label={`Remove team member ${i + 1}`} onClick={() => delRow('team', i)}>×</button></td>}
                  </tr>))}
                  {!f.team.length && <tr><td colSpan={4} className="v6-muted">Who ran the machine this shift.</td></tr>}
                </tbody>
              </table>
              {editable && f.team.length < 5 && <button className="btn btn-s" onClick={() => addRow('team', { name: '', role: '' })}>＋ Team member</button>}
            </section>
          </div>

          <div className="dpr-two">
            <Field label="Remarks"><textarea rows={2} aria-label="Remarks" readOnly={!editable} value={f.remarks} onChange={(e) => upd({ remarks: e.target.value })} /></Field>
            <Field label="Re-conciliation"><textarea rows={2} aria-label="Re-conciliation" readOnly={!editable} value={f.reconciliation}
              placeholder="e.g. 75 kg balance: core and edge trim" onChange={(e) => upd({ reconciliation: e.target.value })} /></Field>
          </div>

          <div className="dpr-sign">
            <div><span>Prepared by</span><b>{r.preparedBy || '—'}</b><small>{when(r.preparedAt)}</small></div>
            <div><span>Checked by</span><b>{r.checkedBy || '—'}</b><small>{when(r.checkedAt)}</small></div>
            <div><span>Approved by</span><b>{r.approvedBy || '—'}</b><small>{when(r.approvedAt)}</small></div>
          </div>
          <div className="dpr-actions">
            {editable && <button className="btn btn-s dpr-del" onClick={() => setDel(true)}>Delete draft</button>}
            {editable && <button className="btn btn-b" disabled={act.busy || !dirty} onClick={() => save(false)}>{dirty ? 'Save draft' : 'Saved'}</button>}
            {editable && <button className="btn btn-g" disabled={act.busy || t.balanceKg < 0} onClick={submit}>Submit for checking</button>}
            {r.status === 'SUBMITTED' && can('DPR_CHECK') && (mine(r.preparedBy)
              ? <span className="v6-muted">You prepared this report — someone else checks it.</span>
              : <button className="btn btn-g" disabled={act.busy} onClick={() => step('check', 'Report checked.')}>Mark checked</button>)}
            {r.status === 'CHECKED' && can('DPR_APPROVE') && (mine(r.preparedBy) || mine(r.checkedBy)
              ? <span className="v6-muted">You prepared or checked this report — someone else approves it.</span>
              : <button className="btn btn-g" disabled={act.busy} onClick={() => step('approve', 'Report approved.')}>Approve</button>)}
            {['SUBMITTED', 'CHECKED'].includes(r.status) && (can('DPR_CHECK') || can('DPR_APPROVE')) &&
              <button className="btn btn-s" onClick={() => setRet('')}>Return for correction</button>}
          </div>
        </div>
      </V2Panel>
      <Confirm open={ret !== null} title="Return the report for correction" busy={act.busy} confirmLabel="Return to production" disabled={!ret || !ret.trim()}
        onClose={() => setRet(null)} onConfirm={async () => { if (await act.run(() => v6.dailyReportAction(id, 'return', { reason: ret }), 'Report returned to production.')) { setRet(null); st.reload(); onChanged(); } }}>
        <Field label="What needs correcting (required)"><textarea rows={3} aria-label="Return reason" value={ret || ''} onChange={(e) => setRet(e.target.value)} /></Field>
      </Confirm>
      <Confirm open={del} danger title="Delete this draft report" busy={act.busy} confirmLabel="Delete draft" onClose={() => setDel(false)}
        onConfirm={async () => { if (await act.run(() => v6.deleteDailyReport(id), 'Draft deleted.')) { setDel(false); onDeleted(); } }}>
        <p>The draft for {r.reportDate} shift {r.shift} and everything entered in it is deleted.</p>
      </Confirm>
      {printing && <PrintArea><DprPaper r={r} codes={codes} /></PrintArea>}
    </>
  );
}

/** The printout, laid out like the client's paper form. */
export function DprPaper({ r, codes }) {
  const t = r.totals || {};
  const po = r.po || {};
  const W = (codes && codes.wastage) || {};
  const D = (codes && codes.downtime) || {};
  const FL = (codes && codes.flags) || {};
  const rowsOf = (list, min) => [...list, ...Array.from({ length: Math.max(0, min - list.length) }, () => null)];
  const dt = Object.fromEntries((r.downtime || []).map((d) => [d.code, (d.minutes || 0)]));
  return (
    <div className="v6-paper dpr-paper">
      <div className="banner">
        <div><h2>BLOOMFLEX</h2><div>Flexible packaging solutions · short runs</div></div>
        <h2 style={{ alignSelf: 'center' }}>Daily Production Report - Printing</h2>
        <div style={{ textAlign: 'right' }}>Doc. No: {(codes && codes.docNo) || 'BLM/PRD/F/05'}<br />Rev. No: 00<br />Effective Date: 01/01/2023</div>
      </div>
      <div className="metas">
        <div><span>Customer</span><b>{po.customer}</b></div><div><span>SKU name</span><b>{po.jobName || po.spec}</b></div>
        <div><span>Sale order no</span><b>{po.so}</b></div><div><span>Date / shift</span><b>{r.reportDate} · {r.shift}</b></div>
        <div><span>Job start time</span><b>{r.jobStart || ''}</b></div><div><span>Job completed time</span><b>{r.jobEnd || ''}</b></div>
        <div><span>S.O. qty</span><b>{num(po.orderQty)}</b></div><div><span>Production order</span><b>{po.poNo} {po.prodNo ? `· ${prodLabel(po)}` : ''}</b></div>
        <div><span>Power reading start / end</span><b>{r.powerStart ?? ''} / {r.powerEnd ?? ''}</b></div><div><span>Total power consumption</span><b>{t.powerUnits ?? ''}</b></div>
        <div><span>Meters / machine speed</span><b>{r.meters ?? ''} / {r.machineSpeed ?? ''}</b></div><div><span>Machine</span><b>{r.machineCode} {r.machineName}</b></div>
        <div><span>Substrate used</span><b>{r.substrate || ''}</b></div><div><span>Width / thickness</span><b>{r.widthMm ?? ''} / {r.thicknessMic ?? ''}</b></div>
        <div><span>Treatment</span><b>{r.treatment || ''}</b></div>
      </div>
      <table>
        <thead><tr><th colSpan={5}>Input details</th><th colSpan={5}>Output details</th></tr>
          <tr><th>Roll no.</th><th>I/P weight</th><th>I/P mtr</th><th>Start time</th><th>End time</th><th>Roll no.</th><th>O/P weight</th><th>O/P mtr</th><th>Flag</th><th>Flag details</th></tr></thead>
        <tbody>{rowsOf(r.inputs || [], Math.max(8, (r.outputs || []).length)).map((x, i) => {
          const o = (r.outputs || [])[i];
          return (<tr key={i}><td>{x ? x.rollLabel : ''}</td><td>{x ? x.weightKg : ''}</td><td>{x ? x.metres ?? '' : ''}</td><td>{x ? x.start || '' : ''}</td><td>{x ? x.end || '' : ''}</td>
            <td>{o ? o.rollLabel : ''}</td><td>{o ? o.weightKg : ''}</td><td>{o ? o.metres ?? '' : ''}</td><td>{o ? o.flag || '' : ''}</td><td>{o ? o.flagDetails || '' : ''}</td></tr>);
        })}
          <tr><th>I/P net total (kgs)</th><th>{num(t.inputKg, 3)}</th><th colSpan={2}>Bal (kgs)</th><th>{num(t.balanceKg, 3)}</th>
            <th>Net total O/P (kgs)</th><th>{num(t.outputKg, 3)}</th><th colSpan={2}>No. of defected rolls</th><th>{t.defectiveRolls}</th></tr>
        </tbody>
      </table>
      <div className="dpr-paper-grid">
        <div><div className="sec">Wastage</div>
          <table><tbody>{Object.entries(W).map(([k, l]) => <tr key={k}><td>{l}</td><td>{(r.wastage || {})[k] || ''}</td></tr>)}
            <tr><th>Total</th><th>{num(t.wastageKg, 3)}</th></tr></tbody></table>
          <div className="sec">Team</div>
          <table><tbody>{rowsOf(r.team || [], 5).map((x, i) => <tr key={i}><td>{i + 1}</td><td>{x ? `${x.name}${x.role ? ` (${x.role})` : ''}` : ''}</td></tr>)}</tbody></table></div>
        <div><div className="sec">Down time analysis (min)</div>
          <table><tbody>{Object.entries(D).map(([k, l]) => <tr key={k}><td>{k}. {l}</td><td>{dt[k] || ''}</td></tr>)}
            <tr><th>Total downtime</th><th>{t.downtimeMin}</th></tr></tbody></table></div>
        <div><div className="sec">Colour / anilox / viscosity</div>
          <table><thead><tr><th>St.</th><th>Colour</th><th>Anilox</th><th>Viscosity</th></tr></thead>
            <tbody>{(r.inks || []).map((x, i) => <tr key={i}><td>{x.station}</td><td>{x.color}</td><td>{x.anilox}</td><td>{x.viscosity}</td></tr>)}</tbody></table>
          <div className="sec">Flags</div>
          <div>{Object.entries(FL).map(([k, l]) => `${k} - ${l}`).join(' · ')}</div></div>
      </div>
      <div className="sec">Remarks</div><div>{r.remarks || ''}</div>
      <div className="sec">Re-conciliation</div><div>{r.reconciliation || ''}</div>
      <div className="sign"><div>Prepared by: {r.preparedBy || ''}</div><div>Checked by: {r.checkedBy || ''}</div><div>Approved by: {r.approvedBy || ''}</div></div>
    </div>
  );
}

export const isPrintingOp = (p) => /^PRINTING/i.test(p.operationKey || '') || /^print/i.test(p.department || '');
