// 30.12 — a roll is ordered in metres and billed in Kgs: the metres come off the order.
import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Invoice from '../pages/Invoice.jsx';
import { balanceQtyFor, metresForKg } from '../lib/invoiceBalance.js';
import { renderApp, oabModule } from './harness.jsx';

const roll = { dispatchForm: 'Roll', filmWidth: 555, gsm: 54 };

describe('kg to metres', () => {
  it('reverses the client sheet: 4186 m of 555 mm at 54 GSM is 125.45 kg', () => {
    expect(metresForKg(roll, null, 125.4544)).toBe(4186);
    expect(metresForKg({ ...roll, gsm: '' }, null, 100)).toBeNull();
    expect(metresForKg({ ...roll, jobType: 'Shrink Sleeve' }, null, 100)).toBeNull();
  });

  it('only a roll billed in Kgs is converted; a typed figure wins; slightly over closes the balance', () => {
    expect(balanceQtyFor({ dispatchForm: 'Pouch' }, null, 'Pcs', 200, '', 1000)).toMatchObject({ convert: false, qty: 200 });
    expect(balanceQtyFor(roll, null, 'Mtrs', 200, '', 1000)).toMatchObject({ convert: false, qty: 200 });
    expect(balanceQtyFor(roll, null, 'Kgs', 30, '', 5000)).toMatchObject({ convert: true, qty: 1001 });
    expect(balanceQtyFor(roll, null, 'Kgs', 30, '980', 5000).qty).toBe(980);
    expect(balanceQtyFor(roll, null, 'Kgs', 30, '', 980).qty).toBe(980);
    expect(balanceQtyFor(roll, null, 'Kgs', 30, '', 500).qty).toBe(1001);
  });
});

async function open(spec) {
  const user = userEvent.setup();
  const row = { so: '26/9', spec: 'R9', customer: 'Acme', jobName: 'Roll job', jobType: 'Lamination', dispLoc: 'Hyderabad', poNum: 'PO9', poDate: '2026-12-01', poQty: 10000, invDisp: 0, manDisp: 0, fg: 0, dispatchForm: 'Roll' };
  const r = renderApp(<Invoice />, { modules: { jss: [{ spec: 'R9', dispatchForm: 'Roll', ...spec }], prices: {}, customers: [{ customer: 'Acme', dispatchLoc: 'Hyderabad', billingAddr: 'x' }], oab: oabModule({ OT: [row], lastInvNo: 222 }) } });
  await screen.findByText('Invoice');
  const by = (re) => [...document.querySelectorAll('.fg')].find((f) => f.querySelector('label') && re.test(f.querySelector('label').textContent)).querySelector('input,select');
  await user.selectOptions(by(/PO Number/), 'PO9');
  await user.type(by(/Transporter Name/), 'TransCo');
  await user.click(screen.getByRole('checkbox'));
  await user.type(screen.getByText(/Invoice Qty in Kgs/).parentElement.querySelector('input'), '125');
  await user.type(screen.getByText(/Rate per Piece/).parentElement.querySelector('input'), '200');
  return { user, ...r };
}

describe('invoice screen', () => {
  it('bills the Kgs and sends the metres to take off the order', async () => {
    const { user, saved } = await open({ filmWidth: 555, gsm: 54 });
    expect(screen.getByLabelText('Metres off the order')).toHaveAttribute('placeholder', '4171');
    expect(screen.getByText(/Balance after this invoice: 5,829/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Generate Invoice/ }));
    await user.click(await screen.findByRole('button', { name: /Confirm and Update OAB/ }));
    await waitFor(() => expect(saved.some((x) => x.id === 1)).toBe(true));
    const mod = saved.find((x) => x.id === 1).data;
    expect(mod.INV_REG[0]).toMatchObject({ qty: 125, amount: 25000 });
    expect(mod.OAB.OT[0].invDisp).toBe(4171);
  });

  it('asks for the quantity when the JSS has no width or GSM', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { user } = await open({});
    await user.click(screen.getByRole('button', { name: /Generate Invoice/ }));
    expect(alert).toHaveBeenCalledWith(expect.stringMatching(/order quantity to deduct/));
    expect(screen.queryByText('TAX INVOICE')).toBeNull();
    await user.type(screen.getByLabelText('Order quantity to deduct'), '4000');
    await user.click(screen.getByRole('button', { name: /Generate Invoice/ }));
    expect(await screen.findByText('TAX INVOICE')).toBeInTheDocument();
    alert.mockRestore();
  });
});
