import { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import PackingListModal, { buildAutoPackingList } from '../components/PackingListModal.jsx';

// Stateful wrapper so controlled bag inputs actually update when typed into.
function Harness({ initial }) {
  const [its, setIts] = useState(initial);
  return <PackingListModal items={its} setItems={setIts} invNo="BL/26-27/223" header={header} onClose={() => {}} />;
}

const header = {
  ivNo: 'BL/26-27/223', ivDt: '2026-08-20', customer: 'Green Agrevolution Pvt Ltd',
  billingAddr: 'Gurugram, Haryana', shippingAddr: 'Hosur, Tamil Nadu',
  contactPerson: 'Abhinav', contactNo: '7282887846', placeOfSupply: 'Hosur',
};

// Four records — the exact scenario from the bug report (Excel exported all 4, Print
// showed only 1). Print must put every record into the print output.
const items = [
  { jobName: 'Pouch A', spec: 'A1', totalQty: 100, bags: [{ from: 1, to: 50, qty: 50 }, { from: 51, to: 100, qty: 50 }] },
  { jobName: 'Pouch B', spec: 'B2', totalQty: 60, bags: [{ from: 1, to: 60, qty: 60 }] },
  { jobName: 'Pouch C', spec: 'C3', totalQty: 40, bags: [{ from: 1, to: 40, qty: 40 }] },
  { jobName: 'Pouch D', spec: 'D4', totalQty: 25, bags: [{ from: 1, to: 25, qty: 25 }] },
];

/** Stand in for the popup window printPackingList() writes the clean sheet into. */
function stubPrintWindow() {
  const win = { written: '', document: { write(html) { win.written += html; }, close() {} }, print: vi.fn() };
  const spy = vi.spyOn(window, 'open').mockReturnValue(win);
  return { win, spy };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PackingListModal — Print writes the clean sheet for every record', () => {
  it('opens a print window carrying EVERY record, then prints it (parity with production)', () => {
    vi.useFakeTimers();
    const { win } = stubPrintWindow();
    render(<PackingListModal items={items} setItems={() => {}} invNo="BL/26-27/223" header={header} onClose={() => {}} />);

    // All four records are on screen to begin with.
    items.forEach((it) => expect(screen.getByText(it.jobName)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /🖨 Print/i }));

    // The popup document carries every record, plus the consignee block and totals.
    items.forEach((it) => expect(win.written).toContain(it.jobName));
    expect(win.written).toContain('PACKING LIST');
    expect(win.written).toContain('Name of the Consignee');
    expect(win.written).toContain('GRAND TOTAL');
    // …and no editor controls leak into the printed sheet.
    expect(win.written).not.toContain('<input');

    vi.runAllTimers();
    expect(win.print).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('prints the values currently typed into the bag rows', () => {
    const { win } = stubPrintWindow();
    render(<Harness initial={items} />);

    // Type a new "Bag To" value on the first row.
    const firstTo = document.querySelector('#pl-doc tbody tr td:nth-child(2) input');
    fireEvent.change(firstTo, { target: { value: '999' } });

    fireEvent.click(screen.getByRole('button', { name: /🖨 Print/i }));

    // 1–999 is 999 bags of 50 → the printed sheet shows the live figures.
    expect(win.written).toContain('1 – 999');
    expect(win.written).toContain('999 bag(s) = 49,950 pcs');
  });
});

describe('buildAutoPackingList — pre-seeds bags from the spec Qty per Bag, stays typable', () => {
  const qpbOf = (spec) => ({ A1: 25 }[spec] || 0);

  it('spec with a packing standard opens pre-filled: full bags + remainder', () => {
    const [a] = buildAutoPackingList([{ spec: 'A1', jobName: 'Pouch A', qty: 110 }], qpbOf);
    expect(a.bags).toEqual([{ from: 1, to: 4, qty: 25 }, { from: 5, to: 5, qty: 10 }]);
  });

  it('spec without one opens with the classic empty range to type into', () => {
    const [z] = buildAutoPackingList([{ spec: 'ZZ', jobName: 'Mystery', qty: 40 }], qpbOf);
    expect(z.bags).toEqual([{ from: 1, to: '', qty: '' }]);
    expect(z.totalQty).toBe(40);
  });
});

// 30.12: Creamline's list (BL/26-27/723) said "Invoice Qty: 225 kgs" over bags in "pcs".
describe('packing list prints in the item\'s own unit', () => {
  const bag = (from, to, qty) => ({ from, to, qty });
  const film = { jobName: 'Vanilla Sandwich', spec: 'KG1', totalQty: 225, dispatchForm: 'roll', bags: [bag(1, 1, 79), bag(2, 2, 80), bag(3, 3, 66)] };
  const pouch = { jobName: 'Pouch A', spec: 'PC1', totalQty: 100, dispatchForm: 'pouch', bags: [bag(1, 2, 50)] };
  const print = (list) => {
    const { win } = stubPrintWindow();
    render(<Harness initial={list} />);
    fireEvent.click(screen.getByRole('button', { name: /🖨 Print/i }));
    return win.written;
  };
  const openRow = (over) => ({ ...film, bags: [{ from: 1, to: '', qty: '' }], ...over });

  it('shows kgs on every line and total of a Kgs item, on screen and in print', () => {
    const html = print([film]);
    expect(html).toContain('1 bag(s) = 79 kgs');
    expect(html.match(/3 bags \| 225 kgs/g)).toHaveLength(2);
    expect(html).not.toContain('pcs');
    expect(document.querySelector('#pl-doc').textContent).not.toContain('pcs');
  });

  it('keeps kgs and pcs apart in the grand total', () => {
    expect(print([film, pouch])).toContain('5 bags | 225 kgs + 100 pcs');
  });

  it('takes decimal weights for Kgs and whole numbers for pieces', () => {
    render(<Harness initial={[openRow(), { ...pouch, bags: [{ from: 1, to: 1, qty: '' }] }]} />);
    const type = (i, value) => fireEvent.change(screen.getAllByLabelText('Qty per bag')[i], { target: { value } });
    type(0, '25.'); expect(screen.getAllByLabelText('Qty per bag')[0]).toHaveValue('25.');
    type(0, '25.5'); type(1, '10.7');
    fireEvent.change(screen.getAllByLabelText('Bag to')[0], { target: { value: '2' } });
    expect(screen.getByText('2 bags × 25.5 = 51 kgs')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Qty per bag')[1]).toHaveValue('10');
  });

  it('auto-fill puts the balance in a last bag instead of going over the invoice', () => {
    render(<Harness initial={[openRow({ bags: [{ from: 1, to: '', qty: 50 }] })]} />);
    fireEvent.click(screen.getByRole('button', { name: /Auto-fill/ }));
    expect(screen.getByText('4 bags × 50 = 200 kgs')).toBeInTheDocument();
    expect(screen.getByText('1 bags × 25 = 25 kgs')).toBeInTheDocument();
    expect(screen.getByText('✓ Complete')).toBeInTheDocument();
  });

  it('warns when the bags add up to more than the invoice', () => {
    render(<Harness initial={[{ ...film, bags: [bag(1, 3, 80)] }]} />);
    expect(screen.getByText(/15 kgs more than the invoice/)).toBeInTheDocument();
    expect(screen.queryByText('✓ Complete')).toBeNull();
  });

  it('does not split a Kgs line by the pieces-per-bag figure', () => {
    const [k] = buildAutoPackingList([{ spec: 'KG1', qty: 225.5 }], () => 50, () => 'Kgs');
    expect(k).toMatchObject({ totalQty: 225.5, bags: [{ from: 1, to: '', qty: '' }] });
  });
});

// 30.12: "no of reels, packing weight and gross weight … only for the kgs one not pcs one"
describe('reels, packing and gross weight on a Kgs item', () => {
  const film = { jobName: 'Vanilla Sandwich', spec: 'KG1', totalQty: 226, dispatchForm: 'roll', bags: [{ from: 1, to: 2, qty: 80 }, { from: 3, to: 3, qty: 66 }] };
  const pouch = { jobName: 'Pouch A', spec: 'PC1', totalQty: 100, dispatchForm: 'pouch', bags: [{ from: 1, to: 2, qty: 50 }] };
  const type = (label, i, value) => fireEvent.change(screen.getAllByLabelText(label)[i], { target: { value } });

  it('gross = net + packing per bag, totalled over the bags, on screen and in print', () => {
    const { win } = stubPrintWindow();
    render(<Harness initial={[film]} />);
    type('No. of reels', 0, '4'); type('Packing weight', 0, '1.5');
    expect(screen.getAllByLabelText('Gross weight').map((x) => x.textContent)).toEqual(['81.5', '—']);
    const totals = () => [...screen.getByText('Sub-total').closest('tr').children].slice(1, 4).map((x) => x.textContent);
    expect(totals()).toEqual(['—', '—', '—']);            // the last bag is not weighed yet
    type('No. of reels', 1, '3'); type('Packing weight', 1, '1.2');
    expect(totals()).toEqual(['11', '4.2', '230.2']);     // 2×4+3 · 2×1.5+1.2 · 226+4.2
    fireEvent.click(screen.getByRole('button', { name: /🖨 Print/i }));
    ['No. of Reels', 'Packing Wt (kgs)', 'Gross Wt (kgs)', '>81.5<', '>67.2<', '>230.2<'].forEach((t) => expect(win.written).toContain(t));
  });

  it('a pieces list has none of them; a mixed one leaves the pieces item blank', () => {
    const { win } = stubPrintWindow();
    const r = render(<Harness initial={[pouch]} />);
    expect(screen.queryByText('No. of Reels')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /🖨 Print/i }));
    expect(win.written).not.toMatch(/Reels|Gross/);
    r.unmount();
    render(<Harness initial={[film, pouch]} />);
    expect(screen.getAllByLabelText('No. of reels')).toHaveLength(2);   // the film's two bag lines only
  });
});
