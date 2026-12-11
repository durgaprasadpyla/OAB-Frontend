// 10.12 (afternoon) — client asks:
//  · "where in super admin login will the approval request be present?" → JSS Master's
//    ⏳ Awaiting approval filter, submitted JSS listed first.
//  · a delete on the internal unit (BLMU-985), not only on the item code (BLM013).
//  · move a roll between moving / non-moving from the Super Admin's board.
//  · the MSL shown in Stores, defined in the Super Admin login (P Dashboard › Stock on Hand).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import { installFetch } from './harness.jsx';
import PDashboard from '../pages/PDashboard.jsx';
import { submittedTabs } from '../pages/ops/JssMaster.jsx';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const res = (body, status = 200) => ({
  status, ok: status < 300, headers: { get: () => 'application/json' },
  json: async () => body, text: async () => JSON.stringify(body),
});

const ON_HAND = [
  { id: 13, code: 'BLM013', name: '450 MM', materialType: 'FILM', subGroup: 'PET', specialtyName: '', microns: '12',
    departmentName: 'Printing', closingStock: 300, unitCount: 2, uom: 'Kg', msl: 50, stockValue: 25000, byStatus: {}, active: true },
];
const UNITS = [
  { id: 985, itemId: 13, internalCode: 'BLMU-985', qtyRemaining: 100, qtyReceived: 100, uom: 'Kg', location: 'A1', status: 'MOVING' },
  { id: 986, itemId: 13, internalCode: 'BLMU-986', qtyRemaining: 200, qtyReceived: 200, uom: 'Kg', location: 'A1', status: 'MOVING' },
];

function mountSA() {
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_user', 'superadmin');
  localStorage.setItem('blm_role', 'superadmin');
  installFetch({ purchase: { asl: [], pos: [], priceHistory: [], counter: 0, itemsExtra: [] } }, { role: 'superadmin', user: 'superadmin' });
  const base = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/api/stores/')) {
      const method = (opts.method || 'GET').toUpperCase();
      calls.push({ u, method, body: opts.body ? JSON.parse(opts.body) : null });
      if (u.includes('/api/stores/on-hand')) return res(ON_HAND);
      if (u.includes('/api/stores/items/13/units')) return res(UNITS);
      if (u.includes('/units/985/write-off')) return res({ unitId: 985, internalCode: 'BLMU-985', qty: 100 });
      if (u.includes('/units/985/status')) return res({ unitId: 985, status: 'NON_MOVING' });
      if (u.includes('/items/13/msl')) return res({ itemId: 13, msl: 75 });
      return res([]);
    }
    return base(url, opts);
  };
  render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
  return calls;
}

async function openStock(user) {
  await screen.findByText('📦 PO Tracking');
  await user.click(screen.getByText('📦 Stock on Hand'));
  await screen.findByText('BLM013');
}

describe('Super Admin › P Dashboard › Stock on Hand', () => {
  it('defines the MSL there', async () => {
    const user = userEvent.setup();
    const calls = mountSA();
    await openStock(user);
    const msl = screen.getByLabelText('MSL for BLM013');
    fireEvent.change(msl, { target: { value: '75' } });
    fireEvent.blur(msl);
    await waitFor(() => expect(calls.some((c) => c.u.includes('/items/13/msl') && c.method === 'PUT' && c.body.msl === 75)).toBe(true));
  });

  it('moves one roll to non-moving, and removes one roll (BLMU-985) — not the whole item code', async () => {
    const user = userEvent.setup();
    const calls = mountSA();
    await openStock(user);
    await user.click(screen.getByText('BLM013'));
    await screen.findByText('BLMU-985');

    fireEvent.change(screen.getByLabelText('Status of BLMU-985'), { target: { value: 'NON_MOVING' } });
    await waitFor(() => expect(calls.some((c) => c.u.includes('/units/985/status') && c.body.status === 'NON_MOVING')).toBe(true));

    vi.spyOn(window, 'prompt').mockReturnValue('issued, never booked out');
    await user.click(screen.getByRole('button', { name: 'Remove BLMU-985' }));
    await waitFor(() => expect(calls.some((c) => c.u.includes('/units/985/write-off') && c.method === 'POST'
      && c.body.reason === 'issued, never booked out')).toBe(true));
    expect(await screen.findByText(/Removed BLMU-985/)).toBeInTheDocument();
    // the item code itself was not touched
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('Cancel on the prompt removes nothing', async () => {
    const user = userEvent.setup();
    const calls = mountSA();
    await openStock(user);
    await user.click(screen.getByText('BLM013'));
    await screen.findByText('BLMU-985');
    vi.spyOn(window, 'prompt').mockReturnValue(null);
    await user.click(screen.getByRole('button', { name: 'Remove BLMU-985' }));
    expect(calls.some((c) => c.u.includes('/write-off'))).toBe(false);
  });
});

describe('JSS Master — where the approval requests are', () => {
  it('a JSS with a submitted tab is awaiting approval; approved / pending ones are not', () => {
    expect(submittedTabs({ tabs: { SPEC: 'SUBMITTED', ROUTE: 'APPROVED', BOM: 'PENDING' } })).toEqual(['SPEC']);
    expect(submittedTabs({ tabs: { SPEC: 'APPROVED' } })).toEqual([]);
    expect(submittedTabs({})).toEqual([]);
  });
});
