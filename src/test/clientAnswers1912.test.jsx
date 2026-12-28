import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// Client 19.12 answers: weight allowance set by the Super Admin, alternate material on one
// production order (QC + PM both approve, remark required, trim as its own waste item), and
// the Operations go-live page (start date, moving open orders in, switch back to the old flow).

let PERMS = ['ALT_REQUEST'];
vi.mock('../auth.jsx', () => ({ useAuth: () => ({ user: 'plant1', role: 'superadmin', realRole: 'superadmin' }) }));

import { pouchFigures, sleeveFigures, labelFigures, weightAllowancePct, weightFactor, flatFromSheet } from '../lib/specSheet.js';
import AlternateMaterial, { trimOf, widthFromName } from '../pages/ops/AlternateMaterial.jsx';
import GoLive from '../pages/ops/GoLive.jsx';

const res = (body, status = 200) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
let calls;
function installFetch(route) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method, url: u, body });
    if (u.startsWith('/api/v6/me')) return res({ user: 'plant1', role: 'plant', permissions: PERMS });
    const r = route(method, u, body);
    return r === undefined ? res({}) : r;
  });
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('weight allowance (Super Admin setting)', () => {
  it('defaults to 2 % and follows the Super Admin value, 0 included', () => {
    expect(weightAllowancePct({})).toBe(2);
    expect(weightFactor({})).toBe(1.02);
    expect(weightAllowancePct({ weight_allowance_pct: 3.5 })).toBe(3.5);
    expect(weightFactor({ weight_allowance_pct: 3.5 })).toBe(1.035);
    expect(weightFactor({ weight_allowance_pct: 0 })).toBe(1);
    expect(weightAllowancePct({ weight_allowance_pct: 'x' })).toBe(2);
  });

  it('every pouch, sleeve and label weight uses it', () => {
    const pouch = { pouch_height: 100, pouch_width: 100, gsm_override: 50 };
    expect(pouchFigures(pouch, 50).weight).toBeCloseTo((200 * 100 * 50 * 1.02) / 1e6, 4);
    expect(pouchFigures(pouch, 50, 1.05).weight).toBeCloseTo((200 * 100 * 50 * 1.05) / 1e6, 4);
    expect(sleeveFigures({ sleeve_height: 100, open_width: 200 }, 50, 1).weight).toBeCloseTo(1, 4);
    expect(labelFigures({ label_height: 100, label_width: 100 }, 50, 1.1).weight).toBeCloseTo(0.55, 4);
    // the JSS row written from the sheet carries the Super Admin's allowance
    const flat = flatFromSheet({ weight_allowance_pct: 5 }, [], { ...pouch }, 'Pouch');
    expect(flat.pouch_weight).toBeCloseTo((200 * 100 * 50 * 1.05) / 1e6, 4);
  });
});

describe('alternate material — helpers', () => {
  it('reads the width from the item name and works out the trim', () => {
    expect(widthFromName('BOPP film 625 mm')).toBe(625);
    expect(widthFromName('BOPP film 625MM X 20 MIC')).toBe(625);
    expect(widthFromName('Lamination adhesive PU')).toBe(null);
    expect(trimOf(250, 600, 625)).toBe(10);
    expect(trimOf(250, 625, 600)).toBe(0);      // narrower → no trim
    expect(trimOf(250, '', 625)).toBe(0);
  });
});

const PO = { id: 13, poNo: 'OPO-000005-01', status: 'RELEASED', materials: [{ itemId: 1, itemCode: 'BLM032', itemName: 'BOPP film 500 mm', requiredQty: 480, uom: 'kg' }] };
const ITEMS = [{ id: 1, code: 'BLM032', name: 'BOPP film 500 mm', uom: 'kg', widthMm: 500 }, { id: 4, code: 'BLM045', name: 'BOPP film 525 mm', uom: 'kg', widthMm: 525, microns: 20 }];

describe('alternate material — production order section', () => {
  it('requests with a remark; widths and trim come from the Item Master', async () => {
    PERMS = ['ALT_REQUEST'];
    installFetch((m, u) => {
      if (u.startsWith('/api/master/items')) return res(ITEMS);
      if (m === 'POST' && u === '/api/v6/operation-pos/13/alternates') return res({ id: 9, status: 'PENDING' });
    });
    const onChanged = vi.fn();
    render(<AlternateMaterial p={PO} alts={[]} onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole('button', { name: '＋ Use alternate material' }));
    await waitFor(() => expect(calls.some((c) => c.url.startsWith('/api/master/items'))).toBe(true));
    fireEvent.change(screen.getByLabelText('Alternate item code'), { target: { value: 'BLM045' } });
    expect(screen.getByLabelText('BOM width').value).toBe('500');
    expect(screen.getByLabelText('Alternate width').value).toBe('525');
    fireEvent.change(screen.getByLabelText('Alternate quantity'), { target: { value: '505' } });
    expect(screen.getByLabelText('Trim').value).toBe(String(Math.round((505 * 25 / 525) * 1000) / 1000));
    const go = screen.getByRole('button', { name: 'Request approval' });
    expect(go.disabled).toBe(true);                       // the remark is required
    expect(screen.getByRole('status').textContent).toMatch(/the remark/);
    fireEvent.change(screen.getByLabelText('Alternate remark'), { target: { value: '500 mm out of stock' } });
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    const sent = calls.find((c) => c.method === 'POST').body;
    expect(sent).toMatchObject({ stdItemId: 1, altItemId: 4, altRequiredQty: 505, remark: '500 mm out of stock', stdWidthMm: 500, altWidthMm: 525 });
  });

  it('QC sees its approve button; the Production Manager side waits', async () => {
    PERMS = ['ALT_APPROVE_QC'];
    installFetch((m, u) => {
      if (m === 'POST' && u === '/api/v6/alternates/9/approve') return res({ id: 9, status: 'PENDING', qcBy: 'qc1' });
    });
    const onChanged = vi.fn();
    const alt = { id: 9, status: 'PENDING', stdItemId: 1, stdItemCode: 'BLM032', stdItemName: 'BOPP film 500 mm', altItemCode: 'BLM045', altItemName: 'BOPP film 525 mm',
      altRequiredQty: 505, altUom: 'kg', stdWidthMm: 500, altWidthMm: 525, trimQty: 24.048, remark: '500 mm out of stock', qcBy: null, pmBy: null };
    render(<AlternateMaterial p={PO} alts={[alt]} onChanged={onChanged} />);
    expect(await screen.findByText(/trim 24\.048 kg \(waste\)/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve as PM' })).toBeNull();
    expect(screen.getByText('Waiting')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Approve as QC' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ side: 'QC' });
  });
});

describe('Operations go-live page', () => {
  it('shows the switch and moves the ready orders in; switching off needs a reason', async () => {
    let on = true;
    installFetch((m, u, b) => {
      if (u === '/api/v6/flow' && m === 'GET') return res({ on, startDate: '2026-12-21', ordersInOperations: 7, history: [] });
      if (u === '/api/v6/flow' && m === 'PUT') { if (b.on === false) on = false; return res({ on, startDate: '2026-12-21', ordersInOperations: 7, history: [] }); }
      if (u === '/api/v6/flow/migration' && m === 'GET') return res({ ready: [{ so: '26/7', spec: 'A1339', jssVersion: 4, customer: 'Amazon', jobName: 'Poly Bag', balance: 400 }],
        blocked: [{ so: '26/8', spec: 'Z9', customer: 'Haldiram', jobName: 'Namkeen', balance: 100, reason: 'JSS Z9 has no approved Specifications + Route — approve it in JSS Master, then run this again.' }] });
      if (u === '/api/v6/flow/migration' && m === 'POST') return res({ added: 1, blocked: [] });
    });
    render(<GoLive />);
    expect(await screen.findByText('● Operations flow is ON')).toBeTruthy();
    expect(await screen.findByText('26/7')).toBeTruthy();
    expect(screen.getByText(/JSS Z9 has no approved/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move 1 order into Operations' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Move 1' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/v6/flow/migration')).toBe(true));
    expect(await screen.findByText(/1 open order moved into Operations/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Return to the old flow…' }));
    const off = await screen.findByRole('button', { name: 'Switch OFF' });
    expect(off.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason for switching off'), { target: { value: 'planner errors' } });
    fireEvent.click(off);
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.body && c.body.on === false && c.body.reason === 'planner errors')).toBe(true));
    expect(await screen.findByText('● Old flow — Operations is switched OFF')).toBeTruthy();
  });
});

// Client route-flow note 21.12: every operation's output is an item (A31048/LAMINATION …) with rolls and stickers.
import OutputRolls, { traceLine, rollSplitOk, rollsBody, measureText, OutputSticker } from '../pages/ops/OutputRolls.jsx';

const ROLLS = [
  { id: 1, rollNo: 1, rollCode: 'BLMU-41', itemCode: 'A31048/LAMINATION', itemName: 'Namkeen 200 g — after Lamination', kind: 'SFG', qty: 100, uom: 'kg',
    poNo: 'OPO-000007-02', so: '26/9', prodNo: 'BLM/Prod/26/004', splitNo: 1, splitOf: 2, ts: '2026-12-21T09:00:00Z',
    inputs: [{ rollId: 'BLMU-12', type: 'ROLL' }, { rollId: 'BLMU-15', type: 'ROLL' }, { rollId: 'BLMU-30', type: 'ADHESIVE' }, { rollId: 'BLMU-33', type: 'INK' }] },
  { id: 2, rollNo: 0, rollCode: 'OPO-000007-02/WS', itemCode: 'A31048/LAMINATION-WS', itemName: 'Namkeen 200 g — waste at Lamination', kind: 'WASTE', qty: 12, uom: 'kg', inputs: [] },
];

describe('route flow — output item, rolls and sticker', () => {
  it('traces the input rolls', () => {
    expect(traceLine(ROLLS[0])).toBe('BLMU-12 + BLMU-15 + BLMU-30 + BLMU-33');
  });

  it('28.12: rolls are counted in kg / metres — every semi-finished roll needs one of them', () => {
    const a = { qty: '100', kg: '52.5', metres: '1200' }, b = { qty: '88', kg: '', metres: '1050' };
    expect(rollSplitOk(188, [a, b])).toBe(true);
    expect(rollSplitOk(188, [a, { ...b, metres: '' }])).toBe(false);
    expect(rollSplitOk(188, [a, { ...b, metres: '' }], true)).toBe(true);     // finished goods may leave both blank
    expect(rollSplitOk(188, [a, { ...b, kg: '0' }])).toBe(false);
    expect(rollSplitOk(188, [a, { ...b, qty: '80' }])).toBe(false);           // pieces must match what QC accepted
    expect(rollSplitOk(188, [])).toBe(false);
    expect(rollsBody([a, b])).toEqual([{ qty: 100, kg: 52.5, metres: 1200 }, { qty: 88, metres: 1050 }]);
    expect(measureText({ kg: 52.5, metres: 1200 })).toBe('52.5 kg · 1,200 m');
    expect(measureText({ metres: 1050 })).toBe('1,050 m');
    render(<OutputSticker roll={{ ...ROLLS[0], uom: 'Nos', kg: 52.5, metres: 1200 }} />);
    expect(screen.getByTestId('output-sticker').textContent).toContain('52.5 kg · 1,200 m100 Nos');
  });

  it('the sticker prints the item code, the roll id, the input trace and the GRN / adhesive / ink boxes', () => {
    render(<OutputSticker roll={ROLLS[0]} />);
    const st = screen.getByTestId('output-sticker');
    expect(st.textContent).toContain('A31048/LAMINATION');
    expect(st.textContent).toContain('BLMU-41');
    expect(st.textContent).toContain('BLMU-12 + BLMU-15 + BLMU-30 + BLMU-33');
    expect(st.textContent).toContain('BLMU-12, BLMU-15');
    expect(st.textContent).toContain('BLM/Prod/26/004 (1/2)');
    expect(screen.getByLabelText('Code 128 barcode BLMU-41')).toBeTruthy();
  });

  it('lists the rolls and the waste line on the production order; stickers only for real rolls', () => {
    render(<OutputRolls p={{ outputRolls: ROLLS }} />);
    expect(screen.getByText('A31048/LAMINATION-WS')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: '🏷 Sticker' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '🏷 Print all stickers' }));
    expect(screen.getByRole('dialog', { name: 'Output roll stickers' })).toBeTruthy();
  });
});

import { histDetails } from '../pages/ops/GoLive.jsx';
describe('Go-live history in words', () => {
  it('shows a reason, a start date or the orders moved in — never raw data', () => {
    expect(histDetails('{"reason":"planner errors"}')).toBe('Reason: planner errors');
    expect(histDetails({ added: 1, leftOut: 0 })).toBe('1 order moved in');
    expect(histDetails({ added: 3, leftOut: 2 })).toBe('3 orders moved in, 2 left out');
    expect(histDetails('{"reason":""}')).toBe('—');
    expect(histDetails({ startDate: '2026-12-21' })).toMatch(/^Start date 21 Dec 2026$/);
  });
});

import { OutputSticker as Sticker2 } from '../pages/ops/OutputRolls.jsx';
describe('Sticker GRN boxes trace back to the received rolls', () => {
  it('a laminated roll made from earlier rolls names the GRN film / granules and the adhesive', () => {
    const roll = { rollCode: 'BLMU-9', itemCode: 'B2001/LAMINATION', kind: 'SFG', qty: 145, uom: 'Nos',
      inputs: [{ rollId: 'BLMU-5', type: 'ROLL' }, { rollId: 'BLMU-7', type: 'ROLL' }, { rollId: 'AD-31', type: 'ADHESIVE' }],
      origins: [{ rollId: 'GR-31', type: 'ROLL' }, { rollId: 'FR-31', type: 'ROLL' }, { rollId: 'AD-31', type: 'ADHESIVE' }] };
    const { container } = render(<Sticker2 roll={roll} />);
    const t = container.textContent;
    expect(t).toContain('BLMU-5 + BLMU-7 + AD-31');   // Roll ID line: what it was made from
    expect(t).toContain('GR-31, FR-31');             // GRN roll ID: what came from the suppliers
  });
});
