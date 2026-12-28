import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './harness.jsx';
import MyTasks from '../pages/MyTasks.jsx';
import Shell from '../components/Shell.jsx';
import Coordinator from '../pages/Coordinator.jsx';
import EmployeesScores from '../components/EmployeesScores.jsx';
import { bandOf } from '../components/TaskScore.jsx';
import { landingPath, canAccess, ROLE_LABEL } from '../lib/roles.js';
import { resetTaskLink } from '../lib/taskLink.js';

// HRMS (Dec 2026) — the task desk: the employee's own page (checklist + delegated tasks,
// the score, the 12-week goal), the reporting manager's team tab, the coordinator's
// colour board and the Super Admin's Employees tab. The harness serves /api/tasks/**
// from the `tasks` fixture, the way TaskController answers.

afterEach(() => { vi.restoreAllMocks(); resetTaskLink(); });

const ME = {
  linked: true, reportees: 0, goalEligible: false,
  employee: { id: 1, fullName: 'Asha Rao', empCode: 'E-001', designation: 'Supervisor', department: 'Production' },
};
const occ = (o) => ({
  taskId: 11, dueDate: '2026-12-22', title: 'Check the boiler pressure', howTo: 'Photo of the gauge in the plant group', typeLabel: 'Checklist',
  frequencyLabel: 'Daily', dueTime: '10:00', status: 'PENDING', canMark: true, ...o,
});
const SCORE = {
  from: '2026-12-21', to: '2026-12-27',
  rows: [
    { type: 'CHECKLIST', label: 'Checklist', due: 10, onTime: 8, late: 1, missed: 1, onTimePct: 80, completionPct: 90, latePct: 10, notDonePct: 10 },
    { type: 'DELEGATED', label: 'Delegated', due: 2, onTime: 2, late: 0, missed: 0, onTimePct: 100, completionPct: 100, latePct: 0, notDonePct: 0 },
  ],
  total: { type: 'TOTAL', label: 'Total', due: 12, onTime: 10, late: 1, missed: 1, onTimePct: 83.3, completionPct: 91.7, latePct: 8.3, notDonePct: 8.3 },
};
const board = (over = {}) => ({
  today: '2026-12-22',
  todays: [occ(), occ({ taskId: 12, title: 'Send the dispatch plan', howTo: 'Mail to the planner', typeLabel: 'Delegated', frequencyLabel: 'Weekly', dueTime: '17:00', assignedBy: 'Dev Manager' })],
  overdue: [], upcoming: [],
  nudges: [{ taskId: 13, dueDate: '2026-12-23', message: 'Tomorrow you have this monthly task due: Calibrate the scale' }],
  score: SCORE,
  ...over,
});
const openTasks = (tasks, opts = {}) => renderApp(<MyTasks />, { role: 'employee', user: 'asha', tasks, ...opts });

describe('HRMS — logins', () => {
  it('lands an employee on their task page and a coordinator on the task board', () => {
    expect(landingPath('employee')).toBe('/tasks');
    expect(landingPath('coordinator')).toBe('/coordinator');
    expect(ROLE_LABEL.employee).toBe('Employee');
    expect(ROLE_LABEL.coordinator).toBe('Coordinator');
  });
  it('opens the task page to every login, and the task board to the coordinator, HR and the Super Admin', () => {
    ['employee', 'pm', 'hr', 'superadmin'].forEach((r) => expect(canAccess(r, '/tasks')).toBe(true));
    expect(canAccess('coordinator', '/coordinator')).toBe(true);
    expect(canAccess('hr', '/coordinator')).toBe(true);
    expect(canAccess('superadmin', '/coordinator')).toBe(true);
    expect(canAccess('employee', '/coordinator')).toBe(false);
    expect(canAccess('employee', '/hr')).toBe(false);
  });
});

describe('HRMS — My tasks', () => {
  it('tells a login that is not linked to an employee what to ask HR for', async () => {
    openTasks(null);
    expect(await screen.findByText(/not linked to an employee record yet/)).toBeInTheDocument();
    expect(screen.getByText('Task page login')).toBeInTheDocument();
  });

  it('shows today\'s checklist and delegated tasks, the nudge for tomorrow, and the score on time first', async () => {
    openTasks({ me: ME, board: board() });
    expect(await screen.findByText('Hello, Asha Rao')).toBeInTheDocument();
    expect(await screen.findByText('Check the boiler pressure')).toBeInTheDocument();
    expect(screen.getByText('Photo of the gauge in the plant group')).toBeInTheDocument();
    expect(screen.getByText('Send the dispatch plan')).toBeInTheDocument();
    expect(screen.getByText('Delegated')).toBeInTheDocument();
    expect(screen.getByText(/from Dev Manager/)).toBeInTheDocument();
    expect(screen.getByText('Tomorrow you have this monthly task due: Calibrate the scale')).toBeInTheDocument();
    // the on-time % is the score (83% → orange band); completion sits beside it, smaller
    const badge = screen.getByLabelText('Open the score breakdown');
    expect(badge).toHaveTextContent('83%');
    expect(badge).toHaveTextContent('92% done');
    expect(bandOf(83.3)).toBe('orange');
    expect(bandOf(90)).toBe('green');
    expect(bandOf(74.9)).toBe('red');
  });

  it('says "Wow you completed this task on time today" when it is done in time', async () => {
    const { saved } = openTasks({ me: ME, board: board() });
    await userEvent.click(await screen.findByLabelText('Mark done: Check the boiler pressure'));
    await waitFor(() => expect(saved.some((x) => x.tasksPath === 'done')).toBe(true));
    expect(saved.find((x) => x.tasksPath === 'done').body).toEqual({ taskId: 11, dueDate: '2026-12-22' });
    expect(await screen.findByRole('status')).toHaveTextContent('Wow you completed this task on time today');
    await waitFor(() => expect(screen.getByText('✓ Done on time')).toBeInTheDocument());
  });

  it('gives the delay in minutes when it is done late', async () => {
    openTasks({
      me: ME, board: board(),
      doneResponse: { onTime: false, delayMin: 45, message: 'You completed this task with a delay of 45 minutes today. Try to complete it on time tomorrow.' },
    });
    await userEvent.click(await screen.findByLabelText('Mark done: Check the boiler pressure'));
    expect(await screen.findByRole('status')).toHaveTextContent('You completed this task with a delay of 45 minutes today. Try to complete it on time tomorrow.');
    await waitFor(() => expect(screen.getByText('✓ Done 45 min late')).toBeInTheDocument());
  });

  it('lists what is still open from earlier with its date', async () => {
    openTasks({ me: ME, board: board({ overdue: [occ({ dueDate: '2026-12-21', status: 'OVERDUE', lateByMin: 1500 })] }) });
    expect(await screen.findByText('Still open from earlier')).toBeInTheDocument();
    expect(screen.getByLabelText('Mark done: Check the boiler pressure (2026-12-21)')).toBeEnabled();
    expect(screen.getByText('Late by 1 day 1 h')).toBeInTheDocument();
  });

  it('opens the score breakdown — on time, late, not done, completion — and other periods', async () => {
    const tasks = { me: ME, board: board(), score: SCORE, scoreCalls: [] };
    openTasks(tasks);
    await userEvent.click(await screen.findByLabelText('Open the score breakdown'));
    const dlg = await screen.findByRole('dialog', { name: 'Score breakdown' });
    await waitFor(() => expect(within(dlg).getByText('On time (score)')).toBeInTheDocument());
    ['Done late', 'Not done', 'Completion'].forEach((t) => expect(within(dlg).getByText(t)).toBeInTheDocument());
    const rows = within(dlg).getAllByRole('row').map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent));
    expect(rows.filter((r) => r.length)[0].slice(0, 5)).toEqual(['Checklist', '10', '8', '1', '1']);
    expect(tasks.scoreCalls[0]).toBe('score?period=THIS_WEEK');
    await userEvent.selectOptions(within(dlg).getByLabelText('Score period'), 'LAST_MONTH');
    await waitFor(() => expect(tasks.scoreCalls).toContain('score?period=LAST_MONTH'));
    await userEvent.click(within(dlg).getByLabelText('Previous week'));
    await waitFor(() => expect(tasks.scoreCalls.some((c) => /period=CUSTOM&from=2026-12-14&to=2026-12-20/.test(c))).toBe(true));
  });
});

describe('HRMS — the reporting manager', () => {
  const team = () => ({
    reportees: [
      { id: 2, fullName: 'Ravi Kumar', empCode: 'E-002', department: 'Production', designation: 'Operator', score: { onTimePct: 95, completionPct: 100 } },
      { id: 4, fullName: 'Meena S', empCode: 'E-004', department: 'Production', designation: 'Helper', score: { onTimePct: 60, completionPct: 80 } },
    ],
    delegated: [
      { id: 501, employeeId: 2, employeeName: 'Ravi Kumar', title: 'Count the cores', howTo: 'Sheet signed', typeLabel: 'Delegated', frequencyLabel: 'Weekly', nextDue: '2026-12-26', dueTime: '16:00', status: 'ACTIVE' },
    ],
  });

  it('sees each reportee\'s score and delegates an ad hoc task with a date and time', async () => {
    const { saved } = openTasks({ me: { ...ME, reportees: 2 }, board: board(), team: team() });
    await userEvent.click(await screen.findByText('👥 My team (2)'));
    expect(await screen.findByLabelText('Delegate to Ravi Kumar')).toBeInTheDocument();
    const scores = screen.getAllByLabelText('Open the score breakdown').map((b) => b.textContent);
    expect(scores).toEqual(expect.arrayContaining([expect.stringContaining('95%'), expect.stringContaining('60%')]));
    await userEvent.click(screen.getByLabelText('Delegate to Meena S'));
    await userEvent.type(screen.getByLabelText('What is to be done *'), 'Clean the slitter');
    await userEvent.type(screen.getByLabelText(/How it should be done/), 'Before / after photos');
    await userEvent.click(screen.getByLabelText('Ad hoc (one time)'));
    expect(screen.queryByLabelText('How often *')).toBeNull();
    fireEvent.change(screen.getByLabelText('Due on *'), { target: { value: '2026-12-24' } });
    fireEvent.change(screen.getByLabelText('Done by (time)'), { target: { value: '15:00' } });
    await userEvent.click(screen.getByText(/Delegate task/));
    await waitFor(() => expect(saved.some((x) => x.tasksPath === 'delegate')).toBe(true));
    expect(saved.find((x) => x.tasksPath === 'delegate').body).toEqual({
      title: 'Clean the slitter', howTo: 'Before / after photos', adhoc: true, dueTime: '15:00', startDate: '2026-12-24', employeeId: 4,
    });
    expect(await screen.findByText(/Delegated to Meena S/)).toBeInTheDocument();
  });

  it('cancels a delegated task with a reason', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('Not needed this month');
    const { saved } = openTasks({ me: { ...ME, reportees: 2 }, board: board(), team: team() });
    await userEvent.click(await screen.findByText('👥 My team (2)'));
    await userEvent.click(await screen.findByLabelText('Cancel Count the cores'));
    await waitFor(() => expect(saved.some((x) => x.tasksPath === '501/cancel')).toBe(true));
    expect(saved.find((x) => x.tasksPath === '501/cancel').body).toEqual({ reason: 'Not needed this month' });
  });
});

describe('HRMS — 12 week goal', () => {
  const page = (cycle = {}) => ({
    eligible: true,
    cycle: { id: 7, weekOneMonday: '2026-12-14', endDate: '2027-03-07', currentWeek: 2, editable: false, editBlock: 'Goals and tactics can be changed on Mondays only.',
      scoringOpen: false, scoreBlock: 'The week is scored on Saturday.', ...cycle },
    professional: { overall: 75, currentWeekScore: null, weeks: [{ week: 1, score: 75 }] },
    personal: { overall: 50, weeks: [{ week: 1, score: 50 }] },
    goals: [{ id: 21, seq: 1, title: 'Win 3 export customers', type: 'PROFESSIONAL',
      tactics: [{ id: 31, title: 'Call 10 prospects', dueLabel: 'Every week', lag: false }, { id: 32, title: 'Close one order', dueLabel: 'Week 4', lag: true }] }],
    history: [],
  });

  it('shows the tab only to an eligible employee, with the professional and the personal score apart', async () => {
    openTasks({ me: { ...ME, goalEligible: true }, board: board({ goal: { cycleId: 7, currentWeek: 2, overall: 75 } }), goals: page() });
    expect(await screen.findByLabelText('12-week goal score')).toHaveTextContent('75%');
    await userEvent.click(screen.getByText('🎯 12 week goal'));
    expect(await screen.findByLabelText('Professional 12-week score')).toHaveTextContent('75%');
    expect(screen.getByLabelText('Personal 12-week score')).toHaveTextContent('50%');
    expect(screen.getByText('Win 3 export customers')).toBeInTheDocument();
    // not Monday → frozen; not Saturday → no scoring
    expect(screen.getByText(/Goals and tactics can be changed on Mondays only/)).toBeInTheDocument();
    expect(screen.queryByLabelText('New goal')).toBeNull();
    expect(screen.getByText(/Score for this week/).closest('button')).toBeDisabled();
  });

  it('scores the week on Saturday — yes / no per tactic → "x of y = z%"', async () => {
    const { saved } = openTasks({
      me: { ...ME, goalEligible: true }, board: board(),
      goals: page({ scoringOpen: true }),
      weekCard: { week: 2, tactics: [
        { id: 31, goalTitle: 'Win 3 export customers', title: 'Call 10 prospects', goalType: 'PROFESSIONAL' },
        { id: 33, goalTitle: 'Run 5 km', title: 'Run twice a week', goalType: 'PERSONAL' },
        { id: 34, goalTitle: 'Win 3 export customers', title: 'Send samples', goalType: 'PROFESSIONAL' },
        { id: 35, goalTitle: 'Win 3 export customers', title: 'Visit the expo', goalType: 'PROFESSIONAL' },
      ] },
    });
    await userEvent.click(await screen.findByText('🎯 12 week goal'));
    await userEvent.click(await screen.findByText(/Score for this week/));
    const dlg = await screen.findByRole('dialog', { name: 'Score this week' });
    const answer = async (title, yes) => userEvent.click(within(within(dlg).getByRole('radiogroup', { name: `Done: ${title}` })).getByLabelText(yes ? '✅ Yes' : '❌ No'));
    await answer('Call 10 prospects', true);
    await userEvent.click(within(dlg).getByText(/Save week score/));
    expect(within(dlg).getByText('Answer yes or no for every tactic.')).toBeInTheDocument();
    await answer('Run twice a week', true);
    await answer('Send samples', true);
    await answer('Visit the expo', false);
    expect(within(dlg).getByText('3 of 4 = 75%')).toBeInTheDocument();
    await userEvent.click(within(dlg).getByText(/Save week score/));
    await waitFor(() => expect(saved.some((x) => x.tasksPath === 'goals/week')).toBe(true));
    expect(saved.find((x) => x.tasksPath === 'goals/week').body).toEqual({ answers: [
      { tacticId: 31, done: true }, { tacticId: 33, done: true }, { tacticId: 34, done: true }, { tacticId: 35, done: false },
    ] });
  });
});

describe('HRMS — coordinator', () => {
  const coord = () => ({
    departments: [{ id: 10, name: 'Production' }, { id: 11, name: 'QC' }],
    counts: { red: 1, orange: 1, yellow: 1, green: 1 },
    items: [
      { taskId: 1, dueDate: '2026-12-21', employeeId: 2, employeeName: 'Ravi Kumar', department: 'Production', title: 'Count the cores', typeLabel: 'Delegated', frequencyLabel: 'Weekly', colour: 'red', lateByMin: 90 },
      { taskId: 2, dueDate: '2026-12-22', employeeId: 1, employeeName: 'Asha Rao', department: 'Production', title: 'Check the boiler pressure', typeLabel: 'Checklist', frequencyLabel: 'Daily', colour: 'orange' },
      { taskId: 3, dueDate: '2026-12-24', employeeId: 3, employeeName: 'Dev Manager', department: 'QC', title: 'Calibrate the scale', typeLabel: 'Checklist', frequencyLabel: 'Monthly', colour: 'yellow' },
      { taskId: 4, dueDate: '2026-12-22', employeeId: 3, employeeName: 'Dev Manager', department: 'QC', title: 'Sign the QC register', typeLabel: 'Checklist', frequencyLabel: 'Daily', colour: 'green', onTime: true },
    ],
  });

  it('colours every task: red delayed, orange nearing the deadline, yellow in the next 3 days, green done', async () => {
    renderApp(<Coordinator />, { role: 'coordinator', user: 'coord', tasks: { coordinator: coord() } });
    expect(await screen.findByText('Count the cores')).toBeInTheDocument();
    expect(screen.getByText('1 h 30 min overdue')).toBeInTheDocument();
    expect(screen.getByText('Due soon')).toBeInTheDocument();
    expect(screen.getByText('Coming up')).toBeInTheDocument();
    expect(screen.getByText('✓ On time')).toBeInTheDocument();
    expect([...screen.getByLabelText('Department').options].map((o) => o.textContent)).toEqual(['All departments', 'Production', 'QC']);
    // a colour tile narrows the list to that colour
    await userEvent.click(screen.getByText('Delayed — not done').closest('button'));
    expect(screen.getByText('Count the cores')).toBeInTheDocument();
    expect(screen.queryByText('Calibrate the scale')).toBeNull();
  });
});

describe('HRMS — Super Admin Employees tab', () => {
  const list = () => ([
    { id: 1, fullName: 'Asha Rao', empCode: 'E-001', department: 'Production', designation: 'Supervisor', reportingManager: 'Dev Manager', liveTasks: 3,
      week: { total: { onTimePct: 92, completionPct: 100 } }, tillDate: { total: { onTimePct: 88, completionPct: 95 } },
      goalEligible: true, goal: { weekScore: 75, overall: 80 } },
    { id: 2, fullName: 'Ravi Kumar', empCode: 'E-002', department: 'Production', designation: 'Operator', liveTasks: 1,
      week: { total: { onTimePct: 60, completionPct: 70 } }, tillDate: { total: { onTimePct: 70, completionPct: 80 } }, goalEligible: false },
  ]);
  const detail = () => ({
    1: {
      employee: { id: 1, goalEligible: true },
      tasks: [{ id: 3001, employeeId: 1, employeeName: 'Asha Rao', title: 'Check the boiler pressure', howTo: 'Photo of the gauge', kind: 'CHECKLIST', typeLabel: 'Checklist',
        frequency: 'DAILY', frequencyLabel: 'Daily', dueTime: '10:00', nextDue: '2026-12-22', startDate: '2026-12-01' }],
      scores: { THIS_WEEK: { total: { onTimePct: 92, completionPct: 100, due: 12, missed: 0 } }, TILL_DATE: { total: { onTimePct: 88, completionPct: 95, due: 80, missed: 4 } } },
      goals: {
        eligible: true, cycle: { id: 7, currentWeek: 2, startDate: '2026-12-14' },
        professional: { overall: 80, currentWeekScore: 75, weeks: [{ week: 1, score: 80 }] },
        goals: [{ id: 21, seq: 1, title: 'Win 3 export customers', overall: 80, tactics: [{ id: 31, title: 'Call 10 prospects', dueLabel: 'Every week', lag: false }] }],
        effort: [{ goalId: 21, leadDone: 4, lagDone: 2, lagDue: 3, leadPerLag: 2 }],
        history: [],
      },
    },
  });

  it('lists every employee with the week\'s score, the score till date and the 12-week scores', async () => {
    renderApp(<EmployeesScores />, { role: 'superadmin', user: 'sadmin', tasks: { adminEmployees: list() } });
    const row = (await screen.findByLabelText('Select Asha Rao')).closest('tr');
    expect(row).toHaveTextContent('92%');
    expect(row).toHaveTextContent('88%');
    expect(row).toHaveTextContent('75%');
    expect(row).toHaveTextContent('80%');
    expect(screen.getByLabelText('Select Ravi Kumar').closest('tr')).toHaveTextContent('not on a goal');
  });

  it('opens the picked employee: their tasks to edit, the scores over time and the goals with the lead effort', async () => {
    const { saved } = renderApp(<EmployeesScores />, { role: 'superadmin', user: 'sadmin', tasks: { adminEmployees: list(), adminEmployee: detail() }, hr: { employees: [], tasks: [] } });
    await userEvent.click(await screen.findByLabelText('Select Asha Rao'));
    expect(await screen.findByText('Check the boiler pressure')).toBeInTheDocument();
    expect(screen.getAllByText('Till date').length).toBe(2);   // the list's column and the detail's tile
    expect(screen.getByText('Goal 1: Win 3 export customers')).toBeInTheDocument();
    expect(screen.getByText(/Lead effort per win/).closest('span')).toHaveTextContent('2 (4 leads done · 2 of 3 wins)');
    await userEvent.click(screen.getByLabelText('Edit Check the boiler pressure'));
    const dlg = await screen.findByRole('dialog', { name: 'Edit task' });
    fireEvent.change(within(dlg).getByLabelText('Done by (time) *'), { target: { value: '09:30' } });
    await userEvent.click(within(dlg).getByText(/Save/));
    await waitFor(() => expect(saved.some((x) => x.hrPath === 'tasks/3001' && x.method === 'PUT')).toBe(true));
    expect(saved.find((x) => x.hrPath === 'tasks/3001').body).toMatchObject({ dueTime: '09:30', frequency: 'DAILY', startDate: '2026-12-01' });
  });
});

// Client feedback 25.12: a Sales / Marketing employee's login is a sales user. Once HR
// links it, the Sales login's own top bar offers their task page beside Sales Rep.
describe('HRMS — a sales employee\'s tasks from the Sales login', () => {
  const openShell = (tasks) => renderApp(<Shell />, { role: 'sales', repId: 'R1', user: 'divya', tasks, route: '/rep' });

  it('shows ✅ My tasks in the Sales login\'s bar once HR linked it', async () => {
    openShell({ me: { ...ME, employee: { ...ME.employee, fullName: 'Divya Sharma', department: 'Sales & Marketing' } } });
    expect(await screen.findByRole('button', { name: '✅ My tasks' })).toBeInTheDocument();
  });

  it('shows no task link for a sales login HR has not linked', async () => {
    openShell({ me: { linked: false } });
    await screen.findByRole('button', { name: /Sign Out/i });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('button', { name: '✅ My tasks' })).toBeNull();
  });
});
