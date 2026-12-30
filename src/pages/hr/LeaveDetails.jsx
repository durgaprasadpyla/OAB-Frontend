import { useMemo, useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, today, inr } from '../../lib/format.js';
import { exportAOA } from '../../lib/xlsx.js';
import { useHr, Problem, err, num } from './ui.jsx';
import { CompOffCount } from './CompOffs.jsx';
import DateInput from '../../components/DateInput.jsx';

// HRMS (Dec 2026) — Leave details. HR books the leave; employees do not apply.
//
// The list shows every current employee with the leaves available, the total for the
// year, CL available and EL available. Pick the radio button next to a name, give the
// From and To dates and Casual / Earned leave (or Loss of pay), Save — the balances in
// the list move at once. The employee's weekly off (their unit's, under Pay settings) and
// the holidays are not counted. The year is the calendar year. A comp-off number opens
// the comp offs with HR's remarks (printable).

const KINDS = [
  { v: 'CL', l: 'Casual leave' },
  { v: 'EL', l: 'Earned leave' },
  // HR-SALARIES: a comp off — added under Leave additions with the day worked — is booked here too.
  { v: 'CO', l: 'Comp off' },
  { v: 'LOP', l: 'Loss of pay' },
];
const KIND_TAG = { CL: ['#e8effc', '#1a4fa0'], EL: ['#e6f4ea', '#1e7e34'], CO: ['#f1e8fc', '#6a3fb5'], LOP: ['#fdecea', '#c62828'] };

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Days between two ISO dates, both included, the weekly off days (["SUN"] by default) and
 * the holidays (ISO dates) left out — as the server counts.
 */
export function workingDays(from, to, weeklyOff = ['SUN'], holidays = []) {
  if (!from || !to) return 0;
  const a = new Date(from + 'T00:00:00');
  const b = new Date(to + 'T00:00:00');
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  const off = new Set(weeklyOff || ['SUN']);
  const hol = new Set(holidays || []);
  let n = 0;
  for (const d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) if (!off.has(DOW[d.getDay()]) && !hol.has(isoOf(d))) n += 1;
  return n;
}

const fmtN = (v) => (v == null ? '—' : inr(Math.round(num(v) * 10) / 10));

function Balance({ v, low }) {
  if (v == null) return <span style={{ color: 'var(--i3)' }}>—</span>;
  const n = num(v);
  return <span style={{ fontWeight: 700, color: n <= 0 ? 'var(--red)' : low && n <= low ? '#b45309' : undefined }}>{fmtN(n)}</span>;
}

export default function LeaveDetails() {
  const emps = useHr(() => hrApi.listEmployees({ current: 1 }), [], []);
  const booked = useHr(() => hrApi.listLeaveRequests({}), [], []);
  const settings = useHr(() => hrApi.paySettings(), [], { locations: [], holidays: [] });
  const holidays = ((settings.data && settings.data.holidays) || []).map((h) => h.date);
  const [sel, setSel] = useState('');
  const [draft, setDraft] = useState({ fromDate: today(), toDate: today(), kind: 'CL', reason: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [defaults, setDefaults] = useState({ cl: '12', el: '15' });
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4500); };

  const list = (emps.data || []).filter((e) => !q.trim()
    || [e.fullName, e.empCode, e.department].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase())));
  const emp = (emps.data || []).find((e) => String(e.id) === sel);
  const weeklyOff = (emp && emp.weeklyOff) || ['SUN'];
  const days = workingDays(draft.fromDate, draft.toDate, weeklyOff, holidays);
  const offText = weeklyOff.length ? `${weeklyOff.map((c) => c[0] + c.slice(1).toLowerCase()).join(' / ')} and holidays not counted` : 'holidays not counted';
  const unsplit = (emps.data || []).filter((e) => !e.leaveSplit);

  const available = emp ? (draft.kind === 'CL' ? emp.clAvailable : draft.kind === 'EL' ? emp.elAvailable : draft.kind === 'CO' ? (emp.coAvailable ?? 0) : null) : null;
  const short = emp && draft.kind !== 'LOP' && (available == null || days > num(available));

  function pick(e) {
    setSel(String(e.id));
    setDraft((d) => ({ ...d, kind: e.leaveSplit && num(e.clAvailable) <= 0 && num(e.elAvailable) > 0 ? 'EL' : d.kind }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save() {
    if (!emp) { flash('r', 'Pick the employee with the radio button.'); return; }
    if (!days) { flash('r', draft.toDate < draft.fromDate ? 'To date cannot be before From date.' : 'Those dates fall only on weekly offs or holidays — no leave is needed.'); return; }
    setBusy(true);
    try {
      await hrApi.bookLeave({ employeeId: emp.id, kind: draft.kind, fromDate: draft.fromDate, toDate: draft.toDate, reason: draft.reason || null });
      flash('g', `✅ ${days} day${days === 1 ? '' : 's'} of ${KINDS.find((k) => k.v === draft.kind).l.toLowerCase()} booked for ${emp.fullName}.`);
      setDraft({ fromDate: today(), toDate: today(), kind: draft.kind, reason: '' });
      emps.reload(); booked.reload();
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  async function cancel(r) {
    if (!window.confirm(`Cancel ${r.employeeName}'s leave ${fmtDate(r.fromDate)} – ${fmtDate(r.toDate)}? The days go back to the balance.`)) return;
    try { await hrApi.cancelLeave(r.id); flash('g', '✅ Leave cancelled — the days are back in the balance.'); emps.reload(); booked.reload(); }
    catch (e) { flash('r', err(e)); }
  }
  async function decide(r, approve) {
    try { await (approve ? hrApi.approveLeave(r.id, '') : hrApi.rejectLeave(r.id, '')); booked.reload(); emps.reload(); }
    catch (e) { flash('r', err(e)); }
  }
  async function applyDefaults() {
    const cl = Number(defaults.cl), el = Number(defaults.el);
    if (!(cl >= 0) || !(el >= 0)) { flash('r', 'Give the casual and earned leaves per year.'); return; }
    if (!window.confirm(`Give ${unsplit.length} employee${unsplit.length === 1 ? '' : 's'} ${cl} casual + ${el} earned leaves a year? Each can still be changed on Employee details.`)) return;
    try { const r = await hrApi.defaultEntitlement({ cl, el }); flash('g', `✅ Set for ${r && r.updated != null ? r.updated : unsplit.length} employee(s).`); emps.reload(); }
    catch (e) { flash('r', err(e)); }
  }

  const history = useMemo(() => {
    const rows = (booked.data || []).filter((r) => r.status !== 'Rejected');
    return sel ? rows.filter((r) => String(r.employeeId) === sel) : rows;
  }, [booked.data, sel]);
  const pending = (booked.data || []).filter((r) => r.status === 'Pending');

  function exportSheet() {
    if (!history.length) { flash('y', 'No leave to put on the sheet.'); return; }
    const header = ['Employee ID', 'Employee name', 'Type', 'From', 'To', 'Days', 'Reason', 'Status', 'Reporting manager signature'];
    const body = history.map((r) => [r.empCode || '', r.employeeName || '', r.leaveType || '', r.fromDate || '', r.toDate || '', num(r.days), r.reason || '', r.status || '', '']);
    exportAOA([header, ...body], `Leave_Sheet_${today()}.xlsx`, 'Leaves');
  }

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}

      <div className="card" style={emp ? { borderColor: '#9cc3ec', boxShadow: '0 0 0 3px #e9f2fb' } : undefined}>
        <div className="ctitle">{emp ? <>Book leave — <b>{emp.fullName}</b> <span className="tag tb" style={{ fontSize: 9 }}>{emp.empCode}</span></> : 'Book leave'}</div>
        {!emp ? <div className="pg-sub" style={{ margin: 0 }}>Select the radio button next to an employee below.</div> : (
          <>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12, marginBottom: 10 }}>
              <span>Leaves available <b>{fmtN(emp.leavesRemaining)}</b> of {fmtN(emp.leavesTotal)}</span>
              <span>CL available <Balance v={emp.clAvailable} low={2} /></span>
              <span>EL available <Balance v={emp.elAvailable} low={2} /></span>
              <span>Comp off available <CompOffCount employeeId={emp.id} value={emp.coAvailable ?? 0} /></span>
              {num(emp.lopTaken) > 0 && <span style={{ color: 'var(--red)' }}>Loss of pay this year <b>{fmtN(emp.lopTaken)}</b></span>}
            </div>
            {!emp.leaveSplit && (
              <div className="al al-y">No casual / earned split is set for {emp.fullName} yet — set CL and EL on Employee details (or use the default below). Loss of pay can still be booked.</div>
            )}
            <div className="g4" style={{ alignItems: 'end' }}>
              <div className="fg"><label htmlFor="lv-from">From</label><DateInput id="lv-from" value={draft.fromDate} onChange={(e) => setDraft({ ...draft, fromDate: e.target.value, toDate: draft.toDate < e.target.value ? e.target.value : draft.toDate })} /></div>
              <div className="fg"><label htmlFor="lv-to">To</label><DateInput id="lv-to" value={draft.toDate} min={draft.fromDate} onChange={(e) => setDraft({ ...draft, toDate: e.target.value })} /></div>
              <div className="fg" style={{ gridColumn: 'span 2' }}>
                <label>Type of leave</label>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, minHeight: 30, alignItems: 'center' }} role="radiogroup" aria-label="Type of leave">
                  {KINDS.map((k) => (
                    <label key={k.v} className="cb"><input type="radio" name="lv-kind" checked={draft.kind === k.v} onChange={() => setDraft({ ...draft, kind: k.v })} /><span>{k.l}</span></label>
                  ))}
                </div>
              </div>
            </div>
            <div className="fg"><label htmlFor="lv-reason">Reason (optional)</label><input id="lv-reason" value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })} /></div>
            <div className="fbar" style={{ marginBottom: 0 }}>
              <span style={{ fontSize: 12, color: 'var(--i2)' }}>
                {days ? <><b>{days}</b> working day{days === 1 ? '' : 's'} ({offText})</> : 'Check the dates'}
                {short ? <strong style={{ color: 'var(--red)' }}> · only {fmtN(available || 0)} {draft.kind === 'CO' ? 'comp off' : draft.kind} left — {draft.kind === 'CO' ? 'give the comp off on Employee details first, or ' : ''}book the rest as {draft.kind === 'CL' ? 'earned leave or ' : ''}loss of pay</strong> : null}
              </span>
              <span style={{ flex: 1 }} />
              <button className="btn btn-s" onClick={() => setSel('')}>Cancel</button>
              <button className="btn btn-g" onClick={save} disabled={busy || !days}>{busy ? 'Saving…' : '💾 Save leave'}</button>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Leave details — current employees <span className="tag tgr">{list.length}</span></div>
          <input placeholder="Search name / code / department…" value={q} aria-label="Search leave list" onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
          <span style={{ flex: 1 }} />
          <span className="pg-sub" style={{ margin: 0 }}>Year {new Date().getFullYear()}</span>
        </div>
        <Problem error={emps.error} />
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 380px)' }}>
          <table>
            <thead><tr>
              <th style={{ width: 30 }}></th><th style={{ minWidth: 160 }}>Employee</th><th>Department</th>
              <th style={{ textAlign: 'right' }}>Leaves available</th><th style={{ textAlign: 'right' }}>Total leaves</th>
              <th style={{ textAlign: 'right' }}>CL available</th><th style={{ textAlign: 'right' }}>EL available</th>
              <th style={{ textAlign: 'right' }} title="Comp offs available — click the number for HR's remarks">Comp offs</th>
              <th style={{ textAlign: 'right' }}>Loss of pay</th>
            </tr></thead>
            <tbody>
              {emps.loading && !(emps.data || []).length ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : list.length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No current employees</td></tr>
                  : list.map((e) => (
                    <tr key={e.id} className={sel === String(e.id) ? 'hi' : undefined}>
                      <td style={{ textAlign: 'center' }}><input type="radio" name="lv-emp" checked={sel === String(e.id)} aria-label={`Select ${e.fullName}`} onChange={() => pick(e)} /></td>
                      <td style={{ fontWeight: 600 }}>{e.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{e.empCode}</span></td>
                      <td style={{ fontSize: 11 }}>{e.department || '-'}</td>
                      <td style={{ textAlign: 'right' }}><Balance v={e.leavesRemaining} /></td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{fmtN(e.leavesTotal)}</td>
                      <td style={{ textAlign: 'right' }}>{e.leaveSplit ? <Balance v={e.clAvailable} low={2} /> : <span style={{ color: 'var(--i3)', fontSize: 11 }}>not set</span>}</td>
                      <td style={{ textAlign: 'right' }}>{e.leaveSplit ? <Balance v={e.elAvailable} low={2} /> : <span style={{ color: 'var(--i3)', fontSize: 11 }}>not set</span>}</td>
                      <td style={{ textAlign: 'right' }}>{num(e.coCredited) > 0 ? <CompOffCount employeeId={e.id} value={e.coAvailable} label={`Comp offs of ${e.fullName}: ${fmtN(e.coAvailable)} — see the remarks`} /> : <span style={{ color: 'var(--i3)', fontSize: 11 }}>—</span>}</td>
                      <td style={{ textAlign: 'right', fontSize: 11, color: num(e.lopTaken) > 0 ? 'var(--red)' : 'var(--i3)' }}>{num(e.lopTaken) > 0 ? fmtN(e.lopTaken) : '—'}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {unsplit.length > 0 && (
          <div className="fbar" style={{ marginTop: 10, marginBottom: 0, background: '#f7f9fc', borderRadius: 8, padding: '8px 10px' }}>
            <span style={{ fontSize: 12 }}><b>{unsplit.length}</b> employee{unsplit.length === 1 ? ' has' : 's have'} no casual / earned split yet. Give each</span>
            <input type="number" min="0" style={{ width: 64 }} value={defaults.cl} aria-label="Default casual leaves" onChange={(e) => setDefaults({ ...defaults, cl: e.target.value })} /><span style={{ fontSize: 12 }}>CL and</span>
            <input type="number" min="0" style={{ width: 64 }} value={defaults.el} aria-label="Default earned leaves" onChange={(e) => setDefaults({ ...defaults, el: e.target.value })} /><span style={{ fontSize: 12 }}>EL a year</span>
            <button className="btn btn-s" onClick={applyDefaults}>Apply</button>
          </div>
        )}
      </div>

      {pending.length > 0 && (
        <div className="card">
          <div className="ctitle">Requests waiting for a decision <span className="tag ty">{pending.length}</span></div>
          <div className="pg-sub" style={{ marginTop: 0 }}>Made before leave was booked here directly.</div>
          <table>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.employeeName}</td>
                  <td style={{ fontSize: 11 }}>{fmtDate(r.fromDate)} – {fmtDate(r.toDate)} · {inr(r.days)} day(s) · {r.leaveType || '-'}</td>
                  <td style={{ fontSize: 11 }}>{r.reason || ''}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-g" style={{ height: 24, fontSize: 11 }} aria-label={`Approve leave ${r.id}`} onClick={() => decide(r, true)}>Approve</button>
                    <button className="btn btn-s" style={{ height: 24, fontSize: 11, marginLeft: 4, color: 'var(--red)' }} aria-label={`Reject leave ${r.id}`} onClick={() => decide(r, false)}>Reject</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>{emp ? `Leave taken — ${emp.fullName}` : 'Leave taken this year'} <span className="tag tgr">{history.length}</span></div>
          {emp && <button className="btn btn-s" onClick={() => setSel('')}>Show everyone</button>}
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={exportSheet} aria-label="Download leave sheet">⬇ Download for signature</button>
        </div>
        <Problem error={booked.error} />
        <div className="tw sy" style={{ maxHeight: 340 }}>
          <table>
            <thead><tr><th>Employee</th><th>Type</th><th>From</th><th>To</th><th style={{ textAlign: 'right' }}>Days</th><th>Reason</th><th>Booked by</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {history.length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No leave booked</td></tr>
                : history.map((r) => {
                  const c = KIND_TAG[r.leaveCode] || ['#eee', '#555'];
                  return (
                    <tr key={r.id} style={r.status === 'Cancelled' ? { opacity: 0.55 } : undefined}>
                      <td style={{ fontWeight: 600 }}>{r.employeeName}</td>
                      <td><span className="tag" style={{ background: c[0], color: c[1] }}>{r.leaveType || '-'}</span></td>
                      <td style={{ fontSize: 11 }}>{fmtDate(r.fromDate)}</td>
                      <td style={{ fontSize: 11 }}>{fmtDate(r.toDate)}</td>
                      <td style={{ textAlign: 'right' }}>{inr(r.days)}</td>
                      <td style={{ fontSize: 11 }}>{r.reason || '-'}</td>
                      <td style={{ fontSize: 11 }}>{r.approver || '-'}</td>
                      <td><span className={'tag ' + (r.status === 'Approved' ? 'tg' : r.status === 'Cancelled' ? 'tgr' : 'ty')}>{r.status === 'Approved' ? 'Booked' : r.status}</span></td>
                      <td>{r.status === 'Approved' && <button className="btn btn-s" style={{ height: 22, fontSize: 10, color: 'var(--red)' }} aria-label={`Cancel leave ${r.id}`} onClick={() => cancel(r)}>Cancel</button>}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
