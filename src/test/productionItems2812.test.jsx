import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import PDashboard from '../pages/PDashboard.jsx';
import ItemFlowNote from '../components/ItemFlowNote.jsx';
import { withFlowRows } from '../lib/bomFlow.js';
import { boughtItems, producedItems, jssOfItem } from '../lib/productionItems.js';

// Client route-flow note, clear copy of 28.12 (JSS A31048, 3A → 5A → 6E → 10B):
//  · the BOM lists the item the previous operation made as the next one's input;
//  · the items the plant makes show in the Item Master, apart from what is bought.

const STAGES = [
  { seq: 1, departmentId: 3, departmentName: 'Lamination' }, { seq: 2, departmentId: 5, departmentName: 'Curing' },
  { seq: 3, departmentId: 6, departmentName: 'Pouching' }, { seq: 4, departmentId: 9, departmentName: 'Packing' },
];
const FLOW = [
  { seq: 1, inputItems: [], outputItem: 'A31048/LAMINATION' }, { seq: 2, inputItems: ['A31048/LAMINATION'], outputItem: 'A31048/SLITTING' },
  { seq: 3, inputItems: ['A31048/SLITTING'], outputItem: 'A31048/POUCHING' }, { seq: 4, inputItems: ['A31048/POUCHING'], outputItem: 'A31048/FG' },
];
const LINES = [
  { stageSeq: 1, departmentId: 3, departmentName: 'Lamination', itemCode: 'BLM034', qtyPerBase: '10' },
  { stageSeq: null, departmentId: 6, departmentName: 'Pouching', itemCode: 'BLM099', qtyPerBase: '1' },
];

describe('the BOM with the previous operation’s item', () => {
  afterEach(cleanup);

  it('reads as the client drew it', () => {
    const rows = withFlowRows(LINES, STAGES, FLOW);
    expect(rows.map((r) => `${r.stageSeq ?? '-'}:${r.itemCode}${r.fromPrevious ? '*' : ''}`))
      .toEqual(['1:BLM034', '2:A31048/LAMINATION*', '3:A31048/SLITTING*', '-:BLM099', '4:A31048/POUCHING*']);
    expect(rows.filter((r) => r.makes).map((r) => r.makes)).toEqual(['A31048/LAMINATION', 'A31048/SLITTING', 'A31048/POUCHING', 'A31048/FG']);
    expect(LINES[0].makes).toBeUndefined();   // the BOM itself is untouched
  });

  it('loses no line, and is the plain BOM when there is no route or no lines', () => {
    const stray = { stageSeq: 9, departmentId: 99, itemCode: 'STRAY' };
    expect(withFlowRows([...LINES, stray], STAGES, FLOW).at(-1)).toBe(stray);
    expect(withFlowRows(LINES, [], undefined)).toBe(LINES);
    expect(withFlowRows([], STAGES, FLOW)).toEqual([]);
  });

  it('the QC editor note names what comes in and what is made', () => {
    render(<ItemFlowNote inputs={['A31048/LAMINATION']} output="A31048/SLITTING" />);
    expect(screen.getByLabelText('Item flow').textContent).toBe('From previous operationA31048/LAMINATION→makesA31048/SLITTING');
    cleanup();
    const { container } = render(<ItemFlowNote />);
    expect(container.firstChild).toBeNull();
  });
});

const ITEMS = [
  { id: 1, code: 'BLM034', name: 'BOPP 500 mm', uom: 'kg', itemType: null, active: true },
  { id: 3, code: 'A31048/SLITTING', name: 'Job — after Slitting', uom: 'Nos', itemType: 'Production output', materialType: 'Semi-finished', active: true },
  { id: 2, code: 'A31048/LAMINATION', name: 'Job — after Lamination', uom: 'Nos', itemType: 'Production output', materialType: 'Semi-finished', active: true },
];
const res = (status, body) => ({ status, ok: status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

describe('items made in production', () => {
  it('are told apart from bought items', () => {
    expect(boughtItems(ITEMS).map((i) => i.code)).toEqual(['BLM034']);
    expect(producedItems(ITEMS).map((i) => i.code)).toEqual(['A31048/LAMINATION', 'A31048/SLITTING']);
    expect(jssOfItem('A31048/LAMINATION')).toBe('A31048');
    expect(boughtItems(null)).toEqual([]);
  });

  let saved;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('blm_token', 't');
    localStorage.setItem('blm_role', 'padmin');
    saved = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      if (u.includes('/api/auth/me')) return res(200, { username: 'padmin', role: 'padmin' });
      if (u.includes('/api/master/departments') || u.includes('/api/master/uoms')) return res(200, []);
      if (u.includes('/api/master/items')) return res(200, ITEMS);
      if (u.includes('/rest/v1/oab_data')) {
        if (method === 'GET') return res(200, [{ id: 6, data: JSON.stringify({ asl: [], pos: [], priceHistory: [], counter: 0, itemsExtra: [{ itemCode: 'BLM034', specificMaterial: 'BOPP 500 mm', uom: 'kg' }] }), version: 1 }]);
        const b = JSON.parse(opts.body); saved.push(b);
        return res(201, { id: b.id, version: 2 });
      }
      return res(200, {});
    };
  });
  afterEach(cleanup);

  it('are listed read-only in the Item Master, searchable, and never saved into the purchase list', async () => {
    render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
    fireEvent.click(await screen.findByText('\u{1F5C2} Item Master'));
    const card = await screen.findByLabelText('Items made in production');
    await within(card).findByText('A31048/LAMINATION');
    expect(within(card).queryByText('BLM034')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('Search item…'), { target: { value: 'slitting' } });
    expect(within(card).queryByText('A31048/LAMINATION')).toBeNull();
    expect(within(card).getByText('A31048/SLITTING')).toBeTruthy();
    fireEvent.click(screen.getByText('💾 Save'));
    await waitFor(() => expect(saved.length).toBe(1));
    expect(saved[0].data).toContain('BLM034');
    expect(saved[0].data).not.toContain('A31048/');
  });
});
