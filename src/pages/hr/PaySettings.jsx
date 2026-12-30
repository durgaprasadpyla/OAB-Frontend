import { useEffect, useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, today } from '../../lib/format.js';
import { Problem, err, num, useHr } from './ui.jsx';
import DateInput from '../../components/DateInput.jsx';

// Pay settings (HR-SALARIES): the guest-house rent and the canteen meal split per unit —
// "Unit 1 and Unit 2 rates editable in HR settings" — the weekly off of each unit and the
// holiday list ("Enable the weekly offs or the annual Holiday list to be entered by the HR",
// Dec 25). A weekly off or a holiday is a paid day off on the attendance grid.

export const WEEKDAYS = [
  { k: 'MON', l: 'Mo', full: 'Monday' }, { k: 'TUE', l: 'Tu', full: 'Tuesday' }, { k: 'WED', l: 'We', full: 'Wednesday' },
  { k: 'THU', l: 'Th', full: 'Thursday' }, { k: 'FRI', l: 'Fr', full: 'Friday' }, { k: 'SAT', l: 'Sa', full: 'Saturday' },
  { k: 'SUN', l: 'Su', full: 'Sunday' },
];
/** ["SUN"] → "Sunday"; ["SAT", "SUN"] → "Saturday and Sunday"; [] → "none". */
export function weeklyOffText(codes) {
  const names = WEEKDAYS.filter((d) => (codes || []).includes(d.k)).map((d) => d.full);
  if (!names.length) return 'none';
  return names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

const thWrap = { whiteSpace: 'normal', lineHeight: 1.25, minWidth: 64 };

export default function PaySettings({ onChanged }) {
  const s = useHr(() => hrApi.paySettings(), [], { locations: [], holidays: [] });
  const [rows, setRows] = useState([]);
  const [hol, setHol] = useState({ date: '', name: '' });
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  useEffect(() => {
    setRows(((s.data && s.data.locations) || []).map((l) => ({ ...l, weeklyOff: l.weeklyOff || ['SUN'], guestHouseRent: String(num(l.guestHouseRent)), mealCost: String(num(l.mealCost)), employeeSharePct: String(num(l.employeeSharePct)) })));
  }, [s.data]);

  async function saveRow(r) {
    try {
      await hrApi.savePaySetting({ location: r.location, guestHouseRent: Number(r.guestHouseRent), mealCost: Number(r.mealCost), employeeSharePct: Number(r.employeeSharePct), weeklyOff: r.weeklyOff });
      flash('g', `✅ ${r.location} saved — weekly off: ${weeklyOffText(r.weeklyOff)}. The attendance grid and the salary sheet use it from now on (paid salaries do not change).`);
      s.reload();
      if (onChanged) onChanged();
    } catch (e) { flash('r', err(e)); }
  }
  async function addHoliday() {
    if (!hol.date) { flash('r', 'Pick the date.'); return; }
    try { await hrApi.addHoliday(hol); setHol({ date: '', name: '' }); flash('g', '✅ Holiday added.'); s.reload(); if (onChanged) onChanged(); } catch (e) { flash('r', err(e)); }
  }
  async function removeHoliday(h) {
    if (!window.confirm(`Remove the holiday on ${fmtDate(h.date)}?`)) return;
    try { await hrApi.deleteHoliday(h.id); s.reload(); if (onChanged) onChanged(); } catch (e) { flash('r', err(e)); }
  }
  const year = today().slice(0, 4);
  const holidays = ((s.data && s.data.holidays) || []).filter((h) => h.date >= `${Number(year) - 1}-01-01`);
  const set = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const toggleDay = (i, k) => setRows((rs) => rs.map((r, j) => {
    if (j !== i) return r;
    const has = r.weeklyOff.includes(k);
    if (!has && r.weeklyOff.length >= 3) return r;
    return { ...r, weeklyOff: has ? r.weeklyOff.filter((x) => x !== k) : [...r.weeklyOff, k] };
  }));

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <Problem error={s.error} />
      <div className="card">
        <div className="ctitle">Weekly off, guest house and canteen — per unit</div>
        <div className="tw">
          <table style={{ fontSize: 12 }}>
            <thead><tr>
              <th>Unit</th><th>Weekly off</th><th style={{ ...thWrap, textAlign: 'right' }}>Guest-house rent a month</th><th style={{ ...thWrap, textAlign: 'right' }}>Meal cost</th>
              <th style={{ ...thWrap, textAlign: 'right' }}>Employee pays</th><th style={{ ...thWrap, textAlign: 'right' }}>Per meal: employee</th><th style={{ ...thWrap, textAlign: 'right' }}>Per meal: company</th><th />
            </tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const emp = Math.round(num(r.mealCost) * num(r.employeeSharePct) / 100);
                return (
                  <tr key={r.location}>
                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.location}{!r.saved && <span className="tag ty" style={{ fontSize: 9, marginLeft: 6 }}>default</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', border: '1px solid var(--bd)', borderRadius: 7, overflow: 'hidden' }} role="group" aria-label={`Weekly off ${r.location}`}>
                        {WEEKDAYS.map((d, k) => {
                          const on = r.weeklyOff.includes(d.k);
                          return (
                            <button key={d.k} type="button" title={d.full} aria-label={`${d.full} off — ${r.location}`} aria-pressed={on} onClick={() => toggleDay(i, d.k)}
                              style={{ width: 27, height: 28, border: 'none', borderLeft: k ? '1px solid var(--bd)' : 'none', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                                background: on ? 'var(--g)' : 'var(--wh)', color: on ? '#fff' : 'var(--i2)' }}>{d.l}</button>
                          );
                        })}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>₹ <input type="number" min="0" className="nospin" value={r.guestHouseRent} aria-label={`Guest-house rent ${r.location}`} style={{ width: 76, height: 28, textAlign: 'right' }} onChange={(e) => set(i, { guestHouseRent: e.target.value })} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>₹ <input type="number" min="0" className="nospin" value={r.mealCost} aria-label={`Meal cost ${r.location}`} style={{ width: 60, height: 28, textAlign: 'right' }} onChange={(e) => set(i, { mealCost: e.target.value })} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><input type="number" min="0" max="100" className="nospin" value={r.employeeSharePct} aria-label={`Employee share ${r.location}`} style={{ width: 52, height: 28, textAlign: 'right' }} onChange={(e) => set(i, { employeeSharePct: e.target.value })} /> %</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>₹{emp}</td>
                    <td style={{ textAlign: 'right', color: 'var(--i2)' }}>₹{Math.max(0, Math.round(num(r.mealCost)) - emp)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><button className="btn btn-s" style={{ height: 28 }} onClick={() => saveRow(r)}>💾 Save</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="pg-sub" style={{ margin: '8px 0 0' }}>
          The weekly off is a paid day off for everyone working at that unit (up to 3 days; click a day to switch it). Someone who works on it is marked P and can be given a comp off.
          The guest-house rent is deducted for the full month from employees marked "Stays in the company guest house: Yes" on Employee details, at the rate of their work location.
          Canteen = days ticked on the attendance grid × the employee's part of a meal; the company's part shows on the salary sheet.
        </div>
      </div>

      <div className="card">
        <div className="ctitle">Holidays <span className="tag tgr">{holidays.length}</span></div>
        <div className="fbar">
          <DateInput value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} aria-label="Holiday date" />
          <input placeholder="Name (e.g. Diwali)" value={hol.name} onChange={(e) => setHol({ ...hol, name: e.target.value })} aria-label="Holiday name" style={{ minWidth: 220 }} />
          <button className="btn btn-g" onClick={addHoliday}>＋ Add holiday</button>
        </div>
        {holidays.length === 0 ? <div className="pg-sub" style={{ margin: 0 }}>No holidays yet. A holiday is a paid day off for everyone on the attendance grid, like the weekly off, and is not counted in a leave.</div> : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {holidays.map((h) => (
              <span key={h.id} className="tag" style={{ background: '#fff4d6', color: '#7a4f00', fontSize: 11, display: 'inline-flex', gap: 6, alignItems: 'center', padding: '4px 8px' }}>
                {new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}{h.name ? ` · ${h.name}` : ''}
                <button onClick={() => removeHoliday(h)} aria-label={`Remove holiday ${h.date}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--red)', padding: 0 }}>✕</button>
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
