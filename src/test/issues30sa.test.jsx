import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import { installFetch, renderApp } from './harness.jsx';
import PDashboard from '../pages/PDashboard.jsx';
import QC from '../pages/QC.jsx';

// Issues as on 30.09 — Super Admin + the overlay half of QC:
//   SA2 (RED) "Display the stock that is available on the PDashboard page — the same
//       display that is in the stores login Raw Material on Hand page — next to the
//       Item Master." It was a fourth card at the foot of the Item Master tab; it is
//       its own tab now, immediately after Item Master.
//   The CAPA and COA / Food Grade previews sat UNDER the sticky role bar (z-index
//   200 vs 60) — the same clipping the PO preview had: header and buttons hidden.
// (SA1 — the per-department breakdown — is covered in soBomDownload.test.jsx.)

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const res = (body, status = 200) => ({
  status, ok: status < 300, headers: { get: () => 'application/json' },
  json: async () => body, text: async () => JSON.stringify(body),
});

const ON_HAND = [
  { id: 306, code: 'BLM306', name: '700 MM', materialType: 'FILM', subGroup: 'AF BOPP', specialtyName: '', microns: '20',
    departmentName: 'Printing', closingStock: 194.92, unitCount: 1, uom: 'Kg', msl: 50, stockValue: 25000, byStatus: {}, active: true },
];

// An item deleted from the Item Master that still holds stock: the Super Admin sees the
// warning on the read-only board, but the move (a write) is not offered there.
const WITHDRAWN = [
  { id: 360, code: 'BLM360', name: '700 MM (dup)', materialType: 'FILM', subGroup: 'AF BOPP', specialtyName: '',
    closingStock: 40, unitCount: 1, uom: 'Kg' },
];

/** PDashboard on the shared harness, with the stores board's reads answered. */
function mountPDashboard(role) {
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_user', role);
  localStorage.setItem('blm_role', role);
  const saved = installFetch({ purchase: { asl: [], pos: [], priceHistory: [], counter: 0, itemsExtra: [] } }, { role, user: role });
  const base = globalThis.fetch;
  const storesCalls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/api/stores/')) {
      storesCalls.push({ u, method: (opts.method || 'GET').toUpperCase() });
      if (u.includes('/api/stores/on-hand')) return res(ON_HAND);
      if (u.includes('/api/stores/withdrawn')) return res(WITHDRAWN);
      return res([]);
    }
    return base(url, opts);
  };
  render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
  return { saved, storesCalls };
}

const tabLabels = () => [...document.querySelectorAll('.step-tab')].map((t) => t.textContent);

describe('P Dashboard — Stock on Hand sits next to the Item Master', () => {
  ['padmin', 'superadmin'].forEach((role) => {
    it(`is its own tab right after Item Master, read-only (${role})`, async () => {
      const user = userEvent.setup();
      const { storesCalls } = mountPDashboard(role);
      await screen.findByText('📦 PO Tracking');
      const labels = tabLabels();
      expect(labels.indexOf('📦 Stock on Hand')).toBe(labels.indexOf('🗂 Item Master') + 1);

      await user.click(screen.getByText('📦 Stock on Hand'));
      expect(await screen.findByText('Material on hand')).toBeInTheDocument();
      expect(await screen.findByText('BLM306')).toBeInTheDocument();
      // 10.12b: the MSL is defined by the Super Admin here; the Padmin only reads it
      if (role === 'superadmin') {
        expect(screen.getByLabelText('MSL for BLM306')).toHaveValue(50);
        expect(screen.getByText(/Set MSL from 3-month average/)).toBeInTheDocument();
      } else {
        expect(screen.queryByLabelText('MSL for BLM306')).toBeNull();
        expect(screen.queryByText(/Set MSL from 3-month average/)).toBeNull();
        expect(screen.getByText(/read here as it stands; MSL is set by the Super Admin/)).toBeInTheDocument();
      }
      if (role === 'superadmin') {
        // 10.12: "there is no action which I can do on those" — the Super Admin now moves
        // or writes off the withdrawn stock right here, and can delete item codes
        expect(await screen.findByLabelText('Withdrawn items holding stock')).toBeInTheDocument();
        expect(screen.getByText('BLM360')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Move BLM360 stock' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Write off BLM360 stock' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Delete BLM306' })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole('button', { name: /Move .* stock/ })).toBeNull();
        expect(screen.queryByLabelText(/Move .* stock onto/)).toBeNull();
        expect(screen.queryByRole('button', { name: /Delete BLM/ })).toBeNull();
      }
      expect(storesCalls.every((c) => c.method === 'GET')).toBe(true);
    });
  });

  it('10.12: deleting an item code with stock asks where the stock goes, then removes it from the Item Master too', async () => {
    const user = userEvent.setup();
    localStorage.setItem('blm_token', 't');
    localStorage.setItem('blm_user', 'superadmin');
    localStorage.setItem('blm_role', 'superadmin');
    const twin = { ...ON_HAND[0], id: 307, code: 'BLM307', name: '700 MM (right)' };
    const saved = installFetch({ purchase: { asl: [{ company: 'Cosmo', itemCode: 'BLM306' }, { company: 'Cosmo', itemCode: 'BLM307' }],
      pos: [], priceHistory: [], counter: 0, itemsExtra: [{ itemCode: 'BLM306' }, { itemCode: 'BLM307' }] } }, { role: 'superadmin', user: 'superadmin' });
    const base = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      if (u.includes('/api/stores/')) {
        calls.push({ u, method });
        if (u.includes('/api/stores/on-hand')) return res([ON_HAND[0], twin]);
        if (u.includes('/usage')) return res({ id: 306, code: 'BLM306', closingStock: 194.92, unitCount: 1, bomSpecs: ['A1346'] });
        if (method === 'DELETE') return res({ code: 'BLM306', deleted: true, moved: { from: 'BLM306', to: 'BLM307', units: 1 } });
        return res([]);
      }
      return base(url, opts);
    };
    render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
    await user.click(await screen.findByText('📦 Stock on Hand'));
    await user.click(await screen.findByRole('button', { name: 'Delete BLM306' }));
    const dlg = await screen.findByRole('dialog', { name: 'Delete BLM306' });
    expect(within(dlg).getByText(/A1346/)).toBeInTheDocument();
    const go = within(dlg).getByRole('button', { name: 'Delete BLM306' });
    expect(go).toBeDisabled();                       // nothing happens until a target is picked
    await user.selectOptions(within(dlg).getByLabelText('Move BLM306 stock onto'), '307');
    await user.click(go);
    await screen.findByText(/Deleted BLM306\. 1 roll\(s\) moved onto BLM307/);
    expect(calls.find((c) => c.method === 'DELETE').u).toContain('/api/stores/items/306?moveTo=307');
    const purchase = saved.filter((x) => x.key === 'purchase').pop().data;
    expect(purchase.itemsExtra.map((r) => r.itemCode)).toEqual(['BLM307']);
    expect(purchase.asl.map((r) => r.itemCode)).toEqual(['BLM307']);
  });

  it('the Item Master tab is the item master only — the board is no longer tucked under it', async () => {
    const user = userEvent.setup();
    mountPDashboard('padmin');
    await user.click(await screen.findByText('🗂 Item Master'));
    expect((await screen.findAllByPlaceholderText(/Search item/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Material on hand')).toBeNull();
    expect(screen.queryByLabelText('Stock on hand')).toBeNull();
  });

  it('reads the board once — a stable message callback, no re-fetch loop', async () => {
    const user = userEvent.setup();
    const { storesCalls } = mountPDashboard('padmin');
    await user.click(await screen.findByText('📦 Stock on Hand'));
    await screen.findByText('BLM306');
    await new Promise((r) => setTimeout(r, 150));
    expect(storesCalls.filter((c) => c.u.includes('/api/stores/on-hand'))).toHaveLength(1);
  });
});

/* ───────── overlays above the sticky role bar ───────── */

const overlayOf = (node) => {
  let el = node;
  while (el && !(el.style && el.style.position === 'fixed')) el = el.parentElement;
  return el;
};

describe('QC previews open above the role bar', () => {
  it('the CAPA PDF preview', async () => {
    const user = userEvent.setup();
    renderApp(<QC />, {
      modules: { jss: [], customers: [], capa: [{ id: 'c1', no: 'CAPA-1', customer: 'Acme', complaint: 'Seal', status: 'Open' }] },
      role: 'qc',
    });
    await user.click(await screen.findByText('🛠 CAPA'));
    await user.click(await screen.findByLabelText('PDF for CAPA-1'));
    const close = await screen.findByRole('button', { name: 'Close' });
    const overlay = overlayOf(close);
    expect(overlay).toBeTruthy();
    expect(Number(overlay.style.zIndex)).toBeGreaterThanOrEqual(1000);
  });

  it('the COA / Food Grade preview', async () => {
    const user = userEvent.setup();
    const INV = { no: 'BFX/2026-27/001', date: '2026-08-10', customer: 'Acme Foods', po: 'PO-1', items: [{ spec: 'SP-1', qty: 5000, jobName: 'Pouch A' }] };
    renderApp(<QC />, {
      modules: {
        jss: [{ spec: 'SP-1', jobName: 'Pouch A', mic: 51, width: 120, height: 200 }],
        oab: { OAB: { SF: [{ so: '26/500', spec: 'SP-1', poNum: 'PO-1' }], OT: [] }, INV_REG: [INV], lastSO: { y: '26', n: 500 }, lastInvNo: 1 },
        capa: [],
      },
      role: 'qc',
    });
    await user.click(await screen.findByText(/Certificates/));
    await user.click(await screen.findByLabelText('COA for BFX/2026-27/001 SP-1'));
    await user.click(screen.getByText(/Preview \/ Download/));
    const doc = await screen.findByText('CERTIFICATE OF ANALYSIS');
    const overlay = overlayOf(doc);
    expect(overlay).toBeTruthy();
    expect(Number(overlay.style.zIndex)).toBeGreaterThanOrEqual(1000);
    expect(within(overlay).getAllByRole('button').length).toBeGreaterThan(0);
  });
});
