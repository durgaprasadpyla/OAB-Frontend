import { useState } from 'react';
import { hrApi } from '../../api.js';
import { fmtDate, inr, today } from '../../lib/format.js';
import { exportSheets } from '../../lib/xlsx.js';
import { Field, Problem, err, num, ovlStyle, sheetStyle, useHr } from './ui.jsx';
import { monthLabel, monthShort } from './pay.js';

// "HR Statutory Compliances" (HR-SALARIES): PF, ESI and PT of the salaries paid, month by
// month, and whether each has been paid to the authorities. Mark a month paid with the
// challan / ECR reference. Open a month for the per-employee statements (the workbook's
// EPF, ESI and PT sheets) and download them.

const money = (v) => '₹' + inr(Math.round(num(v)), 0);
const KINDS = [['PF', 'pf', 'PF (12% + 13%)'], ['ESI', 'esi', 'ESI (0.75% + 3.25%)'], ['PT', 'pt', 'Professional tax']];

export default function Statutory() {
  const [year, setYear] = useState(new Date().getFullYear());
  const y = useHr(() => hrApi.statutory(year), [year], { months: [] });
  const [open, setOpen] = useState('');
  const [mark, setMark] = useState(null);   // {month, kind, amount, paidOn, reference}
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  const months = ((y.data && y.data.months) || []).slice().reverse();

  async function savePaid() {
    try {
      await hrApi.addStatutoryPayment({ payMonth: mark.month, kind: mark.kind, amount: mark.amount === '' ? undefined : Number(mark.amount), paidOn: mark.paidOn, reference: mark.reference || undefined });
      flash('g', `✅ ${mark.kind} for ${monthLabel(mark.month)} marked paid.`);
      setMark(null); y.reload();
    } catch (e) { flash('r', err(e)); }
  }
  async function unmark(p, m) {
    const many = (p.payments || []).length > 1;
    if (!window.confirm(`Take back ${many ? 'the latest' : 'the'} ${p.kind} payment for ${monthLabel(m)}${many ? ` (${money((p.payments || []).slice(-1)[0].amount)} on ${fmtDate(p.paidOn)})` : ''}?`)) return;
    try { await hrApi.deleteStatutoryPayment(p.id); y.reload(); } catch (e) { flash('r', err(e)); }
  }

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>HR statutory compliances — {year}</div>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Statutory year">
            {[0, 1, 2].map((k) => new Date().getFullYear() - k).map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <span style={{ flex: 1 }} />
        </div>
        <Problem error={y.error} />
        <div className="stats" style={{ marginBottom: 10 }}>
          <div className="stat"><div className="sl">PF still to pay</div><div className="sv" style={{ color: num(y.data.pfDue) > 0 ? '#a3510a' : undefined }}>{money(y.data.pfDue)}</div></div>
          <div className="stat"><div className="sl">ESI still to pay</div><div className="sv" style={{ color: num(y.data.esiDue) > 0 ? '#a3510a' : undefined }}>{money(y.data.esiDue)}</div></div>
          <div className="stat"><div className="sl">PT still to pay</div><div className="sv" style={{ color: num(y.data.ptDue) > 0 ? '#a3510a' : undefined }}>{money(y.data.ptDue)}</div></div>
        </div>
        <div className="tw">
          <table style={{ fontSize: 12 }}>
            <thead><tr>
              <th>Month</th><th style={{ textAlign: 'right' }}>Salaries paid</th>
              {KINDS.map(([k, , label]) => <th key={k} style={{ minWidth: 220 }}>{label}</th>)}
              <th />
            </tr></thead>
            <tbody>
              {y.loading ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : months.length === 0 ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>Nothing yet</td></tr>
                  : months.map((m) => (
                    <tr key={m.month} className={open === m.month ? 'hi' : undefined}>
                      <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{m.label}</td>
                      <td style={{ textAlign: 'right' }}>{m.paidSalaries}</td>
                      {KINDS.map(([k, key]) => {
                        const x = m[key] || {};
                        const p = x.payment;
                        return (
                          <td key={k}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <b>{money(x.total)}</b>
                              {key !== 'pt' && <span style={{ fontSize: 10, color: 'var(--i3)' }}>{money(x.employee)} + {money(x.employer)}</span>}
                              {p && (
                                <span className="tag tgr" style={{ fontSize: 10, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title={(p.payments || []).map((x2) => `${fmtDate(x2.paidOn)} ${money(x2.amount)}${x2.reference ? ' · ' + x2.reference : ''}`).join('\n')}>
                                  ✓ Paid {fmtDate(p.paidOn)}{p.reference ? ` · ${p.reference}` : ''}{(p.payments || []).length > 1 ? ` (${p.payments.length} payments)` : ''}
                                  <button onClick={() => unmark(p, m.month)} aria-label={`Take back ${k} paid for ${m.month}`} title="Take back the latest payment"
                                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--red)', padding: 0 }}>✕</button>
                                </span>
                              )}
                              {num(x.due) > 0 ? (
                                <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: p ? '#a3510a' : undefined }}
                                  title={p ? 'A salary for this month was paid after the last payment' : undefined}
                                  onClick={() => setMark({ month: m.month, kind: k, amount: String(Math.round(num(x.due))), paidOn: today(), reference: '' })}>
                                  {p ? `Pay the rest ${money(x.due)}` : 'Mark paid'}
                                </button>
                              ) : !p ? <span style={{ fontSize: 10, color: 'var(--i3)' }}>nothing due</span> : null}
                            </div>
                          </td>
                        );
                      })}
                      <td><button className="btn btn-s" style={{ height: 26 }} onClick={() => setOpen(open === m.month ? '' : m.month)} disabled={!m.paidSalaries}>{open === m.month ? 'Close' : 'Statements'}</button></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <div className="pg-sub" style={{ margin: '8px 0 0' }}>From the salaries paid under Salary processing. PF total = employee 12% + employer 13% (EPS, EPF, admin and EDLI); ESI total = employee 0.75% + employer 3.25%.</div>
      </div>
      {open && <MonthStatements month={open} />}
      {mark && (
        <div style={ovlStyle} onClick={() => setMark(null)}>
          <div style={{ ...sheetStyle, maxWidth: 440 }} role="dialog" aria-modal="true" aria-label="Mark paid" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>{mark.kind} for {monthLabel(mark.month)} — paid</div>
            <div className="pg-sub" style={{ marginTop: 0 }}>The amount still owed for the month is filled in; change it if the challan says otherwise.</div>
            <Field label="Amount paid" type="number" v={mark.amount} on={(v) => setMark({ ...mark, amount: v })} />
            <Field label="Paid on" type="date" v={mark.paidOn} on={(v) => setMark({ ...mark, paidOn: v })} />
            <Field label="Challan / ECR reference" v={mark.reference} on={(v) => setMark({ ...mark, reference: v })} placeholder="optional" />
            <div className="fbar" style={{ marginBottom: 0 }}>
              <span style={{ flex: 1 }} />
              <button className="btn btn-s" onClick={() => setMark(null)}>Cancel</button>
              <button className="btn btn-g" onClick={savePaid}>✓ Mark paid</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function MonthStatements({ month }) {
  const s = useHr(() => hrApi.statutoryMonth(month), [month], { rows: [] });
  const rows = (s.data && s.data.rows) || [];
  function download() {
    const epf = [['UAN', 'Member ID', 'Name', 'Gross wages', 'EPF wages', 'EPS wages', 'EE share (12%)', 'EPS (8.33%)', 'ER share (EPF)', 'Admin (0.5%)', 'EDLI (0.5%)', 'Employer (13%)', 'NCP days']];
    rows.filter((r) => num(r.pf) > 0).forEach((r) => epf.push([r.uanNo || '', r.pfMemberId || '', r.fullName, num(r.earnedGross), num(r.pfBasic), Math.min(num(r.pfBasic), 15000), num(r.pf), num(r.eps), num(r.epfEmployer), num(r.pfAdmin), num(r.edli), num(r.pfEmployer), r.ncpDays]));
    const esi = [['ESI No', 'Name', 'Location', 'Days paid', 'Gross', 'Employee (0.75%)', 'Employer (3.25%)', 'Total']];
    rows.filter((r) => num(r.esi) > 0).forEach((r) => esi.push([r.esiNo || '', r.fullName, r.workLocation || '', r.paidDays, num(r.earnedGross), num(r.esi), num(r.esiEmployer), num(r.esi) + num(r.esiEmployer)]));
    const pt = [['Employee Id', 'Name', 'Salary for PT', 'Up to 15,000', '15,001 – 20,000', '20,001 and above', 'PT']];
    rows.filter((r) => r.ptApplies !== false).forEach((r) => { const v = num(r.subtotal); pt.push([r.empCode, r.fullName, v, v <= 15000 ? 1 : '', v > 15000 && v <= 20000 ? 1 : '', v > 20000 ? 1 : '', num(r.pt)]); });
    exportSheets([{ name: 'EPF', rows: epf }, { name: 'ESI', rows: esi }, { name: 'PT', rows: pt }], `Statutory_${monthShort(month)}.xlsx`);
  }
  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Statements — {monthLabel(month)}</div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={download} disabled={!rows.length}>⬇ EPF · ESI · PT sheets</button>
      </div>
      <Problem error={s.error} />
      <div className="tw sy" style={{ maxHeight: 420 }}>
        <table style={{ fontSize: 12 }}>
          <thead><tr>
            <th style={{ minWidth: 160 }}>Employee</th><th>UAN</th><th>ESI no</th><th style={{ textAlign: 'right' }}>Earned gross</th>
            <th style={{ textAlign: 'right' }}>PF wages</th><th style={{ textAlign: 'right' }}>PF 12%</th><th style={{ textAlign: 'right' }}>Employer 13%</th>
            <th style={{ textAlign: 'right' }}>ESI 0.75%</th><th style={{ textAlign: 'right' }}>ESI 3.25%</th><th style={{ textAlign: 'right' }}>PT</th><th style={{ textAlign: 'right' }}>NCP days</th>
          </tr></thead>
          <tbody>
            {s.loading ? <tr><td colSpan={11} style={{ textAlign: 'center', padding: 14 }}>Loading…</td></tr>
              : rows.map((r) => (
                <tr key={r.employeeId}>
                  <td style={{ fontWeight: 600 }}>{r.fullName}<div style={{ fontSize: 10, color: 'var(--i3)', fontWeight: 400 }}>{r.empCode}</div></td>
                  <td style={{ fontSize: 11, color: r.uanNo ? undefined : 'var(--red)' }}>{r.uanNo || (num(r.pf) > 0 ? 'missing' : '-')}</td>
                  <td style={{ fontSize: 11, color: r.esiNo ? undefined : num(r.esi) > 0 ? 'var(--red)' : 'var(--i3)' }}>{r.esiNo || (num(r.esi) > 0 ? 'missing' : '-')}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.earnedGross)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.pfBasic)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.pf)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.pfEmployer)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.esi)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.esiEmployer)}</td>
                  <td style={{ textAlign: 'right' }}>{money(r.pt)}</td>
                  <td style={{ textAlign: 'right' }}>{r.ncpDays}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
