import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Client 15.12 — JSS & production flow, Phase 2 (approved items that do not wait on the client):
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

const ORDER = { so: '26/1', spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag', jssVersion: 1, orderQty: 10000, materialReadyQty: 6000, scheduledQty: 400,
  availableToPlan: 5600, materialUnreadyQty: 4000, materialCoveredQty: 6000, materialCommittedQty: 400, deliveredQty: 0, demandOpenQty: 10000, bomApproved: true,
  gate1: { open: true }, gate2: { open: true }, prodNo: 'BLM/Prod/26/004',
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
