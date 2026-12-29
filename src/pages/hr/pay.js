// HR salaries (client brief "HR-SALARIES", Dec 2026) — the pure pieces the screens share:
// the salary breakdown shown live on the employee form, the attendance grid's day totals
// (the same rules the server uses), and the bank / cash / salary Excel layouts.
// The money itself is always worked out on the server (PayCalc); these helpers only
// display, preview and lay out what the server returned.

import { num } from './ui.jsx';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-11" → "November 2026". */
export function monthLabel(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ''));
  if (!m) return String(ym || '');
  return `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
}

/** "2026-11" → "Nov-2026", the client's sheet naming. */
export function monthShort(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ''));
  if (!m) return String(ym || '');
  return `${MONTH_NAMES[Number(m[2]) - 1].slice(0, 3)}-${m[1]}`;
}

/** The month before today's, as YYYY-MM — salaries are processed after the month ends. */
export function lastMonth(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const round = (v) => Math.round(num(v));

/**
 * The workbook's split of a monthly gross (Excel ROUND(…, 0)):
 * basic 50% · HRA 40% of basic · conveyance 800 / 1,600 · medical 700 / 1,250 (split at
 * ₹21,000) · other = the rest. Shown on the employee form as the HR types the gross.
 */
export function salaryComponents(gross, special = 0) {
  const g = num(gross);
  const basic = round(g * 0.5);
  const hra = round(basic * 0.4);
  const low = g <= 21000;
  const conveyance = g > 0 ? (low ? 800 : 1600) : 0;
  const medical = g > 0 ? (low ? 700 : 1250) : 0;
  const other = g > 0 ? g - basic - hra - conveyance - medical : 0;
  return { basic, hra, conveyance, medical, other, actualNet: g + num(special), esiApplies: g > 0 && g <= 21000 };
}

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Every day from..to (ISO, both included). */
export function daysBetween(from, to) {
  const out = [];
  if (!from || !to) return out;
  const d = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  for (; d <= end; d.setDate(d.getDate() + 1)) out.push(isoDay(d));
  return out;
}

export const LEAVE_MARKS = ['CL', 'EL', 'CO', 'LOP'];

/**
 * The value a grid cell shows: an edit made on the screen wins over what the server
 * sent; a leave from the server reads as its code.
 */
export function cellValue(serverCell, edit) {
  if (edit) return { s: edit.s || null, canteen: !!edit.canteen, ot: edit.ot ?? null, leave: LEAVE_MARKS.includes(edit.s) ? edit.s : null, edited: true };
  if (!serverCell) return { s: null, canteen: false, ot: null, leave: null };
  if (serverCell.leave) return { s: serverCell.leave, canteen: !!serverCell.canteen, ot: null, leave: serverCell.leave, lop: !!serverCell.lop,
    leaveFrom: serverCell.leaveFrom, leaveTo: serverCell.leaveTo, leaveId: serverCell.leaveId };
  return { s: serverCell.s || null, canteen: !!serverCell.canteen, ot: serverCell.ot == null ? null : num(serverCell.ot), leave: null };
}

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
/** "2026-11-08" → "SUN". */
export const dowCode = (iso) => DOW[new Date(iso + 'T00:00:00').getDay()];
/** Whether a day is the weekly off of this grid row (its unit's, set under Pay settings; Sunday by default). */
export const isWeeklyOff = (row, iso) => ((row && row.weeklyOff) || ['SUN']).includes(dowCode(iso));

/**
 * Day totals of one grid row — the server's rules (HrSalaryService.dayTotals):
 * paid days = present + weekly offs / holidays not worked + paid leave; loss of pay = LOP
 * leave + absent + working days left unmarked. OT counts only on a day present; the
 * canteen on any day ticked (people living in the company accommodation eat there on
 * leave and off days too).
 */
export function rowTotals(row, days, edits = {}) {
  const t = { present: 0, offDaysWorked: 0, weeklyOff: 0, paidLeave: 0, lopLeave: 0, absent: 0, unmarked: 0, canteenDays: 0, otHours: 0, employedDays: 0 };
  const holiday = {};
  days.forEach((d) => { holiday[d.date] = !!d.holiday; });
  for (const d of daysBetween(row.from, row.to)) {
    t.employedDays++;
    const v = cellValue((row.cells || {})[d], edits[`${row.employeeId}|${d}`]);
    const off = isWeeklyOff(row, d) || !!holiday[d];
    if (v.canteen) t.canteenDays++;
    if (v.leave && !off) {
      if (v.leave === 'LOP' || v.lop) t.lopLeave++; else t.paidLeave++;
      continue;
    }
    if (v.s === 'P') {
      t.present++;
      if (off) t.offDaysWorked++;
      t.otHours += num(v.ot);
    } else if (off) t.weeklyOff++;
    else if (v.s === 'A') t.absent++;
    else t.unmarked++;
  }
  t.lop = t.lopLeave + t.absent + t.unmarked;
  t.paidDays = t.present + t.weeklyOff + t.paidLeave;
  t.otHours = Math.round(t.otHours * 10) / 10;
  return t;
}

const r2 = (v) => Math.round(num(v) * 100) / 100;

/**
 * The bank letter of the client's "Bank Sheet": date, place, the request to pay from
 * the company's account, the month, one row per employee (code, name, then the bank's
 * beneficiary name and account, the monthly gross, the amount paid), the totals, the signature.
 */
export function bankSheetRows(lines, { month, paidOn, debitAccount = '', place = 'Hyderabad' }) {
  const dd = String(paidOn || '').slice(0, 10).split('-');
  const date = dd.length === 3 ? `${dd[2]}-${dd[1]}-${dd[0]}` : '';
  const payable = lines.filter((l) => num(l.netSalary) > 0 && l.bankAccountNo);
  const rows = [
    ['Date:', date],
    ['Place:', place],
    ['Dear Sir,'],
    [`Request you to make the following payments from our CC account: ${debitAccount}`.trim()],
    [],
    ['Month:', monthShort(month)],
    ['S.NO', 'Employee Id', 'Employee Name', 'BENEFICIARY NAME', 'BENEFICIARY ACCOUNT NO', 'IFSC CODE', 'BRANCH', 'GROSS SALARY', 'AMOUNT', 'Description'],
  ];
  let total = 0, grossTotal = 0;
  payable.forEach((l, i) => {
    const amt = r2(l.netSalary);
    total += amt;
    grossTotal += r2(l.gross);
    rows.push([i + 1, l.empCode || '', l.fullName || '', l.bankAccountName || l.fullName || '', String(l.bankAccountNo || ''), l.bankIfsc || '', l.bankBranch || '',
      r2(l.gross), amt, `Salary ${monthShort(month)}`]);
  });
  rows.push(['TOTAL', '', '', '', '', '', '', r2(grossTotal), r2(total), '']);
  rows.push([], [], ['For Bloomflex Pvt Ltd'], [], [], ['Authorized Signatory']);
  return { rows, count: payable.length, total: r2(total), left: lines.length - payable.length };
}

/** The cash part of the month — a fixed monthly amount, not cut for unpaid days ("Hand Cash" sheet). */
export function cashSheetRows(lines, month) {
  const rows = [[`Hand cash — ${monthLabel(month)}`], [],
    ['S.NO', 'Employee Id', 'Name', 'Department', 'Cash part (month)', 'Days in month', 'Paid days', 'Cash for the month', 'Salary status']];
  let total = 0;
  lines.filter((l) => num(l.cash) > 0).forEach((l, i) => {
    total += num(l.cash);
    rows.push([i + 1, l.empCode || '', l.fullName || '', l.department || '', r2(l.cashPart), (l.days || {}).daysInMonth ?? '', (l.days || {}).paidDays ?? '', r2(l.cash), l.status]);
  });
  rows.push(['TOTAL', '', '', '', '', '', '', r2(total), '']);
  return rows;
}

/** Column → line key, in the order of the client's monthly sheet. */
export const SALARY_SHEET_COLUMNS = [
  ['Employee ID', 'empCode'], ['Name of the employee', 'fullName'], ['Duty hrs', 'dutyHours'], ['DOJ', 'joiningDate'],
  ['Designation', 'designation'], ['Department', 'department'], ['Gross salary', 'gross'], ['Actual basic', 'basic'], ['Actual HRA', 'hra'],
  ['Actual conveyance', 'conveyance'], ['Actual medical allowance', 'medical'], ['Actual other allowance', 'other'],
  ['Special allowance', 'special'], ['Sub total', 'actualNet'], ['No. of days paid', (l) => (l.days || {}).paidDays],
  ['Canteen days', (l) => (l.days || {}).canteenDays], ['OT (hrs)', (l) => (l.days || {}).otHours],
  ['Earned basic', 'earnedBasic'], ['Earned HRA', 'earnedHra'], ['Earned conveyance', 'earnedConveyance'], ['Earned medical allowance', 'earnedMedical'],
  ['Earned other allowance', 'earnedOther'], ['Arrears', 'arrears'], ['Earned gross salary', 'earnedGross'], ['Special allowance (earned)', 'earnedSpecial'],
  ['OT amount', 'otAmount'], ['Sub total (earned)', 'subtotal'], ['PT', 'pt'], ['EPF', 'pf'], ['ESI', 'esi'], ['TDS', 'tds'],
  ['Canteen deductions', 'canteen'], ['Guest house', 'guestHouse'], ['Salary advance', 'advance'], ['Total deductions', 'totalDeductions'],
  ['Net salary', 'netSalary'], ['Cash', 'cash'], ['ESI no', 'esiNo'], ['UAN no', 'uanNo'], ['Member ID', 'pfMemberId'],
  ['IFSC code', 'bankIfsc'], ['A/c no', 'bankAccountNo'], ['Unit', 'workLocation'], ['Status', 'status'], ['Paid on', 'paidOn'],
];

export function salarySheetRows(lines, month) {
  const head = SALARY_SHEET_COLUMNS.map(([h]) => h);
  const body = lines.map((l) => SALARY_SHEET_COLUMNS.map(([, k]) => {
    const v = typeof k === 'function' ? k(l) : l[k];
    return v == null ? '' : v;
  }));
  return [[`Payroll for the month of ${monthLabel(month)}`], [], head, ...body];
}

/** Birthdays and work anniversaries in the next {@code days} days (today included). */
export function upcomingNudges(employees, days = 7, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = [];
  for (const e of employees || []) {
    for (const [kind, iso] of [['birthday', e.dob], ['anniversary', e.joiningDate]]) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
      if (!m) continue;
      let next = new Date(start.getFullYear(), Number(m[2]) - 1, Number(m[3]));
      if (next < start) next = new Date(start.getFullYear() + 1, Number(m[2]) - 1, Number(m[3]));
      const inDays = Math.round((next - start) / 86400000);
      if (inDays > days) continue;
      const years = next.getFullYear() - Number(m[1]);
      if (kind === 'anniversary' && years < 1) continue;
      out.push({ kind, employeeId: e.id, fullName: e.fullName, date: isoDay(next), inDays, years });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || String(a.fullName).localeCompare(String(b.fullName)));
}
