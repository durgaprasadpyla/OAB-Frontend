import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { installFetch } from './harness.jsx';
import { AuthProvider } from '../auth.jsx';
import { DataProvider } from '../data.jsx';
import JssMaster from '../pages/ops/JssMaster.jsx';
import { editedSpecRow, newSpecMissing, newSpecRow, nextSpecOf, replaceSpecRow, identityPayload } from '../lib/jssRows.js';

// 15.12: "in this page I need the option to add the new JSS also, and I should be able
// to edit the JSS there itself" — Operations → JSS Master adds and edits a JSS with the
// same form and the same save rules as QC and the JSS editor.

const ITEMS = [
  { code: 'BLM1', name: '600 MM', materialType: 'FILM', subGroup: 'CC PET', specialtyName: 'PLAIN', microns: '12', widthMm: 600, uom: 'Kg' },
  { code: 'BLM4', name: '700 MM', materialType: 'FILM', subGroup: 'LDPE - NATURAL', specialtyName: '', microns: '40', widthMm: 700, uom: 'Kg' },
];
const JSS_ROW = { sno: 1, spec: 'A1339', customer: 'Amazon', group: '', jobName: 'Poly Bag 1500 g MAP', jobType: 'Lami Pouch',
  dispatchForm: 'Pouch', material: 'CC PET', material1: 'CC PET', microns1: '12', status: 'Active', width: 250, height: 300 };
const DETAIL = {
  spec: 'A1339', jss: { spec: 'A1339', customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP' }, activeVersion: 1, latestVersion: 1,
  gate1: { open: true, reason: '' }, gate2: { open: false, reason: 'BOM and Machine Data Sheet not approved' },
  versions: [{ versionNo: 1, status: 'ACTIVE', tabs: [{ tab: 'SPEC', status: 'APPROVED' }, { tab: 'ROUTE', status: 'APPROVED' }, { tab: 'BOM', status: 'PENDING' }, { tab: 'MDS', status: 'PENDING' }] }],
  working: { SPEC: { customer: 'Amazon', jobName: 'Poly Bag 1500 g MAP' }, ROUTE: null, BOM: { lines: [] }, MDS: {} },
  history: [],
};
const json = (body) => ({ status: 200, ok: true, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });

function renderMaster(role) {
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_user', 'u');
  localStorage.setItem('blm_role', role);
  const mods = { jss: [JSS_ROW], customers: [{ customer: 'Amazon', group: '' }], masterItems: ITEMS };
  const saved = installFetch(mods, { role, user: 'u' });
  const base = globalThis.fetch;
  const v6calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url).replace(/^.*\/api/, '/api');
    if (u.startsWith('/api/v6/')) v6calls.push(u);
    if (u.startsWith('/api/v6/me')) return json({ user: 'u', role, permissions: ['JSS_PREPARE'] });
    if (u.startsWith('/api/v6/jss/')) return json(DETAIL);
    if (u.startsWith('/api/v6/jss')) return json(mods.jss.map((j) => ({ spec: j.spec, customer: j.customer, jobName: j.jobName, activeVersion: 1, latestVersion: 1 })));
    return base(url, opts);
  };
  render(<MemoryRouter><AuthProvider><DataProvider><JssMaster /></DataProvider></AuthProvider></MemoryRouter>);
  return { saved, mods, v6calls };
}

const lastJss = (saved) => {
  const w = [...saved].reverse().find((x) => x.id === 2);
  if (!w) throw new Error('module 2 not saved yet');
  return w.data;
};

describe('15.12 — JSS Master adds and edits a JSS in place', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('adds a new JSS from the page, numbered after the master, and opens it', async () => {
    const user = userEvent.setup();
    const { saved, v6calls } = renderMaster('superadmin');
    await screen.findByText('A1339 · Poly Bag 1500 g MAP');
    await user.click(screen.getByRole('button', { name: '＋ New JSS' }));
    expect(await screen.findByText('New JSS')).toBeTruthy();
    // the number it will get, shown read-only
    expect(screen.getByLabelText('Spec Code')).toHaveValue('A1340');

    await user.selectOptions(await screen.findByLabelText('Customer'), 'Amazon');
    await user.type(screen.getByLabelText('Job Name'), 'Rice bag 5 kg');
    await user.selectOptions(screen.getByLabelText('Dispatch Form'), 'Pouch');
    await user.selectOptions(screen.getByLabelText('Job Type'), 'Lami Pouch');
    await user.selectOptions(await screen.findByLabelText('Primary Material'), 'CC PET');
    await user.type(screen.getByLabelText('SKU Width (mm)'), '300');
    await user.click(screen.getByRole('button', { name: '＋ Add JSS' }));

    const list = await vi.waitFor(() => lastJss(saved));
    expect(list).toHaveLength(2);
    expect(list.at(-1)).toMatchObject({ sno: 2, spec: 'A1340', customer: 'Amazon', jobName: 'Rice bag 5 kg', dispatchForm: 'Pouch',
      jobType: 'Lami Pouch', material: 'CC PET', material1: 'CC PET', width: 300, status: 'Active' });
    expect(await screen.findByText(/JSS A1340 added/)).toBeTruthy();
    // the register is re-read and the new JSS opened
    await waitFor(() => expect(v6calls.some((u) => u.startsWith('/api/v6/jss/A1340'))).toBe(true));
  });

  it('says which box is still empty instead of saving a half spec', async () => {
    const user = userEvent.setup();
    const { saved } = renderMaster('qc');
    await screen.findByText('A1339 · Poly Bag 1500 g MAP');
    await user.click(screen.getByRole('button', { name: '＋ New JSS' }));
    await user.click(await screen.findByRole('button', { name: '＋ Add JSS' }));
    expect(await screen.findByText(/Still to choose: Customer, Job Name, Dispatch Form, Job Type, Primary Material/)).toBeTruthy();
    expect(saved.some((s) => s.id === 2)).toBe(false);
  });

  it('edits the selected JSS in place and carries its identity onto the open orders', async () => {
    const user = userEvent.setup();
    const { saved } = renderMaster('jss');
    await screen.findByText('A1339 · Poly Bag 1500 g MAP');
    await user.click(screen.getByRole('button', { name: '✎ Edit JSS' }));
    // an approved specification says what saving does to it
    expect(await screen.findByText(/sends the Specifications tab back for approval/)).toBeTruthy();
    const name = await screen.findByLabelText('Job Name');
    expect(name).toHaveValue('Poly Bag 1500 g MAP');
    expect(screen.getByLabelText('Spec Code')).toHaveValue('A1339');
    expect(screen.getByLabelText('SKU Width (mm)')).toHaveValue(250);
    await user.clear(name);
    await user.type(name, 'Poly Bag 1500 g MAP v2');
    await user.click(screen.getByRole('button', { name: '💾 Save changes' }));

    const list = await vi.waitFor(() => lastJss(saved));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ spec: 'A1339', sno: 1, jobName: 'Poly Bag 1500 g MAP v2', material: 'CC PET', width: 250 });
    expect(list[0].layers).toBeUndefined();
    await waitFor(() => expect(saved.some((s) => s.endpoint === '/api/oab-rows/sync-spec'
      && s.body.specs[0].spec === 'A1339' && s.body.specs[0].jobName === 'Poly Bag 1500 g MAP v2')).toBe(true));
    expect(await screen.findByText(/JSS A1339 saved/)).toBeTruthy();
    // back to the read-only view
    expect(screen.queryByRole('button', { name: '💾 Save changes' })).toBeNull();
  });

  it('Cancel leaves the master untouched', async () => {
    const user = userEvent.setup();
    const { saved } = renderMaster('superadmin');
    await screen.findByText('A1339 · Poly Bag 1500 g MAP');
    await user.click(screen.getByRole('button', { name: '✎ Edit JSS' }));
    await user.type(await screen.findByLabelText('Job Name'), ' X');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: '✎ Edit JSS' })).toBeTruthy();
    expect(saved.some((s) => s.id === 2)).toBe(false);
  });

  it('a login that may not write the JSS master sees neither button', async () => {
    renderMaster('plant');
    await screen.findByText('A1339 · Poly Bag 1500 g MAP');
    expect(screen.queryByRole('button', { name: '＋ New JSS' })).toBeNull();
    expect(screen.queryByRole('button', { name: '✎ Edit JSS' })).toBeNull();
  });
});

describe('lib/jssRows — one set of save rules for every JSS screen', () => {
  it('numbers, checks and builds a new spec', () => {
    expect(nextSpecOf([{ spec: 'A9' }, { spec: 'A12' }, { spec: 'X99' }])).toBe('A13');
    expect(nextSpecOf([])).toBe('A1');
    expect(newSpecMissing({})).toEqual(['Customer', 'Job Name', 'Dispatch Form', 'Job Type', 'Primary Material']);
    const row = newSpecRow({ customer: ' Amazon ', jobName: 'Bag', dispatchForm: 'Roll', jobType: 'Lami Roll', status: 'Active',
      filmWidth: '320', qtyPerBag: '25', layers: [{ material: 'CC PET', specialty: '', microns: '12', width: '600' }, {}, {}] }, {});
    expect(row).toMatchObject({ customer: 'Amazon', material: 'CC PET', mic: '12', filmWidth: 320, qtyPerBag: 25 });
  });

  it('refuses to clear a material and keeps the code', () => {
    const orig = { spec: 'A5', material: 'BOPP', jobName: 'x', dispatchForm: 'Pouch' };
    expect(editedSpecRow({ ...orig, spec: '' }, orig, {}).error).toMatch(/Spec No/);
    expect(editedSpecRow({ ...orig, material: '', layers: [{}, {}, {}] }, orig, {}).error).toMatch(/cannot be cleared/);
    expect(editedSpecRow({ ...orig, dispatchForm: '' }, orig, {}).error).toMatch(/Dispatch Form/);
    const ok = editedSpecRow({ ...orig, jobName: 'y', layers: [{}, {}, {}] }, orig, {});
    expect(ok.row).toMatchObject({ spec: 'A5', material: 'BOPP', jobName: 'y' });
    expect(ok.row.layers).toBeUndefined();
  });

  it('replaces the row every screen reads, and builds the identity payload', () => {
    const list = [{ spec: 'A1', jobName: 'old', status: 'Inactive' }, { spec: 'A2', jobName: 'b' }, { spec: 'a1', jobName: 'live', status: 'Active' }];
    const out = replaceSpecRow(list, 'A1', { spec: 'A1', jobName: 'new', status: 'Active' });
    expect(out.map((r) => r.jobName)).toEqual(['old', 'b', 'new']);   // the Active copy is the one edited
    expect(replaceSpecRow(list, 'Z9', {})).toBe(list);
    expect(identityPayload(out, ['A1', 'A1'])).toEqual([{ spec: 'A1', customer: '', subBrand: '', jobName: 'new', dispatchForm: '', jobType: '' }]);
  });
});
