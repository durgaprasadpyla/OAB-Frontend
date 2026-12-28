import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import DropdownAdmin from '../components/DropdownAdmin.jsx';
import PDashboard from '../pages/PDashboard.jsx';
import {
  addMaterialType, catalogueItems, linkSubGroup, materialTypesOf, removeMaterialType, subGroupIndex, subGroupsIn,
  subGroupsOf, taxonomyOf,
} from '../lib/materialTaxonomy.js';

// 23.12: "In the Super Admin Dashboard dropdown selections, I should be able to add the
// material types and then add the sub group. I should also be able to link the existing
// material types with the subgroup and once I select a material type, only those subgroup
// should be appearing in the dropdown selection. Similarly the specialty should also be
// linked to the material type and the subgroup."

function res(status, body) {
  return { status, ok: status >= 200 && status < 300, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) };
}

const ITEMS = [
  { itemCode: 'BLM306', specificMaterial: '700 MM', materialType: 'FILM', subGroup: 'AF BOPP', specialty: 'Antifog', microns: '20', widthMm: '700', uom: 'Kg' },
  { itemCode: 'BLM031', specificMaterial: '460 MM', materialType: 'FILM', subGroup: 'PET', specialty: '', microns: '12', widthMm: '460', uom: 'Kg' },
  { itemCode: 'BLM200', specificMaterial: 'Solvent Base', materialType: 'INK', subGroup: 'C I FLEXO', specialty: 'Surface', microns: '', uom: 'Kg' },
];

describe('lib/materialTaxonomy', () => {
  it('a sub group is under a material type when an item carries the pair OR it was linked by hand', () => {
    const tax = linkSubGroup(taxonomyOf({}), 'Film', 'CPP', true);
    expect(subGroupsOf(ITEMS, tax, 'FILM')).toEqual(['AF BOPP', 'CPP', 'PET']);
    expect(subGroupsOf(ITEMS, tax, 'INK')).toEqual(['C I FLEXO']);
    // keyed case-insensitively — FILM and Film are one material type
    expect(subGroupsIn(subGroupIndex(ITEMS, tax), 'film')).toEqual(['AF BOPP', 'CPP', 'PET']);
  });

  it('linking under a type nobody has lists the type, and removing it drops its links', () => {
    let tax = linkSubGroup(taxonomyOf({}), 'ADHESIVE', 'PU', true);
    expect(materialTypesOf(ITEMS, tax)).toEqual(['ADHESIVE', 'FILM', 'INK']);
    tax = removeMaterialType(tax, 'adhesive');
    expect(materialTypesOf(ITEMS, tax)).toEqual(['FILM', 'INK']);
    expect(tax.subGroups).toEqual({});
  });

  it('adding a type already present in another case is a no-op', () => {
    const tax = addMaterialType(addMaterialType(taxonomyOf({}), 'Paper'), 'PAPER');
    expect(tax.types).toEqual(['Paper']);
  });

  it('counts an item supplied by several suppliers once, the Item Master row first', () => {
    const rows = catalogueItems({
      itemsExtra: [{ itemCode: 'BLM1', materialType: 'FILM' }],
      asl: [{ itemCode: 'BLM1', materialType: 'OLD' }, { itemCode: 'BLM2', materialType: 'INK' }, { itemCode: 'BLM2', materialType: 'INK' }],
    });
    expect(rows.map((r) => `${r.itemCode}:${r.materialType}`)).toEqual(['BLM1:FILM', 'BLM2:INK']);
  });
});

// ── shared fake backend: one purchase blob both screens read and write ──────────

let purchase;
let saves;
function backend(role) {
  localStorage.clear();
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_role', role);
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (u.includes('/api/auth/me')) return res(200, { username: role, role });
    if (u.includes('/api/master/departments')) return res(200, [{ id: 1, name: 'Printing', active: true }]);
    if (u.includes('/api/master/uoms')) return res(200, []);
    if (u.includes('/api/master/')) return res(200, []);
    if (u.includes('/rest/v1/oab_data')) {
      if (method === 'GET') return res(200, [{ id: 6, data: JSON.stringify(purchase), version: 1 }]);
      if (body.id === 6) { purchase = JSON.parse(body.data); saves.push(purchase); }
      return res(201, { id: body.id, version: 2 + saves.length });
    }
    return res(200, []);
  };
}

const opts = (sel) => within(sel).getAllByRole('option').map((o) => o.textContent.trim());
const names = (listbox) => within(listbox).queryAllByRole('option').map((o) => o.getAttribute('aria-label'));

describe('Super Admin → Drop-down selections → Material Types, Sub Groups & Specialities', () => {
  beforeEach(() => {
    saves = [];
    purchase = { asl: [], pos: [], itemsExtra: ITEMS.map((r) => ({ ...r })) };
    backend('superadmin');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  async function openPanel() {
    render(<MemoryRouter><AuthProvider><DataProvider><DropdownAdmin /></DataProvider></AuthProvider></MemoryRouter>);
    fireEvent.click(await screen.findByText('Material Types, Sub Groups & Specialities'));
    await waitFor(() => expect(names(screen.getByRole('listbox', { name: 'Material types' }))).toEqual(['FILM', 'INK']));
  }

  it('adds a material type, then a new sub group under it, then a speciality under the pair', async () => {
    await openPanel();
    fireEvent.change(screen.getByLabelText('New material type'), { target: { value: 'ADHESIVE' } });
    fireEvent.click(within(screen.getByLabelText('New material type').parentElement).getByText('＋ Add'));
    await waitFor(() => expect(purchase.materialTaxonomy.types).toEqual(['ADHESIVE']));
    // the new type is selected straight away, ready for its sub groups
    expect(screen.getByRole('option', { name: 'ADHESIVE' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.change(screen.getByLabelText('New sub group'), { target: { value: 'PU' } });
    fireEvent.keyDown(screen.getByLabelText('New sub group'), { key: 'Enter' });
    await waitFor(() => expect(purchase.materialTaxonomy.subGroups).toEqual({ adhesive: ['PU'] }));

    fireEvent.change(screen.getByLabelText('New speciality'), { target: { value: 'Solventless' } });
    fireEvent.keyDown(screen.getByLabelText('New speciality'), { key: 'Enter' });
    await waitFor(() => expect(purchase.specialtyLinks).toEqual({ 'adhesive|pu': ['Solventless'] }));
    // the items themselves were not touched
    expect(purchase.itemsExtra).toHaveLength(3);
  });

  it('links an EXISTING sub group to another material type, and shows only that type’s sub groups', async () => {
    await openPanel();
    fireEvent.click(screen.getByRole('option', { name: 'INK' }));
    const subs = screen.getByRole('listbox', { name: 'Sub groups under the material type' });
    expect(names(subs)).toEqual(['C I FLEXO']);
    // the other type's sub groups are offered to link, not shown as linked
    expect(opts(screen.getByLabelText('Link an existing sub group'))).toEqual(['Link an existing sub group…', 'AF BOPP', 'PET']);

    fireEvent.change(screen.getByLabelText('Link an existing sub group'), { target: { value: 'PET' } });
    await waitFor(() => expect(purchase.materialTaxonomy.subGroups).toEqual({ ink: ['PET'] }));
    expect(names(subs)).toEqual(['C I FLEXO', 'PET']);
  });

  it('a pair an item carries is linked and locked; a hand link can be unlinked', async () => {
    purchase.materialTaxonomy = { types: [], subGroups: { film: ['CPP'] } };
    await openPanel();
    fireEvent.click(screen.getByRole('option', { name: 'FILM' }));
    expect(screen.queryByLabelText('Unlink sub group AF BOPP')).toBeNull();   // BLM306 carries it
    fireEvent.click(screen.getByLabelText('Unlink sub group CPP'));
    await waitFor(() => expect(purchase.materialTaxonomy.subGroups).toEqual({}));
    expect(names(screen.getByRole('listbox', { name: 'Sub groups under the material type' }))).toEqual(['AF BOPP', 'PET']);
  });

  it('typing a name that exists in another case joins it instead of making a twin', async () => {
    await openPanel();
    fireEvent.click(screen.getByRole('option', { name: 'INK' }));
    fireEvent.change(screen.getByLabelText('New sub group'), { target: { value: 'af bopp' } });
    fireEvent.keyDown(screen.getByLabelText('New sub group'), { key: 'Enter' });
    await waitFor(() => expect(purchase.materialTaxonomy.subGroups).toEqual({ ink: ['AF BOPP'] }));
  });
});

describe('PAdmin Item Master follows the Super Admin’s links', () => {
  beforeEach(() => {
    saves = [];
    purchase = {
      asl: [], pos: [], itemsExtra: ITEMS.map((r) => ({ ...r })),
      materialTaxonomy: { types: ['ADHESIVE'], subGroups: { adhesive: ['PU'], film: ['CPP'] } },
      specialtyLinks: { 'film|cpp': ['Heat Seal'] },
    };
    backend('padmin');
  });

  it('material type → only its sub groups → only that pair’s specialities', async () => {
    render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
    fireEvent.click(await screen.findByText('🗂 Item Master'));
    await waitFor(() => expect(opts(screen.getByLabelText('Item form Material Type')))
      .toEqual(['— select material type —', 'ADHESIVE', 'FILM', 'INK', '＋ Add new material type…']));

    fireEvent.change(screen.getByLabelText('Item form Material Type'), { target: { value: 'FILM' } });
    expect(opts(screen.getByLabelText('Item form Sub Group')))
      .toEqual(['— select sub group —', 'AF BOPP', 'CPP', 'PET', '＋ Add new sub group…']);

    fireEvent.change(screen.getByLabelText('Item form Material Type'), { target: { value: 'ADHESIVE' } });
    expect(opts(screen.getByLabelText('Item form Sub Group')))
      .toEqual(['— select sub group —', 'PU', '＋ Add new sub group…']);

    fireEvent.change(screen.getByLabelText('Item form Material Type'), { target: { value: 'FILM' } });
    fireEvent.change(screen.getByLabelText('Item form Sub Group'), { target: { value: 'CPP' } });
    expect(opts(screen.getByLabelText('Item form Specialty')))
      .toEqual(['— select specialty —', 'Heat Seal', '＋ Add new specialty…']);
  });

  it('the list’s Sub-Group filter narrows to the chosen Material Type', async () => {
    render(<MemoryRouter><AuthProvider><DataProvider><PDashboard /></DataProvider></AuthProvider></MemoryRouter>);
    fireEvent.click(await screen.findByText('🗂 Item Master'));
    await screen.findByLabelText('Filter by material type');
    fireEvent.change(screen.getByLabelText('Filter by material type'), { target: { value: 'INK' } });
    expect(opts(screen.getByLabelText('Filter by sub-group'))).toEqual(['All Sub-Groups', 'C I FLEXO']);
  });
});
