import { uomsFromSheet } from '../lib/jssUom.js';
import { readSheet } from '../lib/xlsx.js';
import { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useData } from '../data.jsx';
import { useAuth } from '../auth.jsx';
import { masterApi, storesApi, hrApi } from '../api.js';
import { DROPDOWN_DEFS, DD_DEFAULTS, UOM_DEFAULTS, ddList, ddPatch, ddIsOverridden } from '../lib/dropdowns.js';
import { syncDespatchMaster, effectiveDespatchList } from '../lib/despatchSync.js';
import { INVOICE_UOMS, invoiceUOM } from '../lib/pricing.js';
import MaterialTaxonomyPanel from './MaterialTaxonomyPanel.jsx';
import { catalogueItems, materialTypesOf, taxonomyOf } from '../lib/materialTaxonomy.js';
import {
  defaultDensity, densityList, weightAllowancePct, DEFAULT_WEIGHT_ALLOWANCE_PCT, printingMachines, laminationMachines, machineKey, machineLabel, parseWidths,
} from '../lib/specSheet.js';

// Super-admin editor for the nine shared dropdown lists (module 12).
// Ported from the monolith's Dropdowns tab (ddRender / ddRenderEditor / ddSave).
//
// Three shapes: a plain list, value/label pairs (payment types), and
// name/unit rows (CSA substrates).

/** ALL CAPS (with room for digits, & and spaces) — the names HR typed. */
const isShouting = (v) => { const t = String(v || '').trim(); return t.length > 1 && t === t.toUpperCase() && t !== t.toLowerCase(); };
/** "PRINTING" → "Printing", "INK CHEMIST" → "Ink Chemist"; two-letter codes like HO / QC stay. */
export const capitalise = (v) => String(v || '').trim().split(/\s+/).map((w) => (w.length <= 2 ? w : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(' ');

const blankFor = (type) => (type === 'pairs' ? ['', ''] : type === 'substrate' ? { name: '', unit: 'Micron' } : '');
const UNITS = ['Micron', 'GSM'];

export default function DropdownAdmin() {
  const { mods, save, loading } = useData();
  const { role } = useAuth();
  const sales = mods.sales || {};
  const purchase = mods.purchase || {};
  const materialTypeCount = useMemo(() => materialTypesOf(catalogueItems(purchase), taxonomyOf(purchase)).length, [purchase]);

  // Master-backed categories (Departments, §5) are Super-Admin-only. The sales dropdown
  // editor (SalesAdmin, sadmin) shows only the sales-blob lists, unchanged.
  const DEFS = useMemo(
    () => DROPDOWN_DEFS.filter((d) => (!d.master && !d.superadminOnly) || role === 'superadmin'),
    [role],
  );
  const [sel, setSel] = useState(DEFS[0].key);
  const [work, setWork] = useState(null);      // null = showing the saved list
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  // Departments (Enhancements 2.0 §5) are backed by the normalized Department master, not
  // the sales blob — so the PAdmin Item Master reads the same source (/api/master/departments).
  const [depts, setDepts] = useState([]);
  const [deptErr, setDeptErr] = useState('');
  const [deptLoaded, setDeptLoaded] = useState(false);
  const loadDepts = useCallback(async () => {
    setDeptErr('');
    try {
      // Issues 7: the Super Admin's own list shows BOTH scopes — production and HR-only.
      const r = await masterApi.listDepartments({ includeInactive: 1, scope: 'all' });
      setDepts(Array.isArray(r) ? r : []);   // tolerate an unexpected non-array shape
      setDeptLoaded(true);
    } catch (e) {
      // Do NOT silently swallow — a masked failure looks like "no departments" and
      // confuses the user. Surface the real reason so the page never appears broken.
      setDeptErr(e && e.message ? e.message : 'Could not reach the Department master');
    }
  }, []);
  useEffect(() => { if (role === 'superadmin') loadDepts(); }, [loadDepts, role]);

  // Machines master (Issues 1.0 #6) — same backing as the Machines tab / JSS / PPC.
  const [machines, setMachines] = useState([]);
  const [machErr, setMachErr] = useState('');
  const loadMachines = useCallback(async () => {
    setMachErr('');
    try {
      const r = await masterApi.listMachines({ includeInactive: 1 });
      setMachines(Array.isArray(r) ? r : []);
    } catch (e) { setMachErr(e && e.message ? e.message : 'Could not reach the Machine master'); }
  }, []);
  useEffect(() => { if (role === 'superadmin') loadMachines(); }, [loadMachines, role]);

  // Store locations (Issues 2.4 §13) — the racks the stores desk puts material away in.
  const [locs, setLocs] = useState([]);
  const [locErr, setLocErr] = useState('');
  const loadLocs = useCallback(async () => {
    setLocErr('');
    try {
      const r = await storesApi.locations(1);
      setLocs(Array.isArray(r) ? r : []);
    } catch (e) { setLocErr(e && e.message ? e.message : 'Could not reach the store-location master'); }
  }, []);
  useEffect(() => { if (role === 'superadmin') loadLocs(); }, [loadLocs, role]);

  // Issues 2.6 — units of measure. Same shape as the store-location master above.
  const [uoms, setUoms] = useState([]);
  const [uomErr, setUomErr] = useState('');
  const loadUoms = useCallback(async () => {
    setUomErr('');
    try {
      const r = await masterApi.listUoms({ includeInactive: 1 });
      setUoms(Array.isArray(r) ? r : []);
    } catch (e) { setUomErr(e && e.message ? e.message : 'Could not reach the unit master'); }
  }, []);
  useEffect(() => { if (role === 'superadmin') loadUoms(); }, [loadUoms, role]);

  // Issues 7 §27: CSA substrates are picked from the Item Master — the sub-groups of
  // the items whose material type is FILM (AF BOPP, LDPE - NATURAL, PET …) — instead
  // of being typed, so QC's CSA report names the film the way the stores do.
  const [filmSubstrates, setFilmSubstrates] = useState([]);
  useEffect(() => {
    if (role !== 'superadmin') return undefined;
    let live = true;
    masterApi.listItems().then((r) => {
      if (!live || !Array.isArray(r)) return;
      const names = new Set();
      // Issues 16.09 ¶3: paper is a substrate too — Paper, Metallized paper, Embossed paper sit under material type PAPER
      r.filter((it) => it.active !== false && /film|paper/i.test(String(it.materialType || '')))
        .forEach((it) => { const v = String(it.subGroup || '').trim(); if (v) names.add(v); });
      setFilmSubstrates([...names].sort((a, b) => a.localeCompare(b)));
    }).catch(() => { /* the typed name still works when the master is unreachable */ });
    return () => { live = false; };
  }, [role]);

  // HR 2.0 — designations per department, for the HR login's Employee details.
  const [desigs, setDesigs] = useState([]);
  const [desigErr, setDesigErr] = useState('');
  const loadDesigs = useCallback(async () => {
    setDesigErr('');
    try {
      const r = await hrApi.listDesignations({ includeInactive: 1 });
      setDesigs(Array.isArray(r) ? r : []);
    } catch (e) { setDesigErr(e && e.message ? e.message : 'Could not reach the designation list'); }
  }, []);
  useEffect(() => { if (role === 'superadmin') loadDesigs(); }, [loadDesigs, role]);

  const def = DEFS.find((d) => d.key === sel) || DEFS[0];
  // The QC Add-JSS Dispatch Form reads the normalized dispatch-type master, so
  // that master must carry every name in THIS despatch list. Create any missing
  // name (never delete) — on save, and once on open so an already-saved list
  // syncs without a resave. Superadmin only (the master's write role).
  // Saving the despatch list pushes any new name into the dispatch-type master, so
  // QC's Add-JSS Dispatch Form offers it. (The Super Admin Dashboard also runs this
  // on mount, so an already-saved list backfills without visiting this tab.)
  const pushDespatch = useCallback(async (names) => {
    if (role !== 'superadmin') return;
    await syncDespatchMaster(names);
  }, [role]);
  // …and an already-saved list backfills when this tab opens, so the master catches
  // up even for a list stored before the sync existed. (The Super Admin Dashboard
  // does the same on mount, so visiting this tab is not required.)
  const syncedRef = useRef(false);
  useEffect(() => {
    // Wait for the sales module; before it lands the effective list is the
    // built-in default and syncing it would invent names.
    // Not until the modules have actually loaded. `mods.sales` is pre-seeded with
    // an empty shape, so before the blob arrives the effective list is the built-in
    // default — syncing that would invent names the admin never had.
    if (syncedRef.current || role !== 'superadmin' || loading) return;
    const list = effectiveDespatchList(sales);
    if (!list.length) return;
    syncedRef.current = true;
    syncDespatchMaster(list);
  }, [sales, role, loading]);

  const saved = useMemo(() => ddList(sales, sel), [sales, sel]);
  const rows = work ?? saved;
  const dirty = work !== null;

  function pick(key) { setSel(key); setWork(null); setMsg(null); }
  const edit = (next) => setWork(next);

  const setRow = (i, v) => edit(rows.map((r, j) => (j === i ? v : r)));
  const addRow = () => edit([...rows, blankFor(def.type)]);
  const dropRow = (i) => edit(rows.filter((_, j) => j !== i));

  async function persist(values) {
    setBusy(true);
    try {
      const patch = ddPatch(sales, sel, values);
      await save('sales', (prev) => ({ ...(prev || {}), ...patch }));
      if (sel === 'despatch') await pushDespatch(values);
      setWork(null);
      setMsg({ t: 'g', text: `✅ ${def.label} saved.` });
    } catch (e) {
      setMsg({ t: 'r', text: 'Save failed: ' + (e.message || e) });
    } finally { setBusy(false); }
  }

  function saveList() {
    // Drop blanks so an empty row left behind does not become a blank option.
    const cleaned = rows.filter((r) => (
      def.type === 'pairs' ? String(r[0] || '').trim()
        : def.type === 'substrate' ? String(r.name || '').trim()
          : String(r || '').trim()
    ));
    persist(cleaned);
  }

  function resetToDefault() {
    if (!window.confirm(`Reset ${def.label} to the built-in list?`)) return;
    persist([]);            // an empty override means "fall back to defaults"
  }

  return (
    <div className="g2" style={{ alignItems: 'start' }}>
      <div className="card">
        <div className="ctitle">Lists</div>
        <div className="pg-sub" style={{ marginTop: 0 }}>Edited here, used everywhere. Blank lists fall back to the built-in defaults.</div>
        <div className="tw sy" style={{ maxHeight: 420 }}>
          <table>
            <tbody>
              {DEFS.map((d) => (
                <tr
                  key={d.key} style={{ cursor: 'pointer', background: d.key === sel ? 'var(--gl)' : undefined }}
                  onClick={() => pick(d.key)}
                >
                  <td>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: d.key === sel ? 'var(--g)' : 'var(--ink)' }}>
                      {d.label} <span style={{ fontWeight: 500, color: 'var(--i3)' }}>({d.master === 'machine' ? machines.filter((x) => x.active !== false).length
                        : d.master === 'storeloc' ? locs.filter((x) => x.active !== false).length
                          : d.master === 'uom' ? (uoms.filter((x) => x.active !== false).length || UOM_DEFAULTS.length)
                            : d.master === 'designation' ? desigs.filter((x) => x.active !== false).length
                              : d.master ? depts.filter((x) => x.active !== false).length
                                : d.panel === 'taxonomy' ? materialTypeCount
                                : d.panel === 'tooling' ? Object.keys(sales.machine_tooling || {}).length
                                  : d.panel === 'density' ? densityList(sales).length : ddList(sales, d.key).length})</span>
                      {!d.master && ddIsOverridden(sales, d.key) && <span className="tag tb" style={{ fontSize: 9, marginLeft: 6 }}>custom</span>}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 1 }}>{d.where}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {def.panel === 'taxonomy' ? (
        <MaterialTaxonomyPanel purchase={purchase} save={save} />
      ) : def.panel === 'invoiceUom' ? (
        <><InvoiceUomPanel sales={sales} save={save} forms={ddList(sales, 'despatch')} />
          <JssUomImport save={save} /></>
      ) : def.panel === 'density' ? (
        <><AllowancePanel sales={sales} save={save} />
        <DensityPanel sales={sales} save={save} materials={filmSubstrates} /></>
      ) : def.panel === 'tooling' ? (
        <ToolingPanel sales={sales} save={save} machines={machines} error={machErr} />
      ) : def.master === 'machine' ? (
        <MachinesPanel machines={machines} departments={depts} reload={loadMachines} error={machErr} locations={ddList(sales, 'machineLocations')} />
      ) : def.master === 'storeloc' ? (
        <StoreLocationsPanel locations={locs} reload={loadLocs} error={locErr} />
      ) : def.master === 'uom' ? (
        <UomPanel uoms={uoms} reload={loadUoms} error={uomErr} />
      ) : def.master === 'designation' ? (
        <DesignationsPanel desigs={desigs} departments={depts} reload={loadDesigs} error={desigErr} reloadDepts={loadDepts} />
      ) : def.master ? (
        <DepartmentsPanel depts={depts} reload={loadDepts} error={deptErr} loaded={deptLoaded} />
      ) : (
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>{def.label} <span className="tag tgr">{rows.length}</span></div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={resetToDefault} disabled={busy || !ddIsOverridden(sales, sel)}>Reset to default</button>
          <button className="btn btn-g" onClick={saveList} disabled={busy || !dirty}>{busy ? 'Saving…' : '💾 Save'}</button>
        </div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        {dirty && <div className="al al-y">Unsaved changes.</div>}
        {/* An admin cannot otherwise tell a saved list from the built-in one — they
            look identical — which is exactly how the despatch forms were thought to
            be configured when nothing had been saved. */}
        {!def.master && !ddIsOverridden(sales, sel) && (
          <div className="al al-b" style={{ marginTop: 6 }}>
            These are the built-in defaults for <strong>{def.label}</strong>, not a list you have saved.
            Edit and <strong>Save</strong> to make them yours — they are already offered across the app either way.
          </div>
        )}

        <div className="tw sy" style={{ maxHeight: 380 }}>
          <table>
            <thead>
              <tr>
                {def.type === 'pairs' ? <><th style={{ width: 110 }}>Value</th><th>Label</th></>
                  : def.type === 'substrate' ? <><th>Substrate <span style={{ fontWeight: 400, color: 'var(--i3)' }}>(FILM and PAPER sub-groups of the Item Master)</span></th><th style={{ width: 130 }}>Unit</th></>
                    : <th>Value</th>}
                <th style={{ width: 44 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={3} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>
                  Empty — the built-in list of {(DD_DEFAULTS[sel] || []).length} is in use.
                </td></tr>
              ) : rows.map((r, i) => (
                <tr key={i}>
                  {def.type === 'pairs' ? (
                    <>
                      <td><input value={r[0] ?? ''} aria-label={`Value ${i + 1}`} onChange={(e) => setRow(i, [e.target.value, r[1]])} /></td>
                      <td><input value={r[1] ?? ''} aria-label={`Label ${i + 1}`} onChange={(e) => setRow(i, [r[0], e.target.value])} /></td>
                    </>
                  ) : def.type === 'substrate' ? (
                    <>
                      <td>
                        {filmSubstrates.length ? (
                          <select value={r.name ?? ''} aria-label={`Substrate ${i + 1}`} onChange={(e) => setRow(i, { ...r, name: e.target.value })}>
                            <option value="">— film / paper from the Item Master —</option>
                            {filmSubstrates.map((n) => <option key={n} value={n}>{n}</option>)}
                            {r.name && !filmSubstrates.includes(r.name) && <option value={r.name}>{r.name} (not in the Item Master)</option>}
                          </select>
                        ) : (
                          <input value={r.name ?? ''} aria-label={`Substrate ${i + 1}`} onChange={(e) => setRow(i, { ...r, name: e.target.value })} />
                        )}
                      </td>
                      <td>
                        <select value={r.unit || 'Micron'} aria-label={`Unit ${i + 1}`} onChange={(e) => setRow(i, { ...r, unit: e.target.value })}>
                          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </td>
                    </>
                  ) : (
                    <td><input value={r ?? ''} aria-label={`Value ${i + 1}`} onChange={(e) => setRow(i, e.target.value)} /></td>
                  )}
                  <td style={{ textAlign: 'center' }}>
                    <button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Remove ${i + 1}`} onClick={() => dropRow(i)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn btn-s" style={{ marginTop: 8 }} onClick={addRow}>＋ Add</button>
      </div>
      )}
    </div>
  );
}

/**
 * Client 19.12 — the allowance on every pouch / sleeve / label weight (was a fixed 2 %).
 * Only the Super Admin edits it here; every spec sheet shows the value it was worked with.
 */
function AllowancePanel({ sales, save }) {
  const saved = weightAllowancePct(sales);
  const [work, setWork] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const value = work ?? String(saved);
  const num = Number(value);
  const bad = value.trim() === '' || !Number.isFinite(num) || num < 0 || num > 50;
  async function persist() {
    setBusy(true);
    try {
      await save('sales', (prev) => ({ ...(prev || {}), weight_allowance_pct: num }));
      setWork(null);
      setMsg({ t: 'g', text: `✅ Weight allowance set to ${num}% — weights now use × ${+(1 + num / 100).toFixed(4)}.` });
    } catch (e) { setMsg({ t: 'r', text: 'Save failed: ' + (e.message || e) }); } finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Weight allowance">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Weight allowance</div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" onClick={persist} disabled={busy || work === null || bad}>{busy ? 'Saving…' : '💾 Save'}</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        Added to every pouch, sleeve and label weight on the Specifications sheet:
        weight = open height × open width × GSM × (1 + allowance %) ÷ 1,000,000. Everyone sees the value; only the Super Admin changes it.
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="fbar" style={{ alignItems: 'center' }}>
        <label htmlFor="weight-allowance" style={{ fontWeight: 600 }}>Allowance</label>
        <input id="weight-allowance" type="number" step="0.1" min="0" max="50" style={{ width: 110 }}
          value={value} aria-label="Weight allowance %" onChange={(e) => setWork(e.target.value)} />
        <span>%</span>
        <span style={{ fontSize: 12, color: 'var(--i3)' }}>
          {bad ? 'Enter 0 to 50.' : `× ${+(1 + num / 100).toFixed(4)} · default ${DEFAULT_WEIGHT_ALLOWANCE_PCT}%`}
        </span>
      </div>
    </div>
  );
}

/**
 * Issues 26.10 — the density of every film / paper the Item Master holds. GSM on the
 * CSA and the JSS is density × micron. A material left blank uses the built-in rule
 * shown beside it (LDPE natural 0.92, LDPE white / opaque 0.935, PET 1.4, BOPP 0.91).
 * A row may also be "MATERIAL · SPECIALITY" to give one speciality its own density.
 */
function DensityPanel({ sales, save, materials }) {
  const saved = useMemo(() => densityList(sales), [sales]);
  const [work, setWork] = useState(null);
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const rows = work ?? saved;
  const valueOf = (m) => { const hit = rows.find((r) => r.material.toLowerCase() === m.toLowerCase()); return hit ? String(hit.density) : ''; };
  const names = [...new Set([...materials, ...rows.map((r) => r.material)])].sort((a, b) => a.localeCompare(b));
  function setDensity(m, v) {
    const rest = rows.filter((r) => r.material.toLowerCase() !== m.toLowerCase());
    setWork(String(v).trim() === '' ? rest : [...rest, { material: m, density: v }]);
  }
  async function persist() {
    const clean = rows.filter((r) => String(r.material).trim() && Number(r.density) > 0)
      .map((r) => ({ material: String(r.material).trim(), density: Number(r.density) }));
    setBusy(true);
    try {
      await save('sales', (prev) => ({ ...(prev || {}), material_densities: clean }));
      setWork(null);
      setMsg({ t: 'g', text: `✅ ${clean.length} densit${clean.length === 1 ? 'y' : 'ies'} saved.` });
    } catch (e) { setMsg({ t: 'r', text: 'Save failed: ' + (e.message || e) }); } finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Material densities">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Material Densities <span className="tag tgr">{saved.length}</span></div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" onClick={persist} disabled={busy || work === null}>{busy ? 'Saving…' : '💾 Save'}</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        GSM = density × micron on the QC’s CSA report and the JSS. Leave a material blank to use the rule shown.
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {work !== null && <div className="al al-y">Unsaved changes.</div>}
      <div className="tw sy" style={{ maxHeight: 420 }}>
        <table>
          <thead><tr><th>Film / paper (Item Master)</th><th style={{ width: 140 }}>Density (g/cm³)</th><th style={{ width: 120 }}>Built-in rule</th></tr></thead>
          <tbody>
            {names.length === 0 ? <tr><td colSpan={3} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No film or paper in the Item Master yet.</td></tr>
              : names.map((m) => {
                const dflt = defaultDensity(m);
                return (
                  <tr key={m}>
                    <td style={{ fontWeight: 600 }}>{m}</td>
                    <td><input type="number" step="0.001" min="0" value={valueOf(m)} aria-label={`Density of ${m}`}
                      placeholder={dflt != null ? String(dflt) : ''} onChange={(e) => setDensity(m, e.target.value)} /></td>
                    <td style={{ fontSize: 11, color: 'var(--i3)' }}>{dflt != null ? dflt : 'none — GSM typed on the sheet'}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <div className="fbar" style={{ marginTop: 8 }}>
        <input placeholder="Another material, or MATERIAL · SPECIALITY" value={extra} aria-label="New density material" onChange={(e) => setExtra(e.target.value)} style={{ flex: 1 }} />
        <button className="btn btn-s" disabled={!extra.trim()} onClick={() => { setDensity(extra.trim(), defaultDensity(extra) || '1'); setExtra(''); }}>＋ Add</button>
      </div>
    </div>
  );
}

/**
 * Issues 26.10 — printing and lamination tooling per machine. A printing machine has a
 * maximum film width and the sleeves (repeat, mm) it can run; a lamination machine has
 * its rollers (width, mm). The machines are the Machines master's Printing and
 * Lamination departments.
 */
/**
 * 27.11 — the unit each dispatch form prints with on the invoice, proforma, packing list
 * and portal copy. Orders, balances and planning keep their own units (rolls in metres).
 * A form left on "Default" prints Kgs for a roll and Pcs for the rest.
 */
function InvoiceUomPanel({ sales, save, forms }) {
  const saved = (sales && sales.invoice_uom && typeof sales.invoice_uom === 'object') ? sales.invoice_uom : {};
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const list = [...new Set([...(forms || []).map((f) => String(f || '').trim()).filter(Boolean), 'Roll'])];
  async function setUnit(form, unit) {
    const key = form.toLowerCase();
    const next = { ...saved };
    if (unit) next[key] = unit; else delete next[key];
    setBusy(true); setNote(null);
    try {
      await save('sales', (prev) => ({ ...(prev || {}), invoice_uom: next }));
      setNote({ t: 'g', text: `✓ ${form} prints ${invoiceUOM(form, { invoice_uom: next })} on the invoice.` });
    } catch (e) { setNote({ t: 'r', text: 'Save failed: ' + (e.message || e) }); }
    finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Invoice unit per dispatch form">
      <div className="ctitle">Invoice unit per dispatch form</div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        The unit printed against each line of the tax invoice, proforma and packing list. Orders, balances and planning are not changed by this.
      </div>
      {note && <div className={'al al-' + note.t}>{note.text}</div>}
      <div className="tw"><table>
        <thead><tr><th>Dispatch form</th><th style={{ width: 200 }}>Unit on the invoice</th><th>Prints as</th></tr></thead>
        <tbody>
          {list.map((form) => {
            const cur = String(saved[form.toLowerCase()] || '');
            return (
              <tr key={form}>
                <td>{form}</td>
                <td>
                  <select value={cur} disabled={busy} aria-label={`Invoice unit for ${form}`} onChange={(e) => setUnit(form, e.target.value)}>
                    <option value="">Default</option>
                    {INVOICE_UOMS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </td>
                <td style={{ fontWeight: 700 }}>{invoiceUOM(form, sales)}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </div>
  );
}

/**
 * 07.12 — "the UOM varies by job": the invoice unit of each JSS, from a JSS Master
 * Excel (columns Spec + UOM). Writes the unit onto each JSS; a spec not in the master
 * is reported, never created.
 */
function JssUomImport({ save }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setNote(null);
    try {
      const { uoms, skipped } = uomsFromSheet(await readSheet(file));
      const codes = Object.keys(uoms);
      if (!codes.length) { setNote({ t: 'r', text: 'No rows with a Spec and a UOM (Kgs, Mtrs, Pcs or Nos) were found in that sheet.' }); return; }
      let changed = 0; const missing = new Set(codes);
      await save('jss', (prev) => (Array.isArray(prev) ? prev : []).map((j) => {
        const code = String((j && j.spec) || '').trim().toUpperCase();
        if (!uoms[code]) return j;
        missing.delete(code);
        if (String(j.uom || '') === uoms[code]) return j;
        changed++;
        return { ...j, uom: uoms[code] };
      }), { retry: true });
      setNote({ t: 'g', text: `✓ Invoice UOM set on ${changed} JSS (${codes.length - missing.size} matched).`
        + (missing.size ? ` Not in the JSS master: ${[...missing].slice(0, 10).join(', ')}${missing.size > 10 ? ', …' : ''}.` : '')
        + (skipped.length ? ` Skipped (unknown unit): ${skipped.slice(0, 10).join(', ')}.` : '') });
    } catch (err) { setNote({ t: 'r', text: 'Import failed: ' + (err.message || err) }); }
    finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Invoice UOM per JSS">
      <div className="ctitle">Invoice UOM per JSS</div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        A unit set on the JSS wins over the dispatch form above. Edit it on the JSS (QC or the JSS editor), or upload a JSS Master Excel with
        <strong> Spec</strong> and <strong>UOM</strong> columns to set many at once.
      </div>
      {note && <div className={'al al-' + note.t}>{note.text}</div>}
      <label className="btn btn-s" style={{ cursor: busy ? 'wait' : 'pointer' }}>
        {busy ? 'Importing…' : '⬆ Import UOM from JSS Excel'}
        <input type="file" accept=".xlsx,.xls,.csv" hidden disabled={busy} aria-label="Import JSS UOM Excel" onChange={onFile} />
      </label>
    </div>
  );
}

function ToolingPanel({ sales, save, machines, error }) {
  const saved = sales.machine_tooling || {};
  const [work, setWork] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const cur = work ?? saved;
  const printers = printingMachines(machines);
  const laminators = laminationMachines(machines);
  const get = (key, field) => {
    const v = (cur[key] || {})[field];
    return Array.isArray(v) ? v.join(', ') : (v ?? '');
  };
  const put = (key, field, v) => setWork({ ...cur, [key]: { ...(cur[key] || {}), [field]: v } });
  const putDetail = (key, field, size, part, v) => {
    const t = cur[key] || {};
    const d = { ...(t[field] || {}) };
    d[size] = { ...(d[size] || {}), [part]: v };
    setWork({ ...cur, [key]: { ...t, [field]: d } });
  };
  /** One machine's sizes, each with how many, how many OK, and remarks (Issues 11.11). */
  const SizeDetails = ({ k, listField, detailField, noun, name }) => {
    const sizes = parseWidths((cur[k] || {})[listField]);
    if (!sizes.length) return null;
    const d = (cur[k] || {})[detailField] || {};
    return (
      <table style={{ marginTop: 4 }} aria-label={`${noun} of ${name}`}>
        <thead><tr><th style={{ width: 80 }}>Size (mm)</th><th style={{ width: 110 }}>No. of {noun}</th><th style={{ width: 110 }}>No. OK</th><th>Remarks (QC sees these)</th></tr></thead>
        <tbody>{sizes.map((w) => {
          const x = d[String(w)] || {};
          return (
            <tr key={w}>
              <td style={{ fontWeight: 700 }}>{w}</td>
              <td><input type="number" min="0" className="nospin" value={x.count ?? ''} aria-label={`${name} ${w} number of ${noun}`} onChange={(e) => putDetail(k, detailField, String(w), 'count', e.target.value)} /></td>
              <td><input type="number" min="0" className="nospin" value={x.ok ?? ''} aria-label={`${name} ${w} number OK`} onChange={(e) => putDetail(k, detailField, String(w), 'ok', e.target.value)} /></td>
              <td><input value={x.remarks ?? ''} aria-label={`${name} ${w} remarks`} placeholder="e.g. one roller damaged" onChange={(e) => putDetail(k, detailField, String(w), 'remarks', e.target.value)} /></td>
            </tr>
          );
        })}</tbody>
      </table>
    );
  };
  async function persist() {
    const clean = {};
    Object.entries(cur).forEach(([k, t]) => {
      const row = {};
      if (Number(t.max_width) > 0) row.max_width = Number(t.max_width);
      const sleeves = parseWidths(t.sleeves); if (sleeves.length) row.sleeves = sleeves;
      const rollers = parseWidths(t.rollers); if (rollers.length) row.rollers = rollers;
      // Issues 11.11: per size — how many there are, how many work, and remarks
      const details = (sizes, d) => {
        const out = {};
        sizes.forEach((w) => {
          const x = (d || {})[String(w)] || {};
          const e = {};
          if (String(x.count ?? '').trim() !== '') e.count = Number(x.count) || 0;
          if (String(x.ok ?? '').trim() !== '') e.ok = Number(x.ok) || 0;
          if (String(x.remarks ?? '').trim()) e.remarks = String(x.remarks).trim();
          if (Object.keys(e).length) out[String(w)] = e;
        });
        return out;
      };
      const sd = details(sleeves, t.sleeve_details); if (Object.keys(sd).length) row.sleeve_details = sd;
      const rd = details(rollers, t.roller_details); if (Object.keys(rd).length) row.roller_details = rd;
      if (Object.keys(row).length) clean[k] = row;
    });
    setBusy(true);
    try {
      await save('sales', (prev) => ({ ...(prev || {}), machine_tooling: clean }));
      setWork(null);
      setMsg({ t: 'g', text: '✅ Sleeves, widths and rollers saved.' });
    } catch (e) { setMsg({ t: 'r', text: 'Save failed: ' + (e.message || e) }); } finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Machine tooling">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>Printing sleeves & lamination rollers</div>
        <span style={{ flex: 1 }} />
        <button className="btn btn-g" onClick={persist} disabled={busy || work === null}>{busy ? 'Saving…' : '💾 Save'}</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        Type sizes in mm separated by commas. The machines come from Drop-down selections → Machines: those under a
        Printing department appear on top, those under a Lamination department below.
      </div>
      {error && <div className="al al-r">Couldn’t load the Machine master — {error}.</div>}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {work !== null && <div className="al al-y">Unsaved changes.</div>}
      <div className="ctitle" style={{ fontSize: 12 }}>Printing machines</div>
      <div className="tw">
        <table>
          <thead><tr><th>Machine</th><th style={{ width: 140 }}>Max film width (mm)</th><th>Sleeves — repeat (mm)</th></tr></thead>
          <tbody>
            {printers.length === 0 ? <tr><td colSpan={3} style={{ textAlign: 'center', padding: 12, color: 'var(--i3)' }}>No machine under a Printing department yet.</td></tr>
              : printers.map((m) => {
                const k = machineKey(m);
                return (
                  <tr key={k}>
                    <td style={{ fontWeight: 600 }}>{machineLabel(m)}</td>
                    <td><input type="number" min="0" step="any" value={get(k, 'max_width')} aria-label={`Max film width of ${machineLabel(m)}`} onChange={(e) => put(k, 'max_width', e.target.value)} /></td>
                    <td>
                      <input value={get(k, 'sleeves')} aria-label={`Sleeves of ${machineLabel(m)}`} placeholder="e.g. 400, 420, 450, 500" onChange={(e) => put(k, 'sleeves', e.target.value)} />
                      {SizeDetails({ k, listField: 'sleeves', detailField: 'sleeve_details', noun: 'sleeves', name: machineLabel(m) })}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <div className="ctitle" style={{ fontSize: 12, marginTop: 10 }}>Lamination machines</div>
      <div className="tw">
        <table>
          <thead><tr><th>Machine</th><th>Rollers — width (mm)</th></tr></thead>
          <tbody>
            {laminators.length === 0 ? <tr><td colSpan={2} style={{ textAlign: 'center', padding: 12, color: 'var(--i3)' }}>No machine under a Lamination department yet.</td></tr>
              : laminators.map((m) => {
                const k = machineKey(m);
                return (
                  <tr key={k}>
                    <td style={{ fontWeight: 600 }}>{machineLabel(m)}</td>
                    <td>
                      <input value={get(k, 'rollers')} aria-label={`Rollers of ${machineLabel(m)}`} placeholder="e.g. 610, 650, 910" onChange={(e) => put(k, 'rollers', e.target.value)} />
                      {SizeDetails({ k, listField: 'rollers', detailField: 'roller_details', noun: 'rollers', name: machineLabel(m) })}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Units-of-measure editor (Issues 2.6) — the units an item can be measured in.
 *
 * The Item Master picker used to be built from whatever units the item rows carried,
 * so it offered KG, Kgs, NO'S, NO'S, BOX, LTR, MTR and ROLL together and no stock
 * report could add them up. This is the one list now. Backed by the normalized uom
 * master rather than the sales blob — the PAdmin Item Master, where the picker is
 * used, cannot read that blob. A unit already stamped on an item is retired rather
 * than deleted, so those items keep reading correctly.
 */
function UomPanel({ uoms, reload, error }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 4000); };
  const list = Array.isArray(uoms) ? uoms : [];
  const active = list.filter((d) => d.active !== false);

  async function add() {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try { await masterApi.createUom({ name: n }); setName(''); flash('g', `Added “${n}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function rename(d, next) {
    const n = String(next || '').trim();
    if (!n || n === d.name) return;
    try { await masterApi.updateUom(d.id, { name: n }); await reload(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function toggle(d) {
    try { await masterApi.updateUom(d.id, { active: d.active === false }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  async function remove(d) {
    if (!window.confirm(`Delete unit “${d.name}”?\n\nIf items already use it, it is retired instead so those items keep reading correctly.`)) return;
    try {
      const r = await masterApi.deleteUom(d.id);
      flash('g', (r && r.message) ? r.message : `Deleted “${d.name}”.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Delete failed'); }
  }
  async function seedDefaults() {
    setBusy(true);
    try {
      for (const u of UOM_DEFAULTS) await masterApi.createUom({ name: u });
      flash('g', 'Added the four standard units.');
      await reload();
    } catch (e) { flash('r', e.message || 'Could not add the standard units'); } finally { setBusy(false); }
  }

  return (
    <div className="card">
      <div className="ctitle">UOM <span className="tag tgr">{active.length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        The units offered on the PAdmin Item Master and the Stores GRN. Typed units produced
        KG, Kgs and NO’S side by side, so this list is the only source.
      </div>
      {error && (
        <div className="al al-r" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn’t load the unit master — {error}.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={reload}>Retry</button>
        </div>
      )}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      {!error && list.length === 0 && (
        <div className="al al-b" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Nothing saved yet — the app is offering <strong>{UOM_DEFAULTS.join(', ')}</strong>.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={seedDefaults} disabled={busy}>Add these to the list</button>
        </div>
      )}
      <div className="fbar">
        <input placeholder="New unit (e.g. Kg)" value={name} aria-label="New unit"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        <button className="btn btn-g" onClick={add} disabled={busy || !name.trim()}>＋ Add</button>
      </div>
      <div className="tw sy" style={{ maxHeight: 380, marginTop: 8 }}>
        <table>
          <thead><tr><th>Unit</th><th style={{ width: 170 }}>Actions</th></tr></thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={2} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>
                {error ? 'Units unavailable — see the message above.' : 'No units saved — add one above.'}
              </td></tr>
            ) : list.map((d) => (
              <tr key={d.id} style={{ opacity: d.active === false ? 0.55 : 1 }}>
                <td><input defaultValue={d.name} aria-label={`Unit ${d.name}`} onBlur={(e) => rename(d, e.target.value)} /></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-s" onClick={() => toggle(d)}>{d.active === false ? 'Enable' : 'Disable'}</button>{' '}
                  <button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Delete unit ${d.name}`} onClick={() => remove(d)}>🗑 Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Store locations editor (Issues 2.4 §13) — the racks and bays the stores desk puts
 * received material away in (A2, CG, B3, AG, U2, …).
 *
 * Backed by the normalized store_location master rather than the sales blob: the
 * stores role cannot read that blob, so a list kept there would never reach the GRN
 * screen — exactly how the despatch forms went missing. A location already stamped
 * on stock is retired rather than deleted, so those units keep reading correctly.
 */
function StoreLocationsPanel({ locations, reload, error }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 4000); };
  const list = Array.isArray(locations) ? locations : [];
  const active = list.filter((d) => d.active !== false);

  async function add() {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try { await storesApi.createLocation({ name: n }); setName(''); flash('g', `Added “${n}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function rename(d, next) {
    const n = String(next || '').trim();
    if (!n || n === d.name) return;
    try { await storesApi.updateLocation(d.id, { name: n }); await reload(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function toggle(d) {
    try { await storesApi.updateLocation(d.id, { active: d.active === false }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  async function remove(d) {
    if (!window.confirm(`Delete store location “${d.name}”?

If material is already put away there it is retired instead, so those units keep reading correctly.`)) return;
    try {
      const r = await storesApi.deleteLocation(d.id);
      flash('g', (r && r.message) ? r.message : `Deleted “${d.name}”.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Delete failed'); }
  }

  return (
    <div className="card">
      <div className="ctitle">Store Locations <span className="tag tgr">{active.length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>The racks and bays offered on the Stores GRN screen when material is put away. Typed locations produced three spellings of the same rack, so this list is the only source.</div>
      {error && (
        <div className="al al-r" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn’t load the store-location master — {error}.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={reload}>Retry</button>
        </div>
      )}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="fbar">
        <input placeholder="New location (e.g. A2)" value={name} aria-label="New store location"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        <button className="btn btn-g" onClick={add} disabled={busy || !name.trim()}>＋ Add</button>
      </div>
      <div className="tw sy" style={{ maxHeight: 380, marginTop: 8 }}>
        <table>
          <thead><tr><th>Location</th><th style={{ width: 170 }}>Actions</th></tr></thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={2} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>
                {error ? 'Store locations unavailable — see the message above.' : 'No locations yet — add one above.'}
              </td></tr>
            ) : list.map((d) => (
              <tr key={d.id} style={{ opacity: d.active === false ? 0.55 : 1 }}>
                <td><input defaultValue={d.name} aria-label={`Store location ${d.name}`} onBlur={(e) => rename(d, e.target.value)} /></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-s" onClick={() => toggle(d)}>{d.active === false ? 'Enable' : 'Disable'}</button>{' '}
                  <button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Delete store location ${d.name}`} onClick={() => remove(d)}>🗑 Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Departments editor (Enhancements 2.0 §5). Lives under Dashboard → Drop-down selections,
 * but is backed by the shared normalized Department master (/api/master/departments) so
 * the PAdmin Item Master reads the same source. Add / rename / enable-disable; writes are
 * Super Admin only (enforced server-side).
 */
/**
 * HR 2.0 — the designations an employee can hold, per department. "Designation
 * dropdown should be with respect to the department selection: first I will select
 * a department and then assign the designations under it." Departments are the
 * production master above; the HR login picks from this list and never edits it.
 */
/**
 * Issues 7 §24-§25 — designations are one flat list ("there is no need for
 * department to designation mapping: there can be an operator in printing, in
 * film extrusion, in slitting"), and the HR-only departments (accounts, billing,
 * despatch …) are added HERE, beside them: they reach the HR employee record and
 * nothing else — not the BOM, not the Item Master, not the machine mapping.
 */
function DesignationsPanel({ desigs, departments, reload, error, reloadDepts }) {
  const [title, setTitle] = useState('');
  const [hrDept, setHrDept] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 4000); };
  const list = Array.isArray(desigs) ? desigs : [];
  const hrOnly = (departments || []).filter((d) => d.hrOnly || String(d.scope || '').toUpperCase() === 'HR');

  async function add() {
    const t = title.trim();
    if (!t) return;
    setBusy(true);
    try { await hrApi.createDesignation({ title: t }); setTitle(''); flash('g', `Added “${t}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function addHrDept() {
    const n = hrDept.trim();
    if (!n) return;
    setBusy(true);
    try {
      await masterApi.createDepartment({ name: n, scope: 'HR' });
      setHrDept(''); flash('g', `Added HR-only department “${n}” — it appears on the HR employee record only.`);
      if (reloadDepts) await reloadDepts();
    } catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function toggleHrDept(d) {
    try { await masterApi.updateDepartment(d.id, { active: d.active === false }); if (reloadDepts) await reloadDepts(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  async function makeProduction(d) {
    if (!window.confirm(`Make “${d.name}” a production department?\n\nIt will then appear in the BOM, the Item Master, machines, routes and the stores desk.`)) return;
    try { await masterApi.updateDepartment(d.id, { scope: 'PRODUCTION' }); if (reloadDepts) await reloadDepts(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  async function renameHrDept(d, next) {
    const n = String(next || '').trim();
    if (!n || n === d.name) return;
    try { await masterApi.updateDepartment(d.id, { name: n }); flash('g', `Renamed to “${n}”.`); if (reloadDepts) await reloadDepts(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function removeHrDept(d) {
    if (!window.confirm(`Delete department “${d.name}” permanently?\n\nThis works when no employee is filed under it; otherwise merge it into another department first (Departments list), or disable it.`)) return;
    try { await masterApi.deleteDepartment(d.id); flash('g', `Deleted “${d.name}”.`); if (reloadDepts) await reloadDepts(); }
    catch (e) { flash('r', e.message || 'Delete failed'); }
  }
  async function remove(d) {
    if (!window.confirm(`Delete designation “${d.title}”?\n\nIf employees hold it, it is retired instead so their records keep reading correctly.`)) return;
    try { const r = await hrApi.deleteDesignation(d.id); flash('g', (r && r.message) || `Deleted “${d.title}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Delete failed'); }
  }
  // Issues 16.09 ¶2: "I wanted all the names … only with the capitalise option (whereas
  // now it's all in caps)" — one press turns OPERATOR into Operator, HO stays HO.
  async function capitaliseAll() {
    const targets = list.filter((d) => isShouting(d.title) && capitalise(d.title) !== d.title);
    if (!targets.length) { flash('g', 'Every designation is already capitalised.'); return; }
    if (!window.confirm(`Capitalise ${targets.length} designation(s)?\n\n${targets.map((d) => `${d.title} → ${capitalise(d.title)}`).join('\n')}`)) return;
    setBusy(true);
    let done = 0; const failed = [];
    for (const d of targets) {
      try { await hrApi.updateDesignation(d.id, { title: capitalise(d.title) }); done++; } catch (e) { failed.push(`${d.title}: ${e.message}`); }
    }
    await reload();
    flash(failed.length ? 'r' : 'g', `${done} capitalised.${failed.length ? ' Not changed — ' + failed.join('; ') : ''}`);
    setBusy(false);
  }
  async function rename(d, next) {
    const t = String(next || '').trim();
    if (!t || t === d.title) return;
    try { await hrApi.updateDesignation(d.id, { title: t }); await reload(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function toggle(d) {
    try { await hrApi.updateDesignation(d.id, { active: d.active === false }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }

  return (
    <div className="card">
      <div className="ctitle">Designations (HR) <span className="tag tgr">{list.filter((d) => d.active !== false).length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        One flat list, offered on the HR login&rsquo;s Employee details whatever the department — an Operator is an operator in
        Printing, Extrusion or Slitting alike. A designation that is retired stays on the employees who hold it.
      </div>
      {error && (
        <div className="al al-r" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn’t load the designations — {error}.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={reload}>Retry</button>
        </div>
      )}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="fbar">
        <input placeholder="New designation (e.g. Line Supervisor)" value={title} aria-label="New designation"
          onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} style={{ minWidth: 260 }} />
        <button className="btn btn-g" onClick={add} disabled={busy || !title.trim()}>＋ Add</button>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={capitaliseAll} disabled={busy} title="OPERATOR → Operator, for every all-caps designation">Aa Capitalise all</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 4 }}>Click a name to edit it — it saves when you leave the box. A retired name re-entered comes back rather than being refused as a duplicate.</div>
      <div className="tw sy" style={{ maxHeight: 300, marginTop: 8 }}>
        <table>
          <thead><tr><th>Designation</th><th style={{ width: 90, textAlign: 'center' }}>Active</th><th style={{ width: 90 }}></th></tr></thead>
          <tbody>
            {list.length === 0 ? <tr><td colSpan={3} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>No designations yet — add one above.</td></tr>
              : list.map((d) => (
                <tr key={d.id} style={d.active === false ? { opacity: 0.55 } : undefined}>
                  <td><input key={d.id + ':' + d.title} defaultValue={d.title} aria-label={`Designation ${d.title}`} onBlur={(e) => rename(d, e.target.value)} style={{ width: '100%' }} /></td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" checked={d.active !== false} aria-label={`${d.title} active`} onChange={() => toggle(d)} /></td>
                  <td><button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Delete designation ${d.title}`} onClick={() => remove(d)}>🗑</button></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div className="ctitle" style={{ marginTop: 16 }}>HR-only departments <span className="tag tgr">{hrOnly.filter((d) => d.active !== false).length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        Departments that exist for the employee record only — Accounts, Billing, Despatch, HO … They are offered on the HR
        login&rsquo;s Employee details beside the production departments, and appear <b>nowhere else</b>: not in the BOM, not in
        the Item Master, not in the machine-to-department mapping, not on the stores desk.
      </div>
      <div className="fbar">
        <input placeholder="New HR-only department (e.g. Accounts)" value={hrDept} aria-label="New HR-only department"
          onChange={(e) => setHrDept(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addHrDept(); }} style={{ minWidth: 260 }} />
        <button className="btn btn-g" onClick={addHrDept} disabled={busy || !hrDept.trim()}>＋ Add HR-only department</button>
      </div>
      <div className="tw sy" style={{ maxHeight: 260, marginTop: 8 }}>
        <table>
          <thead><tr><th>Department</th><th style={{ width: 90, textAlign: 'right' }}>Employees</th><th style={{ width: 330 }}>Actions</th></tr></thead>
          <tbody>
            {hrOnly.length === 0 ? <tr><td colSpan={3} style={{ textAlign: 'center', padding: 14, color: 'var(--i3)' }}>None yet — every department is a production department.</td></tr>
              : hrOnly.map((d) => (
                <tr key={d.id} style={d.active === false ? { opacity: 0.55 } : undefined}>
                  <td><input key={d.id + ':' + d.name} defaultValue={d.name} aria-label={`HR-only department ${d.name}`} onBlur={(e) => renameHrDept(d, e.target.value)} style={{ width: '100%' }} />
                    {d.active === false && <span className="tag" style={{ fontSize: 9, marginLeft: 4 }}>retired</span>}</td>
                  <td style={{ textAlign: 'right', fontSize: 11 }}>{d.employees || 0}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-s" onClick={() => toggleHrDept(d)}>{d.active === false ? 'Enable' : 'Disable'}</button>{' '}
                    <button className="btn btn-s" onClick={() => makeProduction(d)} aria-label={`Make ${d.name} a production department`}>→ Production</button>{' '}
                    <button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Delete HR-only department ${d.name}`} onClick={() => removeHrDept(d)}>🗑</button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DepartmentsPanel({ depts, reload, error, loaded }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), t === 'g' ? 6000 : 3000); };
  const list = Array.isArray(depts) ? depts : [];
  const active = list.filter((d) => d.active !== false);
  // Issues 6 §4-6: the departments HR added on its own (copied in by the HR-2
  // migration) are marked, and cleared from here — merged into the Super Admin's
  // twin where one exists, retired otherwise. A retired department that still has
  // employees is merged into an approved one so nobody is left under nothing.
  const hrAdded = list.filter((d) => d.hrAdded);
  const [mergeTo, setMergeTo] = useState({});

  async function retireHrAdded() {
    if (!window.confirm(`Clear the ${hrAdded.length} department(s) HR added on its own?\n\nOnes that match a Super Admin department by name are merged into it (employees and designations move across); the rest are retired and disappear from every dropdown. No employee record is deleted.`)) return;
    setBusy(true);
    try {
      const r = await masterApi.retireHrAddedDepartments();
      const bits = [];
      if ((r.merged || []).length) bits.push(`merged ${r.merged.join(', ')}`);
      if ((r.retired || []).length) bits.push(`retired ${r.retired.join(', ')}`);
      if (r.employeesMoved) bits.push(`${r.employeesMoved} employee(s) re-pointed`);
      flash('g', `Done — ${bits.length ? bits.join('; ') : 'nothing left to clear'}.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Could not clear the HR-added departments'); } finally { setBusy(false); }
  }
  async function merge(d) {
    const to = mergeTo[d.id];
    if (!to) { flash('r', `Pick the department to move "${d.name}" into first.`); return; }
    const target = list.find((x) => String(x.id) === String(to));
    if (!window.confirm(`Move everything under "${d.name}" (${d.employees || 0} employee(s), ${d.designations || 0} designation(s), and any machines / routes / items) into "${target ? target.name : to}", then delete "${d.name}"?`)) return;
    setBusy(true);
    try {
      const r = await masterApi.mergeDepartment(d.id, Number(to));
      flash('g', `"${r.from}" merged into "${r.into}" — ${r.employees} employee(s), ${r.designations} designation(s), ${r.productionRefs} production reference(s) moved.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Merge failed'); } finally { setBusy(false); }
  }

  async function add() {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      const r = await masterApi.createDepartment({ name: n });
      setName('');
      flash('g', r && r.reactivated ? `“${r.name}” was disabled — it is back, under this spelling.` : `Added “${n}”.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function rename(d, next) {
    const n = String(next || '').trim();
    if (!n || n === d.name) return;
    try { await masterApi.updateDepartment(d.id, { name: n }); flash('g', `Renamed to “${n}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function toggle(d) {
    try { await masterApi.updateDepartment(d.id, { active: d.active === false }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  /** Issues 7 §24-25: production ↔ HR-only. HR-only leaves every production picker at once. */
  async function setScope(d, scope) {
    try {
      await masterApi.updateDepartment(d.id, { scope });
      flash('g', scope === 'HR'
        ? `“${d.name}” is HR-only now — it stays on the employee record and leaves the BOM, Item Master, machines, routes and Stores.`
        : `“${d.name}” is a production department again.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Update failed'); }
  }
  // Issues 16.09 ¶2: ACCOUNTS → Accounts for every all-caps department, one press.
  async function capitaliseAll() {
    const targets = list.filter((d) => isShouting(d.name) && capitalise(d.name) !== d.name);
    if (!targets.length) { flash('g', 'Every department is already capitalised.'); return; }
    if (!window.confirm(`Capitalise ${targets.length} department(s)?\n\n${targets.map((d) => `${d.name} → ${capitalise(d.name)}`).join('\n')}`)) return;
    setBusy(true);
    let done = 0; const failed = [];
    for (const d of targets) {
      try { await masterApi.updateDepartment(d.id, { name: capitalise(d.name) }); done++; } catch (e) { failed.push(`${d.name}: ${e.message}`); }
    }
    await reload();
    flash(failed.length ? 'r' : 'g', `${done} capitalised.${failed.length ? ' Not changed — ' + failed.join('; ') : ''}`);
    setBusy(false);
  }
  // Issues 1.0 #5: hard delete — the server refuses (with the list of blockers)
  // while machines, routes, items or production history still reference it.
  async function remove(d) {
    if (!window.confirm(`Delete department “${d.name}” permanently?\n\nThis only works when nothing references it (machines, routes, items, production history). Otherwise use Disable.`)) return;
    try { await masterApi.deleteDepartment(d.id); flash('g', `Deleted “${d.name}”.`); await reload(); }
    catch (e) { flash('r', e.message || 'Delete failed'); }
  }

  return (
    <div className="card">
      <div className="ctitle">Departments <span className="tag tgr">{active.filter((d) => !d.hrOnly).length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>
        Production departments — configured here by the Super Admin and used by the Item Master, the BOM, machines, routes, the stores
        desk and the HR employee record. Departments marked <b>HR-only</b> reach the HR employee record alone (add them under
        Designations &amp; HR-only departments).
      </div>
      {error && (
        <div className="al al-r" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn’t load the Department master — {error}. You can still add one below once it’s reachable.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={reload}>Retry</button>
        </div>
      )}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div className="al al-b" style={{ marginTop: 6 }}>
        Departments and designations are the Super Admin&rsquo;s alone: every other login — HR, Stores, Planning — only picks
        from this list. HR&rsquo;s Employee details and the Stores desk read it live.
      </div>
      {hrAdded.length > 0 && (
        <div className="al al-y" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }} aria-label="HR-added departments">
          <span><b>{hrAdded.length}</b> department(s) were added by HR, not here: <b>{hrAdded.map((d) => d.name).join(', ')}</b>.</span>
          <button className="btn btn-s" onClick={retireHrAdded} disabled={busy}>🧹 Clear HR-added departments</button>
        </div>
      )}
      <div className="fbar">
        <input placeholder="New department name" value={name} aria-label="New department name"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        <button className="btn btn-g" onClick={add} disabled={busy || !name.trim()}>＋ Add</button>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={capitaliseAll} disabled={busy} title="PRINTING → Printing, for every all-caps department">Aa Capitalise all</button>
      </div>
      <div className="pg-sub" style={{ marginTop: 4 }}>Click a name to edit it — it saves when you leave the box (HR-added names included). A disabled department re-entered under any spelling comes back rather than being refused as a duplicate.</div>
      <div className="tw sy" style={{ maxHeight: 380, marginTop: 8 }}>
        <table>
          <thead><tr><th>Department</th><th style={{ width: 110 }}>Source</th><th style={{ width: 110 }}>Scope</th><th style={{ width: 90, textAlign: 'right' }}>Employees</th><th style={{ width: 300 }}>Actions</th></tr></thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>
                {error ? 'Departments unavailable — see the message above.' : loaded ? 'No departments yet — add one above.' : 'Loading departments…'}
              </td></tr>
            ) : list.map((d) => (
              <tr key={d.id} style={{ opacity: d.active === false ? 0.55 : 1 }}>
                <td><input key={d.id + ':' + d.name} defaultValue={d.name} aria-label={`Department ${d.name}`} onBlur={(e) => rename(d, e.target.value)} />
                  {d.active === false && <span className="tag" style={{ fontSize: 9, marginLeft: 4 }}>retired</span>}</td>
                <td style={{ fontSize: 11 }}>{d.hrAdded ? <span className="tag ty" style={{ fontSize: 9 }}>HR-added</span> : 'Super Admin'}</td>
                <td style={{ fontSize: 11 }}>
                  <select value={d.hrOnly ? 'HR' : 'PRODUCTION'} aria-label={`Scope of ${d.name}`} style={{ height: 24, fontSize: 11 }}
                    onChange={(e) => setScope(d, e.target.value)}>
                    <option value="PRODUCTION">Production</option>
                    <option value="HR">HR-only</option>
                  </select>
                </td>
                <td style={{ textAlign: 'right', fontSize: 11 }}>{d.employees || 0}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-s" onClick={() => toggle(d)}>{d.active === false ? 'Enable' : 'Disable'}</button>{' '}
                  <button className="btn btn-s" style={{ color: 'var(--red)' }} aria-label={`Delete department ${d.name}`} onClick={() => remove(d)}>🗑 Delete</button>
                  {(d.active === false || d.hrAdded) && (
                    <span style={{ display: 'inline-flex', gap: 4, marginLeft: 6, verticalAlign: 'middle' }}>
                      <select value={mergeTo[d.id] || ''} onChange={(e) => setMergeTo((m) => ({ ...m, [d.id]: e.target.value }))}
                        aria-label={`Merge ${d.name} into`} style={{ height: 26, fontSize: 11, maxWidth: 150 }}>
                        <option value="">merge into…</option>
                        {active.filter((x) => x.id !== d.id && !x.hrAdded).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                      <button className="btn btn-s" style={{ height: 26, fontSize: 11 }} onClick={() => merge(d)} disabled={busy} aria-label={`Merge ${d.name}`}>Merge</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Machines editor (Issues 1.0 #6). The Machines master is visible under Drop-down
 * selections too — the same rows the Machines tab, the JSS and the PPC boards use
 * (/api/master/machines). Adding one pulls its Department in from the Departments
 * list; the speed unit defaults by department (pouching / sleeving / die punching /
 * packing → pcs/min, everything else → m/min).
 */
function MachinesPanel({ machines, departments, reload, error, locations = [] }) {
  const deptUnit = (name) => (/pouch|sleeve|punch|pack/i.test(String(name || '')) ? 'pcs/min' : 'm/min');
  // Issues 7: a machine belongs to a PRODUCTION department — HR-only ones are not offered.
  const activeDepts = (departments || []).filter((d) => d.active !== false && !d.hrOnly);
  const [form, setForm] = useState({ code: '', name: '', departmentId: '', defaultSpeed: '', actualSpeed: '', speedUom: '', functionalHoursPerDay: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 3500); };
  const list = Array.isArray(machines) ? machines : [];
  const active = list.filter((m) => m.active !== false);
  const deptName = (id) => (activeDepts.find((d) => String(d.id) === String(id)) || {}).name;
  const formUnit = form.speedUom || deptUnit(deptName(form.departmentId));

  async function add() {
    if (!form.code.trim() || !form.name.trim()) { flash('r', 'Machine code and name are required.'); return; }
    setBusy(true);
    try {
      await masterApi.createMachine({
        code: form.code.trim(), name: form.name.trim(),
        departmentId: form.departmentId ? Number(form.departmentId) : undefined,
        defaultSpeed: form.defaultSpeed === '' ? undefined : Number(form.defaultSpeed),
        // 18.11: what the machine really runs at, beside the ideal
        actualSpeed: form.actualSpeed === '' ? undefined : Number(form.actualSpeed),
        speedUom: formUnit,
        functionalHoursPerDay: form.functionalHoursPerDay === '' ? undefined : Number(form.functionalHoursPerDay),
      });
      setForm({ code: '', name: '', departmentId: '', defaultSpeed: '', actualSpeed: '', speedUom: '', functionalHoursPerDay: '' });
      flash('g', `Added “${form.name.trim()}”.`);
      await reload();
    } catch (e) { flash('r', e.message || 'Add failed'); } finally { setBusy(false); }
  }
  async function rename(m, next) {
    const n = String(next || '').trim();
    if (!n || n === m.name) return;
    try { await masterApi.updateMachine(m.id, { name: n }); await reload(); }
    catch (e) { flash('r', e.message || 'Rename failed'); }
  }
  async function setDept(m, id) {
    try { await masterApi.updateMachine(m.id, { departmentId: id ? Number(id) : null }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  // Transport 06.11: the make and the location, editable here as on the Machines tab
  async function setField(m, field, v) {
    const next = String(v || '').trim();
    if (next === String(m[field] || '').trim()) return;
    try { await masterApi.updateMachine(m.id, { [field]: next }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  // 18.11: both speeds are entered here — the ideal (planning runs on it) and the actual
  async function setSpeed(m, field, v) {
    const t = String(v ?? '').trim();
    const next = t === '' ? null : Number(t);
    if (next !== null && !(next >= 0)) { flash('r', 'Speed must be a number.'); return; }
    if ((m[field] == null ? null : Number(m[field])) === next) return;
    try { await masterApi.updateMachine(m.id, { [field]: next }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }
  async function toggle(m) {
    try { await masterApi.updateMachine(m.id, { active: m.active === false }); await reload(); }
    catch (e) { flash('r', e.message || 'Update failed'); }
  }

  return (
    <div className="card">
      <div className="ctitle">Machines <span className="tag tgr">{active.length}</span></div>
      <div className="pg-sub" style={{ marginTop: 0 }}>The same machines the Machines tab, the JSS and the PPC boards use. The Department is pulled in from the Departments list.</div>
      {error && (
        <div className="al al-r" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>Couldn’t load the Machine master — {error}.</span>
          <button className="btn btn-s" style={{ height: 24, fontSize: 11 }} onClick={reload}>Retry</button>
        </div>
      )}
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8, marginBottom: 8 }}>
        <input placeholder="Code *" value={form.code} aria-label="New machine code" onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
        <input placeholder="Machine name *" value={form.name} aria-label="New machine name" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <select value={form.departmentId} aria-label="New machine department" onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value, speedUom: '' }))}>
          <option value="">— Department —</option>
          {activeDepts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={formUnit} aria-label="New machine speed unit" onChange={(e) => setForm((f) => ({ ...f, speedUom: e.target.value }))}>
          <option value="m/min">m/min</option>
          <option value="pcs/min">pcs/min</option>
        </select>
        <input type="number" min="0" step="any" placeholder="Ideal speed" value={form.defaultSpeed} aria-label="New machine ideal speed" onChange={(e) => setForm((f) => ({ ...f, defaultSpeed: e.target.value }))} />
        <input type="number" min="0" step="any" placeholder="Actual speed" value={form.actualSpeed} aria-label="New machine actual speed" onChange={(e) => setForm((f) => ({ ...f, actualSpeed: e.target.value }))} />
        <input type="number" min="0" step="any" placeholder="Hrs/day" value={form.functionalHoursPerDay} aria-label="New machine hours per day" onChange={(e) => setForm((f) => ({ ...f, functionalHoursPerDay: e.target.value }))} />
        <button className="btn btn-g" onClick={add} disabled={busy}>＋ Add</button>
      </div>
      <div className="tw sy" style={{ maxHeight: 360 }}>
        <table>
          <thead><tr><th style={{ width: 80 }}>Code</th><th>Machine</th><th style={{ width: 150 }}>Department</th><th style={{ width: 140 }}>Make</th><th style={{ width: 140 }}>Location</th><th style={{ width: 110 }}>Ideal speed</th><th style={{ width: 110 }}>Actual speed</th><th style={{ width: 96 }}>Status</th></tr></thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 18, color: 'var(--i3)' }}>
                {error ? 'Machines unavailable — see the message above.' : 'No machines yet — add one above.'}
              </td></tr>
            ) : list.map((m) => (
              <tr key={m.id} style={{ opacity: m.active === false ? 0.55 : 1 }}>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{m.code}</td>
                <td><input defaultValue={m.name} aria-label={`Machine ${m.name}`} onBlur={(e) => rename(m, e.target.value)} /></td>
                <td>
                  <select value={m.departmentId ?? ''} aria-label={`Department for ${m.name}`} onChange={(e) => setDept(m, e.target.value)}>
                    <option value="">—</option>
                    {activeDepts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </td>
                <td><input defaultValue={m.machineMake || ''} placeholder="make" aria-label={`Make of ${m.name}`} onBlur={(e) => setField(m, 'machineMake', e.target.value)} /></td>
                <td>
                  <select value={m.location || ''} aria-label={`Location of ${m.name}`} onChange={(e) => setField(m, 'location', e.target.value)}>
                    <option value="">{locations.length ? '—' : '— add locations first —'}</option>
                    {[...new Set([...locations, ...(m.location ? [m.location] : [])])].map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </td>
                {['defaultSpeed', 'actualSpeed'].map((field) => (
                  <td key={field} style={{ fontSize: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="number" min="0" step="any" className="nospin" style={{ width: 70 }} defaultValue={m[field] ?? ''}
                        key={`${m.id}-${field}-${m[field] ?? ''}`}
                        aria-label={`${field === 'defaultSpeed' ? 'Ideal' : 'Actual'} speed of ${m.name}`} onBlur={(e) => setSpeed(m, field, e.target.value)} />
                      <span style={{ color: 'var(--i3)' }}>{m.speedUom || ''}</span>
                    </div>
                  </td>
                ))}
                <td><button className="btn btn-s" onClick={() => toggle(m)}>{m.active === false ? 'Enable' : 'Disable'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
