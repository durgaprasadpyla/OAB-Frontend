// 23.12: "In Super Admin login, under Transport Reports, Amazon … the transport costs are
// supposed to be borne by Bloomflex whereas here it is showing as 0/-."
//
// Live data (23.12): all 65 invoices stamped "borne by Bloomflex" — and every Amazon
// invoice — carried freight 0. The Freight box is where freight is BILLED, so nobody typed
// Bloomflex's own cost into it, and the report had nothing to add up. These tests cover
// recording that cost: on the report for invoices already raised, and the invoice page's
// hint for new ones.
import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, oabModule } from './harness.jsx';
import Dashboard from '../pages/Dashboard.jsx';
import TransportReport from '../components/TransportReport.jsx';
import Invoice from '../pages/Invoice.jsx';
import { awaitingBloomflexFreight, customerTransport, transportRows } from '../lib/transport.js';

const customers = [
  { group: 'AMAZON', customer: 'AMAZON SELLER SERVICES PRIVATE LIMITED', dispatchLoc: 'PUNE', transportBorneBy: 'Bloomflex' },
  { group: 'AMAZON', customer: 'AMAZON RETAIL INDIA PRIVATE LIMITED', dispatchLoc: 'MUMBAI', transportBorneBy: 'Bloomflex' },
  { customer: 'KOVAI AGRO FOODS', dispatchLoc: 'Coimbatore', transportBorneBy: 'Customer' },
];
const inv = (no, date, customer, amount, header) => ({ no, date, customer, amount, po: 'PO-' + no, header });
const REG = [
  inv('BL/26-27/764', '2026-12-21', 'AMAZON SELLER SERVICES PRIVATE LIMITED', 142200, { freight: 0, freightBorneBy: 'Bloomflex', transporter: 'SRI SAI ENGINEERING' }),
  inv('BL/26-27/641', '2026-11-06', 'AMAZON SELLER SERVICES PRIVATE LIMITED', 90000, { freight: 0, freightBorneBy: 'Customer', transporter: 'SRI SAI ENGINEERING' }),
  inv('BL/26-27/630', '2026-10-31', 'Amazon Retail India Private Limited', 50000, { freight: 0, transporter: 'SRI SAI ENGINEERING' }),
  inv('BL/26-27/700', '2026-11-20', 'KOVAI AGRO FOODS', 40000, { freight: 1200, freightBorneBy: 'Customer' }),
  inv('BL/26-27/701', '2026-11-21', 'KOVAI AGRO FOODS', 30000, { freight: 0, freightBorneBy: 'Customer' }),
];
const jss = [{ spec: 'A1', customer: 'AMAZON SELLER SERVICES PRIVATE LIMITED', jobName: 'Pouch', status: 'Active' }];

describe('which invoices are still waiting for Bloomflex’s transport cost', () => {
  const rows = transportRows(oabModule({ INV_REG: REG }), { from: '2026-04-01' });

  it('Bloomflex-borne with no freight — stamped so, or a Bloomflex customer that billed nothing', () => {
    expect(awaitingBloomflexFreight(rows, customers).map((r) => r.no).sort())
      .toEqual(['BL/26-27/630', 'BL/26-27/641', 'BL/26-27/764']);
  });

  it('never a customer-borne customer, nor an invoice that already has a cost', () => {
    const withCost = rows.map((r) => (r.no === 'BL/26-27/764' ? { ...r, freight: 3000 } : r));
    expect(awaitingBloomflexFreight(withCost, customers).map((r) => r.no)).not.toContain('BL/26-27/764');
    expect(awaitingBloomflexFreight(rows, customers).map((r) => r.no)).not.toContain('BL/26-27/701');
  });

  it('matches the Customer Master however the name was typed on the invoice', () => {
    expect(customerTransport(customers, 'Amazon Retail India Private Limited')).toBe('Bloomflex');
    expect(customerTransport([{ customer: 'BELLA PREMIER HAPPY HYGIENE CARE PVT LTD', transportBorneBy: 'Customer' }],
      'Bellapremier Happy Hygiene Care Pvt. Ltd')).toBe('Customer');
  });
});

describe('Dashboard → Transport Reports', () => {
  it('lists the Bloomflex-borne invoices with no cost, and an entered cost lands in “Borne by Bloomflex”', async () => {
    const user = userEvent.setup();
    const { saved } = renderApp(<Dashboard />, { modules: { oab: oabModule({ INV_REG: REG }), jss, prices: {}, customers }, role: 'superadmin' });
    await user.click(await screen.findByText(/Transport Reports/, { selector: '.step-tab' }));

    const box = await screen.findByLabelText('Bloomflex-borne invoices without a transport cost');
    expect(box).toHaveTextContent('3 invoices borne by Bloomflex have no transport cost entered');
    expect(screen.getByLabelText('Borne by Bloomflex')).toHaveTextContent('₹0');

    await user.type(screen.getByLabelText('Transport cost for BL/26-27/764'), '4500');
    await user.click(screen.getByLabelText('Save transport cost for BL/26-27/764'));

    await waitFor(() => expect(screen.getByLabelText('Borne by Bloomflex')).toHaveTextContent('4,500'));
    expect(saved.some((s) => s.endpoint === '/api/invoices/bloomflex-freight' && s.body.no === 'BL/26-27/764' && s.body.freight === 4500)).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('recorded on BL/26-27/764');
    // it left the waiting list and is now a line of the invoice-wise report, still Bloomflex-borne
    expect(screen.queryByLabelText('Transport cost for BL/26-27/764')).toBeNull();
    const line = within(screen.getByLabelText('Invoice-wise freight')).getByText('BL/26-27/764').closest('tr');
    expect(line).toHaveTextContent('Bloomflex');
    expect(screen.getByLabelText('Bloomflex-borne invoices without a transport cost')).toHaveTextContent('2 invoices');

    // a typo can be corrected from the invoice-wise line
    await user.click(screen.getByLabelText('Edit transport cost for BL/26-27/764'));
    const edit = screen.getByLabelText('Transport cost for BL/26-27/764');
    await user.clear(edit);
    await user.type(edit, '5400{Enter}');
    await waitFor(() => expect(screen.getByLabelText('Borne by Bloomflex')).toHaveTextContent('5,400'));
  });

  it('an invoice raised before Amazon was set to Bloomflex is re-stamped Bloomflex when its cost is entered', async () => {
    const user = userEvent.setup();
    renderApp(<Dashboard />, { modules: { oab: oabModule({ INV_REG: REG }), jss, prices: {}, customers }, role: 'superadmin' });
    await user.click(await screen.findByText(/Transport Reports/, { selector: '.step-tab' }));
    await user.type(await screen.findByLabelText('Transport cost for BL/26-27/641'), '2000{Enter}');
    await waitFor(() => expect(screen.getByLabelText('Borne by Bloomflex')).toHaveTextContent('2,000'));
    // the customer's own billed freight is untouched
    expect(screen.getByLabelText('Borne by customers')).toHaveTextContent('1,200');
  });

  it('a login that does not raise invoices sees the gap but cannot type into it', async () => {
    renderApp(<TransportReport />, { modules: { oab: oabModule({ INV_REG: REG }), customers }, role: 'mis' });
    expect(await screen.findByLabelText('Bloomflex-borne invoices without a transport cost')).toHaveTextContent('Accounts can enter the costs');
    expect(screen.queryByLabelText('Transport cost for BL/26-27/764')).toBeNull();
  });
});

describe('the invoice page', () => {
  it('says what Freight is for when Bloomflex bears the transport', async () => {
    const user = userEvent.setup();
    const row = { so: '26/1', spec: 'A1', poNum: 'PO-AMZ', customer: 'AMAZON SELLER SERVICES PRIVATE LIMITED', jobName: 'Pouch', jobType: 'StayFresh', poQty: 1000, invDisp: 0, manDisp: 0, fg: 0, dispLoc: 'PUNE' };
    renderApp(<Invoice />, { modules: { oab: oabModule({ SF: [row] }), customers, jss, prices: {} }, role: 'account' });
    const opt = await screen.findByRole('option', { name: 'PO-AMZ' });
    await user.selectOptions(opt.closest('select'), 'PO-AMZ');
    await waitFor(() => expect(screen.getByLabelText('Transport borne by')).toHaveValue('Bloomflex'));
    expect(screen.getByLabelText('Bloomflex freight hint')).toHaveTextContent('not charged to the customer');
    await user.clear(screen.getByLabelText('Freight'));
    await user.type(screen.getByLabelText('Freight'), '3000');
    expect(screen.queryByLabelText('Bloomflex freight hint')).toBeNull();
  });
});
