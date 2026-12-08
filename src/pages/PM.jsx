import { useEffect, useMemo, useState } from 'react';
import { useData } from '../data.jsx';
import { balance, num } from '../lib/calc.js';
import { findSpecForRow } from '../lib/master.js';
import { structureText } from '../lib/jssSpec.js';
import { dash, today } from '../lib/format.js';
import { exportAOA } from '../lib/xlsx.js';
import CsaPanel from '../components/CsaPanel.jsx';
import PpcDashboard from './PpcDashboard.jsx';
import DailyBoard from './DailyBoard.jsx';
import { custGroupOf } from '../lib/master.js';
import RawMaterialPanel from '../components/RawMaterialPanel.jsx';
import { PurchaseOrders } from './Stores.jsx';
import { OnHand } from './Stores.jsx';
import { jssApi } from '../api.js';
import { SO_EXPORT_COLUMNS, routeIndex, soExportCells } from '../lib/oabExport.js';

/** 19.11: every JSS's route for the download — an unreachable list leaves the column blank, never the file. */
async function loadRoutes() {
  try { return routeIndex(await jssApi.routes()); } catch { return {}; }
}


const clone = (o) => JSON.parse(JSON.stringify(o));

// Editable date cell — no CSS rule covers td input[type=date], so size it inline
// to match the ~26px number/text inputs the stylesheet already styles.
const dateStyle = { width: '100%', height: 26, border: '1px solid var(--bd)', borderRadius: 5, padding: '0 5px', fontSize: 11 };
const rt = { textAlign: 'right' };

/**
 * Production — Printing Progress (native port of pmRows / renderPMTable /
 * pmSaveAll, legacy index.html ~4765). One row per OPEN OAB row across both
 * sheets, matched to its JSS spec; only Print Date / Printed Kg / Printed Mt
 * are editable, everything else is OAB/JSS-derived and read-only.
 */
export default function PM() {
  const { mods, save } = useData();
  const [q, setQ] = useState('');
  const [specFil, setSpecFil] = useState('');
  const [sheetFil, setSheetFil] = useState('');   // 08.12: '' | 'SF' | 'OT'
  // BOM calculations 24.09 §16: "In PM login, there should be filters on customer
  // name, group name, and location on top."
  const [groupFil, setGroupFil] = useState('');
  const [custFil, setCustFil] = useState('');
  const [locFil, setLocFil] = useState('');
  const [tab, setTab] = useState('print');
  const [edits, setEdits] = useState({});   // { [so]: {printDate?, printedKg?} }
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const jss = mods.jss || [];
  const pmData = mods.pmData || {};

  // Build the combined PM row set from both OAB sheets. (legacy pmRows, ~4765)
  const rows = useMemo(() => {
    const ps = mods.prodStatus || {};
    const out = [];
    ['SF', 'OT'].forEach((sheet) => {
      const arr = (mods.oab && mods.oab.OAB && mods.oab.OAB[sheet]) || [];
      arr.filter((r) => !r.closed).forEach((r) => {
        const j = findSpecForRow(jss, r);
        const pm = pmData[r.so] || {};
        const disp = num(r.invDisp) + num(r.manDisp);
        const bal = balance(r);
        // total order weight (Kg) = PO qty (pieces) × JSS pouch weight (g) ÷ 1000
        const pw = j ? num(j.pouchWeight) : 0;
        const totalKg = pw > 0 ? (num(r.poQty) * pw / 1000) : 0;
        // total job metres = PO qty × JSS pouch width (mm) ÷ 1000
        const widthMm = j ? num(j.width) : 0;
        const totalMt = widthMm > 0 ? (num(r.poQty) * widthMm / 1000) : 0;
        // Printed metres are DERIVED from printed Kg via the order ratio
        // (Total Mt ÷ Total Kg) and never stored. (legacy renderPMTable ~7466)
        const mtPerKg = totalKg > 0 ? (totalMt / totalKg) : 0;
        const printedKg = num(pm.printedKg);
        const printedMt = printedKg * mtPerKg;
        out.push({
          // SKU follows the current spec (j) — the row's stored jobName is only the copy
          // captured at SO creation, so a repointed spec self-corrects here too.
          sheet, so: r.so, spec: r.spec || '', customer: r.customer || '', sku: (j && j.jobName) || r.jobName || '',
          group: custGroupOf(r.customer, mods.customers) || '',
          dispLoc: r.dispLoc || '', poQty: num(r.poQty), disp, bal,
          prodStatus: ps[r.so] || 'Ready', stage: r.stage || '',
          // 08.12: "CC PET . 12 Mic . 495 mm + LDPE-NATURAL . 40 Mic . 510 mm"
          substrate: j ? (structureText(j) || j.material || '') : '', filmWidth: j ? (j.filmWidth || '') : '',
          thickness: j ? (j.mic || '') : '', gsm: j ? (j.gsm || '') : '',
          pouchW: j ? (j.width || '') : '', pouchH: j ? (j.height || '') : '',
          printDate: pm.printDate || '', printedKg, printedMt, totalKg, totalMt, mtPerKg, comment: pm.comment || '',
          // printing balance = total order − printed, for both Kg and metres
          balKg: Math.max(0, totalKg - printedKg), balMt: Math.max(0, totalMt - printedMt),
          src: r, jss: j,   // 19.11: for the sale-order export columns
        });
      });
    });
    return out;
  }, [mods.oab, jss, pmData, mods.prodStatus, mods.customers]);

  // Distinct specs across all open rows, for the spec filter. (legacy pm-spec-fil)
  const specOptions = useMemo(() => [...new Set(rows.map((r) => r.spec).filter(Boolean))].sort(), [rows]);
  // §16: group / customer / location, each narrowing the next so the lists stay short.
  const groupOptions = useMemo(() => [...new Set(rows.map((r) => r.group).filter(Boolean))].sort(), [rows]);
  const custOptions = useMemo(() => [...new Set(rows
    .filter((r) => !groupFil || r.group === groupFil)
    .map((r) => r.customer).filter(Boolean))].sort(), [rows, groupFil]);
  const locOptions = useMemo(() => [...new Set(rows
    .filter((r) => (!groupFil || r.group === groupFil) && (!custFil || r.customer === custFil))
    .map((r) => r.dispLoc).filter(Boolean))].sort(), [rows, groupFil, custFil]);

  // Every filter, plus the text search over SO / customer / spec / SKU / location.
  const filtered = useMemo(() => {
    let list = rows;
    if (groupFil) list = list.filter((r) => r.group === groupFil);
    if (custFil) list = list.filter((r) => r.customer === custFil);
    if (locFil) list = list.filter((r) => r.dispLoc === locFil);
    if (specFil) list = list.filter((r) => String(r.spec || '') === specFil);
    if (sheetFil) list = list.filter((r) => r.sheet === sheetFil);   // 08.12: Stay Fresh / Others OAB
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((r) => [r.so, r.customer, r.spec, r.sku, r.dispLoc].some((v) => String(v || '').toLowerCase().includes(s)));
    return list;
  }, [rows, q, specFil, groupFil, custFil, locFil, sheetFil]);
  const filterOn = !!(groupFil || custFil || locFil || specFil || sheetFil || q.trim());
  // a filter that no longer has its value in the narrowed list clears itself
  useEffect(() => { if (custFil && !custOptions.includes(custFil)) setCustFil(''); }, [custOptions, custFil]);
  useEffect(() => { if (locFil && !locOptions.includes(locFil)) setLocFil(''); }, [locOptions, locFil]);

  const dirty = Object.keys(edits).length > 0;
  const setEdit = (so, patch) => setEdits((e) => ({ ...e, [so]: { ...e[so], ...patch } }));
  const flash = (text, t = 'g') => { setMsg({ text, t }); setTimeout(() => setMsg(null), 4000); };

  // Save All — clone pmData, merge each row's edits over its saved values, and
  // write {printDate, printedKg, printedMt} for any row that has a value set;
  // drop rows left entirely empty. (legacy pmSaveAll, ~4849)
  async function saveAll() {
    const next = clone(pmData);
    rows.forEach((r) => {
      const e = edits[r.so];
      const printDate = e && ('printDate' in e) ? e.printDate : (r.printDate || '');
      const printedKg = e && ('printedKg' in e) ? e.printedKg : r.printedKg;
      // Issues 11.11: the plant's comments on the order, carried to the OAB Excel
      const comment = String(e && ('comment' in e) ? e.comment : (r.comment || '')).trim();
      // printedMt is derived from printedKg at render time — never stored.
      const entry = { printDate: printDate || '', printedKg: num(printedKg) };
      if (comment) entry.comment = comment;
      if (entry.printDate || entry.printedKg || entry.comment) next[r.so] = entry;
      else delete next[r.so];
    });
    setBusy(true);
    try { await save('pmData', next); setEdits({}); flash('✅ Printing progress saved'); }
    catch (err) { flash('Save failed: ' + err.message, 'r'); }
    finally { setBusy(false); }
  }

  // §17: "once I select a particular spec number here and export it to Excel, it
  // should actually export the filtered data whereas now it is exporting everything."
  async function exportExcel() {
    const out = filtered;
    const routes = out.length ? await loadRoutes() : {};
    if (!out.length) { flash('Nothing to export — no rows match the filters.', 'y'); return; }
    const header = ['SO', 'Sheet', 'Spec', 'Customer', 'SKU', 'Disp Loc', 'PO Qty', 'Dispatched', 'Balance',
      'Prod Status', 'Stage', 'Structure', 'Film Width', 'Thickness', 'GSM', 'Pouch Width', 'Pouch Height',
      'Total Kg', 'Total Mt', 'Print Date', 'Printed Kg', 'Printed Mt', 'Print Bal Kg', 'Print Bal Mt', 'Plant Comments',
      // 19.11: the same sale-order columns as the OAB download
      ...SO_EXPORT_COLUMNS];
    const body = out.map((r) => [r.so, r.sheet, r.spec, r.customer, r.sku, r.dispLoc, r.poQty, r.disp, r.bal,
      r.prodStatus, r.stage, r.substrate, r.filmWidth, r.thickness, r.gsm, r.pouchW, r.pouchH,
      Math.round(r.totalKg), Math.round(r.totalMt), r.printDate, r.printedKg, Math.round(r.printedMt),
      Math.round(r.balKg), Math.round(r.balMt), r.comment || '', ...soExportCells(r.src, r.jss, { routes })]);
    exportAOA([header, ...body], `Bloomflex_Printing_Progress_${today()}.xlsx`, 'Printing Progress');
    flash(`⬇ ${out.length} row(s) exported${filterOn ? ' — the filtered rows' : ''}.`);
  }

  // §10: the PPC dashboard and the daily board, read from the plant login.
  if (tab === 'dash') {
    return (
      <div id="app">
        <div className="pg-ttl">Production</div>
        <PmTabs tab={tab} setTab={setTab} />
        <PpcDashboard embedded noDeptBom />
      </div>
    );
  }

  if (tab === 'today') {
    return (
      <div id="app">
        <div className="pg-ttl">Production — Today&rsquo;s Plan</div>
        <PmTabs tab={tab} setTab={setTab} />
        <DailyBoard embedded />
      </div>
    );
  }

  if (tab === 'csa') {
    return (
      <div id="app">
        <div className="pg-ttl">Production</div>
        <PmTabs tab={tab} setTab={setTab} />
        <CsaPanel role="pm" />
      </div>
    );
  }

  // Issues 16.09 ¶4: the stores desk's Raw Material on Hand board, read from the plant login.
  if (tab === 'onhand') {
    return (
      <div id="app">
        <div className="pg-ttl">Production</div>
        <PmTabs tab={tab} setTab={setTab} />
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <OnHand readOnly flash={(t, text) => flash(text, t)} />
      </div>
    );
  }

  if (tab === 'pos') {
    return (
      <div id="app">
        <div className="pg-ttl">Production</div>
        <PmTabs tab={tab} setTab={setTab} />
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        {/* 30.09 §PU3: read here, revised only by the stores desk (the server refuses the PM). */}
        <PurchaseOrders readOnly flash={(t, text) => flash(text, t)} />
      </div>
    );
  }

  if (tab === 'material') {
    return (
      <div id="app">
        <div className="pg-ttl">Production</div>
        <PmTabs tab={tab} setTab={setTab} />
        <RawMaterialPanel noDeptBom />
      </div>
    );
  }

  return (
    <div id="app">
      <div className="pg-ttl">Production — Printing Progress</div>
      <PmTabs tab={tab} setTab={setTab} />
      <div className="pg-sub">Printed quantity vs. total order weight/metres for every open sale order, across both sheets.</div>

      <div className="fbar">
        <select value={sheetFil} onChange={(e) => setSheetFil(e.target.value)} aria-label="Filter by OAB">
          <option value="">Both OABs</option>
          <option value="SF">Stay Fresh OAB</option>
          <option value="OT">Others OAB</option>
        </select>
        <select value={specFil} onChange={(e) => setSpecFil(e.target.value)} aria-label="Filter by spec">
          <option value="">All Specs</option>
          {specOptions.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
        </select>
        <select value={groupFil} onChange={(e) => { setGroupFil(e.target.value); setCustFil(''); }} aria-label="Filter group">
          <option value="">All groups</option>
          {groupOptions.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select value={custFil} onChange={(e) => setCustFil(e.target.value)} aria-label="Filter customer">
          <option value="">All customers</option>
          {custOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={locFil} onChange={(e) => setLocFil(e.target.value)} aria-label="Filter location">
          <option value="">All locations</option>
          {locOptions.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <input placeholder="Search SO / customer / spec / SKU / location…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
        <span style={{ color: 'var(--i3)', fontSize: 12 }}>{filtered.length} open SO{filtered.length === 1 ? '' : 's'}</span>
        {dirty && <span style={{ color: 'var(--red)', fontSize: 12, fontWeight: 600 }}>⚠ Unsaved changes</span>}
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={exportExcel}>⬇ Export Excel</button>
        <button className="btn btn-g" onClick={saveAll} disabled={busy || !dirty}>{busy ? 'Saving…' : '💾 Save All'}</button>
      </div>

      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}

      <div className="tw sy">
        <table>
          <thead>
            <tr>
              <th>SO</th><th>Sheet</th><th>Spec</th><th>Customer</th><th>SKU</th><th>Disp Loc</th>
              <th style={rt}>PO Qty</th><th style={rt}>Dispatched</th><th style={rt}>Balance</th><th style={{ textAlign: 'center' }}>Status / Stage</th>
              <th style={{ minWidth: 240 }}>Structure</th><th style={rt}>GSM</th>
              <th style={rt}>Pouch W</th><th style={rt}>Pouch H</th>
              <th style={rt}>Total Kg</th><th style={rt}>Total Mt</th>
              <th style={{ width: 130 }}>Print Date</th><th style={{ width: 84 }}>Printed Kg</th><th style={rt}>Printed Mt</th>
              <th style={rt}>Bal Kg</th><th style={rt}>Bal Mt</th>
              <th style={{ minWidth: 200 }}>Plant comments</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={22} style={{ textAlign: 'center', padding: 28, color: 'var(--i3)' }}>No open SOs</td></tr>
            ) : filtered.map((r) => {
              const e = edits[r.so] || {};
              // Not-Ready rows (any prod status other than "Ready") are flagged red.
              const nr = r.prodStatus !== 'Ready';
              // Live figures: Printed Mt / balances follow the (edited) Printed Kg.
              const effKg = num('printedKg' in e ? e.printedKg : r.printedKg);
              const printedMt = effKg * r.mtPerKg;
              const balKg = Math.max(0, r.totalKg - effKg);
              const balMt = Math.max(0, r.totalMt - printedMt);
              return (
                <tr key={r.sheet + '|' + r.so} style={nr ? { background: '#FEF0F0' } : undefined}>
                  <td><span className="so-pill" style={{ fontSize: 10 }}>{r.so}</span></td>
                  <td style={{ color: 'var(--i3)', fontSize: 11 }}>{r.sheet}</td>
                  <td style={{ color: 'var(--i3)' }}>{r.spec || '-'}</td>
                  <td style={{ fontWeight: 600 }}>{r.customer || '-'}</td>
                  <td style={{ fontSize: 11, maxWidth: 200 }}>{r.sku || '-'}</td>
                  <td style={{ fontSize: 11 }}>{r.dispLoc || '-'}</td>
                  <td style={{ ...rt, fontWeight: 600 }}>{dash(r.poQty)}</td>
                  <td style={{ ...rt, color: '#1B6B3A' }}>{dash(r.disp)}</td>
                  <td style={{ ...rt, fontWeight: 700, color: r.bal > 0 ? '#C0392B' : '#1B6B3A' }}>{dash(r.bal)}</td>
                  <td style={{ textAlign: 'center', fontSize: 11 }}>
                    {nr ? <span style={{ color: '#C0392B', fontWeight: 700 }}>{r.prodStatus}</span> : (r.stage || '-')}
                  </td>
                  <td style={{ color: 'var(--i2)', fontSize: 11 }}>{r.substrate || '-'}</td>
                  <td style={rt}>{r.gsm || '-'}</td>
                  <td style={rt}>{r.pouchW || '-'}</td>
                  <td style={rt}>{r.pouchH || '-'}</td>
                  <td style={{ ...rt, fontWeight: 600 }} title={r.totalKg ? '' : 'No pouch weight in JSS'}>{dash(r.totalKg)}</td>
                  <td style={{ ...rt, fontWeight: 600 }} title={r.totalMt ? '' : 'No pouch width in JSS'}>{dash(r.totalMt)}</td>
                  <td>
                    <input type="date" value={e.printDate ?? r.printDate} style={dateStyle}
                      onChange={(ev) => setEdit(r.so, { printDate: ev.target.value })} />
                  </td>
                  <td>
                    <input type="number" min="0" placeholder="Kg" value={e.printedKg ?? (r.printedKg || '')} style={rt}
                      onChange={(ev) => setEdit(r.so, { printedKg: ev.target.value })} />
                  </td>
                  <td style={{ ...rt, fontWeight: 600, color: 'var(--i2)' }} title="Auto = Printed Kg × (Total Mt ÷ Total Kg)">{dash(printedMt)}</td>
                  <td style={{ ...rt, fontWeight: 700, color: '#a3510a' }}>{dash(balKg)}</td>
                  <td style={{ ...rt, fontWeight: 700, color: '#a3510a' }}>{dash(balMt)}</td>
                  <td>
                    <input value={e.comment ?? r.comment} placeholder="for the OAB" aria-label={`Plant comments for ${r.so}`} style={{ width: '100%', minWidth: 180 }}
                      onChange={(ev) => setEdit(r.so, { comment: ev.target.value })} />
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

// §10: "Dashboard and Daily board are the only items which are missing in the PM
// login, which is present in the PPC login. Include the PPC login dashboard in the
// PM login and also include the daily board in the PM login. Let us change the label
// name for the daily board to 'Today's Plan'."
const PM_TABS = [
  { k: 'dash', label: '📊 Dashboard' },
  { k: 'print', label: '🖨 Production Tracker' },
  { k: 'today', label: '📋 Today\u2019s Plan' },
  { k: 'csa', label: '🔬 CSA — plant comments' },
  { k: 'material', label: '🧱 Raw Material' },
  { k: 'onhand', label: '📦 Raw Material on Hand' },
  // 29.09 §Purchase: "The purchase orders that are created here shall be seen in the
  // stores login and in the PM login under appropriate tabs." The plant plans against
  // material that is on its way, not only what is already in the racks.
  { k: 'pos', label: '🧾 Purchase Orders' },
];

function PmTabs({ tab, setTab }) {
  return (
    <div className="step-bar" style={{ flexWrap: 'wrap' }}>
      {PM_TABS.map((t) => (
        <div key={t.k} className={'step-tab' + (tab === t.k ? ' on' : '')} style={{ cursor: 'pointer' }} onClick={() => setTab(t.k)}>{t.label}</div>
      ))}
    </div>
  );
}
