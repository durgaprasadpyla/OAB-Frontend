import { useEffect, useMemo, useState } from 'react';
import { hrApi } from '../../api.js';
import { amountInWords, fmtDate, inr } from '../../lib/format.js';
import { Problem, err, num, ovlStyle, sheetStyle } from './ui.jsx';
import { lastMonth, monthLabel } from './pay.js';

// "Salary slips tab" (HR-SALARIES): the computer-made pay slip in the layout of the
// client's "Salary Slip" sheet, for every salary paid in the month. Three things the sheet
// got wrong are put right: the UAN line shows the UAN (the sheet showed the ESI number),
// the TDS line shows the TDS (the sheet showed the ESI amount), and overtime is part of the
// earnings. The cash part is not on the slip.

const COMPANY = 'BLOOMFLEX PVT.LTD';
const ADDRESS = 'Sy.No:586 to 589 Part, Dundigal V, Gandimysamma M, Medchal DT, Hyderabad-500043';

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = (v) => inr(Math.round(num(v)), 0);

/** One pay slip as HTML — used for the preview on screen and for printing. */
export function slipHtml(l, month) {
  const d = l.days || {};
  const leave = Object.entries(d.leaveByCode || {}).filter(([k]) => k !== 'LOP').map(([k, n]) => `${k} ${n}`).join(', ');
  const draft = l.status !== 'Paid';
  const earn = [
    ['Basic Pay', l.basic, l.earnedBasic], ['H R A', l.hra, l.earnedHra], ['Conveyance', l.conveyance, l.earnedConveyance],
    ['Medical Allowance', l.medical, l.earnedMedical], ['Other Allowances', l.other, l.earnedOther], ['Special Allowance', l.special, l.earnedSpecial],
    ['Over Time' + (num(d.otHours) ? ` (${num(d.otHours)} h)` : ''), null, l.otAmount],
    ...(num(l.arrears) ? [['Arrears', null, l.arrears]] : []),
  ];
  const ded = [['Provident Fund', l.pf], ['ESI', l.esi], ['PT', l.pt], ['Canteen Expenses', l.canteen], ['Guest House', l.guestHouse],
    ['Salary Advance', l.advance], ['TDS', l.tds]];
  const n = Math.max(earn.length, ded.length);
  let body = '';
  for (let i = 0; i < n; i++) {
    const e = earn[i], x = ded[i];
    body += `<tr><td>${e ? esc(e[0]) : ''}</td><td class="r">${e && e[1] != null ? rs(e[1]) : ''}</td><td class="r">${e ? rs(e[2]) : ''}</td>`
      + `<td>${x ? esc(x[0]) : ''}</td><td class="r">${x ? rs(x[1]) : ''}</td></tr>`;
  }
  const kv = (k, v) => `<tr><th>${esc(k)}</th><td>:</td><td>${esc(v == null || v === '' ? '-' : v)}</td></tr>`;
  return `<div class="slip">
  ${draft ? '<div class="draft">DRAFT — not paid yet</div>' : ''}
  <div class="co">${COMPANY}</div>
  <div class="ad">${esc(ADDRESS)}</div>
  <div class="tt">SALARY PAY SLIP ${esc(monthLabel(month).toUpperCase().replace(' ', '-'))}</div>
  <div class="hd">
    <table class="kv">${kv('Employee Name', l.fullName)}${kv('Employee ID', l.empCode)}${kv('Designation', l.designation)}${kv('Department', l.department)}${kv('Date Of Joining', l.joiningDate ? fmtDate(l.joiningDate) : '')}${kv('Bank', [l.bankIfsc, l.bankBranch].filter(Boolean).join(' · '))}${kv('ESI NO', l.esiNo)}</table>
    <table class="kv">${kv('Total No.of Days', d.daysInMonth)}${kv("C.L/S.L/C-Off's", leave || num(d.paidLeave))}${kv('LOP', d.lop)}${kv('Payable Days', d.paidDays)}${kv('PF NO', l.pfMemberId)}${kv('A/c No', l.bankAccountNo)}${kv('UAN', l.uanNo)}${kv('Over Time (Hrs)', num(d.otHours))}</table>
  </div>
  <table class="pay">
    <thead><tr><th>Particulars</th><th class="r">Actuals (Rs)</th><th class="r">Earnings (Rs)</th><th>Particulars</th><th class="r">Deductions (Rs)</th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><th>Total (Rs)</th><th class="r">${rs(l.actualNet)}</th><th class="r">${rs(l.subtotal)}</th><th>Total Deductions (Rs)</th><th class="r">${rs(l.totalDeductions)}</th></tr></tfoot>
  </table>
  <div class="net"><span>Net Pay (Rs)</span><b>${rs(l.netSalary)}</b></div>
  <div class="words">${esc(amountInWords(Math.round(num(l.netSalary))))}</div>
  <div class="ft">${l.paidOn ? `Paid on ${esc(fmtDate(l.paidOn))}. ` : ''}This is a computer-generated pay slip and needs no signature.</div>
</div>`;
}

export const SLIP_CSS = `
.slip{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:760px;margin:0 auto;padding:18px 22px;border:1px solid #bbb;position:relative;background:#fff}
.slip .draft{position:absolute;right:16px;top:12px;color:#b45309;font-size:11px;font-weight:700;border:1px solid #f0c27a;background:#fff6e6;padding:2px 8px;border-radius:4px}
.slip .co{text-align:center;font-size:18px;font-weight:800;letter-spacing:.04em}
.slip .ad{text-align:center;font-size:11px;color:#333;margin-top:2px}
.slip .tt{text-align:center;font-size:13px;font-weight:700;margin:8px 0 10px;padding:4px 0;border-top:1px solid #999;border-bottom:1px solid #999}
.slip .hd{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:10px}
.slip table.kv{border-collapse:collapse;font-size:12px;width:100%}
.slip table.kv th{text-align:left;font-weight:600;padding:2px 4px;white-space:nowrap;width:46%}
.slip table.kv td{padding:2px 4px}
.slip table.pay{width:100%;border-collapse:collapse;font-size:12px}
.slip table.pay th,.slip table.pay td{border:1px solid #999;padding:4px 6px}
.slip table.pay thead th{background:#f0f0ee}
.slip table.pay tfoot th{background:#f7f7f5}
.slip .r{text-align:right}
.slip .net{display:flex;justify-content:flex-end;gap:24px;font-size:14px;margin-top:8px;padding:6px;border:1px solid #999;background:#f7f7f5}
.slip .words{text-align:right;font-size:11px;font-style:italic;margin-top:4px}
.slip .ft{font-size:10px;color:#555;margin-top:14px;text-align:center}
`;

/** Open the slips in a window of their own and print them, one to a page. */
export function printSlips(lines, month) {
  const win = window.open('', '_blank', 'width=900,height=900');
  if (!win) return false;
  const pages = lines.map((l) => slipHtml(l, month)).join('<div style="page-break-after:always;height:16px"></div>');
  win.document.write(`<!DOCTYPE html><html><head><title>Pay slips ${esc(monthLabel(month))}</title><style>${SLIP_CSS}
@page{size:A4 portrait;margin:12mm} body{margin:0;padding:12px;background:#fff} @media print{.slip{border:none}}</style></head><body>${pages}</body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 500);
  return true;
}

export function SlipModal({ line, month, onClose }) {
  return (
    <div style={ovlStyle} onClick={onClose}>
      <div style={{ ...sheetStyle, maxWidth: 860 }} role="dialog" aria-modal="true" aria-label="Pay slip" onClick={(e) => e.stopPropagation()}>
        <style>{SLIP_CSS}</style>
        <div className="fbar" style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{line.status === 'Paid' ? 'Pay slip' : 'Salary working (draft)'} — {line.fullName}</div>
          <span style={{ flex: 1 }} />
          {line.status === 'Paid' && <button className="btn btn-s" onClick={() => printSlips([line], month)}>🖨 Print</button>}
          <button className="btn btn-s" onClick={onClose}>Close</button>
        </div>
        {(line.warnings || []).length > 0 && line.status !== 'Paid' && <div className="al al-y">{line.warnings.join(' · ')}</div>}
        {/* the slip is built from the server's figures, every value escaped */}
        <div dangerouslySetInnerHTML={{ __html: slipHtml(line, month) }} />
      </div>
    </div>
  );
}

export default function SalarySlips() {
  const [month, setMonth] = useState(lastMonth());
  const [data, setData] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [view, setView] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    setLoading(true); setLoadErr('');
    hrApi.salaryRun(month).then((d) => { if (live) setData(d); }, (e) => { if (live) setLoadErr(err(e)); }).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [month]);
  const paid = useMemo(() => ((data && data.lines) || []).filter((l) => l.status === 'Paid'), [data]);
  const unpaid = ((data && data.lines) || []).length - paid.length;
  const shown = paid.filter((l) => !q.trim() || `${l.fullName} ${l.empCode} ${l.department || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const print = (ls) => { if (!printSlips(ls, month)) setMsg('The browser blocked the print window — allow pop-ups for this site.'); };

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Salary slips — {monthLabel(month)}</div>
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Slip month" />
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search slips" style={{ width: 160 }} />
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" disabled={!shown.length} onClick={() => print(shown)}>🖨 Print {shown.length || ''} slip{shown.length === 1 ? '' : 's'}</button>
      </div>
      {msg && <div className="al al-y">{msg}</div>}
      <Problem error={loadErr} />
      {unpaid > 0 && <div className="pg-sub" style={{ marginTop: 0 }}>{unpaid} salar{unpaid === 1 ? 'y is' : 'ies are'} not paid yet — a slip is made once the salary is paid under Salary processing.</div>}
      <div className="tw sy" style={{ maxHeight: 'calc(100vh - 330px)' }}>
        <table style={{ fontSize: 12 }}>
          <thead><tr>
            <th style={{ minWidth: 170 }}>Employee</th><th>Department</th><th style={{ textAlign: 'right' }}>Payable days</th>
            <th style={{ textAlign: 'right' }}>Earnings</th><th style={{ textAlign: 'right' }}>Deductions</th><th style={{ textAlign: 'right' }}>Net pay</th>
            <th>Paid on</th><th style={{ width: 150 }} />
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
              : shown.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No salaries paid for {monthLabel(month)} yet</td></tr>
                : shown.map((l) => (
                  <tr key={l.employeeId}>
                    <td style={{ fontWeight: 600 }}>{l.fullName}<div style={{ fontSize: 10, color: 'var(--i3)', fontWeight: 400 }}>{l.empCode}</div></td>
                    <td style={{ fontSize: 11 }}>{l.department || '-'}</td>
                    <td style={{ textAlign: 'right' }}>{(l.days || {}).paidDays}/{(l.days || {}).daysInMonth}</td>
                    <td style={{ textAlign: 'right' }}>₹{inr(Math.round(num(l.subtotal)))}</td>
                    <td style={{ textAlign: 'right' }}>₹{inr(Math.round(num(l.totalDeductions)))}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--g)' }}>₹{inr(Math.round(num(l.netSalary)))}</td>
                    <td style={{ fontSize: 11 }}>{fmtDate(l.paidOn)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn btn-s" style={{ height: 26 }} onClick={() => setView(l)} aria-label={`View ${l.fullName}'s slip`}>View</button>
                      <button className="btn btn-s" style={{ height: 26, marginLeft: 4 }} onClick={() => print([l])} aria-label={`Print ${l.fullName}'s slip`}>🖨 Print</button>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {view && <SlipModal line={view} month={month} onClose={() => setView(null)} />}
    </div>
  );
}
