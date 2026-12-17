import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// 17.12: "search with internal code that is BLMU 2347 … search to type with a number
// that is BLM 256 … also search with the item description" — on the one Stock on Hand
// board every login shares.

vi.mock('../lib/xlsx.js', () => ({ exportAOA: vi.fn(), exportObjects: vi.fn(), readSheet: vi.fn(async () => []) }));
vi.mock('../lib/pdf.js', () => ({ elementToPDF: vi.fn(async () => {}), printElement: vi.fn() }));

const res = (body) => ({ status: 200, ok: true, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

const ON_HAND = [
  { id: 1, code: 'BLM256', name: '320 MM X 35 MIC ANTIFOG', materialType: 'FILM', subGroup: 'AF BOPP', microns: '35', uom: 'Kg', closingStock: 100, byStatus: {} },
  { id: 2, code: 'BLM637', name: 'PEARLISED 700 MM', materialType: 'FILM', subGroup: 'PEARL BOPP', microns: '51', uom: 'Kg', closingStock: 50, byStatus: {} },
  { id: 3, code: 'BLM1000', name: 'Cyan ink', materialType: 'INK', subGroup: 'Flexo', uom: 'Kg', closingStock: 10, byStatus: {} },
];
const UNITS = [
  { id: 11, itemId: 1, internalCode: 'BLMU-2347', qtyRemaining: 60, uom: 'Kg', status: 'MOVING' },
  { id: 12, itemId: 1, internalCode: 'BLMU-2348', qtyRemaining: 40, uom: 'Kg', status: 'MOVING' },
  { id: 21, itemId: 2, internalCode: 'BLMU-0900', qtyRemaining: 50, uom: 'Kg', status: 'MOVING' },
];

beforeEach(() => {
  vi.doMock('../data.jsx', () => ({ useData: () => ({ mods: { purchase: { asl: [], pos: [] } }, save: vi.fn() }) }));
  globalThis.fetch = vi.fn(async (url) => {
    const u = String(url);
    if (u.includes('/api/stores/on-hand')) return res(ON_HAND);
    if (/\/api\/stores\/items\/1\/units/.test(u)) return res(UNITS.filter((x) => x.itemId === 1));
    if (u.includes('/api/stores/units')) return res(UNITS);
    return res([]);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); vi.resetModules(); });

async function board() {
  const { default: Stores } = await import('../pages/Stores.jsx');
  render(<Stores />);
  await screen.findByText('BLM256');
}
const shown = () => ON_HAND.map((r) => r.code).filter((c) => screen.queryByText(c));
const search = (v) => fireEvent.change(screen.getByLabelText('Search items'), { target: { value: v } });

describe('Stock on Hand search — 17.12', () => {
  it('finds an item code typed with a space, "BLM 256"', async () => {
    await board();
    search('BLM 256');
    await waitFor(() => expect(shown()).toEqual(['BLM256']));
    search('blm-637');
    await waitFor(() => expect(shown()).toEqual(['BLM637']));
  });

  it('finds the roll by its internal code "BLMU 2347", says which roll, and opens it', async () => {
    await board();
    await waitFor(() => expect(globalThis.fetch.mock.calls.some(([u]) => String(u).includes('/api/stores/units'))).toBe(true));
    search('BLMU 2347');
    await waitFor(() => expect(shown()).toEqual(['BLM256']));
    expect(screen.getByLabelText('Rolls found for BLM256').textContent).toContain('BLMU-2347');
    // the one roll found opens straight away, highlighted
    await waitFor(() => expect(document.querySelector('tr[aria-current="true"]')).not.toBeNull());
    expect(document.querySelector('tr[aria-current="true"]').textContent).toContain('BLMU-2347');
  });

  it('finds by words of the description, in any order', async () => {
    await board();
    search('antifog 320');
    await waitFor(() => expect(shown()).toEqual(['BLM256']));
    search('pearlised');
    await waitFor(() => expect(shown()).toEqual(['BLM637']));
  });

  it('the item code box is typed into, not scrolled — and its list is in number order', async () => {
    await board();
    const box = screen.getByLabelText('Filter by item code');
    expect(box.tagName).toBe('INPUT');
    expect([...document.querySelectorAll('#onhand-item-codes option')].map((o) => o.value)).toEqual(['BLM256', 'BLM637', 'BLM1000']);
    fireEvent.change(box, { target: { value: 'blm 63' } });
    await waitFor(() => expect(shown()).toEqual(['BLM637']));
    fireEvent.click(screen.getByLabelText('Clear item code'));
    await waitFor(() => expect(shown()).toHaveLength(3));
  });
});
