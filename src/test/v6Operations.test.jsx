import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// BloomFlex V6 — the Operations workspace. Role-filtered navigation with no document
// menus (AT-18), no developer / source / formula text on operation screens (AT-19), the
// JSS gates, split-quantity planning, contextual documents and QC.

let ROLE = 'superadmin';
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: 'u', role: ROLE, realRole: ROLE }) }));

import OpsWorkspace from '../pages/ops/OpsWorkspace.jsx';
import { canAccess, navTabs } from '../lib/roles.js';
import { pagesFor } from '../lib/v6.js';

const res = (body, status = 200) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

const JSS = {
  spec: 'A1339', jss: { spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP' }, activeVersion: 1, latestVersion: 1,
  gate1: { open: true, reason: '' }, gate2: { open: false, reason: 'JSS A1339 v1: BOM and Machine Data Sheet not approved — Ready to Produce is blocked.' },
  versions: [{ versionNo: 1, status: 'ACTIVE', tabs: [
    { tab: 'SPEC', status: 'APPROVED', decidedBy: 'boss', decidedRole: 'superadmin', decidedAt: '2026-12-02T10:00:00Z' },
    { tab: 'ROUTE', status: 'APPROVED' }, { tab: 'BOM', status: 'SUBMITTED', preparedBy: 'qc1' }, { tab: 'MDS', status: 'PENDING' }], snapshot: {} }],
  working: { SPEC: { customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', material: 'BOPP' },
    ROUTE: { routeId: 1, routeName: 'PR-LM-PO', stages: [{ seq: 1, departmentId: 1, departmentName: 'Printing', operationKey: 'PRINTING' }], dependencies: [{ seq: 1, dependsOn: [] }],
      machines: [{ departmentId: 1, stageSeq: 1, machineId: 9, machineCode: 'PR1', eligible: true, speed: '1', speedUom: 'pcs/min' }] },
    BOM: { baseQty: '1000', baseUom: 'Nos', lines: [{ stageSeq: 1, departmentName: 'Printing', itemCode: 'FILM', itemName: 'BOPP film', qtyPerBase: '1000', uom: 'kg' }] },
    MDS: { settings: [] } },
  history: [],
};
const ORDER = { so: '26/1', spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag', jssVersion: 1, orderQty: 10000, materialReadyQty: 6000, scheduledQty: 0,
  availableToPlan: 6000, materialUnreadyQty: 4000, materialCoveredQty: 6000, materialCommittedQty: 0, deliveredQty: 0, demandOpenQty: 10000, bomApproved: true, gate2: { open: true, reason: '' }, runs: [], dispatched: 0, invoiced: 0, unitPrice: 2.8, due: '2026-12-20' };
const PO = { id: 5, poNo: 'OPO-000001-01', runId: 1, runNo: 'RUN-000001', so: '26/1', spec: 'A1339', jssVersion: 1, operationKey: 'PRINTING', machineCode: 'PR1', machineName: 'CI Flexo',
  plannedQty: 200, inputCap: 200, planDate: '2026-12-03', shift: 'B', startMin: 840, endMin: 1040, status: 'RELEASED', dependencies: [], dependenciesMet: true,
  materials: [{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', requiredQty: 200, uom: 'kg' }], issues: [], consumption: [], events: [], qc: [], output: [], dpr: [],
  snapshot: { mdsSetting: { values: { 'job.film': 'AF-BOPP' } } }, reportedGood: 195 };
const TEMPLATE = { id: 1, templateCode: 'MDS-CI-FLEXO', revision: 1, name: 'CI Flexo printing — technical data sheet', approvalStatus: 'APPROVED', printLayoutId: 'CI_FLEXO',
  fieldSchema: { sections: [{ key: 'job', title: 'Product / film / machine parameters', fields: [{ key: 'film', label: 'Film' }] }],
    stations: { count: 8, kinds: Array(8).fill('CI Flexo'), params: [{ key: 'color', label: 'Ink color' }] }, inkKeys: 0, dprColumns: [{ key: 'printed', label: 'Good printed (m)' }] } };

let calls;
function installFetch(over = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    const method = (opts.method || 'GET').toUpperCase();
    calls.push({ method, url: u, body: opts.body ? JSON.parse(opts.body) : null, headers: opts.headers || {} });
    for (const [k, v] of Object.entries(over)) if (u.startsWith(k)) return typeof v === 'function' ? v(u, method, opts) : (v && typeof v.json === 'function' ? v : res(v));
    if (u.startsWith('/api/v6/me')) return res({ user: 'u', role: ROLE, permissions: ['JSS_PREPARE', 'JSS_APPROVE_SPEC', 'JSS_APPROVE_ROUTE', 'JSS_APPROVE_BOM', 'JSS_APPROVE_MDS', 'RUN_PLAN', 'RUN_RELEASE', 'PO_EXECUTE', 'QC_DECIDE', 'MAT_ISSUE', 'TEMPLATE_APPROVE'] });
    if (u.startsWith('/api/v6/dashboard')) return res({ openOrders: 1, jssGate1: 1, jssPendingApprovals: 2, poByStatus: { RELEASED: 3 }, todayPos: [], fgPosted: 0, sfgPosted: 0, dispatched: 0 });
    if (u.startsWith('/api/v6/jss/A1339/mds')) return res({ spec: 'A1339', operations: [{ seq: 1, departmentName: 'Printing', operationKey: 'PRINTING', machines: [{ machineId: 9, machineCode: 'PR1', template: TEMPLATE, values: null }] }] });
    if (u.startsWith('/api/v6/jss/A1339')) return res(JSS);
    if (u.startsWith('/api/v6/jss')) return res([{ spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', activeVersion: 1, latestVersion: 1 }]);
    if (u.startsWith('/api/v6/orders')) return res([ORDER]);
    if (u.startsWith('/api/v6/order/material')) return res([{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', uom: 'kg', requiredForOrder: 10000, allocated: 6000, issuedNet: 0, unitsCovered: 6000, rolls: [{ rollId: 'R-1', qty: 6000 }], freeRolls: [] }]);
    if (u.startsWith('/api/v6/order/reconciliation')) return res({ orderQty: 10000, materialReadyQty: 6000, runs: [] });
    if (u.startsWith('/api/v6/order')) return res(ORDER);
    if (u.startsWith('/api/v6/plans/preview')) return res({ feasible: true, errors: [], operations: [{ stageSeq: 1, department: 'Printing', scheduled: true, machineCode: 'PR1', date: '2026-12-03', shift: 'B', start: '14:00', end: '17:20', minutes: 200 }] });
    if (u.startsWith('/api/v6/runs') && method === 'POST') return res({ id: 1, runNo: 'RUN-000001', operationPos: [] });
    if (u.startsWith('/api/v6/runs')) return res([]);
    if (u.startsWith('/api/v6/operation-pos/5/documents')) return res({ po: PO, order: { so: '26/1', customer: 'Amazon', orderQty: 10000 }, template: TEMPLATE, targets: { 'job.film': 'AF-BOPP' }, mdsBlocked: [], dpr: [], inkKeys: {}, travelCardApplicable: false, runPos: [] });
    if (u.startsWith('/api/v6/operation-pos/5')) return res(PO);
    if (u.startsWith('/api/v6/operation-pos')) return res([PO]);
    if (u.startsWith('/api/v6/reports/qc')) return res([]);
    return res([]);
  });
}

function renderAt(path) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/ops/*" element={<OpsWorkspace />} /></Routes></MemoryRouter>);
}

describe('BloomFlex V6 — Operations workspace', () => {
  beforeEach(() => { ROLE = 'superadmin'; installFetch(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('AT-18: global navigation has the 15 V6 entries (+ the Super Admin go-live switch) and no document menus', async () => {
    renderAt('/ops');
    const nav = screen.getByRole('complementary', { name: 'Operations navigation' });
    const labels = within(nav).getAllByRole('link').map((a) => a.textContent.trim());
    expect(labels.map((l) => l.replace(/^\W+/, ''))).toEqual(['Operations Dashboard', 'JSS Master', 'Sales Orders', 'Material Readiness', 'Machine Calendar', '3-Day Planner',
      'Production Orders', 'Production Execution', 'Quality Control', 'Master Reviews', 'Stores & Rolls', 'FG & Dispatch', 'Invoicing', 'Reports', 'Routes & Operations', 'Go-live & switch']);
    for (const l of labels) expect(l).not.toMatch(/MDS|TDS|DPR|Travel|Document/i);
  });

  it('filters the navigation by role and opens the workspace from every V6 login', () => {
    expect(pagesFor('plant').map((p) => p.key)).toEqual(['', 'jss', 'orders', 'pos', 'execution', 'stores', 'reports']);
    expect(pagesFor('qc').map((p) => p.key)).toContain('qc');
    expect(pagesFor('qc').map((p) => p.key)).not.toContain('planner');
    expect(canAccess('plant', '/ops/execution')).toBe(true);
    expect(canAccess('hr', '/ops')).toBe(false);
    expect(canAccess('sales', '/ops')).toBe(false);
    expect(navTabs('superadmin').some((t) => t.to === '/ops')).toBe(true);
  });

  it('AT-19: operation screens carry no source-register, demo or formula text', async () => {
    for (const path of ['/ops', '/ops/jss', '/ops/readiness', '/ops/pos?id=5', '/ops/execution', '/ops/qc']) {
      const { container, unmount } = renderAt(path);
      await waitFor(() => expect(container.textContent).not.toMatch(/Loading…$/));
      await new Promise((r) => setTimeout(r, 0));
      expect(container.textContent).not.toMatch(/prototype|demo data|localStorage|source register|Sandeep|Naveen|validation formula|browser-local/i);
      unmount();
    }
  });

  it('JSS master shows the four tabs, both gates and lets the approver approve a tab with remarks', async () => {
    installFetch({ '/api/v6/jss/A1339/tabs/BOM/approve': () => res(JSS) });
    renderAt('/ops/jss');
    expect(await screen.findByText('A1339 · Poly Bag 1500 g MAP')).toBeTruthy();
    for (const t of ['1 · Specifications', '2 · Route', '3 · BOM', '4 · Machine Data Sheet']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByText('Approved — sales orders permitted')).toBeTruthy();
    expect(screen.getByText(/BOM and Machine Data Sheet not approved/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /3 · BOM/ }));
    expect(await screen.findByText('BOPP film')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '✓ Approve this tab' }));
    fireEvent.change(screen.getByLabelText('Remarks'), { target: { value: 'checked' } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/v6/jss/A1339/tabs/BOM/approve' && c.body.remarks === 'checked')).toBe(true));
  });

  it('the approve button appears only for a submitted tab', async () => {
    renderAt('/ops/jss');
    expect(await screen.findByText('A1339 · Poly Bag 1500 g MAP')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /4 · Machine Data Sheet/ }));
    await screen.findByText('Print stations · 8');
    expect(screen.queryByRole('button', { name: '✓ Approve this tab' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeTruthy();
  });

  it('10.12: whoever submitted a tab does not see Approve on it — someone else approves', async () => {
    installFetch({ '/api/v6/me': { user: 'qc1', role: 'plan', permissions: ['JSS_PREPARE', 'JSS_APPROVE_BOM'] } });
    renderAt('/ops/jss');
    fireEvent.click(await screen.findByRole('tab', { name: /3 · BOM/ }));
    expect(await screen.findByText('BOPP film')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '✓ Approve this tab' })).toBeNull();
    expect(screen.getByText(/waiting for someone else with approval rights/)).toBeTruthy();
  });

  it('10.12: BOM rules are saved on their own — the quantities are not re-sent', async () => {
    installFetch({ '/api/v6/jss/A1339/bom-rules': () => res({ spec: 'A1339', lines: 1 }) });
    renderAt('/ops/jss');
    fireEvent.click(await screen.findByRole('tab', { name: /3 · BOM/ }));
    fireEvent.click(await screen.findByRole('button', { name: '✎ Edit conversion & consumption rules' }));
    fireEvent.change(screen.getByLabelText('Consumption rule FILM'), { target: { value: 'PER_METRE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save BOM rules' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.url === '/api/v6/jss/A1339/bom-rules')).toBe(true));
    const body = calls.find((c) => c.url === '/api/v6/jss/A1339/bom-rules').body;
    expect(body.lines[0].consumptionRule).toBe('PER_METRE');
    expect(body.lines[0].qtyPerBase).toBeUndefined();
    expect(calls.some((c) => c.method === 'PUT' && c.url.startsWith('/api/bom/'))).toBe(false);
  });

  it('10.12: tab 4 says what the machine data sheet is, and that a DRAFT template blocks only its approval', async () => {
    installFetch({ '/api/v6/jss/A1339/mds': { spec: 'A1339', operations: [{ seq: 1, departmentName: 'Printing', operationKey: 'PRINTING',
      machines: [{ machineId: 9, machineCode: 'PR1', template: { ...TEMPLATE, approvalStatus: 'DRAFT' }, values: null }] }] } });
    renderAt('/ops/jss');
    fireEvent.click(await screen.findByRole('tab', { name: /4 · Machine Data Sheet/ }));
    expect(await screen.findByText('What is the Machine Data Sheet?')).toBeTruthy();
    expect(await screen.findByText(/still a/)).toBeTruthy();
  });

  it('JSS tab 4 lays the machine data sheet out by the machine template (8 CI Flexo stations)', async () => {
    renderAt('/ops/jss');
    fireEvent.click(await screen.findByRole('tab', { name: /4 · Machine Data Sheet/ }));
    expect(await screen.findByText('Print stations · 8')).toBeTruthy();
    expect(screen.getByLabelText('Ink color station 8')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Film'), { target: { value: 'AF-BOPP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save machine setup' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT' && c.url === '/api/v6/jss/A1339/mds/1/9').body.values['job.film']).toBe('AF-BOPP'));
  });

  it('AT-07: readiness shows four separate quantities and plans only the quantity entered', async () => {
    renderAt('/ops/readiness?so=26%2F1');
    expect(await screen.findByText('Material not ready')).toBeTruthy();
    expect(await screen.findByText('Covered by allocated material')).toBeTruthy();   // CEO G01: coverage shown beside readiness
    expect(await screen.findByText('BOPP film')).toBeTruthy();
    expect(screen.getAllByText('6,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('4,000').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Plan quantity →' }));
    const qty = await screen.findByLabelText('Quantity to plan now');
    expect(qty.value).toBe('');          // the planner enters the quantity — nothing is pre-filled
    expect(screen.getByRole('button', { name: 'Create draft run' }).disabled).toBe(true);
    fireEvent.change(qty, { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find machine slots' }));
    expect(await screen.findByText('14:00–17:20')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Create draft run' }));
    await waitFor(() => {
      const c = calls.find((x) => x.method === 'POST' && x.url === '/api/v6/runs');
      expect(c.body).toMatchObject({ so: '26/1', qty: 200 });
      expect(c.headers['Idempotency-Key']).toMatch(/^run-/);
    });
  });

  it('BF-G08: boards report production orders moved automatically after an overrun', async () => {
    installFetch({ '/api/v6/schedule/follow-overruns': [{ poNo: 'OPO-000001-02', from: '2026-12-03 15:00', to: '2026-12-03 18:20', machine: 'LM1' }] });
    renderAt('/ops/execution');
    expect(await screen.findByText(/Moved automatically/)).toBeTruthy();
    expect(screen.getByText(/OPO-000001-02 2026-12-03 15:00 → 2026-12-03 18:20 on LM1/)).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/v6/schedule/follow-overruns')).toBe(true);
  });

  it('AT-09: the MDS opens from the production order and prints its own SO, machine and 200-unit split', async () => {
    renderAt('/ops/pos?id=5');
    fireEvent.click(await screen.findByRole('tab', { name: 'Machine data sheet (MDS/TDS)' }));
    expect(await screen.findByText('Technical instructions')).toBeTruthy();
    const paper = document.querySelector('.v6-paper');
    expect(paper.textContent).toContain('26/1');
    expect(paper.textContent).toContain('PR1');
    expect(paper.textContent).toContain('200 of 10,000');
    expect(paper.textContent).toContain('AF-BOPP');
    expect(screen.queryByLabelText(/Production run|Pick a job|Select JSS/i)).toBeNull();
  });

  it('blocks MDS printing when the template or machine data sheet is not approved', async () => {
    installFetch({ '/api/v6/operation-pos/5/documents': res({ po: PO, order: {}, template: { ...TEMPLATE, approvalStatus: 'DRAFT' }, targets: {}, mdsBlocked: ['Template MDS-CI-FLEXO r1 is not approved yet.'], dpr: [], inkKeys: {}, runPos: [] }) });
    renderAt('/ops/pos?id=5');
    fireEvent.click(await screen.findByRole('tab', { name: 'Machine data sheet (MDS/TDS)' }));
    expect(await screen.findByText('Template MDS-CI-FLEXO r1 is not approved yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '⎙ Print approved MDS/TDS' }).disabled).toBe(true);
  });

  it('AT-11: stop asks for good / waste / notes and sends the totals with an idempotency key', async () => {
    installFetch({ '/api/v6/operation-pos?': res([{ ...PO, status: 'RUNNING' }]) });
    renderAt('/ops/execution');
    fireEvent.click(await screen.findByRole('button', { name: 'Stop / DPR' }));
    expect(screen.getByText(/does not post finished goods/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'Ravi' } });
    fireEvent.change(screen.getByLabelText('Good quantity'), { target: { value: '195' } });
    fireEvent.change(screen.getByLabelText('Waste'), { target: { value: '5' } });
    const go = screen.getByRole('button', { name: 'Stop & submit for QC' });
    expect(go.disabled).toBe(true);       // waste needs a note
    fireEvent.change(screen.getByLabelText('Production notes'), { target: { value: 'setup waste' } });
    fireEvent.click(go);
    await waitFor(() => {
      const c = calls.find((x) => x.url === '/api/v6/operation-pos/5/stop');
      expect(c.body).toMatchObject({ operator: 'Ravi', good: 195, waste: 5, notes: 'setup waste' });
      expect(c.headers['Idempotency-Key']).toMatch(/^stop-/);
    });
  });

  it('AT-12: QC rejection needs a reason; clearance sends inspector and accepted quantity', async () => {
    installFetch({ '/api/v6/operation-pos?': res([{ ...PO, status: 'QC_HOLD' }]), '/api/v6/operation-pos/5': res({ ...PO, status: 'QC_HOLD' }) });
    renderAt('/ops/qc');
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect / decide' }));
    fireEvent.change(await screen.findByLabelText('Inspector'), { target: { value: 'QA1' } });
    fireEvent.change(screen.getByLabelText('QC decision'), { target: { value: 'REJECTED' } });
    expect(screen.getByRole('button', { name: 'Record QC decision' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Rejection reason'), { target: { value: 'shade off' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record QC decision' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/v6/operation-pos/5/qc').body).toMatchObject({ decision: 'REJECTED', inspector: 'QA1', reason: 'shade off' }));
  });
});

describe('15.12 — the Operations menu collapses on its own', () => {
  beforeEach(() => { ROLE = 'superadmin'; installFetch(); localStorage.removeItem('blm_ops_nav_pinned'); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.removeItem('blm_ops_nav_pinned'); });

  it('starts collapsed, and the pin keeps it open in this browser', async () => {
    const { container, unmount } = renderAt('/ops/jss');
    expect(container.querySelector('.v6-layout').className).toMatch(/nav-collapsed/);
    // every page is still a named link while collapsed (the labels are only hidden visually)
    const nav = screen.getByRole('complementary', { name: 'Operations navigation' });
    expect(within(nav).getByRole('link', { name: /JSS Master/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep the menu open' }));
    expect(container.querySelector('.v6-layout').className).toMatch(/nav-pinned/);
    expect(localStorage.getItem('blm_ops_nav_pinned')).toBe('1');
    unmount();
    // a fresh visit opens it pinned, and « collapses it again
    const again = renderAt('/ops');
    expect(again.container.querySelector('.v6-layout').className).toMatch(/nav-pinned/);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }));
    expect(again.container.querySelector('.v6-layout').className).toMatch(/nav-collapsed/);
    expect(localStorage.getItem('blm_ops_nav_pinned')).toBe('0');
  });

  it('the small-screen menu names the page and closes once a page is picked', async () => {
    const { container } = renderAt('/ops/jss');
    const bar = screen.getByRole('button', { name: /JSS Master/ });
    expect(bar).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(bar);
    expect(container.querySelector('.v6-side').className).toMatch(/\bopen\b/);
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Operations navigation' })).getByRole('link', { name: /Sales Orders/ }));
    await waitFor(() => expect(container.querySelector('.v6-side').className).not.toMatch(/\bopen\b/));
    expect(screen.getByRole('button', { name: /Sales Orders/ })).toHaveAttribute('aria-expanded', 'false');
  });
});
