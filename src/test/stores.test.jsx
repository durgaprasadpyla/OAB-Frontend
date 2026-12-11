import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import Stores from '../pages/Stores.jsx';
import { landingPath, canAccess } from '../lib/roles.js';

// Stores Login. The board is the landing page: every item in the master with its
// characteristics, the closing stock DERIVED from the physical rolls, and its MSL;
// a row expands into those rolls with their location and disposition. The other
// desks receive material (GRN), tell the planner when a PO will land, and move
// stock to and from the shop floor.

function res(status, body) {
  return { status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) };
}

const BOARD = [
  { id: 1, code: 'FILM-BOPP20', name: 'BOPP Film 20mic', uom: 'Kg', materialType: 'BOPP', subGroup: 'Films',
    specialtyName: 'High Barrier', microns: '20', departmentName: 'Printing',
    msl: 500, closingStock: 400, unitCount: 2, stockValue: 48000, belowMsl: true },
  { id: 2, code: 'INK-CYAN', name: 'Cyan Ink', uom: 'Kg', materialType: 'Ink', subGroup: 'Chemicals',
    specialtyName: '', microns: '', departmentName: 'Printing',
    msl: 10, closingStock: 25, unitCount: 1, stockValue: 7762, belowMsl: false },
];
const UNITS = [
  { id: 11, itemId: 1, internalCode: 'BLMU-1', supplierCode: 'CF-9931', supplier: 'Cosmos Films', location: 'Rack A1',
    uom: 'Kg', qtyReceived: 400, qtyRemaining: 250, widthMm: 1200, price: 120, expiryDate: null, status: 'MOVING',
    parentUnitId: null, receivedAt: '2026-08-01T10:00:00Z' },
  { id: 12, itemId: 1, internalCode: 'BLMU-2', supplierCode: 'CF-9940', supplier: 'Cosmos Films', location: 'Rack B2',
    uom: 'Kg', qtyReceived: 150, qtyRemaining: 150, widthMm: 700, price: 120, expiryDate: '2027-01-31', status: 'NON_MOVING',
    parentUnitId: 11, receivedAt: '2026-08-20T10:00:00Z' },
];

let calls, extraPos;
beforeEach(() => {
  calls = [];
  extraPos = [];
  localStorage.clear();
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_role', 'stores');
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ u, method, body });
    if (u.includes('/api/auth/me')) return res(200, { username: 'store1', role: 'stores' });
    if (u.includes('/api/stores/on-hand')) return res(200, BOARD);
    if (u.match(/\/api\/stores\/items\/\d+\/units/)) return res(200, UNITS);
    if (u.match(/\/api\/stores\/items\/\d+\/msl/)) return res(200, { itemId: 1, msl: body.msl });
    if (u.match(/\/api\/stores\/units\/\d+\/status/)) return res(200, { unitId: 12, status: body.status });
    if (u.includes('/api/stores/grns')) return method === 'POST'
      // 30.09 §S7b: a GRN booked against a PO says what it left that PO at
      ? res(201, { grnNo: 'GRN/2026/1', units: [{ unitId: 99, internalCode: 'BLMU-9' }], ...(body.poNum ? { poNum: body.poNum, poStatus: 'Closed' } : {}) })
      : res(200, []);
    if (u.includes('/api/stores/issues/batch')) return res(201, { slipNo: 'ISS/2026/1', so: body.so, department: body.department, totalQty: 150, lines: [{ unitId: 11, internalCode: 'BLMU-1', qty: 150, remaining: 100 }] });
    if (u.includes('/api/stores/so-context')) return res(200, { so: '26/500', found: true, spec: 'A1', route: { departments: [{ seq: 1, departmentName: 'Printing' }] }, bom: { found: true, items: [{ itemId: 1, itemCode: 'FILM-BOPP20', itemName: 'BOPP Film 20mic', departmentName: 'Printing' }] } });
    if (u.includes('/api/stores/returns')) return res(200, { unitId: 11, returned: [{ unitId: 21, internalCode: 'BLMU-P1' }, { unitId: 22, internalCode: 'BLMU-P2' }] });
    if (u.includes('/api/stores/txns')) return res(200, []);
    if (u.includes('/api/stores/po-eta')) return res(200, []);
    if (u.includes('/api/master/items')) return res(200, [
      { id: 1, code: 'FILM-BOPP20', name: 'BOPP Film 20mic', uom: 'Kg', materialType: 'BOPP', subGroup: 'Films', specialtyName: 'High Barrier' },
      // Issues 6: the widths a BOPP / Films roll may be cut to are the family's own codes
      { id: 7, code: 'FILM-300', name: '300 MM', uom: 'Kg', materialType: 'BOPP', subGroup: 'Films', specialtyName: 'High Barrier', widthMm: 300 },
      { id: 8, code: 'FILM-200', name: '200 MM', uom: 'Kg', materialType: 'BOPP', subGroup: 'Films', specialtyName: 'High Barrier', widthMm: 200 },
      { id: 2, code: 'INK-CYAN', name: 'Cyan Ink', uom: 'Kg', materialType: 'Ink', subGroup: 'Chemicals', specialtyName: 'Surface' },
      { id: 3, code: 'INK-WHITE', name: 'White Ink', uom: 'Kg', materialType: 'Ink', subGroup: 'Chemicals', specialtyName: 'Reverse' },
    ]);
    if (u.includes('/rest/v1/oab_data')) {
      return res(200, [{ id: 6, data: JSON.stringify({
        asl: [
          { company: 'Cosmos Films', itemCode: 'FILM-BOPP20' },
          { company: 'Siegwerk India', itemCode: 'INK-CYAN' },
          { company: 'Flint Group', itemCode: 'INK-CYAN' },
          { company: 'Sun Chemical', itemCode: 'INK-WHITE' },
          { company: 'Unmapped Traders' },
        ],
        pos: [{ poNum: 'BLM/PUR/2026-2027/7', poDate: '2026-08-20', supplier: 'Cosmos Films', status: 'Open',
                items: [{ item: 'BOPP Film 20mic', qty: 500, unit: 'Kg', rate: 120, receivedQty: 0 }] },
              // 30.09 §S7a: neither of these is expected any more
              { poNum: 'BLM/PUR/2026-2027/6', poDate: '2026-08-10', supplier: 'Cosmos Films', status: 'Closed',
                items: [{ itemCode: 'FILM-BOPP20', item: 'BOPP Film 20mic', qty: 100, unit: 'Kg', rate: 118, receivedQty: 100 }] },
              { poNum: 'BLM/PUR/2026-2027/8', poDate: '2026-08-22', supplier: 'Sun Chemical', status: 'Cancelled', cancelled: true,
                items: [{ itemCode: 'INK-WHITE', item: 'White Ink', qty: 20, unit: 'Kg', rate: 300, receivedQty: 0 }] },
              // POs Purchase raises AFTER the stores desk signed in (review P1)
              ...extraPos],
      }), version: 1 }]);
    }
    return res(200, []);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mount = () => render(<MemoryRouter><AuthProvider><DataProvider><Stores /></DataProvider></AuthProvider></MemoryRouter>);

describe('Stores — the material-on-hand board', () => {
  it('is where the stores login lands, and only stores / super admin may open it', () => {
    expect(landingPath('stores')).toBe('/stores');
    expect(canAccess('stores', '/stores')).toBe(true);
    expect(canAccess('superadmin', '/stores')).toBe(true);
    expect(canAccess('qc', '/stores')).toBe(false);
  });

  it('lists every item with its characteristics, closing stock and MSL', async () => {
    mount();
    const row = (await screen.findByText('FILM-BOPP20')).closest('tr');
    ['BOPP', 'Films', 'High Barrier', '20', 'Printing'].forEach((v) => {
      expect(within(row).getByText(v)).toBeInTheDocument();
    });
    // closing stock — and, with nothing reserved, the BloomFlex V2 Free column shows
    // the same 400, so two cells carry it (Reserved shows 0).
    expect(within(row).getAllByText('400')).toHaveLength(2);
    // 10.12b: shown to the stores desk, defined by the Super Admin
    expect(within(row).queryByLabelText('MSL for FILM-BOPP20')).toBeNull();
    expect(within(row).getAllByText('500').length).toBeGreaterThan(0);
  });

  it('offers the five filters the stores desk works by', async () => {
    mount();
    await screen.findByText('FILM-BOPP20');
    ['Filter by material', 'Filter by sub-group', 'Filter by speciality', 'Filter by microns', 'Filter by department']
      .forEach((l) => expect(screen.getByLabelText(l)).toBeInTheDocument());

    // filtering by material leaves only the matching item
    fireEvent.change(screen.getByLabelText('Filter by material'), { target: { value: 'Ink' } });
    await waitFor(() => expect(screen.queryByText('FILM-BOPP20')).toBeNull());
    expect(screen.getByText('INK-CYAN')).toBeInTheDocument();
  });

  it('expands a row into its rolls, with location, lineage and a disposition each', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByText('FILM-BOPP20'));

    const roll = await screen.findByText('BLMU-1');
    const rollRow = roll.closest('tr');
    expect(within(rollRow).getByText('Rack A1')).toBeInTheDocument();      // where it is
    expect(within(rollRow).getByText('CF-9931')).toBeInTheDocument();      // supplier's own label
    expect(within(rollRow).getByText('Cosmos Films')).toBeInTheDocument(); // where it came from

    // the child roll is marked as a split of its parent
    const child = screen.getByText('BLMU-2').closest('tr');
    expect(within(child).getByText(/split/)).toBeInTheDocument();

    // …and its disposition can be changed to any of the five
    const sel = screen.getByLabelText('Status of BLMU-2');
    ['Moving', 'Non-moving', 'Rejected', 'Returned', 'Sample'].forEach((o) => {
      expect(within(sel).getByRole('option', { name: o })).toBeTruthy();
    });
    fireEvent.change(sel, { target: { value: 'REJECTED' } });
    await waitFor(() => expect(calls.some((c) => c.u.includes('/units/12/status') && c.body.status === 'REJECTED')).toBe(true));
  });

  it('10.12b: the stores desk cannot type the MSL or remove a roll — the Super Admin does', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('FILM-BOPP20');
    expect(screen.queryByLabelText('MSL for FILM-BOPP20')).toBeNull();
    expect(screen.queryByText(/Set MSL from 3-month average/)).toBeNull();
    await user.click(screen.getByText('FILM-BOPP20'));
    await screen.findByText('BLMU-1');
    expect(screen.queryByRole('button', { name: 'Remove BLMU-1' })).toBeNull();
  });
});

describe('Stores — purchase orders, GRN, issues and returns', () => {
  it('lets stores promise the planner a date against a purchase-order line', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/Purchase Orders/));
    const eta = await screen.findByLabelText('Expected date for BOPP Film 20mic on BLM/PUR/2026-2027/7');
    fireEvent.change(eta, { target: { value: '2026-09-20' } });
    fireEvent.blur(eta);
    await waitFor(() => expect(calls.some((c) => c.u.includes('/po-eta') && c.method === 'PUT'
      && c.body.expectedDate === '2026-09-20')).toBe(true));
  });

  it('lists only the POs still expected — "Open POs only" hides cancelled and closed ones (30.09 §S7a)', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/Purchase Orders/));
    await screen.findByLabelText('Expected date for BOPP Film 20mic on BLM/PUR/2026-2027/7');
    expect(screen.queryByText('BLM/PUR/2026-2027/8')).toBeNull();     // cancelled
    expect(screen.queryByText('BLM/PUR/2026-2027/6')).toBeNull();     // closed
    expect(screen.queryByRole('columnheader', { name: /told by/i })).toBeNull();
    // the old line names its item through the one Item Master item with that description
    const row = screen.getByText('BLM/PUR/2026-2027/7').closest('tr');
    await waitFor(() => expect(within(row).getByText('FILM-BOPP20')).toBeInTheDocument());
    expect(within(row).getByText('BOPP')).toBeInTheDocument();
    expect(within(row).getByText('High Barrier')).toBeInTheDocument();
    // unticking shows them all, each with its own status
    await user.click(screen.getByRole('checkbox', { name: 'Open POs only' }));
    expect(within(screen.getByText('BLM/PUR/2026-2027/8').closest('tr')).getByText('Cancelled')).toBeInTheDocument();
    expect(within(screen.getByText('BLM/PUR/2026-2027/6').closest('tr')).getByText('Closed')).toBeInTheDocument();
  });

  it('picks the GRN’s PO from the open POs, and re-reads the PO it closed (30.09 §PU2 / §S7b)', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/GRN/));
    await screen.findByText('📥 New goods receipt');
    const po = screen.getByLabelText('Purchase order');
    expect(po.tagName).toBe('SELECT');
    // no typed number any more — only the POs still expected, plus "none"
    await waitFor(() => expect([...po.options].map((o) => o.value)).toEqual(['', 'BLM/PUR/2026-2027/7']));
    expect(po.options[0].text).toBe('— no PO (direct purchase) —');
    // picking the PO names its supplier
    fireEvent.change(po, { target: { value: 'BLM/PUR/2026-2027/7' } });
    expect(screen.getByLabelText('Supplier')).toHaveValue('Cosmos Films');
    expect(screen.getByText(/Verify against BLM\/PUR\/2026-2027\/7/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Item for line 1')).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText('Item for line 1'), { target: { value: 'FILM-BOPP20' } });
    fireEvent.change(screen.getByLabelText('Quantity line 1'), { target: { value: '500' } });
    await user.click(screen.getByRole('button', { name: /Receive material/ }));

    await waitFor(() => expect(calls.some((c) => c.u.includes('/api/stores/grns') && c.method === 'POST')).toBe(true));
    const at = calls.findIndex((c) => c.u.includes('/api/stores/grns') && c.method === 'POST');
    expect(calls[at].body.poNum).toBe('BLM/PUR/2026-2027/7');
    // the purchase module is re-read, so the PO list shows what the GRN did to it
    await waitFor(() => expect(calls.slice(at + 1).some((c) => c.u.includes('oab_data?id=eq.6'))).toBe(true));
    expect(await screen.findByText(/BLM\/PUR\/2026-2027\/7 is now fully received and closed/)).toBeInTheDocument();
  });

  it('drops the PO when a different supplier is chosen', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/GRN/));
    await screen.findByText('📥 New goods receipt');
    await waitFor(() => expect([...screen.getByLabelText('Purchase order').options].length).toBe(2));
    fireEvent.change(screen.getByLabelText('Purchase order'), { target: { value: 'BLM/PUR/2026-2027/7' } });
    fireEvent.change(screen.getByLabelText('Supplier'), { target: { value: 'Sun Chemical' } });
    expect(screen.getByLabelText('Purchase order')).toHaveValue('');
    // Sun Chemical's only PO is cancelled — nothing to receive against
    expect([...screen.getByLabelText('Purchase order').options].map((o) => o.value)).toEqual(['']);
    expect(screen.getByText(/No open PO for Sun Chemical/)).toBeInTheDocument();
  });

  it('sees a PO Purchase raised after sign-in — on opening the GRN, on opening the PO list, and on the PO tab (review P1)', async () => {
    const user = userEvent.setup();
    const newPo = (n) => ({ poNum: `BLM/PUR/2026-2027/${n}`, poDate: '2026-09-30', supplier: 'Cosmos Films', status: 'Open',
      items: [{ itemCode: 'FILM-BOPP20', item: 'BOPP Film 20mic', qty: 50, unit: 'Kg', rate: 120, receivedQty: 0 }] });
    mount();
    await screen.findByText('FILM-BOPP20');                  // signed in, module 6 loaded
    const reads6 = () => calls.filter((c) => c.u.includes('oab_data') && c.method === 'GET').length;
    await waitFor(() => expect(reads6()).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 50));            // the sign-in read has landed

    // the purchase desk raises a PO while the stores desk sits on its board
    extraPos.push(newPo(9));
    await user.click(screen.getByText(/GRN/));
    await screen.findByText('📥 New goods receipt');
    const opts = () => [...screen.getByLabelText('Purchase order').options].map((o) => o.value);
    await waitFor(() => expect(opts()).toContain('BLM/PUR/2026-2027/9'));

    // …and another a minute later: opening the PO list reads module 6 again
    extraPos.push(newPo(10));
    expect(opts()).not.toContain('BLM/PUR/2026-2027/10');
    fireEvent.focus(screen.getByLabelText('Purchase order'));
    await waitFor(() => expect(opts()).toContain('BLM/PUR/2026-2027/10'));
    fireEvent.change(screen.getByLabelText('Purchase order'), { target: { value: 'BLM/PUR/2026-2027/10' } });
    expect(screen.getByLabelText('Supplier')).toHaveValue('Cosmos Films');

    // the Purchase Orders tab re-reads it on opening too
    extraPos.push(newPo(11));
    await user.click(screen.getByText('📄 Purchase Orders'));
    expect(await screen.findByText('BLM/PUR/2026-2027/11')).toBeInTheDocument();
  });

  it('receives a GRN with the supplier label, internal code, location, price and expiry', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/GRN/));
    await screen.findByText('📥 New goods receipt');

    // Issues 2.4 §9/§12: the supplier is named once, on the receipt, and it decides
    // which items may be received against it — so it comes first.
    fireEvent.change(screen.getByLabelText('Supplier'), { target: { value: 'Cosmos Films' } });
    await waitFor(() => expect(screen.getByLabelText('Item for line 1')).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText('Item for line 1'), { target: { value: 'FILM-BOPP20' } });
    fireEvent.change(screen.getByLabelText('Quantity line 1'), { target: { value: '400' } });
    fireEvent.change(screen.getByLabelText('Supplier code line 1'), { target: { value: 'CF-1234' } });
    fireEvent.change(screen.getByLabelText('Internal code line 1'), { target: { value: 'BLMU-9' } });
    fireEvent.change(screen.getByLabelText('Location line 1'), { target: { value: 'Rack C3' } });
    fireEvent.change(screen.getByLabelText('Price line 1'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Expiry line 1'), { target: { value: '2027-06-30' } });
    await user.click(screen.getByRole('button', { name: /Receive material/ }));

    await waitFor(() => expect(calls.some((c) => c.u.includes('/api/stores/grns') && c.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.u.includes('/api/stores/grns') && c.method === 'POST');
    expect(post.body.lines[0]).toMatchObject({
      itemId: 1, qty: 400, supplierCode: 'CF-1234', internalCode: 'BLMU-9', location: 'Rack C3', price: 120, expiryDate: '2027-06-30',
    });
    // §12: one GRN, one supplier — carried from the header onto every line.
    expect(post.body.lines[0].supplier).toBe('Cosmos Films');
    expect(post.body.supplier).toBe('Cosmos Films');
  });

  // ── Issues 2.6: the client could not raise a GRN at all ──────────────────
  //
  //  "while adding a GRN supplier drop down is empty … without selecting a supplier
  //   I will not be able to add any item"  — the list is the approved-supplier list,
  //   which lives in module 6; the stores role could not read it (403) so the box
  //   came back empty and the whole screen was unusable. The read is now granted
  //   (AuthzService), and the picker narrows to the material instead of the reverse:
  //
  //  "Under the supplier drop-down I have some 175 suppliers. In order to have a
  //   limited supplier list, I will select the item, specialty and subgroup first."

  const openGrn = async (user) => {
    mount();
    await user.click(screen.getByText(/GRN/));
    await screen.findByText('📥 New goods receipt');
  };
  const supplierNames = () => [...screen.getByLabelText('Supplier').options].slice(1).map((o) => o.text);

  it('fills the supplier picker from the approved-supplier list', async () => {
    const user = userEvent.setup();
    await openGrn(user);
    expect(supplierNames()).toEqual(['Cosmos Films', 'Flint Group', 'Siegwerk India', 'Sun Chemical', 'Unmapped Traders']);
    expect(screen.getByText(/All 5 suppliers/)).toBeInTheDocument();
  });

  it('narrows the supplier list down to the companies that supply the chosen material', async () => {
    const user = userEvent.setup();
    await openGrn(user);
    // material first…
    fireEvent.change(screen.getByLabelText('Material type filter'), { target: { value: 'Ink' } });
    await waitFor(() => expect(supplierNames()).toEqual(['Flint Group', 'Siegwerk India', 'Sun Chemical']));
    expect(screen.getByText(/3 of 5 suppliers supply this material/)).toBeInTheDocument();
    // …then speciality cuts it to the one company on that item
    fireEvent.change(screen.getByLabelText('Speciality filter'), { target: { value: 'Reverse' } });
    await waitFor(() => expect(supplierNames()).toEqual(['Sun Chemical']));
    expect(screen.getByText(/1 of 5 suppliers supplies this material/)).toBeInTheDocument();
  });

  it('falls back to every supplier when the approved list has none for that material', async () => {
    const user = userEvent.setup();
    await openGrn(user);
    // BOPP's only approved supplier is on FILM-BOPP20; pick a speciality nothing maps to
    fireEvent.change(screen.getByLabelText('Material type filter'), { target: { value: 'BOPP' } });
    await waitFor(() => expect(supplierNames()).toEqual(['Cosmos Films']));
    fireEvent.change(screen.getByLabelText('Speciality filter'), { target: { value: 'High Barrier' } });
    await waitFor(() => expect(supplierNames()).toEqual(['Cosmos Films']));
    // an item with no ASL row at all → the desk still gets the full list, never an
    // empty box: the receipt has to be booked either way.
    fireEvent.change(screen.getByLabelText('Material type filter'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Speciality filter'), { target: { value: 'Surface' } });
    await waitFor(() => expect(supplierNames()).toEqual(['Flint Group', 'Siegwerk India']));
  });

  it('narrows the items to that supplier once one is chosen, and suggests their PO', async () => {
    const user = userEvent.setup();
    await openGrn(user);
    // the item box stays shut until a supplier is named (§12: one GRN, one supplier)
    expect(screen.getByLabelText('Item for line 1')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Material type filter'), { target: { value: 'Ink' } });
    fireEvent.change(screen.getByLabelText('Supplier'), { target: { value: 'Siegwerk India' } });
    await waitFor(() => expect(screen.getByLabelText('Item for line 1')).not.toBeDisabled());
    // Issues 3.0: the item is typed against a datalist (by code or name), so what is
    // OFFERED is the datalist's options rather than a select's.
    const offered = [...document.querySelectorAll('#grn-items-0 option')].map((o) => o.value);
    expect(offered).toEqual(['INK-CYAN']);   // Issues 3.1: the code alone; the description reads back beside it
  });

  it('offers the header fields in the order the receipt is worked: material, then paperwork', async () => {
    const user = userEvent.setup();
    await openGrn(user);
    // Issues 3.1: "I want the paperwork to move to the top and material type,
    // subgroup, speciality, supplier drop-down everything to move to the bottom."
    const order = ['GRN number', 'Purchase order', 'GRN date', 'Invoice date', 'Invoice number',
      'Material type filter', 'Sub group filter', 'Speciality filter', 'Supplier']
      .map((l) => screen.getByLabelText(l));
    for (let i = 1; i < order.length; i++) {
      // eslint-disable-next-line no-bitwise
      const after = order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING;
      expect(after, `${order[i].getAttribute('aria-label')} should come after ${order[i - 1].getAttribute('aria-label')}`).toBeTruthy();
    }
  });

  it('issues from the oldest roll and returns a split roll as two new rolls', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText(/Issues & Returns/));
    fireEvent.change(await screen.findByLabelText('Item'), { target: { value: '1' } });

    // the roll list is oldest-first, and the top one is flagged as the FIFO pick
    const rollSel = await screen.findByLabelText('Roll');
    const opts = [...rollSel.querySelectorAll('option')].map((o) => o.textContent);
    expect(opts[1]).toContain('BLMU-1');
    expect(opts[1]).toContain('①');

    // Issues 6 §7-8: the sale order first — its route names the department and its
    // BOM the material — then the rolls go onto ONE slip and out together.
    fireEvent.change(screen.getByLabelText('Sale order'), { target: { value: '26/500' } });
    await waitFor(() => expect([...screen.getByLabelText('Department').options].map((o) => o.value).filter(Boolean)).toEqual(['Printing']));
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Printing' } });
    fireEvent.change(await screen.findByLabelText('Item'), { target: { value: '1' } });
    const rollSel2 = await screen.findByLabelText('Roll');
    await waitFor(() => expect([...rollSel2.options].length).toBeGreaterThan(1));
    fireEvent.change(rollSel2, { target: { value: '11' } });
    // BloomFlex V2: the roll goes out whole — its full 250 remaining, filled in, not typed
    await waitFor(() => expect(screen.getByLabelText('Quantity')).toHaveValue(250));
    await user.click(screen.getByRole('button', { name: /Add to slip/ }));
    await user.click(screen.getByRole('button', { name: /Issue & print slip/ }));
    await waitFor(() => expect(calls.some((c) => c.u.includes('/api/stores/issues/batch')
      && c.body.lines[0].unitId === 11 && c.body.lines[0].qty === 250 && c.body.so === '26/500' && c.body.department === 'Printing')).toBe(true));

    // now the 1200 comes back as a 300 and a 200 — under the codes of those widths
    await user.click(screen.getByText('↙ Receive a return'));
    fireEvent.change(screen.getByLabelText('Sale order'), { target: { value: '' } });
    fireEvent.change(await screen.findByLabelText('Item'), { target: { value: '1' } });
    await waitFor(() => expect([...screen.getByLabelText('Roll').options].length).toBeGreaterThan(1));
    fireEvent.change(screen.getByLabelText('Roll'), { target: { value: '11' } });
    await user.click(screen.getByLabelText('Returned as narrower rolls'));
    // Issues 4.1: a row is "N rolls, each W mm wide and K kg" — one roll of each here.
    //
    // The amounts are what actually FITS. BLMU-1 is a 1200 mm / 400 Kg roll that has
    // already produced BLMU-2 (700 mm / 150 Kg), so only 500 mm and 250 Kg of it are
    // left to give — the cap is cumulative across everything the parent has produced,
    // not per return. 300 + 200 mm and 150 + 100 Kg is the whole of that remainder.
    fireEvent.change(screen.getByLabelText('Returned rolls 1'), { target: { value: '1' } });
    // Issues 6 §9-10: the width IS an item code of the roll's own family — there is
    // no free-text width any more.
    await waitFor(() => expect([...screen.getByLabelText('Returned width 1').options].map((o) => o.value).filter(Boolean)).toEqual(['8', '7']));
    fireEvent.change(screen.getByLabelText('Returned width 1'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Returned weight 1'), { target: { value: '150' } });
    await user.click(screen.getByRole('button', { name: /Another roll back/ }));
    fireEvent.change(screen.getByLabelText('Returned rolls 2'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Returned width 2'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('Returned weight 2'), { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: /Receive return/ }));

    await waitFor(() => expect(calls.some((c) => c.u.includes('/api/stores/returns'))).toBe(true));
    const ret = calls.find((c) => c.u.includes('/api/stores/returns'));
    expect(ret.body.unitId).toBe(11);
    expect(ret.body.children).toEqual([
      expect.objectContaining({ qty: 150, widthMm: 300, itemId: 7 }),
      expect.objectContaining({ qty: 100, widthMm: 200, itemId: 8 }),
    ]);
  });
});
