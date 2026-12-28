import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

// Client 15.12: Daily Production Report – Printing (BLM/PRD/F/05) on a printing production order.

let USER = 'plant1';
let PERMS = ['PO_EXECUTE'];
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: USER, role: 'plant', realRole: 'plant' }) }));

import DailyReportPrinting, { reportTotals } from '../pages/ops/DailyReportPrinting.jsx';
import { dailyForm } from '../lib/dailyReport.js';

const res = (body, status = 200) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

const CODES = {
  docNo: 'BLM/PRD/F/05', shifts: ['A', 'B', 'G'],
  wastage: { setup: 'Set up', shadeVariation: 'Shade variation', unprint: 'Unprint', splicing: 'Splicing', powerFail: 'Power fail', trial: 'Trial', marketing: 'Marketing' },
  downtime: { 1: 'MakeReady', 2: 'Setting', 3: 'Shade Matching', 10: 'Lunch / Tea / Washroom' },
  flags: { OF: 'Off Register', OS: 'Off Shade', MS: 'Machine Stop', SJ: 'Splice Joint', IM: 'Ink Missing' },
};
const PO = { id: 4, poNo: 'OPO-000004-01', so: '26/5', spec: 'A1339', operationKey: 'PRINTING_2A', department: 'Printing', status: 'RUNNING',
  prodNo: 'BLM/Prod/26/001', splitNo: 1, splitOf: 2, customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', orderQty: 600 };
const totals0 = { inputKg: 120, inputMetres: 0, outputKg: 0, outputMetres: 0, wastageKg: 0, balanceKg: 120, outputRolls: 0, defectiveRolls: 0, downtimeMin: 0, powerUnits: null, jobMinutes: null };
let REPORT;
const draft = () => ({
  id: 7, poId: 4, reportDate: '2026-12-15', shift: 'B', machineId: 9, machineCode: 'PR1', machineName: 'Soma CI', status: 'DRAFT', version: 0,
  jobStart: null, jobEnd: null, powerStart: null, powerEnd: null, machineSpeed: null, meters: null, substrate: 'CC PET', widthMm: 600, thicknessMic: 12, treatment: null,
  wastage: {}, downtime: [], inks: [{ station: '1', color: 'WHITE', anilox: '5.0', viscosity: '18 s' }], team: [],
  inputs: [{ rowNo: 1, rollUnitId: 3, rollLabel: 'FR-11', weightKg: 120, metres: null, start: null, end: null }], outputs: [],
  totals: totals0, po: PO, preparedBy: null, checkedBy: null, approvedBy: null,
});

let calls;
function installFetch(list) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method, url: u, body });
    if (u.startsWith('/api/v6/me')) return res({ user: USER, role: 'plant', permissions: PERMS });
    if (u.startsWith('/api/v6/daily-reports/codes')) return res(CODES);
    if (u === '/api/v6/operation-pos/4/daily-reports' && method === 'GET') return res(list());
    if (u === '/api/v6/operation-pos/4/daily-reports' && method === 'POST') { REPORT = draft(); return res(REPORT); }
    if (u === '/api/v6/daily-reports/7' && method === 'PUT') {
      REPORT = { ...REPORT, ...body, version: REPORT.version + 1, totals: { ...totals0, outputKg: 100, balanceKg: 20 } };
      return res(REPORT);
    }
    if (u === '/api/v6/daily-reports/7/submit') { REPORT = { ...REPORT, status: 'SUBMITTED', preparedBy: 'plant1' }; return res(REPORT); }
    if (u === '/api/v6/daily-reports/7/check') { REPORT = { ...REPORT, status: 'CHECKED', checkedBy: USER }; return res(REPORT); }
    if (u === '/api/v6/daily-reports/7') return res(REPORT);
    return res([]);
  });
}
const summary = (r) => ({ id: r.id, reportDate: r.reportDate, shift: r.shift, status: r.status, totals: r.totals });

describe('Daily Production Report – Printing', () => {
  beforeEach(() => { USER = 'plant1'; PERMS = ['PO_EXECUTE']; REPORT = null; });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('each department gets its own form; a department without one gets none', () => {
    const code = (p) => (dailyForm(p) || {}).code;
    expect(code({ operationKey: 'PRINTING_2A' })).toBe('PRINTING');
    expect(code({ operationKey: 'X', department: 'Printing' })).toBe('PRINTING');
    expect(code({ operationKey: 'LAMINATION', department: 'Lamination' })).toBe('LAMINATION');
    expect(code({ operationKey: 'BLOWING' })).toBe('BLOWN');
    expect(code({ operationKey: 'SLITTING' })).toBe('SLITTING');
    expect(code({ operationKey: 'POUCHING' })).toBe('POUCHING');
    expect(code({ operationKey: 'STAY FRESH', department: 'Stay Fresh' })).toBeUndefined();
  });

  it('adds up like the paper form: balance = input − output − wastage, flagged rolls are defective, night shifts cross midnight', () => {
    const t = reportTotals({
      inputs: [{ weightKg: '500', metres: '6000' }, { weightKg: '400', metres: '6000' }],
      outputs: [{ rollLabel: 'P-01', weightKg: '400', metres: '5300', flag: '' }, { rollLabel: 'P-02', weightKg: '380', flag: 'OF' }],
      wastage: { setup: '40', splicing: '5' }, downtime: [{ minutes: '30' }, { minutes: '30' }],
      powerStart: '1200', powerEnd: '1350', jobStart: '22:00', jobEnd: '05:30',
    });
    expect(t.inputKg).toBe(900);
    expect(t.outputKg).toBe(780);
    expect(t.wastageKg).toBe(45);
    expect(t.balanceKg).toBe(75);
    expect(t.defectiveRolls).toBe(1);
    expect(t.downtimeMin).toBe(60);
    expect(t.powerUnits).toBe(150);
    expect(t.jobMinutes).toBe(450);
  });

  it('starts a report for a date and shift, pre-filled with the issued roll, then saves and submits the form', async () => {
    installFetch(() => (REPORT ? [summary(REPORT)] : []));
    render(<DailyReportPrinting p={PO} />);
    expect(await screen.findByText('No report yet for OPO-000004-01.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Report shift'), { target: { value: 'B' } });
    fireEvent.click(screen.getByRole('button', { name: '＋ New report' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/v6/operation-pos/4/daily-reports' && c.body.shift === 'B')).toBe(true));
    expect(await screen.findByDisplayValue('FR-11')).toBeTruthy();
    expect(screen.getByDisplayValue('WHITE')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Job start time'), { target: { value: '14:05' } });
    fireEvent.change(screen.getByLabelText('Job completed time'), { target: { value: '21:40' } });
    fireEvent.click(screen.getByRole('button', { name: '＋ Output roll' }));
    fireEvent.change(screen.getByLabelText('Output roll 1'), { target: { value: 'P-01' } });
    fireEvent.change(screen.getByLabelText('Output weight 1'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Output flag 1'), { target: { value: 'OS' } });
    fireEvent.change(screen.getByLabelText('Wastage Set up'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: '＋ Team member' }));
    fireEvent.change(screen.getByLabelText('Team member 1'), { target: { value: 'Ravi' } });
    // live totals while typing
    const tot = screen.getByRole('status', { name: 'Report totals' });
    expect(within(tot).getByText('100 kg')).toBeTruthy();
    expect(within(tot).getByText('12 kg')).toBeTruthy();         // balance 120 − 100 − 8
    expect(within(tot).getByText('1')).toBeTruthy();             // one flagged roll

    fireEvent.click(screen.getByRole('button', { name: 'Submit for checking' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/v6/daily-reports/7/submit')).toBe(true));
    const put = calls.find((c) => c.method === 'PUT');
    expect(put.body.jobStart).toBe('14:05');
    expect(put.body.outputs[0]).toMatchObject({ rollLabel: 'P-01', weightKg: '100', flag: 'OS' });
    expect(put.body.wastage.setup).toBe('8');
    expect(put.body.team[0].name).toBe('Ravi');
    expect(put.body.version).toBe(0);
    expect(calls.findIndex((c) => c.method === 'PUT')).toBeLessThan(calls.findIndex((c) => c.url.endsWith('/submit')));
    expect(await screen.findByText('Report submitted for checking.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit for checking' })).toBeNull();   // read-only now
  });

  it('refuses to submit when output and wastage exceed the input', async () => {
    REPORT = draft();
    installFetch(() => [summary(REPORT)]);
    render(<DailyReportPrinting p={PO} />);
    fireEvent.click(await screen.findByRole('button', { name: '＋ Output roll' }));
    fireEvent.change(screen.getByLabelText('Output roll 1'), { target: { value: 'P-01' } });
    fireEvent.change(screen.getByLabelText('Output weight 1'), { target: { value: '130' } });
    expect(screen.getByText(/Output plus wastage is more than the input/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit for checking' }).disabled).toBe(true);
  });

  it('the checker marks it checked; the person who prepared it cannot', async () => {
    REPORT = { ...draft(), status: 'SUBMITTED', preparedBy: 'plant1', jobStart: '14:05', jobEnd: '21:40' };
    USER = 'plant1'; PERMS = ['PO_EXECUTE', 'DPR_CHECK'];
    installFetch(() => [summary(REPORT)]);
    render(<DailyReportPrinting p={PO} />);
    expect(await screen.findByText('You prepared this report — someone else checks it.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark checked' })).toBeNull();
    cleanup();

    USER = 'pm1';
    installFetch(() => [summary(REPORT)]);
    render(<DailyReportPrinting p={PO} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark checked' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/v6/daily-reports/7/check')).toBe(true));
    expect(await screen.findByText('Report checked.')).toBeTruthy();
  });

  it('a returned report shows why', async () => {
    REPORT = { ...draft(), returnReason: 'Wastage not filled in' };
    installFetch(() => [summary(REPORT)]);
    render(<DailyReportPrinting p={PO} />);
    expect(await screen.findByText('Returned for correction: Wastage not filled in')).toBeTruthy();
  });
});
