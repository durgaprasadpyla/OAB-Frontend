import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import PDashboard from '../pages/PDashboard.jsx';

// 19.12: "I have added a couple of suppliers on the PDashboard page in the approved
// suppliers list. I went back to the item master … The suppliers that I have
// created have vanished." — "Save Supplier" only put the supplier on screen; leaving
// the tab before "Save ASL" lost it without a word.

function res(status, body) {
  return { status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) };
}

let saved;
let confirmSpy;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_role', 'padmin');
  saved = [];
  const asl = [{ company: 'Welset Polypack Pvt Ltd', contact: 'Dinesh', itemCode: 'BLM030', materialType: 'GRANULES', subGroup: 'LDPE', status: 'Active' }];
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (u.includes('/api/auth/me')) return res(200, { username: 'padmin', role: 'padmin' });
    if (u.includes('/rest/v1/oab_data')) {
      if (method === 'GET') return res(200, [{ id: 6, data: JSON.stringify({ asl, pos: [], priceHistory: [], counter: 0, itemsExtra: [] }), version: 1 }]);
      saved.push(body);
      return res(201, { id: body.id, version: 2 + saved.length });
    }
    return res(200, []);
  };
});

const mount = () => render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
const lastSavedAsl = () => JSON.parse(saved[saved.length - 1].data).asl;

describe('ASL — a new supplier is saved when "Save Supplier" is clicked', () => {
  it('stores the supplier at once, so it is still there after a visit to the Item Master', async () => {
    mount();
    fireEvent.click(await screen.findByText('🏭 Approved Suppliers'));
    await screen.findByText('Welset Polypack Pvt Ltd');
    fireEvent.click(screen.getByRole('button', { name: /Add Supplier/ }));
    fireEvent.change(screen.getByLabelText('Company Name *'), { target: { value: 'Acme Rolltech Pvt Ltd' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Supplier/ }));
    await waitFor(() => expect(saved.length).toBe(1));
    expect(lastSavedAsl().map((r) => r.company)).toEqual(['Acme Rolltech Pvt Ltd', 'Welset Polypack Pvt Ltd']);
    // nothing unsaved now — the Item Master opens without a question, and back again the supplier is there
    fireEvent.click(screen.getByText('🗂 Item Master'));
    expect(confirmSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('🏭 Approved Suppliers'));
    expect(await screen.findByText('Acme Rolltech Pvt Ltd')).toBeInTheDocument();
  });

  it('asks before leaving the tab with unsaved edits, and stays when told to', async () => {
    mount();
    fireEvent.click(await screen.findByText('🏭 Approved Suppliers'));
    await screen.findByText('Welset Polypack Pvt Ltd');
    fireEvent.change(screen.getByLabelText('Item code row 1'), { target: { value: 'BLM031' } });
    expect(screen.getByLabelText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByText('🗂 Item Master'));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy.mock.calls[0][0]).toMatch(/not saved yet/);
    expect(screen.getByLabelText('Item code row 1').value).toBe('BLM031');   // still here, edit intact
    fireEvent.click(screen.getByRole('button', { name: /Save ASL/ }));
    await waitFor(() => expect(saved.length).toBe(1));
    await waitFor(() => expect(screen.queryByLabelText('Unsaved changes')).toBeNull());
  });

  it('keeps the cursor in Company Name while the name is typed', async () => {
    mount();
    fireEvent.click(await screen.findByText('🏭 Approved Suppliers'));
    await screen.findByText('Welset Polypack Pvt Ltd');
    fireEvent.click(screen.getByTitle('Edit supplier details'));
    const box = screen.getByLabelText('Company Name for supplier 0');
    await userEvent.clear(box);
    await userEvent.type(box, 'Acme Rolltech');
    const after = screen.getByLabelText('Company Name for supplier 0');
    expect(after).toBe(box);                       // the same box — not rebuilt
    expect(document.activeElement).toBe(box);      // the cursor is still in it
    expect(box.value).toBe('Acme Rolltech');
  });
});
