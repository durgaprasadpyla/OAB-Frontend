import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './harness.jsx';
import HR, { experienceText } from '../pages/HR.jsx';
import { salaryComponents } from '../pages/hr/pay.js';
import { landingPath, canAccess, navTabs, ROLE_LABEL } from '../lib/roles.js';


// The HR module, rebuilt to the "HR MODULE" brief (2026-09): six tabs — Overview,
// Employee details, Salary & advances, Increments & Bonus, Leave details, Admin
// details — served live from /api/hr/**. The harness mirrors the backend contract.

vi.mock('../lib/attach.js', () => ({
  readAttachment: async (file) => ({ name: file.name, type: 'pdf', data: 'data:application/pdf;base64,QUJD', date: '2026-09-10' }),
  viewAttachment: () => {},
}));

const hrFixture = () => ({
  dashboard: { totalEmployees: 2, activeEmployees: 1 },
  employees: [
    { id: 1, empCode: 'E-001', fullName: 'Asha Rao', firstName: 'Asha', lastName: 'Rao', departmentId: 10, department: 'Production',
      designationId: 20, designation: 'Supervisor', reportingManagerId: 3, reportingManager: 'Dev Manager', officialPhone: '040-123',
      workLocation: 'Unit 1', joiningDate: '2024-04-01', daysSinceJoining: 892, lastAppraisalDate: '2026-04-01', nextAppraisalDate: '2027-04-01',
      daysToNextAppraisal: 203, mobile: '9000000001', status: 'Active', leavesEntitled: 12, leavesTaken: 10, leavesRemaining: 2,
      leavesTotal: 12, leaveSplit: true, clEntitled: 8, elEntitled: 4, clAvailable: 1, elAvailable: 1, lopTaken: 0,
      assets: [{ id: 51, item: 'Laptop', detail: 'Dell 5420', returned: false }],
      access: [{ id: 61, kind: 'Email ID', value: 'asha@bloomflex.com', disabled: false }],
      salary: { gross: 40000, special: 2000, monthlyCash: 5000, apb: 60000, apbPayoutCount: 1, apbMonth1: 10, effectiveFrom: '2024-04-01' },
      dutyHours: 8, uanNo: '101234567890', esiNo: null, pfApplicable: true, guestHouse: false,
      docs: { aadhaar: true, pan: false, previousEmployment: false, bankStatement: false },
      bankAccountName: 'Asha Rao', bankAccountNo: '1234567890', bankIfsc: 'HDFC0001', bankBranch: 'Kukatpally' },
    { id: 2, empCode: 'E-002', fullName: 'Bala K', firstName: 'Bala', lastName: 'K', departmentId: 10, department: 'Production', designationId: null, designation: null,
      joiningDate: '2025-01-15', status: 'Left', exitDate: '2026-08-31', leftReason: 'Absconding', salary: null, docs: {} },
    { id: 3, empCode: 'E-003', fullName: 'Dev Manager', firstName: 'Dev', lastName: 'Manager', departmentId: 11, department: 'QC', designationId: 21, designation: 'QC Manager',
      joiningDate: '2020-01-01', status: 'Active', leavesEntitled: 15, leavesRemaining: 15, salary: { gross: 75000, special: 0, monthlyCash: 0, apb: 0 }, docs: {} },
  ],
  departments: [{ id: 10, name: 'Production', active: true }, { id: 11, name: 'QC', active: true }],
  designations: [
    { id: 20, title: 'Supervisor', departmentId: 10, departmentName: 'Production', active: true },
    { id: 21, title: 'QC Manager', departmentId: 11, departmentName: 'QC', active: true },
    { id: 22, title: 'Operator', departmentId: 10, departmentName: 'Production', active: true },
  ],
  leaveTypes: [{ id: 30, name: 'Casual Leave', defaultDays: 12, active: true }],
  leaveRequests: [
    { id: 100, employeeId: 1, employeeName: 'Asha Rao', empCode: 'E-001', leaveType: 'Casual Leave', leaveCode: 'CL', fromDate: '2026-09-01', toDate: '2026-09-03', days: 3, reason: 'Family', status: 'Pending', leavesRemaining: 2, lop: true },
  ],
  tasks: [
    { id: 3001, employeeId: 1, employeeName: 'Asha Rao', title: 'Check the boiler pressure', howTo: 'Photo of the gauge', kind: 'CHECKLIST', typeLabel: 'Checklist',
      frequency: 'DAILY', frequencyLabel: 'Daily', dueTime: '10:00', nextDue: '2026-12-22', status: 'ACTIVE' },
  ],
  audit: [{ id: 1, createdAt: '2026-08-20T09:00:00', actor: 'hradmin', entityType: 'EMPLOYEE', entityId: 1, action: 'CREATE', details: { empCode: 'E-001' } }],
  documents: [{ id: 601, employeeId: 1, docType: 'Aadhaar', title: 'aadhaar.pdf', hasFile: true }],
  increments: [
    { employeeId: 1, empCode: 'E-001', fullName: 'Asha Rao', designationId: 20, designation: 'Supervisor', department: 'Production', joiningDate: '2024-04-01',
      joiningSalary: 480000, joiningGross: 30000, currentGross: 40000, currentSpecial: 2000, currentApb: 60000, currentCash: 5000, lastIncrementDate: '2026-04-01', lastIncrementAmount: 120000, nextIncrementDue: '2027-04-01', pendingIncrement: null },
  ],
  salaryHistory: [
    { id: 1, kind: 'JOINING', effectiveFrom: '2024-04-01', ctc: 480000, takeHome: 410000, apb: 48000, monthlyCash: 5000, incrementAmount: null },
    { id: 2, kind: 'INCREMENT', effectiveFrom: '2026-04-01', ctc: 600000, takeHome: 511000, apb: 60000, monthlyCash: 5000, incrementAmount: 120000 },
  ],
  bonus: [{ employeeId: 1, empCode: 'E-001', fullName: 'Asha Rao', department: 'Production', annualBonus: 50000, payoutMonth: 10, paid: 20000, pending: 30000, toBePaidOn: 'October' }],
  advances: [
    { id: 401, employeeId: 1, empCode: 'E-001', fullName: 'Asha Rao', currentGross: 40000, amount: 100000, installments: 10, instalmentAmount: 10000, repaid: 30000, balance: 70000, balanceInstalments: 7, takenOn: '2026-05-01', status: 'Open' },
  ],
});

const openHR = async (opts = {}) => {
  const r = renderApp(<HR />, { role: 'hr', hr: hrFixture(), ...opts });
  await waitFor(() => expect(screen.getByText('Human Resources')).toBeInTheDocument());
  return r;
};
/** Click a workspace tab by its label, scoped to the tab strip. */
const tab = async (label) => {
  const strip = document.querySelector('.step-bar');
  const hit = [...strip.querySelectorAll('.step-tab')].find((el) => new RegExp(label).test(el.textContent));
  if (!hit) throw new Error('No HR tab matching ' + label);
  await userEvent.click(hit);
};

let exported;
beforeEach(() => {
  exported = [];
  window.XLSX = {
    utils: { aoa_to_sheet: (rows) => ({ rows }), book_new: () => ({}), book_append_sheet: (wb, ws) => { wb.ws = ws; }, sheet_to_json: () => [] },
    writeFile: (wb, name) => exported.push({ rows: wb.ws.rows, name }),
    read: () => ({ SheetNames: ['s'], Sheets: { s: {} } }),
  };
});
afterEach(() => vi.restoreAllMocks());

describe('HR role model', () => {
  it('lands the hr role on its own workspace', () => {
    expect(landingPath('hr')).toBe('/hr');
    expect(ROLE_LABEL.hr).toBe('HR');
  });
  it('opens /hr to hr and superadmin only', () => {
    expect(canAccess('hr', '/hr')).toBe(true);
    expect(canAccess('superadmin', '/hr')).toBe(true);
    ['user', 'padmin', 'qc', 'pm', 'plant', 'purchase', 'scrap'].forEach((r) => expect(canAccess(r, '/hr')).toBe(false));
  });
  it('keeps the hr role out of every operations screen', () => {
    ['/po', '/oab', '/daily', '/fg', '/invoice', '/dashboard', '/pdashboard', '/purchase'].forEach((p) => expect(canAccess('hr', p)).toBe(false));
    expect(navTabs('hr')).toEqual([]);
  });
  it('gives superadmin an HR tab alongside the ops tabs', () => {
    expect(navTabs('superadmin').some((t) => t.to === '/hr')).toBe(true);
    expect(navTabs('user').some((t) => t.to === '/hr')).toBe(false);
  });
});

describe('HR — the arithmetic the sheets rely on', () => {
  // HR-SALARIES: the payroll sheet's split of the actual gross (Excel ROUND)
  it('splits the gross: basic 50%, HRA 40% of basic, conveyance / medical by the ₹21,000 line, other = the rest', () => {
    expect(salaryComponents(18000, 2000)).toEqual({ basic: 9000, hra: 3600, conveyance: 800, medical: 700, other: 3900, actualNet: 20000, esiApplies: true });
    expect(salaryComponents(40000, 0)).toMatchObject({ basic: 20000, hra: 8000, conveyance: 1600, medical: 1250, other: 9150, esiApplies: false });
    expect(salaryComponents(21000)).toMatchObject({ conveyance: 800, medical: 700, esiApplies: true });   // up to and including 21,000
    expect(salaryComponents(15001)).toMatchObject({ basic: 7501, hra: 3000 });                            // ROUND half up
    expect(salaryComponents('')).toMatchObject({ basic: 0, other: 0, conveyance: 0 });
  });
  it('states experience in years and months', () => {
    expect(experienceText('2024-04-01', '2026-08-31')).toBe('2 years 4 months');
    expect(experienceText('', '2026-08-31')).toBe('-');
  });
});

describe('HR — Overview', () => {
  it('lists only active employees, with their manager, location and appraisal dates', async () => {
    await openHR();
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    expect(screen.queryByText('Bala K')).toBeNull();                       // left the company
    const row = screen.getByText('Asha Rao').closest('tr');
    expect(within(row).getByText('Dev Manager')).toBeInTheDocument();      // reporting manager
    expect(within(row).getByText('Unit 1')).toBeInTheDocument();           // office location
    expect(within(row).getByText('040-123')).toBeInTheDocument();          // official phone
    expect(within(row).getByText('892 days')).toBeInTheDocument();         // days since joining
    expect(within(row).getByText(/in 203 days/)).toBeInTheDocument();      // next appraisal countdown
  });
  it('reports a permission problem plainly instead of showing empty tables', async () => {
    renderApp(<HR />, { role: 'user', hr: null });   // no fixture -> every HR call 403s
    await waitFor(() => expect(screen.getByText(/do not have permission/i)).toBeInTheDocument());
  });
});

describe('HR — Employee details', () => {
  it('lists the columns the brief asked for, with a tick where the Aadhaar is on file', async () => {
    await openHR();
    await tab('Employee details');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    const row = screen.getByText('Asha Rao').closest('tr');
    expect(within(row).getByText('Unit 1')).toBeInTheDocument();
    expect(within(row).getByText('2')).toBeInTheDocument();                 // leaves remaining
    expect(within(row).getByText(/40,000/)).toBeInTheDocument();            // gross
    expect(within(row).getByText(/42,000/)).toBeInTheDocument();            // actual net = gross + special
    expect(within(row).getByLabelText('Aadhaar for Asha Rao')).toHaveTextContent('✓');
    expect(within(row).getByLabelText('PAN for Asha Rao')).toHaveTextContent('—');
  });

  // "the filter is not working and even the employees who have left are also visible"
  it('opens on current employees, hides the leavers, and filters the moment a box changes', async () => {
    await openHR();
    await tab('Employee details');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    // Ravi has Left — not in the default list
    expect(screen.queryByText('Bala K')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('__current__');
    // no Search button to press: the status box applies itself
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Left' } });
    await waitFor(() => expect(screen.getByText('Bala K')).toBeInTheDocument());
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    // "All statuses" brings everybody back, and Clear returns to current employees
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    expect(screen.getByText('Bala K')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '✕ Clear' }));
    await waitFor(() => expect(screen.queryByText('Bala K')).not.toBeInTheDocument());
    // the typed search narrows without a button too
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: 'dev' } });
    await waitFor(() => expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument());
  });

  it('brings the employee to the top for editing when the radio button is picked', async () => {
    await openHR();
    await tab('Employee details');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    await userEvent.click(screen.getByLabelText('Select Asha Rao'));
    const form = await screen.findByText('Edit — Asha Rao');
    expect(form.compareDocumentPosition(screen.getByText('Asha Rao').closest('table')) & 4).toBeTruthy();   // form ABOVE the table
    expect(screen.getByLabelText('Employee ID')).toHaveValue('E-001');
    expect(screen.getByLabelText('Employee ID')).toBeDisabled();
    expect(screen.getByLabelText('Actual gross salary')).toHaveValue(40000);
    expect(screen.getByLabelText('Hired for (hours a day)')).toHaveValue(8);
    expect(screen.getByLabelText('UAN number (PF)')).toHaveValue('101234567890');
    expect(screen.getByLabelText('Account number')).toHaveValue('1234567890');
    // Issues 7 §24: designations are ONE flat list, whatever the department
    const desig = screen.getByLabelText('Designation');
    expect([...desig.options].map((o) => o.textContent)).toEqual(['—', 'Supervisor', 'QC Manager', 'Operator']);
  });

  it('creates an employee with an auto-generated ID and a gross salary split as the payroll sheet does', async () => {
    const { saved } = await openHR();
    await tab('Employee details');
    await userEvent.click(screen.getByText(/Add new employee/));
    expect(screen.getByLabelText('Employee ID')).toHaveAttribute('placeholder', 'auto-generated');
    await userEvent.type(screen.getByLabelText('First Name'), 'Chan');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Dev');
    await userEvent.selectOptions(screen.getByLabelText('Employment Type'), 'Permanent');
    await userEvent.selectOptions(screen.getByLabelText('Work Location'), 'Head Office');
    // Client 30.12: dates are typed day / month / year — the slashes go in by themselves
    const joined = screen.getByLabelText('Date of Joining');
    expect(joined).toHaveAttribute('placeholder', 'DD/MM/YYYY');
    await userEvent.type(joined, '05012026');
    expect(joined).toHaveValue('05/01/2026');
    fireEvent.change(screen.getByLabelText('Actual gross salary'), { target: { value: '18000' } });
    fireEvent.change(screen.getByLabelText('Special allowance'), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('APB (a year)'), { target: { value: '10000' } });
    fireEvent.change(screen.getByLabelText('Cash part — monthly'), { target: { value: '5000' } });
    fireEvent.change(screen.getByLabelText('Hired for (hours a day)'), { target: { value: '12' } });
    // 2–6 are worked out as the gross is typed; 9 = 1 + 8
    const parts = screen.getByLabelText('Salary breakdown');
    expect(parts).toHaveTextContent('Actual basic₹9,000');
    expect(parts).toHaveTextContent('Actual HRA₹3,600');
    expect(parts).toHaveTextContent('Actual conveyance₹800');
    expect(parts).toHaveTextContent('Actual medical₹700');
    expect(parts).toHaveTextContent('Actual other₹3,900');
    expect(parts).toHaveTextContent('Actual net salary₹20,000');
    expect(screen.getByText(/ESI applies \(gross up to/)).toBeInTheDocument();
    // Client 30.12: ESI and PT have a Yes / No like PF — Yes unless changed
    expect(within(screen.getByRole('radiogroup', { name: 'ESI applies' })).getByLabelText('Yes')).toBeChecked();
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'PT applies' })).getByLabelText('No'));
    expect(screen.getByText(/No professional tax \(PT applies: No\)/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('APB to be paid'), '2');
    await userEvent.selectOptions(screen.getByLabelText('APB payable month 1'), '4');
    await userEvent.selectOptions(screen.getByLabelText('APB payable month 2'), '10');
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Stays in the company guest house' })).getByLabelText('Yes'));
    await userEvent.click(screen.getByText(/Save Employee/));

    await waitFor(() => expect(screen.getByText(/Employee added as EMP-0004/)).toBeInTheDocument());
    const post = saved.find((s) => s.hrPath === 'employees' && s.method === 'POST');
    expect(post.body.empCode).toBeUndefined();                              // the server numbers it
    expect(post.body).toMatchObject({ firstName: 'Chan', lastName: 'Dev', employmentType: 'Permanent', workLocation: 'Head Office' });
    expect(post.body.salary).toMatchObject({ gross: '18000', special: '2000', apb: '10000', monthlyCash: '5000', apbPayoutCount: 2, apbMonth1: '4', apbMonth2: '10' });
    expect(post.body.salary.ctc).toBeUndefined();
    expect(post.body).toMatchObject({ dutyHours: '12', guestHouse: true, pfApplicable: true, uanNo: null, tdsMonthly: null, otRate: null });
    expect(post.body).toMatchObject({ esiApplicable: true, ptApplicable: false, joiningDate: '2026-01-05' });
    expect(post.body.id).toBeUndefined();
    expect(post.body.docs).toBeUndefined();
  });

  it('surfaces a duplicate employee-code conflict from the server', async () => {
    await openHR();
    await tab('Employee details');
    await userEvent.click(screen.getByText(/Add new employee/));
    await userEvent.type(screen.getByLabelText('Employee ID'), 'E-001');   // already taken
    await userEvent.type(screen.getByLabelText('First Name'), 'Clash');
    await userEvent.click(screen.getByText(/Save Employee/));
    await waitFor(() => expect(screen.getAllByText(/already exists/i).length).toBeGreaterThan(0));
    // Issues 7 §28: the reason also sits beside the Save button, where the eye is
    expect(screen.getByRole('alert')).toHaveTextContent(/already exists/i);
    expect(screen.getByLabelText('Employee ID')).toHaveValue('E-001');
  });

  it('surfaces a server validation error when a required field is missing', async () => {
    await openHR();
    await tab('Employee details');
    await userEvent.click(screen.getByText(/Add new employee/));
    await userEvent.click(screen.getByText(/Save Employee/));
    await waitFor(() => expect(screen.getAllByText(/First name is required/i).length).toBeGreaterThan(0));
  });

  it('records the equipment, the soft assignments, the peer and the CL / EL split', async () => {
    const fx = hrFixture();
    fx.employees.push(
      { id: 4, empCode: 'E-004', fullName: 'Ravi Kumar', departmentId: 10, department: 'Production', designation: 'Supervisor', joiningDate: '2023-01-01', status: 'Active', docs: {} },
    );
    // the server decides who may be a reporting manager: office / management people, never a helper
    fx.managerOptions = [{ id: 3, fullName: 'Dev Manager', designation: 'QC Manager', department: 'QC' }];
    const { saved } = await openHR({ hr: fx });
    await tab('Employee details');
    await userEvent.click(await screen.findByLabelText('Select Asha Rao'));
    await screen.findByText('Edit — Asha Rao');
    expect([...screen.getByLabelText('Reporting Manager').options].map((o) => o.textContent)).toEqual(['—', 'Dev Manager — QC Manager (QC)']);
    await waitFor(() => expect([...screen.getByLabelText('Peer (covers tasks on leave)').options].map((o) => o.textContent)).toEqual(['—', 'Ravi Kumar — Supervisor']));
    await userEvent.selectOptions(screen.getByLabelText('Peer (covers tasks on leave)'), '4');
    expect(screen.getByLabelText('Laptop')).toBeChecked();
    expect(screen.getByLabelText('Laptop details')).toHaveValue('Dell 5420');
    await userEvent.click(screen.getByLabelText('Mobile phone'));
    await userEvent.type(screen.getByLabelText('Mobile phone details'), 'Redmi 12');
    await userEvent.click(screen.getByLabelText('Others'));
    await userEvent.type(screen.getByLabelText('Other equipment'), 'Dongle');
    expect(screen.getByLabelText('Email ID')).toHaveValue('asha@bloomflex.com');
    await userEvent.type(screen.getByLabelText('OAB tool access'), 'asha (pm)');
    fireEvent.change(screen.getByLabelText('Casual leaves (CL) a year'), { target: { value: '10' } });
    await userEvent.click(screen.getByText(/Save Employee/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/1' && x.method === 'PUT')).toBe(true));
    const body = saved.find((x) => x.hrPath === 'employees/1' && x.method === 'PUT').body;
    expect(body).toMatchObject({
      peerEmployeeId: 4, clEntitled: 10, elEntitled: 4,
      assets: [{ id: 51, item: 'Laptop', detail: 'Dell 5420' }, { item: 'Mobile phone', detail: 'Redmi 12' }, { item: 'Others', detail: 'Dongle' }],
      access: [{ id: 61, kind: 'Email ID', value: 'asha@bloomflex.com' }, { kind: 'OAB tool access', value: 'asha (pm)' }],
    });
  });

  it('lets the Super Admin tick "Eligible for a 12 week goal" on a new employee — also while viewing as HR', async () => {
    try { sessionStorage.setItem('blm_view_as', 'hr'); } catch { /* */ }
    const { saved } = await openHR({ role: 'superadmin', user: 'superadmin' });
    await tab('Employee details');
    await userEvent.click(screen.getByText(/Add new employee/));
    await userEvent.type(screen.getByLabelText('First Name'), 'Chan');
    await userEvent.click(screen.getByLabelText('Eligible for a 12 week goal'));
    await userEvent.click(screen.getByText(/Save Employee/));
    expect(await screen.findAllByText('Pick the start date of the 12-week year.')).not.toHaveLength(0);
    expect(saved.some((x) => x.hrPath === 'employees' && x.method === 'POST')).toBe(false);
    fireEvent.change(screen.getByLabelText('12 week goal start date'), { target: { value: '2027-01-04' } });
    await userEvent.click(screen.getByText(/Save Employee/));
    await waitFor(() => expect(screen.getByText(/Employee added as .*The 12 week goal tab is on for them/)).toBeInTheDocument());
    const goal = saved.find((x) => /^admin\/employees\/\d+\/goal$/.test(x.tasksPath || ''));
    expect(goal.body).toEqual({ eligible: true, startDate: '2027-01-04', restart: false });
    try { sessionStorage.clear(); } catch { /* */ }
  });

  it('keeps the 12-week tick away from the HR login (the Super Admin sets it)', async () => {
    await openHR();
    await tab('Employee details');
    await userEvent.click(screen.getByText(/Add new employee/));
    expect(screen.queryByLabelText('Eligible for a 12 week goal')).toBeNull();
  });

  it('creates the employee\'s own task-page login from the form', async () => {
    const { saved } = await openHR();
    await tab('Employee details');
    await userEvent.click(await screen.findByLabelText('Select Dev Manager'));
    await screen.findByText('Edit — Dev Manager');
    await userEvent.type(screen.getByLabelText('Task login name'), 'dev');
    await userEvent.type(screen.getByLabelText('Task login password'), 'abc');
    await userEvent.click(screen.getByText('Create login'));
    expect(screen.getByText(/at least 6 characters/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Task login password'), 'def');
    await userEvent.click(screen.getByText('Create login'));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/3/login')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/3/login').body).toEqual({ username: 'dev', password: 'abcdef' });
    await waitFor(() => expect(screen.getByText(/Login "dev" created/)).toBeInTheDocument());
  });

  it('gives a comp off with remarks on Employee details, and the number opens them to print', async () => {
    const { saved } = await openHR();
    await tab('Employee details');
    await userEvent.click(await screen.findByLabelText('Select Dev Manager'));
    await screen.findByText('Edit — Dev Manager');
    await userEvent.click(await screen.findByRole('button', { name: /Give a comp off/ }));
    const dlg = screen.getByRole('dialog', { name: 'Give a comp off' });
    fireEvent.change(within(dlg).getByLabelText('Day worked *'), { target: { value: '2026-11-08' } });
    fireEvent.change(within(dlg).getByLabelText('Remarks *'), { target: { value: 'Sunday QC audit for the export lot' } });
    await userEvent.click(within(dlg).getByRole('button', { name: /Give comp off/ }));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'leave-credits' && x.method === 'POST')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'leave-credits').body).toEqual({ employeeId: 3, code: 'CO', days: 1, workedOn: '2026-11-08', note: 'Sunday QC audit for the export lot' });
    await waitFor(() => expect(screen.getByText('Sunday QC audit for the export lot')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /Comp offs available 1 — see the remarks/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Comp offs' });
    await waitFor(() => expect(within(sheet).getByText('QC Manager')).toBeInTheDocument());
    expect(within(sheet).getByText('QC')).toBeInTheDocument();
    expect(within(sheet).getByText('Sunday QC audit for the export lot')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: /Print/ })).toBeInTheDocument();
  });

  it('uploads a document through the browse field and ticks the column', async () => {
    const { saved } = await openHR();
    await tab('Employee details');
    await waitFor(() => expect(screen.getByText('Dev Manager')).toBeInTheDocument());
    await userEvent.click(screen.getByLabelText('Select Dev Manager'));
    await screen.findByText('Edit — Dev Manager');
    const file = new File(['%PDF'], 'pan.pdf', { type: 'application/pdf' });
    await userEvent.upload(screen.getByLabelText('Browse PAN card'), file);
    await waitFor(() => expect(saved.some((s) => s.hrPath === 'employees/3/documents' && s.method === 'POST')).toBe(true));
    const post = saved.find((s) => s.hrPath === 'employees/3/documents');
    expect(post.body).toMatchObject({ docType: 'PAN', title: 'pan.pdf', data: 'data:application/pdf;base64,QUJD' });
    await waitFor(() => expect(within(screen.getByText('Dev Manager').closest('tr')).getByLabelText('PAN for Dev Manager')).toHaveTextContent('✓'));
  });
});

describe('HR — Salary processing → Advances', () => {
  it('records an advance and shows the balance instalments', async () => {
    const { saved } = await openHR();
    await tab('Salary processing');
    await userEvent.click(screen.getByRole('button', { name: 'Advances' }));
    await waitFor(() => expect(screen.getByLabelText('Balance instalments for Asha Rao')).toHaveTextContent('7'));   // 1,00,000 in 10, 30,000 repaid
    await userEvent.selectOptions(screen.getByLabelText('Employee'), '3');
    fireEvent.change(screen.getByLabelText('Advance taken'), { target: { value: '50000' } });
    fireEvent.change(screen.getByLabelText('To be repaid in (instalments)'), { target: { value: '5' } });
    expect(screen.getByText(/10,000.00 per month/)).toBeInTheDocument();
    await userEvent.click(screen.getByText(/Record advance/));
    await waitFor(() => expect(saved.some((s) => s.hrPath === 'advances' && s.method === 'POST')).toBe(true));
    expect(saved.find((s) => s.hrPath === 'advances').body).toMatchObject({ employeeId: '3', amount: 50000, installments: 5 });
    await waitFor(() => expect(screen.getByLabelText('Balance instalments for Dev Manager')).toHaveTextContent('5'));
  });
});

describe('HR — Increments & Bonus', () => {
  it('lists increments, edits one with an effective-from date, and shows the salary history', async () => {
    const { saved } = await openHR();
    await tab('Increments');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    const row = screen.getByText('Asha Rao').closest('tr');
    expect(within(row).getByText(/1,20,000/)).toBeInTheDocument();       // last increment amount
    await userEvent.click(screen.getByLabelText('Edit increment for Asha Rao'));
    await screen.findByText('Increment — Asha Rao');
    fireEvent.change(screen.getByLabelText('Revised Gross salary'), { target: { value: '45000' } });
    fireEvent.change(screen.getByLabelText('Revised Special allowance'), { target: { value: '2500' } });
    expect(screen.getByText(/Increment: ₹5,000.00 a month on the gross/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Revised salary effective from'), { target: { value: '2026-10-01' } });
    await userEvent.click(screen.getByText(/💾 Save/));
    await waitFor(() => expect(saved.some((s) => s.hrPath === 'employees/1/increments')).toBe(true));
    expect(saved.find((s) => s.hrPath === 'employees/1/increments').body).toMatchObject({ revisedGross: 45000, revisedSpecial: 2500, effectiveFrom: '2026-10-01' });

    await userEvent.click(screen.getByLabelText('Salary history for Asha Rao'));
    const dialog = await screen.findByRole('dialog', { name: 'Salary history' });
    await waitFor(() => expect(within(dialog).getByText('At joining')).toBeInTheDocument());
    expect(within(dialog).getByText('Increment 1')).toBeInTheDocument();
    expect(within(dialog).getByText(/\+₹1,20,000/)).toBeInTheDocument();
  });

  it('keeps the amount just typed when the payout month is chosen straight after', async () => {
    // Regression (found in the browser, 2026-09-10): the endpoint writes both fields,
    // and the month change was built from the row the list was LOADED with — so a
    // 50,000 bonus was overwritten with 0 the moment the month was picked.
    const { saved } = await openHR();
    await tab('Increments');
    await userEvent.click(screen.getByText('Bonus'));
    const amount = await screen.findByLabelText('Annual bonus for Asha Rao');
    fireEvent.change(amount, { target: { value: '75000' } });
    fireEvent.blur(amount);
    await waitFor(() => expect(saved.filter((s) => s.hrPath === 'employees/1/bonus').length).toBe(1));
    await userEvent.selectOptions(screen.getByLabelText('Bonus month for Asha Rao'), '12');
    await waitFor(() => expect(saved.filter((s) => s.hrPath === 'employees/1/bonus').length).toBe(2));
    expect(saved.filter((s) => s.hrPath === 'employees/1/bonus')[1].body).toEqual({ annualBonus: 75000, payoutMonth: 12 });
  });

  it('shows the bonus paid and pending, and saves the payout month', async () => {
    const { saved } = await openHR();
    await tab('Increments');
    await userEvent.click(screen.getByText('Bonus'));
    await waitFor(() => expect(screen.getByLabelText('Annual bonus for Asha Rao')).toHaveValue(50000));
    const row = screen.getByText('Asha Rao').closest('tr');
    expect(within(row).getByText(/20,000/)).toBeInTheDocument();          // paid
    expect(within(row).getByText(/30,000/)).toBeInTheDocument();          // pending
    await userEvent.selectOptions(screen.getByLabelText('Bonus month for Asha Rao'), '11');
    await waitFor(() => expect(saved.some((s) => s.hrPath === 'employees/1/bonus')).toBe(true));
    expect(saved.find((s) => s.hrPath === 'employees/1/bonus').body).toEqual({ annualBonus: 50000, payoutMonth: 11 });
  });
});

describe('HR — Leave details', () => {
  it('lists leaves available, total, CL and EL for every current employee', async () => {
    await openHR();
    await tab('Leave details');
    await screen.findByLabelText('Select Asha Rao');
    const head = [...screen.getByText('CL available').closest('tr').querySelectorAll('th')].map((th) => th.textContent);
    expect(head).toEqual(['', 'Employee', 'Department', 'Leaves available', 'Total leaves', 'CL available', 'EL available', 'Comp offs', 'Loss of pay']);
    const cells = [...screen.getByLabelText('Select Asha Rao').closest('tr').querySelectorAll('td')].map((td) => td.textContent);
    expect(cells.slice(3, 7)).toEqual(['2', '12', '1', '1']);
    expect(screen.queryByLabelText('Select Bala K')).toBeNull();           // the left are not listed
    expect(screen.getByLabelText('Select Dev Manager').closest('tr')).toHaveTextContent('not set');   // no CL / EL split yet
  });

  it('books earned leave for the employee picked with the radio button, and the balance moves', async () => {
    const { saved } = await openHR();
    await tab('Leave details');
    await screen.findByLabelText('Select Asha Rao');
    expect(screen.getByText(/Select the radio button next to an employee/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Select Asha Rao'));
    await screen.findByText(/Book leave —/);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-23' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-23' } });
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Type of leave' })).getByLabelText('Earned leave'));
    await userEvent.click(screen.getByText(/Save leave/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'leaves')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'leaves').body).toEqual({ employeeId: 1, kind: 'EL', fromDate: '2026-12-23', toDate: '2026-12-23', reason: null });
    await waitFor(() => expect(screen.getByText(/1 day of earned leave booked for Asha Rao/)).toBeInTheDocument());
    await waitFor(() => expect([...screen.getByLabelText('Select Asha Rao').closest('tr').querySelectorAll('td')][6]).toHaveTextContent('0'));
  });

  it('counts working days without Sundays, warns beyond the balance, and refuses a backwards range', async () => {
    await openHR();
    await tab('Leave details');
    await screen.findByLabelText('Select Asha Rao');
    await userEvent.click(screen.getByLabelText('Select Asha Rao'));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-01' } });   // Tue
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-09-07' } });     // Mon; Sun 6th not counted
    expect(screen.getByText(/working days/).textContent).toMatch(/^6 working days/);
    expect(screen.getByText(/only 1 CL left/)).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Type of leave' })).getByLabelText('Loss of pay'));
    expect(screen.queryByText(/only 1 CL left/)).toBeNull();                 // loss of pay has no cap
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-08-30' } });
    expect(screen.getByText(/Check the dates/)).toBeInTheDocument();
    expect(screen.getByText(/Save leave/).closest('button')).toBeDisabled();
  });

  it('still approves a request made before leave was booked directly', async () => {
    const { saved } = await openHR();
    await tab('Leave details');
    await userEvent.click(await screen.findByLabelText('Approve leave 100'));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'leave-requests/100/approve')).toBe(true));
  });

  it('downloads the leave sheet for the reporting manager to sign', async () => {
    await openHR();
    await tab('Leave details');
    await screen.findByLabelText('Select Asha Rao');
    await userEvent.click(screen.getByLabelText('Download leave sheet'));
    await waitFor(() => expect(exported.length).toBe(1));
    const [header, first] = exported[0].rows;
    expect(header).toContain('Reporting manager signature');
    expect(first).toEqual(['E-001', 'Asha Rao', 'Casual Leave', '2026-09-01', '2026-09-03', 3, 'Family', 'Pending', '']);
  });
});

describe('HR — Tasks', () => {
  it('gives the picked employee a daily checklist task — the time is mandatory', async () => {
    const { saved } = await openHR();
    await tab('Tasks');
    await userEvent.click(await screen.findByLabelText('Select Dev Manager'));
    await screen.findByText(/Give a checklist task to/);
    await userEvent.type(screen.getByLabelText('What is to be done *'), 'Sign the QC register');
    await userEvent.type(screen.getByLabelText(/How it should be done/), 'Photo of the signed page');
    await userEvent.selectOptions(screen.getByLabelText('How often *'), 'DAILY');
    await userEvent.click(screen.getByText(/Add task/));
    expect(screen.getByText('A daily task needs the time by which it must be done.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Done by (time) *'), { target: { value: '11:30' } });
    await userEvent.click(screen.getByText(/Add task/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'tasks' && x.method === 'POST')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'tasks').body).toEqual({ title: 'Sign the QC register', howTo: 'Photo of the signed page', adhoc: false, dueTime: '11:30', frequency: 'DAILY', employeeId: 3 });
    await waitFor(() => expect(screen.getByText('Sign the QC register')).toBeInTheDocument());
  });

  it('offers every frequency the brief lists, and asks for the date on a monthly task', async () => {
    await openHR();
    await tab('Tasks');
    await userEvent.click(await screen.findByLabelText('Select Asha Rao'));
    expect(await screen.findByText('Check the boiler pressure')).toBeInTheDocument();
    const freq = screen.getByLabelText('How often *');
    expect([...freq.options].map((o) => o.textContent)).toEqual(['—', 'Daily', 'Weekly', 'Bi-weekly', 'Monthly', 'Bi-monthly', 'Quarterly', 'Bi-annually', 'Annually']);
    await userEvent.type(screen.getByLabelText('What is to be done *'), 'Fire extinguisher check');
    await userEvent.type(screen.getByLabelText(/How it should be done/), 'Tag signed');
    await userEvent.selectOptions(freq, 'MONTHLY');
    expect(screen.getByLabelText('Due on (sets the day of the month) *')).toBeInTheDocument();
    await userEvent.click(screen.getByText(/Add task/));
    expect(screen.getByText('Give the date it is first due.')).toBeInTheDocument();
  });

  it('edits and stops a checklist task', async () => {
    const { saved } = await openHR();
    vi.spyOn(window, 'prompt').mockReturnValue('Moved to Unit 2');
    await tab('Tasks');
    await userEvent.click(await screen.findByLabelText('Select Asha Rao'));
    await userEvent.click(await screen.findByLabelText('Edit Check the boiler pressure'));
    expect(screen.getByLabelText('What is to be done *')).toHaveValue('Check the boiler pressure');
    fireEvent.change(screen.getByLabelText('Done by (time) *'), { target: { value: '09:00' } });
    await userEvent.click(screen.getByText(/Save changes/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'tasks/3001' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'tasks/3001').body).toMatchObject({ dueTime: '09:00', frequency: 'DAILY' });
    await userEvent.click(screen.getByLabelText('Stop Check the boiler pressure'));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'tasks/3001/cancel')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'tasks/3001/cancel').body).toEqual({ reason: 'Moved to Unit 2' });
    await waitFor(() => expect(screen.queryByText('Check the boiler pressure')).toBeNull());
  });
});

describe('HR — Admin details', () => {
  it('marks as left only once every task is handed over, recording what came back and the logins closed', async () => {
    const { saved } = await openHR();
    await tab('Admin details');
    await waitFor(() => expect(screen.getByText('Asha Rao')).toBeInTheDocument());
    await userEvent.click(screen.getByLabelText('Asha Rao left'));
    const dlg = await screen.findByRole('dialog', { name: /Mark as left — Asha Rao/ });
    fireEvent.change(within(dlg).getByLabelText('Last working day'), { target: { value: '2026-09-30' } });
    expect(within(dlg).getByLabelText('Experience')).toHaveTextContent('2 years 5 months');
    await userEvent.click(within(dlg).getByLabelText('Served notice period'));
    await userEvent.click(within(within(dlg).getByRole('radiogroup', { name: 'Laptop returned' })).getByLabelText('Yes'));
    await userEvent.click(within(within(dlg).getByRole('radiogroup', { name: 'Email ID disabled' })).getByLabelText('Yes'));
    // the task is still Asha's — no one may leave with work un-handed
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    expect(within(dlg).getByText(/Give every task to someone, or stop it — 1 still open/)).toBeInTheDocument();
    expect(saved.some((x) => x.hrPath === 'employees/1/exit')).toBe(false);
    // no one else is current in Production, so the only choice is to stop it
    expect(within(dlg).getByText(/No one else is in this department/)).toBeInTheDocument();
    await userEvent.selectOptions(within(dlg).getByLabelText('Give Check the boiler pressure to'), 'cancel');
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/1/exit')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/1/exit').body).toEqual({
      left: true, lastWorkingDay: '2026-09-30', leftReason: 'Served notice period',
      assets: [{ id: 51, returned: true }], access: [{ id: 61, disabled: true }], reassign: [{ taskId: 3001, cancel: true }],
      reportees: [], peers: [], salesLeads: [],
    });
    await waitFor(() => expect(within(dlg).getByText(/marked as left on/)).toBeInTheDocument());
    // everything is Yes → the letters are there
    await userEvent.click(within(dlg).getByText(/Experience letter/));
    const letter = await screen.findByRole('dialog', { name: 'Experience letter' });
    expect(letter).toHaveTextContent('EXPERIENCE CERTIFICATE');
    expect(letter).toHaveTextContent(/This is to certify that Asha Rao \(Employee ID E-001\)/);
    expect(letter).toHaveTextContent('30 September 2026');
    expect(within(letter).getByLabelText('Signature space')).toBeInTheDocument();
  });

  it('warns that a leaver still manages people or covers them as peer, and hands each one over', async () => {
    const fx = hrFixture();
    fx.employees.push({ id: 5, empCode: 'E-005', fullName: 'Mona Head', departmentId: 11, department: 'QC', designation: 'Plant Head', joiningDate: '2019-01-01', status: 'Active', docs: {} });
    fx.employees.push({ id: 6, empCode: 'E-006', fullName: 'Kiran QC', departmentId: 11, department: 'QC', designation: 'QC Analyst', peerEmployeeId: 3, joiningDate: '2024-01-01', status: 'Active', docs: {} });
    const { saved } = await openHR({ hr: fx });
    await tab('Admin details');
    await userEvent.click(await screen.findByLabelText('Dev Manager left'));
    const warn = await screen.findByRole('alertdialog', { name: 'Still a reporting manager, peer or lead owner' });
    expect(within(warn).getByText(/reporting manager/).closest('div')).toHaveTextContent('Asha Rao');
    expect(within(warn).getByText('peer').closest('div')).toHaveTextContent('Kiran QC');
    await userEvent.click(within(warn).getByRole('button', { name: 'Choose now' }));
    const dlg = screen.getByRole('dialog', { name: /Mark as left — Dev Manager/ });
    await userEvent.click(within(dlg).getByLabelText('Served notice period'));
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    expect(within(dlg).getByText('Choose the new reporting manager for Asha Rao first.')).toBeInTheDocument();
    const rm = within(dlg).getByLabelText('New reporting manager for Asha Rao');
    expect([...rm.options].map((o) => o.textContent)).toEqual(['Reports to…', 'Mona Head — Plant Head']);
    await userEvent.selectOptions(rm, '5');
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    expect(within(dlg).getByText(/Choose a new peer for Kiran QC first/)).toBeInTheDocument();
    const pr = within(dlg).getByLabelText('New peer for Kiran QC');
    expect([...pr.options].map((o) => o.textContent)).toEqual(['New peer…', 'Mona Head — Plant Head', 'No peer for now']);
    await userEvent.selectOptions(pr, 'none');
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/3/exit')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/3/exit').body).toMatchObject({
      reportees: [{ employeeId: 1, managerId: 5 }], peers: [{ employeeId: 6, noPeer: true }],
    });
  });

  it('a sales employee leaves only after every lead (and its follow-ups) goes to another sales person', async () => {
    const fx = hrFixture();
    fx.employees.push({ id: 7, empCode: 'E-007', fullName: 'Vamshi Sales', departmentId: 12, department: 'Sales & Marketing', designation: 'Sales Executive', joiningDate: '2023-01-01', status: 'Active', loginUsername: 'vamshi', salesRepId: 'rep_v', docs: {} });
    fx.salesBook = { 7: {
      repId: 'rep_v', repName: 'Vamshi Sales', username: 'vamshi', status: 'Active',
      lines: [
        { key: 'L1|~|Pouches', leadId: 'L1', customer: 'Alpha Foods', category: 'Pouches', stage: 'Hot', nextFollowUp: '2026-12-28', overdue: false, openFollowUps: 2 },
        { key: 'L2|~|Labels', leadId: 'L2', customer: 'Beta Snacks', category: 'Labels', stage: 'Warm', nextFollowUp: '2026-12-10', overdue: true, openFollowUps: 0 },
      ],
      reps: [{ id: 'rep_k', name: 'Kiran Rep', username: 'kiran' }, { id: 'rep_m', name: 'Manasa', username: 'manasa' }],
    } };
    const { saved } = await openHR({ hr: fx });
    await tab('Admin details');
    await userEvent.click(await screen.findByLabelText('Vamshi Sales left'));
    const warn = await screen.findByRole('alertdialog', { name: 'Still a reporting manager, peer or lead owner' });
    expect(warn).toHaveTextContent('Vamshi Sales holds 2 sales leads with 2 follow-ups coming up');
    await userEvent.click(within(warn).getByRole('button', { name: 'Choose now' }));
    const dlg = screen.getByRole('dialog', { name: /Mark as left — Vamshi Sales/ });
    expect(dlg).toHaveTextContent('Sales leads and follow-ups — 2 leads of sales user Vamshi Sales · 2 follow-ups coming up');
    expect(dlg).toHaveTextContent('follow-up overdue since');
    await userEvent.click(within(dlg).getByLabelText('Served notice period'));
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    expect(within(dlg).getByText(/Give every sales lead to another sales person first — 2 still open/)).toBeInTheDocument();
    expect(saved.some((x) => x.hrPath === 'employees/7/exit')).toBe(false);
    // all to Kiran, except Beta Snacks to Manasa
    await userEvent.selectOptions(within(dlg).getByLabelText('Give all leads to'), 'rep_k');
    await userEvent.selectOptions(within(dlg).getByLabelText('Give Beta Snacks — Labels to'), 'rep_m');
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/7/exit')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/7/exit').body).toMatchObject({
      salesLeads: [{ key: 'L1|~|Pouches', repId: 'rep_k' }, { key: 'L2|~|Labels', repId: 'rep_m' }], salesAllTo: 'rep_k',
    });
    await waitFor(() => expect(within(dlg).getByText(/marked as left on/)).toBeInTheDocument());
  });

  it('gives a Sales / Marketing employee a sales login (Sales Users table), not a staff login', async () => {
    const fx = hrFixture();
    fx.employees.push({ id: 7, empCode: 'E-007', fullName: 'Vamshi Sales', firstName: 'Vamshi', departmentId: 12, department: 'Sales & Marketing', designation: 'Sales Executive', joiningDate: '2023-01-01', status: 'Active', docs: {} });
    const { saved } = await openHR({ hr: fx });
    await tab('Employee details');
    await userEvent.click(await screen.findByLabelText('Select Vamshi Sales'));
    await screen.findByText('Edit — Vamshi Sales');
    expect(screen.getByText('New sales login')).toBeInTheDocument();
    expect(screen.getByText(/Sales and Marketing staff get a sales login/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Task login name'), 'vamshi');
    await userEvent.type(screen.getByLabelText('Task login password'), 'vam@123');
    await userEvent.click(screen.getByText('Create login'));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/7/login')).toBe(true));
    await waitFor(() => expect(screen.getByText(/Sales login "vamshi" created in the Sales Users table/)).toBeInTheDocument());
    expect(screen.getByText(/Signs in on the/)).toHaveTextContent('Signs in on the Sales login as vamshi');
  });

  it('hands a task to someone current in the same department', async () => {
    const fx = hrFixture();
    fx.employees.push({ id: 4, empCode: 'E-004', fullName: 'Ravi Kumar', departmentId: 10, department: 'Production', designation: 'Supervisor', joiningDate: '2023-01-01', status: 'Active', docs: {} });
    const { saved } = await openHR({ hr: fx });
    await tab('Admin details');
    await userEvent.click(await screen.findByLabelText('Asha Rao left'));
    const dlg = await screen.findByRole('dialog', { name: /Mark as left — Asha Rao/ });
    const to = within(dlg).getByLabelText('Give Check the boiler pressure to');
    expect([...to.options].map((o) => o.textContent)).toEqual(['Give to…', 'Ravi Kumar — Supervisor', '✕ Stop this task']);
    await userEvent.selectOptions(to, '4');
    await userEvent.click(within(dlg).getByLabelText('Asked to leave'));
    await userEvent.click(within(dlg).getByText(/Confirm — mark as left/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/1/exit')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/1/exit').body.reassign).toEqual([{ taskId: 3001, toEmployeeId: 4 }]);
    // nothing was answered yet, so the letters stay locked
    await waitFor(() => expect(within(dlg).getByText(/letters unlock once everything is returned and disabled/)).toBeInTheDocument());
    expect(within(dlg).getByText(/Experience letter/).closest('button')).toBeDisabled();
  });

  it('keeps the clearance open after leaving — the letters come once everything is back', async () => {
    const fx = hrFixture();
    fx.employees[1].assets = [{ id: 71, item: 'Mobile phone', detail: 'Redmi', returned: false }];
    const { saved } = await openHR({ hr: fx });
    await tab('Admin details');
    const left = await screen.findByLabelText('Left employees');
    await waitFor(() => expect(within(left).getByText('0 of 1 cleared')).toBeInTheDocument());
    await userEvent.click(within(left).getByLabelText('Clearance and letters for Bala K'));
    const dlg = await screen.findByRole('dialog', { name: /Exit clearance — Bala K/ });
    expect(within(dlg).getByText(/Experience letter/).closest('button')).toBeDisabled();
    expect(within(dlg).getByText(/Conduct letter/).closest('button')).toBeDisabled();
    await userEvent.click(within(within(dlg).getByRole('radiogroup', { name: 'Mobile phone returned' })).getByLabelText('Yes'));
    await userEvent.click(within(dlg).getByText(/Save answers/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'employees/2/clearance')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'employees/2/clearance').body).toEqual({ assets: [{ id: 71, returned: true }], access: [] });
    await waitFor(() => expect(within(dlg).getByText(/Conduct letter/).closest('button')).toBeEnabled());
    await userEvent.click(within(dlg).getByText(/Conduct letter/));
    const letter = await screen.findByRole('dialog', { name: 'Conduct letter' });
    expect(letter).toHaveTextContent('CONDUCT CERTIFICATE');
    await userEvent.selectOptions(within(letter).getByLabelText('Conduct wording'), 'very good');
    expect(letter).toHaveTextContent(/conduct and character were found to be very good/);
  });

  it('brings a left employee back to current, and keeps the audit trail at hand', async () => {
    const { saved } = await openHR();
    await tab('Admin details');
    // Bala appears in the current-or-left table AND in the Left employees list (Issues 7 §31)
    await waitFor(() => expect(screen.getAllByText('Bala K').length).toBe(2));
    expect(within(screen.getAllByText('Bala K')[0].closest('tr')).getByText('Absconding')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Left employees')).getByText('Bala K')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Bala K current'));
    await waitFor(() => expect(saved.some((s) => s.hrPath === 'employees/2/exit')).toBe(true));
    expect(saved.find((s) => s.hrPath === 'employees/2/exit').body).toEqual({ left: false });
    await waitFor(() => expect(screen.getByText('hradmin')).toBeInTheDocument());
    expect(screen.getByText(/EMPLOYEE #1/)).toBeInTheDocument();
  });
});
