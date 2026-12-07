// 07.12 — "the UOM varies by job when we create invoices … please update the UOMs in
// the OAB tool accordingly" (Bloomflex_JSS_Master_2026_12_07.xlsx)
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import InvoiceDoc from '../components/InvoiceDoc.jsx';
import { DataProvider } from '../data.jsx';
import { JSS_UOM_DEFAULTS, invoiceUnitFor, jssInvoiceUom, uomsFromSheet } from '../lib/jssUom.js';

describe('the invoice unit is set per JSS', () => {
  it("carries the client's 127 JSS from the 07.12 sheet", () => {
    expect(Object.keys(JSS_UOM_DEFAULTS)).toHaveLength(127);
    expect(JSS_UOM_DEFAULTS.A1006).toBe('Kgs');   // roll in kilograms
    expect(JSS_UOM_DEFAULTS.A1049).toBe('Nos');   // a roll invoiced in numbers
    expect(JSS_UOM_DEFAULTS.A1197).toBe('Pcs');   // a roll invoiced in pieces
    expect(JSS_UOM_DEFAULTS.A1035).toBe('Nos');   // a label in numbers
  });

  it('the JSS field wins, then the sheet, then the dispatch form', () => {
    const mods = { jss: [{ spec: 'A1049', dispatchForm: 'Roll' }, { spec: 'A1006', dispatchForm: 'Roll', uom: 'Mtrs' }, { spec: 'Z9', dispatchForm: 'Roll' }], sales: {} };
    expect(invoiceUnitFor({ spec: 'A1049', dispatchForm: 'Roll' }, mods)).toBe('Nos');
    expect(invoiceUnitFor({ spec: 'A1006', dispatchForm: 'Roll' }, mods)).toBe('Mtrs');
    expect(invoiceUnitFor({ spec: 'Z9', dispatchForm: 'Roll' }, mods)).toBe('Kgs');
    expect(invoiceUnitFor({ spec: 'Z8', dispatchForm: 'Pouch' }, mods)).toBe('Pcs');
    expect(jssInvoiceUom(null, ' a1197 ')).toBe('Pcs');
  });

  it('reads Spec + UOM off a JSS Master sheet, skipping units it does not know', () => {
    const { uoms, skipped } = uomsFromSheet([{ Spec: 'a1', UOM: 'kgs' }, { Spec: 'A2', UOM: 'Cages' }, { Spec: '', UOM: 'Pcs' }, { Spec: 'A3', UOM: '' }]);
    expect(uoms).toEqual({ A1: 'Kgs' });
    expect(skipped).toEqual(['A2 (Cages)']);
  });

  it('a roll invoiced in numbers prints Nos on the tax invoice', () => {
    render(<DataProvider><InvoiceDoc header={{ ivNo: 'BL/26-27/950', ivDt: '2026-12-07', gstType: 'IGST' }}
      lines={[{ spec: 'A1049', jobName: 'Lidding Film', qty: 100, rate: 10, lineTotal: 1000, dispatchForm: 'Roll' }]} /></DataProvider>);
    const row = screen.getByText('Lidding Film').closest('tr');
    expect(row.textContent).toContain('Nos');
    expect(row.textContent).not.toContain('Kgs');
  });
});
