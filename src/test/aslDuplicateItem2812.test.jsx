import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import PDashboard from '../pages/PDashboard.jsx';

// 28.12: "the Add button can be moved to the top" and "if an item has already been
// added to one supplier, the same item should not be added to the same supplier again"
// (item 674 under Manish Packaging).

function res(status, body) {
  return { status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) };
}
const row = (company, itemCode, more = {}) => ({ company, itemCode, materialType: 'FILM', status: 'Active', ...more });

let saved;
let asl;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_role', 'padmin');
  saved = [];
  asl = [row('Manish Packaging', '674', { certs: [{ name: 'iso.pdf', type: 'pdf', data: 'x' }] }), row('Manish Packaging', '675'), row('Other Films', '6741')];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/api/auth/me')) return res(200, { username: 'padmin', role: 'padmin' });
    if (u.includes('/rest/v1/oab_data')) {
      if ((opts.method || 'GET').toUpperCase() === 'GET') return res(200, [{ id: 6, data: JSON.stringify({ asl, pos: [], priceHistory: [], counter: 0, itemsExtra: [] }), version: 1 }]);
      const body = JSON.parse(opts.body);
      saved.push(body);
      return res(201, { id: body.id, version: 2 + saved.length });
    }
    return res(200, []);
  };
});

async function openAsl() {
  render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
  fireEvent.click(await screen.findByText('🏭 Approved Suppliers'));
  await screen.findByText('Manish Packaging');
}
const addTo = (n) => fireEvent.click(screen.getAllByRole('button', { name: /Add Item/ })[n]);
const type = (n, v) => fireEvent.change(screen.getByLabelText(`Item code row ${n}`), { target: { value: v } });
const saveAsl = () => fireEvent.click(screen.getByRole('button', { name: /Save ASL/ }));

describe('ASL — Add Item on top, one item once per supplier', () => {
  it('shows Add Item above the item lines', async () => {
    await openAsl();
    const btn = screen.getAllByRole('button', { name: /Add Item/ })[0];
    expect(btn.compareDocumentPosition(screen.getByLabelText('Item code row 1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks and refuses the same item under the same supplier, then saves once corrected', async () => {
    await openAsl();
    addTo(0);
    type(1, ' 674 ');
    expect(screen.getAllByText('Already linked to this supplier')).toHaveLength(2);
    saveAsl();
    expect(await screen.findByText(/item 674 is already linked to Manish Packaging/)).toBeInTheDocument();
    expect(saved).toHaveLength(0);
    type(1, '6741');       // the longer code typed through 674 is fine
    expect(screen.queryByText('Already linked to this supplier')).toBeNull();
    saveAsl();
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  it('allows the same item under a different supplier', async () => {
    await openAsl();
    addTo(1);
    type(3, '674');
    expect(screen.queryByText('Already linked to this supplier')).toBeNull();
    saveAsl();
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  it('marks a duplicate stored earlier but does not lock the list', async () => {
    asl.push(row('Manish Packaging', '674'));
    await openAsl();
    expect(screen.getAllByText('Already linked to this supplier')).toHaveLength(2);
    type(2, '676');
    saveAsl();
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  it('keeps the certifications in view after a line is added on top', async () => {
    await openAsl();
    addTo(0);
    expect(screen.getByTitle('Certifications on file')).toBeInTheDocument();
    saveAsl();
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(JSON.parse(saved[0].data).asl.filter((r) => r.certs)).toHaveLength(1);
  });
});
