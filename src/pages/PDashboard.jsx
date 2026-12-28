import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useData } from '../data.jsx';
import { useAuth } from '../auth.jsx';
import { masterApi, purchaseApi } from '../api.js';
import { UOM_DEFAULTS } from '../lib/dropdowns.js';
import { ITEM_IDENTITY, identityByCode, applyIdentity, fillGaps, identityConflicts } from '../lib/itemIdentity.js';
import { parseWidthMm, widthFromName, itemWidthMm } from '../lib/itemWidth.js';
import { num, parsePaymentDays } from '../lib/calc.js';
import { dash, today, fmtDate, rupees, inr } from '../lib/format.js';
import { exportAOA, readSheet } from '../lib/xlsx.js';
import { buildScrapChart, scrapChartTitle, bestByItem, CHART_BOX } from '../lib/scrapChart.js';
import { readAttachments, viewAttachment } from '../lib/attach.js';
import PurchaseOrderModal from '../components/PurchaseOrderDoc.jsx';
import PoLineFilters, { useItemMaster } from '../components/PoLineFilters.jsx';
import { EMPTY_PO_FILTERS, filterPoLines, flattenPoLines, groupByPo, isOpenPo, poLineContext, poLineOptions, poStatus } from '../lib/poLines.js';
import { OnHand } from './Stores.jsx';
import { jssOfItem, producedItems } from '../lib/productionItems.js';
import { linkedByHand, setLink, specialtiesFor, usedUnder } from '../lib/specialtyLinks.js';
import { allSpecialtiesOf, allSubGroupsOf, materialTypesOf, subGroupIndex, subGroupsIn, taxonomyOf } from '../lib/materialTaxonomy.js';

// Native port of the legacy Purchase Admin ("P Dashboard") — a tabbed admin page
// over module 6 (purchase) and module 8 (scrap). Ported from index.html:
// switchPADashTab / purchRenderPOHistory / renderASLEdit+saveASLEdits /
// renderItemMaster+saveItemMasterEdits / purchRenderPriceHistory /
// purchRenderPayments / renderScrapAdmin+scrapAdminSaveBuyers.
//
// No shared lib/component is modified; every purchase-specific helper the legacy
// kept globally is re-implemented locally below. Reads are defensive: the real
// backend blob uses { asl, pos, priceHistory, counter, itemsExtra } but
// emptyModules() seeds { asl, po, grn, pay } — so posOf() accepts either key and
// saves spread the existing module so unknown keys survive.

const clone = (o) => JSON.parse(JSON.stringify(o || {}));
const arr = (v) => (Array.isArray(v) ? v : []);
const posOf = (p) => (Array.isArray(p.pos) ? p.pos : arr(p.po));
const supName = (s) => s || '(no supplier)';

const rt = { textAlign: 'right' };
const emptyTd = { textAlign: 'center', padding: 18, color: 'var(--i3)' };

/* ── local ports of legacy purchase helpers ── */
function delayDays(po) {
  // Closed: closedDate − expectedDelivery; else today − expectedDelivery. (purchDelayDays 6235)
  if (!po || !po.expectedDelivery) return 0;
  const end = po.status === 'Closed' ? (po.closedDate || today()) : today();
  const exp = new Date(po.expectedDelivery + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  return Math.round((e - exp) / 86400000);
}
// 30.09 §S7: closed or cancelled — anything no longer expected. (purchIsClosed 6249)
function isClosed(po) { return !isOpenPo(po); }
function recvTotals(po) { // (purchReceivedTotals 6242)
  let ordered = 0, received = 0;
  (po.items || []).forEach((i) => { ordered += num(i.qty); received += num(i.receivedQty); });
  return { ordered, received };
}
function statusOf(po) { return poStatus(po); }   // Open / Partial / Closed / Cancelled (lib/poLines)
function tagClass(status, overdue) {
  if (status === 'Cancelled') return 'tr';
  if (status === 'Closed') return 'tg';
  if (overdue) return 'tr';
  if (status === 'Partial') return 'tb';
  return 'ty';
}
/**
 * 29.09 §Super Admin: "the payment terms should be a dropdown selection with the
 * following options: Advance, 15 days, 30 days, 45 days, 60 days, no limit."
 * Free text produced "30 Days", "30days" and "Net 30" for the same term and the due
 * date could not be worked out from any of them.
 */
const PAYMENT_TERMS = ['Advance', '15 days', '30 days', '45 days', '60 days', 'No limit'];

/** ¶18: "no limit" means there is no due date — a PO shows nothing, not the words. */
const NO_LIMIT = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ') === 'no limit';

function paymentTermsText(po, asl) { // (purchPaymentTermsText 7116)
  const row = (asl || []).find((r) => r.company === po.supplier && r.paymentTerms);
  return row ? row.paymentTerms : '';
}
function addDaysISO(baseISO, days) {
  const d = new Date((baseISO || today()) + 'T00:00:00');
  d.setDate(d.getDate() + days);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function dueDate(po, asl) { // (purchDueDate 7121) — counts from actual receipt, else PO date
  // ¶18: a supplier on "no limit" has no due date at all, so nothing is ever overdue.
  if (NO_LIMIT(paymentTermsText(po, asl))) return '';
  const days = parsePaymentDays(paymentTermsText(po, asl));
  return addDaysISO(po.actualReceiptDate || po.poDate || today(), days);
}
function dueInDays(po, asl) { // (purchDueInDays 7129) — negative = overdue
  const due = dueDate(po, asl);
  if (!due) return '';
  const d = new Date(due + 'T00:00:00');
  const t = new Date(today() + 'T00:00:00');
  return Math.round((d - t) / 86400000);
}
function nextItemCode(asl, extra) { // (imNextCode 6358) — max trailing number + 1, keeping prefix/width
  let maxN = 0, prefix = 'ITM-', width = 3, saw = false;
  [...arr(asl), ...arr(extra)].forEach((r) => {
    const m = String(r.itemCode || '').match(/^(.*?)(\d+)\s*$/);
    if (!m) return;
    const n = parseInt(m[2], 10);
    if (!saw || n >= maxN) { prefix = m[1] || prefix; width = Math.max(width, m[2].length); }
    if (n > maxN) maxN = n;
    saw = true;
  });
  return prefix + String(maxN + 1).padStart(width, '0');
}

function Stat({ label, value, color }) {
  return (
    <div className="stat">
      <div className="sl">{label}</div>
      <div className="sv" style={color ? { color } : undefined}>{value}</div>
    </div>
  );
}

// Tiny inline SVG sparkline of rates in chronological order (rising price = red).
function Spark({ recs }) {
  const pts = recs.slice()
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .map((r) => num(r.rate));
  if (pts.length < 2) return <span style={{ color: 'var(--i3)', fontSize: 10 }}>—</span>;
  const W = 96, H = 24, pad = 2;
  const min = Math.min(...pts), max = Math.max(...pts), span = (max - min) || 1;
  const step = (W - 2 * pad) / (pts.length - 1);
  const d = pts.map((v, i) =>
    `${i === 0 ? 'M' : 'L'}${(pad + i * step).toFixed(1)} ${(H - pad - ((v - min) / span) * (H - 2 * pad)).toFixed(1)}`
  ).join(' ');
  const up = pts[pts.length - 1] >= pts[0];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      <path d={d} fill="none" stroke={up ? '#c0392b' : '#1a7a3a'} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const TABS = [
  { k: 'po', label: '📦 PO Tracking' },
  { k: 'asl', label: '🏭 Approved Suppliers' },
  { k: 'im', label: '🗂 Item Master' },
  // 30.09 §Super Admin (RED): "display the stock … next to the Item Master" — its
  // own tab beside Item Master, not a fourth card at the foot of that page.
  { k: 'stock', label: '📦 Stock on Hand' },
  { k: 'price', label: '📈 Price Trends' },
  { k: 'pay', label: '💳 Payments' },
  { k: 'scrap', label: '♻️ Scrap Details' },
];

/** Purchase Admin — P Dashboard. Native port of the legacy purchadmin tab. */
export default function PDashboard() {
  const [tab, setTabRaw] = useState('po');
  // 19.12: suppliers added on the ASL tab "vanished" after a visit to the Item Master —
  // leaving the tab threw away whatever had not been saved, without a word.
  const aslDirty = useRef(false);
  const setTab = (k) => {
    if (k === tab) return;
    if (tab === 'asl' && aslDirty.current
      && !window.confirm('The Approved Supplier List has changes that are not saved yet.\n\nLeave this tab and lose them? (Cancel, then click “💾 Save ASL” to keep them.)')) return;
    aslDirty.current = false;
    setTabRaw(k);
  };
  return (
    <div id="app">
      <div className="pg-ttl">📦 P Dashboard</div>
      <div className="pg-sub">Every purchase order raised by the Purchase login, and the stage each one is at</div>
      <div className="step-bar" style={{ flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <div key={t.k} className={'step-tab' + (tab === t.k ? ' on' : '')} style={{ cursor: 'pointer' }} onClick={() => setTab(t.k)}>{t.label}</div>
        ))}
      </div>
      {tab === 'po' && <POTracking />}
      {tab === 'asl' && <ASLEditor onDirty={(d) => { aslDirty.current = d; }} />}
      {tab === 'im' && <ItemMaster />}
      {tab === 'stock' && <StockOnHandTab />}
      {tab === 'price' && <PriceTrends />}
      {tab === 'pay' && <Payments />}
      {tab === 'scrap' && <ScrapAdmin />}
    </div>
  );
}

/* ─────────────────────────── Stock on Hand (read-only) ─────────────────────────── */
// Some More Issues 24.09 ¶2 / 30.09 §Super Admin: "display the stock that is
// available on the PDashboard page, the same display that is there in the stores
// login Raw Material on Hand page, next to the Item Master." It IS that board — the
// stores desk's own — read here as it stands (it says so itself; MSL and
// dispositions stay with Stores, and the Super Admin edits them from /stores). Its
// errors land in a message bar of this tab; `flash` is built once so the board's
// loader never sees a new one.
function StockOnHandTab() {
  const [msg, setMsg] = useState(null);
  const { role } = useAuth() || {};
  const { mods, save } = useData();
  const flash = useMemo(() => (t, text) => {
    setMsg({ t, text });
    if (t === 'g') setTimeout(() => setMsg(null), 6000);
  }, []);
  // 10.12: "as a super admin I should be able to delete them." The code leaves the Item
  // Master (and its supplier mappings) exactly as the Item Master's own delete does —
  // otherwise the item catch-up would bring it straight back to life.
  const purchaseRef = React.useRef(mods.purchase);
  purchaseRef.current = mods.purchase;
  const removeFromMaster = React.useCallback(async (code) => {
    const purchase = purchaseRef.current || {};
    const key = String(code || '').trim().toLowerCase();
    const extra = arr(purchase.itemsExtra);
    const nextExtra = extra.filter((r) => String(r.itemCode || '').trim().toLowerCase() !== key);
    const { rows: nextAsl, removed } = removeItemFromAsl(arr(purchase.asl), code);
    if (nextExtra.length === extra.length && !removed) return;   // not in the Item Master (imported directly)
    await save('purchase', { ...purchase, itemsExtra: nextExtra, asl: nextAsl });
  }, [save]);
  const manage = role === 'superadmin';
  return (
    <>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
      <OnHand readOnly manage={manage} removeFromMaster={manage ? removeFromMaster : undefined} flash={flash} />
    </>
  );
}

/* ─────────────────────────── 1 · PO Tracking (read-only) ─────────────────────────── */
// Human stage label for a PO — status is Open / Partial / Closed / Cancelled, with an overdue flag. (purchStage 12323)
function stageLabel(po) {
  const st = poStatus(po);
  if (st === 'Cancelled') return '✕ Cancelled';
  const overdue = isOpenPo(po) && !!po.expectedDelivery && delayDays(po) > 0;
  if (st === 'Closed') return '✓ Closed';
  if (st === 'Partial') return overdue ? '◐ Partial (Overdue)' : '◐ Partially Received';
  return overdue ? '⚠ Overdue' : '⏳ Open';
}

function POTracking() {
  const { mods, reloadModule } = useData();
  const purchase = mods.purchase || {};
  const asl = arr(purchase.asl);
  const pos = posOf(purchase);
  const [sup, setSup] = useState('');
  // 30.09 §S7c: the status filter (Cancelled included) and Material type / Speciality /
  // Item description — the same bar every purchase-order page carries.
  const [f, setF] = useState(EMPTY_PO_FILTERS);
  const [docPo, setDocPo] = useState(null);   // PO previewed as a printable document
  // 29.09 §Purchase: "There should be a provision in the PAdmin where the PAdmin
  // should be able to cancel the purchase orders that the purchase login has created."
  const { role } = useAuth() || {};
  const canCancel = role === 'padmin' || role === 'superadmin';
  const [busyPo, setBusyPo] = useState('');
  const [poMsg, setPoMsg] = useState(null);
  const master = useItemMaster();
  const ctx = useMemo(
    () => poLineContext({ master, asl: purchase.asl, itemsExtra: purchase.itemsExtra }),
    [master, purchase.asl, purchase.itemsExtra],
  );

  async function cancelPo(po) {
    const reason = window.prompt(`Cancel purchase order ${po.poNum}?

`
      + 'It keeps its number and history but leaves the open list, the stores’ expected receipts and payables. '
      + 'Say why:', '');
    if (reason === null) return;
    setBusyPo(po.poNum);
    setPoMsg(null);
    try {
      await purchaseApi.cancelPO(po.poNum, reason);
      await reloadModule('purchase');
      setPoMsg({ t: 'g', text: `✓ ${po.poNum} cancelled.` });
    } catch (e) {
      setPoMsg({ t: 'r', text: e.message || String(e) });
    } finally { setBusyPo(''); }
  }

  const suppliers = useMemo(() => [...new Set(pos.map((p) => p.supplier).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [pos]);

  const summary = useMemo(() => {
    const s = { total: pos.length, open: 0, partial: 0, closed: 0, cancelled: 0, overdue: 0 };
    pos.forEach((p) => {
      const st = poStatus(p);
      if (st === 'Open') s.open++; else if (st === 'Partial') s.partial++; else if (st === 'Closed') s.closed++; else if (st === 'Cancelled') s.cancelled++;
      if (isOpenPo(p) && p.expectedDelivery && delayDays(p) > 0) s.overdue++;
    });
    return s;
  }, [pos]);

  // One row per PO line, newest PO first; the supplier picker narrows before the rest.
  const allLines = useMemo(() => {
    const sorted = pos.slice().sort((a, b) => String(b.poDate || '').localeCompare(String(a.poDate || '')));
    return flattenPoLines(sorted, ctx, { includeEmpty: true });
  }, [pos, ctx]);
  const supLines = useMemo(() => (sup ? allLines.filter((r) => r.po.supplier === sup) : allLines), [allLines, sup]);
  const options = useMemo(() => poLineOptions(supLines, f), [supLines, f]);
  const lines = useMemo(() => filterPoLines(supLines, f), [supLines, f]);
  const groups = useMemo(() => groupByPo(lines), [lines]);

  function exportXlsx() {
    const header = ['PO Number', 'Supplier', 'PO Date', 'Status', 'Item Code', 'Item Description', 'Material Type', 'Speciality',
      'Rate', 'Amount', 'Ordered Qty', 'Received Qty', 'PO Total Amount', 'Expected Delivery', 'Actual Receipt', 'GRN Ref', 'Delay Days'];
    const body = lines.map((r) => {
      const po = r.po;
      const st = r.status;
      const overdue = isOpenPo(po) && po.expectedDelivery && delayDays(po) > 0;
      return [po.poNum || '', supName(po.supplier), po.poDate || '', overdue ? st + ' (Overdue)' : st,
        r.id.code, r.empty ? '' : (r.id.description || r.line.item || ''), r.id.materialType, r.id.specialty,
        r.empty ? '' : num(r.line.rate), r.empty ? '' : num(r.line.amount), r.empty ? '' : num(r.line.qty), r.empty ? '' : num(r.line.receivedQty),
        num(po.totalAmount), po.expectedDelivery || '', po.actualReceiptDate || '', po.grnRef || '',
        po.expectedDelivery && st !== 'Cancelled' ? delayDays(po) : ''];
    });
    exportAOA([header, ...body], 'PO_Tracking_' + today());
  }

  const cols = canCancel ? 18 : 17;
  return (
    <>
      <div className="stats">
        <Stat label="Total POs" value={summary.total} />
        <Stat label="⏳ Open" value={summary.open} color="#856404" />
        <Stat label="◐ Partial" value={summary.partial} color="var(--blu)" />
        <Stat label="✓ Closed" value={summary.closed} color="var(--g)" />
        <Stat label="✕ Cancelled" value={summary.cancelled} color="#C0392B" />
        <Stat label="⚠ Overdue" value={summary.overdue} color="var(--red)" />
      </div>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>📦 All Purchase Orders — Stage &amp; Status <span className="tag tgr">{groups.length}</span></div>
          <select value={sup} onChange={(e) => setSup(e.target.value)} aria-label="PO supplier filter">
            <option value="">All Suppliers</option>
            {suppliers.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={exportXlsx} disabled={!lines.length}>⬇ Export Excel</button>
        </div>
        <PoLineFilters value={f} onChange={(patch) => setF((prev) => ({ ...prev, ...patch }))} options={options}
          searchPlaceholder="Search PO / supplier / item…" />
        {poMsg && <div className={'al al-' + poMsg.t}>{poMsg.text}</div>}
        <div className="pg-sub" style={{ marginTop: 0 }}>One row per item line — each item shows its own ordered vs received quantity.</div>
        <div className="tw sy">
          <table>
            <thead><tr>
              <th>PO #</th><th>Date</th><th>Supplier</th><th>Item Code</th><th style={{ minWidth: 160 }}>Item Description</th>
              <th>Material Type</th><th>Speciality</th>
              <th style={rt}>Rate</th><th style={rt}>Amount</th><th style={rt}>PO Qty</th><th style={rt}>Qty Recd</th>
              <th>Expected</th><th>Actual Receipt</th><th>GRN Ref</th><th>Stage</th><th style={rt}>Delay</th><th style={{ textAlign: 'center' }}>PDF</th>
              {canCancel && <th style={{ textAlign: 'center' }}>Cancel</th>}
            </tr></thead>
            <tbody>
              {groups.length === 0 ? <tr><td colSpan={cols} style={emptyTd}>No purchase orders found</td></tr> : groups.map(({ po, status: st, rows }, pi) => {
                const cancelled = st === 'Cancelled';
                const overdue = isOpenPo(po) && !!po.expectedDelivery && delayDays(po) > 0;
                const dd = po.expectedDelivery && !cancelled ? delayDays(po) : null;
                return rows.map((r, ii) => {
                  const it = r.line;
                  const first = ii === 0;
                  const oq = num(it.qty), rq = num(it.receivedQty);
                  const rColor = oq > 0 && rq >= oq ? 'var(--g)' : (rq > 0 ? 'var(--blu)' : 'var(--i3)');
                  const muted = { color: 'var(--i3)' };
                  return (
                    <tr key={(po.poNum || pi) + '-' + r.key} style={first ? { borderTop: '2px solid var(--bd)' } : undefined}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)' }}>{first ? (po.poNum || '-') : <span style={muted}>↳</span>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{first ? (po.poDate ? fmtDate(po.poDate) : '-') : ''}</td>
                      <td style={{ fontSize: 11 }}>{first ? supName(po.supplier) : ''}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{r.id.code || (r.empty ? '' : '—')}</td>
                      <td>{r.id.description || it.item}{it.unit ? <span style={{ ...muted, fontSize: 10 }}> ({it.unit})</span> : null}</td>
                      <td style={{ fontSize: 11 }}>{r.id.materialType || (r.empty ? '' : '—')}</td>
                      <td style={{ fontSize: 11 }}>{r.id.specialty || (r.empty ? '' : '—')}</td>
                      <td style={{ ...rt, whiteSpace: 'nowrap' }}>{num(it.rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td style={{ ...rt, fontWeight: 700, whiteSpace: 'nowrap' }}>{num(it.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td style={rt}>{dash(oq)}</td>
                      <td style={{ ...rt, fontWeight: 700, color: rColor }}>{dash(rq)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{first ? (po.expectedDelivery ? fmtDate(po.expectedDelivery) : '-') : ''}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{first ? (po.actualReceiptDate ? fmtDate(po.actualReceiptDate) : '-') : ''}</td>
                      <td style={{ fontSize: 11 }}>{first ? (po.grnRef || '-') : ''}</td>
                      <td>{first ? <span className={'tag ' + tagClass(st, overdue)} title={cancelled ? po.cancelReason || '' : undefined}>{stageLabel(po)}</span> : ''}</td>
                      <td style={{ ...rt, fontWeight: 700, color: dd == null ? 'var(--i3)' : (dd > 0 ? 'var(--red)' : 'var(--g)') }}>{first ? (dd == null ? '-' : (dd > 0 ? '+' + dd : dd)) : ''}</td>
                      <td style={{ textAlign: 'center' }}>{first ? <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px' }} onClick={() => setDocPo(po)} title={`PO document for ${po.poNum}`}>🖨</button> : ''}</td>
                      {canCancel && (
                        <td style={{ textAlign: 'center' }}>
                          {first && (cancelled
                            ? <span className="tag tr" style={{ fontSize: 9 }} title={po.cancelReason || ''}>Cancelled</span>
                            : num(po.items && po.items.reduce((t, x) => t + num(x.receivedQty), 0)) > 0
                              ? <span style={{ fontSize: 10, color: 'var(--i3)' }} title="Goods already received — close it or raise a return">received</span>
                              : <button className="btn btn-s" disabled={busyPo === po.poNum}
                                  style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)', borderColor: '#F5A8A0' }}
                                  aria-label={`Cancel ${po.poNum}`} onClick={() => cancelPo(po)} title="Cancel this purchase order">✕</button>)}
                        </td>
                      )}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </div>
      {docPo && <PurchaseOrderModal po={docPo} asl={asl} onClose={() => setDocPo(null)} />}
    </>
  );
}

/* ─────────────────────────── 2 · Approved Suppliers (ASL, editable) ─────────────────────────── */
// Supplier-level (company) fields — shown once per supplier group and written to
// EVERY row of that group so the PO document can read them off any row. (ASL_SUP_FIELDS 11695)
const ASL_SUP_FIELDS = ['contact', 'phone', 'contact2', 'phone2', 'email', 'address', 'pincode', 'gstn', 'speciality', 'transportCharges', 'paymentTerms'];
// Details editor (per group) — company plus the supplier-level fields above.
const ASL_DETAIL_FIELDS = [
  { k: 'company', label: 'Company Name' }, { k: 'contact', label: 'Primary Contact' }, { k: 'phone', label: 'Primary Phone' },
  { k: 'contact2', label: 'Secondary Contact' }, { k: 'phone2', label: 'Secondary Phone' }, { k: 'email', label: 'Email' },
  { k: 'address', label: 'Address', span: 2 }, { k: 'pincode', label: 'Pincode' }, { k: 'gstn', label: 'GSTN' },
  { k: 'transportCharges', label: 'Transport Costs', select: ['Vendor', 'Bloomflex'] }, { k: 'paymentTerms', label: 'Payment Terms', select: PAYMENT_TERMS }, { k: 'speciality', label: 'Speciality' },
];
// Add-new-supplier form fields. (renderASLEdit new form 11838)
const ASL_NEW_FIELDS = [
  { k: 'company', label: 'Company Name *', span: 2 }, { k: 'contact', label: 'Primary Contact' }, { k: 'phone', label: 'Primary Phone' },
  { k: 'email', label: 'Primary Email' }, { k: 'contact2', label: 'Secondary Contact' }, { k: 'phone2', label: 'Secondary Phone' },
  { k: 'gstn', label: 'GSTN' }, { k: 'address', label: 'Address', span: 2 }, { k: 'pincode', label: 'Pincode' },
  { k: 'speciality', label: 'Speciality' }, { k: 'paymentTerms', label: 'Payment Terms', select: PAYMENT_TERMS }, { k: 'transportCharges', label: 'Transport Costs', select: ['Vendor', 'Bloomflex'] },
];
// Item-level fields — one row per material within a supplier group.
const ASL_ITEM_COLS = [
  { k: 'itemCode', label: 'Item Code', w: 90 }, { k: 'materialType', label: 'Material Type', w: 110 }, { k: 'subGroup', label: 'Sub-Group', w: 100 },
  // Some More Issues 24.09 ¶1: "in the approved suppliers list, the specialty is not
  // being displayed. It will be very helpful if it is displayed here." It is part of
  // the item's identity (set in the Item Master) — read-only here, like the rest.
  { k: 'specialty', label: 'Specialty', w: 110 },
  { k: 'microns', label: 'Microns', w: 70 }, { k: 'specificMaterial', label: 'Item Description', w: 180 }, { k: 'uom', label: 'UOM', w: 60 },
  { k: 'basicPrice', label: 'Basic Price', w: 90, numeric: true }, { k: 'moq', label: 'MOQ', w: 80 }, { k: 'leadTime', label: 'Lead Time', w: 90 },
];
const GKEY = (r) => r.company || '(unnamed supplier)';
// 28.12: one item is linked to one supplier ONCE. Case and stray spaces do not make
// a second item or a second supplier; a row without a code is not a link yet.
const aslLinkKey = (r) => {
  const code = String((r && r.itemCode) || '').trim().toLowerCase();
  return code ? JSON.stringify([GKEY(r).trim().toLowerCase(), code]) : '';
};
const aslLinkCounts = (rows) => {
  const n = new Map();
  rows.forEach((r) => { const k = aslLinkKey(r); if (k) n.set(k, (n.get(k) || 0) + 1); });
  return n;
};
// Item-level fields on an ASL row (identity + commercials). Blanking these — instead of
// dropping the row — is how a supplier survives losing its last item: the group, its
// details and its certifications all live on the rows themselves.
const ASL_ITEM_FIELDS = ['itemCode', 'materialType', 'subGroup', 'microns', 'specificMaterial', 'uom', 'basicPrice', 'moq', 'leadTime', 'specialty', 'department'];
const blankItemFields = (r) => { const n = { ...r }; ASL_ITEM_FIELDS.forEach((f) => { n[f] = ''; }); n.status = 'Active'; return n; };
/**
 * Take one item code off the approved-supplier rows, the same way the ASL editor's own
 * delete does: drop the row, unless it is that supplier's LAST item — then keep the row
 * item-less so the supplier, its contact details and its certifications survive.
 * Certifications live on the group's first row, so they are re-homed if that row goes.
 *
 * Used when the item is deleted from the Item Master: leaving the mapping behind would
 * keep the item alive downstream (the item catch-up reads the supplier rows too), which
 * is exactly the "I deleted it and it is still there" the business hit.
 */
function removeItemFromAsl(rows, itemCode) {
  const code = String(itemCode || '').trim().toLowerCase();
  if (!code) return { rows, removed: 0 };
  const GK = (r) => String((r && r.company) || '').trim().toLowerCase();
  let next = [];
  let removed = 0;
  const orphanedCerts = [];
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    if (String(r.itemCode || '').trim().toLowerCase() !== code) { next.push(r); return; }
    removed += 1;
    const hasSibling = rows.some((o) => o !== r && GK(o) === GK(r)
      && String(o.itemCode || '').trim().toLowerCase() !== code);
    if (!hasSibling) { next.push(blankItemFields(r)); return; }   // keep the supplier
    if (Array.isArray(r.certs) && r.certs.length) orphanedCerts.push([GK(r), r.certs]);
  });
  orphanedCerts.forEach(([company, certs]) => {
    const k = next.findIndex((r) => GK(r) === company);
    if (k >= 0) next = next.map((r, j) => (j === k ? { ...r, certs: [...certs, ...arr(r.certs)] } : r));
  });
  return { rows: next, removed };
}

const blankSupplier = () => ({ company: '', contact: '', phone: '', contact2: '', phone2: '', email: '', address: '', pincode: '', gstn: '', speciality: '', transportCharges: '', paymentTerms: '', materialType: '', subGroup: '', microns: '', specificMaterial: '', itemCode: '', uom: '', basicPrice: '', moq: '', leadTime: '', status: 'Active' });
const supLabel = { fontSize: 11.5, color: 'var(--i2)', fontWeight: 700, display: 'block', marginBottom: 2 };
const supInput = { width: '100%', fontSize: 13, height: 32 };

function ASLEditor({ onDirty } = {}) {
  const { mods, save } = useData();
  const purchase = mods.purchase || {};
  const [rows, setRowsRaw] = useState(() => clone(arr(purchase.asl)));
  // Every edit marks the list unsaved until it is persisted; the P Dashboard asks
  // before the tab is left, and the browser before the page is closed.
  const [dirty, setDirty] = useState(false);
  const setRows = useCallback((u) => { setRowsRaw(u); setDirty(true); }, []);
  useEffect(() => { if (onDirty) onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const [q, setQ] = useState('');
  const [statFil, setStatFil] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [collapsed, setCollapsed] = useState({});     // { company: true } when hidden
  const [detailsOpen, setDetailsOpen] = useState({}); // { company: true } when the details editor is shown
  const [newOpen, setNewOpen] = useState(false);
  const [newSup, setNewSup] = useState(blankSupplier);
  const [newCerts, setNewCerts] = useState([]);

  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 4000); };
  const migrate = (obj, from, to) => { if (from === to || !(from in obj)) return obj; const n = { ...obj }; n[to] = n[from]; delete n[from]; return n; };

  // Item-level edit (one row).
  const setItemCell = (idx, f, v) => setRows((rs) => rs.map((r, j) => (j === idx ? { ...r, [f]: v } : r)));
  // Supplier-level edit — applied to every row currently in the group.
  function setSupField(company, f, v) {
    setRows((rs) => rs.map((r) => (GKEY(r) === company ? { ...r, [f]: v } : r)));
    if (f === 'company') {
      const nk = v || '(unnamed supplier)';
      setCollapsed((c) => migrate(c, company, nk));
      setDetailsOpen((c) => migrate(c, company, nk));
    }
  }
  const toggleCollapse = (company) => setCollapsed((c) => ({ ...c, [company]: !c[company] }));
  const toggleDetails = (company) => { setDetailsOpen((c) => ({ ...c, [company]: !c[company] })); setCollapsed((c) => ({ ...c, [company]: false })); };

  const groups = useMemo(() => {
    const seen = []; const map = {};
    rows.forEach((r, i) => { const c = GKEY(r); if (!map[c]) { map[c] = []; seen.push(c); } map[c].push(i); });
    return seen.map((c) => ({ company: c, idxs: map[c] }));
  }, [rows]);

  // Type-to-search on Item Code: every known code (current ASL rows + the
  // catalogue-only itemsExtra), first occurrence per code defining the item's
  // identity — the same rule the Item Master tab uses. Typing a known code offers
  // it in a dropdown and, on a match, auto-fills the row's identity fields.
  const itemCatalog = useMemo(() => {
    const seen = new Map();
    const put = (r) => {
      const c = String(r.itemCode || '').trim();
      if (c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), r);
    };
    rows.forEach(put);
    arr(purchase.itemsExtra).forEach(put);
    return seen;
  }, [rows, purchase.itemsExtra]);

  // Identity travels with the code; commercials (price, MOQ, lead time, status)
  // stay per-supplier and are never auto-filled.
  const ASL_IDENTITY_AUTOFILL = ['materialType', 'subGroup', 'microns', 'specificMaterial', 'uom', 'specialty', 'department'];
  function setItemCode(idx, v) {
    const hit = itemCatalog.get(String(v).trim().toLowerCase());
    setRows((rs) => rs.map((r, j) => {
      if (j !== idx) return r;
      if (!hit) return { ...r, itemCode: v };
      const filled = { ...r, itemCode: hit.itemCode };   // canonical casing
      ASL_IDENTITY_AUTOFILL.forEach((f) => { filled[f] = hit[f] ?? ''; });
      return filled;
    }));
  }

  // 28.12: the same item twice under one supplier. Every such row is marked, but only
  // a duplicate that is NEW since the last save stops saving — one stored before this
  // rule must not lock the whole list; it stays marked until somebody removes it.
  const linkCounts = useMemo(() => aslLinkCounts(rows), [rows]);
  const isDuplicate = (r) => (linkCounts.get(aslLinkKey(r)) || 0) > 1;
  function refuseDuplicates() {
    const stored = aslLinkCounts(arr(purchase.asl));
    const bad = rows.find((r) => isDuplicate(r) && linkCounts.get(aslLinkKey(r)) > (stored.get(aslLinkKey(r)) || 0));
    if (!bad) return false;
    flash('r', `Not saved — item ${String(bad.itemCode).trim()} is already linked to ${GKEY(bad)}. Remove the duplicate line or change its item code.`);
    return true;
  }

  const rowMatches = (r) => {
    if (statFil && (r.status || 'Active') !== statFil) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return ['company', 'specificMaterial', 'itemCode', 'materialType', 'subGroup', 'contact', 'phone'].some((f) => String(r[f] || '').toLowerCase().includes(s));
  };
  const visGroups = groups.map((g) => ({ ...g, visIdxs: g.idxs.filter((i) => rowMatches(rows[i])) })).filter((g) => g.visIdxs.length > 0);

  function addItemToGroup(company) {
    setRows((rs) => {
      const at = rs.findIndex((r) => GKEY(r) === company);
      const first = (at >= 0 && rs[at]) || {};
      const row = blankSupplier();
      row.company = first.company || '';
      ASL_SUP_FIELDS.forEach((f) => { row[f] = first[f] || ''; });
      // The blank row goes on TOP of the supplier's list — entry happens at eye
      // level instead of below a long item table. Certifications are read off the
      // group's first row, so they move up with it.
      if (at < 0) return [...rs, row];
      if (Array.isArray(first.certs)) row.certs = first.certs;
      const { certs: _moved, ...rest } = first;
      return [...rs.slice(0, at), row, rest, ...rs.slice(at + 1)];
    });
  }
  function removeRow(idx) {
    if (!window.confirm('Delete this item from the Approved Supplier List?\n\nThe supplier (details & certifications) will be kept.')) return;
    setRows((rs) => {
      const gone = rs[idx];
      const company = GKEY(gone);
      const hasSibling = rs.some((r, j) => j !== idx && GKEY(r) === company);
      // Last item of the group → keep the supplier as an item-less row.
      if (!hasSibling) return rs.map((r, j) => (j === idx ? blankItemFields(r) : r));
      let next = rs.filter((_, j) => j !== idx);
      // Certifications live on the group's first row — re-home them if that row is the one deleted.
      if (Array.isArray(gone.certs) && gone.certs.length) {
        const k = next.findIndex((r) => GKEY(r) === company);
        next = next.map((r, j) => (j === k ? { ...r, certs: [...gone.certs, ...arr(r.certs)] } : r));
      }
      return next;
    });
  }

  // Delete a whole supplier group — every row, details and certifications included.
  function removeSupplier(company) {
    const n = rows.filter((r) => GKEY(r) === company).length;
    if (!window.confirm(`Delete supplier “${company}” from the Approved Supplier List?\n\nThis removes the supplier, its ${n} item row(s), details and certifications.\n\nNothing is persisted until you click “Save ASL”.`)) return;
    setRows((rs) => rs.filter((r) => GKEY(r) !== company));
    flash('g', `✓ ${company} removed. Click “Save ASL” to persist.`);
  }

  // Persist the given list (the whole ASL) — shared by "Save ASL" and "Save Supplier".
  async function persist(list) {
    const cleaned = list.map((r) => ({ ...r, basicPrice: r.basicPrice === '' || r.basicPrice == null ? '' : num(r.basicPrice) }));
    const identities = identityByCode(cleaned, { onlyFilled: true });
    const nextExtra = applyIdentity(arr(purchase.itemsExtra), identities);
    await save('purchase', { ...purchase, asl: cleaned, itemsExtra: nextExtra });
    setDirty(false);
  }

  async function saveAll() {
    if (refuseDuplicates()) return;
    setBusy(true);
    try {
      await persist(rows);
      flash('g', '✓ Approved Supplier List saved.');
    } catch (e) { flash('r', 'Save failed: ' + e.message); } finally { setBusy(false); }
  }

  // Legacy exportASLExcel (12303): S.No + full field set + certifications count.
  function exportXlsx() {
    if (!rows.length) { flash('r', 'No supplier data to export.'); return; }
    const header = ['S.No', 'Item Code', 'Status', 'Company Name', 'Primary Contact', 'Primary Phone', 'Secondary Contact', 'Secondary Phone', 'Material Type', 'Sub-Group', 'Microns', 'Item Description', 'UOM', 'Basic Price', 'MOQ', 'Lead Time', 'Transport Charges', 'Payment Terms', 'Email ID', 'Address', 'Pincode', 'GSTN', 'Speciality', 'Certifications Received'];
    const body = rows.map((r, i) => {
      const n = certsFor(GKEY(r)).length;
      return [i + 1, r.itemCode || '', r.status || 'Active', r.company || '', r.contact || '', r.phone || '', r.contact2 || '', r.phone2 || '',
        r.materialType || '', r.subGroup || '', r.microns || '', r.specificMaterial || '', r.uom || '', r.basicPrice ?? '', r.moq || '', r.leadTime || '',
        r.transportCharges || '', r.paymentTerms || '', r.email || '', r.address || '', r.pincode || '', r.gstn || '', r.speciality || '', n ? 'Yes (' + n + ')' : 'No'];
    });
    exportAOA([header, ...body], 'Bloomflex_Approved_Supplier_List_' + today());
  }

  // ── Add New Supplier ──
  async function saveNewSupplier() {
    const name = String(newSup.company || '').trim();
    if (!name) { flash('r', 'Company name is required.'); return; }
    if (groups.some((g) => g.company.toLowerCase() === name.toLowerCase())) { flash('r', `"${name}" already exists — add items to it instead.`); return; }
    if (refuseDuplicates()) return;
    const row = blankSupplier();
    row.company = name;
    ASL_SUP_FIELDS.forEach((f) => { row[f] = String(newSup[f] || '').trim(); });
    if (newCerts.length) row.certs = newCerts.slice();
    // 19.12: "Save Supplier" SAVES — it used to only put the supplier on screen and
    // wait for "Save ASL", so a supplier added and then left behind for the Item
    // Master was gone. The new group appears at the top.
    const next = [row, ...rows];
    setRows(next);
    setBusy(true);
    try {
      await persist(next);
      setNewOpen(false); setNewSup(blankSupplier()); setNewCerts([]);
      setCollapsed((c) => ({ ...c, [name]: false }));
      flash('g', `✓ ${name} saved to the Approved Supplier List. Add its items below and click “Save ASL”.`);
    } catch (e) {
      flash('r', `${name} could not be saved: ${e.message} — it is on screen; click “Save ASL” to try again.`);
    } finally { setBusy(false); }
  }
  async function pickNewCerts(fileList) {
    const { docs, errors } = await readAttachments(fileList);
    if (errors.length) flash('r', errors.join(' '));
    if (docs.length) setNewCerts((cs) => [...cs, ...docs]);
  }

  // ── Certifications (stored on the group's first row) ──
  const certsFor = (company) => { const r = rows.find((x) => GKEY(x) === company); return r && Array.isArray(r.certs) ? r.certs : []; };
  async function addCerts(company, fileList) {
    if (refuseDuplicates()) return;   // attaching saves the whole list
    const { docs, errors } = await readAttachments(fileList);
    if (errors.length) flash('r', errors.join(' '));
    if (!docs.length) return;
    const idx = rows.findIndex((r) => GKEY(r) === company);
    if (idx < 0) return;
    const next = rows.map((r, j) => (j === idx ? { ...r, certs: [...arr(r.certs), ...docs] } : r));
    setRows(next);
    try { await save('purchase', { ...purchase, asl: next }); setDirty(false); flash('g', `✓ ${docs.length} document(s) attached.`); }
    catch (e) { flash('r', 'Save failed: ' + e.message); }
  }
  async function deleteCert(company, ci) {
    if (refuseDuplicates()) return;
    const idx = rows.findIndex((r) => GKEY(r) === company);
    if (idx < 0) return;
    const cur = arr(rows[idx].certs);
    if (!window.confirm(`Remove "${cur[ci] ? cur[ci].name : 'this document'}"?`)) return;
    const next = rows.map((r, j) => (j === idx ? { ...r, certs: arr(r.certs).filter((_, k) => k !== ci) } : r));
    setRows(next);
    try { await save('purchase', { ...purchase, asl: next }); setDirty(false); flash('g', '✓ Document removed.'); }
    catch (e) { flash('r', 'Save failed: ' + e.message); }
  }

  // Issues 2.0: only the item CODE (picker) and the supplier commercials (price,
  // MOQ, lead time) are editable here. The item's identity — description,
  // material type, sub-group, microns, UOM — is owned by the Item Master tab.
  const ASL_EDITABLE = new Set(['itemCode', 'basicPrice', 'moq', 'leadTime']);
  const itemInp = (idx, c, r) => (
    c.k === 'itemCode' ? (
      // Dropdown of known codes; picking (or typing) an existing one pulls the
      // item's identity into the row automatically.
      <>
        <input type="text" list="asl-item-codes" value={r.itemCode ?? ''} placeholder="type to search…"
          aria-label={`Item code row ${idx + 1}`} aria-invalid={isDuplicate(r) || undefined}
          onChange={(e) => setItemCode(idx, e.target.value)}
          style={{ minWidth: c.w, ...(isDuplicate(r) ? { borderColor: 'var(--red)' } : null) }} />
        {isDuplicate(r) && <div role="alert" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--red)', marginTop: 2 }}>Already linked to this supplier</div>}
      </>
    ) : ASL_EDITABLE.has(c.k) ? (
      <input type={c.numeric ? 'number' : 'text'} step={c.numeric ? '0.01' : undefined} value={r[c.k] ?? ''}
        onChange={(e) => setItemCell(idx, c.k, e.target.value)} style={{ minWidth: c.w, ...(c.numeric ? rt : null) }} />
    ) : (
      <span title="Edit this in the Item Master tab" style={{ display: 'inline-block', minWidth: c.w, fontSize: 12, color: 'var(--i2)', padding: '4px 2px' }}>{r[c.k] || '—'}</span>
    )
  );

  return (
    <div className="card">
      <div className="fbar">
        <div className="ctitle" style={{ margin: 0 }}>🏭 Approved Supplier List <span className="tag tgr">{groups.length}</span></div>
        <input placeholder="Search company / material / contact…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={statFil} onChange={(e) => setStatFil(e.target.value)} aria-label="Status filter">
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
        <span style={{ flex: 1 }} />
        <button className="btn btn-s" onClick={() => setNewOpen((o) => !o)}>{newOpen ? '✕ Cancel' : '＋ Add Supplier'}</button>
        <button className="btn btn-s" onClick={exportXlsx} disabled={!rows.length}>⬇ Export Excel</button>
        {dirty && <span className="tag ty" role="status" aria-label="Unsaved changes">● Unsaved changes</span>}
        <button className="btn btn-g" onClick={saveAll} disabled={busy}>{busy ? 'Saving…' : '💾 Save ASL'}</button>
      </div>
      {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}

      {/* Shared options list for every Item Code input in the ASL. */}
      <datalist id="asl-item-codes">
        {[...itemCatalog.entries()].map(([key, it]) => (
          <option key={key} value={it.itemCode}>{[it.specificMaterial, it.materialType].filter(Boolean).join(' · ')}</option>
        ))}
      </datalist>

      {newOpen && (
        <div style={{ background: 'var(--bg)', border: '1.5px solid var(--bd)', borderRadius: 8, padding: '12px 14px', marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--g)', marginBottom: 10 }}>＋ Add New Supplier</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8 }}>
            {ASL_NEW_FIELDS.map((f) => (
              <div key={f.k} style={f.span ? { gridColumn: 'span ' + f.span } : undefined}>
                <label style={supLabel}>{f.label}</label>
                {f.select ? (
                  <select value={newSup[f.k] ?? ''} aria-label={f.label}
                    onChange={(e) => setNewSup((s) => ({ ...s, [f.k]: e.target.value }))} style={supInput}>
                    <option value="">— select —</option>
                    {newSup[f.k] && !f.select.includes(newSup[f.k]) && <option value={newSup[f.k]}>{newSup[f.k]}</option>}
                    {f.select.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                ) : (
                  <input value={newSup[f.k] ?? ''} aria-label={f.label} onChange={(e) => setNewSup((s) => ({ ...s, [f.k]: e.target.value }))} style={supInput} />
                )}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10 }}>
            <label style={supLabel}>📎 Certifications / Documents (images or PDFs)</label>
            <input type="file" accept="image/*,application/pdf" multiple onChange={(e) => { pickNewCerts(e.target.files); e.target.value = ''; }} style={{ fontSize: 11, marginTop: 3 }} />
            {newCerts.length > 0 && (
              <div style={{ marginTop: 4 }}>
                {newCerts.map((c, i) => (
                  <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'var(--wh)', border: '1px solid var(--bd)', borderRadius: 12, padding: '2px 8px', margin: '2px 4px 2px 0', fontSize: 10.5 }}>
                    {c.type === 'pdf' ? 'PDF' : 'IMG'} {c.name}
                    <button onClick={() => setNewCerts((cs) => cs.filter((_, j) => j !== i))} style={{ background: 'transparent', border: 'none', color: 'var(--red)', cursor: 'pointer', fontSize: 11, padding: 0 }}>✕</button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
            <button className="btn btn-g" onClick={saveNewSupplier} disabled={busy}>{busy ? 'Saving…' : '💾 Save Supplier'}</button>
          </div>
        </div>
      )}

      {visGroups.length === 0 ? (
        <div style={emptyTd}>{rows.length ? 'No suppliers match.' : 'No suppliers yet — use “＋ Add Supplier”.'}</div>
      ) : visGroups.map((g) => {
        const first = rows[g.idxs[0]];
        const open = q ? true : !collapsed[g.company];
        const showDetails = !!detailsOpen[g.company] && open;
        const certs = certsFor(g.company);
        const activeN = g.idxs.filter((i) => (rows[i].status || 'Active') === 'Active').length;
        const summary = [first.contact, first.phone, first.paymentTerms, first.transportCharges ? 'Transport: ' + first.transportCharges : ''].filter(Boolean).join(' · ');
        return (
          // 19.12: keyed by the group's first row, NOT its name — typing in Company Name
          // renamed the key on every letter, the box was rebuilt and the cursor fell out.
          <div key={`grp-${g.idxs[0]}`} style={{ background: 'var(--wh)', border: '1px solid var(--bd)', borderLeft: '3px solid var(--blu)', borderRadius: 6, marginBottom: 6, overflow: 'hidden' }}>
            <div onClick={() => toggleCollapse(g.company)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, padding: '7px 12px', background: 'var(--bg)' }}>
              <span style={{ fontSize: 10, color: 'var(--i3)' }}>{open ? '▼' : '▶'}</span>
              <span style={{ fontWeight: 700, fontSize: 12.5 }}>{g.company}</span>
              <span style={{ fontSize: 10.5, color: 'var(--i3)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</span>
              <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px' }} title="Edit supplier details" onClick={(e) => { e.stopPropagation(); toggleDetails(g.company); }}>✎ Details</button>
              <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)' }} title={`Delete supplier ${g.company}`} onClick={(e) => { e.stopPropagation(); removeSupplier(g.company); }}>🗑 Delete</button>
              {certs.length > 0 && <span className="tag tg" title="Certifications on file">📎 {certs.length}</span>}
              <span className="tag tgr">{g.idxs.length} item{g.idxs.length !== 1 ? 's' : ''}{activeN < g.idxs.length ? ' · ' + activeN + ' active' : ''}</span>
            </div>

            {showDetails && (
              <div style={{ padding: '9px 12px', background: 'var(--wh)', borderTop: '1px solid var(--bd)', borderBottom: '1px solid var(--bd)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                  {ASL_DETAIL_FIELDS.map((f) => (
                    <div key={f.k} style={f.span ? { gridColumn: 'span ' + f.span } : undefined}>
                      <label style={supLabel}>{f.label}</label>
                      {f.select ? (
                        <select value={first[f.k] ?? ''} aria-label={`${f.label} for ${g.company}`}
                          onChange={(e) => setSupField(g.company, f.k, e.target.value)} style={supInput}>
                          <option value="">— select —</option>
                          {first[f.k] && !f.select.includes(first[f.k]) && <option value={first[f.k]}>{first[f.k]}</option>}
                          {f.select.map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      ) : (
                        <input value={first[f.k] ?? ''} aria-label={`${f.label} for supplier ${g.idxs[0]}`} onChange={(e) => setSupField(g.company, f.k, e.target.value)} style={supInput} />
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--bd)' }}>
                  <label style={supLabel}>📎 Certifications / Documents</label>
                  <div style={{ margin: '4px 0 6px' }}>
                    {certs.length === 0 ? <span style={{ fontSize: 10.5, color: 'var(--i3)' }}>No certifications uploaded yet</span>
                      : certs.map((c, ci) => (
                        <span key={ci} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'var(--bg)', border: '1px solid var(--bd)', borderRadius: 12, padding: '2px 8px', margin: '2px 4px 2px 0', fontSize: 10.5 }}>
                          {c.type === 'pdf' ? 'PDF' : 'IMG'}
                          <button onClick={() => viewAttachment(c)} title={`View ${c.name}`} style={{ background: 'none', border: 'none', color: 'var(--blu)', cursor: 'pointer', padding: 0, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</button>
                          <button onClick={() => deleteCert(g.company, ci)} title={`Remove ${c.name}`} style={{ background: 'transparent', border: 'none', color: 'var(--red)', cursor: 'pointer', fontSize: 11, padding: 0 }}>&#10005;</button>
                        </span>
                      ))}
                  </div>
                  <label className="btn btn-s" style={{ cursor: 'pointer' }}>
                    + Add document
                    <input type="file" multiple accept="image/*,application/pdf" style={{ display: 'none' }} aria-label={`Add certification for ${g.company}`}
                      onChange={(e) => { addCerts(g.company, e.target.files); e.target.value = ''; }} />
                  </label>
                </div>
              </div>
            )}

            {/* 28.12: above the table — the new line lands on top, so the button is there too. */}
            {open && (
              <div style={{ padding: '7px 12px', borderTop: '1px solid var(--bd)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <button className="btn btn-s" onClick={() => addItemToGroup(g.company)}>＋ Add Item</button>
                <span className="pg-sub" style={{ margin: 0 }}>Type a known Item Code to pick it from the dropdown — the row fills itself. The item's identity is edited only in the Item Master tab.</span>
              </div>
            )}
            {open && (
              <div className="tw" style={{ overflowX: 'auto' }}>
                <table style={{ minWidth: 900 }}>
                  <thead><tr>
                    {ASL_ITEM_COLS.map((c) => <th key={c.k} style={{ minWidth: c.w, ...(c.numeric ? rt : null) }}>{c.label}</th>)}
                    <th style={{ minWidth: 80 }}>Status</th>
                    <th></th>
                  </tr></thead>
                  <tbody>
                    {g.visIdxs.map((idx) => {
                      const r = rows[idx];
                      return (
                        <tr key={idx} style={(r.status || 'Active') === 'Inactive' ? { opacity: 0.55 } : undefined}>
                          {ASL_ITEM_COLS.map((c) => <td key={c.k}>{itemInp(idx, c, r)}</td>)}
                          <td>
                            <select value={r.status || 'Active'} onChange={(e) => setItemCell(idx, 'status', e.target.value)}
                              style={{ color: (r.status || 'Active') === 'Active' ? 'var(--g)' : 'var(--red)', fontWeight: 700 }}>
                              <option value="Active">Active</option>
                              <option value="Inactive">Inactive</option>
                            </select>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)' }} onClick={() => removeRow(idx)} title="Delete item">✕</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      <div className="pg-sub" style={{ margin: '8px 0 0' }}>Supplier details (contact, phone, email, address, GSTN, transport, payment terms) print on the PO document. “Save ASL” persists the whole list.</div>
    </div>
  );
}

/* ─────────────────────────── 3 · Item Master ─────────────────────────── */
// Enhancements 2.0 §1 + §11: Specialty is a per-item field on THIS Padmin Item Master
// (positioned right after Sub Group), and Department is a dropdown at the END (after
// UOM) sourced from the production Department master. (Not a separate Super Admin tab.)
//
// Issues 3.1: the taxonomy fields (Material Type / Sub Group / Specialty / UOM) are
// PICKERS over the values already in the catalog, with "＋ Add new …" inside the
// dropdown — the same shape as Customers' Add-new-group / Add-new-customer. Typing
// them free-hand is what produced "PRINTING" vs "Printing" and FILM/AF BOPP drifting
// apart. `pick` names the option list; Description and Microns stay free text (they
// are the item's own name and a number), Department is already a master dropdown.
const IM_FIELDS = [
  { k: 'specificMaterial', label: 'Description' },
  { k: 'materialType', label: 'Material Type', pick: true },
  { k: 'subGroup', label: 'Sub Group', pick: true },
  { k: 'specialty', label: 'Specialty', pick: true },     // §11: after Sub Group
  { k: 'microns', label: 'Microns' },
  // Issues 4.1 — the width, as a NUMBER, fixed in millimetres. It was only ever
  // inside the description ("435 MM"), and text cannot be compared: nothing could
  // stop a 1200 mm roll being slit into 700 + 600. The job allocation and the
  // parent/child roll rule both read THIS field.
  { k: 'widthMm', label: 'Width (mm)', mm: true },
  { k: 'uom', label: 'UOM', pick: true },
  { k: 'department', label: 'Department', dept: true },   // §11: at the end, after UOM (dropdown)
];
/** The picker fields, in form order. */
const IM_PICKS = IM_FIELDS.filter((f) => f.pick).map((f) => f.k);
/** Sentinel the pickers use for "＋ Add new …" (same token CustomersAdmin uses). */
const NEW = '__new__';

// Header-key matcher for Excel import: case/space/punctuation-insensitive. (imImportExcel pick 12261)
function pickCol(o, names) {
  for (const k in o) {
    const kk = k.toLowerCase().replace(/[^a-z]/g, '');
    if (names.includes(kk)) return String(o[k]).trim();
  }
  return '';
}
// The identity of an item, wherever it is written. Shared with the ASL tab and the
// Excel import through lib/itemIdentity.js so all three agree on what "the item" is.
const IM_IDENT = ITEM_IDENTITY;

/**
 * 18.11 — "Give me a place where I'll be able to link the existing ones." Pick a
 * Material Type and Sub Group, tick the specialities that belong to it. A speciality
 * an item already carries under the pair is linked by that item (shown ticked and
 * locked — change the item to move it); new items link theirs automatically.
 */
function SpecialtyLinks({ rows, matTypes, subGroupsByMat, specialties, links, onSave }) {
  const [mt, setMt] = useState('');
  const [sg, setSg] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const sgs = mt ? subGroupsIn(subGroupsByMat, mt) : [];
  const used = mt && sg ? usedUnder(rows, mt, sg) : {};
  const byHand = mt && sg ? linkedByHand(links, mt, sg).map((v) => v.toLowerCase()) : [];
  async function toggle(sp, on) {
    setBusy(true); setNote(null);
    try { await onSave(setLink(links, mt, sg, sp, on)); setNote({ t: 'g', text: (on ? '✓ Linked ' : '✓ Unlinked ') + sp + ' — ' + mt + ' / ' + sg }); }
    catch (e) { setNote({ t: 'r', text: 'Could not save the link: ' + (e.message || e) }); }
    finally { setBusy(false); }
  }
  return (
    <div className="card" aria-label="Link specialities">
      <div className="ctitle">🔗 Link specialities to a material type and sub group</div>
      <div style={{ fontSize: 11, color: 'var(--i3)', marginBottom: 8 }}>
        The Speciality dropdown above shows only the specialities linked to the chosen Material Type and Sub Group.
        Saving an item links its speciality automatically; tick any other existing one here.
      </div>
      {note && <div className={'al al-' + note.t}>{note.text}</div>}
      <div className="fbar" style={{ flexWrap: 'wrap' }}>
        <select value={mt} aria-label="Link material type" onChange={(e) => { setMt(e.target.value); setSg(''); setNote(null); }}>
          <option value="">— material type —</option>
          {matTypes.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select value={sg} aria-label="Link sub group" disabled={!mt} onChange={(e) => { setSg(e.target.value); setNote(null); }}>
          <option value="">— sub group —</option>
          {sgs.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </div>
      {mt && sg ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: 8 }}>
          {specialties.length === 0 && <span style={{ fontSize: 12, color: 'var(--i3)' }}>No specialities in the catalogue yet.</span>}
          {specialties.map((sp) => {
            const n = used[sp] || 0;
            const on = n > 0 || byHand.includes(sp.toLowerCase());
            return (
              <label key={sp} className="cb" style={{ fontSize: 12 }} title={n ? `Carried by ${n} item(s) under ${sg}` : undefined}>
                <input type="checkbox" checked={on} disabled={busy || n > 0} aria-label={`Link ${sp}`}
                  onChange={(e) => toggle(sp, e.target.checked)} />
                {' '}{sp}{n ? <span style={{ color: 'var(--i3)' }}> · {n} item{n === 1 ? '' : 's'}</span> : null}
              </label>
            );
          })}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--i3)', marginTop: 6 }}>Pick a material type and a sub group to see its specialities.</div>
      )}
    </div>
  );
}

function ItemMaster() {
  const { mods, save } = useData();
  const purchase = mods.purchase || {};
  const asl = arr(purchase.asl);
  // The blob keeps an item's identity TWICE — here in `itemsExtra`, and again on every
  // approved-supplier row carrying the code — and nothing reconciled the two except a
  // save. So one code could sit in the two lists below describing two different things
  // (reported 2026-09-09: BLM309 read "320 MM" with no specialty here while the supplier
  // list said "320 MM X 35 MIC / ANTIFOG"), with nothing on screen to say which was right
  // — and the wrong one is what the sync pushed to Stores, the BOM and MIS.
  //
  // A GAP is not a disagreement: a field left blank here that the supplier row fills is
  // simply missing, so it is filled in on load. Real disagreements — both sides filled,
  // and different — are shown rather than guessed at (see `conflicts` below).
  const [extra, setExtra] = useState(() => fillGaps(clone(arr(purchase.itemsExtra)),
    identityByCode(arr(purchase.asl), { onlyFilled: true })));
  const [q, setQ] = useState('');
  const [matF, setMatF] = useState('');
  const [subF, setSubF] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 4000); };

  // Department master (Enhancements 2.0 §5/§11) — the item's Department dropdown lists
  // the production departments configured in Master Data. Best-effort: if the master is
  // empty/unreachable, the field falls back to a free-text entry so items still save.
  const [depts, setDepts] = useState([]);
  useEffect(() => {
    let live = true;
    masterApi.listDepartments().then((d) => { if (live) setDepts((d || []).filter((x) => x.active !== false)); }).catch(() => {});
    return () => { live = false; };
  }, []);

  // Departments come in AUTOMATICALLY: the normalized item master already tags
  // items to departments (used by planning/BOM), so rows whose department is
  // blank pick it up from there by item code. Saving persists the auto-filled
  // values into the blob; manual choices are never overwritten.
  const [masterDept, setMasterDept] = useState({});
  // Items made in production (A31048/PRINTING, A31048/FG …): listed below, never saved into the purchase list.
  const [made, setMade] = useState([]);
  useEffect(() => {
    let live = true;
    masterApi.listItems().then((items) => {
      if (!live || !Array.isArray(items)) return;
      const map = {};
      items.forEach((it) => { const c = String(it.code || '').trim(); if (c && it.departmentName) map[c] = it.departmentName; });
      setMasterDept(map);
      setMade(producedItems(items));
      setExtra((rs) => rs.map((r) => {
        if (String(r.department || '').trim()) return r;
        const d = map[String(r.itemCode || '').trim()];
        return d ? { ...r, department: d } : r;
      }));
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  /** What the approved-supplier rows say about each code — only the fields they carry. */
  const aslIdentity = useMemo(() => identityByCode(asl, { onlyFilled: true }), [asl]);
  /** Codes the two lists describe differently: { code: { field: supplierValue } }. */
  const conflicts = useMemo(() => identityConflicts(extra, aslIdentity), [extra, aslIdentity]);
  const conflictCount = Object.keys(conflicts).length;

  /**
   * Adopt the Approved Supplier List's wording — for one row, or for every row that
   * differs. Saving stamps it onto the supplier rows and re-syncs the normalized item
   * master in the same request, so Stores, the BOM and MIS stop showing the old text too.
   */
  async function adoptSupplierIdentity(only) {
    const next = extra.map((r, j) => (only != null && j !== only ? r : applyIdentity([r], aslIdentity)[0]));
    setBusy(true);
    try {
      await save('purchase', { ...purchase, itemsExtra: next });
      setExtra(next);
      flash('g', only == null
        ? '✓ ' + conflictCount + ' item(s) now read the same as the Approved Supplier List.'
        : '✓ Item ' + (extra[only]?.itemCode || '') + ' updated from the Approved Supplier List.');
    } catch (e) { flash('r', 'Save failed: ' + e.message); } finally { setBusy(false); }
  }

  // Distinct items owned by the ASL (identity managed there → read-only reference here). (imMasterList 6795)
  const aslItems = useMemo(() => {
    const seen = new Set(); const out = [];
    asl.forEach((r) => { const code = r.itemCode; if (!code || seen.has(code)) return; seen.add(code); out.push({ code, ref: r }); });
    return out;
  }, [asl]);
  const suppliersFor = (code) => [...new Set(asl.filter((r) => r.itemCode === code).map((r) => r.company).filter(Boolean))]; // (imSuppliersFor 6816)

  // Filter dropdown options: every material type / sub-group across the whole catalog. (imPopulateFilters)
  // 23.12: plus the material types / sub groups the Super Admin keeps under Dashboard →
  // Drop-down selections → Material Types, Sub Groups & Specialities (lib/materialTaxonomy.js).
  const tax = useMemo(() => taxonomyOf(purchase), [purchase]);
  const matTypes = useMemo(
    () => materialTypesOf([...aslItems.map((m) => m.ref), ...extra], tax),
    [aslItems, extra, tax],
  );
  const subGroups = useMemo(
    () => allSubGroupsOf([...aslItems.map((m) => m.ref), ...extra], tax),
    [aslItems, extra, tax],
  );

  // Issues 3.1 — the Add/Edit form's pickers.
  // Every row in the catalog (ASL-owned + catalogue-only) is the source of truth for
  // what already exists, so an item added with a brand-new value simply makes that
  // value available to the next one. No extra master list to keep in step.
  const allRows = useMemo(() => [...aslItems.map((m) => m.ref), ...extra], [aslItems, extra]);
  // Every speciality items carry, plus any the Super Admin linked to a pair (23.12).
  const specialties = useMemo(() => allSpecialtiesOf(allRows, purchase.specialtyLinks || {}), [allRows, purchase.specialtyLinks]);
  // Which sub-groups live under each material type (FILM → AF BOPP, …), so the
  // Sub Group picker narrows to the chosen material instead of listing the lot —
  // from the items AND the Super Admin's links (23.12). Keyed case-insensitively:
  // read it through subGroupsIn(), never .get().
  const subGroupsByMat = useMemo(() => subGroupIndex(allRows, tax), [allRows, tax]);

  // Issues 2.0: nothing is edited in the table directly. A TOP FORM (like the
  // Add-New-Supplier page) adds items; a radio picks a row to edit in that form.
  const blankItem = () => ({ itemCode: '', specificMaterial: '', materialType: '', subGroup: '', specialty: '', microns: '', widthMm: '', uom: '', department: '' });
  const [imForm, setImForm] = useState(blankItem);
  /**
   * Issues 2.6 — UOM comes from the units MASTER, not from whatever the item rows
   * happen to carry. Built from the rows, the picker offered KG, Kgs, NO'S, NO'S,
   * BOX, LTR, MTR and ROLL together, and no stock report could add them up. The
   * Super Admin keeps the list under Dashboard → Drop-down selections → UOM;
   * until anything is saved there the four standard units are offered.
   *
   * A unit already stamped on an item stays selectable even if it is off the list,
   * so opening an old row never silently changes its unit.
   */
  const [uomMaster, setUomMaster] = useState([]);
  useEffect(() => {
    let alive = true;
    masterApi.listUoms()
      .then((r) => { if (alive) setUomMaster(Array.isArray(r) ? r.map((u) => u.name).filter(Boolean) : []); })
      .catch(() => { /* master not provisioned yet — the defaults below carry it */ });
    return () => { alive = false; };
  }, []);
  const uoms = useMemo(() => {
    const master = uomMaster.length ? uomMaster : UOM_DEFAULTS;
    const inUse = String(imForm.uom || '').trim();
    const all = inUse && !master.some((u) => u.toLowerCase() === inUse.toLowerCase())
      ? [...master, inUse] : master;
    return [...new Set(all)];
  }, [uomMaster, imForm.uom]);
  const [imEditIdx, setImEditIdx] = useState(-1);
  // Issues 3.1: the text typed into a picker that is sitting on "＋ Add new …".
  const blankNew = () => ({ materialType: '', subGroup: '', specialty: '', uom: '' });
  const [imNew, setImNew] = useState(blankNew);
  const setImField = (k) => (e) => setImForm((f) => ({ ...f, [k]: e.target.value }));

  /**
   * Issues 4.1 — the width is its own numeric field now, but for the whole existing
   * catalogue it is still only inside the description ("435 MM"). So the box follows
   * the description while it agrees with it, and stops the moment the Purchase Admin
   * types a width of their own: a hand-typed number is never overwritten.
   */
  const derivedWidth = (r) => { const w = widthFromName(r && r.specificMaterial); return w == null ? '' : String(w); };
  function setImDescription(v) {
    setImForm((f) => {
      const typed = String(f.widthMm ?? '').trim();
      const following = typed === '' || typed === derivedWidth(f);
      const next = widthFromName(v);
      return { ...f, specificMaterial: v, widthMm: following && next != null ? String(next) : f.widthMm };
    });
  }
  /** Load a row into the form, filling a width the row never had from its description. */
  function startEditItem(i) {
    const r = { ...blankItem(), ...extra[i] };
    if (String(r.widthMm ?? '').trim() === '') r.widthMm = derivedWidth(r);
    setImForm(r); setImNew(blankNew()); setImEditIdx(i);
  }
  function cancelEditItem() { setImForm(blankItem()); setImNew(blankNew()); setImEditIdx(-1); }

  // Options behind each picker. Sub Group narrows to the chosen Material Type; with
  // none chosen (or a brand-new one being typed) it offers every sub-group there is.
  const formSubGroups = useMemo(() => {
    const mt = String(imForm.materialType || '').trim();
    if (!mt || mt === NEW) return subGroups;
    return subGroupsIn(subGroupsByMat, mt);
  }, [imForm.materialType, subGroups, subGroupsByMat]);
  // 18.11: the Speciality picker offers only what is linked to the chosen Material
  // Type + Sub Group — by an item already carrying it, or ticked below by hand.
  const specLinks = purchase.specialtyLinks || {};
  const formSpecialties = useMemo(() => specialtiesFor({
    rows: allRows, links: specLinks, all: specialties,
    materialType: imForm.materialType === NEW ? '' : imForm.materialType,
    subGroup: imForm.subGroup === NEW ? '' : imForm.subGroup,
  }), [allRows, specLinks, specialties, imForm.materialType, imForm.subGroup]);
  const pickOptions = (k) => (k === 'materialType' ? matTypes : k === 'subGroup' ? formSubGroups : k === 'specialty' ? formSpecialties.options : uoms);

  // Changing the Material Type drops a Sub Group that does not belong under the new
  // one — otherwise the row silently saves an impossible pair (FILM / Adhesives).
  function setImMaterialType(v) {
    setImForm((f) => {
      const mt = String(v || '').trim();
      const allowed = mt && mt !== NEW ? subGroupsIn(subGroupsByMat, mt).map((v) => v.toLowerCase()) : null;
      const keepSub = !allowed || !f.subGroup || f.subGroup === NEW || allowed.includes(String(f.subGroup).trim().toLowerCase());
      return { ...f, materialType: v, subGroup: keepSub ? f.subGroup : '' };
    });
  }

  async function submitItem() {
    const f = { ...imForm };
    // Issues 3.1: a picker parked on "＋ Add new …" stores the sentinel, not a value —
    // swap in what was typed beside it before anything else looks at the row.
    IM_PICKS.forEach((k) => { if (f[k] === NEW) f[k] = imNew[k]; });
    Object.keys(f).forEach((k) => { f[k] = String(f[k] ?? '').trim(); });
    if (!f.specificMaterial) { flash('r', 'Enter a Description for the item.'); return; }
    // "Add new" with nothing typed is a slip, not a deliberately blank field — saying so
    // beats silently writing an empty Material Type onto the item.
    const empty = IM_FIELDS.find((x) => x.pick && imForm[x.k] === NEW && !f[x.k]);
    if (empty) { flash('r', 'Enter the new ' + empty.label + ', or pick an existing one.'); return; }
    // Issues 4.1 — the width has to be a real measurement. Rolls under FILM are the ones
    // slit and re-joined against a parent width, so for those it is required; on
    // everything else it is optional but still has to be a number when it is given.
    if (f.widthMm !== '' && parseWidthMm(f.widthMm) === null) {
      flash('r', 'Width must be a number of millimetres, e.g. 1200.'); return;
    }
    if (f.widthMm === '' && /film/i.test(f.materialType || '')) {
      flash('r', 'Enter the Width in mm — film rolls are allocated and slit by width.'); return;
    }
    // The code is always system-assigned: next free number for a new item, the
    // row's own code (unchanged) when editing.
    f.itemCode = imEditIdx >= 0 ? String(extra[imEditIdx]?.itemCode || '').trim() || nextItemCode(asl, extra) : nextItemCode(asl, extra);
    const next = imEditIdx >= 0 ? extra.map((r, j) => (j === imEditIdx ? { ...r, ...f } : r)) : [f, ...extra];
    // The same code is also written on every approved-supplier row that carries it,
    // and those rows keep their own copy of the description, material, sub-group,
    // speciality, microns, UOM and department. Left alone they went stale the moment
    // the item was edited here, so the Approved Suppliers tab (and the supplier
    // mapping the Stores GRN narrows by) still described the old item. The Item
    // Master is the authority on what an item IS, so its identity is stamped across
    // them. Each supplier's own price, MOQ and lead time are untouched.
    const nextAsl = applyIdentity(asl, identityByCode([f]));
    const mapped = nextAsl.filter((r, j) => r !== asl[j]).length;
    setBusy(true);
    try {
      await save('purchase', { ...purchase, itemsExtra: next, asl: nextAsl });
      setExtra(next);
      flash('g', (imEditIdx >= 0 ? '✓ Item ' + f.itemCode + ' updated.' : '✓ Item ' + f.itemCode + ' added.')
        + (mapped ? ` Supplier mapping updated on ${mapped} row(s).` : ''));
      cancelEditItem();
    } catch (e) { flash('r', 'Save failed: ' + e.message); } finally { setBusy(false); }
  }

  async function delItem(i) {
    const code = extra[i]?.itemCode || '(no code)';
    // The code also lives on the approved-supplier rows, and the item catch-up reads
    // those too — so deleting only the Item Master copy left the item alive in the
    // Stores GRN picker and the BOM. It goes from both, and the suppliers themselves
    // (their details and certifications) stay exactly where they are.
    const { rows: nextAsl, removed } = removeItemFromAsl(asl, code);
    const suppliers = [...new Set(asl.filter((r) => String(r.itemCode || '').trim() === String(code).trim())
      .map((r) => r.company).filter(Boolean))];
    const warning = removed
      ? `\n\nIt is mapped to ${suppliers.length} approved supplier(s) — ${suppliers.join(', ')}.`
        + `\nThat mapping is removed too, otherwise the item stays receivable in Stores.`
        + `\nThe supplier(s) themselves are kept.`
      : '';
    if (!window.confirm('Delete item ' + code + ' from the Item Master?' + warning
      + '\n\nStock already received keeps its history and stays on the stock list until it runs out.'
      + '\nThis cannot be undone.')) return;
    const next = extra.filter((_, j) => j !== i);
    setBusy(true);
    try {
      await save('purchase', { ...purchase, itemsExtra: next, asl: nextAsl });
      setExtra(next);
      flash('g', '✓ Item ' + code + ' deleted.' + (removed ? ` Removed from ${removed} supplier mapping(s).` : ''));
      if (imEditIdx === i) cancelEditItem();
    } catch (e) { flash('r', 'Delete failed: ' + e.message); } finally { setBusy(false); }
  }

  async function saveAll() {
    setBusy(true);
    // Same reconciliation as a single save — every code in the master stamps its
    // identity onto the supplier rows that carry it.
    // onlyFilled: a field this list leaves blank must not ERASE what the supplier row
    // carries. (A deliberate single-item edit in the form above still writes blanks —
    // there the Purchase Admin cleared the box on purpose.)
    const nextAsl = applyIdentity(asl, identityByCode(extra, { onlyFilled: true }));
    try {
      await save('purchase', { ...purchase, itemsExtra: extra, asl: nextAsl });
      flash('g', '✓ Item Master saved.');
    } catch (e) { flash('r', 'Save failed: ' + e.message); } finally { setBusy(false); }
  }

  // Export the Item Master exactly as it stands today (one row per item code). (imExportExcel 12236)
  function exportXlsx() {
    const list = [...aslItems.map((m) => ({ code: m.code, ...m.ref })), ...extra];
    if (!list.length) { flash('r', 'Item Master is empty — nothing to export.'); return; }
    const header = ['Item Code', 'Material Type', 'Sub-Group', 'Specialty', 'Item Description', 'Microns', 'Width (mm)', 'UOM', 'Department', 'Supplied By'];
    const seen = new Set();
    const body = [];
    list.forEach((r) => {
      const code = r.itemCode || r.code;
      if (!code || seen.has(code)) return; seen.add(code);
      body.push([code, r.materialType || '', r.subGroup || '', r.specialty || '', r.specificMaterial || '', r.microns || '', itemWidthMm(r) ?? '', r.uom || '', r.department || '', suppliersFor(code).join(', ')]);
    });
    exportAOA([header, ...body], 'Bloomflex_Item_Master_' + today());
  }

  // Import an Item Master workbook. Matches on Item Code; asks before overwriting. (imImportExcel 12250)
  async function importXlsx(file) {
    if (!file) return;
    setBusy(true);
    try {
      const rowsIn = await readSheet(file);
      const parsed = rowsIn.map((o) => ({
        code: pickCol(o, ['itemcode', 'code']),
        specificMaterial: pickCol(o, ['itemdescription', 'description', 'specificmaterial']),
        materialType: pickCol(o, ['materialtype', 'material']),
        subGroup: pickCol(o, ['subgroup', 'group']),
        specialty: pickCol(o, ['specialty', 'speciality']),
        microns: pickCol(o, ['microns', 'micron']),
        // Issues 4.1: a Width column is honoured if the workbook has one; a sheet
        // without it falls back to the width the description states, so an import
        // never silently blanks the number the slitting rule reads.
        widthMm: pickCol(o, ['widthmm', 'width']),
        uom: pickCol(o, ['uom', 'unit']),
        department: pickCol(o, ['department', 'dept']),
      })).filter((r) => r.code)
        .map((r) => ({ ...r, widthMm: String(parseWidthMm(r.widthMm) ?? widthFromName(r.specificMaterial) ?? '') }));
      if (!parsed.length) { flash('r', 'No rows with an Item Code were found in the file.'); return; }

      const existing = new Set([...aslItems.map((m) => m.code), ...extra.map((r) => r.itemCode)]);
      const nUpd = parsed.filter((r) => existing.has(r.code)).length;
      const nNew = parsed.length - nUpd;
      const ok = window.confirm('Import ' + parsed.length + ' row(s) from Excel?\n\n• ' + nUpd + ' existing item code(s) will be OVERWRITTEN (description, material type, sub-group, specialty, microns, width, UOM, department).\n• ' + nNew + ' new item code(s) will be added.\n\nProceed and overwrite?');
      if (!ok) return;

      const byCode = {}; parsed.forEach((r) => { byCode[r.code] = r; });
      // ASL rows carrying an imported code get their identity overwritten too.
      const identities = identityByCode(Object.values(byCode));
      const newAsl = applyIdentity(asl, identities);
      // Catalog-only rows: overwrite matches; append brand-new codes.
      const newExtra = applyIdentity(extra, identities);
      parsed.forEach((r) => { if (!existing.has(r.code)) newExtra.push({ itemCode: r.code, specificMaterial: r.specificMaterial, materialType: r.materialType, subGroup: r.subGroup, specialty: r.specialty, microns: r.microns, widthMm: r.widthMm, uom: r.uom, department: r.department }); });

      await save('purchase', { ...purchase, asl: newAsl, itemsExtra: newExtra });
      setExtra(newExtra);
      flash('g', `✓ Imported — ${nUpd} updated, ${nNew} added.`);
    } catch (e) { flash('r', 'Could not read the Excel file: ' + e.message); } finally { setBusy(false); }
  }

  const match = (vals) => !q || vals.some((v) => String(v || '').toLowerCase().includes(q.toLowerCase()));
  const typeMatch = (r) => (!matF || String(r.materialType || '').trim() === matF) && (!subF || String(r.subGroup || '').trim() === subF);
  const extraRows = extra.map((r, i) => ({ r, i })).filter(({ r }) => typeMatch(r) && match([r.itemCode, r.specificMaterial, r.materialType, r.subGroup, r.specialty, r.department, r.microns, r.widthMm]));
  const madeRows = made.filter((it) => !matF && !subF && match([it.code, it.name, it.materialType, it.uom]));
  const aslRows = aslItems.filter((m) => typeMatch(m.ref) && match([m.code, m.ref.specificMaterial, m.ref.materialType, m.ref.subGroup, m.ref.specialty, m.ref.department, m.ref.microns]));

  return (
    <>
      <div className="card">
        <div className="ctitle">{imEditIdx >= 0 ? '✏ Edit Item — ' + (extra[imEditIdx]?.itemCode || '') : '＋ Add New Item'}</div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="g4">
          <div className="fg">
            <label>Item Code (auto)</label>
            {/* Codes are assigned by the system — typing one is not allowed, to
                avoid duplicates. Editing keeps the row's existing code. */}
            <input value={imEditIdx >= 0 ? (imForm.itemCode || '') : nextItemCode(asl, extra)}
              readOnly aria-label="Item form code" style={{ background: 'var(--bg)' }} />
          </div>
          {IM_FIELDS.map((f) => (
            <div className="fg" key={f.k}>
              <label>{f.label}</label>
              {f.dept && depts.length ? (
                <select value={imForm[f.k] ?? ''} onChange={setImField(f.k)} aria-label="Item form department">
                  <option value="">— department —</option>
                  {imForm[f.k] && !depts.some((d) => d.name === imForm[f.k]) && <option value={imForm[f.k]}>{imForm[f.k]}</option>}
                  {depts.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              ) : f.pick ? (
                /* Issues 3.1: pick from what the catalog already uses, or add a new one
                   from inside the same dropdown (as on Customers). */
                <>
                  <select value={imForm[f.k] ?? ''} aria-label={'Item form ' + f.label}
                    onChange={f.k === 'materialType' ? (e) => setImMaterialType(e.target.value) : setImField(f.k)}>
                    <option value="">— select {f.label.toLowerCase()} —</option>
                    {/* An imported/legacy value that is not in the list must stay selected. */}
                    {imForm[f.k] && imForm[f.k] !== NEW && !pickOptions(f.k).includes(imForm[f.k]) && <option value={imForm[f.k]}>{imForm[f.k]}</option>}
                    {pickOptions(f.k).map((v) => <option key={v} value={v}>{v}</option>)}
                    <option value={NEW}>＋ Add new {f.label.toLowerCase()}…</option>
                  </select>
                  {imForm[f.k] === NEW && (
                    <input placeholder={'New ' + f.label.toLowerCase()} value={imNew[f.k]} aria-label={'New ' + f.label}
                      style={{ marginTop: 6 }} onChange={(e) => setImNew((n) => ({ ...n, [f.k]: e.target.value }))} />
                  )}
                  {f.k === 'specialty' && imForm.materialType && imForm.subGroup && imForm.subGroup !== NEW && (
                    <div style={{ fontSize: 11, color: 'var(--i3)', marginTop: 3 }} aria-label="Speciality picker note">
                      {formSpecialties.narrowed
                        ? 'Specialities linked to ' + imForm.materialType + ' / ' + imForm.subGroup
                        : 'Nothing linked to ' + imForm.subGroup + ' yet — every speciality is shown. Link them below.'}
                    </div>
                  )}
                  {f.k === 'subGroup' && imForm.materialType && imForm.materialType !== NEW && (
                    <div style={{ fontSize: 11, color: 'var(--i3)', marginTop: 3 }}>
                      {formSubGroups.length ? 'Sub groups under ' + imForm.materialType : 'No sub group under ' + imForm.materialType + ' yet — add one'}
                    </div>
                  )}
                </>
              ) : f.mm ? (
                /* Issues 4.1: a measurement, so a number — and the unit is fixed at mm,
                   shown beside the box rather than typed, so "1200", "1200mm" and
                   "1200 MM" cannot end up as three different widths. */
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="number" step="any" min="0" className="nospin" style={{ flex: 1 }}
                      value={imForm[f.k] ?? ''} onChange={setImField(f.k)} aria-label={'Item form ' + f.label}
                      placeholder="e.g. 1200" />
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--i2)' }}>mm</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--i3)', marginTop: 3 }}>
                    Slitting width. A 1200 mm roll can only be cut into widths that add up to 1200.
                  </div>
                </>
              ) : f.k === 'specificMaterial' ? (
                <input value={imForm[f.k] ?? ''} onChange={(e) => setImDescription(e.target.value)}
                  aria-label={'Item form ' + f.label} />
              ) : (
                <input value={imForm[f.k] ?? ''} onChange={setImField(f.k)} aria-label={'Item form ' + f.label} />
              )}
            </div>
          ))}
        </div>
        <div className="act">
          <button className="btn btn-g" onClick={submitItem} disabled={busy}>
            {busy ? 'Saving…' : (imEditIdx >= 0 ? '💾 Update Item' : '＋ Add Item')}
          </button>
          {imEditIdx >= 0 && <button className="btn btn-s" onClick={cancelEditItem} disabled={busy}>Cancel</button>}
        </div>
      </div>

      <SpecialtyLinks rows={allRows} matTypes={matTypes} subGroupsByMat={subGroupsByMat} specialties={specialties}
        links={specLinks} onSave={async (links) => { await save('purchase', (prev) => ({ ...(prev || {}), specialtyLinks: links })); }} />

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>🗂 Item Master <span className="tag tgr">{extra.length}</span></div>
          <input placeholder="Search item…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={matF} onChange={(e) => {
            const v = e.target.value;
            setMatF(v);
            // 23.12: a sub group that is not under the newly chosen type is dropped
            if (v && subF && !subGroupsIn(subGroupsByMat, v).some((x) => x.toLowerCase() === subF.toLowerCase())) setSubF('');
          }} aria-label="Filter by material type">
            <option value="">All Material Types</option>
            {matTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={subF} onChange={(e) => setSubF(e.target.value)} aria-label="Filter by sub-group">
            <option value="">All Sub-Groups</option>
            {(matF ? subGroupsIn(subGroupsByMat, matF) : subGroups).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={exportXlsx} disabled={busy}>⬇ Export</button>
          <label className="btn btn-s" style={{ cursor: busy ? 'default' : 'pointer' }}>
            ⬆ Import
            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} disabled={busy}
              onChange={(e) => { importXlsx(e.target.files && e.target.files[0]); e.target.value = ''; }} />
          </label>
          <button className="btn btn-g" onClick={saveAll} disabled={busy}>{busy ? 'Saving…' : '💾 Save'}</button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--i3)', marginTop: 0 }}>Read-only — pick a row with its radio button to load it into the form above for editing.</p>
        {conflictCount > 0 && (
          <div className="al al-y" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: 260 }}>
              ⚠ {conflictCount} item code{conflictCount === 1 ? '' : 's'} {conflictCount === 1 ? 'is' : 'are'} described
              differently here and on the Approved Supplier List. The wording in THIS list is what Stores, the BOM and
              MIS use — the supplier-list wording is shown under it below.
            </span>
            <button className="btn btn-s" disabled={busy} onClick={() => adoptSupplierIdentity(null)}>
              Use the supplier list wording on all {conflictCount}
            </button>
          </div>
        )}
        <div className="tw sy" style={{ maxHeight: 360 }}>
          <table>
            <thead><tr><th style={{ width: 40 }}>Edit</th><th>Code</th>{IM_FIELDS.map((f) => <th key={f.k}>{f.label}</th>)}<th></th></tr></thead>
            <tbody>
              {extraRows.length === 0 ? <tr><td colSpan={IM_FIELDS.length + 3} style={emptyTd}>No catalog-only items — add one in the form above.</td></tr> : extraRows.map(({ r, i }) => (
                <tr key={i} style={imEditIdx === i ? { background: 'var(--gl)' } : undefined}>
                  <td style={{ textAlign: 'center' }}>
                    <input type="radio" name="im-edit-sel" checked={imEditIdx === i} onChange={() => startEditItem(i)}
                      aria-label={'Edit item ' + (r.itemCode || i)} />
                  </td>
                  <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)' }}>
                    {r.itemCode}{conflicts[r.itemCode] && <span title="Described differently on the Approved Supplier List" style={{ color: '#c99a2e' }}> ⚠</span>}
                  </td>
                  {IM_FIELDS.map((f) => {
                    const other = (conflicts[r.itemCode] || {})[f.k];
                    // Issues 4.1: an item that has never been given a width still HAS one,
                    // inside its description — show that, marked, rather than a dash that
                    // reads as "this roll cannot be slit".
                    const derived = f.mm && !String(r[f.k] ?? '').trim() ? widthFromName(r.specificMaterial) : null;
                    return (
                      <td key={f.k} style={{ fontSize: 12 }}>
                        {derived != null
                          ? <span title="Read from the description — open the row to confirm it" style={{ color: 'var(--i3)' }}>{derived} <i>(from description)</i></span>
                          : (r[f.k] || '-')}
                        {other && <div style={{ fontSize: 10, color: '#c99a2e' }} title="On the Approved Supplier List">ASL: {other}</div>}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                    {conflicts[r.itemCode] && (
                      <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: '#c99a2e' }}
                        disabled={busy} onClick={() => adoptSupplierIdentity(i)}
                        aria-label={'Use supplier list wording for ' + r.itemCode}
                        title="Replace this row with what the Approved Supplier List says">⇄</button>
                    )}
                    <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)' }}
                      onClick={() => delItem(i)} aria-label={'Delete item ' + (r.itemCode || i)} title="Delete item code">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="ctitle">Items from Approved Suppliers <span className="tag tgr">{aslItems.length}</span></div>
        <div className="pg-sub" style={{ marginTop: 0 }}>Read-only — these item codes come from the ASL; edit their identity on the Approved Suppliers tab.</div>
        <div className="tw sy" style={{ maxHeight: 340 }}>
          <table>
            <thead><tr><th>Code</th>{IM_FIELDS.map((f) => <th key={f.k}>{f.label}</th>)}<th>Suppliers</th></tr></thead>
            <tbody>
              {aslRows.length === 0 ? <tr><td colSpan={IM_FIELDS.length + 2} style={emptyTd}>No supplier items{q ? ' match' : ' yet'}.</td></tr> : aslRows.map((m) => {
                const sups = suppliersFor(m.code);
                return (
                  <tr key={m.code}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)' }}>{m.code}</td>
                    {IM_FIELDS.map((f) => <td key={f.k} style={{ fontSize: 11, whiteSpace: f.k === 'specificMaterial' ? undefined : 'nowrap' }}>{m.ref[f.k] || (f.mm && itemWidthMm(m.ref)) || (f.dept && masterDept[m.code]) || '-'}</td>)}
                    <td style={{ fontSize: 11, color: 'var(--i2)' }}>{sups.length ? sups.join(', ') : <span style={{ color: '#c99a2e', fontStyle: 'italic' }}>Not linked</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card" aria-label="Items made in production">
        <div className="ctitle">Items made in production <span className="tag tgr">{made.length}</span></div>
        <div className="pg-sub" style={{ marginTop: 0 }}>Read-only — the system creates these when production is planned. They are not bought, so they have no supplier and never appear in purchase orders or a GRN.</div>
        <div className="tw sy" style={{ maxHeight: 340 }}>
          <table>
            <thead><tr><th>Code</th><th>JSS</th><th>Description</th><th>Type</th><th>UOM</th><th>Made by</th></tr></thead>
            <tbody>
              {madeRows.length === 0 ? <tr><td colSpan={6} style={emptyTd}>{made.length ? 'No production items match.' : 'None yet — they appear when the first production order is planned in Operations.'}</td></tr> : madeRows.map((it) => (
                <tr key={it.code}>
                  <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)', whiteSpace: 'nowrap' }}>{it.code}</td>
                  <td>{jssOfItem(it.code) || '-'}</td>
                  <td style={{ fontSize: 12 }}>{it.name || '-'}</td>
                  <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{it.materialType || '-'}</td>
                  <td>{it.uom || '-'}</td>
                  <td><span className="tag tb">Production output</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── 4 · Price Trends ─────────────────────────── */
const PRICE_RANGES = [['30', 'Last 30 days'], ['90', 'Last 3 months'], ['180', 'Last 6 months'], ['365', 'Last 1 year'], ['', 'All time']];

function PriceTrends() {
  const { mods } = useData();
  const purchase = mods.purchase || {};
  const priceHistory = arr(purchase.priceHistory);
  const pos = posOf(purchase);
  const asl = arr(purchase.asl);
  const [q, setQ] = useState('');
  const [supFil, setSupFil] = useState('');
  const [rangeDays, setRangeDays] = useState('');   // '' = all time
  const [chartItem, setChartItem] = useState('');   // item filter (chart + billing + detail)

  const cutoff = rangeDays ? addDaysISO(today(), -Number(rangeDays)) : '';

  // Supplier dropdown: every supplier ever traded with (ASL ∪ price history ∪ POs). (purchAslCompanies)
  const suppliers = useMemo(
    () => [...new Set([...asl.map((r) => r.company), ...priceHistory.map((r) => r.supplier), ...pos.map((p) => p.supplier)].filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [asl, priceHistory, pos],
  );

  // Working set: price points scoped by supplier + timeframe. Everything below reads this.
  const base = useMemo(() => {
    let r = priceHistory.slice();
    if (supFil) r = r.filter((x) => x.supplier === supFil);
    if (cutoff) r = r.filter((x) => String(x.date || '') >= cutoff);
    return r;
  }, [priceHistory, supFil, cutoff]);

  // Item dropdown options: items priced in the working set, plus the supplier's approved items. (purchPopulatePHItemFilter 12375)
  const itemOptions = useMemo(() => {
    const names = new Set(base.map((r) => String(r.item || '').trim()).filter(Boolean));
    asl.forEach((r) => { if (!supFil || r.company === supFil) { const n = String(r.specificMaterial || '').trim(); if (n && n !== '-') names.add(n); } });
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [base, asl, supFil]);

  const groups = useMemo(() => {
    const map = {};
    base.forEach((r) => { const item = String(r.item || '').trim() || '(unspecified)'; (map[item] = map[item] || []).push(r); });
    return Object.keys(map).sort((a, b) => a.localeCompare(b)).map((item) => {
      const recs = map[item].slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const rates = recs.map((r) => num(r.rate));
      return { item, recs, latest: recs[0], latestRate: num(recs[0].rate), min: Math.min(...rates), max: Math.max(...rates), count: recs.length };
    });
  }, [base]);

  const chartItemLc = chartItem.trim().toLowerCase();
  const matches = (g) => (!chartItem || g.item.trim().toLowerCase() === chartItemLc)
    && (!q || g.item.toLowerCase().includes(q.toLowerCase()) || g.recs.some((r) => String(r.supplier || '').toLowerCase().includes(q.toLowerCase())));
  const summaryGroups = groups.filter(matches);

  // Trend chart over the working set: one line per supplier for a chosen item,
  // or one line per supplier across all items. (purchRenderPriceChart 7040)
  const chart = useMemo(
    () => buildScrapChart(base, { itemFil: chartItem, seriesKey: 'supplier' }),
    [base, chartItem],
  );

  // Per-supplier billing summary: what we billed with this supplier in the period,
  // honouring the item filter. (purchRenderPHBilling 12805) A cancelled PO is not a
  // bill — it left payables (Issues 30.09 S7a), so it is not billed or unpaid here either.
  const billing = useMemo(() => {
    if (!supFil) return null;
    let sp = pos.filter((p) => p.supplier === supFil && poStatus(p) !== 'Cancelled');
    if (cutoff) sp = sp.filter((p) => String(p.poDate || '') >= cutoff);
    const rows = [];
    sp.forEach((po) => {
      const its = (po.items || []).filter((it) => !chartItemLc || String(it.item || '').trim().toLowerCase() === chartItemLc);
      if (!its.length) return;
      rows.push({ po, items: its, amt: its.reduce((s, i) => s + num(i.amount), 0) });
    });
    const total = rows.reduce((s, r) => s + r.amt, 0);
    const paid = rows.filter((r) => (r.po.paymentStatus || 'Unpaid') === 'Paid').reduce((s, r) => s + r.amt, 0);
    rows.sort((a, b) => String(b.po.poDate || '').localeCompare(String(a.po.poDate || '')));
    return { rows, total, paid, unpaid: total - paid };
  }, [pos, supFil, cutoff, chartItemLc]);

  // Flat detail, newest first, with Δ vs the previous rate for the same supplier+item. (purchRenderPriceHistory 12387)
  const detail = useMemo(() => {
    let rows = base.slice();
    if (chartItem) rows = rows.filter((r) => String(r.item || '').trim().toLowerCase() === chartItemLc);
    if (q) {
      const s = q.toLowerCase();
      rows = rows.filter((r) => String(r.item || '').toLowerCase().includes(s) || String(r.supplier || '').toLowerCase().includes(s) || String(r.poNum || '').toLowerCase().includes(s));
    }
    const chrono = rows.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const last = {};
    const withDelta = chrono.map((r) => {
      const k = r.supplier + '|' + r.item;
      const prev = last[k];
      const delta = prev === undefined ? null : (num(r.rate) - prev);
      last[k] = num(r.rate);
      return { ...r, delta };
    });
    return withDelta.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [base, q, chartItem, chartItemLc]);

  return (
    <>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>Price Trends by Item <span className="tag tgr">{summaryGroups.length}</span></div>
          <select value={supFil} onChange={(e) => setSupFil(e.target.value)} aria-label="Filter by supplier">
            <option value="">All Suppliers</option>
            {suppliers.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={chartItem} onChange={(e) => setChartItem(e.target.value)} aria-label="Filter by item">
            <option value="">All Items</option>
            {itemOptions.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select value={rangeDays} onChange={(e) => setRangeDays(e.target.value)} aria-label="Timeframe">
            {PRICE_RANGES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </div>
        <div className="fbar" style={{ marginTop: 0 }}>
          <span style={{ fontSize: 11, color: 'var(--i2)' }}>
            {chartItem ? 'One line per supplier for this item.' : 'One line per supplier across all items.'}
          </span>
        </div>
        {!chart ? (
          <div style={emptyTd}>No price points yet — they build up as POs are raised.</div>
        ) : (
          <>
            <div style={{ marginBottom: 6 }}>
              {chart.series.map((sr) => (
                <span key={sr.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginRight: 14, marginBottom: 4, fontSize: 11, color: 'var(--i2)' }}>
                  <span style={{ width: 14, height: 3, borderRadius: 2, background: sr.color, display: 'inline-block' }} />{sr.label}
                </span>
              ))}
            </div>
            <div style={{ background: 'var(--wh)', border: '1px solid var(--bd)', borderRadius: 10, padding: '10px 6px 4px', maxWidth: 640 }}>
              <svg viewBox={`0 0 ${CHART_BOX.W} ${CHART_BOX.H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Supplier price trend">
                {chart.yTicks.map((t, i) => (
                  <g key={'y' + i}>
                    <line x1={CHART_BOX.mL} y1={t.y.toFixed(1)} x2={CHART_BOX.W - CHART_BOX.mR} y2={t.y.toFixed(1)} stroke="#eef1f6" strokeWidth="1" strokeDasharray="3 4" />
                    <text x={CHART_BOX.mL - 6} y={(t.y + 3).toFixed(1)} textAnchor="end" fontSize="8.5" fill="#b6bfcc">{t.label}</text>
                  </g>
                ))}
                {chart.xTicks.map((t) => (
                  <text key={t.d} x={t.x.toFixed(1)} y={CHART_BOX.H - CHART_BOX.mB + 16} textAnchor="middle" fontSize="8.5" fill="#b6bfcc">{fmtDate(t.d).slice(0, 6)}</text>
                ))}
                {chart.series.map((sr) => <path key={'p' + sr.key} d={sr.path} fill="none" stroke={sr.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
                {chart.series.map((sr) => sr.points.map((pt, i) => (
                  <circle key={sr.key + i} cx={pt.x.toFixed(1)} cy={pt.y.toFixed(1)} r="3" fill={sr.color}><title>{pt.tip}</title></circle>
                )))}
              </svg>
            </div>
            {chart.truncated && <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 4 }}>Showing first 6 series — narrow with the item filter.</div>}
          </>
        )}
        <div className="fbar" style={{ marginTop: 12 }}>
          <input placeholder="Search item / supplier / PO…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {priceHistory.length === 0 && <div className="al al-b">No price records yet — these are captured automatically when a PO is generated.</div>}
        {summaryGroups.length > 0 && (
          <div className="tw sy" style={{ maxHeight: 320 }}>
            <table>
              <thead><tr><th>Item</th><th style={rt}>Latest Rate</th><th>Latest Date</th><th style={rt}>Min Rate</th><th style={rt}>Max Rate</th><th style={rt}>Records</th><th>Trend</th></tr></thead>
              <tbody>
                {summaryGroups.map((g) => (
                  <tr key={g.item}>
                    <td style={{ fontWeight: 600 }}>{g.item}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{inr(g.latestRate, 2)}</td>
                    <td>{g.latest.date ? fmtDate(g.latest.date) : '-'}</td>
                    <td style={{ ...rt, color: 'var(--g)', fontWeight: 600 }}>{inr(g.min, 2)}</td>
                    <td style={{ ...rt, color: 'var(--red)' }}>{inr(g.max, 2)}</td>
                    <td style={rt}>{g.count}</td>
                    <td><Spark recs={g.recs} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {billing && (
        <div className="card">
          <div className="ctitle" style={{ margin: 0 }}>
            Billing — {supFil}{chartItem ? ' · ' + chartItem : ''} <span className="tag tgr">{billing.rows.length}</span>
          </div>
          <div className="stats" style={{ marginTop: 10 }}>
            <Stat label={'Total Billed (' + billing.rows.length + ' PO' + (billing.rows.length === 1 ? '' : 's') + ')'} value={rupees(billing.total, 0)} color="var(--blu)" />
            <Stat label="Paid" value={rupees(billing.paid, 0)} color="var(--g)" />
            <Stat label="Unpaid" value={rupees(billing.unpaid, 0)} color="#856404" />
          </div>
          {billing.rows.length === 0 ? (
            <div style={emptyTd}>No POs for this supplier{chartItem ? ' / item filter' : ''} in this period.</div>
          ) : (
            <div className="tw sy" style={{ maxHeight: 260, marginTop: 10 }}>
              <table>
                <thead><tr><th>PO #</th><th>Date</th><th>Item(s)</th><th style={rt}>Billed ₹</th><th style={{ textAlign: 'center' }}>Stage</th><th style={{ textAlign: 'center' }}>Payment</th></tr></thead>
                <tbody>
                  {billing.rows.map((r) => {
                    const paid = (r.po.paymentStatus || 'Unpaid') === 'Paid';
                    const st = statusOf(r.po);
                    const overdue = !isClosed(r.po) && !!r.po.expectedDelivery && delayDays(r.po) > 0;
                    return (
                      <tr key={r.po.poNum}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)' }}>{r.po.poNum}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{r.po.poDate ? fmtDate(r.po.poDate) : '-'}</td>
                        <td style={{ fontSize: 11 }}>{r.items.map((i) => i.item + ' (' + num(i.qty).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + (i.unit ? ' ' + i.unit : '') + ')').join(', ')}</td>
                        <td style={{ ...rt, fontWeight: 700 }}>{inr(r.amt, 2)}</td>
                        <td style={{ textAlign: 'center' }}><span className={'tag ' + tagClass(st, overdue)}>{stageLabel(r.po)}</span></td>
                        <td style={{ textAlign: 'center' }}><span className={'tag ' + (paid ? 'tg' : 'ty')}>{paid ? '✓ Paid' : '⏳ Unpaid'}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="ctitle">📈 Price Fluctuation Records <span className="tag tgr">{detail.length}</span></div>
        <div className="tw sy" style={{ maxHeight: 360 }}>
          <table>
            <thead><tr><th>Date</th><th>Supplier</th><th>Item</th><th style={rt}>Rate</th><th style={rt}>Δ</th><th>PO #</th></tr></thead>
            <tbody>
              {detail.length === 0 ? <tr><td colSpan={6} style={emptyTd}>No price records.</td></tr> : detail.map((r, i) => {
                let delta = <span style={{ color: 'var(--i3)' }}>-</span>;
                if (r.delta !== null && r.delta !== undefined) {
                  const up = r.delta > 0, down = r.delta < 0;
                  delta = <span style={{ color: up ? 'var(--red)' : (down ? 'var(--g)' : 'var(--i3)'), fontWeight: 700 }}>{up ? '▲ +' : (down ? '▼ ' : '')}{Math.abs(r.delta).toFixed(2)}</span>;
                }
                return (
                  <tr key={i}>
                    <td>{r.date ? fmtDate(r.date) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{supName(r.supplier)}</td>
                    <td>{r.item}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{inr(r.rate, 2)}</td>
                    <td style={rt}>{delta}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{r.poNum || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── 5 · Payments (read-only overview) ─────────────────────────── */
function Payments() {
  const { mods } = useData();
  const purchase = mods.purchase || {};
  // 30.09 §S7: a cancelled PO is not a bill.
  const pos = posOf(purchase).filter((p) => poStatus(p) !== 'Cancelled');
  const asl = arr(purchase.asl);
  const [sup, setSup] = useState('');
  const [stat, setStat] = useState('');
  const [term, setTerm] = useState('');

  const suppliers = useMemo(() => [...new Set(pos.map((p) => p.supplier).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [pos]);
  const terms = useMemo(() => [...new Set(asl.map((r) => r.paymentTerms).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [asl]);

  // Cash-flow stats — always off the FULL unfiltered set, not the filtered view. (purchRenderPayments 12602)
  const totals = useMemo(() => {
    const unpaid = pos.filter((p) => (p.paymentStatus || 'Unpaid') === 'Unpaid');
    const overdue = unpaid.filter((p) => dueInDays(p, asl) < 0).length;
    const totalPayable = unpaid.reduce((s, p) => s + num(p.totalAmount), 0);
    const outstandingToday = unpaid.filter((p) => dueInDays(p, asl) <= 0).reduce((s, p) => s + num(p.totalAmount), 0);
    const outstanding15 = unpaid.filter((p) => dueInDays(p, asl) <= 15).reduce((s, p) => s + num(p.totalAmount), 0);
    const thisMonth = today().slice(0, 7);
    const paidThisMonth = pos.filter((p) => (p.paymentStatus || '') === 'Paid' && String(p.paymentDate || '').slice(0, 7) === thisMonth).reduce((s, p) => s + num(p.totalAmount), 0);
    return { unpaidCount: unpaid.length, overdue, totalPayable, outstandingToday, outstanding15, paidThisMonth };
  }, [pos, asl]);

  const rows = useMemo(() => {
    let r = pos.slice();
    if (sup) r = r.filter((p) => p.supplier === sup);
    if (term) r = r.filter((p) => paymentTermsText(p, asl) === term);
    if (stat) r = r.filter((p) => (p.paymentStatus || 'Unpaid') === stat);
    return r.sort((a, b) => dueInDays(a, asl) - dueInDays(b, asl));
  }, [pos, asl, sup, term, stat]);

  function exportXlsx() {
    const header = ['PO Number', 'Supplier', 'PO / Invoice Date', 'GRN Ref', 'Actual Receipt Date', 'Payment Terms', 'Payment Due Date', 'Days to Due (neg = overdue)', 'Amount (Rs)', 'Payment Status', 'Actual Payment Date'];
    const body = rows.map((po) => {
      const paid = (po.paymentStatus || 'Unpaid') === 'Paid';
      return [po.poNum || '', supName(po.supplier), po.poDate || '', po.grnRef || '', po.actualReceiptDate || '', paymentTermsText(po, asl), dueDate(po, asl), paid ? '' : dueInDays(po, asl), num(po.totalAmount), po.paymentStatus || 'Unpaid', po.paymentDate || ''];
    });
    exportAOA([header, ...body], 'Bloomflex_Supplier_Payments_' + today());
  }

  return (
    <>
      <div className="stats">
        <Stat label="⚠ Bills Overdue" value={totals.overdue} color="var(--red)" />
        <Stat label={'💰 Total Payable (' + totals.unpaidCount + ' bills)'} value={rupees(totals.totalPayable, 0)} color="var(--blu)" />
        <Stat label="📅 Outstanding Today" value={rupees(totals.outstandingToday, 0)} color="#a3510a" />
        <Stat label="📆 Outstanding in 15 Days" value={rupees(totals.outstanding15, 0)} color="#856404" />
        <Stat label="✓ Total Paid (This Month)" value={rupees(totals.paidThisMonth, 0)} color="var(--g)" />
      </div>
      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>💳 Supplier Payments <span className="tag tgr">{rows.length}</span></div>
          <select value={sup} onChange={(e) => setSup(e.target.value)}>
            <option value="">All Suppliers</option>
            {suppliers.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Filter by payment terms">
            <option value="">All Payment Terms</option>
            {terms.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={stat} onChange={(e) => setStat(e.target.value)}>
            <option value="">All</option>
            <option value="Paid">Paid</option>
            <option value="Unpaid">Unpaid</option>
          </select>
          <span style={{ flex: 1 }} />
          <button className="btn btn-s" onClick={exportXlsx} disabled={!rows.length}>⬇ Export Excel</button>
        </div>
        <div className="al al-b">Read-only overview — payments are marked by the Purchase role.</div>
        <div className="tw sy">
          <table>
            <thead><tr><th>PO #</th><th>Supplier</th><th style={rt}>Amount</th><th>Terms</th><th>Due Date</th><th style={rt}>Due In</th><th style={{ textAlign: 'center' }}>Status</th><th>Paid On</th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={8} style={emptyTd}>No purchase orders match these filters</td></tr> : rows.map((po, i) => {
                const paid = (po.paymentStatus || 'Unpaid') === 'Paid';
                const di = dueInDays(po, asl);
                return (
                  <tr key={po.poNum || i}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--blu)' }}>{po.poNum || '-'}</td>
                    <td style={{ fontSize: 11 }}>{supName(po.supplier)}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{rupees(po.totalAmount, 0)}</td>
                    <td style={{ fontSize: 11 }}>{paymentTermsText(po, asl) || '-'}</td>
                    <td>{fmtDate(dueDate(po, asl))}</td>
                    <td style={{ ...rt, fontWeight: 700, color: paid ? 'var(--i3)' : (di < 0 ? 'var(--red)' : (di <= 15 ? '#a3510a' : 'var(--g)')) }}>
                      {paid ? '-' : (di < 0 ? Math.abs(di) + 'd overdue' : (di === 0 ? 'Due today' : di + 'd left'))}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className={'tag ' + (paid ? 'tg' : (di < 0 ? 'tr' : 'ty'))}>{paid ? '✓ Paid' : (di < 0 ? '⚠ Overdue' : '⏳ Unpaid')}</span>
                    </td>
                    <td style={{ fontSize: 11 }}>{paid && po.paymentDate ? fmtDate(po.paymentDate) : '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────── 6 · Scrap Admin ─────────────────────────── */
const SCRAP_BUYER_FIELDS = [
  { k: 'name', label: 'Name' },
  { k: 'contact', label: 'Contact' },
  { k: 'phone', label: 'Phone' },
  { k: 'address', label: 'Address' },
  { k: 'gstn', label: 'GSTN' },
];

function ScrapAdmin() {
  const { mods, save } = useData();
  const scrap = mods.scrap || {};
  const prices = arr(scrap.prices);
  const txns = arr(scrap.txns);
  const [buyers, setBuyers] = useState(() => clone(arr(scrap.buyers)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [buyerFil, setBuyerFil] = useState('');
  const [itemFil, setItemFil] = useState('');

  const flash = (t, text) => { setMsg({ t, text }); setTimeout(() => setMsg(null), 3500); };
  const buyerName = (id) => { const b = buyers.find((x) => x.id === id); return b ? b.name : id; }; // (scrapBuyerName 4896)

  const stats = useMemo(() => {
    const total = txns.reduce((s, t) => s + num(t.amount), 0);
    const cash = txns.filter((t) => t.mode === 'Cash').reduce((s, t) => s + num(t.amount), 0);
    const acct = txns.filter((t) => t.mode === 'Account').reduce((s, t) => s + num(t.amount), 0);
    return { total, cash, acct };
  }, [txns]);

  const recentPrices = useMemo(() => prices.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))), [prices]);
  const recentSales = useMemo(() => txns.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))), [txns]);

  // Today's posted buying prices, with the best rate per item starred — the
  // "who do I sell to today?" board. (scrapAdminToday 5090)
  const todaysPrices = useMemo(() => {
    const t = today();
    const rows = prices.filter((p) => p.date === t)
      .slice().sort((a, b) => String(buyerName(a.buyer)).localeCompare(String(buyerName(b.buyer))));
    const best = bestByItem(rows);
    return rows.map((p) => ({ ...p, best: best[p.item] && best[p.item].buyer === p.buyer }));
  }, [prices, buyers]); // eslint-disable-line react-hooks/exhaustive-deps

  // Item filter options: every item ever priced, plus the master item list.
  const itemOptions = useMemo(
    () => [...new Set(prices.map((p) => p.item).concat(arr(scrap.items)))].filter(Boolean).sort(),
    [prices, scrap.items],
  );
  const chart = useMemo(
    () => buildScrapChart(prices, { buyerFil, itemFil, labelOf: buyerName }),
    [prices, buyerFil, itemFil, buyers], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const setCell = (i, f, v) => setBuyers((bs) => bs.map((b, j) => (j === i ? { ...b, [f]: v } : b)));
  function removeBuyer(i) { setBuyers((bs) => bs.filter((_, j) => j !== i)); }

  async function saveBuyers() { // (scrapAdminSaveBuyers 5077)
    const cleaned = buyers.map((b) => ({ ...b, name: String(b.name || '').trim(), contact: String(b.contact || '').trim(), phone: String(b.phone || '').trim(), address: String(b.address || '').trim(), gstn: String(b.gstn || '').trim() }));
    setBuyers(cleaned);
    setBusy(true);
    try { await save('scrap', { ...scrap, buyers: cleaned }); flash('g', '✓ Buyer details saved.'); }
    catch (e) { flash('r', 'Save failed: ' + e.message); } finally { setBusy(false); }
  }
  function exportSales() {
    if (!txns.length) return;
    const header = ['Date', 'Buyer', 'Item', 'Qty', 'Rate', 'Amount', 'Mode'];
    const body = txns.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map((t) => [t.date || '', buyerName(t.buyer), t.item || '', num(t.qty), num(t.rate), num(t.amount), t.mode || '']);
    exportAOA([header, ...body], 'Scrap_Sales_' + today());
  }

  return (
    <>
      <div className="stats">
        <Stat label="Total Scrap Revenue" value={rupees(stats.total, 0)} color="var(--g)" />
        <Stat label="Received in Cash" value={rupees(stats.cash, 0)} color="#a3510a" />
        <Stat label="Received into Account" value={rupees(stats.acct, 0)} color="var(--blu)" />
        <Stat label="Scrap Buyers" value={buyers.length} />
      </div>

      <div className="card">
        <div className="fbar">
          <div className="ctitle" style={{ margin: 0 }}>✎ Scrap Buyers <span className="tag tgr">{buyers.length}</span></div>
          <span style={{ flex: 1 }} />
          <button className="btn btn-g" onClick={saveBuyers} disabled={busy}>{busy ? 'Saving…' : '💾 Save Buyers'}</button>
        </div>
        {msg && <div className={'al al-' + msg.t}>{msg.text}</div>}
        <div className="tw sy" style={{ maxHeight: 320 }}>
          <table>
            <thead><tr><th>ID</th>{SCRAP_BUYER_FIELDS.map((f) => <th key={f.k}>{f.label}</th>)}<th></th></tr></thead>
            <tbody>
              {buyers.length === 0 ? <tr><td colSpan={SCRAP_BUYER_FIELDS.length + 2} style={emptyTd}>No buyers yet</td></tr> : buyers.map((b, i) => (
                <tr key={b.id || i}>
                  <td><span className="tag tgr">{b.id || '-'}</span></td>
                  {SCRAP_BUYER_FIELDS.map((f) => (
                    <td key={f.k}><input value={b[f.k] ?? ''} onChange={(e) => setCell(i, f.k, e.target.value)} /></td>
                  ))}
                  <td style={{ textAlign: 'center' }}>
                    <button className="btn btn-s" style={{ height: 24, fontSize: 11, padding: '0 8px', color: 'var(--red)' }} onClick={() => removeBuyer(i)} title="Remove buyer">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pg-sub" style={{ margin: '8px 0 0' }}>Removing a buyer takes effect when you click “Save Buyers”. Past sales and price history are kept.</div>
      </div>

      <div className="g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="ctitle">🏷️ Today's Buying Prices — all buyers <span className="tag tgr">{todaysPrices.length}</span></div>
          <div className="tw sy" style={{ maxHeight: 260 }}>
            <table>
              <thead><tr><th>Buyer</th><th>Item</th><th style={rt}>Rate ₹</th><th style={{ textAlign: 'center' }}>Best?</th></tr></thead>
              <tbody>
                {todaysPrices.length === 0 ? <tr><td colSpan={4} style={emptyTd}>No buying prices posted today.</td></tr> : todaysPrices.map((p, i) => (
                  <tr key={i} style={p.best ? { background: '#EAF7EF' } : undefined}>
                    <td style={{ fontSize: 11 }}>{buyerName(p.buyer)}</td>
                    <td>{p.item}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{inr(p.rate, 2)}</td>
                    <td style={{ textAlign: 'center' }}>{p.best ? <span style={{ color: 'var(--g)', fontWeight: 700 }}>★ best</span> : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="fbar">
            <div className="ctitle" style={{ margin: 0 }}>📈 Scrap Price Trends</div>
            <span style={{ fontSize: 11, color: 'var(--i3)' }}>{scrapChartTitle({ buyerFil, itemFil, labelOf: buyerName })}</span>
            <span style={{ flex: 1 }} />
            <select value={buyerFil} onChange={(e) => setBuyerFil(e.target.value)} aria-label="Filter by buyer">
              <option value="">All Buyers</option>
              {buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={itemFil} onChange={(e) => setItemFil(e.target.value)} aria-label="Filter by item">
              <option value="">All Items</option>
              {itemOptions.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>
          {!chart ? (
            <div style={emptyTd}>No price points yet. As buyers post prices and sales are recorded, trends appear here.</div>
          ) : (
            <>
              <div style={{ marginBottom: 6 }}>
                {chart.series.map((sr) => (
                  <span key={sr.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginRight: 14, marginBottom: 4, fontSize: 11, color: 'var(--i2)' }}>
                    <span style={{ width: 14, height: 3, borderRadius: 2, background: sr.color, display: 'inline-block' }} />{sr.label}
                  </span>
                ))}
              </div>
              <div style={{ background: 'var(--wh)', border: '1px solid var(--bd)', borderRadius: 10, padding: '10px 6px 4px', maxWidth: 640 }}>
                <svg viewBox={`0 0 ${CHART_BOX.W} ${CHART_BOX.H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Scrap buying price trend">
                  {chart.yTicks.map((t, i) => (
                    <g key={'y' + i}>
                      <line x1={CHART_BOX.mL} y1={t.y.toFixed(1)} x2={CHART_BOX.W - CHART_BOX.mR} y2={t.y.toFixed(1)} stroke="#eef1f6" strokeWidth="1" strokeDasharray="3 4" />
                      <text x={CHART_BOX.mL - 6} y={(t.y + 3).toFixed(1)} textAnchor="end" fontSize="8.5" fill="#b6bfcc">{t.label}</text>
                    </g>
                  ))}
                  {chart.xTicks.map((t) => (
                    <text key={t.d} x={t.x.toFixed(1)} y={CHART_BOX.H - CHART_BOX.mB + 16} textAnchor="middle" fontSize="8.5" fill="#b6bfcc">{fmtDate(t.d).slice(0, 6)}</text>
                  ))}
                  {chart.series.map((sr) => (
                    <path key={'p' + sr.key} d={sr.path} fill="none" stroke={sr.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  ))}
                  {chart.series.map((sr) => sr.points.map((pt, i) => (
                    <circle key={sr.key + i} cx={pt.x.toFixed(1)} cy={pt.y.toFixed(1)} r="3" fill={sr.color}><title>{pt.tip}</title></circle>
                  )))}
                </svg>
              </div>
              {chart.truncated && <div style={{ fontSize: 10, color: 'var(--i3)', marginTop: 4 }}>Showing first 6 series — use the filters to narrow.</div>}
            </>
          )}
        </div>
      </div>

      <div className="g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="ctitle">Recent Buying Prices <span className="tag tgr">{prices.length}</span></div>
          <div className="tw sy" style={{ maxHeight: 320 }}>
            <table>
              <thead><tr><th>Date</th><th>Buyer</th><th>Item</th><th style={rt}>Rate</th></tr></thead>
              <tbody>
                {recentPrices.length === 0 ? <tr><td colSpan={4} style={emptyTd}>No buying prices posted.</td></tr> : recentPrices.map((p, i) => (
                  <tr key={i}>
                    <td>{p.date ? fmtDate(p.date) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{buyerName(p.buyer)}</td>
                    <td>{p.item}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{inr(p.rate, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="fbar">
            <div className="ctitle" style={{ margin: 0 }}>💰 Scrap Sales <span className="tag tgr">{txns.length}</span></div>
            <span style={{ flex: 1 }} />
            <button className="btn btn-s" onClick={exportSales} disabled={!txns.length}>⬇ Export</button>
          </div>
          <div className="tw sy" style={{ maxHeight: 320 }}>
            <table>
              <thead><tr><th>Date</th><th>Buyer</th><th>Item</th><th style={rt}>Qty</th><th style={rt}>Rate</th><th style={rt}>Amount</th><th style={{ textAlign: 'center' }}>Mode</th></tr></thead>
              <tbody>
                {recentSales.length === 0 ? <tr><td colSpan={7} style={emptyTd}>No scrap sales recorded yet</td></tr> : recentSales.map((t, i) => (
                  <tr key={i}>
                    <td>{t.date ? fmtDate(t.date) : '-'}</td>
                    <td style={{ fontSize: 11 }}>{buyerName(t.buyer)}</td>
                    <td>{t.item}</td>
                    <td style={rt}>{dash(t.qty)}</td>
                    <td style={rt}>{inr(t.rate, 2)}</td>
                    <td style={{ ...rt, fontWeight: 700 }}>{rupees(t.amount, 0)}</td>
                    <td style={{ textAlign: 'center' }}><span className={'tag ' + (t.mode === 'Account' ? 'tb' : 'ty')}>{t.mode || '-'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
