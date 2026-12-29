import { useCallback, useEffect, useMemo, useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, inr, today } from '../../lib/format.js';
import { exportSheets } from '../../lib/xlsx.js';
import { Field, Problem, Select, err, num, ovlStyle, sheetStyle, useHr } from './ui.jsx';
import { bankSheetRows, cashSheetRows, lastMonth, monthLabel, monthShort, salarySheetRows } from './pay.js';
import PaySettings from './PaySettings.jsx';
import { SlipModal } from './SalarySlips.jsx';

// "Salary processing tab" (HR-SALARIES, Dec 2026): the month's salary for everyone, worked
// out from the attendance grid with the client's workbook formulas. HR checks each line,
// corrects the advance / TDS / arrears, leaves out anyone not to be paid yet, and pays the
// ticked lines — which downloads the bank letter. A paid line is frozen (later changes do
// not move it); the rest stay to be paid later. Cash and APB have their own sheets.

const money = (v) => (v == null || v === '' ? '-' : '₹' + inr(Math.round(num(v)), 0));
const DEBIT_KEY = 'blm_bank_debit_account';

export default function SalaryProcessing({ advances }) {
  const [sub, setSub] = useState('run');
  const tabs = [['run', 'Salary processing'], ['apb', 'APB'], ['advances', 'Advances'], ['settings', 'Pay settings']];
  return (
    <>
      <div className="fbar" style={{ marginBottom: 8 }}>
        {tabs.map(([k, l]) => <button key={k} className={'btn ' + (sub === k ? 'btn-g' : 'btn-s')} onClick={() => setSub(k)}>{l}</button>)}
      </div>
      {sub === 'run' && <SalaryRun />}
      {sub === 'apb' && <Apb />}
      {sub === 'advances' && advances}
      {sub === 'settings' && <PaySettings />}
    </>
  );
}

function SalaryRun() {
  const [month, setMonth] = useState(lastMonth());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [filter, setFilter] = useState({ status: '', unit: '', q: '' });
  const [picked, setPicked] = useState(() => new Set());
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);   // {mode: 'pay' | 'report', paidOn, debit}
  const [slip, setSlip] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 5000); };

  const load = useCallback(async (m) => {
    setLoading(true); setLoadErr('');
    try { setData(await hrApi.salaryRun(m)); } catch (e) { setLoadErr(err(e)); setData(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(month); setPicked(new Set()); }, [month, load]);

  const lines = (data && data.lines) || [];
  const units = useMemo(() => [...new Set(lines.map((l) => l.workLocation).filter(Boolean))].sort(), [lines]);
  const shown = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    return lines.filter((l) => (!filter.status || l.status === filter.status)
      && (!filter.unit || l.workLocation === filter.unit)
      && (!q || `${l.fullName} ${l.empCode} ${l.department || ''}`.toLowerCase().includes(q)));
  }, [lines, filter]);
  const payable = shown.filter((l) => l.status === 'Unpaid' && l.canPay);
  const pickedLines = lines.filter((l) => picked.has(l.employeeId));
  const t = (data && data.totals) || {};
  const pickedNet = pickedLines.reduce((s, l) => s + num(l.netSalary), 0);

  function toggle(id) { setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; }); }
  function toggleAll(on) { setPicked(on ? new Set(payable.map((l) => l.employeeId)) : new Set()); }

  async function saveInput(l, key, raw) {
    const v = raw === '' ? null : Number(raw);
    const cur = key === 'advance' ? l.advanceOverride : key === 'tds' ? l.tdsOverride : l.arrearsInput;
    if ((cur == null && v == null) || (cur != null && v != null && num(cur) === v)) return;
    if (v != null && (!Number.isFinite(v) || v < 0)) { flash('r', 'Enter an amount of 0 or more.'); return; }
    try { setData(await hrApi.updateSalaryLine(month, l.employeeId, { [key]: v })); }
    catch (e) { flash('r', err(e)); }
  }

  function downloadBank(ls, paidOn, debit) {
    const b = bankSheetRows(ls, { month, paidOn, debitAccount: debit });
    if (!b.count) { flash('y', 'None of these employees has a bank account on file — pay them by hand.'); return b; }
    exportSheets([{ name: 'Bank Sheet', rows: b.rows, widths: [7, 12, 26, 26, 22, 14, 18, 14, 12, 16] }], `Bank_Sheet_${monthShort(month)}_${paidOn}.xlsx`);
    return b;
  }

  async function pay() {
    const ids = pickedLines.map((l) => l.employeeId);
    if (!ids.length) return;
    if (dialog.debit) localStorage.setItem(DEBIT_KEY, dialog.debit);
    setBusy(true);
    try {
      const out = await hrApi.paySalaries(month, { employeeIds: ids, paidOn: dialog.paidOn });
      setData(out);
      const paidLines = (out.lines || []).filter((l) => (out.paidNow || ids).includes(l.employeeId));
      const b = downloadBank(paidLines, dialog.paidOn, dialog.debit);
      setPicked(new Set());
      setDialog(null);
      flash('g', `✅ ${ids.length} salar${ids.length === 1 ? 'y' : 'ies'} paid for ${monthLabel(month)} — bank letter downloaded with ${b.count} payment${b.count === 1 ? '' : 's'}`
        + (b.left ? ` (${b.left} without a bank account — pay by hand)` : '') + '.');
    } catch (e) { flash('r', 'Not paid — ' + err(e)); } finally { setBusy(false); }
  }

  function report() {
    if (dialog.debit) localStorage.setItem(DEBIT_KEY, dialog.debit);
    const ls = lines.filter((l) => l.status === 'Paid' && (!dialog.date || l.paidOn === dialog.date));
    const b = downloadBank(ls, dialog.date || today(), dialog.debit);
    if (b.count) { setDialog(null); flash('g', `Bank letter downloaded — ${b.count} payment${b.count === 1 ? '' : 's'}, ${money(b.total)}.`); }
  }

  async function undo(l) {
    if (!window.confirm(`Take back ${l.fullName}'s ${monthLabel(month)} salary?\n\nThe line is worked out again from today's attendance and the advance repayment is removed. Do this only if the bank has not paid it.`)) return;
    try { setData(await hrApi.undoSalary(month, l.employeeId)); flash('g', `${l.fullName}'s salary is unpaid again.`); }
    catch (e) { flash('r', err(e)); }
  }

  /** Client 26.12: take back a whole trial run — every paid salary of the month. */
  async function undoAll() {
    const n = lines.filter((l) => l.status === 'Paid').length;
    if (!window.confirm(`Take back all ${n} paid salar${n === 1 ? 'y' : 'ies'} of ${monthLabel(month)}?\n\n`
      + 'Each line is worked out again from today\'s attendance (which opens for editing again) and its advance repayment is removed. '
      + 'Do this only if the bank has not paid them.')) return;
    setBusy(true);
    try { setData(await hrApi.undoSalaryMonth(month)); setPicked(new Set()); flash('g', `${n} salar${n === 1 ? 'y' : 'ies'} of ${monthLabel(month)} unpaid again — the attendance can be changed.`); }
    catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }

  function exportCash() {
    const rows = cashSheetRows(lines, month);
    exportSheets([{ name: 'Hand Cash', rows, widths: [7, 12, 26, 18, 16, 12, 10, 18, 12] }], `Hand_Cash_${monthShort(month)}.xlsx`);
  }
  function exportSalary() {
    exportSheets([{ name: monthShort(month), rows: salarySheetRows(lines, month) }], `Payroll_${monthShort(month)}.xlsx`);
  }

  const paidDates = [...new Set(lines.filter((l) => l.status === 'Paid').map((l) => l.paidOn))].sort();
  const allPicked = payable.length > 0 && payable.every((l) => picked.has(l.employeeId));
  const unmarkedLines = lines.filter((l) => l.status === 'Unpaid' && (l.days || {}).unmarked > 0).length;

  return (
    <div className="card">
      <div className="fbar" style={{ flexWrap: 'wrap', gap: 6 }}>
        <div className="ctitle" style={{ margin: 0 }}>Salaries — {monthLabel(month)}</div>
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Salary month" />
        <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })} aria-label="Filter by status">
          <option value="">Paid and unpaid</option><option value="Unpaid">Unpaid only</option><option value="Paid">Paid only</option>
        </select>
        <select value={filter.unit} onChange={(e) => setFilter({ ...filter, unit: e.target.value })} aria-label="Filter by unit">
          <option value="">All units</option>{units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <input placeholder="Search…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} aria-label="Search salaries" style={{ width: 140 }} />
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={exportSalary} disabled={!lines.length}>⬇ Salary sheet</button>
        <button className="btn btn-s" onClick={exportCash} disabled={!lines.length}>⬇ Cash sheet</button>
        <button className="btn btn-s" disabled={!paidDates.length}
          onClick={() => setDialog({ mode: 'report', date: paidDates[paidDates.length - 1] || '', debit: localStorage.getItem(DEBIT_KEY) || '' })}>⬇ Bank letter (paid)</button>
        <button className="btn btn-s" disabled={!paidDates.length || busy} onClick={undoAll} title="Take back every paid salary of the month (a trial run), so the attendance can be corrected">↩ Undo all payments</button>
        <button className="btn btn-g" disabled={!pickedLines.length || busy}
          onClick={() => setDialog({ mode: 'pay', paidOn: today(), debit: localStorage.getItem(DEBIT_KEY) || '' })}>
          🏦 Pay {pickedLines.length || ''} ticked
        </button>
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {loadErr && <Problem error={loadErr} />}
      {data && data.future && <div className="al al-y">{monthLabel(month)} has not started — the figures are a preview and cannot be paid.</div>}

      <div className="stats" style={{ marginBottom: 8 }}>
        <div className="stat"><div className="sl">Employees</div><div className="sv">{t.employees ?? 0}</div></div>
        <div className="stat"><div className="sl">Paid</div><div className="sv" style={{ color: 'var(--g)' }}>{t.paid ?? 0}<span style={{ fontSize: 12, color: 'var(--i3)' }}> / {t.employees ?? 0}</span></div></div>
        <div className="stat"><div className="sl">Net salary (all)</div><div className="sv">{money(t.netSalary)}</div></div>
        <div className="stat"><div className="sl">Ticked to pay</div><div className="sv" style={{ color: pickedLines.length ? 'var(--g)' : undefined }}>{money(pickedNet)}</div></div>
        <div className="stat"><div className="sl">Cash part</div><div className="sv">{money(t.cash)}</div></div>
        <div className="stat">
          <div className="sl">Statutory deducted</div>
          <div className="sv">{money(num(t.pf) + num(t.esi) + num(t.pt))}</div>
          <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 2 }}>PF {money(t.pf)} · ESI {money(t.esi)} · PT {money(t.pt)}</div>
        </div>
      </div>
      {unmarkedLines > 0 && (
        <div className="al al-y">{unmarkedLines} employee{unmarkedLines === 1 ? ' has' : 's have'} working days not marked on the Attendance tab — those days are counted as loss of pay until they are marked.</div>
      )}

      {loading ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--i3)' }}>Loading…</div> : (
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 430px)' }}>
          <table style={{ minWidth: 1560, fontSize: 12 }}>
            <thead><tr>
              <th style={{ width: 28, textAlign: 'center' }}>
                <input type="checkbox" checked={allPicked} disabled={!payable.length} aria-label="Tick every line that can be paid" onChange={(e) => toggleAll(e.target.checked)} />
              </th>
              <th style={{ minWidth: 170, position: 'sticky', left: 0, background: '#fafaf7', zIndex: 2, boxShadow: '1px 0 0 var(--bd)' }}>Employee</th>
              <th style={{ textAlign: 'right' }} title="Paid days of the month's days">Paid days</th>
              <th style={{ textAlign: 'right' }}>Gross</th>
              <th style={{ textAlign: 'right' }}>Earned gross</th>
              <th style={{ textAlign: 'right' }}>Special</th>
              <th style={{ textAlign: 'right' }}>OT</th>
              <th style={{ textAlign: 'right' }}>Sub total</th>
              <th style={{ textAlign: 'right' }}>PF</th>
              <th style={{ textAlign: 'right' }}>ESI</th>
              <th style={{ textAlign: 'right' }}>PT</th>
              <th style={{ textAlign: 'right' }}>Canteen</th>
              <th style={{ textAlign: 'right' }}>Guest house</th>
              <th style={{ textAlign: 'right', width: 92 }}>Advance</th>
              <th style={{ textAlign: 'right', width: 84 }}>TDS</th>
              <th style={{ textAlign: 'right', width: 84 }}>Arrears</th>
              <th style={{ textAlign: 'right' }}>Net salary</th>
              <th style={{ textAlign: 'right' }}>Cash</th>
              <th style={{ minWidth: 150 }}>Status</th>
            </tr></thead>
            <tbody>
              {shown.length === 0 ? <tr><td colSpan={19} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>No salaries match</td></tr>
                : shown.map((l) => {
                  const d = l.days || {};
                  const paid = l.status === 'Paid';
                  const warn = (l.warnings || []);
                  const input = (key, val, placeholder) => (
                    <input type="number" min="0" step="any" className="nospin" disabled={paid} key={`${key}-${val}`}
                      defaultValue={val ?? ''} placeholder={placeholder} aria-label={`${key} for ${l.fullName}`}
                      style={{ width: 78, height: 26, textAlign: 'right' }} onBlur={(e) => saveInput(l, key, e.target.value)} />
                  );
                  return (
                    <tr key={l.employeeId} className={picked.has(l.employeeId) ? 'hi' : undefined}>
                      <td style={{ textAlign: 'center' }}>
                        <input type="checkbox" checked={picked.has(l.employeeId)} disabled={paid || !l.canPay}
                          title={paid ? 'Paid' : l.canPay ? 'Tick to pay' : warn.join(' · ')}
                          aria-label={`Tick ${l.fullName} to pay`} onChange={() => toggle(l.employeeId)} />
                      </td>
                      <td style={{ position: 'sticky', left: 0, background: 'var(--wh)', zIndex: 1, boxShadow: '1px 0 0 var(--bd)' }}>
                        <button className="lnk" style={{ fontWeight: 600, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ink)', textAlign: 'left' }}
                          onClick={() => setSlip(l)} title="See the full working">{l.fullName}</button>
                        <div style={{ fontSize: 10, color: 'var(--i3)' }}>{l.empCode}{l.department ? ` · ${l.department}` : ''}</div>
                        {paid && <span className="tag tgr" style={{ fontSize: 9, marginTop: 2, display: 'inline-block' }}>✓ Paid {fmtDate(l.paidOn)}</span>}
                        {warn.length > 0 && !paid && <div style={{ fontSize: 10, color: '#a3510a', maxWidth: 220, whiteSpace: 'normal' }}>⚠ {warn[0]}{warn.length > 1 ? ` (+${warn.length - 1})` : ''}</div>}
                      </td>
                      <td style={{ textAlign: 'right' }} title={`Present ${d.present ?? 0} · weekly offs/holidays ${d.weeklyOff ?? 0} · leave ${d.paidLeave ?? 0} · loss of pay ${d.lop ?? 0}`}>
                        <b>{d.paidDays ?? '-'}</b><span style={{ color: 'var(--i3)' }}>/{d.daysInMonth ?? '-'}</span>
                        {num(d.lop) > 0 && <div style={{ fontSize: 10, color: 'var(--red)' }}>{d.lop} LOP</div>}
                      </td>
                      <td style={{ textAlign: 'right', color: num(l.gross) ? undefined : 'var(--red)' }}>{num(l.gross) ? money(l.gross) : 'not set'}</td>
                      <td style={{ textAlign: 'right' }}>{money(l.earnedGross)}</td>
                      <td style={{ textAlign: 'right' }}>{money(l.earnedSpecial)}</td>
                      <td style={{ textAlign: 'right' }}>{num(l.otAmount) ? <>{money(l.otAmount)}<div style={{ fontSize: 10, color: 'var(--i3)' }}>{num(d.otHours)} h</div></> : '-'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(l.subtotal)}</td>
                      <td style={{ textAlign: 'right' }}>{money(l.pf)}</td>
                      <td style={{ textAlign: 'right' }}>{money(l.esi)}</td>
                      <td style={{ textAlign: 'right' }}>{money(l.pt)}</td>
                      <td style={{ textAlign: 'right' }}>{num(l.canteen) ? <>{money(l.canteen)}<div style={{ fontSize: 10, color: 'var(--i3)' }}>{d.canteenDays} days</div></> : '-'}</td>
                      <td style={{ textAlign: 'right' }}>{num(l.guestHouse) ? money(l.guestHouse) : '-'}</td>
                      <td style={{ textAlign: 'right' }}>
                        {paid ? money(l.advance) : input('advance', l.advanceOverride, num(l.advanceSuggested) ? String(Math.round(num(l.advanceSuggested))) : '0')}
                        {!paid && num(l.advanceOwed) > 0 && <div style={{ fontSize: 9, color: 'var(--i3)' }}>owes {money(l.advanceOwed)}</div>}
                      </td>
                      <td style={{ textAlign: 'right' }}>{paid ? money(l.tds) : input('tds', l.tdsOverride, String(Math.round(num(l.tdsDefault))))}</td>
                      <td style={{ textAlign: 'right' }}>{paid ? money(l.arrears) : input('arrears', l.arrearsInput, '0')}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: num(l.netSalary) < 0 ? 'var(--red)' : 'var(--g)' }}>{money(l.netSalary)}</td>
                      <td style={{ textAlign: 'right' }}>{num(l.cash) ? money(l.cash) : '-'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {paid ? (
                          <>
                            <span className="tag tgr" style={{ fontSize: 10 }}>Paid {fmtDate(l.paidOn)}</span>
                            <button onClick={() => undo(l)} aria-label={`Undo ${l.fullName}'s payment`}
                              style={{ border: 'none', background: 'none', padding: '0 0 0 6px', color: 'var(--i2)', fontSize: 11, textDecoration: 'underline', cursor: 'pointer' }}>Undo</button>
                          </>
                        ) : <span className={'tag ' + (l.canPay ? 'tb' : 'ty')} style={{ fontSize: 10 }}>{l.canPay ? 'To pay' : 'Check'}</span>}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
      <div className="pg-sub" style={{ margin: '8px 0 0' }}>
        Worked out from the Attendance tab with the payroll sheet's formulas. Advance, TDS and arrears can be corrected on an unpaid line (leave a box empty for the default shown).
        Tick the lines to pay — the rest stay unpaid for later. Click a name to see the full working.
      </div>

      {dialog && (
        <div style={ovlStyle} onClick={() => !busy && setDialog(null)}>
          <div style={{ ...sheetStyle, maxWidth: 520 }} role="dialog" aria-modal="true" aria-label={dialog.mode === 'pay' ? 'Pay salaries' : 'Bank letter'} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
              {dialog.mode === 'pay' ? `Pay ${pickedLines.length} salar${pickedLines.length === 1 ? 'y' : 'ies'} — ${monthLabel(month)}` : `Bank letter — ${monthLabel(month)}`}
            </div>
            {dialog.mode === 'pay' ? (
              <>
                <div style={{ fontSize: 13, marginBottom: 10 }}>
                  Net salary <b>{money(pickedNet)}</b>. {pickedLines.filter((l) => !l.bankAccountNo).length > 0
                    ? <span style={{ color: '#a3510a' }}>{pickedLines.filter((l) => !l.bankAccountNo).length} without a bank account will not be in the letter — pay them by hand.</span> : 'Everyone has a bank account on file.'}
                </div>
                <Field label="Paid on" type="date" v={dialog.paidOn} on={(v) => setDialog({ ...dialog, paidOn: v })} />
              </>
            ) : (
              <Select label="Salaries paid on" v={dialog.date} on={(v) => setDialog({ ...dialog, date: v })}
                opts={paidDates.map((d) => ({ v: d, l: `${fmtDate(d)} — ${lines.filter((l) => l.paidOn === d).length} employee(s)` }))} />
            )}
            <Field label="Pay from our CC account (for the letter)" v={dialog.debit} on={(v) => setDialog({ ...dialog, debit: v })} placeholder="account number — remembered on this computer" />
            <div className="pg-sub" style={{ marginTop: 0 }}>
              {dialog.mode === 'pay' ? 'Each ticked line is frozen as it stands, its advance deduction is booked, and the bank letter downloads.' : 'Downloads the letter for the salaries paid on that day.'}
            </div>
            <div className="fbar" style={{ marginBottom: 0 }}>
              <span style={{ flex: 1 }} />
              <button className="btn btn-s" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
              {dialog.mode === 'pay'
                ? <button className="btn btn-g" onClick={pay} disabled={busy || !dialog.paidOn}>{busy ? 'Paying…' : '🏦 Pay and download the bank letter'}</button>
                : <button className="btn btn-g" onClick={report} disabled={!dialog.date}>⬇ Download</button>}
            </div>
          </div>
        </div>
      )}
      {slip && <SlipModal line={slip} month={month} onClose={() => setSlip(null)} />}
    </div>
  );
}

/* ─────────────────────────── APB ─────────────────────────── */

function Apb() {
  const [year, setYear] = useState(new Date().getFullYear());
  const list = useHr(() => hrApi.apb(year), [year], { rows: [] });
  const [drafts, setDrafts] = useState({});
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  const rows = (list.data && list.data.rows) || [];
  const thisMonth = today().slice(0, 7);

  const draftOf = (r) => drafts[r.employeeId] || { amount: num(r.dueNow) ? String(Math.round(num(r.dueNow))) : '', mode: 'Bank', payMonth: String(year) === thisMonth.slice(0, 4) ? thisMonth : `${year}-12`, paidOn: today() };
  const setDraft = (r, patch) => setDrafts((d) => ({ ...d, [r.employeeId]: { ...draftOf(r), ...patch } }));

  async function add(r) {
    const d = draftOf(r);
    if (num(d.amount) <= 0) { flash('r', 'Enter the amount paid.'); return; }
    try {
      await hrApi.addApbPayment({ employeeId: r.employeeId, payMonth: d.payMonth, amount: Number(d.amount), mode: d.mode, paidOn: d.paidOn });
      setDrafts((x) => { const c = { ...x }; delete c[r.employeeId]; return c; });
      flash('g', `✅ ${money(d.amount)} APB recorded for ${r.fullName} (${d.mode.toLowerCase()}).`);
      list.reload();
    } catch (e) { flash('r', err(e)); }
  }
  async function remove(p, r) {
    if (!window.confirm(`Remove the ${money(p.amount)} APB payment to ${r.fullName}?`)) return;
    try { await hrApi.deleteApbPayment(p.id); list.reload(); } catch (e) { flash('r', err(e)); }
  }
  function exportApb() {
    const rowsX = [[`APB — ${year}`], [], ['Employee Id', 'Name', 'Department', 'APB for the year', 'Parts', 'Months', 'Part amount', 'Paid', 'Balance', 'Due now', 'Payments']];
    rows.forEach((r) => rowsX.push([r.empCode, r.fullName, r.department || '', num(r.apb), r.parts, (r.months || []).map((m) => monthLabel(`${year}-${String(m).padStart(2, '0')}`).split(' ')[0]).join(' & '),
      num(r.partAmount), num(r.paid), num(r.balance), num(r.dueNow), (r.payments || []).map((p) => `${p.payMonth} ${p.mode} ${num(p.amount)}`).join('; ')]));
    exportSheets([{ name: 'APB', rows: rowsX }], `APB_${year}.xlsx`);
  }
  const due = rows.reduce((s, r) => s + num(r.dueNow), 0);

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Annual performance bonus — {year}</div>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="APB year">
          {[0, 1, 2].map((k) => new Date().getFullYear() - k).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12 }}>Due now <b style={{ color: due > 0 ? '#a3510a' : undefined }}>{money(due)}</b></span>
        <button className="btn btn-s" onClick={exportApb} disabled={!rows.length}>⬇ APB sheet</button>
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <Problem error={list.error} />
      <div className="tw sy" style={{ maxHeight: 'calc(100vh - 360px)' }}>
        <table style={{ fontSize: 12 }}>
          <thead><tr>
            <th style={{ minWidth: 160 }}>Employee</th><th style={{ textAlign: 'right' }}>APB</th><th>Paid in</th>
            <th style={{ textAlign: 'right' }}>Paid</th><th style={{ textAlign: 'right' }}>Balance</th><th style={{ textAlign: 'right' }}>Due now</th>
            <th>Payments</th><th style={{ minWidth: 400 }}>Record a payment</th>
          </tr></thead>
          <tbody>
            {list.loading ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
              : rows.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No APB set on any salary — add it on Employee details → Salary details</td></tr>
                : rows.map((r) => {
                  const d = draftOf(r);
                  return (
                    <tr key={r.employeeId}>
                      <td style={{ fontWeight: 600 }}>{r.fullName}<div style={{ fontSize: 10, color: 'var(--i3)', fontWeight: 400 }}>{r.empCode}{r.department ? ` · ${r.department}` : ''}</div></td>
                      <td style={{ textAlign: 'right' }}>{money(r.apb)}</td>
                      <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{r.parts === 2 ? 'Two halves' : 'Once'}{(r.months || []).length ? ` — ${(r.months || []).map((m) => monthLabel(`${year}-${String(m).padStart(2, '0')}`).split(' ')[0].slice(0, 3)).join(' & ')}` : ''}</td>
                      <td style={{ textAlign: 'right' }}>{money(r.paid)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(r.balance)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: num(r.dueNow) > 0 ? '#a3510a' : 'var(--i3)' }}>{num(r.dueNow) > 0 ? money(r.dueNow) : '—'}</td>
                      <td style={{ fontSize: 11 }}>
                        {(r.payments || []).length === 0 ? <span style={{ color: 'var(--i3)' }}>none</span> : r.payments.map((p) => (
                          <span key={p.id} className="tag tgr" style={{ fontSize: 10, marginRight: 4, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                            {monthShort(p.payMonth)} · {p.mode} · {money(p.amount)}
                            <button onClick={() => remove(p, r)} aria-label={`Remove APB payment ${p.id}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--red)', padding: 0 }}>✕</button>
                          </span>
                        ))}
                      </td>
                      <td>
                        {num(r.balance) > 0 ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <input type="number" min="0" className="nospin" value={d.amount} placeholder="amount" aria-label={`APB amount for ${r.fullName}`}
                              style={{ width: 86, height: 26, textAlign: 'right' }} onChange={(e) => setDraft(r, { amount: e.target.value })} />
                            <select value={d.mode} onChange={(e) => setDraft(r, { mode: e.target.value })} aria-label={`APB mode for ${r.fullName}`} style={{ height: 26, width: 76 }}>
                              <option>Bank</option><option>Cash</option>
                            </select>
                            <input type="month" value={d.payMonth} onChange={(e) => setDraft(r, { payMonth: e.target.value })} aria-label={`APB month for ${r.fullName}`} style={{ height: 26, width: 140 }} />
                            <button className="btn btn-s" style={{ height: 26, padding: '0 10px' }} onClick={() => add(r)}>Record</button>
                          </div>
                        ) : <span style={{ fontSize: 11, color: 'var(--g)' }}>✓ fully paid</span>}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      <div className="pg-sub" style={{ margin: '8px 0 0' }}>
        The APB for the year comes from each salary (paid once, or in two halves in the months chosen on Employee details). The amount paid can be changed before recording — what is paid comes off the balance.
      </div>
    </div>
  );
}
