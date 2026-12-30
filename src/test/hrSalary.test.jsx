import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './harness.jsx';
import HR from '../pages/HR.jsx';
import { bankSheetRows, cellValue, lastMonth, monthLabel, monthShort, rowTotals, upcomingNudges } from '../pages/hr/pay.js';
import { slipHtml } from '../pages/hr/SalarySlips.jsx';
import { workingDays } from '../pages/hr/LeaveDetails.jsx';
import { compOffSheetHtml } from '../pages/hr/CompOffs.jsx';

// HR-SALARIES (Dec 2026): the attendance grid, the salary run with its bank letter, the
// pay slips, the statutory dues, leave additions and pay settings. The money is the
// server's (PayCalc, checked against the client's November workbook in PayCalcTest);
// these tests check what the screens do with it.

const MONTH = lastMonth();
const [Y, M] = MONTH.split('-').map(Number);
const DAYS_IN = new Date(Y, M, 0).getDate();
const iso = (d) => `${MONTH}-${String(d).padStart(2, '0')}`;
const days = Array.from({ length: DAYS_IN }, (_, i) => {
  const d = new Date(Y, M - 1, i + 1);
  return { date: iso(i + 1), day: i + 1, dow: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()], sunday: d.getDay() === 0, holiday: null };
});
const firstWorkday = days.find((d) => !d.sunday).date;
const secondWorkday = days.filter((d) => !d.sunday)[1].date;

const line = (over = {}) => ({
  employeeId: 1, empCode: 'E-001', fullName: 'Asha Rao', department: 'Production', designation: 'Supervisor', workLocation: 'Unit 1',
  joiningDate: '2024-04-01', dutyHours: 8, bankAccountName: 'Asha R Rao', bankAccountNo: '1234567890', bankIfsc: 'HDFC0001', bankBranch: 'Kukatpally',
  uanNo: '101234567890', esiNo: 'ESI-778', pfMemberId: 'AP/HYD/1/1',
  status: 'Unpaid', canPay: true, warnings: [],
  days: { daysInMonth: DAYS_IN, present: 24, weeklyOff: 4, paidLeave: 1, leaveByCode: { CL: 1 }, lop: 1, paidDays: DAYS_IN - 1, canteenDays: 20, otHours: 10, unmarked: 0 },
  gross: 18000, basic: 9000, hra: 3600, conveyance: 800, medical: 700, other: 3900, special: 2000, actualNet: 20000,
  earnedBasic: 8700, earnedHra: 3480, earnedConveyance: 773, earnedMedical: 677, earnedOther: 3770, arrears: 0, earnedGross: 17400, earnedSpecial: 1933,
  otRate: 83.33, otAmount: 833, subtotal: 20166, pt: 200, pf: 1044, esi: 131, tds: 0, canteen: 900, guestHouse: 700, advance: 1000,
  totalDeductions: 3975, netSalary: 16191, cashPart: 3000, cash: 2900,
  advanceOwed: 5000, advanceSuggested: 1000, advanceOverride: null, tdsDefault: 0, tdsOverride: null, arrearsInput: null,
  ...over,
});

const fixture = () => ({
  employees: [
    { id: 1, empCode: 'E-001', fullName: 'Asha Rao', department: 'Production', status: 'Active', clAvailable: 3, elAvailable: 4, coAvailable: 0, coCredited: 0,
      dob: null, joiningDate: '2024-04-01', salary: { gross: 18000 } },
    { id: 3, empCode: 'E-003', fullName: 'Dev Manager', department: 'QC', status: 'Active', clAvailable: 5, elAvailable: 5, coAvailable: 1, coCredited: 1, salary: { gross: 75000 } },
  ],
  departments: [], designations: [], leaveTypes: [], leaveRequests: [],
  attendance: {
    month: MONTH, days,
    employees: [
      { employeeId: 1, empCode: 'E-001', fullName: 'Asha Rao', department: 'Production', workLocation: 'Unit 1', dutyHours: 8, from: iso(1), to: iso(DAYS_IN), locked: false,
        cells: { [firstWorkday]: { s: 'P', canteen: true, ot: 2 } } },
      { employeeId: 3, empCode: 'E-003', fullName: 'Dev Manager', department: 'QC', workLocation: 'Unit 2', dutyHours: 12, from: iso(1), to: iso(DAYS_IN), locked: true,
        cells: { [firstWorkday]: { leave: 'EL', leaveFrom: firstWorkday, leaveTo: secondWorkday }, [secondWorkday]: { leave: 'EL', leaveFrom: firstWorkday, leaveTo: secondWorkday } } },
    ],
  },
  salaryRun: {
    month: MONTH, label: MONTH, daysInMonth: DAYS_IN, future: false,
    lines: [
      line(),
      line({ employeeId: 3, empCode: 'E-003', fullName: 'Dev Manager', bankAccountNo: null, netSalary: 60000, status: 'Paid', paidOn: `${MONTH}-28`, canPay: false }),
      line({ employeeId: 4, empCode: 'E-004', fullName: 'Ravi Kumar', gross: 0, canPay: false, warnings: ['No gross salary on Employee details'] }),
    ],
    totals: { employees: 3, paid: 1, netSalary: 92382, cash: 8700, pf: 3132, esi: 393, pt: 600 },
  },
  paySettings: { locations: [{ location: 'Unit 1', guestHouseRent: 700, mealCost: 90, employeeSharePct: 50, saved: true }, { location: 'Unit 2', guestHouseRent: 700, mealCost: 90, employeeSharePct: 50, saved: false }], holidays: [] },
  statutory: {
    year: Y, pfDue: 3132, esiDue: 393, ptDue: 600,
    months: [{ month: MONTH, label: MONTH, paidSalaries: 1,
      pf: { employees: 1, employee: 1044, employer: 1131, total: 2175, payment: null, due: 2175 },
      esi: { employees: 1, employee: 131, employer: 566, total: 697, payment: null, due: 697 },
      // PT was paid before a late salary: ₹200 more is owed on top
      pt: { employees: 2, total: 400, due: 200, payment: { id: 9, kind: 'PT', amount: 200, paidOn: `${MONTH}-10`, reference: 'PT-1', payments: [{ id: 9, amount: 200, paidOn: `${MONTH}-10`, reference: 'PT-1' }] } } }],
  },
  leaveCredits: [],
});

const openTab = async (label, opts = {}) => {
  const r = renderApp(<HR />, { role: 'hr', hr: fixture(), ...opts });
  await waitFor(() => expect(screen.getByText('Human Resources')).toBeInTheDocument());
  const strip = document.querySelector('.step-bar');
  const hit = [...strip.querySelectorAll('.step-tab')].find((el) => new RegExp(label).test(el.textContent));
  if (!hit) throw new Error('No HR tab ' + label);
  await userEvent.click(hit);
  return r;
};

let exported;
beforeEach(() => {
  exported = [];
  window.XLSX = {
    utils: { aoa_to_sheet: (rows) => ({ rows }), book_new: () => ({ sheets: [] }), book_append_sheet: (wb, ws, name) => { wb.ws = ws; wb.sheets.push({ name, rows: ws.rows }); }, sheet_to_json: () => [] },
    writeFile: (wb, name) => exported.push({ rows: wb.ws.rows, sheets: wb.sheets, name }),
    read: () => ({ SheetNames: ['s'], Sheets: { s: {} } }),
  };
});
afterEach(() => vi.restoreAllMocks());

describe('HR salaries — the pure pieces', () => {
  it('counts a grid row as the server does: paid days, loss of pay, OT only when present, canteen on any day', () => {
    const d = [
      { date: '2026-11-01', sunday: true }, { date: '2026-11-02' }, { date: '2026-11-03' }, { date: '2026-11-04' }, { date: '2026-11-05', holiday: 'Diwali' }, { date: '2026-11-06' },
    ];
    const row = { employeeId: 9, from: '2026-11-01', to: '2026-11-06', cells: {
      '2026-11-02': { s: 'P', canteen: true, ot: 2 }, '2026-11-03': { s: 'A', canteen: true }, '2026-11-04': { leave: 'CL', leaveFrom: '2026-11-04', leaveTo: '2026-11-04', canteen: true },
    } };
    // an edit on the screen wins: the 6th marked present with no canteen
    const t = rowTotals(row, d, { '9|2026-11-06': { s: 'P', canteen: false, ot: 1.5 } });
    // the absent 3rd and the CL on the 4th ate in the canteen too (company accommodation)
    expect(t).toMatchObject({ present: 2, weeklyOff: 2, paidLeave: 1, absent: 1, unmarked: 0, lop: 1, paidDays: 5, canteenDays: 3, otHours: 3.5 });
    expect(rowTotals(row, d).unmarked).toBe(1);   // the 6th, unmarked, is loss of pay until marked
    expect(cellValue({ leave: 'LOP', lop: true }, null)).toMatchObject({ s: 'LOP', leave: 'LOP', lop: true });

    // a unit whose weekly off is Saturday: the Sunday 1st is a working day, the Saturday 7th is off
    const sat = { employeeId: 9, from: '2026-11-01', to: '2026-11-07', weeklyOff: ['SAT'], cells: {} };
    const d2 = [...d, { date: '2026-11-07' }].map((x) => ({ ...x, sunday: false }));
    expect(rowTotals(sat, d2)).toMatchObject({ weeklyOff: 2, unmarked: 5 });   // the Saturday + the Diwali holiday off
  });

  it('counts leave days without the weekly off and the holidays', () => {
    expect(workingDays('2026-11-02', '2026-11-08')).toBe(6);                                   // Mon–Sun, the Sunday not counted
    expect(workingDays('2026-11-02', '2026-11-08', ['SAT', 'SUN'])).toBe(5);
    expect(workingDays('2026-11-02', '2026-11-08', ['SUN'], ['2026-11-04'])).toBe(5);
    expect(workingDays('2026-11-08', '2026-11-08')).toBe(0);
  });

  it('prints the comp offs with the employee, the reporting manager, the department, the designation and every remark', () => {
    const html = compOffSheetHtml({
      employee: { fullName: 'Asha <Rao>', empCode: 'E-001', department: 'Production', designation: 'Supervisor', reportingManager: 'Dev Manager' },
      given: [{ id: 1, workedOn: '2026-11-08', days: 1, note: 'Sunday dispatch for Kova Agro', creditDate: '2026-11-09', createdBy: 'hradmin' }],
      taken: [{ id: 2, fromDate: '2026-11-13', toDate: '2026-11-13', days: 1, reason: 'Family function' }],
      credited: 1, takenDays: 1, available: 0,
    });
    expect(html).toContain('Asha &lt;Rao&gt;');
    expect(html).toMatch(/Reporting manager<\/th><td>Dev Manager/);
    expect(html).toMatch(/Department<\/th><td>Production/);
    expect(html).toMatch(/Designation<\/th><td>Supervisor/);
    expect(html).toContain('Sunday dispatch for Kova Agro');
    expect(html).toContain('Family function');
    expect(html).toContain('Comp offs given — 1 day');
  });

  it('lays out the bank letter as the client\'s Bank Sheet, leaving out anyone without an account', () => {
    const b = bankSheetRows([line(), line({ employeeId: 2, empCode: 'E-002', fullName: 'No Bank', bankAccountNo: null })], { month: '2026-11', paidOn: '2026-12-01', debitAccount: '50200012345678' });
    expect(b.rows[0]).toEqual(['Date:', '01-12-2026']);
    expect(b.rows[1]).toEqual(['Place:', 'Hyderabad']);
    expect(b.rows[3][0]).toBe('Request you to make the following payments from our CC account: 50200012345678');
    expect(b.rows[5]).toEqual(['Month:', 'Nov-2026']);
    expect(b.rows[6]).toEqual(['S.NO', 'Employee Id', 'Employee Name', 'BENEFICIARY NAME', 'BENEFICIARY ACCOUNT NO', 'IFSC CODE', 'BRANCH', 'GROSS SALARY', 'AMOUNT', 'Description']);
    // the employee's own name after the code; the bank's beneficiary (account holder) name next; the monthly gross before the amount paid
    expect(b.rows[7]).toEqual([1, 'E-001', 'Asha Rao', 'Asha R Rao', '1234567890', 'HDFC0001', 'Kukatpally', 18000, 16191, 'Salary Nov-2026']);
    expect(b.rows[8]).toEqual(['TOTAL', '', '', '', '', '', '', 18000, 16191, '']);
    expect(b.rows.flat()).toContain('Authorized Signatory');
    expect(b).toMatchObject({ count: 1, total: 16191, left: 1 });
  });

  it('nudges a birthday or work anniversary in the next 7 days', () => {
    const now = new Date(2026, 11, 24);
    const n = upcomingNudges([
      { id: 1, fullName: 'A', dob: '1990-12-26', joiningDate: '2026-01-01' },
      { id: 2, fullName: 'B', dob: '1985-03-01', joiningDate: '2021-12-24' },
      { id: 3, fullName: 'C', dob: '1992-01-15', joiningDate: '2026-12-20' },   // joined this month: no anniversary yet; birthday far off
    ], 7, now);
    expect(n.map((x) => [x.fullName, x.kind, x.inDays])).toEqual([['B', 'anniversary', 0], ['A', 'birthday', 2]]);
    expect(n[0].years).toBe(5);
  });

  it('fixes the three mistakes of the Excel slip: UAN shows the UAN, TDS shows the TDS, OT is an earning', () => {
    const html = slipHtml(line({ status: 'Paid', paidOn: '2026-12-01', tds: 250 }), '2026-11');
    expect(html).toMatch(/UAN<\/th><td>:<\/td><td>101234567890/);
    expect(html).toMatch(/ESI NO<\/th><td>:<\/td><td>ESI-778/);
    expect(html).toMatch(/<td>TDS<\/td><td class="r">250<\/td>/);
    expect(html).toMatch(/Over Time \(10 h\)<\/td><td class="r"><\/td><td class="r">833/);
    expect(html).toContain('SALARY PAY SLIP NOVEMBER-2026');
    expect(html).not.toContain('DRAFT');
    expect(slipHtml(line(), '2026-11')).toContain('DRAFT');
  });
});

describe('HR salaries — Attendance grid', () => {
  it('marks a day present with canteen and OT, shows the month totals, and saves only the changes', async () => {
    const { saved } = await openTab('Attendance');
    await waitFor(() => expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0));
    // one day marked so far → every other working day is unmarked
    const workdays = days.filter((d) => !d.sunday).length;
    const asha = screen.getAllByText('Asha Rao')[0].closest('tr');
    expect(within(asha).getAllByText(String(workdays - 1)).length).toBeGreaterThan(0);   // unmarked column
    await userEvent.click(within(asha).getByLabelText(`Asha Rao ${secondWorkday} not marked`));
    await userEvent.click(screen.getByRole('button', { name: 'Present' }));
    await userEvent.click(screen.getByLabelText('Canteen'));
    fireEvent.change(screen.getByLabelText('OT hours'), { target: { value: '3' } });
    expect(screen.getByRole('button', { name: /Save \(1\)/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Save \(1\)/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'attendance' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'attendance').body).toEqual({
      month: MONTH, changes: [{ employeeId: 1, date: secondWorkday, status: 'P', canteen: true, otHours: 3 }],
    });
    await waitFor(() => expect(screen.getByText(/Saved 1 day/)).toBeInTheDocument());
  });

  it('marks every unmarked working day present in one go, but never a paid (locked) row', async () => {
    const { saved } = await openTab('Attendance');
    await waitFor(() => expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0));
    await userEvent.click(screen.getByRole('button', { name: /Mark unmarked working days present/ }));
    const workdays = days.filter((d) => !d.sunday).length;
    expect(screen.getByText(new RegExp(`${workdays - 1} working days marked present`))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`Save \\(${workdays - 1}\\)`) }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'attendance')).toBe(true));
    const changes = saved.find((x) => x.hrPath === 'attendance').body.changes;
    expect(changes.every((c) => c.employeeId === 1 && c.status === 'P')).toBe(true);
  });

  it('reopens a paid month for editing in one go (a trial payroll run), after a warning', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { saved } = await openTab('Attendance');
    const note = await screen.findByRole('note', { name: 'Paid month' });
    expect(note).toHaveTextContent(`The ${monthLabel(MONTH)} salary is marked paid for 1 of 2 employees, so their attendance is locked`);
    await userEvent.click(within(note).getByRole('button', { name: `🔓 Reopen ${monthLabel(MONTH)} for editing` }));
    expect(ask.mock.calls[0][0]).toMatch(/Take back the .* salary payments of 1 employee\?/);
    await waitFor(() => expect(saved.some((x) => x.hrPath === `salary-run/${MONTH}/undo` && x.method === 'POST')).toBe(true));
    await waitFor(() => expect(screen.getByText(/is open for editing again — 1 payment taken back/)).toBeInTheDocument());
    expect(screen.queryByRole('note', { name: 'Paid month' })).toBeNull();
    expect(screen.getAllByText(/Dev Manager/)[0].textContent).not.toMatch(/🔒/);
  });

  it('takes back one person\'s payment from their locked row, and does nothing when the warning is cancelled', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { saved } = await openTab('Attendance');
    await waitFor(() => expect(screen.getAllByText(/Dev Manager/).length).toBeGreaterThan(0));
    const dev = screen.getAllByText(/Dev Manager/)[0].closest('tr');
    const cells = dev.querySelectorAll('td.c');
    await userEvent.click(cells[cells.length - 1]);                       // a day with no booked leave
    expect(screen.getByText(/Salary for .* is paid, so this attendance is locked/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Undo Dev Manager's payment"));
    expect(saved.some((x) => /\/undo$/.test(x.hrPath || ''))).toBe(false);
    ask.mockReturnValue(true);
    await userEvent.click(screen.getByLabelText("Undo Dev Manager's payment"));
    await waitFor(() => expect(saved.some((x) => x.hrPath === `salary-run/${MONTH}/lines/3/undo`)).toBe(true));
    await waitFor(() => expect(screen.getByText(/Dev Manager's attendance is open again/)).toBeInTheDocument());
  });

  it('sends a booked multi-day leave to Leave details instead of changing it on the grid', async () => {
    await openTab('Attendance');
    await waitFor(() => expect(screen.getAllByText(/Dev Manager/).length).toBeGreaterThan(0));
    const dev = screen.getAllByText(/Dev Manager/)[0].closest('tr');
    await userEvent.click(within(dev).getByLabelText(`Dev Manager ${firstWorkday} EL`));
    expect(screen.getByText(/EL booked .* change the leave on Leave details/)).toBeInTheDocument();
  });

  it('ticks the canteen on an absent day — people living in the company accommodation eat there too', async () => {
    const { saved } = await openTab('Attendance');
    await waitFor(() => expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0));
    const asha = screen.getAllByText('Asha Rao')[0].closest('tr');
    await userEvent.click(within(asha).getByLabelText(`Asha Rao ${secondWorkday} not marked`));
    await userEvent.click(screen.getByRole('button', { name: 'Absent' }));
    expect(screen.getByLabelText('Canteen')).not.toBeDisabled();
    expect(screen.getByLabelText('OT hours')).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Canteen'));
    await userEvent.click(screen.getByRole('button', { name: /Save \(1\)/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'attendance' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'attendance').body.changes).toEqual([{ employeeId: 1, date: secondWorkday, status: 'A', canteen: true, otHours: null }]);
  });

  it('gives a comp off with remarks for a weekly off worked, and opens the weekly offs and holidays', async () => {
    const sunday = days.find((d) => d.sunday).date;
    const f = fixture();
    f.attendance.employees[0].cells[sunday] = { s: 'P', canteen: false, ot: null };
    const { saved } = (renderApp(<HR />, { role: 'hr', hr: f }));
    await waitFor(() => expect(screen.getByText('Human Resources')).toBeInTheDocument());
    await userEvent.click([...document.querySelectorAll('.step-bar .step-tab')].find((el) => /Attendance/.test(el.textContent)));
    await waitFor(() => expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0));
    const asha = screen.getAllByText('Asha Rao')[0].closest('tr');
    await userEvent.click(within(asha).getByLabelText(`Asha Rao ${sunday} P`));
    expect(screen.getByRole('button', { name: 'Casual leave' })).toBeDisabled();   // no leave on the weekly off
    await userEvent.click(screen.getByRole('button', { name: /Worked on the weekly off — ＋ Give comp off/ }));
    const dlg = screen.getByRole('dialog', { name: 'Give a comp off' });
    expect(within(dlg).getByLabelText('Day worked *')).toHaveValue(sunday.split('-').reverse().join('/'));   // DD/MM/YYYY
    await userEvent.click(within(dlg).getByRole('button', { name: /Give comp off/ }));
    expect(within(dlg).getByText(/Give the remarks/)).toBeInTheDocument();
    fireEvent.change(within(dlg).getByLabelText('Remarks *'), { target: { value: 'Sunday dispatch' } });
    await userEvent.click(within(dlg).getByRole('button', { name: /Give comp off/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'leave-credits' && x.method === 'POST')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'leave-credits').body).toEqual({ employeeId: 1, code: 'CO', days: 1, workedOn: sunday, note: 'Sunday dispatch' });

    await userEvent.click(screen.getByRole('button', { name: /Weekly offs & holidays/ }));
    const set = screen.getByRole('dialog', { name: 'Weekly offs and holidays' });
    await userEvent.click(within(set).getByRole('button', { name: 'Saturday off — Unit 1' }));
    await userEvent.click(within(set).getAllByRole('button', { name: /Save/ })[0]);
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'pay-settings' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'pay-settings').body).toMatchObject({ location: 'Unit 1', weeklyOff: ['SUN', 'SAT'] });
  });
});

describe('HR salaries — Salary processing', () => {
  it('shows the month\'s lines, pays the ticked ones and downloads the bank letter', async () => {
    const { saved } = await openTab('Salary processing');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    expect(screen.getByLabelText('Salary month')).toHaveValue(MONTH);   // opens on last month
    // Ravi has no gross: he cannot be ticked, and says why
    expect(screen.getByLabelText('Tick Ravi Kumar to pay')).toBeDisabled();
    expect(screen.getByText(/No gross salary on Employee details/)).toBeInTheDocument();
    // Dev is paid already: frozen, with an Undo
    expect(screen.getByLabelText('Tick Dev Manager to pay')).toBeDisabled();
    expect(screen.getByLabelText("Undo Dev Manager's payment")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText('Tick every line that can be paid'));
    expect(screen.getByLabelText('Tick Asha Rao to pay')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: /Pay 1 ticked/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Pay salaries' });
    fireEvent.change(within(dlg).getByLabelText('Paid on'), { target: { value: `${MONTH}-30` } });
    fireEvent.change(within(dlg).getByLabelText('Pay from our CC account (for the letter)'), { target: { value: '50200012345678' } });
    await userEvent.click(within(dlg).getByRole('button', { name: /Pay and download the bank letter/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === `salary-run/${MONTH}/pay`)).toBe(true));
    expect(saved.find((x) => x.hrPath === `salary-run/${MONTH}/pay`).body).toEqual({ employeeIds: [1], paidOn: `${MONTH}-30` });
    await waitFor(() => expect(exported.length).toBe(1));
    expect(exported[0].name).toBe(`Bank_Sheet_${monthShort(MONTH)}_${MONTH}-30.xlsx`);
    expect(exported[0].rows.find((r) => r[1] === 'E-001')).toEqual([1, 'E-001', 'Asha Rao', 'Asha R Rao', '1234567890', 'HDFC0001', 'Kukatpally', 18000, 16191, `Salary ${monthShort(MONTH)}`]);
    expect(localStorage.getItem('blm_bank_debit_account')).toBe('50200012345678');
    await waitFor(() => expect(screen.getByText(/1 salary paid/)).toBeInTheDocument());
  });

  it('takes back every payment of the month with ↩ Undo all payments', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { saved } = await openTab('Salary processing');
    await waitFor(() => expect(screen.getByText('Dev Manager')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /Undo all payments/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === `salary-run/${MONTH}/undo`)).toBe(true));
    await waitFor(() => expect(screen.getByText(/1 salary of .* unpaid again — the attendance can be changed/)).toBeInTheDocument());
    expect(screen.getByLabelText('Tick Dev Manager to pay')).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Undo all payments/ })).toBeDisabled();
  });

  it('lets HR change the advance deduction on an unpaid line (or remove it with 0)', async () => {
    const { saved } = await openTab('Salary processing');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    const adv = screen.getByLabelText('advance for Asha Rao');
    expect(adv).toHaveAttribute('placeholder', '1000');   // the instalment suggested
    fireEvent.change(adv, { target: { value: '0' } });
    fireEvent.blur(adv);
    await waitFor(() => expect(saved.some((x) => x.hrPath === `salary-run/${MONTH}/lines/1`)).toBe(true));
    expect(saved.find((x) => x.hrPath === `salary-run/${MONTH}/lines/1`).body).toEqual({ advance: 0 });
  });

  it('downloads the salary sheet and the cash sheet', async () => {
    await openTab('Salary processing');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /Cash sheet/ }));
    await waitFor(() => expect(exported.length).toBe(1));
    expect(exported[0].name).toBe(`Hand_Cash_${monthShort(MONTH)}.xlsx`);
    expect(exported[0].rows[2]).toEqual(['S.NO', 'Employee Id', 'Name', 'Department', 'Cash part (month)', 'Days in month', 'Paid days', 'Cash for the month', 'Salary status']);
    await userEvent.click(screen.getByRole('button', { name: /Salary sheet/ }));
    await waitFor(() => expect(exported.length).toBe(2));
    expect(exported[1].rows[2]).toContain('Earned gross salary');
  });

  it('shows the full working of a line as a draft slip', async () => {
    await openTab('Salary processing');
    await userEvent.click(await screen.findByRole('button', { name: 'Asha Rao' }));
    const dlg = await screen.findByRole('dialog', { name: 'Pay slip' });
    expect(within(dlg).getByText('DRAFT — not paid yet')).toBeInTheDocument();
    expect(within(dlg).getByText('16,191')).toBeInTheDocument();
  });
});

describe('HR salaries — slips, statutory, leave additions, settings', () => {
  it('lists the paid salaries as slips to view and print', async () => {
    await openTab('Salary slips');
    await waitFor(() => expect(screen.getByText('Dev Manager')).toBeInTheDocument());
    expect(screen.queryByText('Asha Rao')).toBeNull();   // not paid yet → no slip
    expect(screen.getByText(/2 salaries are not paid yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("View Dev Manager's slip"));
    const dlg = await screen.findByRole('dialog', { name: 'Pay slip' });
    expect(within(dlg).getByText('BLOOMFLEX PVT.LTD')).toBeInTheDocument();
  });

  it('marks a month\'s PF paid with the challan reference', async () => {
    const { saved } = await openTab('Statutory');
    await waitFor(() => expect(screen.getAllByText('Mark paid').length).toBe(2));
    expect(screen.getByRole('button', { name: 'Pay the rest ₹200' })).toBeInTheDocument();   // a late salary raised the PT owed
    expect(screen.getByText(/Paid .* PT-1/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByText('Mark paid')[0]);
    const dlg = await screen.findByRole('dialog', { name: 'Mark paid' });
    fireEvent.change(within(dlg).getByLabelText('Challan / ECR reference'), { target: { value: 'ECR-11' } });
    await userEvent.click(within(dlg).getByRole('button', { name: /Mark paid/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'statutory-payments')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'statutory-payments').body).toMatchObject({ payMonth: MONTH, kind: 'PF', amount: 2175, reference: 'ECR-11' });
    await waitFor(() => expect(screen.getByText(/Paid .* ECR-11/)).toBeInTheDocument());
  });

  it('adds a comp off only with the day worked', async () => {
    const { saved } = await openTab('Leave details');
    const card = (await screen.findByText(/Leave additions/)).closest('.card');
    await userEvent.selectOptions(within(card).getByLabelText('Employee'), '1');
    await userEvent.click(within(card).getByLabelText('Comp off'));
    fireEvent.change(within(card).getByLabelText('Days'), { target: { value: '1' } });
    await userEvent.click(within(card).getByRole('button', { name: /Add$/ }));
    expect(within(card).getByText('Give the day worked for the comp off.')).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText('Day worked (weekly off / holiday)'), { target: { value: '2026-12-20' } });
    await userEvent.click(within(card).getByRole('button', { name: /Add$/ }));
    expect(within(card).getByText(/Give the remarks for the comp off/)).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText('Leave addition note'), { target: { value: 'Sunday stock count' } });
    await userEvent.click(within(card).getByRole('button', { name: /Add$/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'leave-credits' && x.method === 'POST')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'leave-credits').body).toMatchObject({ employeeId: 1, code: 'CO', days: 1, workedOn: '2026-12-20', note: 'Sunday stock count' });
  });

  it('opens the comp offs with HR\'s remarks from the number on Leave details', async () => {
    const f = fixture();
    f.employees[1] = { ...f.employees[1], designation: 'QC Manager', reportingManager: 'Mona Head' };
    f.leaveCredits = [{ id: 7, employeeId: 3, code: 'CO', days: 1, workedOn: '2026-11-08', note: 'Came in for the audit', creditDate: '2026-11-09', createdBy: 'hradmin' }];
    renderApp(<HR />, { role: 'hr', hr: f });
    await waitFor(() => expect(screen.getByText('Human Resources')).toBeInTheDocument());
    await userEvent.click([...document.querySelectorAll('.step-bar .step-tab')].find((el) => /Leave details/.test(el.textContent)));
    await userEvent.click(await screen.findByRole('button', { name: /Comp offs of Dev Manager: 1/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Comp offs' });
    await waitFor(() => expect(within(dlg).getByText('Came in for the audit')).toBeInTheDocument());
    expect(within(dlg).getByText('Mona Head')).toBeInTheDocument();
    expect(within(dlg).getByText('QC Manager')).toBeInTheDocument();
    const open = vi.spyOn(window, 'open').mockReturnValue({ document: { write: vi.fn(), close: vi.fn() }, print: vi.fn() });
    await userEvent.click(within(dlg).getByRole('button', { name: /Print/ }));
    expect(open).toHaveBeenCalled();
  });

  it('saves the guest-house rent and canteen split per unit', async () => {
    const { saved } = await openTab('Salary processing');
    await userEvent.click(screen.getByRole('button', { name: 'Pay settings' }));
    const rent = await screen.findByLabelText('Guest-house rent Unit 2');
    fireEvent.change(rent, { target: { value: '800' } });
    fireEvent.change(screen.getByLabelText('Employee share Unit 2'), { target: { value: '40' } });
    const row = rent.closest('tr');
    expect(within(row).getByText('₹36')).toBeInTheDocument();   // 40% of a ₹90 meal
    await userEvent.click(within(row).getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'pay-settings' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'pay-settings').body).toEqual({ location: 'Unit 2', guestHouseRent: 800, mealCost: 90, employeeSharePct: 40, weeklyOff: ['SUN'] });
  });

  it('shows the employee scores on the HR Dashboard to the Super Admin only', async () => {
    renderApp(<HR />, { role: 'superadmin', hr: fixture(), tasks: { adminEmployees: [] } });
    await waitFor(() => expect(screen.getByText('🎯 Employee scores')).toBeInTheDocument());
    renderApp(<HR />, { role: 'hr', hr: fixture() });
    await waitFor(() => expect(screen.getAllByText('Human Resources').length).toBe(2));
    expect(screen.getAllByText('🎯 Employee scores').length).toBe(1);
  });
});
