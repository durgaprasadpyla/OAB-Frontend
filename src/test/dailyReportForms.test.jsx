import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

// Client 28.12: the Blown, Lamination, Slitting and Pouching daily reports, checked with the client's own filled forms.
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: 'plant1', role: 'plant', realRole: 'plant' }) }));

import DailyReports from '../pages/ops/DailyReportPrinting.jsx';
import { FormPaper } from '../pages/ops/DailyReportForm.jsx';
import { calcBox, computed, formTotals, blocker } from '../lib/dailyReport.js';

const num = (key, label, x = {}) => ({ key, label, type: 'num', ...x });
const SLIT = { code: 'SLITTING', name: 'Slitting', title: 'Daily Production Report - Slitting', docNo: 'BLM/PRD/F/10', sections: [
  { kind: 'fields', title: 'Job', fields: [{ key: 'jobStart', label: 'M/C starting time', type: 'time' }, { key: 'jobEnd', label: 'M/C end time', type: 'time' },
    num('runMinutes', 'Total run time (min)', { calc: { op: 'minutes', of: ['jobStart', 'jobEnd'] } })] },
  { kind: 'table', key: 'inputs', title: 'Input rolls', add: 'Input roll', half: true, blank: 3, columns: [{ key: 'rollNo', label: 'Input roll no.', type: 'text' }, num('kg', 'Net weight (kg)', { total: true })] },
  { kind: 'waste', title: 'Wastage (kg)', half: true, items: { wastage: 'Wastage', trimming: 'Trimming' } },
  { kind: 'table', key: 'outputs', title: 'Output rolls', add: 'Output roll', blank: 8, columns: [{ key: 'inputRoll', label: 'From input roll', type: 'roll', from: 'inputs' },
    { key: 'rollNo', label: 'Output roll no.', type: 'text' }, num('kg', 'Output net weight', { total: true })] }] };
const PO = { id: 4, poNo: 'OPO-9', so: '26/5', spec: 'A1', operationKey: 'SLITTING', department: 'Slitting', status: 'RUNNING', customer: 'Sam Agritech', jobName: 'Lidding film', orderQty: 600 };
const rolls = (...kg) => kg.map((k, i) => ({ rollNo: String(i + 1), kg: String(k) }));
let REPORT, calls;
const res = (body) => ({ status: 200, ok: true, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

describe('daily report arithmetic', () => {
  const slit = (out, waste) => formTotals('SLITTING', computed(SLIT, { fields: {}, tables: { inputs: rolls(268, 271.8, 249.2), outputs: rolls(...out) }, wastage: waste }));

  it('slitting: 789 in − 719.6 out − 32 wastage − 37.4 trimming leaves exactly nothing', () => {
    const t = slit([112, 112, 126, 126, 121.8, 121.8], { wastage: '32', trimming: '37.4' });
    expect(t).toMatchObject({ inputKg: 789, outputKg: 719.6, wastageKg: 69.4, balanceKg: 0 });
    expect(blocker('SLITTING', t)).toBeNull();
    expect(blocker('SLITTING', slit([800], {}))).toMatch(/more than the input/);
  });

  it('lamination: no balance until the adhesive is known, because the laminate weighs it too', () => {
    const form = { sections: [{ kind: 'table', key: 'sub1', columns: [] }, { kind: 'table', key: 'sub2', columns: [] }, { kind: 'table', key: 'outputs', columns: [] }] };
    const f = (fields) => computed(form, { fields, tables: { sub1: rolls(171, 171, 85.4, 85), sub2: rolls(377), outputs: rolls(268, 271.8, 249.2) }, wastage: { setting: '3' } });
    expect(formTotals('LAMINATION', f({ sub2Balance: '137' }))).toMatchObject({ used1Kg: 512.4, used2Kg: 240, outputKg: 789, balanceKg: null });
    expect(formTotals('LAMINATION', f({ sub2Balance: '137', adhesiveUsed: '40' })).balanceKg).toBe(0.4);
  });

  it('pouching counts pieces and the counter total is typed, not end − start', () => {
    const form = { sections: [{ kind: 'table', key: 'rolls', columns: [] }] };
    const t = formTotals('POUCHING', computed(form, { fields: {}, tables: { rolls: [{ counterStart: '0', counterEnd: '411', total: '41100', accepted: '41000', rejected: '100' }] }, wastage: {} }));
    expect(t).toMatchObject({ counterNos: 41100, acceptedNos: 41000, rejectedNos: 100, openNos: 0 });
  });

  it('calculated boxes: sums, differences, meter readings and minutes over midnight', () => {
    expect(calcBox({ op: 'sum', of: ['a', 'b'] }, { a: '0.1', b: '0.2' })).toBe(0.3);
    expect(calcBox({ op: 'sum', of: ['a', 'b'] }, {})).toBeNull();
    expect(calcBox({ op: 'diff', of: ['a', 'b'] }, { a: '2400', b: '' })).toBe(2400);
    expect(calcBox({ op: 'diffs', of: ['b', 'a', 'd', 'c'] }, { a: '100', b: '150', c: '10' })).toBe(50);
    expect(calcBox({ op: 'minutes', of: ['a', 'b'] }, { a: '22:00', b: '01:30' })).toBe(210);
  });
});

describe('daily report screen of another department', () => {
  beforeEach(() => {
    calls = [];
    REPORT = { id: 7, poId: 4, formCode: 'SLITTING', form: SLIT, reportDate: '2026-12-24', shift: 'A', status: 'DRAFT', version: 0, po: PO,
      fields: { jobStart: '09:00' }, tables: { inputs: rolls(268) }, wastage: {}, totals: { inputKg: 268, outputKg: 0, wastageKg: 0, balanceKg: 268 } };
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const u = String(url).replace(/^.*\/api/, '/api'), method = (opts.method || 'GET').toUpperCase(), body = opts.body ? JSON.parse(opts.body) : null;
      calls.push({ method, url: u, body });
      if (u.startsWith('/api/v6/me')) return res({ user: 'plant1', role: 'plant', permissions: ['PO_EXECUTE'] });
      if (u.startsWith('/api/v6/daily-reports/codes')) return res({ docNo: 'BLM/PRD/F/05' });
      if (u === '/api/v6/operation-pos/4/daily-reports') return res([REPORT]);
      if (u === '/api/v6/daily-reports/7' && method === 'PUT') { REPORT = { ...REPORT, ...body, version: 1 }; return res(REPORT); }
      if (u === '/api/v6/daily-reports/7/submit') { REPORT = { ...REPORT, status: 'SUBMITTED', preparedBy: 'plant1' }; return res(REPORT); }
      return u === '/api/v6/daily-reports/7' ? res(REPORT) : res([]);
    });
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('draws the form, adds up while typing, stops an impossible weight, then saves and submits', async () => {
    render(<DailyReports p={PO} />);
    expect(await screen.findByText('BLM/PRD/F/10 · one per date and shift')).toBeTruthy();
    fireEvent.change(await screen.findByLabelText('M/C end time'), { target: { value: '11:30' } });
    expect(screen.getByLabelText('Total run time (min)').textContent).toBe('150');
    fireEvent.click(screen.getByRole('button', { name: '＋ Output roll' }));
    fireEvent.change(screen.getByLabelText('Output rolls: From input roll 1'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Output rolls: Output roll no. 1'), { target: { value: '01' } });
    fireEvent.change(screen.getByLabelText('Output rolls: Output net weight 1'), { target: { value: '300' } });
    expect(screen.getByRole('alert').textContent).toMatch(/more than the input/);
    expect(screen.getByRole('button', { name: 'Submit for checking' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Output rolls: Output net weight 1'), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText('Wastage Trimming'), { target: { value: '18' } });
    expect(within(screen.getByRole('status', { name: 'Report totals' })).getByText('Balance').parentElement.textContent).toBe('Balance0 kg');   // nothing left over
    fireEvent.click(screen.getByRole('button', { name: 'Submit for checking' }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/submit'))).toBe(true));
    const put = calls.find((c) => c.method === 'PUT').body;
    expect(put.tables.outputs).toEqual([{ inputRoll: '1', rollNo: '01', kg: '250' }]);
    expect(put.wastage.trimming).toBe('18');
    expect(put.fields.jobEnd).toBe('11:30');
  });

  it('prints with the form number, the rolls and the totals', () => {
    const { container } = render(<FormPaper r={REPORT} />);
    expect(container.textContent).toContain('BLM/PRD/F/10');
    expect(container.textContent).toContain('Sam Agritech');
    expect(container.textContent).toContain('268');
  });
});
