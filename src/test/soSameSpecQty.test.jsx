// 05.12 — "If the JSS number and PO qty are the same for two SOs, ask him to verify the
// PO number of the earlier SO created and pop-up the same before creating a new SO."
import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, oabModule } from './harness.jsx';
import NewPO from '../pages/NewPO.jsx';
import { sameSpecQty, sameSpecQtyMessage } from '../lib/soDupes.js';

const jss = [{ spec: 'A1', customer: 'Acme', jobName: 'Pouch A', jobType: 'StayFresh', dispatchForm: 'pouch', width: 100, height: 200, gsm: 50, filmWidth: 300, mic: '40', material: 'BOPP', status: 'Active' }];
const prices = { A1: { price: 75, costPrice: 60, transport: 'At Actuals' } };
const customers = [{ customer: 'Acme', dispatchLoc: 'Hyderabad', warehouseName: '', billingAddr: 'Plot 1', gstin: '36ABCDE1234F1Z5', contactPerson: 'Ravi', contactPhone: '9000000000' }];
const earlier = { so: '26/399', spec: 'A1', customer: 'Acme', jobName: 'Pouch A', poQty: 500, invDisp: 0, manDisp: 0, fg: 0, poNum: 'PO-OLD-77', poDate: '2026-11-20' };
const fieldByLabel = (re) => { const lbl = screen.getByText(re); return (lbl.closest('.fg') || lbl.parentElement).querySelector('input, textarea, select'); };

afterEach(() => vi.restoreAllMocks());

describe('the rule', () => {
  const oab = oabModule({ SF: [earlier, { ...earlier, so: '26/350', poNum: 'PO-OLDER', poDate: '2026-10-01' }], OT: [{ ...earlier, so: '26/300', spec: 'B2' }] });

  it('matches the same JSS and the same PO qty only, most recent SO first', () => {
    const m = sameSpecQty(oab, [{ spec: ' a1 ', poQty: '500' }, { spec: 'A1', poQty: 501 }, { spec: 'C3', poQty: 500 }]);
    expect(m).toHaveLength(1);
    expect(m[0].earlier.map((r) => r.so)).toEqual(['26/399', '26/350']);
    const text = sameSpecQtyMessage(m, 'PO-NEW-1');
    expect(text).toContain('Please verify the PO number');
    expect(text).toContain('JSS A1, PO qty 500 — already on SO 26/399: PO PO-OLD-77 dated 20/11/2026, Acme (and 1 more SO)');
    expect(text).toContain("This SO's PO number: PO-NEW-1");
  });

  it('nothing to verify for a new quantity or a new spec', () => {
    expect(sameSpecQty(oab, [{ spec: 'A1', poQty: 0 }, { spec: '', poQty: 500 }])).toEqual([]);
  });
});

describe('New PO Entry — the pop-up before the SO is created', () => {
  async function raise(confirmAnswer) {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(confirmAnswer);
    const r = renderApp(<NewPO />, { modules: { jss, prices, customers, oab: oabModule({ SF: [earlier], lastSO: { y: '26', n: 400 } }) } });
    await screen.findByText('New PO Entry');
    await user.type(fieldByLabel(/PO Number/), 'PO-NEW-1');
    await user.selectOptions(screen.getByLabelText('Customer'), 'Acme');
    await user.click(screen.getByRole('button', { name: /Next: Select SKUs/ }));
    const checks = screen.getAllByRole('checkbox');
    await user.click(checks[checks.length - 1]);
    await user.type(screen.getByLabelText(/^PO qty for /), '500');
    await user.click(screen.getByRole('button', { name: /Review →/ }));
    await screen.findByText('26/401');
    await user.click(screen.getByRole('button', { name: /Add to OAB/ }));
    return { confirm, saved: r.saved };
  }

  it('shows the earlier SO’s PO number, and Cancel creates nothing', async () => {
    const { confirm, saved } = await raise(false);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0]).toContain('already on SO 26/399: PO PO-OLD-77');
    await new Promise((res) => setTimeout(res, 50));
    expect(saved.some((s) => s.endpoint === '/api/sales-orders')).toBe(false);
  });

  it('OK creates the SO as before', async () => {
    const { saved } = await raise(true);
    await waitFor(() => expect(saved.some((s) => s.endpoint === '/api/sales-orders')).toBe(true));
  });
});
