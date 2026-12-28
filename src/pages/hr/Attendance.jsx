import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hrApi } from '../../api.js';
import { err, num, ovlStyle, sheetStyle } from './ui.jsx';
import { cellValue, daysBetween, isWeeklyOff, lastMonth, LEAVE_MARKS, monthLabel, rowTotals } from './pay.js';
import PaySettings, { weeklyOffText } from './PaySettings.jsx';
import { GiveCompOff } from './CompOffs.jsx';

// "Attendance calendar grid per day: Present / Absent / Leave (CL / EL / C-Off / LOP),
// canteen yes / no and OT hours (only when present); Sundays coloured; monthly totals;
// editable at day level." (HR-SALARIES, Dec 2026)
//
// Client feedback (Dec 25): the canteen is ticked on any day — "people living in our
// accommodation might be on leave but they'll come to the office to have food"; the weekly
// off of each unit and the holiday list are set by HR; a weekly off is a data-entry day —
// someone who works on it is marked P and given a comp off for another day.
//
// Leave is the leave booked on Leave details — shown here, never stored twice. Picking
// CL / EL / CO / LOP on a working day books a one-day leave; a longer leave is changed on
// Leave details. The totals on the right follow the same rules as the salary run, so what
// is seen here is what is paid.

const MARKS = [
  { k: 'P', label: 'Present', key: 'P' },
  { k: 'A', label: 'Absent', key: 'A' },
  { k: 'CL', label: 'Casual leave' },
  { k: 'EL', label: 'Earned leave' },
  { k: 'CO', label: 'Comp off' },
  { k: 'LOP', label: 'Loss of pay' },
];

const CSS = `
.att-wrap{overflow:auto;border:1px solid var(--bd);border-radius:8px;max-height:calc(100vh - 330px);background:var(--wh);scroll-padding-left:212px;scroll-padding-top:36px}
.att-wrap:focus{outline:none}
.att{border-collapse:separate;border-spacing:0;font-size:11px}
.att th,.att td{padding:0;border-bottom:1px solid #ecece8;text-align:center;white-space:nowrap}
.att thead th{position:sticky;top:0;background:#fafaf7;z-index:3;font-weight:600;color:var(--i2);height:34px;border-bottom:1px solid var(--bd)}
.att .nm{position:sticky;left:0;background:var(--wh);z-index:2;text-align:left;padding:0 10px;min-width:190px;max-width:190px;border-right:1px solid var(--bd)}
.att thead .nm{z-index:4;background:#fafaf7}
.att .dh{width:31px;min-width:31px;line-height:1.15}
.att .dh .dw{display:block;font-size:9px;font-weight:500;color:var(--i3)}
.att .dh.sun{background:#eef1f6;color:#4a5a78}.att .dh.hol{background:#fff4d6;color:#7a4f00}
.att .tot{min-width:46px;padding:0 4px;font-weight:600;color:var(--i2);background:#fafaf7;border-left:1px solid #ecece8}
.att thead .tot{font-size:10px}
.att .tot.pd{color:var(--g)}.att .tot.warn{color:#a3510a;background:#fff6e8}
.att td.c{height:30px;cursor:pointer;position:relative}
.att td.c .m{position:relative;display:flex;align-items:center;justify-content:center;width:27px;height:24px;margin:0 auto;border-radius:5px;font-weight:700;font-size:10px;letter-spacing:-.02em}
.att td.c .m.um{border:1px dashed #cfd5df}
.att td.c.sun{background:#f3f5f9}.att td.c.hol{background:#fffaeb}
.att td.c.out{background:repeating-linear-gradient(45deg,#f4f4f1,#f4f4f1 4px,#ebebe7 4px,#ebebe7 8px);cursor:default}
.att .m.P{background:#e6f4ea;color:#1e7a3c}.att .m.A{background:#fdecea;color:#b2342a}
.att .m.CL,.att .m.EL,.att .m.CO{background:#e3efff;color:#1a4fa0}.att .m.LOP{background:#ffeedd;color:#a3510a}
.att .m.off{color:#9aa3b5;font-weight:500}
.att td.c .dot{position:absolute;left:2px;bottom:2px;width:5px;height:5px;border-radius:50%;background:#b7770d}
.att td.c .co{position:absolute;right:-4px;bottom:-5px;font-size:8px;font-weight:800;color:#1a4fa0;background:#e3efff;border-radius:4px;padding:0 2px;line-height:11px}
.att td.c .ot{position:absolute;right:-5px;top:-6px;min-width:12px;height:12px;padding:0 2px;border-radius:6px;background:#efe7fb;color:#6a3fb5;font-size:8px;font-weight:800;line-height:12px;text-align:center}
.att td.c.sel .m{outline:2px solid var(--g);outline-offset:1px}
.att td.c.ed .m{box-shadow:inset 0 0 0 1.5px #b7770d}
.att tr.locked td.c{cursor:not-allowed;opacity:.65}
.att tr.rowsel .nm{background:var(--gl)}
.att tbody tr:hover .nm{background:#f7f9fc}
.att-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:#fafaf7;margin-bottom:8px;min-height:46px}
.att-bar .who{font-weight:700;margin-right:6px}
.att-seg{display:inline-flex;border:1px solid var(--bd);border-radius:7px;overflow:hidden}
.att-seg button{height:30px;min-width:40px;padding:0 9px;border:none;border-right:1px solid var(--bd);background:var(--wh);font-size:12px;font-weight:700;cursor:pointer}
.att-seg button:last-child{border-right:none}
.att-seg button.on{background:var(--g);color:#fff}
.att-seg button:disabled{opacity:.35;cursor:not-allowed}
.att-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--i2);align-items:center}
.att-legend>span{display:inline-flex;align-items:center}
.att-legend .m{display:inline-flex;width:22px;height:18px;border-radius:4px;align-items:center;justify-content:center;font-size:9px;font-weight:700;margin-right:3px}
`;

const keyOf = (empId, date) => `${empId}|${date}`;
const fmtDay = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function Attendance() {
  const [month, setMonth] = useState(lastMonth());
  const [grid, setGrid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [edits, setEdits] = useState({});
  const [sel, setSel] = useState(null);          // {empId, date}
  const [rowSel, setRowSel] = useState(null);    // employeeId whose row actions are shown
  const [filter, setFilter] = useState({ q: '', unit: '', dept: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [giving, setGiving] = useState(null);    // {employee, workedOn}
  const wrapRef = useRef(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async (m) => {
    setLoading(true); setLoadErr('');
    try { setGrid(await hrApi.attendance(m)); } catch (e) { setLoadErr(err(e)); setGrid(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(month); setEdits({}); setSel(null); setRowSel(null); }, [month, load]);
  // Keep the selected day in sight (clear of the sticky name column) as the arrows move it.
  useEffect(() => {
    if (!sel || !wrapRef.current) return;
    const td = wrapRef.current.querySelector('td.c.sel');
    if (td && td.scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [sel]);
  /** Select a day and take the keyboard, so P / A / C / arrows work straight away. */
  function pickCell(empId, date) {
    setSel({ empId, date });
    setRowSel(null);
    if (wrapRef.current) wrapRef.current.focus({ preventScroll: true });
  }

  const dirty = Object.keys(edits).length;
  const days = (grid && grid.days) || [];
  const dayByDate = useMemo(() => Object.fromEntries(days.map((d) => [d.date, d])), [days]);
  const rows = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    return ((grid && grid.employees) || []).filter((r) =>
      (!filter.unit || r.workLocation === filter.unit)
      && (!filter.dept || r.department === filter.dept)
      && (!q || `${r.fullName} ${r.empCode}`.toLowerCase().includes(q)));
  }, [grid, filter]);
  const units = useMemo(() => [...new Set(((grid && grid.employees) || []).map((r) => r.workLocation).filter(Boolean))].sort(), [grid]);
  const depts = useMemo(() => [...new Set(((grid && grid.employees) || []).map((r) => r.department).filter(Boolean))].sort(), [grid]);
  const rowById = useMemo(() => Object.fromEntries(((grid && grid.employees) || []).map((r) => [r.employeeId, r])), [grid]);

  const inWindow = (r, d) => d >= r.from && d <= r.to;
  /** A paid day off for this row: its unit's weekly off (Pay settings) or a holiday. */
  const isOff = (r, d) => isWeeklyOff(r, d) || !!(dayByDate[d] && dayByDate[d].holiday);
  /** The header shades a day when it is the weekly off of every row shown. */
  const offForAll = (d) => (rows.length ? rows.every((r) => isWeeklyOff(r, d.date)) : d.sunday);

  function current(empId, date) {
    const r = rowById[empId];
    return cellValue(r && (r.cells || {})[date], edits[keyOf(empId, date)]);
  }

  /** Set one cell; an edit equal to what the server holds is dropped (nothing to save). */
  function setCell(empId, date, patch) {
    const r = rowById[empId];
    if (!r || r.locked || !inWindow(r, date)) return;
    const cur = current(empId, date);
    const srv = cellValue((r.cells || {})[date], null);
    if (srv.leave && srv.leaveFrom && srv.leaveFrom !== srv.leaveTo && patch.s !== undefined && patch.s !== srv.leave) {
      flash('y', `${r.fullName} has ${srv.leave} booked ${fmtShort(srv.leaveFrom)} – ${fmtShort(srv.leaveTo)} on Leave details — change it there.`);
      return;
    }
    const next = { s: cur.s, canteen: cur.canteen, ot: cur.ot, ...patch };
    if (next.s !== 'P') next.ot = null;   // OT only on a day present; the canteen on any day
    if (LEAVE_MARKS.includes(next.s) && next.s !== cur.leave && isOff(r, date)) {
      flash('y', `${fmtDay(date)} is ${isWeeklyOff(r, date) ? 'the weekly off' : 'a holiday'} for ${r.fullName} — no leave is needed.`);
      return;
    }
    const server = cellValue((r.cells || {})[date], null);
    const same = (server.s || null) === (next.s || null) && !!server.canteen === !!next.canteen && num(server.ot) === num(next.ot);
    setEdits((e) => {
      const copy = { ...e };
      if (same) delete copy[keyOf(empId, date)]; else copy[keyOf(empId, date)] = next;
      return copy;
    });
  }

  function markUnmarkedPresent(onlyEmp) {
    const add = {};
    let n = 0;
    for (const r of rows) {
      if (r.locked || (onlyEmp && r.employeeId !== onlyEmp)) continue;
      for (const d of daysBetween(r.from, r.to)) {
        if (isOff(r, d)) continue;
        const v = current(r.employeeId, d);
        if (v.s || v.leave) continue;
        add[keyOf(r.employeeId, d)] = { s: 'P', canteen: !!v.canteen, ot: null };
        n++;
      }
    }
    if (!n) { flash('y', 'Every working day is already marked.'); return; }
    setEdits((e) => ({ ...e, ...add }));
    flash('g', `${n} working day${n === 1 ? '' : 's'} marked present — check them, then Save.`);
  }

  function canteenOnPresentDays(empId, on) {
    const r = rowById[empId];
    if (!r || r.locked) return;
    const add = {};
    for (const d of daysBetween(r.from, r.to)) {
      const v = current(empId, d);
      if (!!v.canteen === on) continue;
      if (on && v.s !== 'P') continue;          // ticking: the days present; clearing: every day ticked
      add[keyOf(empId, d)] = { s: v.s, canteen: on, ot: v.ot };
    }
    setEdits((e) => ({ ...e, ...add }));
  }

  async function save() {
    if (!dirty) return;
    setBusy(true);
    try {
      const changes = Object.entries(edits).map(([k, v]) => {
        const [employeeId, date] = k.split('|');
        return { employeeId: Number(employeeId), date, status: v.s || '', canteen: !!v.canteen, otHours: v.s === 'P' && v.ot ? Number(v.ot) : null };
      });
      const fresh = await hrApi.saveAttendance(month, changes);
      setGrid(fresh);
      setEdits({});
      flash('g', `✅ Saved ${changes.length} day${changes.length === 1 ? '' : 's'} for ${monthLabel(month)}.`);
    } catch (e) { flash('r', 'Not saved — ' + err(e)); } finally { setBusy(false); }
  }

  function changeMonth(m) {
    if (!m) return;
    if (dirty && !window.confirm(`${dirty} unsaved change${dirty === 1 ? '' : 's'} will be lost. Change the month anyway?`)) return;
    setMonth(m);
  }

  // Keyboard: arrows move, P / A mark, C toggles the canteen, Delete clears.
  function onKey(e) {
    if (!sel || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const r = rowById[sel.empId];
    const dates = daysBetween(r.from, r.to);
    const i = dates.indexOf(sel.date);
    const ri = rows.findIndex((x) => x.employeeId === sel.empId);
    const k = e.key;
    if (k === 'ArrowRight' && i < dates.length - 1) { setSel({ empId: sel.empId, date: dates[i + 1] }); e.preventDefault(); }
    else if (k === 'ArrowLeft' && i > 0) { setSel({ empId: sel.empId, date: dates[i - 1] }); e.preventDefault(); }
    else if ((k === 'ArrowDown' || k === 'ArrowUp') && ri >= 0) {
      const nr = rows[ri + (k === 'ArrowDown' ? 1 : -1)];
      if (nr && inWindow(nr, sel.date)) setSel({ empId: nr.employeeId, date: sel.date });
      e.preventDefault();
    } else if (k === 'p' || k === 'P') setCell(sel.empId, sel.date, { s: 'P' });
    else if (k === 'a' || k === 'A') setCell(sel.empId, sel.date, { s: 'A' });
    else if (k === 'c' || k === 'C') { const v = current(sel.empId, sel.date); setCell(sel.empId, sel.date, { canteen: !v.canteen }); }
    else if (k === 'Delete' || k === 'Backspace') setCell(sel.empId, sel.date, { s: null });
  }

  const selRow = sel ? rowById[sel.empId] : null;
  const selVal = sel ? current(sel.empId, sel.date) : null;
  const selSrv = sel && selRow ? cellValue((selRow.cells || {})[sel.date], null) : null;
  const multiLeave = selSrv && selSrv.leave && selSrv.leaveFrom && selSrv.leaveFrom !== selSrv.leaveTo;
  const actRow = rowSel ? rowById[rowSel] : null;
  const selOff = sel && selRow ? isOff(selRow, sel.date) : false;
  const selCompOff = sel && selRow ? (selRow.compOffDays || []).includes(sel.date) : false;
  const savedP = sel && selRow ? cellValue((selRow.cells || {})[sel.date], null).s === 'P' : false;
  const canteenBox = sel && selRow && selVal && (
    <label className="cb" style={{ fontSize: 12, marginLeft: 6 }} title="Ticked on any day the person ate — also on leave or off days (company accommodation)">
      <input type="checkbox" checked={!!selVal.canteen} onChange={(e) => setCell(sel.empId, sel.date, { canteen: e.target.checked })} />
      <span>Canteen</span>
    </label>
  );
  const units2 = [...new Set(rows.map((r) => weeklyOffText(r.weeklyOff || ['SUN'])))];
  // Client 26.12: a paid salary locks that person's attendance for the month. A trial run
  // that paid everyone is taken back here in one go, or one person at a time.
  const allRows = (grid && grid.employees) || [];
  const lockedCount = allRows.filter((r) => r.locked).length;
  async function reopenMonth() {
    const ok = window.confirm(`Take back the ${monthLabel(month)} salary payments of ${lockedCount} employee${lockedCount === 1 ? '' : 's'}?\n\n`
      + 'Their attendance opens for editing and the salaries are worked out again from it. Pay them again under Salary processing once the '
      + 'attendance is right. Advance deductions taken from these salaries go back on the advances.');
    if (!ok) return;
    setBusy(true);
    try {
      await hrApi.undoSalaryMonth(month);
      await load(month);
      flash('g', `${monthLabel(month)} is open for editing again — ${lockedCount} payment${lockedCount === 1 ? '' : 's'} taken back. Pay the salaries again under Salary processing once the attendance is right.`);
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  async function reopenOne(r) {
    if (!window.confirm(`Take back ${r.fullName}'s ${monthLabel(month)} salary payment so the attendance can be changed? Pay it again under Salary processing afterwards.`)) return;
    setBusy(true);
    try {
      await hrApi.undoSalary(month, r.employeeId);
      await load(month);
      flash('g', `${r.fullName}'s attendance is open again — pay the salary again under Salary processing once it is right.`);
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  const undoOneBtn = (r) => (
    <button className="btn btn-s" disabled={busy} onClick={() => reopenOne(r)} aria-label={`Undo ${r.fullName}'s payment`}>🔓 Undo the payment to edit</button>
  );
  const allTotals = rows.reduce((t, r) => {
    const x = rowTotals(r, days, edits);
    t.unmarked += x.unmarked; t.paid += x.paidDays; return t;
  }, { unmarked: 0, paid: 0 });

  return (
    <div className="card" onKeyDown={onKey}>
      <style>{CSS}</style>
      <div className="fbar" style={{ flexWrap: 'wrap', gap: 6 }}>
        <div className="ctitle" style={{ margin: 0 }}>Attendance — {monthLabel(month)}</div>
        <input type="month" value={month} onChange={(e) => changeMonth(e.target.value)} aria-label="Attendance month" />
        <select value={filter.unit} onChange={(e) => setFilter({ ...filter, unit: e.target.value })} aria-label="Filter by unit">
          <option value="">All units</option>{units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select value={filter.dept} onChange={(e) => setFilter({ ...filter, dept: e.target.value })} aria-label="Filter by department">
          <option value="">All departments</option>{depts.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <input placeholder="Search name / code…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} aria-label="Search employees" style={{ width: 160 }} />
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={() => setSettingsOpen(true)} title="The weekly off of each unit and the holiday list">📅 Weekly offs &amp; holidays</button>
        <button className="btn btn-s" onClick={() => markUnmarkedPresent(null)} disabled={!rows.length}>✓ Mark unmarked working days present</button>
        {dirty > 0 && <button className="btn btn-s" onClick={() => { setEdits({}); setSel(null); }}>Discard</button>}
        <button className="btn btn-g" onClick={save} disabled={!dirty || busy}>{busy ? 'Saving…' : `💾 Save${dirty ? ` (${dirty})` : ''}`}</button>
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {loadErr && <div className="al al-r">Could not load: {loadErr}</div>}
      {lockedCount > 0 && (
        <div className="al al-y" role="note" aria-label="Paid month" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 260 }}>
            🔒 The {monthLabel(month)} salary is marked paid for <b>{lockedCount}</b> of {allRows.length} employee{allRows.length === 1 ? '' : 's'}, so
            their attendance is locked. To correct it, take the payments back — the salaries are worked out again and paid again under Salary processing.
          </span>
          <button className="btn btn-s" disabled={busy} onClick={reopenMonth}>🔓 Reopen {monthLabel(month)} for editing</button>
        </div>
      )}

      <div className="att-bar" aria-live="polite">
        {sel && selRow && selVal ? (
          <>
            <span className="who">{selRow.fullName} · {fmtDay(sel.date)}</span>
            {multiLeave ? (
              <>
                <span style={{ color: 'var(--i2)' }}>{selSrv.leave} booked {fmtShort(selSrv.leaveFrom)} – {fmtShort(selSrv.leaveTo)} — change the leave on Leave details.</span>
                {selRow.locked ? <><span style={{ color: 'var(--i2)' }}>🔒 paid</span>{undoOneBtn(selRow)}</> : canteenBox}
              </>
            ) : selRow.locked ? (
              <>
                <span style={{ color: 'var(--i2)' }}>🔒 Salary for {monthLabel(month)} is paid, so this attendance is locked.</span>
                {undoOneBtn(selRow)}
              </>
            ) : (
              <>
                <div className="att-seg" role="group" aria-label="Attendance mark">
                  {MARKS.map((m) => (
                    <button key={m.k} className={selVal.s === m.k ? 'on' : ''} title={m.label} aria-label={m.label} aria-pressed={selVal.s === m.k}
                      disabled={LEAVE_MARKS.includes(m.k) && selOff}
                      onClick={() => setCell(sel.empId, sel.date, { s: m.k })}>{m.k}</button>
                  ))}
                  <button title="Clear" aria-label="Clear" onClick={() => setCell(sel.empId, sel.date, { s: null })}>✕</button>
                </div>
                {canteenBox}
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, opacity: selVal.s === 'P' ? 1 : 0.4 }}>
                  OT
                  <input type="number" min="0" max="16" step="0.5" className="nospin" aria-label="OT hours" disabled={selVal.s !== 'P'}
                    value={selVal.ot ?? ''} style={{ width: 54, height: 28, textAlign: 'right' }}
                    onChange={(e) => setCell(sel.empId, sel.date, { ot: e.target.value === '' ? null : Number(e.target.value) })} />
                  h
                </label>
                {selOff && selVal.s === 'P' ? (
                  selCompOff
                    ? <span className="tag" style={{ background: '#e3efff', color: '#1a4fa0', fontSize: 11, marginLeft: 6 }}>Comp off given ✓</span>
                    : <button className="btn btn-s" style={{ marginLeft: 6 }} disabled={!savedP} title={savedP ? '' : 'Save the P first'}
                        onClick={() => setGiving({ employee: { id: selRow.employeeId, fullName: selRow.fullName }, workedOn: sel.date })}>
                        Worked on {isWeeklyOff(selRow, sel.date) ? 'the weekly off' : 'a holiday'} — ＋ Give comp off
                      </button>
                ) : (
                  <span style={{ fontSize: 11, color: 'var(--i3)', marginLeft: 6 }}>Keys: P · A · C canteen · Del clear · arrows move</span>
                )}
              </>
            )}
          </>
        ) : actRow ? (
          <>
            <span className="who">{actRow.fullName}</span>
            <button className="btn btn-s" disabled={actRow.locked} onClick={() => markUnmarkedPresent(actRow.employeeId)}>✓ Unmarked working days present</button>
            <button className="btn btn-s" disabled={actRow.locked} onClick={() => canteenOnPresentDays(actRow.employeeId, true)}>🍽 Canteen on every present day</button>
            <button className="btn btn-s" disabled={actRow.locked} onClick={() => canteenOnPresentDays(actRow.employeeId, false)}>No canteen this month</button>
            {actRow.locked && <><span style={{ fontSize: 12, color: 'var(--i2)' }}>🔒 paid</span>{undoOneBtn(actRow)}</>}
          </>
        ) : (
          <div className="att-legend">
            <span><span className="m P" style={{ background: '#e6f4ea', color: '#1e7a3c' }}>P</span>Present</span>
            <span><span className="m" style={{ background: '#fdecea', color: '#b2342a' }}>A</span>Absent</span>
            <span><span className="m" style={{ background: '#e3efff', color: '#1a4fa0' }}>CL</span>CL / EL / comp off</span>
            <span><span className="m" style={{ background: '#ffeedd', color: '#a3510a' }}>LOP</span>Loss of pay</span>
            <span><span className="m" style={{ background: '#eef1f6' }} />Weekly off{units2.length === 1 ? ` (${units2[0]})` : ''}</span>
            <span><span className="m" style={{ background: '#fff4d6' }} />Holiday</span>
            <span><span className="m" style={{ border: '1px dashed #cfd5df' }} />Not marked</span>
            <span><span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#b7770d', marginRight: 4 }} />Canteen</span>
            <span><b style={{ background: '#efe7fb', color: '#6a3fb5', fontSize: 9, borderRadius: 6, padding: '0 4px', marginRight: 4 }}>2</b>OT hours</span>
            <span><b style={{ background: '#e3efff', color: '#1a4fa0', fontSize: 8, borderRadius: 4, padding: '0 3px', marginRight: 4 }}>CO</b>Comp off given for the day</span>
          </div>
        )}
      </div>

      {loading ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--i3)' }}>Loading…</div> : (
        <div className="att-wrap" ref={wrapRef} tabIndex={-1}>
          <table className="att">
            <thead>
              <tr>
                <th className="nm">Employee <span style={{ fontWeight: 400, color: 'var(--i3)' }}>({rows.length})</span></th>
                {days.map((d) => (
                  <th key={d.date} className={'dh' + (d.holiday ? ' hol' : offForAll(d) ? ' sun' : '')} title={d.holiday || (offForAll(d) ? 'Weekly off' : '')}>
                    {d.day}<span className="dw">{d.dow.slice(0, 2)}</span>
                  </th>
                ))}
                <th className="tot" title="Paid days = present + weekly offs / holidays + paid leave">Paid</th>
                <th className="tot">P</th>
                <th className="tot" title="CL / EL / comp off">Leave</th>
                <th className="tot" title="Loss of pay = LOP leave + absent + unmarked">LOP</th>
                <th className="tot" title="Days eaten in the canteen">Canteen</th>
                <th className="tot" title="OT hours">OT h</th>
                <th className="tot" title="Working days not marked yet">Unmarked</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={days.length + 8} style={{ padding: 20, color: 'var(--i3)' }}>No employees on the payroll for {monthLabel(month)}</td></tr>
              ) : rows.map((r) => {
                const t = rowTotals(r, days, edits);
                return (
                  <tr key={r.employeeId} className={(r.locked ? 'locked ' : '') + (rowSel === r.employeeId ? 'rowsel' : '')}>
                    <td className="nm" style={{ cursor: 'pointer' }} onClick={() => { setRowSel(r.employeeId); setSel(null); }}>
                      <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.locked ? '🔒 ' : ''}{r.fullName}</div>
                      <div style={{ fontSize: 10, color: 'var(--i3)' }}>{r.empCode}{r.workLocation ? ` · ${r.workLocation}` : ''}{r.dutyHours ? ` · ${num(r.dutyHours)} h` : ''}</div>
                    </td>
                    {days.map((d) => {
                      if (!inWindow(r, d.date)) return <td key={d.date} className="c out" title="Not employed on this day" />;
                      const k = keyOf(r.employeeId, d.date);
                      const v = current(r.employeeId, d.date);
                      const isSel = sel && sel.empId === r.employeeId && sel.date === d.date;
                      const weekly = isWeeklyOff(r, d.date);
                      const off = weekly || !!d.holiday;
                      const co = off && (r.compOffDays || []).includes(d.date);
                      const cls = 'c' + (d.holiday ? ' hol' : weekly ? ' sun' : '') + (isSel ? ' sel' : '') + (edits[k] ? ' ed' : '');
                      const mark = v.leave ? (v.lop ? 'LOP' : v.leave) : v.s;
                      return (
                        <td key={d.date} className={cls}
                          onClick={() => pickCell(r.employeeId, d.date)}
                          title={`${r.fullName} · ${fmtDay(d.date)}${d.holiday ? ' · ' + d.holiday : weekly ? ' · weekly off' : ''}${co ? ' · comp off given' : ''}${v.canteen ? ' · canteen' : ''}`}
                          aria-label={`${r.fullName} ${d.date} ${mark || (off ? 'off' : 'not marked')}${v.canteen ? ' canteen' : ''}`}>
                          <span className={'m ' + (mark || (off ? 'off' : 'um'))}>
                            {mark || (off ? '·' : '')}
                            {v.canteen ? <span className="dot" /> : null}
                            {num(v.ot) > 0 ? <span className="ot">{num(v.ot)}</span> : null}
                            {co ? <span className="co">CO</span> : null}
                          </span>
                        </td>
                      );
                    })}
                    <td className="tot pd">{t.paidDays}</td>
                    <td className="tot">{t.present}</td>
                    <td className="tot">{t.paidLeave}</td>
                    <td className="tot" style={{ color: t.lop ? 'var(--red)' : undefined }}>{t.lop}</td>
                    <td className="tot">{t.canteenDays}</td>
                    <td className="tot">{t.otHours || 0}</td>
                    <td className={'tot' + (t.unmarked ? ' warn' : '')}>{t.unmarked}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="pg-sub" style={{ margin: '8px 0 0' }}>
        {allTotals.unmarked > 0
          ? <span style={{ color: '#a3510a', fontWeight: 600 }}>{allTotals.unmarked} working day{allTotals.unmarked === 1 ? '' : 's'} not marked yet — they count as loss of pay until marked. </span>
          : null}
        Click a day to mark it, or a name for row actions. Paid days = days present + weekly offs and holidays + paid leave. Leave picked here is booked on Leave details too (one day at a time).
        The canteen counts on any day ticked — also on leave, absent and off days. OT counts only on a day present. Someone who works on a weekly off or holiday is marked P and can be given a comp off.
      </div>
      {settingsOpen && (
        <div style={ovlStyle} onClick={() => setSettingsOpen(false)}>
          <div style={{ ...sheetStyle, maxWidth: 1000 }} role="dialog" aria-modal="true" aria-label="Weekly offs and holidays" onClick={(e) => e.stopPropagation()}>
            <div className="fbar" style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Weekly offs &amp; holidays</div>
              <span style={{ flex: 1 }} />
              <button className="btn btn-s" onClick={() => setSettingsOpen(false)}>Close</button>
            </div>
            <PaySettings onChanged={() => load(month)} />
          </div>
        </div>
      )}
      {giving && <GiveCompOff employee={giving.employee} workedOn={giving.workedOn} onClose={() => setGiving(null)}
        onDone={() => { setGiving(null); flash('g', `✅ Comp off given to ${giving.employee.fullName} for ${fmtDay(giving.workedOn)}.`); load(month); }} />}
    </div>
  );
}
