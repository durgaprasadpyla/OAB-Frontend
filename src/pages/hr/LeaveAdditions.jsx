import { useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, today } from '../../lib/format.js';
import { Problem, err, num, useHr } from './ui.jsx';
import DateInput from '../../components/DateInput.jsx';

// HR-SALARIES "LEAVE ADDITIONS": casual leaves given at joining, "a provision to add ELs"
// and "a provision to enter comp offs". Each addition goes into the balance on Leave
// details at once (CL / EL for the calendar year of the date; a comp off until it is
// taken) and is booked from there, or from the attendance grid.

const CODES = [
  { v: 'CL', l: 'Casual leave' },
  { v: 'EL', l: 'Earned leave' },
  { v: 'CO', l: 'Comp off' },
];
const TAG = { CL: ['#e8effc', '#1a4fa0'], EL: ['#e6f4ea', '#1e7e34'], CO: ['#f1e8fc', '#6a3fb5'] };

export default function LeaveAdditions() {
  const emps = useHr(() => hrApi.listEmployees({ current: 1 }), [], []);
  const list = useHr(() => hrApi.leaveCredits({}), [], []);
  const [d, setD] = useState({ employeeId: '', code: 'CL', days: '', creditDate: today(), workedOn: '', note: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4500); };
  const emp = (emps.data || []).find((e) => String(e.id) === String(d.employeeId));

  async function add() {
    if (!emp) { flash('r', 'Choose the employee.'); return; }
    const days = Number(d.days);
    if (!(days > 0)) { flash('r', 'Enter the number of days.'); return; }
    if (d.code === 'CO' && !d.workedOn) { flash('r', 'Give the day worked for the comp off.'); return; }
    if (d.code === 'CO' && !d.note.trim()) { flash('r', 'Give the remarks for the comp off — what the day\'s work was.'); return; }
    setBusy(true);
    try {
      await hrApi.addLeaveCredit({ employeeId: emp.id, code: d.code, days, creditDate: d.creditDate || today(), workedOn: d.code === 'CO' ? d.workedOn : undefined, note: d.note || undefined });
      flash('g', `✅ ${days} day${days === 1 ? '' : 's'} of ${CODES.find((c) => c.v === d.code).l.toLowerCase()} added for ${emp.fullName}.`);
      setD({ ...d, days: '', workedOn: '', note: '' });
      list.reload(); emps.reload();
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  async function remove(r) {
    if (!window.confirm(`Remove ${num(r.days)} day(s) of ${r.code} added for ${r.fullName} on ${fmtDate(r.creditDate)}?`)) return;
    try { await hrApi.deleteLeaveCredit(r.id); list.reload(); emps.reload(); } catch (e) { flash('r', err(e)); }
  }

  const rows = (list.data || []).filter((r) => !q.trim() || `${r.fullName} ${r.empCode}`.toLowerCase().includes(q.trim().toLowerCase()));
  const balance = emp ? [
    ['CL', emp.clAvailable], ['EL', emp.elAvailable], ['Comp off', emp.coAvailable],
  ] : [];

  return (
    <div className="card">
      <div className="ctitle">Leave additions — casual leave, earned leave, comp off</div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="g4" style={{ alignItems: 'end', gridTemplateColumns: 'minmax(180px,1.2fr) minmax(270px,1.6fr) minmax(90px,.6fr) minmax(150px,1fr)' }}>
        <div className="fg">
          <label htmlFor="la-emp">Employee</label>
          <select id="la-emp" value={d.employeeId} onChange={(e) => setD({ ...d, employeeId: e.target.value })}>
            <option value="">—</option>
            {(emps.data || []).map((e) => <option key={e.id} value={e.id}>{e.empCode} — {e.fullName}</option>)}
          </select>
        </div>
        <div className="fg">
          <label>Add</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12, minHeight: 30, alignItems: 'center' }} role="radiogroup" aria-label="Leave to add">
            {CODES.map((c) => (
              <label key={c.v} className="cb"><input type="radio" name="la-code" checked={d.code === c.v} onChange={() => setD({ ...d, code: c.v })} /><span>{c.l}</span></label>
            ))}
          </div>
        </div>
        <div className="fg"><label htmlFor="la-days">Days</label><input id="la-days" type="number" min="0.5" step="0.5" value={d.days} onChange={(e) => setD({ ...d, days: e.target.value })} placeholder={d.code === 'CO' ? '1' : 'e.g. 12'} /></div>
        {d.code === 'CO'
          ? <div className="fg"><label htmlFor="la-worked">Day worked (weekly off / holiday)</label><DateInput id="la-worked" value={d.workedOn} max={today()} onChange={(e) => setD({ ...d, workedOn: e.target.value })} /></div>
          : <div className="fg"><label htmlFor="la-on">Added on</label><DateInput id="la-on" value={d.creditDate} onChange={(e) => setD({ ...d, creditDate: e.target.value })} /></div>}
      </div>
      <div className="fbar" style={{ marginBottom: 6 }}>
        {emp ? (
          <span style={{ fontSize: 12, color: 'var(--i2)', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <span>{emp.fullName} has</span>
            {balance.map(([k, v]) => <span key={k}>{k} <b>{v == null ? '—' : num(v)}</b></span>)}
            <span style={{ color: 'var(--i3)' }}>available</span>
          </span>
        ) : <span style={{ fontSize: 12, color: 'var(--i3)' }}>CL and EL count for the calendar year of the date; a comp off stays until it is taken.</span>}
        <span style={{ flex: 1 }} />
        <input placeholder={d.code === 'CO' ? 'Remarks * (what the day\'s work was)' : 'Note (optional)'} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} aria-label="Leave addition note" style={d.code === 'CO' ? { minWidth: 260 } : undefined} />
        <button className="btn btn-g" onClick={add} disabled={busy}>{busy ? 'Adding…' : '＋ Add'}</button>
      </div>

      <div className="fbar" style={{ marginBottom: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>Added so far <span className="tag tgr">{rows.length}</span></span>
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leave additions" style={{ width: 160 }} />
      </div>
      <Problem error={list.error} />
      <div className="tw sy" style={{ maxHeight: 260 }}>
        <table style={{ fontSize: 12 }}>
          <thead><tr><th>Employee</th><th>Leave</th><th style={{ textAlign: 'right' }}>Days</th><th>Added on</th><th>Day worked</th><th>Note</th><th>By</th><th /></tr></thead>
          <tbody>
            {list.loading ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 12 }}>Loading…</td></tr>
              : rows.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 12, color: 'var(--i3)' }}>Nothing added yet</td></tr>
                : rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{r.empCode}</span></td>
                    <td><span className="tag" style={{ fontSize: 10, background: (TAG[r.code] || [])[0], color: (TAG[r.code] || [])[1] }}>{(CODES.find((c) => c.v === r.code) || {}).l || r.code}</span></td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{num(r.days)}</td>
                    <td>{fmtDate(r.creditDate)}</td>
                    <td>{r.workedOn ? fmtDate(r.workedOn) : '-'}</td>
                    <td style={{ fontSize: 11, color: 'var(--i2)' }}>{r.note || ''}</td>
                    <td style={{ fontSize: 11, color: 'var(--i3)' }}>{r.createdBy || ''}</td>
                    <td><button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)' }} onClick={() => remove(r)} aria-label={`Remove leave addition ${r.id}`}>✕</button></td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
