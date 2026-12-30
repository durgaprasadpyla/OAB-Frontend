import { useEffect, useMemo, useState } from 'react';
import { hrApi, tasksApi } from '../api.js';
import { fmtDate, today, inr } from '../lib/format.js';
import { readAttachment, viewAttachment } from '../lib/attach.js';
import { useHr, Problem, Field, Select, err, num, nn, ovlStyle, sheetStyle, experienceText } from './hr/ui.jsx';

export { experienceText };
import { useAuth } from '../auth.jsx';
import { EquipmentFields, AccessFields, TaskLogin, GoalEligibility, hrmsBody } from './hr/EmployeeHrms.jsx';
import { CompOffSection } from './hr/CompOffs.jsx';
import LeaveDetails from './hr/LeaveDetails.jsx';
import HrTasks from './hr/HrTasks.jsx';
import ExitChecklist, { ClearanceButton } from './hr/ExitChecklist.jsx';
import Attendance from './hr/Attendance.jsx';
import SalaryProcessing from './hr/SalaryProcessing.jsx';
import SalarySlips from './hr/SalarySlips.jsx';
import Statutory from './hr/Statutory.jsx';
import LeaveAdditions from './hr/LeaveAdditions.jsx';
import EmployeesScores from '../components/EmployeesScores.jsx';
import { salaryComponents, upcomingNudges } from './hr/pay.js';

// Human Resources workspace — the six tabs of the "HR MODULE" brief (2026-09).
//
//   Overview             the active roster: who reports to whom, where they sit,
//                        how long they have been here, when the next appraisal is due.
//   Employee details     the master list (with a tick where the Aadhaar is on file)
//                        and, above it, the editing form — pick a radio button and
//                        the employee comes to the top, exactly like the Item Master.
//   Salary & advances    the month's payroll (days present, deductions, the bank
//                        Excel) and the salary advances with their instalments.
//   Increments & Bonus   revised salaries with an effective-from date and the
//                        salary history; the annual bonus and what is still owed.
//   Leave details        leaves available, requests, the sheet the manager signs,
//                        and loss-of-pay once the entitlement is used up.
//   Admin details        current or left — with the last working day, the years of
//                        experience and why they left — plus the audit trail.
//
// Entirely API-driven (/api/hr/**); nothing here lives in a module blob. The
// backend gates the whole controller to HR + SUPERADMIN, so a wrong role gets a
// 403 and this page shows a clean "not permitted" state rather than empty tables.
// Departments come from the Super Admin's department master; designations are
// kept per department under Dashboard → Drop-down selections → Designations.

const TABS = [
  { k: 'overview', label: '📊 Overview' },
  { k: 'employees', label: '👥 Employee details' },
  // HR-SALARIES (Dec 2026): the attendance grid, the month's salaries worked out from it,
  // the pay slips and the PF / ESI / PT owed to the authorities.
  { k: 'attendance', label: '🗓 Attendance' },
  { k: 'salaries', label: '💰 Salary processing' },
  { k: 'slips', label: '🧾 Salary slips' },
  { k: 'statutory', label: '🏛 HR Statutory Compliances' },
  { k: 'increments', label: '📈 Increments & Bonus' },
  { k: 'leave', label: '🌴 Leave details' },
  // HRMS (Dec 2026): checklist tasks — what, who, how, when.
  { k: 'tasks', label: '✅ Tasks' },
  { k: 'admin', label: '🛠 Admin details' },
];
// "Let us not have the Employees tab in the dashboard of Super Admin … we can have it as
// the HR Dashboard in the top header." The scores now sit here, for the Super Admin only.
const SA_TABS = [{ k: 'scores', label: '🎯 Employee scores' }];

// HR-SALARIES: the salary is keyed in as the actual gross (+ special allowance); basic,
// HRA, conveyance, medical and other are worked out from it, as in the payroll sheet.
const EMPTY_SALARY = { gross: '', special: '', monthlyCash: '', apb: '', apbPayoutCount: '1', apbMonth1: '', apbMonth2: '' };
// Pay details kept on the employee: hired hours a day, PF / ESI numbers, guest house, TDS, own OT rate.
const PAY_KEYS = ['dutyHours', 'uanNo', 'esiNo', 'pfMemberId', 'tdsMonthly', 'otRate'];
const EMPTY_EMP = {
  empCode: '', firstName: '', lastName: '', gender: '', dob: '', mobile: '', email: '', address: '',
  joiningDate: '', leavesEntitled: '', officialPhone: '',
  // HRMS: casual / earned leaves a year, the peer, equipment and soft assignments
  clEntitled: '', elEntitled: '', peerEmployeeId: '', assets: [], access: [],
  bankAccountName: '', bankAccountNo: '', bankIfsc: '', bankBranch: '',
  departmentId: '', designationId: '', reportingManagerId: '', employmentType: '', workLocation: '',
  aadhaarNo: '', panNo: '', previousEmployment: '', remarks: '', status: 'Active',
  dutyHours: '', uanNo: '', esiNo: '', pfMemberId: '', tdsMonthly: '', otRate: '', pfApplicable: true, esiApplicable: true, ptApplicable: true, guestHouse: false,
  salary: { ...EMPTY_SALARY },
};
/** An employee from the server as an editable draft (nulls → empty boxes). */
function toDraft(e) {
  const d = { ...EMPTY_EMP, ...e, clEntitled: e.clEntitled ?? '', elEntitled: e.elEntitled ?? '', peerEmployeeId: e.peerEmployeeId ?? '',
    assets: e.assets || [], access: e.access || [], pfApplicable: e.pfApplicable !== false, esiApplicable: e.esiApplicable !== false, ptApplicable: e.ptApplicable !== false, guestHouse: !!e.guestHouse,
    salary: { ...EMPTY_SALARY, ...(e.salary || {}) } };
  PAY_KEYS.forEach((k) => { d[k] = e[k] ?? ''; });
  ['gross', 'special', 'monthlyCash', 'apb'].forEach((k) => { d.salary[k] = d.salary[k] ?? ''; });
  return d;
}
const DOC_FIELDS = [
  { type: 'Aadhaar', label: 'Aadhaar card', flag: 'aadhaar' },
  { type: 'PAN', label: 'PAN card', flag: 'pan' },
  { type: 'Previous employment', label: 'Previous employment letters', flag: 'previousEmployment' },
  { type: 'Bank statement', label: 'Previous bank statements', flag: 'bankStatement' },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NOT_CURRENT = ['Left', 'Resigned', 'Terminated', 'Inactive'];

const money = (v) => (v == null || v === '' ? '-' : '₹' + inr(Math.round(num(v) * 100) / 100, 2));
/** Whole days from an ISO date to today (negative when the date is ahead). */
export function daysSince(iso) {
  if (!iso) return null;
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((t - d) / 86400000);
}

export default function HR() {
  const [tab, setTab] = useState('overview');
  const { role } = useAuth();
  return (
    <div id="app">
      <div className="pg-ttl">Human Resources</div>
      <div className="pg-sub">Employees, attendance, salaries, statutory dues, increments, leave, tasks and exits — served live from the HR tables.</div>
      <div className="step-bar" style={{ flexWrap: 'wrap' }}>
        {[...TABS, ...(role === 'superadmin' ? SA_TABS : [])].map((t) => (
          <div key={t.k} className={'step-tab' + (tab === t.k ? ' on' : '')} style={{ cursor: 'pointer' }} onClick={() => setTab(t.k)}>{t.label}</div>
        ))}
      </div>
      {tab === 'overview' && <><Nudges /><Overview /></>}
      {tab === 'employees' && <Employees />}
      {tab === 'attendance' && <Attendance />}
      {tab === 'salaries' && <SalaryProcessing advances={<Advances />} />}
      {tab === 'slips' && <SalarySlips />}
      {tab === 'statutory' && <Statutory />}
      {tab === 'increments' && <IncrementsAndBonus />}
      {tab === 'leave' && <><LeaveDetails /><LeaveAdditions /><LeaveTypes /></>}
      {tab === 'scores' && role === 'superadmin' && <EmployeesScores />}
      {tab === 'tasks' && <HrTasks canEditDelegated={role === 'superadmin'} />}
      {tab === 'admin' && <Admin />}
    </div>
  );
}

const daysCell = (n, { future = false } = {}) => {
  if (n == null) return <span style={{ color: 'var(--i3)' }}>-</span>;
  if (future) {
    const left = -n;
    return left < 0
      ? <span style={{ color: 'var(--red)', fontWeight: 700 }}>{Math.abs(left)} days overdue</span>
      : <span style={{ color: left <= 30 ? '#B7770D' : undefined, fontWeight: left <= 30 ? 700 : undefined }}>in {left} days</span>;
  }
  return `${n} days`;
};

/* ─────────────────────────── Overview ─────────────────────────── */
// "The landing page shall be overview … This list shall have only the active
// employees and not the employees who left."
function Overview() {
  const { data, loading, error, reload } = useHr(() => hrApi.overview(), [], []);
  const [q, setQ] = useState('');
  const rows = (data || []).filter((e) => !q.trim()
    || [e.fullName, e.empCode, e.department, e.designation, e.reportingManager, e.workLocation].some((v) => String(v || '').toLowerCase().includes(q.trim().toLowerCase())));
  const due = rows.filter((e) => e.daysToNextAppraisal != null && e.daysToNextAppraisal <= 30).length;

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Active employees <span className="tag tgr">{rows.length}</span></div>
        <input placeholder="Search name / department / manager…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search overview" style={{ minWidth: 240 }} />
        <span style={{ flex: 1 }} />
        {due > 0 && <span className="tag ty">{due} appraisal{due === 1 ? '' : 's'} due within 30 days</span>}
        <button className="btn btn-s" onClick={reload}>↻ Refresh</button>
      </div>
      <Problem error={error} />
      <div className="tw sy" style={{ maxHeight: 'calc(100vh - 300px)' }}>
        <table>
          <thead><tr>
            <th>Employee</th><th>Department</th><th>Designation</th><th>Reporting manager</th>
            <th>Official phone</th><th>Office location</th>
            <th>Date of joining</th><th style={{ textAlign: 'right' }}>With us for</th>
            <th>Last appraisal</th><th>Next appraisal due</th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 18 }}>Loading…</td></tr>
              : rows.length === 0 ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>No active employees</td></tr>
                : rows.map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 600 }}>{e.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{e.empCode}</span></td>
                    <td style={{ fontSize: 11 }}>{nn(e.department)}</td>
                    <td style={{ fontSize: 11 }}>{nn(e.designation)}</td>
                    <td style={{ fontSize: 11 }}>{nn(e.reportingManager)}</td>
                    <td style={{ fontSize: 11 }}>{nn(e.officialPhone)}</td>
                    <td style={{ fontSize: 11 }}>{nn(e.workLocation)}</td>
                    <td style={{ fontSize: 11 }}>{e.joiningDate ? fmtDate(e.joiningDate) : '-'}</td>
                    <td style={{ textAlign: 'right', fontSize: 11 }}>{daysCell(e.daysSinceJoining ?? daysSince(e.joiningDate))}</td>
                    <td style={{ fontSize: 11 }}>{e.lastAppraisalDate ? fmtDate(e.lastAppraisalDate) : '-'}</td>
                    <td style={{ fontSize: 11 }}>
                      {e.nextAppraisalDate ? <>{fmtDate(e.nextAppraisalDate)} · {daysCell(e.daysToNextAppraisal != null ? -e.daysToNextAppraisal : daysSince(e.nextAppraisalDate), { future: true })}</> : '-'}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────── Birthday / anniversary nudges ─────────────────────── */
// "HR will get a nudge when a particular employee's date of birth is approaching … if a
// particular employee's work anniversary is approaching, HR will get a nudge about it."
function Nudges() {
  const emps = useHr(() => hrApi.listEmployees({ current: 1 }), [], []);
  const list = upcomingNudges(emps.data || [], 7);
  if (!list.length) return null;
  const when = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
  return (
    <div className="card" style={{ padding: '10px 14px', background: '#fffaf0', borderColor: '#f3d9a4' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12 }}>
        <b style={{ marginRight: 4 }}>Coming up this week</b>
        {list.map((n) => (
          <span key={n.kind + n.employeeId} className="tag" style={{ display: 'inline-block', background: n.inDays === 0 ? '#ffe9c2' : '#fff', border: '1px solid #f0d7a6', color: '#5c3d00', fontSize: 11, padding: '3px 8px' }}>
            {n.kind === 'birthday' ? '🎂' : '🎉'} <b>{n.fullName}</b> — {n.kind === 'birthday' ? 'birthday' : `${n.years} year${n.years === 1 ? '' : 's'} with us`} {when(n.inDays)} ({fmtDate(n.date)})
          </span>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────── Salary details (employee form) ─────────────────────────── */
// HR-SALARIES "SALARY DETAILS": 1 actual gross (input) · 2–6 basic, HRA, conveyance,
// medical, other (worked out, as in the payroll sheet) · 8 special allowance (input) ·
// 9 actual net = 1 + 8 · cash part · APB once / twice and the month(s) · guest house.
// Also the hired hours a day, UAN, ESI number, TDS and the employee's own OT rate.
function SalaryDetails({ editing, setSal, setF }) {
  const sal = editing.salary;
  const c = salaryComponents(sal.gross, sal.special);
  const hasGross = num(sal.gross) > 0;
  const duty = num(editing.dutyHours);
  const otHint = hasGross && duty > 0 ? Math.round((num(sal.gross) + num(sal.special)) / 30 / duty * 100) / 100 : null;
  const yesNo = (name, v, on, label) => (
    <div className="fg">
      <label>{label}</label>
      <div style={{ display: 'flex', gap: 14, fontSize: 12, minHeight: 30, alignItems: 'center' }} role="radiogroup" aria-label={label}>
        <label className="cb"><input type="radio" name={name} checked={!!v} onChange={() => on(true)} /><span>Yes</span></label>
        <label className="cb"><input type="radio" name={name} checked={!v} onChange={() => on(false)} /><span>No</span></label>
      </div>
    </div>
  );
  const cell = (label, v, strong) => (
    <div style={{ padding: '6px 10px', borderRight: '1px solid var(--bd)', minWidth: 0 }}>
      <div style={{ fontSize: 10, color: 'var(--i3)', whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ fontSize: strong ? 14 : 13, fontWeight: strong ? 800 : 600, color: strong ? 'var(--g)' : undefined }}>{hasGross ? '₹' + inr(Math.round(num(v)), 0) : '-'}</div>
    </div>
  );
  return (
    <>
      <div className="ctitle" style={{ fontSize: 11, margin: '8px 0 2px' }}>Salary details</div>
      {!hasGross && sal.ctc != null && sal.ctc !== '' && (
        <div className="al al-y" style={{ marginBottom: 6 }}>Only the old CTC ({money(sal.ctc)}) is on file — enter the actual gross so the salary can be worked out.</div>
      )}
      <div className="g4">
        <Field label="Actual gross salary *" type="number" v={sal.gross} on={(v) => setSal({ gross: v })} placeholder="a month" />
        <Field label="Special allowance" type="number" v={sal.special} on={(v) => setSal({ special: v })} placeholder="0" />
        <Field label="Cash part — monthly" type="number" v={sal.monthlyCash} on={(v) => setSal({ monthlyCash: v })} placeholder="0" />
        <Field label="Hired for (hours a day)" type="number" v={editing.dutyHours} on={(v) => setF({ dutyHours: v })} placeholder="e.g. 8 or 12" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', border: '1px solid var(--bd)', borderRadius: 8, background: '#fafaf7', margin: '2px 0 8px', overflow: 'hidden' }}
        aria-label="Salary breakdown">
        {cell('Actual basic', c.basic)}
        {cell('Actual HRA', c.hra)}
        {cell('Actual conveyance', c.conveyance)}
        {cell('Actual medical', c.medical)}
        {cell('Actual other', c.other)}
        {cell('Actual gross', num(sal.gross))}
        {cell('Special allowance', num(sal.special))}
        {cell('Actual net salary', c.actualNet, true)}
      </div>
      <div className="g4">
        <Field label="APB (a year)" type="number" v={sal.apb} on={(v) => setSal({ apb: v })} placeholder="0" />
        <Select label="APB to be paid" v={sal.apbPayoutCount} on={(v) => setSal({ apbPayoutCount: v, apbMonth2: v === '2' ? sal.apbMonth2 : '' })}
          opts={[{ v: '1', l: 'Once' }, { v: '2', l: 'Twice (two halves)' }]} />
        <Select label={String(sal.apbPayoutCount) === '2' ? 'APB payable month 1' : 'APB payable month'} v={sal.apbMonth1} on={(v) => setSal({ apbMonth1: v })} opts={MONTHS.map((m, i) => ({ v: String(i + 1), l: m }))} />
        {String(sal.apbPayoutCount) === '2'
          ? <Select label="APB payable month 2" v={sal.apbMonth2} on={(v) => setSal({ apbMonth2: v })} opts={MONTHS.map((m, i) => ({ v: String(i + 1), l: m }))} />
          : <div />}
        {yesNo(`gh-${editing.id || 'new'}`, editing.guestHouse, (v) => setF({ guestHouse: v }), 'Stays in the company guest house')}
        {yesNo(`pf-${editing.id || 'new'}`, editing.pfApplicable, (v) => setF({ pfApplicable: v }), 'PF applies')}
        {yesNo(`esi-${editing.id || 'new'}`, editing.esiApplicable, (v) => setF({ esiApplicable: v }), 'ESI applies')}
        {yesNo(`pt-${editing.id || 'new'}`, editing.ptApplicable, (v) => setF({ ptApplicable: v }), 'PT applies')}
        <Field label="TDS a month (if in a tax bracket)" type="number" v={editing.tdsMonthly} on={(v) => setF({ tdsMonthly: v })} placeholder="0" />
        <Field label="OT rate per hour (optional)" type="number" v={editing.otRate} on={(v) => setF({ otRate: v })}
          placeholder={otHint ? `blank = ₹${otHint} (30-day month)` : 'blank = worked out'} />
        <Field label="UAN number (PF)" v={editing.uanNo} on={(v) => setF({ uanNo: v })} />
        <Field label="PF member ID" v={editing.pfMemberId} on={(v) => setF({ pfMemberId: v })} placeholder="e.g. TS/HYD/0012345/000/0000123" />
        <Field label="ESI number" v={editing.esiNo} on={(v) => setF({ esiNo: v })}
          placeholder={editing.esiApplicable === false ? 'not needed (ESI: No)' : hasGross && !c.esiApplies ? 'not needed above ₹21,000' : ''} />
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        Basic = 50% of the gross · HRA = 40% of basic · conveyance ₹800 and medical ₹700 up to a ₹21,000 gross (₹1,600 and ₹1,250 above) · other = the rest.
        {editing.esiApplicable === false ? ' No ESI (ESI applies: No).' : hasGross ? (c.esiApplies ? ' ESI applies (gross up to ₹21,000).' : ' No ESI (gross above ₹21,000).') : ''}
        {editing.ptApplicable === false ? ' No professional tax (PT applies: No).' : ''}
        {' '}The UAN stays with the person across jobs; the PF member ID is the PF account number EPFO gives them here (printed as PF NO on the salary slip) — leave it blank if you only use the UAN.
        {' '}The cash part is a fixed amount, paid in full every month — it is not cut for leave or absent days.
        {' '}Guest-house rent and canteen rates are set under Salary processing → Pay settings. Without an OT rate, OT = (gross + special) ÷ days in the month ÷ hours a day.
        {sal.effectiveFrom ? ` In force since ${fmtDate(sal.effectiveFrom)}; a revision with a future date is made under Increments.` : ''}
      </div>
    </>
  );
}

/* ─────────────────────────── Employee details ─────────────────────────── */
/**
 * The status filter's first choice — the people who are with the company today.
 * Everyone who has Left / Resigned / been Terminated / gone Inactive is reached by
 * picking that status (or "All statuses"); they no longer sit in the default list.
 */
const CURRENT = '__current__';

function Employees() {
  // "In HR login, in the Employee Details tab, the filter is not working and even
  // the employees who have left are also visible here." The filters used to sit
  // behind a Search button — changing a dropdown did nothing until it was pressed —
  // and the list opened on everybody, leavers included. Each filter now applies the
  // moment it changes, and the list opens on current employees.
  const [filters, setFilters] = useState({ q: '', status: CURRENT, departmentId: '' });
  const [applied, setApplied] = useState({ q: '', status: CURRENT, departmentId: '' });
  // The typed search waits a moment so the server is asked once per pause, not per key.
  useEffect(() => {
    const t = setTimeout(() => setApplied((a) => (a.q === filters.q ? a : { ...a, q: filters.q })), 300);
    return () => clearTimeout(t);
  }, [filters.q]);
  const pick = (patch) => { const next = { ...filters, ...patch }; setFilters(next); setApplied(next); };
  const query = (f) => (f.status === CURRENT
    ? { q: f.q, departmentId: f.departmentId, current: 1 }
    : { q: f.q, status: f.status, departmentId: f.departmentId });
  const [editing, setEditing] = useState(null);   // employee draft, or EMPTY_EMP for new
  const [selected, setSelected] = useState('');   // the radio button
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pendingFiles, setPendingFiles] = useState({});   // docType → attachment picked before the employee exists
  const [saveErr, setSaveErr] = useState('');             // the last refused save, shown beside the button

  const emps = useHr(() => hrApi.listEmployees(query(applied)), [applied], []);
  const meta = useHr(() => hrApi.meta(), [], { statuses: [], employmentTypes: [], genders: [], workLocations: [], docTypes: [] });
  const depts = useHr(() => hrApi.listDepartments({ active: 1 }), [], []);
  const desigs = useHr(() => hrApi.listDesignations({ active: 1 }), [], []);
  const docs = useHr(() => (editing && editing.id ? hrApi.listDocuments(editing.id) : Promise.resolve([])), [editing && editing.id], []);

  // "despite selecting [enabling] the designation … the options are not visible in the
  // drop down menu." The departments and designations are the Super Admin's — created
  // and enabled on a different screen (often a different login). This form used to read
  // them once, at mount, so a designation the Super Admin added or re-enabled afterwards
  // never reached this dropdown until the whole page was reloaded. Re-read both lists
  // when this tab regains focus, so an enabled designation shows up here.
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState !== 'visible') return;
      depts.reload();
      desigs.reload();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, [depts.reload, desigs.reload]);

  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };

  /** Bring an employee to the top of the page for editing (the Item Master pattern). */
  function open(e) {
    setSelected(String(e.id));
    setEditing(toDraft(e));
    setPendingFiles({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function openNew() { setSelected(''); setEditing({ ...EMPTY_EMP, salary: { ...EMPTY_SALARY } }); setPendingFiles({}); }

  const setF = (patch) => setEditing((d) => ({ ...d, ...patch }));
  const setSal = (patch) => setEditing((d) => ({ ...d, salary: { ...d.salary, ...patch } }));

  // Issues 7 §24: designations are ONE flat list — an Operator is an operator in
  // Printing, Extrusion or Slitting alike — so every title is offered whatever the
  // department, and a title held from before stays selectable.
  const desigOpts = useMemo(() => {
    const opts = (desigs.data || []).map((d) => ({ v: d.id, l: d.title || d.name }));
    // Keep the designation an employee already holds selectable even after it is
    // retired — otherwise opening that employee for editing shows a blank designation
    // and a save would silently drop it. (Mirrors the retired-department handling.)
    if (editing && editing.designationId
        && !opts.some((o) => String(o.v) === String(editing.designationId))) {
      opts.push({ v: editing.designationId, l: (editing.designation || editing.designationName || 'designation') + ' (retired)' });
    }
    return opts;
  }, [desigs.data, editing]);
  // HRMS: "Only those employees who are listed under management or office departments
  // should be listed as reporting manager" — the server decides (office / management
  // departments, the supervisors of the employee's own department; never a helper).
  const editDept = editing ? editing.departmentId : '';
  const editId = editing ? editing.id : '';
  const mgrs = useHr(() => (editing ? hrApi.managerOptions({ departmentId: editDept || undefined, excludeId: editId || undefined }) : Promise.resolve([])),
    [!!editing, editDept, editId], []);
  const managerOpts = useMemo(() => (mgrs.data || []).map((e) => ({
    v: e.id, l: `${e.fullName}${e.designation ? ' — ' + e.designation : ''}${e.department ? ' (' + e.department + ')' : ''}`,
  })), [mgrs.data]);
  // The peer who does the tasks while this employee is on leave: same department, current.
  const peers = useHr(() => (editing && editDept ? hrApi.peerOptions({ departmentId: editDept, excludeId: editId || undefined }) : Promise.resolve([])),
    [!!editing, editDept, editId], []);
  const peerOpts = useMemo(() => {
    const o = (peers.data || []).map((e) => ({ v: e.id, l: `${e.fullName}${e.designation ? ' — ' + e.designation : ''}` }));
    if (editing && editing.peerEmployeeId && !o.some((x) => String(x.v) === String(editing.peerEmployeeId))) {
      o.push({ v: editing.peerEmployeeId, l: (editing.peer || 'peer') + ' (not in this department now)' });
    }
    return o;
  }, [peers.data, editing]);
  const { role, realRole } = useAuth();
  // a new employee's "Eligible for a 12 week goal" — applied once the employee is saved
  const [goalPending, setGoalPending] = useState({ on: false, start: '' });
  useEffect(() => { setGoalPending({ on: false, start: '' }); }, [editing && editing.id]);

  async function saveEmployee() {
    if (!editing.id && goalPending.on && !goalPending.start) { setSaveErr('Pick the start date of the 12-week year.'); flash('r', 'Pick the start date of the 12-week year.'); return; }
    setBusy(true);
    try {
      const body = { ...editing };
      ['id', 'fullName', 'department', 'departmentName', 'designation', 'designationName', 'reportingManager',
        'reportingManagerName', 'docs', 'daysSinceJoining', 'daysToNextAppraisal', 'leavesTaken', 'leavesRemaining',
        'pendingSalary', 'documents', 'leaveRequests', 'leaveBalance', 'salaryHistory',
        // HRMS read-only fields (the balances, the peer's name, the linked login, the 12-week flag)
        'peer', 'loginUsername', 'clTaken', 'elTaken', 'lopTaken', 'leaveSplit', 'clAvailable', 'elAvailable',
        'leavesTotal', 'goalEligible', 'assets', 'access', 'clEntitled', 'elEntitled', 'peerEmployeeId', 'salesRepId', 'loginKind'].forEach((k) => delete body[k]);
      Object.assign(body, hrmsBody(editing));
      if (!String(body.empCode || '').trim()) delete body.empCode;   // auto-generated by the server
      // A value from before the closed lists ("Full-time", "Hyderabad") still reads,
      // but the server refuses it on a save — leave the field alone unless it was
      // changed to one of today's options.
      const listed = (list, v) => !v || (list || []).includes(v);
      if (!listed(meta.data.employmentTypes, body.employmentType)) delete body.employmentType;
      if (!listed(meta.data.workLocations, body.workLocation)) delete body.workLocation;
      PAY_KEYS.forEach((k) => { if (body[k] === '') body[k] = null; });
      const s = body.salary || {};
      const keyed = ['gross', 'special', 'monthlyCash', 'apb', 'apbMonth1', 'apbMonth2'].some((k) => s[k] !== '' && s[k] != null);
      if (keyed) {
        body.salary = { ...s, apbPayoutCount: Number(s.apbPayoutCount) || 1 };
        ['gross', 'special', 'monthlyCash', 'apb'].forEach((k) => { if (body.salary[k] === '') body.salary[k] = null; });
      } else delete body.salary;
      const saved = editing.id ? await hrApi.updateEmployee(editing.id, body) : await hrApi.createEmployee(body);
      // Files picked before the employee existed go up now that there is an id.
      const id = (saved && saved.id) || editing.id;
      const queued = Object.entries(pendingFiles);
      for (const [docType, att] of queued) {
        await hrApi.addDocument(id, { docType, title: att.name, data: att.data });
      }
      setPendingFiles({});
      let goalNote = '';
      if (!editing.id && goalPending.on && id) {
        await tasksApi.setGoal(id, { eligible: true, startDate: goalPending.start, restart: false });
        saved.goalEligible = true;
        goalNote = ' The 12 week goal tab is on for them.';
      }
      flash('g', (editing.id ? '✅ Employee updated.' : `✅ Employee added${saved && saved.empCode ? ' as ' + saved.empCode : ''}.`) + goalNote);
      emps.reload();
      if (saved && saved.id) {
        // Re-read the saved row so new equipment / access rows carry their ids.
        setSelected(String(saved.id));
        setEditing(toDraft(saved));
      }
      if (editing.id) docs.reload();
      setSaveErr('');
    } catch (e) {
      // Issues 7 §28: a refused save used to show its reason at the top of a long form,
      // out of sight of the Save button — "despite me saving … it is still not
      // reflecting". The reason now sits beside the button as well.
      setSaveErr(err(e));
      flash('r', 'Not saved — ' + err(e));
    } finally { setBusy(false); }
  }

  async function pickFile(docType, file) {
    if (!file) return;
    try {
      const att = await readAttachment(file);
      if (editing.id) {
        await hrApi.addDocument(editing.id, { docType, title: att.name, data: att.data });
        flash('g', `✅ ${docType} uploaded.`);
        docs.reload(); emps.reload();
      } else {
        setPendingFiles((p) => ({ ...p, [docType]: att }));
        flash('g', `${docType} will be uploaded when the employee is saved.`);
      }
    } catch (e) { flash('r', err(e)); }
  }
  async function viewDoc(d) {
    try { const f = await hrApi.getDocumentFile(d.id); viewAttachment({ name: f.title, type: /^data:application\/pdf/.test(f.data || '') ? 'pdf' : 'image', data: f.data }); }
    catch (e) { flash('r', err(e)); }
  }
  async function removeDoc(d) {
    if (!window.confirm(`Remove "${d.title}"?`)) return;
    try { await hrApi.deleteDocument(d.id); docs.reload(); emps.reload(); } catch (e) { flash('r', err(e)); }
  }
  const docOfType = (type) => (docs.data || []).find((d) => d.docType === type && (d.hasFile || d.refUrl));

  const tick = (on) => (on ? <span style={{ color: 'var(--g)', fontWeight: 700 }} title="On file">✓</span> : <span style={{ color: 'var(--i3)' }}>—</span>);

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {editing && (
        <div className="card">
          <div className="ctitle">{editing.id ? `Edit — ${editing.fullName || editing.empCode}` : 'New employee'}</div>
          <div className="g4">
            <Field label="Employee ID" v={editing.empCode} on={(v) => setF({ empCode: v })} disabled={!!editing.id} placeholder="auto-generated" />
            <Field label="First Name *" v={editing.firstName} on={(v) => setF({ firstName: v })} />
            <Field label="Last Name" v={editing.lastName} on={(v) => setF({ lastName: v })} />
            <Select label="Gender" v={editing.gender} on={(v) => setF({ gender: v })} opts={meta.data.genders || []} />
            <Field label="Date of Birth" type="date" v={editing.dob || ''} on={(v) => setF({ dob: v })} />
            <Field label="Personal mobile number" v={editing.mobile} on={(v) => setF({ mobile: v })} />
            <Field label="Personal email ID" type="email" v={editing.email} on={(v) => setF({ email: v })} />
            <Field label="Official phone number" v={editing.officialPhone} on={(v) => setF({ officialPhone: v })} />
            <Field label="Date of Joining" type="date" v={editing.joiningDate || ''} on={(v) => setF({ joiningDate: v })} />
            {/* HRMS: the year's leaves as casual (CL) + earned (EL); the total is their sum. */}
            <Field label="Casual leaves (CL) a year" type="number" v={editing.clEntitled} on={(v) => setF({ clEntitled: v })}
              placeholder={!editing.clEntitled && !editing.elEntitled && num(editing.leavesEntitled) > 0 ? `was ${editing.leavesEntitled} in all` : 'e.g. 12'} />
            <Field label="Earned leaves (EL) a year" type="number" v={editing.elEntitled} on={(v) => setF({ elEntitled: v })} placeholder="e.g. 15" />
            <Field label="Aadhaar number" v={editing.aadhaarNo} on={(v) => setF({ aadhaarNo: v })} />
            <Field label="PAN number" v={editing.panNo} on={(v) => setF({ panNo: v })} />
          </div>
          <div className="fg"><label>Address</label><textarea rows={2} value={editing.address || ''} aria-label="Address" onChange={(e) => setF({ address: e.target.value })} /></div>

          <div className="ctitle" style={{ fontSize: 11, margin: '8px 0 2px' }}>Bank details</div>
          <div className="g4">
            <Field label="Account name" v={editing.bankAccountName} on={(v) => setF({ bankAccountName: v })} />
            <Field label="Account number" v={editing.bankAccountNo} on={(v) => setF({ bankAccountNo: v })} />
            <Field label="IFSC code" v={editing.bankIfsc} on={(v) => setF({ bankIfsc: v })} />
            <Field label="Bank branch" v={editing.bankBranch} on={(v) => setF({ bankBranch: v })} />
          </div>

          <div className="ctitle" style={{ fontSize: 11, margin: '8px 0 2px' }}>Position</div>
          <div className="g4">
            {/* Issues 6 §4: only the Super Admin's ACTIVE departments are offered. An
                employee still filed under a retired (HR-added) department keeps reading
                it, and is told to pick an approved one on the next save. */}
            <Select label="Department" v={editing.departmentId} on={(v) => setF({ departmentId: v, peerEmployeeId: String(v) === String(editing.departmentId) ? editing.peerEmployeeId : '' })}
              opts={[
                ...(depts.data || []).map((d) => ({ v: d.id, l: d.name })),
                ...(editing.departmentId && !(depts.data || []).some((d) => String(d.id) === String(editing.departmentId))
                  ? [{ v: editing.departmentId, l: (editing.department || editing.departmentName || 'retired department') + ' (retired)' }] : []),
              ]}
              hint={editing.departmentId && !(depts.data || []).some((d) => String(d.id) === String(editing.departmentId))
                ? 'This department was retired by the Super Admin — pick an approved one.'
                : "Production departments and the HR-only ones (Accounts, Billing …) — both from the Super Admin's Drop-down selections"} />
            <Select label="Designation" v={editing.designationId} on={(v) => setF({ designationId: v })} opts={desigOpts}
              hint={desigOpts.length ? undefined : 'No designations yet — Super Admin → Drop-down selections → Designations (HR)'} />
            <Select label="Reporting Manager" v={editing.reportingManagerId} on={(v) => setF({ reportingManagerId: v })} opts={managerOpts}
              hint={managerOpts.length ? 'Management / office staff and the supervisors of this department' : 'No one from a management or office department yet'} />
            <Select label="Peer (covers tasks on leave)" v={editing.peerEmployeeId} on={(v) => setF({ peerEmployeeId: v })} opts={peerOpts}
              disabled={!editing.departmentId} hint={!editing.departmentId ? 'Pick the department first' : peerOpts.length ? undefined : 'No one else in this department yet'} />
            <Select label="Employment Type" v={editing.employmentType} on={(v) => setF({ employmentType: v })}
              opts={[...new Set([...(meta.data.employmentTypes || []), ...(editing.employmentType ? [editing.employmentType] : [])])]} />
            <Select label="Work Location" v={editing.workLocation} on={(v) => setF({ workLocation: v })}
              opts={[...new Set([...(meta.data.workLocations || []), ...(editing.workLocation ? [editing.workLocation] : [])])]} />
            <Field label="Previous employment" v={editing.previousEmployment} on={(v) => setF({ previousEmployment: v })} placeholder="last employer, if any" />
          </div>
          <div className="fg"><label>Remarks</label><textarea rows={2} value={editing.remarks || ''} aria-label="Remarks" onChange={(e) => setF({ remarks: e.target.value })} /></div>

          {/* HRMS: what the company hands over — taken back at exit. */}
          <EquipmentFields assets={editing.assets} onChange={(assets) => setF({ assets })} />
          <AccessFields access={editing.access} onChange={(access) => setF({ access })} />
          <TaskLogin emp={editing} onChanged={(loginUsername, loginKind) => { setF({ loginUsername, loginKind, salesRepId: null }); emps.reload(); }} />
          {/* Client feedback Dec 25: comp offs are added here with HR's remarks; the number opens them, printable */}
          {editing.id && <CompOffSection emp={editing} onChanged={() => emps.reload()} />}
          {/* Client feedback 25.12: the Super Admin ticks this on Employee details — also while
              viewing as HR, and already when adding a new employee (saved with the employee). */}
          {realRole === 'superadmin' && <GoalEligibility emp={editing} onChanged={(goalEligible) => { setF({ goalEligible }); emps.reload(); }}
            pending={goalPending} onPending={setGoalPending} />}

          {/* "The next table shall be Salary Details" — HR-SALARIES: keyed in as the actual gross */}
          <SalaryDetails editing={editing} setSal={setSal} setF={setF} />

          {/* "Four browse fields shall be present here." */}
          <div className="ctitle" style={{ fontSize: 11, margin: '8px 0 2px' }}>Documents</div>
          <div className="g4">
            {DOC_FIELDS.map((f) => {
              const have = editing.id ? docOfType(f.type) : null;
              const queued = pendingFiles[f.type];
              return (
                <div className="fg" key={f.type}>
                  <label>{f.label} {have || queued ? <span style={{ color: 'var(--g)' }}>✓</span> : null}</label>
                  <input type="file" accept="image/*,application/pdf" aria-label={`Browse ${f.label}`}
                    onChange={(e) => { pickFile(f.type, e.target.files && e.target.files[0]); e.target.value = ''; }} />
                  <div style={{ fontSize: 11, marginTop: 2 }}>
                    {have ? (
                      <>
                        <span style={{ color: 'var(--i2)' }}>{have.title}</span>
                        <button className="btn btn-s" style={{ height: 20, fontSize: 10, marginLeft: 6, padding: '0 6px' }} onClick={() => viewDoc(have)} aria-label={`View ${f.label}`}>View</button>
                        <button className="btn btn-s" style={{ height: 20, fontSize: 10, marginLeft: 4, padding: '0 6px', color: 'var(--red)' }} onClick={() => removeDoc(have)} aria-label={`Remove ${f.label}`}>✕</button>
                      </>
                    ) : queued ? <span style={{ color: 'var(--i2)' }}>{queued.name} — uploads on save</span>
                      : <span style={{ color: 'var(--i3)' }}>not on file</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="fbar">
            <span style={{ flex: 1 }} />
            {saveErr && <span style={{ color: 'var(--red)', fontSize: 12, fontWeight: 600, marginRight: 8 }} role="alert">✕ Not saved — {saveErr}</span>}
            <button className="btn btn-s" onClick={() => { setEditing(null); setSelected(''); setSaveErr(''); }}>Cancel</button>
            <button className="btn btn-g" onClick={saveEmployee} disabled={busy}>{busy ? 'Saving…' : '💾 Save Employee'}</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Employees <span className="tag tgr">{(emps.data || []).length}</span></div>
          <input placeholder="Search name / code…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} aria-label="Search employees" />
          <select value={filters.status} onChange={(e) => pick({ status: e.target.value })} aria-label="Filter by status">
            <option value={CURRENT}>Current employees</option>
            <option value="">All statuses (incl. left)</option>
            {(meta.data.statuses || []).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={filters.departmentId} onChange={(e) => pick({ departmentId: e.target.value })} aria-label="Filter by department">
            <option value="">All departments</option>
            {(depts.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {(filters.q || filters.status !== CURRENT || filters.departmentId) && (
            <button className="btn btn-s" onClick={() => pick({ q: '', status: CURRENT, departmentId: '' })}>✕ Clear</button>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn btn-g" onClick={openNew}>＋ Add new employee</button>
        </div>
        <Problem error={emps.error} />
        <div className="pg-sub" style={{ marginTop: 0 }}>Select the radio button next to a name to bring that employee to the top for editing.</div>
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 340px)' }}>
          <table>
            <thead><tr>
              <th style={{ width: 30 }}></th><th style={{ minWidth: 160 }}>Employee name</th><th>Department</th><th>Work location</th>
              <th style={{ textAlign: 'right' }}>Leaves remaining</th><th style={{ textAlign: 'right' }}>Gross</th>
              <th style={{ textAlign: 'right' }}>Actual net</th><th style={{ textAlign: 'right' }}>Monthly cash</th>
              <th style={{ textAlign: 'right' }}>APB</th>
              <th style={{ textAlign: 'center' }}>Aadhaar</th><th style={{ textAlign: 'center' }}>PAN</th><th>Previous employment</th>
              <th>Status</th>
            </tr></thead>
            <tbody>
              {emps.loading ? <tr><td colSpan={13} style={{ textAlign: 'center', padding: 18 }}>Loading…</td></tr>
                : (emps.data || []).length === 0 ? <tr><td colSpan={13} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>No employees match</td></tr>
                  : emps.data.map((e) => {
                    const s = e.salary || {};
                    const d = e.docs || {};
                    return (
                      <tr key={e.id} className={selected === String(e.id) ? 'hi' : undefined}>
                        <td style={{ textAlign: 'center' }}>
                          <input type="radio" name="hr-emp" checked={selected === String(e.id)} aria-label={`Select ${e.fullName}`} onChange={() => open(e)} />
                        </td>
                        <td style={{ fontWeight: 600 }}>{e.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{e.empCode}</span></td>
                        <td style={{ fontSize: 11 }}>{nn(e.department || e.departmentName)}</td>
                        <td style={{ fontSize: 11 }}>{nn(e.workLocation)}</td>
                        <td style={{ textAlign: 'right', fontSize: 11 }}>{e.leavesRemaining != null ? inr(e.leavesRemaining) : nn(e.leavesEntitled)}</td>
                        <td style={{ textAlign: 'right', fontSize: 11 }}>
                          {s.gross != null ? money(s.gross) : s.ctc != null ? <span style={{ color: '#a3510a' }} title="Only the old CTC is on file — enter the actual gross">not set</span> : '-'}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: 11, fontWeight: 600 }}>{s.gross != null ? money(num(s.gross) + num(s.special)) : '-'}</td>
                        <td style={{ textAlign: 'right', fontSize: 11 }}>{money(s.monthlyCash)}</td>
                        <td style={{ textAlign: 'right', fontSize: 11 }}>{money(s.apb)}</td>
                        <td style={{ textAlign: 'center' }} aria-label={`Aadhaar for ${e.fullName}`}>{tick(d.aadhaar)}</td>
                        <td style={{ textAlign: 'center' }} aria-label={`PAN for ${e.fullName}`}>{tick(d.pan)}</td>
                        <td style={{ fontSize: 11 }}>{e.previousEmployment || (d.previousEmployment ? '✓ letter on file' : '-')}</td>
                        <td><span className={'tag ' + (NOT_CURRENT.includes(e.status) ? 'tr' : 'tgr')} style={{ fontSize: 9 }}>{e.status || '-'}</span></td>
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

/* ─────────────────────────── Advances (under Salary processing) ─────────────────────────── */
function Advances() {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [draft, setDraft] = useState({ employeeId: '', amount: '', installments: '', takenOn: today(), note: '' });
  const list = useHr(() => hrApi.listAdvances(showClosed ? { includeClosed: 1 } : {}), [showClosed], []);
  const emps = useHr(() => hrApi.listEmployees({ current: 1 }), [], []);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };

  async function add() {
    if (!draft.employeeId) { flash('r', 'Choose an employee.'); return; }
    if (num(draft.amount) <= 0 || num(draft.installments) < 1) { flash('r', 'Enter the amount and the number of instalments.'); return; }
    setBusy(true);
    try {
      await hrApi.createAdvance({ ...draft, amount: Number(draft.amount), installments: Number(draft.installments) });
      setDraft({ employeeId: '', amount: '', installments: '', takenOn: today(), note: '' });
      flash('g', '✅ Advance recorded — it is deducted from the monthly salary under Salary processing.');
      list.reload();
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  async function setInstalments(a, v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 1 || n === a.installments) return;
    try { await hrApi.updateAdvance(a.id, { installments: n }); list.reload(); } catch (e) { flash('r', err(e)); }
  }
  const emp = (emps.data || []).find((e) => String(e.id) === String(draft.employeeId));

  return (
    <>
      <div className="card">
        <div className="ctitle">Record a salary advance</div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="g4" style={{ alignItems: 'end' }}>
          <Select label="Employee" v={draft.employeeId} on={(v) => setDraft({ ...draft, employeeId: v })}
            opts={(emps.data || []).map((e) => ({ v: e.id, l: `${e.empCode} — ${e.fullName}` }))} />
          <Field label="Advance taken" type="number" v={draft.amount} on={(v) => setDraft({ ...draft, amount: v })} />
          <Field label="To be repaid in (instalments)" type="number" v={draft.installments} on={(v) => setDraft({ ...draft, installments: v })} />
          <Field label="Taken on" type="date" v={draft.takenOn} on={(v) => setDraft({ ...draft, takenOn: v })} />
        </div>
        <div className="fbar">
          <span style={{ fontSize: 12, color: 'var(--i2)' }}>
            {emp && emp.salary && emp.salary.gross != null ? `Current gross ${money(emp.salary.gross)}. ` : ''}
            {num(draft.amount) > 0 && num(draft.installments) >= 1 ? `${money(num(draft.amount) / num(draft.installments))} per month.` : ''}
          </span>
          <span style={{ flex: 1 }} />
          <input value={draft.note} placeholder="Note (optional)" aria-label="Advance note" onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          <button className="btn btn-g" onClick={add} disabled={busy}>＋ Record advance</button>
        </div>
      </div>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Advances <span className="tag tgr">{(list.data || []).length}</span></div>
          <label className="cb" style={{ fontSize: 12 }}><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /><span>Show repaid</span></label>
        </div>
        <Problem error={list.error} />
        <div className="pg-sub" style={{ marginTop: 0 }}>Balance instalments = what is still owed ÷ the instalment. The instalment is suggested on the month's salary (Salary processing), can be changed there, and is booked when the salary is paid.</div>
        <div className="tw sy" style={{ maxHeight: 420 }}>
          <table>
            <thead><tr>
              <th style={{ minWidth: 160 }}>Employee name</th><th style={{ textAlign: 'right' }}>Current gross</th>
              <th style={{ textAlign: 'right' }}>Advance taken</th><th style={{ textAlign: 'right', width: 130 }}>To be repaid in</th>
              <th style={{ textAlign: 'right' }}>Per month</th><th style={{ textAlign: 'right' }}>Repaid</th>
              <th style={{ textAlign: 'right' }}>Balance</th><th style={{ textAlign: 'right' }}>Balance instalments</th><th>Taken on</th><th>Status</th>
            </tr></thead>
            <tbody>
              {list.loading ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : (list.data || []).length === 0 ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No advances outstanding</td></tr>
                  : list.data.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 600 }}>{a.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{a.empCode}</span></td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{money(a.currentGross)}</td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{money(a.amount)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <input type="number" min="1" className="nospin" defaultValue={a.installments} disabled={a.status === 'Closed'}
                          aria-label={`Instalments for ${a.fullName}`} style={{ width: 70, height: 24, textAlign: 'right' }}
                          onBlur={(e) => setInstalments(a, e.target.value)} />
                      </td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{money(a.instalmentAmount)}</td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{money(a.repaid)}</td>
                      <td style={{ textAlign: 'right', fontSize: 11, fontWeight: 600 }}>{money(a.balance)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }} aria-label={`Balance instalments for ${a.fullName}`}>{a.balanceInstalments}</td>
                      <td style={{ fontSize: 11 }}>{a.takenOn ? fmtDate(a.takenOn) : '-'}</td>
                      <td><span className={'tag ' + (a.status === 'Closed' ? 'tgr' : 'ty')} style={{ fontSize: 9 }}>{a.status}</span></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── Increments & Bonus ─────────────────────────── */
function IncrementsAndBonus() {
  const [sub, setSub] = useState('increments');
  return (
    <>
      <div className="fbar" style={{ marginBottom: 8 }}>
        <button className={'btn ' + (sub === 'increments' ? 'btn-g' : 'btn-s')} onClick={() => setSub('increments')}>Increments</button>
        <button className={'btn ' + (sub === 'bonus' ? 'btn-g' : 'btn-s')} onClick={() => setSub('bonus')}>Bonus</button>
      </div>
      {sub === 'increments' ? <Increments /> : <Bonus />}
    </>
  );
}

function Increments() {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const [form, setForm] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const list = useHr(() => hrApi.listIncrements(), [], []);
  const desigs = useHr(() => hrApi.listDesignations({ active: 1 }), [], []);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  const row = (list.data || []).find((r) => String(r.employeeId) === String(selected)) || null;

  function edit(r) {
    setSelected(String(r.employeeId));
    setForm({
      designationId: r.designationId || '', joiningDate: r.joiningDate || '', joiningSalary: r.joiningGross ?? r.joiningSalary ?? '',
      lastIncrementAmount: r.lastIncrementAmount ?? '', lastIncrementDate: r.lastIncrementDate || '',
      revisedGross: r.currentGross ?? '', revisedSpecial: r.currentSpecial ?? '', revisedApb: r.currentApb ?? '', revisedCash: r.currentCash ?? '',
      effectiveFrom: today(), nextAppraisalDate: '',
    });
  }
  async function save() {
    if (!row) return;
    if (num(form.revisedGross) <= 0) { flash('r', 'Enter the revised gross salary.'); return; }
    if (!form.effectiveFrom) { flash('r', 'Say when the revised salary takes effect.'); return; }
    setBusy(true);
    try {
      await hrApi.addIncrement(row.employeeId, {
        designationId: form.designationId || undefined,
        revisedGross: Number(form.revisedGross), revisedSpecial: Number(form.revisedSpecial) || 0,
        revisedApb: Number(form.revisedApb) || 0, revisedCash: Number(form.revisedCash) || 0,
        effectiveFrom: form.effectiveFrom, nextAppraisalDate: form.nextAppraisalDate || undefined,
      });
      flash('g', `✅ Revised salary saved for ${row.fullName}, effective ${fmtDate(form.effectiveFrom)}.`);
      setForm(null); setSelected('');
      list.reload();
    } catch (e) { flash('r', err(e)); } finally { setBusy(false); }
  }
  const desigOpts = (desigs.data || []).map((d) => ({ v: d.id, l: `${d.title}${d.departmentName ? ' — ' + d.departmentName : ''}` }));

  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {form && row && (
        <div className="card">
          <div className="ctitle">Increment — {row.fullName}</div>
          <div className="g4">
            <Select label="Designation" v={form.designationId} on={(v) => setForm({ ...form, designationId: v })} opts={desigOpts} />
            <Field label="Employee joining date" type="date" v={form.joiningDate} on={() => {}} disabled />
            <Field label="Employee joining salary (gross)" v={form.joiningSalary === '' ? '' : money(form.joiningSalary)} on={() => {}} disabled />
            <Field label="Last increment amount" v={form.lastIncrementAmount === '' || form.lastIncrementAmount == null ? '-' : money(form.lastIncrementAmount)} on={() => {}} disabled />
            <Field label="Last increment date" v={form.lastIncrementDate ? fmtDate(form.lastIncrementDate) : '-'} on={() => {}} disabled />
          </div>
          <div className="tw" style={{ marginBottom: 8 }}>
            <table>
              <thead><tr><th></th><th style={{ textAlign: 'right' }}>Current</th><th style={{ textAlign: 'right', width: 200 }}>Revised</th></tr></thead>
              <tbody>
                {[['Gross salary', 'currentGross', 'revisedGross'], ['Special allowance', 'currentSpecial', 'revisedSpecial'], ['APB', 'currentApb', 'revisedApb'], ['Cash part', 'currentCash', 'revisedCash']].map(([label, cur, rev]) => (
                  <tr key={rev}>
                    <td style={{ fontWeight: 600 }}>{label}</td>
                    <td style={{ textAlign: 'right' }}>{money(row[cur])}</td>
                    <td style={{ textAlign: 'right' }}>
                      <input type="number" step="any" className="nospin" value={form[rev]} aria-label={`Revised ${label}`}
                        style={{ width: 160, height: 26, textAlign: 'right' }} onChange={(e) => setForm({ ...form, [rev]: e.target.value })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="g4" style={{ alignItems: 'end' }}>
            <Field label="Revised salary effective from *" type="date" v={form.effectiveFrom} on={(v) => setForm({ ...form, effectiveFrom: v })} />
            <Field label="Next increment due on" type="date" v={form.nextAppraisalDate} on={(v) => setForm({ ...form, nextAppraisalDate: v })} placeholder="a year later, if blank" />
            <div className="fg"><label>&nbsp;</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-s" onClick={() => { setForm(null); setSelected(''); }}>Cancel</button>
                <button className="btn btn-g" onClick={save} disabled={busy}>{busy ? 'Saving…' : '💾 Save'}</button>
              </div>
            </div>
          </div>
          <div className="pg-sub" style={{ marginTop: 0 }}>
            As soon as the effective-from date is reached, the revised salary is the one used for the month's salary and shown on every other page.
            {num(form.revisedGross) > 0 && num(row.currentGross) > 0 ? ` Increment: ${money(num(form.revisedGross) - num(row.currentGross))} a month on the gross.` : ''}
          </div>
        </div>
      )}

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Increments <span className="tag tgr">{(list.data || []).length}</span></div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={list.reload}>↻ Refresh</button>
        </div>
        <Problem error={list.error} />
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 340px)' }}>
          <table>
            <thead><tr>
              <th style={{ width: 30 }}></th><th style={{ minWidth: 150 }}>Employee name</th><th>Designation</th><th>Date of joining</th>
              <th style={{ textAlign: 'right' }}>Current gross</th><th>Last increment date</th><th style={{ textAlign: 'right' }}>Last increment amount</th>
              <th>Next increment due on</th><th style={{ width: 170 }}></th>
            </tr></thead>
            <tbody>
              {list.loading ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : (list.data || []).length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No employees</td></tr>
                  : list.data.map((r) => (
                    <tr key={r.employeeId} className={selected === String(r.employeeId) ? 'hi' : undefined}>
                      <td style={{ textAlign: 'center' }}>
                        <input type="radio" name="hr-inc" checked={selected === String(r.employeeId)} aria-label={`Select ${r.fullName} for increment`} onChange={() => setSelected(String(r.employeeId))} />
                      </td>
                      <td style={{ fontWeight: 600 }}>{r.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{r.empCode}</span>
                        {r.pendingIncrement ? <div style={{ fontSize: 10, color: '#B7770D' }}>revised to {money(r.pendingIncrement.gross ?? r.pendingIncrement.ctc)} from {fmtDate(r.pendingIncrement.effectiveFrom)}</div> : null}
                      </td>
                      <td style={{ fontSize: 11 }}>{nn(r.designation)}</td>
                      <td style={{ fontSize: 11 }}>{r.joiningDate ? fmtDate(r.joiningDate) : '-'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{r.currentGross != null ? money(r.currentGross) : r.currentCtc != null ? <span style={{ color: 'var(--i3)', fontWeight: 400 }} title="Only the old CTC is on file">CTC {money(r.currentCtc)}</span> : '-'}</td>
                      <td style={{ fontSize: 11 }}>{r.lastIncrementDate ? fmtDate(r.lastIncrementDate) : '-'}</td>
                      <td style={{ textAlign: 'right', fontSize: 11 }}>{r.lastIncrementAmount != null ? money(r.lastIncrementAmount) : '-'}</td>
                      <td style={{ fontSize: 11 }}>{r.nextIncrementDue ? <>{fmtDate(r.nextIncrementDue)} · {daysCell(daysSince(r.nextIncrementDue), { future: true })}</> : '-'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button className="btn btn-s" aria-label={`Edit increment for ${r.fullName}`} onClick={() => edit(r)}>✎ Edit</button>
                        <button className="btn btn-s" style={{ marginLeft: 4 }} aria-label={`Salary history for ${r.fullName}`} onClick={() => setHistoryFor(r)}>History</button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
      {historyFor && <SalaryHistory emp={historyFor} onClose={() => setHistoryFor(null)} />}
    </>
  );
}

/** "Salary history for each of the employees … if this opens a pop-up … that is fine." */
function SalaryHistory({ emp, onClose }) {
  const hist = useHr(() => hrApi.salaryHistory(emp.employeeId || emp.id), [emp.employeeId || emp.id], []);
  const rows = hist.data || [];
  return (
    <div style={ovlStyle} onClick={onClose}>
      <div style={sheetStyle} role="dialog" aria-modal="true" aria-label="Salary history" onClick={(ev) => ev.stopPropagation()}>
        <div className="fbar" style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>Salary history — {emp.fullName}</div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={onClose}>Close</button>
        </div>
        <Problem error={hist.error} />
        <div className="tw sy" style={{ maxHeight: 420 }}>
          <table>
            <thead><tr><th>#</th><th>What</th><th>Effective from</th><th style={{ textAlign: 'right' }}>Gross</th><th style={{ textAlign: 'right' }}>Special</th><th style={{ textAlign: 'right' }}>APB</th><th style={{ textAlign: 'right' }}>Cash</th><th style={{ textAlign: 'right' }}>Increment</th></tr></thead>
            <tbody>
              {hist.loading ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 14 }}>Loading…</td></tr>
                : rows.length === 0 ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No salary recorded yet</td></tr>
                  : rows.map((s, i) => (
                    <tr key={s.id || i}>
                      <td>{i + 1}</td>
                      <td style={{ fontSize: 11 }}>{s.kind === 'JOINING' || i === 0 ? 'At joining' : `Increment ${i}`}</td>
                      <td style={{ fontSize: 11 }}>{s.effectiveFrom ? fmtDate(s.effectiveFrom) : '-'}</td>
                      <td style={{ textAlign: 'right' }}>{s.gross != null ? money(s.gross) : s.ctc != null ? <span style={{ color: 'var(--i3)' }} title="Recorded as CTC before the gross-based salary">CTC {money(s.ctc)}</span> : '-'}</td>
                      <td style={{ textAlign: 'right' }}>{money(s.special)}</td>
                      <td style={{ textAlign: 'right' }}>{money(s.apb)}</td>
                      <td style={{ textAlign: 'right' }}>{money(s.monthlyCash)}</td>
                      <td style={{ textAlign: 'right', color: 'var(--g)' }}>{s.incrementAmount != null && s.kind !== 'JOINING' ? '+' + money(s.incrementAmount) : '-'}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Bonus() {
  const [msg, setMsg] = useState(null);
  // What this screen has saved since the list was fetched. The endpoint writes BOTH
  // fields at once, so typing an amount and then choosing the month must send the
  // amount that was just typed — not the zero the list was loaded with, which is
  // how a bonus silently reverted to 0 the moment the month was picked.
  const [edits, setEdits] = useState({});
  const list = useHr(() => hrApi.listBonus(), [], []);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  const rows = (list.data || []).map((r) => ({ ...r, ...(edits[r.employeeId] || {}) }));
  async function save(r, patch) {
    const cur = { ...r, ...(edits[r.employeeId] || {}) };
    const body = {
      annualBonus: num(patch.annualBonus ?? cur.annualBonus),
      payoutMonth: patch.payoutMonth !== undefined ? (patch.payoutMonth === '' ? null : Number(patch.payoutMonth)) : cur.payoutMonth,
    };
    setEdits((e) => ({ ...e, [r.employeeId]: { ...(e[r.employeeId] || {}), ...body } }));
    try {
      const saved = await hrApi.setBonus(r.employeeId, body);
      // The server works out paid / pending; take its answer back so the row agrees.
      if (saved && typeof saved === 'object') setEdits((e) => ({ ...e, [r.employeeId]: { ...(e[r.employeeId] || {}), ...saved } }));
      list.reload();
    } catch (e) { flash('r', err(e)); }
  }
  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Annual bonus <span className="tag tgr">{rows.length}</span></div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={list.reload}>↻ Refresh</button>
      </div>
      <div className="al al-y" style={{ fontSize: 12 }}>
        The annual performance bonus (APB) set on each salary is now paid under <b>Salary processing → APB</b>.
        The paid figures here come from salary runs before December 2026 and no longer change.
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <Problem error={list.error} />
      <div className="tw sy" style={{ maxHeight: 'calc(100vh - 340px)' }}>
        <table>
          <thead><tr>
            <th style={{ minWidth: 150 }}>Employee name</th><th>Department</th>
            <th style={{ textAlign: 'right', width: 140 }}>Annual bonus</th><th style={{ width: 150 }}>To be paid on</th>
            <th style={{ textAlign: 'right' }}>Annual bonus paid</th><th style={{ textAlign: 'right' }}>Annual bonus pending</th>
          </tr></thead>
          <tbody>
            {list.loading ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
              : rows.length === 0 ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No employees</td></tr>
                : rows.map((r) => (
                  <tr key={r.employeeId}>
                    <td style={{ fontWeight: 600 }}>{r.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{r.empCode}</span></td>
                    <td style={{ fontSize: 11 }}>{nn(r.department)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <input type="number" step="any" className="nospin" defaultValue={r.annualBonus ?? ''} key={`b-${r.annualBonus}`}
                        aria-label={`Annual bonus for ${r.fullName}`} style={{ width: 120, height: 24, textAlign: 'right' }}
                        onBlur={(e) => { if (String(e.target.value) !== String(r.annualBonus ?? '')) save(r, { annualBonus: e.target.value }); }} />
                    </td>
                    <td>
                      <select value={r.payoutMonth || ''} aria-label={`Bonus month for ${r.fullName}`} style={{ height: 24, fontSize: 11 }}
                        onChange={(e) => save(r, { payoutMonth: e.target.value })}>
                        <option value="">—</option>
                        {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                      </select>
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--g)' }}>{money(r.paid)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: num(r.pending) > 0 ? '#B7770D' : undefined }}>{money(r.pending)}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── Leave types (under Leave details) ─────────────────────────── */
export function LeaveTypes() {
  const list = useHr(() => hrApi.listLeaveTypes({ includeInactive: 1 }), [], []);
  const [name, setName] = useState('');
  const [daysDefault, setDaysDefault] = useState('');
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 3500); };
  async function add() {
    if (!name.trim()) return;
    try { await hrApi.createLeaveType({ name: name.trim(), defaultDays: Number(daysDefault) || 0 }); setName(''); setDaysDefault(''); list.reload(); flash('g', '✅ Leave type added.'); }
    catch (e) { flash('r', err(e)); }
  }
  async function toggle(t) { try { await hrApi.updateLeaveType(t.id, { active: !t.active }); list.reload(); } catch (e) { flash('r', err(e)); } }
  return (
    <div className="card">
      <div className="ctitle">Leave Types <span className="tag tgr">{(list.data || []).length}</span></div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="tw sy" style={{ maxHeight: 220 }}>
        <table>
          <thead><tr><th>Name</th><th style={{ width: 110, textAlign: 'right' }}>Default days</th><th style={{ width: 90, textAlign: 'center' }}>Active</th></tr></thead>
          <tbody>
            {(list.data || []).length === 0 ? <tr><td colSpan={3} style={{ textAlign: 'center', padding: 12, color: 'var(--i3)' }}>None yet</td></tr>
              : list.data.map((t) => (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td style={{ textAlign: 'right' }}>{inr(t.defaultDays)}</td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" checked={!!t.active} aria-label={`${t.name} active`} onChange={() => toggle(t)} /></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="fbar" style={{ marginTop: 8 }}>
        <input placeholder="e.g. Casual Leave" value={name} onChange={(e) => setName(e.target.value)} aria-label="New Leave Types" />
        <input type="number" min="0" placeholder="Default days" value={daysDefault} aria-label="Default days" style={{ width: 110 }} onChange={(e) => setDaysDefault(e.target.value)} />
        <button className="btn btn-s" onClick={add} disabled={!name.trim()}>＋ Add</button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Admin details ─────────────────────────── */
/** "3 of 4 back" next to the clearance button, from the employee row's equipment / access. */
function clearState(e) {
  const all = [...(e.assets || []).map((a) => !!a.returned), ...(e.access || []).map((a) => !!a.disabled)];
  if (!all.length) return <span style={{ fontSize: 10, color: 'var(--i3)', marginLeft: 6 }}>nothing to return</span>;
  const ok = all.filter(Boolean).length;
  return <span style={{ fontSize: 10, marginLeft: 6, fontWeight: 700, color: ok === all.length ? '#1e7e34' : '#b45309' }}>{ok === all.length ? '✓ all clear' : `${ok} of ${all.length} cleared`}</span>;
}

function Admin() {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(null);   // { emp, lastWorkingDay, leftReason }
  // Issues 7 §31: "Would need the left employees list also here" — the table can be
  // narrowed to the current or the left, and the left have a list of their own below.
  const [show, setShow] = useState('all');        // 'all' | 'current' | 'left'
  const emps = useHr(() => hrApi.listEmployees({}), [], []);
  const meta = useHr(() => hrApi.meta(), [], { leftReasons: [] });
  const flash = (t, text) => { setMsg({ t, text }); if (t === 'g') setTimeout(() => setMsg(null), 4000); };
  const reasons = meta.data.leftReasons && meta.data.leftReasons.length ? meta.data.leftReasons : ['Served notice period', 'Absconding', 'Asked to leave'];
  const isLeft = (e) => NOT_CURRENT.includes(e.status);
  const shown = (emps.data || []).filter((e) => (show === 'all' ? true : show === 'left' ? isLeft(e) : !isLeft(e)));
  const left = (emps.data || []).filter(isLeft).slice().sort((a, b) => String(b.exitDate || '').localeCompare(String(a.exitDate || '')));

  async function markCurrent(e) {
    setBusy(true);
    try { await hrApi.setExit(e.id, { left: false }); flash('g', `✅ ${e.fullName} is current again.`); emps.reload(); }
    catch (x) { flash('r', err(x)); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Current or left <span className="tag tgr">{shown.length}</span></div>
          <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show current or left employees">
            <option value="all">All employees</option>
            <option value="current">Current only</option>
            <option value="left">Left only</option>
          </select>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={emps.reload}>↻ Refresh</button>
        </div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <Problem error={emps.error} />
        {/* HRMS: marking as left is the exit checklist — equipment returned, logins
            disabled, every task handed over; the letters follow once all is Yes. */}
        {leaving && (
          <ExitChecklist emp={leaving.emp} reasons={reasons} onClose={() => setLeaving(null)}
            onDone={(r) => { emps.reload(); if (r && r.fullName) flash('g', `✅ ${r.fullName} marked as left.`); }} />
        )}
        <div className="tw sy" style={{ maxHeight: 'calc(100vh - 360px)' }}>
          <table>
            <thead><tr>
              <th style={{ minWidth: 160 }}>Employee</th><th>Department</th><th>Date of joining</th>
              <th style={{ width: 180 }}>Status</th><th>Last working day</th><th>Experience</th><th>Reason</th>
            </tr></thead>
            <tbody>
              {emps.loading ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
                : shown.length === 0 ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>No employees</td></tr>
                  : shown.map((e) => (
                    <tr key={e.id}>
                      <td style={{ fontWeight: 600 }}>{e.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{e.empCode}</span></td>
                      <td style={{ fontSize: 11 }}>{nn(e.department || e.departmentName)}</td>
                      <td style={{ fontSize: 11 }}>{e.joiningDate ? fmtDate(e.joiningDate) : '-'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                          <label className="cb"><input type="radio" name={`cur-${e.id}`} checked={!isLeft(e)} disabled={busy} aria-label={`${e.fullName} current`} onChange={() => markCurrent(e)} /><span>Current</span></label>
                          <label className="cb"><input type="radio" name={`cur-${e.id}`} checked={isLeft(e)} disabled={busy} aria-label={`${e.fullName} left`} onChange={() => setLeaving({ emp: e, lastWorkingDay: today(), leftReason: '' })} /><span>Left</span></label>
                        </div>
                      </td>
                      <td style={{ fontSize: 11 }}>{isLeft(e) && e.exitDate ? fmtDate(e.exitDate) : '-'}</td>
                      <td style={{ fontSize: 11 }}>{isLeft(e) ? experienceText(e.joiningDate, e.exitDate) : experienceText(e.joiningDate, null)}</td>
                      <td style={{ fontSize: 11 }}>{isLeft(e) ? (e.leftReason || e.status) : '-'}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card" aria-label="Left employees">
        <div className="ctitle">Left employees <span className="tag tgr">{left.length}</span></div>
        <div className="pg-sub" style={{ marginTop: 0 }}>Everyone no longer with the company — latest leaver first, with the last working day, the experience they left with and the reason.</div>
        <div className="tw sy" style={{ maxHeight: 320 }}>
          <table>
            <thead><tr>
              <th style={{ minWidth: 160 }}>Employee</th><th>Department</th><th>Designation</th><th>Date of joining</th>
              <th>Last working day</th><th>Experience</th><th>Reason</th><th>Status</th><th>Exit clearance</th>
            </tr></thead>
            <tbody>
              {left.length === 0 ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>Nobody has left</td></tr>
                : left.map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 600 }}>{e.fullName} <span className="tag tb" style={{ fontSize: 9, marginLeft: 4 }}>{e.empCode}</span></td>
                    <td style={{ fontSize: 11 }}>{nn(e.department || e.departmentName)}</td>
                    <td style={{ fontSize: 11 }}>{nn(e.designation)}</td>
                    <td style={{ fontSize: 11 }}>{e.joiningDate ? fmtDate(e.joiningDate) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{e.exitDate ? fmtDate(e.exitDate) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{experienceText(e.joiningDate, e.exitDate)}</td>
                    <td style={{ fontSize: 11 }}>{e.leftReason || '-'}</td>
                    <td><span className="tag tr" style={{ fontSize: 9 }}>{e.status}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <ClearanceButton emp={e} onChanged={emps.reload} />
                      {clearState(e)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      <Audit />
    </>
  );
}

/**
 * Issues 7 §29-30: "The details are being shown in the code format." The audit
 * details arrive as the JSON the server logged; this turns them into plain words —
 * "Title: Executive Assistant · Department: HO · Active: no" — and leaves anything
 * it cannot read as it was.
 */
export function auditDetailsText(details) {
  let d = details;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return d; } }
  if (d == null) return '';
  if (Array.isArray(d)) return d.map(auditDetailsText).join('; ');
  if (typeof d !== 'object') return String(d);
  const SKIP = new Set(['id', 'employeeId', 'departmentId', 'designationId', 'reportingManagerId', 'createdBy', 'createdAt', 'updatedBy', 'updatedAt',
    'daysSinceJoining', 'daysToNextAppraisal', 'docs', 'documents', 'salaryHistory', 'leaveRequests', 'leaveBalance', 'pendingSalary']);
  const LABEL = {
    title: 'Title', departmentName: 'Department', department: 'Department', designation: 'Designation', active: 'Active',
    fullName: 'Name', empCode: 'Employee ID', firstName: 'First name', lastName: 'Last name', workLocation: 'Work location',
    employmentType: 'Employment type', joiningDate: 'Joined', exitDate: 'Last working day', leftReason: 'Reason', status: 'Status',
    ctc: 'CTC', takeHome: 'Take-home', monthlyCash: 'Monthly cash', apb: 'APB', esi: 'ESI', pf: 'PF', pt: 'PT', insurance: 'Insurance',
    effectiveFrom: 'Effective from', kind: 'Kind', amount: 'Amount', from: 'From', to: 'To', mobile: 'Mobile', email: 'Email',
    reportingManager: 'Reports to', leavesEntitled: 'Leaves', payMonth: 'Month', month: 'Month', note: 'Note', remarks: 'Remarks',
    days: 'Days', leaveType: 'Leave type', reason: 'Reason', comment: 'Comment', docType: 'Document', name: 'Name',
  };
  const word = (k) => LABEL[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  const val = (v) => (v === true ? 'yes' : v === false ? 'no' : v == null || v === '' ? '—' : typeof v === 'object' ? auditDetailsText(v) : String(v));
  return Object.entries(d)
    .filter(([k, v]) => !SKIP.has(k) && v !== null && v !== '' && !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0))
    .map(([k, v]) => `${word(k)}: ${val(v)}`)
    .join(' · ');
}

/* ─────────────────────────── Audit ─────────────────────────── */
function Audit() {
  const [type, setType] = useState('');
  const { data, loading, error } = useHr(() => hrApi.audit({ limit: 200, ...(type ? { entityType: type } : {}) }), [type], []);
  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>HR Audit — who changed what</div>
        <span style={{ flex: 1 }} />
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter audit by entity">
          <option value="">All entities</option>
          {['EMPLOYEE', 'SALARY', 'ADVANCE', 'BONUS', 'PAYROLL', 'LEAVE_REQUEST', 'DESIGNATION', 'LEAVE_TYPE', 'DOCUMENT'].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <Problem error={error} />
      <div className="tw sy" style={{ maxHeight: 360 }}>
        <table>
          <thead><tr><th style={{ width: 150 }}>When</th><th>Actor</th><th>Entity</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={5} style={{ textAlign: 'center', padding: 16 }}>Loading…</td></tr>
              : (data || []).length === 0 ? <tr><td colSpan={5} style={{ textAlign: 'center', padding: 16, color: 'var(--i3)' }}>Nothing recorded yet</td></tr>
                : data.map((a, i) => (
                  <tr key={a.id || i}>
                    <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{String(a.createdAt || a.ts || '').replace('T', ' ').slice(0, 19)}</td>
                    <td style={{ fontSize: 11 }}>{a.actor || '-'}</td>
                    <td style={{ fontSize: 11 }}>{a.entityType}{a.entityId ? ' #' + a.entityId : ''}</td>
                    <td><span className="tag tb" style={{ fontSize: 10 }}>{a.action}</span></td>
                    <td style={{ fontSize: 11, whiteSpace: 'normal', wordBreak: 'break-word', maxWidth: 480 }} title={typeof a.details === 'string' ? a.details : JSON.stringify(a.details || {})}>
                      {auditDetailsText(a.details) || '—'}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

