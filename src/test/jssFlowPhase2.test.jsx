import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Client 15.12 — JSS & production flow, Phase 2 (approved items that do not wait on the client):
//  Change 3  the route options master (1A BLOWN - A … 10D PACK - LAB/SLV-BOX), one option per route step;
//  §3        a sale order's production order BLM/Prod/26/004, split into parts (1/n);
//  §3        material per part — a part can be issued what has arrived while the rest is awaited.

let ROLE = 'superadmin';
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: 'u', role: ROLE, realRole: ROLE }) }));

import OpsWorkspace from '../pages/ops/OpsWorkspace.jsx';
import { prodLabel } from '../lib/v6.js';

const res = (body, status = 200) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

const SPEC_ROW = {
  spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', jobType: 'Lami Pouch', dispatchForm: 'Pouch',
  material1: 'CC PET', specialty1: 'PLAIN', microns1: '12', filmWidth1: '600',
  material2: 'LDPE - NATURAL', specialty2: '', microns2: '40', filmWidth2: '610',
  gsm: '58.4', ups: '3', width: '250', height: '300',
  specSheet: { layer_gsm: ['16.8', '36.8', ''], single_repeat: '320', zipper: 'Yes', with_glue: 'No', seal_type: 'Side seal' },
  qcRemarks: 'Matt varnish on the back panel',
};

const OPTIONS = [
  { code: '2A', groupNo: 2, groupName: 'PRINTING', name: 'PRINT-CI - SOMA', operationKey: 'PRINTING_2A', departmentId: 1, departmentName: 'Printing', active: true, routeSteps: 1 },
  { code: '2B', groupNo: 2, groupName: 'PRINTING', name: 'PRINT-OF - THALLO', operationKey: 'PRINTING_2B', departmentId: 1, departmentName: 'Printing', active: true, routeSteps: 0 },
  { code: '3A', groupNo: 3, groupName: 'LAMINATION', name: 'LAMI - SOLVENT', operationKey: 'LAMINATION_3A', departmentId: 2, departmentName: 'Lamination', active: true, routeSteps: 0 },
  { code: '3C', groupNo: 3, groupName: 'LAMINATION', name: 'LAMI - COAT', operationKey: 'LAMINATION_3C', departmentId: 2, departmentName: 'Lamination', active: false, routeSteps: 0 },
  { code: '1A', groupNo: 1, groupName: 'BLOWN', name: 'BLOWN - A', operationKey: 'BLOWN_1A', departmentId: null, departmentName: null, active: true, routeSteps: 0 },
];
const ROUTE = { id: 1, name: 'PR-LM', jssCount: 2, declared: false, livePos: 0, dependencies: [],
  stages: [{ seq: 1, departmentId: 1, departmentName: 'Printing', operationKey: 'PRINTING_2A', optionCode: '2A', optionName: 'PRINT-CI - SOMA' },
    { seq: 2, departmentId: 2, departmentName: 'Lamination', operationKey: 'LAMINATION' }] };
const ORDER = { so: '26/1', spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag', jssVersion: 1, orderQty: 10000, materialReadyQty: 6000, scheduledQty: 400,
  availableToPlan: 5600, materialUnreadyQty: 4000, materialCoveredQty: 6000, materialCommittedQty: 400, deliveredQty: 0, demandOpenQty: 10000, bomApproved: true,
  gateBom: { open: true }, gate1: { open: true }, gate2: { open: true }, prodNo: 'BLM/Prod/26/004',
  runs: [{ id: 1, runNo: 'RUN-000001', prodNo: 'BLM/Prod/26/004', splitNo: 1, splitOf: 2, qty: 200, status: 'RELEASED' },
    { id: 2, runNo: 'RUN-000002', prodNo: 'BLM/Prod/26/004', splitNo: 2, splitOf: 2, qty: 200, status: 'DRAFT' }],
  dispatched: 0, invoiced: 0, unitPrice: 2.8, due: '2026-12-20' };
const PARTS = [
  { id: 1, runNo: 'RUN-000001', prodNo: 'BLM/Prod/26/004', splitNo: 1, splitOf: 2, qty: 200, status: 'RELEASED', materialStatus: 'PARTLY_ISSUED',
    material: [{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', uom: 'kg', required: 200, issuedNet: 120, short: 80 }] },
  { id: 2, runNo: 'RUN-000002', prodNo: 'BLM/Prod/26/004', splitNo: 2, splitOf: 2, qty: 200, status: 'DRAFT', materialStatus: 'NOT_ISSUED',
    material: [{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', uom: 'kg', required: 200, issuedNet: 0, short: 200 }] },
];

let calls;
function installFetch(over = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    const method = (opts.method || 'GET').toUpperCase();
    calls.push({ method, url: u, body: opts.body ? JSON.parse(opts.body) : null });
    for (const [k, v] of Object.entries(over)) if (u.startsWith(k)) return typeof v === 'function' ? v(u, method, opts) : res(v);
    if (u.startsWith('/api/v6/me')) return res({ user: 'u', role: ROLE, permissions: ['RUN_PLAN', 'RUN_RELEASE', 'MAT_ISSUE', 'TEMPLATE_APPROVE'] });
    if (u.startsWith('/api/v6/route-options')) return res(OPTIONS);
    if (u.startsWith('/api/v6/routes/1/stages')) return res(ROUTE);
    if (u.startsWith('/api/v6/routes')) return res([ROUTE]);
    if (u.startsWith('/api/master/departments')) return res([{ id: 1, name: 'Printing', active: true, scope: 'PRODUCTION' }, { id: 2, name: 'Lamination', active: true, scope: 'PRODUCTION' }]);
    if (u.startsWith('/api/master/machines')) return res([{ id: 9, code: 'PR1', name: 'Soma CI', departmentId: 1, active: true }, { id: 10, code: 'LM1', name: 'Laminator', departmentId: 2, active: true }]);
    if (u.startsWith('/api/v6/orders')) return res([ORDER]);
    if (u.startsWith('/api/v6/order/parts')) return res(PARTS);
    if (u.startsWith('/api/v6/order/material')) return res([]);
    if (u.startsWith('/api/v6/order')) return res(ORDER);
    return res([]);
  });
}
const renderAt = (path) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/ops/*" element={<OpsWorkspace />} /></Routes></MemoryRouter>);

describe('Change 3 — route options', () => {
  beforeEach(() => { ROLE = 'superadmin'; installFetch(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('lists the options by group, with department, use and switched-off state', async () => {
    renderAt('/ops/routes');
    fireEvent.click(await screen.findByRole('tab', { name: 'Route options' }));
    expect(await screen.findByText('PRINT-CI - SOMA')).toBeTruthy();
    for (const g of ['1 · Blown', '2 · Printing', '3 · Lamination']) expect(screen.getByText(g)).toBeTruthy();
    expect(screen.getByText('1 step')).toBeTruthy();
    expect(screen.getByText('switched off')).toBeTruthy();
    expect(screen.getByText('not linked')).toBeTruthy();
    expect(screen.getByText(/1 option is not linked to a department yet/)).toBeTruthy();
    // search narrows the list
    fireEvent.change(screen.getByLabelText('Search route options'), { target: { value: 'thallo' } });
    expect(screen.queryByText('PRINT-CI - SOMA')).toBeNull();
    expect(screen.getByText('PRINT-OF - THALLO')).toBeTruthy();
  });

  it('adds an option: a new group needs its name, the machine list follows the department', async () => {
    installFetch({ '/api/v6/route-options': (u, m) => res(m === 'POST' ? { code: '9A' } : OPTIONS) });
    renderAt('/ops/routes');
    fireEvent.click(await screen.findByRole('tab', { name: 'Route options' }));
    fireEvent.click(await screen.findByRole('button', { name: '＋ Add option' }));
    const add = screen.getByRole('button', { name: 'Add option' });
    fireEvent.change(screen.getByLabelText('Option code'), { target: { value: '9a' } });
    fireEvent.change(screen.getByLabelText('Option name'), { target: { value: 'COAT - MAIN' } });
    expect(add.disabled).toBe(true);                               // group 9 is new: its name is needed
    fireEvent.change(screen.getByLabelText('Group name'), { target: { value: 'coating' } });
    fireEvent.change(screen.getByLabelText('Option department'), { target: { value: '2' } });
    const machines = within(screen.getByLabelText('Option machine')).getAllByRole('option').map((o) => o.textContent);
    expect(machines).toEqual(['— any machine of the department —', 'LM1 · Laminator']);
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/v6/route-options')).toBe(true));
    const body = calls.find((c) => c.method === 'POST' && c.url === '/api/v6/route-options').body;
    expect(body).toMatchObject({ code: '9A', groupName: 'COATING', name: 'COAT - MAIN', departmentId: 2, machineId: null });
  });

  it('an existing group takes its name from the code', async () => {
    renderAt('/ops/routes');
    fireEvent.click(await screen.findByRole('tab', { name: 'Route options' }));
    fireEvent.click(await screen.findByRole('button', { name: '＋ Add option' }));
    fireEvent.change(screen.getByLabelText('Option code'), { target: { value: '2E' } });
    const g = screen.getByLabelText('Group name');
    expect(g.disabled).toBe(true);
    expect(g.value).toBe('PRINTING');
  });

  it('each route step picks an option of its own department; others and switched-off ones cannot be picked', async () => {
    renderAt('/ops/routes');
    const sel = await screen.findByLabelText('Route option 2');
    const opts = within(sel).getAllByRole('option');
    const byCode = (c) => opts.find((o) => o.value === c);
    expect(byCode('3A').disabled).toBe(false);
    expect(byCode('2A').disabled).toBe(true);                       // Printing option on the Lamination step
    expect(byCode('2A').textContent).toContain('(Printing)');
    expect(byCode('1A').disabled).toBe(false);                      // not linked to a department yet
    expect(byCode('3C')).toBeUndefined();                           // switched off
    expect(screen.getByLabelText('Route option 1').value).toBe('2A');
    fireEvent.change(sel, { target: { value: '3A' } });
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.url === '/api/v6/routes/1/stages/2/option')).toBe(true));
    expect(calls.find((c) => c.url === '/api/v6/routes/1/stages/2/option').body).toEqual({ optionCode: '3A' });
    // the route library shows the option codes along the route
    expect(screen.getByText('2A Printing → Lamination')).toBeTruthy();
  });

  it('a refused option shows the reason next to the step', async () => {
    installFetch({ '/api/v6/routes/1/stages': () => res({ message: 'Option 3A is switched off in the route options list.' }, 400) });
    renderAt('/ops/routes');
    fireEvent.change(await screen.findByLabelText('Route option 2'), { target: { value: '3A' } });
    expect((await screen.findByRole('alert')).textContent).toContain('switched off');
  });
});

describe('§3 — production order split into parts (1/n), material per part', () => {
  beforeEach(() => { ROLE = 'superadmin'; installFetch(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('labels a part BLM/Prod/26/004 (1/2); older runs keep the run number', () => {
    expect(prodLabel({ runNo: 'RUN-000001', prodNo: 'BLM/Prod/26/004', splitNo: 1, splitOf: 2, status: 'RELEASED' })).toBe('BLM/Prod/26/004 (1/2)');
    expect(prodLabel({ runNo: 'RUN-000001', prodNo: 'BLM/Prod/26/004', splitNo: 1, splitOf: 2, status: 'CANCELLED' })).toBe('BLM/Prod/26/004');
    expect(prodLabel({ runNo: 'RUN-000009' })).toBe('RUN-000009');
  });

  it('Material Readiness shows each part with what is issued and what is still short', async () => {
    renderAt('/ops/readiness?so=26%2F1');
    expect(await screen.findByText('Production order BLM/Prod/26/004')).toBeTruthy();
    expect(await screen.findByText('BLM/Prod/26/004 (1/2)')).toBeTruthy();
    expect(screen.getByText('BLM/Prod/26/004 (2/2)')).toBeTruthy();
    expect(screen.getByText('Part of the material issued')).toBeTruthy();
    expect(screen.getByText('Material not issued yet')).toBeTruthy();
    const first = screen.getByText('BLM/Prod/26/004 (1/2)').closest('.v6-part-card');
    const cells = within(first).getAllByRole('row')[1].querySelectorAll('td');
    expect([...cells].map((c) => c.textContent)).toEqual(['FILMBOPP film', '200 kg', '120', '80']);
    expect(screen.getByTitle('60% issued')).toBeTruthy();
  });
});

describe('§3 — the OAB sheet shows the sale order as split', () => {
  afterEach(() => { cleanup(); });
  it('shows the production order and its parts, with each part on hover', async () => {
    const { ProdSplit } = await import('../pages/OabBoard.jsx');
    const s = { prodNo: 'BLM/Prod/26/004', parts: [{ splitNo: 1, splitOf: 2, qty: 300, status: 'RELEASED' }, { splitNo: 2, splitOf: 2, qty: 300, status: 'DRAFT' }] };
    const { container } = render(<ProdSplit s={s} />);
    expect(screen.getByText('BLM/Prod/26/004')).toBeTruthy();
    expect(screen.getByText('split 1/2 · 2/2')).toBeTruthy();
    const tip = container.querySelector('.oab-split').getAttribute('title');
    expect(tip).toContain('BLM/Prod/26/004 (1/2) — 300 · released');
    expect(tip).toContain('BLM/Prod/26/004 (2/2) — 300 · planned (draft)');
    cleanup();
    render(<ProdSplit s={{ prodNo: 'BLM/Prod/26/005', parts: [{ splitNo: 1, splitOf: 1, qty: 1000, status: 'RELEASED' }] }} />);
    expect(screen.getByText('BLM/Prod/26/005')).toBeTruthy();
    expect(screen.queryByText(/split/)).toBeNull();
  });
});
