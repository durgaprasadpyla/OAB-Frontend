import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Client 15.12 — JSS & production flow, Phase 1:
//  Change 1  the Specification (Part A) shown below the BOM, read-only, nothing pre-filled;
//  Change 2  material check needs JSS A + B + C (BOM approved), planning A + B + C + D;
//  §2 note   Good, Rejected, Setup and QC Hold quantity for each operation.

let ROLE = 'superadmin';
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: 'u', role: ROLE, realRole: ROLE }) }));

import OpsWorkspace from '../pages/ops/OpsWorkspace.jsx';
import SpecReference from '../components/SpecReference.jsx';

const res = (body, status = 200) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

const SPEC_ROW = {
  spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', jobType: 'Lami Pouch', dispatchForm: 'Pouch',
  material1: 'CC PET', specialty1: 'PLAIN', microns1: '12', filmWidth1: '600',
  material2: 'LDPE - NATURAL', specialty2: '', microns2: '40', filmWidth2: '610',
  gsm: '58.4', ups: '3', width: '250', height: '300',
  specSheet: { layer_gsm: ['16.8', '36.8', ''], single_repeat: '320', zipper: 'Yes', with_glue: 'No', seal_type: 'Side seal' },
  qcRemarks: 'Matt varnish on the back panel',
};

const JSS = {
  spec: 'A1339', jss: { spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP' }, activeVersion: 1, latestVersion: 1,
  gate1: { open: true, reason: '' },
  gateBom: { open: false, reason: 'JSS A1339 v1: BOM not approved — the material check is blocked until Tab 3 (BOM) is approved.' },
  gate2: { open: false, reason: 'JSS A1339 v1: BOM and Machine Data Sheet not approved — Ready to Produce is blocked.' },
  versions: [{ versionNo: 1, status: 'ACTIVE', tabs: [{ tab: 'SPEC', status: 'APPROVED' }, { tab: 'ROUTE', status: 'APPROVED' }, { tab: 'BOM', status: 'PENDING' }, { tab: 'MDS', status: 'PENDING' }], snapshot: {} }],
  working: { SPEC: SPEC_ROW,
    ROUTE: { routeId: 1, routeName: 'PR-LM-PO', stages: [{ seq: 1, departmentId: 1, departmentName: 'Printing', operationKey: 'PRINTING' }], dependencies: [], machines: [] },
    BOM: { baseQty: '1000', baseUom: 'Nos', lines: [{ stageSeq: 1, departmentName: 'Printing', itemCode: 'FILM', itemName: 'BOPP film', qtyPerBase: '1000', uom: 'kg' }] },
    MDS: { settings: [] } },
  history: [],
};
const ORDER = { so: '26/1', spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag', jssVersion: 1, orderQty: 10000, materialReadyQty: 0, scheduledQty: 0,
  availableToPlan: 0, materialUnreadyQty: 10000, materialCoveredQty: 6000, materialCommittedQty: 0, deliveredQty: 0, demandOpenQty: 10000, bomApproved: true,
  gateBom: JSS.gateBom, gate2: JSS.gate2, runs: [], dispatched: 0, invoiced: 0, unitPrice: 2.8, due: '2026-12-20' };
const PO = { id: 5, poNo: 'OPO-000001-01', runId: 1, runNo: 'RUN-000001', so: '26/1', spec: 'A1339', jssVersion: 1, operationKey: 'PRINTING', machineCode: 'PR1', machineName: 'CI Flexo',
  plannedQty: 200, inputCap: 200, planDate: '2026-12-03', shift: 'B', startMin: 840, endMin: 1040, status: 'RUNNING', dependencies: [], dependenciesMet: true,
  materials: [], issues: [], consumption: [], events: [], qc: [], output: [], dpr: [], snapshot: {} };

let calls;
function installFetch(over = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    const method = (opts.method || 'GET').toUpperCase();
    calls.push({ method, url: u, body: opts.body ? JSON.parse(opts.body) : null });
    for (const [k, v] of Object.entries(over)) if (u.startsWith(k)) return typeof v === 'function' ? v(u, method, opts) : res(v);
    if (u.startsWith('/api/v6/me')) return res({ user: 'u', role: ROLE, permissions: ['JSS_PREPARE', 'JSS_APPROVE_SPEC', 'JSS_APPROVE_ROUTE', 'JSS_APPROVE_BOM', 'JSS_APPROVE_MDS', 'RUN_PLAN', 'RUN_RELEASE', 'PO_EXECUTE', 'QC_DECIDE', 'MAT_ISSUE', 'TEMPLATE_APPROVE', 'READY_OVERRIDE'] });
    if (u.startsWith('/api/v6/jss/A1339/mds')) return res({ spec: 'A1339', operations: [] });
    if (u.startsWith('/api/v6/jss/A1339')) return res(JSS);
    if (u.startsWith('/api/v6/jss')) return res([{ spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP', activeVersion: 1, latestVersion: 1 }]);
    if (u.startsWith('/api/v6/orders')) return res([ORDER]);
    if (u.startsWith('/api/v6/order/material')) return res([{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', uom: 'kg', requiredForOrder: 10000, allocated: 6000, issuedNet: 0,
      unitsCovered: 6000, rolls: [], freeRolls: [{ unitId: 7, rollId: 'R-7', free: 500, uom: 'kg' }] }]);
    if (u.startsWith('/api/v6/order/reconciliation')) return res({ orderQty: 10000, materialReadyQty: 0, runs: [] });
    if (u.startsWith('/api/v6/order')) return res(ORDER);
    if (u.startsWith('/api/v6/operation-pos/5')) return res(PO);
    if (u.startsWith('/api/v6/operation-pos')) return res([PO]);
    return res([]);
  });
}
const renderAt = (path) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/ops/*" element={<OpsWorkspace />} /></Routes></MemoryRouter>);

describe('Change 1 — the Specification (Part A) below the BOM', () => {
  afterEach(cleanup);

  it('shows the substrates, the job figures and the filled-in sheet values, read-only', () => {
    render(<SpecReference spec={SPEC_ROW} />);
    const box = screen.getByRole('region', { name: 'Specification reference' });
    expect(box.textContent).toContain('Specifications (Part A), for reference · A1339');
    const rows = within(box).getAllByRole('row').map((r) => r.textContent);
    expect(rows[1]).toBe('PrimaryCC PETPLAIN1260016.8');
    expect(rows[2]).toBe('SecondaryLDPE - NATURAL—4061036.8');
    expect(rows).toHaveLength(3);                       // the empty third substrate is left out
    for (const t of ['Lami Pouch', 'Total GSM 58.4', "UP's 3", 'Width 250 mm', 'Print repeat 320 mm', 'Seal type Side seal', 'Zipper Yes', 'Matt varnish'])
      expect(box.textContent).toContain(t);
    expect(box.textContent).not.toContain('With glue');  // a "No" is not shown
    expect(within(box).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(box).queryAllByRole('spinbutton')).toHaveLength(0);
  });

  it('says so when the JSS has no specification, and renders nothing without a JSS', () => {
    const { container, rerender } = render(<SpecReference spec={null} />);
    expect(container.textContent).toBe('');
    rerender(<SpecReference spec={{ spec: 'A1' }} />);
    expect(screen.getByText('No specification recorded for this JSS yet.')).toBeTruthy();
  });

  it('JSS Master › BOM shows the specification under the BOM lines', async () => {
    ROLE = 'superadmin'; installFetch();
    renderAt('/ops/jss');
    expect(await screen.findByText('A1339 · Poly Bag 1500 g MAP')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /3 · BOM/ }));
    const box = await screen.findByRole('region', { name: 'Specification reference' });
    expect(box.textContent).toContain('CC PET');
    // it sits after the BOM table
    const table = screen.getByText('BOPP film').closest('table');
    expect(table.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('Change 2 — material check needs the JSS BOM approved', () => {
  beforeEach(() => { ROLE = 'superadmin'; installFetch(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('JSS Master shows the BOM checkpoint for the material check beside the planning gate', async () => {
    renderAt('/ops/jss');
    expect(await screen.findByText('Material check · BOM')).toBeTruthy();
    expect(screen.getByText(/the material check is blocked until Tab 3 \(BOM\) is approved/)).toBeTruthy();
    expect(screen.getByText('Gate 2 · BOM + Machine Data Sheet')).toBeTruthy();
  });

  it('Material Readiness explains the block, will not confirm material and offers no roll allocation', async () => {
    renderAt('/ops/readiness?so=26%2F1');
    expect(await screen.findByText(/the material check is blocked until Tab 3/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Material-ready quantity'), { target: { value: '6000' } });
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Allocate roll' })).toBeNull();
    // the note takes the user straight to the tab that needs approving
    expect(screen.getByRole('button', { name: 'Open JSS A1339 · BOM →' })).toBeTruthy();
    // lowering to 0 stays possible
    fireEvent.change(screen.getByLabelText('Material-ready quantity'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(false);
  });

  it('once the BOM is approved the material check opens again', async () => {
    const open = { open: true, reason: '' };
    installFetch({ '/api/v6/orders': [{ ...ORDER, gateBom: open }], '/api/v6/order/material': [{ itemId: 3, itemCode: 'FILM', itemName: 'BOPP film', uom: 'kg', requiredForOrder: 10000,
      allocated: 6000, issuedNet: 0, unitsCovered: 6000, rolls: [], freeRolls: [{ unitId: 7, rollId: 'R-7', free: 500, uom: 'kg' }] }],
      '/api/v6/order/reconciliation': { orderQty: 10000, materialReadyQty: 0, runs: [] }, '/api/v6/order': { ...ORDER, gateBom: open } });
    renderAt('/ops/readiness?so=26%2F1');
    expect(await screen.findByRole('button', { name: 'Allocate roll' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Material-ready quantity'), { target: { value: '6000' } });
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(false);
    expect(screen.queryByText(/the material check is blocked/)).toBeNull();
  });
});

describe('Setup and QC hold quantities for each operation', () => {
  beforeEach(() => { ROLE = 'superadmin'; });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('Stop asks for setup and QC hold beside good / waste / rejected and sends them', async () => {
    installFetch();
    renderAt('/ops/execution');
    fireEvent.click(await screen.findByRole('button', { name: 'Stop / DPR' }));
    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'Ravi' } });
    fireEvent.change(screen.getByLabelText('Good quantity'), { target: { value: '180' } });
    fireEvent.change(screen.getByLabelText('Setup quantity'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('QC hold quantity'), { target: { value: '6' } });
    expect(screen.getByRole('status').textContent).toMatch(/Total entered 194 of 200/);
    fireEvent.click(screen.getByRole('button', { name: 'Stop & submit for QC' }));
    await waitFor(() => {
      const c = calls.find((x) => x.url === '/api/v6/operation-pos/5/stop');
      expect(c.body).toMatchObject({ operator: 'Ravi', good: 180, setup: 8, waste: 0, reject: 0, qcHold: 6 });
    });
  });

  it('Stop shows the running total and refuses more than the order can use', async () => {
    installFetch();
    renderAt('/ops/execution');
    fireEvent.click(await screen.findByRole('button', { name: 'Stop / DPR' }));
    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'Ravi' } });
    fireEvent.change(screen.getByLabelText('Good quantity'), { target: { value: '180' } });
    fireEvent.change(screen.getByLabelText('QC hold quantity'), { target: { value: '30' } });
    expect(screen.getByRole('status').textContent).toMatch(/Total entered 210 of 200 .*reduce it by 10/);
    expect(screen.getByRole('button', { name: 'Stop & submit for QC' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('QC hold quantity'), { target: { value: '20' } });
    expect(screen.getByRole('button', { name: 'Stop & submit for QC' }).disabled).toBe(false);
  });

  it('JSS Master opens on the tab another screen links to', async () => {
    installFetch();
    renderAt('/ops/jss?spec=A1339&tab=BOM');
    expect(await screen.findByRole('region', { name: 'Specification reference' })).toBeTruthy();
  });

  it('QC sees the held quantity and may accept up to good + QC hold', async () => {
    const held = { ...PO, status: 'QC_HOLD', reportedGood: 180, reportedSetup: 8, reportedQcHold: 6, reportedWaste: 4, reportedReject: 2 };
    installFetch({ '/api/v6/operation-pos?': [held], '/api/v6/operation-pos/5': held });
    renderAt('/ops/qc');
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect / decide' }));
    fireEvent.change(await screen.findByLabelText('Inspector'), { target: { value: 'QA1' } });
    const figs = screen.getByLabelText('Reported output');
    expect(figs.textContent).toContain('QC hold6');
    expect(figs.textContent).toContain('Setup8');
    expect(figs.textContent).toContain('Can accept186');
    // accepting only the 180 good leaves the 6 held undecided — that needs a reason
    expect(screen.getByRole('button', { name: 'Record QC decision' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Accepted quantity'), { target: { value: '186' } });
    expect(screen.getByRole('button', { name: 'Record QC decision' }).disabled).toBe(false);
  });
});
