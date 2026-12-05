import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { markPosPushed } from '../lib/repFlow.js';
import { useData } from '../data.jsx';
import { ordersApi, stockApi, masterApi } from '../api.js';
import { today, fmtDate, dash, rupees } from '../lib/format.js';
import { belowMinimum, getPM, getUOM, orderPrice, priceBandsText, priceDateOf, priceNudge } from '../lib/pricing.js';
import { getCustLocations, jssCustomers, custGroups, custsInGroup, specVisibleTo } from '../lib/master.js';
import { uniqueSpecs } from '../lib/specs.js';
import { isStayFreshJobType } from '../lib/jssSpec.js';
import { fgAvail, fgAddAllocation } from '../lib/fg.js';
import FgAllocModal from '../components/FgAllocModal.jsx';
import { v6 } from '../lib/v6.js';
import { sameSpecQty, sameSpecQtyMessage } from '../lib/soDupes.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** A Customer Master row's identity in the location picker: the location AND its warehouse. */
const locRowKey = (r) => `${String((r && r.dispatchLoc) || '').trim()}||${String((r && r.warehouseName) || '').trim()}`;
/** Names compared the way people mistype them — case and spacing do not matter. */
const sameName = (a, b) => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ') === String(b || '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * 30.09 PE3: the Customer Master ROW a rep's PO is for — customer, despatch location
 * AND warehouse. Kova Agro takes delivery at "DHARAPURAM" twice: under the SWIGGY group
 * through the DHARAPURAM warehouse, and on its own account through KOVAI OWN. Taking
 * the first row with the customer's name put a KOVAI OWN order under SWIGGY.
 */
function masterRowForRepPo(customers, repPo) {
  const named = (customers || []).filter((c) => sameName(c.customer, repPo.customer));
  const atLoc = named.filter((c) => sameName(c.dispatchLoc, repPo.loc));
  const wh = String(repPo.warehouse || '').trim();
  // A warehouse the rep named that no row of the town carries (renamed, say) is NOT
  // the town's first row — that may be the other group's (SWIGGY's), the very
  // misattribution this fixes. No row then: the Superstar picks it.
  if (wh) return atLoc.find((c) => sameName(c.warehouseName, wh)) || null;
  return atLoc.find((c) => !String(c.warehouseName || '').trim()) || atLoc[0] || null;
}

/** New PO — 3-step SO creation wizard (native port of the PO ENTRY flow, legacy 1577+). */
/** A customer's PO price below the rate for that quantity. */
const poBelow = (poPrice, rate) => num(poPrice) > 0 && rate > 0 && num(poPrice) < rate - 1e-9;

/**
 * Issues 05.11: under the rate, in very small print — the slabs of that spec, what the
 * quantity on the line should tell the user, and when the price was last entered ("some
 * clients for whom the price revision has not happened for 2 years").
 */
function PriceNote({ spec, pm, rate, nudge, poBelow: low, prices, sales }) {
  if (!(rate > 0)) return null;
  const date = priceDateOf(spec, prices, sales);
  const bands = priceBandsText(pm);
  return (
    <div style={{ fontSize: 9, fontWeight: 400, lineHeight: 1.25, color: 'var(--i3)' }} aria-label={`Price note for ${spec}`}>
      {bands && <div>{bands}</div>}
      {nudge && <div style={{ color: low ? 'var(--red)' : '#B7770D', fontWeight: 600 }}>{nudge}</div>}
      <div>{date ? `Price entered ${fmtDate(date)}` : 'Price date not recorded'}</div>
    </div>
  );
}

export default function NewPO() {
  const { mods, reloadModule, save } = useData();
  const nav = useNavigate();
  // Sales Login §72-§75: opened from the PO → SO tab with a sales rep's PO — the
  // customer, PO number and date, despatch location and SKU lines come pre-filled.
  const location = useLocation();
  const repPo = (location && location.state && location.state.repPo) || null;
  const [step, setStep] = useState(1);            // 1 | 2 | 3 | 4(=success)
  const [poNum, setPoNum] = useState('');
  const [poDate, setPoDate] = useState(today());
  const [poExp, setPoExp] = useState('');
  const [group, setGroup] = useState('');
  const [customer, setCustomer] = useState('');
  const [loc, setLoc] = useState('');
  // Which Customer Master ROW the location came from. Two rows of one customer can
  // carry the SAME dispatch location with DIFFERENT warehouses ("Dharapuram" →
  // DHARAPURAM for the Swiggy filler, "Dharapuram" → KOVAI OWN for the independent
  // account). The name alone cannot tell them apart — picking the second one still
  // read back as the first, warehouse and all — so the picker keeps the row's key
  // and the warehouse is taken FROM THAT ROW rather than looked up by name again.
  const [locKey, setLocKey] = useState('');
  // 30.09 PE3: the warehouse on the rep's PO that no Customer Master row carries
  const [whNotice, setWhNotice] = useState('');
  // Review F7: a rep's PO that lands on no Customer Master row, for a customer whose rows
  // sit under more than one group (Kova Agro is its own customer AND SWIGGY's filler):
  // which group it is for cannot be told, so none is taken. Until the Superstar picks,
  // the location picker offers every row of the customer, each naming its group, and
  // the row picked brings its group with it.
  const [groupOpen, setGroupOpen] = useState(false);
  const [skus, setSkus] = useState([]);           // [{...jss, checked, qty}]
  const [selPO, setSelPO] = useState([]);
  const [added, setAdded] = useState(null);
  const [shortages, setShortages] = useState([]);   // low-stock shortfalls for the just-created SOs
  // Which of the shortfalls are FILM. The alert used to list every shorted item with
  // its quantities, which is a stores report — the person raising a sale order needs
  // one thing from it: can this order run? Film is what decides that, so it is the
  // only material called out by name. The full breakdown stays where it belongs, on
  // the Stock Alerts screen the server already notifies Stores and the Super Admin about.
  const [filmShort, setFilmShort] = useState(false);
  const [busy, setBusy] = useState(false);
  const [allocRows, setAllocRows] = useState(null);   // FG drawdown candidates (modal), or null

  // Group → Customer cascade. With a Customer Master loaded the customer list comes
  // from the chosen group (or the ungrouped customers when no group is picked); with
  // none it falls back to the distinct JSS customer names. (buildJSSFilters /
  // populateCustDropdown)
  const groups = useMemo(() => custGroups(mods.customers), [mods.customers]);
  useEffect(() => {
    if (!repPo) { setWhNotice(''); return; }
    setPoNum(repPo.poNum || '');
    if (repPo.poDate) setPoDate(repPo.poDate);
    // 28.09 §Superstar ¶1 / 30.09 PE3: the rep's PO names the WAREHOUSE as well as the
    // town, so the picker lands on that exact Customer Master row — and the group and
    // the customer's spelling come FROM that row (the location list is read by exact
    // name under the group, so the rep's lead spelling would find nothing).
    const match = masterRowForRepPo(mods.customers, repPo);
    const named = (mods.customers || []).filter((c) => sameName(c.customer, repPo.customer));
    const first = named[0] || null;
    const row = match || first;
    // the rep named a warehouse the Customer Master has no row for: keep the customer,
    // but leave the despatch row unpicked and say why
    const wh = String(repPo.warehouse || '').trim();
    const whMissing = !!wh && !match && !!first;
    setWhNotice(whMissing ? wh : '');
    // no exact row: the FIRST row's group is a guess — SWIGGY's for Kova Agro, whose
    // location list then offers only SWIGGY's rows, the very misattribution PE3 fixed
    const open = !match && new Set(named.map((c) => String(c.group || '').trim())).size > 1;
    setGroupOpen(open);
    setGroup(row && !open ? String(row.group || '').trim() : '');
    setCustomer(row ? String(row.customer || '').trim() : (repPo.customer || ''));
    setLoc(match ? String(match.dispatchLoc || '') : (whMissing ? '' : (repPo.loc || '')));
    setLocKey(match ? locRowKey(match) : '');
    setSkus([]); setStep(1);
  }, [repPo, mods.customers]); // eslint-disable-line react-hooks/exhaustive-deps
  const customers = useMemo(() => {
    const list = (mods.customers && mods.customers.length) ? custsInGroup(mods.customers, group) : jssCustomers(mods.jss);
    // F7: the rep's customer stays on screen while its group is still to be picked
    return groupOpen && customer && !list.includes(customer) ? [customer, ...list] : list;
  }, [mods.customers, mods.jss, group, groupOpen, customer]);
  // The locations of THIS customer under THIS group — no group picked means the
  // customer's own (ungrouped) rows, so a name that is also a filler for a group
  // ("Kova Agro" for Swiggy) offers only its own warehouse here.
  const locations = useMemo(() => {
    // F7: the group still to be picked — every row of the customer, under any group
    const rows = getCustLocations(mods.customers, customer, groupOpen ? undefined : group);
    // identical rows (same location AND warehouse) are one choice, not two
    const seen = new Set();
    return rows.filter((r) => {
      const k = (groupOpen ? String(r.group || '').trim() + '##' : '') + locRowKey(r);
      if (seen.has(k)) return false; seen.add(k); return true;
    });
  }, [mods.customers, customer, group, groupOpen]);
  const locRow = useMemo(
    () => locations.find((r) => locRowKey(r) === locKey) || null,
    [locations, locKey],
  );

  const lastSO = (mods.oab && mods.oab.lastSO) || { y: '26', n: 400 };
  const soY = lastSO.y || '26';
  const startN = useMemo(() => {
    let mx = num(lastSO.n);
    ['SF', 'OT'].forEach((k) => ((mods.oab && mods.oab.OAB && mods.oab.OAB[k]) || []).forEach((r) => {
      const m = /^(\d{2})\/(\d+)$/.exec(String(r.so || ''));
      if (m) mx = Math.max(mx, parseInt(m[2], 10));
    }));
    return mx + 1;
  }, [mods.oab, lastSO.n]);
  const autoSO = `${soY}/${startN}`;

  // the warehouse of the row that was actually picked; with no master row (a typed
  // location) there is none to show
  const warehouse = locRow ? String(locRow.warehouseName || '') : '';

  // Issues 3.0 §5: the order value is quoted the way the tax invoice states it —
  // base (taxable) value, the GST on it, and the gross. 18% is the rate the invoice
  // document uses (InvoiceDoc / gstBreakup), so the preview and the bill agree.
  const GST_PCT = 18;
  const withGst = (base) => base * (1 + GST_PCT / 100);

  // Issues 3.0 §6: every SO row already in the OAB carrying this PO number
  // (case- and space-insensitive, across both sheets).
  function poDupes(po) {
    const key = String(po || '').trim().toLowerCase();
    if (!key) return [];
    return ['SF', 'OT'].flatMap((k) => ((mods.oab && mods.oab.OAB && mods.oab.OAB[k]) || []))
      .filter((r) => String(r.poNum || '').trim().toLowerCase() === key);
  }

  function pickLoc(key) {
    if (groupOpen) {
      // the row picked names the group: it comes with it, and the picker narrows to it
      const [g, k] = key.split('##');
      const row = getCustLocations(mods.customers, customer).find((r) => String(r.group || '').trim() === g && locRowKey(r) === k);
      if (!row) { setLocKey(''); setLoc(''); return; }
      setGroupOpen(false);
      setGroup(g);
      setLocKey(k);
      setLoc(String(row.dispatchLoc || ''));
      return;
    }
    setLocKey(key);
    const row = getCustLocations(mods.customers, customer, group).find((r) => locRowKey(r) === key);
    setLoc(row ? String(row.dispatchLoc || '') : '');
  }

  function onCustomer(cu) {
    setGroupOpen(false);
    setCustomer(cu);
    setSkus([]);
    const locs = getCustLocations(mods.customers, cu, group);
    // one row → nothing to choose; more than one → the desk picks, even when two of
    // them are spelt the same
    const only = locs.length === 1 ? locs[0] : null;
    setLoc(only ? String(only.dispatchLoc || '') : '');
    setLocKey(only ? locRowKey(only) : '');
  }

  // Changing the group clears everything downstream — customer, location and any SKU
  // rows already built for a previous customer. (onGroupSelect)
  function onGroup(g) {
    setGroupOpen(false);
    setGroup(g);
    setCustomer('');
    setLoc('');
    setLocKey('');
    setSkus([]);
  }

  async function goStep2() {
    if (!poNum.trim()) return alert('Enter PO Number');
    if (!poDate) return alert('Enter PO Date');
    if (!customer) return alert('Select Customer');
    if (!loc.trim()) return alert('Select / enter Dispatch Location');
    // Issues 3.0 §6: the same PO raised twice is the commonest duplicate-SO cause.
    // Warn — don't block: a genuine amendment / second batch against one customer PO
    // is legitimate, so the operator decides.
    const dupes = poDupes(poNum);
    if (dupes.length && !window.confirm(
      `PO Number is already in OAB. Do you want to continue?\n\n`
      + `PO ${poNum.trim()} is already on ${dupes.length} sales order${dupes.length > 1 ? 's' : ''}: `
      + dupes.slice(0, 8).map((r) => r.so).join(', ') + (dupes.length > 8 ? ', …' : '')
      + `\nCustomer: ${dupes[0].customer || '—'}`)) return;
    // The SO copies the spec's dispatch form, material, width … at PO time, so it must
    // copy the spec as it is NOW — not as this browser loaded it at login. A spec
    // re-tagged since (A1404: Label → Shrink Sleeve) would otherwise land on the OAB
    // under its old form.
    let jssNow = mods.jss || [];
    try { const fresh = await reloadModule('jss'); if (Array.isArray(fresh)) jssNow = fresh; } catch { /* the loaded copy stands */ }
    // Only ACTIVE specs are orderable, and only those this customer may see under the
    // group rules — a redundant or another company's spec must not appear at all.
    // (buildSKUTable / specVisibleTo)
    // uniqueSpecs first: a code on two JSS rows is ONE sale-order line, and the row
    // that speaks for it is the one every other screen now reads (specs.js).
    const list = uniqueSpecs(jssNow)
      .filter((r) => String(r.status || '').trim().toLowerCase() === 'active' && specVisibleTo(r, customer, mods.customers))
      .reverse()
      .map((s) => ({ ...s, checked: false, qty: '' }));
    // a rep's PO: its SKUs come pre-ticked with the quantity and PO price it carries
    if (repPo && Array.isArray(repPo.lines)) {
      const bySpec = new Map(repPo.lines.filter((l) => l.spec).map((l) => [String(l.spec).trim(), l]));
      list.forEach((s) => {
        const l = bySpec.get(String(s.spec || '').trim());
        if (l) { s.checked = true; s.qty = String(l.qty || ''); s.poPrice = l.price; }
      });
      const missing = [...bySpec.keys()].filter((sp) => !list.some((s) => String(s.spec || '').trim() === sp));
      if (missing.length) alert('These JSS numbers on the PO are not active specs of ' + customer + ': ' + missing.join(', ') + '. Tick them by hand once QC has fixed the spec.');
      list.sort((a, b) => (b.checked ? 1 : 0) - (a.checked ? 1 : 0));
    }
    setSkus(list);
    setStep(2);
  }

  function toggleAll(on) { setSkus((xs) => xs.map((s) => ({ ...s, checked: on }))); }
  function setRow(i, patch) { setSkus((xs) => xs.map((s, j) => (j === i ? { ...s, ...patch } : s))); }

  async function goStep3() {
    const chosen = skus.filter((s) => s.checked);
    if (!chosen.length) return alert('Select at least one SKU');
    // BloomFlex V6 Gate 1: an order needs a JSS whose Specifications and Route are approved.
    // Checked here so the user learns it on selection, not only when the order is saved.
    try {
      const me = await v6.me();
      if (me && me.gatesEnforced) {
        const blocked = [];
        for (const s of chosen) {
          const g = await v6.gates(s.spec).catch(() => null);
          if (g && g.gate1 && !g.gate1.open) blocked.push(g.gate1.reason || s.spec);
        }
        if (blocked.length) return alert(blocked.join(' · '));
      }
    } catch { /* V6 not available — the server still checks on save */ }
    for (const s of chosen) if (!num(s.qty)) return alert('Enter qty for: ' + String(s.jobName || '').slice(0, 40));
    // 30.09 PE3: the finished goods chosen against each line, within what is in stock
    // and what the line orders
    for (const s of chosen) {
      const use = num(s.fgUse);
      if (use < 0) return alert('FG to use cannot be negative: ' + s.spec);
      if (use > fgAvail(mods.fgLedger, s.spec)) return alert(`Only ${fgAvail(mods.fgLedger, s.spec)} FG of ${s.spec} is available.`);
      if (use > num(s.qty)) return alert(`FG to use for ${s.spec} is more than its PO quantity.`);
    }
    let n = startN;
    const rows = chosen.map((s) => ({
      so: `${soY}/${n++}`, spec: s.spec, jobName: s.jobName, jobType: s.jobType, subBrand: s.subBrand || '',
      customer, dispLoc: loc, warehouseName: warehouse,
      poNum: poNum.trim(), poDate, poExp, poQty: num(s.qty), invDisp: 0, manDisp: 0, fg: 0, stage: '',
      width: s.width, material: s.material, mic: s.mic, height: s.height, filmWidth: s.filmWidth,
      gsm: s.gsm, dispatchForm: s.dispatchForm || '', pouchingMachines: s.pouchingMachines || '',
      poPrice: s.poPrice, fgQty: num(s.fgUse),
    }));
    setSelPO(rows);
    setStep(3);
  }

  async function submit() {
    // the rep's PO this run came from — read once, because the page's route state is
    // cleared once the sale orders exist
    const rp = repPo;
    // 05.12: the same JSS for the same PO quantity is already on an earlier SO — show its
    // PO number and let the operator verify before anything is created
    const sameQty = sameSpecQty(mods.oab, selPO);
    if (sameQty.length && !window.confirm(sameSpecQtyMessage(sameQty, poNum))) return;
    setBusy(true);
    try {
      // Send the chosen SKUs; the server assigns each SO number atomically and
      // returns them. The SO numbers shown in the Confirm step are a provisional
      // preview — the authoritative numbers come back here.
      // 30.09 PE3: the warehouse goes with every line (the server reads it per item;
      // it was shown on Confirm but saved blank) and once more for the whole order.
      const items = selPO.map((r) => ({
        spec: r.spec, jobName: r.jobName, jobType: r.jobType, subBrand: r.subBrand, poQty: r.poQty,
        width: r.width, material: r.material, mic: r.mic, height: r.height, filmWidth: r.filmWidth,
        gsm: r.gsm, dispatchForm: r.dispatchForm, pouchingMachines: r.pouchingMachines,
        warehouseName: r.warehouseName || '',
        // BloomFlex V6: the customer's PO price is kept on the order (its sales order price)
        ...(r.poPrice !== undefined && r.poPrice !== null && String(r.poPrice).trim() !== '' && Number.isFinite(Number(r.poPrice)) ? { unitPrice: Number(r.poPrice) } : {}),
      }));
      const resp = await ordersApi.createSalesOrders({ poNum: poNum.trim(), poDate, poExp, customer, dispLoc: loc, warehouseName: warehouse, items });
      await reloadModule('oab');
      const created = (resp && resp.created) || [];
      setAdded({ count: created.length, first: created[0], last: created[created.length - 1] });
      setStep(4);
      // the rep's PO is on the OAB now — the lines that went onto it leave the PO → SO
      // list, each stamped with its own sale order; a line the Superstar left unticked
      // (or whose spec was not active) stays pending
      if (rp && Array.isArray(rp.lines) && rp.lines.length) {
        const soBySpec = new Map();
        if (created.length === selPO.length) selPO.forEach((r, i) => soBySpec.set(String(r.spec || '').trim(), created[i]));
        else selPO.forEach((r) => soBySpec.set(String(r.spec || '').trim(), created.join(', ')));
        const pushed = rp.lines.filter((l) => l.id && soBySpec.has(String(l.spec || '').trim()));
        // a PO handed over before lines carried their ids: every line, as before
        const ids = pushed.length ? pushed.map((l) => l.id) : (rp.lines.some((l) => l.id) ? [] : (rp.lineIds || []));
        const soById = Object.fromEntries(pushed.map((l) => [l.id, soBySpec.get(String(l.spec || '').trim())]));
        if (ids.length) {
          try {
            await save('sales', (prev) => ({ ...(prev || {}), pos: markPosPushed((prev && prev.pos) || [], ids, { so: created.join(', '), soById, by: 'superstar' }) }), { retry: true });
          } catch (e) { console.warn('The sale orders were created but the sales PO could not be marked as pushed: ' + (e && e.message ? e.message : e)); }
        }
        // the hand-off is done: "+ New PO" starts a clean page, not this PO again
        nav('/po', { replace: true, state: null });
      }
      // Best-effort low-stock check for the just-created SOs (§8): compute material
      // requirements against the BOM + stock and surface any shortfall. The server
      // also raises SO-specific alerts + notifies Plant Manager / Stores / Super Admin.
      // Purely additive — a failure here never affects the already-created SOs.
      setShortages([]); setFilmShort(false);
      Promise.all(created.map((so) => stockApi.check(so).catch(() => null)))
        .then(async (results) => {
          const short = [];
          results.forEach((r) => { if (r && Array.isArray(r.requirements)) r.requirements.filter((x) => x.short).forEach((x) => short.push({ so: r.so, ...x })); });
          setShortages(short);
          if (!short.length) return;
          // The shortfall rows carry the item code, not what the item is made of —
          // the Item Master is the authority on that.
          try {
            const items = await masterApi.listItems();
            const byCode = new Map((items || []).map((it) => [String(it.code || '').trim().toLowerCase(), it]));
            setFilmShort(short.some((x) => {
              const it = byCode.get(String(x.itemCode || '').trim().toLowerCase());
              return /film/i.test(String((it && it.materialType) || '')) || /film/i.test(String((it && it.subGroup) || ''));
            }));
          } catch { /* master unreachable — the count alone still tells them something is short */ }
        })
        .catch(() => {});
      // Offer to draw down existing finished goods for any created SO whose spec
      // has FG in stock. The server assigns SO numbers in item order, so
      // created[i] corresponds to selPO[i]; only map when the lengths agree so a
      // mismatch never mis-attributes an allocation.
      if (rp && created.length !== selPO.length) {
        // 30.09 PE3: the FG chosen on the SKU step cannot be matched to its sale order
        // when the server made a different number of them — say so, never drop it
        const chosen = selPO.filter((r) => r.spec && num(r.fgQty) > 0);
        if (chosen.length) {
          alert(`The finished goods chosen were NOT applied (${chosen.map((r) => `${r.spec} × ${num(r.fgQty)}`).join(', ')}): `
            + `${created.length} sale order(s) came back for ${selPO.length} line(s), so they could not be matched to their sale orders. `
            + 'Draw them down from the FG screen.');
        }
      }
      if (created.length === selPO.length) {
        if (rp) {
          // 30.09 PE3: from a rep's PO the FG was chosen on the SKU step — apply it
          const plan = created.map((so, i) => ({ so, spec: selPO[i].spec, qty: num(selPO[i].fgQty) })).filter((p) => p.spec && p.qty > 0);
          if (plan.length) await applyAlloc(plan);
        } else {
          const cands = created
            .map((so, i) => ({ so, spec: selPO[i].spec, jobName: selPO[i].jobName, avail: fgAvail(mods.fgLedger, selPO[i].spec) }))
            .filter((c) => c.spec && c.avail > 0);
          if (cands.length) setAllocRows(cands);
        }
      }
    } catch (e) {
      alert('Save failed: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  // Apply the FG drawdown chosen in the modal: record each allocation in the
  // ledger (module 9) and set the SO row's fg (reduces its balance). Best-effort
  // and additive — it never blocks the already-created SOs.
  async function applyAlloc(plan) {
    setBusy(true);
    try {
      await save('fgLedger', (prev) => plan.reduce((led, p) => fgAddAllocation(led, p.spec, p.qty, p.so, 'new-po'), prev));
      for (const p of plan) await ordersApi.dispatch({ so: p.so, fg: p.qty });
      await reloadModule('oab');
      setAllocRows(null);
    } catch (e) {
      alert('FG allocation failed (the SOs were still created): ' + e.message);
      await reloadModule('oab');
      setAllocRows(null);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setPoNum(''); setPoExp(''); setGroup(''); setCustomer(''); setLoc(''); setLocKey(''); setSkus([]); setSelPO([]); setAdded(null);
    setShortages([]); setFilmShort(false);
    setShortages([]); setPoDate(today()); setStep(1);
  }

  const activeCount = skus.length;

  return (
    <div id="app">
      <div className="pg-ttl">New PO Entry</div>
      <div className="pg-sub">Fill PO details and location → select SKUs → verify prices → submit</div>
      {repPo && (
        <div className="al al-b">
          📨 From the sales rep&rsquo;s PO <b>{repPo.poNum}</b> for <b>{repPo.customer}</b> — {repPo.lines.length} SKU(s) pre-filled
          ({repPo.lines.map((l) => `${l.spec || 'no JSS'} × ${l.qty}`).join(', ')}). Press Next to see them ticked with their quantities and PO prices.
        </div>
      )}

      {!(mods.jss || []).length && (
        <div className="al al-y">⚠ No JSS loaded yet. Add specs via <strong>Dashboard → JSS Editor</strong> (admin) or <strong>QC login → Add New Spec</strong>.</div>
      )}

      <div className="step-bar">
        <div className={'step-tab' + (step === 1 ? ' on' : step > 1 ? ' done' : '')}>① PO &amp; Location</div>
        <div className={'step-tab' + (step === 2 ? ' on' : step > 2 ? ' done' : '')}>② Select SKUs</div>
        <div className={'step-tab' + (step >= 3 ? ' on' : '')}>③ Confirm</div>
      </div>

      {step === 1 && (
        <div className="card">
          <div className="ctitle">Purchase Order Details</div>
          <div className="g4">
            <div className="fg"><label>PO Number *</label><input value={poNum} onChange={(e) => setPoNum(e.target.value)} placeholder="e.g. OK-21631114" />
              {/* Issues 3.0 §6: flagged as you type as well as on Next, so a duplicate
                  PO is obvious before any SKU work is done. */}
              {poDupes(poNum).length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--red)', fontWeight: 600, marginTop: 3 }}>
                  ⚠ PO Number is already in OAB — {poDupes(poNum).map((r) => r.so).slice(0, 4).join(', ')}{poDupes(poNum).length > 4 ? ', …' : ''}
                </div>
              )}
            </div>
            <div className="fg"><label>PO Date *</label><input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} /></div>
            <div className="fg"><label>PO Expiry</label><input type="date" value={poExp} onChange={(e) => setPoExp(e.target.value)} /></div>
            {/* Read-only: the server assigns the real SO numbers atomically on submit,
                so this is the preview of where the run will start. */}
            <div className="fg"><label>Starting SO # <span style={{ fontWeight: 400, color: 'var(--i3)' }}>(auto)</span></label><input value={autoSO} readOnly /></div>
          </div>
          <div className="g2">
            <div className="fg"><label>Group</label>
              <select value={group} aria-label="Group" onChange={(e) => onGroup(e.target.value)}>
                <option value="">— Select Group —</option>
                {groups.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <div style={{ fontSize: 11, color: 'var(--i3)', marginTop: 3 }}>Pick a group, or leave blank for a customer with no group.</div>
            </div>
            <div className="fg"><label>Customer *</label>
              <select value={customer} aria-label="Customer" onChange={(e) => onCustomer(e.target.value)}>
                <option value="">{group ? '— Select Customer —' : '— Select Customer (no group) —'}</option>
                {customers.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="g2">
            <div className="fg"><label>Dispatch Location * <span style={{ fontWeight: 400, color: 'var(--i3)' }}>(applies to all SKUs)</span></label>
              {locations.length ? (
                <select value={groupOpen ? '' : locKey} aria-label="Dispatch Location" onChange={(e) => pickLoc(e.target.value)}>
                  <option value="">— Select Location —</option>
                  {locations.map((l) => {
                    const k = (groupOpen ? String(l.group || '').trim() + '##' : '') + locRowKey(l);
                    return <option key={k} value={k}>{l.dispatchLoc}{l.warehouseName ? ` (${l.warehouseName})` : ''}{groupOpen ? ` · ${String(l.group || '').trim() || 'no group'}` : ''}</option>;
                  })}
                </select>
              ) : (
                <input value={loc} aria-label="Dispatch Location" onChange={(e) => { setLoc(e.target.value); setLocKey(''); }} placeholder="Dispatch location" />
              )}
              <div style={{ fontSize: 11, color: 'var(--g)', marginTop: 3 }}>{warehouse ? '🏭 Warehouse: ' + warehouse : ''}</div>
              {whNotice && !locKey && (
                <div className="al al-y" style={{ marginTop: 4, fontSize: 11 }} role="status" aria-label="Rep warehouse not in the Customer Master">
                  ⚠ The sales rep&rsquo;s warehouse &ldquo;{whNotice}&rdquo; is not in the Customer Master for {customer || (repPo && repPo.customer)}
                  {repPo && repPo.loc ? ` at ${repPo.loc}` : ''} — pick the dispatch location row it should go to.
                  {groupOpen ? ' The customer is under more than one group, so no group is taken for it: the row picked brings its group.' : ''}
                </div>
              )}
            </div>
            <div className="fg" />
          </div>
          <div className="act"><button className="btn btn-g" onClick={goStep2}>Next: Select SKUs →</button></div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div>
              <div className="ctitle" style={{ marginBottom: 2 }}>SKUs for <span style={{ color: 'var(--g)', textTransform: 'none', fontWeight: 700 }}>{customer}</span></div>
              <div style={{ fontSize: 11, color: 'var(--i3)' }}>{activeCount} active spec{activeCount === 1 ? '' : 's'}</div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--i2)' }}>
              📍 Location: <strong>{loc}</strong>
              {warehouse ? <> · 🏭 <strong>{warehouse}</strong></> : null}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, fontSize: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input type="checkbox" className="cb" checked={skus.length > 0 && skus.every((s) => s.checked)} onChange={(e) => toggleAll(e.target.checked)} /> Select all active
            </label>
            <span style={{ color: 'var(--bd)' }}>|</span>
            <span style={{ color: 'var(--i3)' }}>Tick SKUs in this PO → enter qty</span>
          </div>
          <div className="tw sy">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 28 }} />
                  <th style={{ width: 72 }}>Spec</th><th style={{ minWidth: 180 }}>Job Name</th>
                  <th style={{ minWidth: 100 }}>Sub Brand</th><th style={{ width: 80 }}>Disp Form</th>
                  <th style={{ width: 42 }}>W</th><th style={{ width: 42 }}>H</th><th style={{ width: 38 }}>Mic</th>
                  <th style={{ width: 92 }}>PO Qty*</th><th style={{ width: 50 }}>UOM</th><th style={{ width: 130 }}>Rate (₹)</th>
                  <th style={{ width: 90 }}>PO price (₹)</th>
                  {/* 30.09 PE3: "can select pending FG" — what is in stock, and how much of it to use */}
                  {repPo && <th style={{ width: 80, textAlign: 'right' }}>FG available</th>}
                  {repPo && <th style={{ width: 80 }}>Use FG</th>}
                </tr>
              </thead>
              <tbody>
                {skus.length === 0 ? (
                  <tr><td colSpan={repPo ? 14 : 12} style={{ textAlign: 'center', padding: 20, color: 'var(--i3)' }}>No active specs found for this customer</td></tr>
                ) : skus.map((s, i) => {
                  const rate = orderPrice(s.spec, s.qty, mods.prices);
                  const pm = getPM(s.spec, mods.prices);
                  const nudge = priceNudge(pm, s.qty, s.poPrice);
                  const avail = repPo ? fgAvail(mods.fgLedger, s.spec) : 0;
                  return (
                    <tr key={i} className={s.checked ? 'hi' : ''}>
                      <td><input type="checkbox" className="cb" aria-label={`Select ${s.spec}`} checked={s.checked} onChange={(e) => setRow(i, { checked: e.target.checked })} /></td>
                      <td><span className="tag tb" style={{ fontSize: 10 }}>{s.spec}</span></td>
                      <td style={{ fontSize: 11 }}>{s.jobName}</td>
                      <td style={{ fontSize: 11 }}>{s.subBrand || '-'}</td>
                      <td style={{ fontSize: 11 }}>{s.dispatchForm || '-'}</td>
                      <td>{s.width || '-'}</td><td>{s.height || '-'}</td><td>{s.mic || '-'}</td>
                      <td><input type="number" min="1" placeholder="0" disabled={!s.checked} value={s.qty} aria-label={`PO qty for ${s.spec}`}
                        title={belowMinimum(getPM(s.spec, mods.prices), s.qty) ? 'Below the smallest quantity priced in the Price Master' : undefined}
                        style={{ width: 82, opacity: s.checked ? 1 : 0.4, ...(belowMinimum(getPM(s.spec, mods.prices), s.qty) ? { borderColor: 'var(--red)', color: 'var(--red)', background: '#FDECEA' } : {}) }} onChange={(e) => setRow(i, { qty: e.target.value })} /></td>
                      <td style={{ fontSize: 11, fontWeight: 600, color: 'var(--g)', textAlign: 'center' }}>{getUOM(s.dispatchForm)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'normal' }}>
                        <div style={{ fontWeight: 600, color: belowMinimum(pm, s.qty) ? 'var(--red)' : 'var(--g)' }} aria-label={`Rate for ${s.spec}`}>{rate > 0 ? '₹' + rate.toFixed(2) : '-'}</div>
                        <PriceNote spec={s.spec} pm={pm} rate={rate} nudge={nudge} poBelow={poBelow(s.poPrice, rate) || belowMinimum(pm, s.qty)} prices={mods.prices} sales={mods.sales} />
                      </td>
                      {repPo ? (
                        <td style={{ textAlign: 'right', fontWeight: 600, color: poBelow(s.poPrice, rate) ? 'var(--red)' : 'var(--blu)' }} aria-label={`PO price for ${s.spec}`}>
                          {s.poPrice != null ? '₹' + num(s.poPrice).toFixed(2) : '-'}
                        </td>
                      ) : (
                        <td>
                          <input type="number" min="0" step="0.01" placeholder="₹" title="Optional: the price on the customer's PO" disabled={!s.checked} value={s.poPrice ?? ''} aria-label={`PO price for ${s.spec}`}
                            style={{ width: 70, opacity: s.checked ? 1 : 0.4, color: poBelow(s.poPrice, rate) ? 'var(--red)' : undefined }} onChange={(e) => setRow(i, { poPrice: e.target.value })} />
                        </td>
                      )}
                      {repPo && (
                        <td style={{ textAlign: 'right', fontWeight: 600, color: avail > 0 ? '#1e7e34' : 'var(--i3)' }} aria-label={`FG available for ${s.spec}`}>
                          {avail > 0 ? dash(avail) : '—'}
                        </td>
                      )}
                      {repPo && (
                        <td>
                          <input type="number" min="0" max={Math.min(avail, num(s.qty) || avail)} placeholder="0" disabled={!s.checked || avail <= 0}
                            value={s.fgUse ?? ''} aria-label={`Use FG for ${s.spec}`} style={{ width: 70, opacity: s.checked && avail > 0 ? 1 : 0.4 }}
                            onChange={(e) => setRow(i, { fgUse: e.target.value })} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Issues 3.0 §5: the order value as you build it — base (pre-GST) price,
              the GST on it and the gross, so both figures are on screen before Review. */}
          {(() => {
            const chosen = skus.filter((x) => x.checked && num(x.qty) > 0);
            const base = chosen.reduce((t, x) => t + num(x.qty) * orderPrice(x.spec, x.qty, mods.prices), 0);
            return (
              <div className="al al-y" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', marginTop: 10 }}>
                <span><strong>{chosen.length}</strong> SKU{chosen.length === 1 ? '' : 's'} selected</span>
                <span>Total Qty: <strong>{dash(chosen.reduce((t, x) => t + num(x.qty), 0))}</strong></span>
                <span>Base Value (without GST): <strong>{rupees(base)}</strong></span>
                <span>GST @ {GST_PCT}%: <strong>{rupees(withGst(base) - base)}</strong></span>
                <span>Total (with GST): <strong style={{ color: 'var(--g)' }}>{rupees(withGst(base))}</strong></span>
              </div>
            );
          })()}
          <div className="act">
            <button className="btn btn-s" onClick={() => setStep(1)}>← Back</button>
            <button className="btn btn-g" onClick={goStep3}>Review →</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <div className="ctitle">Confirm — these rows will be added to OAB</div>
          <div className="al al-y" style={{ marginBottom: 10 }}>⚠ Check before confirming.</div>
          <div className="tw">
            <table>
              <thead><tr>
                <th>SO#</th><th>Spec</th><th style={{ minWidth: 170 }}>Job Name</th><th>Type</th>
                <th>Customer</th><th>Location</th><th>PO#</th><th>Date</th><th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ width: 50 }}>UOM</th>
                <th style={{ textAlign: 'right' }}>Base Price (₹) <span style={{ fontWeight: 400 }}>per unit</span></th>
                {/* 30.09 PE3: the customer's PO price beside the Price Master rate */}
                <th style={{ textAlign: 'right' }}>PO price (₹)</th>
                {repPo && <th style={{ textAlign: 'right' }}>FG to use</th>}
                <th style={{ textAlign: 'right' }}>Base Value (₹) <span style={{ fontWeight: 400 }}>without GST</span></th>
                <th style={{ textAlign: 'right' }}>Total (₹) <span style={{ fontWeight: 400 }}>with {GST_PCT}% GST</span></th>
              </tr></thead>
              <tbody>
                {/* Rate is re-read from the Price Master here (not carried from step 2)
                    so the Confirm step is a second, independent price verification.
                    Issues 3.0 §5: the base (pre-GST) price and value are shown alongside
                    the GST-inclusive total, matching how the tax invoice states them. */}
                {selPO.map((r) => {
                  const rate = orderPrice(r.spec, r.poQty, mods.prices);
                  const pm = getPM(r.spec, mods.prices);
                  const base = num(r.poQty) * rate;
                  return (
                    <tr key={r.so}>
                      <td><span className="so-pill">{r.so}</span></td>
                      <td><span className="tag tb">{r.spec}</span></td>
                      <td style={{ fontSize: 11 }}>{r.jobName}</td>
                      <td><span className={'tag ' + (isStayFreshJobType(r.jobType) ? 'tg' : 'tgr')}>{r.jobType}</span></td>
                      <td style={{ fontSize: 11 }}>{r.customer}</td>
                      <td style={{ fontSize: 11 }}>
                        {r.dispLoc}
                        {/* the warehouse, because two locations of one customer can be
                            spelt the same and only this says which one was picked */}
                        {r.warehouseName ? <div style={{ fontSize: 10, color: 'var(--i3)' }}>🏭 {r.warehouseName}</div> : null}
                      </td>
                      <td style={{ fontSize: 11 }}>{r.poNum}</td>
                      <td style={{ fontSize: 11 }}>{fmtDate(r.poDate)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{dash(r.poQty)}</td>
                      <td style={{ fontSize: 11, fontWeight: 600, color: 'var(--g)', textAlign: 'center' }}>{getUOM(r.dispatchForm)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'normal' }}>
                        <div style={{ fontWeight: 600, color: belowMinimum(pm, r.poQty) ? 'var(--red)' : undefined }} aria-label={`Confirm rate for ${r.spec}`}>{rate > 0 ? '₹' + rate.toFixed(2) : '-'}</div>
                        <PriceNote spec={r.spec} pm={pm} rate={rate} nudge={priceNudge(pm, r.poQty, r.poPrice)} poBelow={poBelow(r.poPrice, rate) || belowMinimum(pm, r.poQty)} prices={mods.prices} sales={mods.sales} />
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: poBelow(r.poPrice, rate) ? 'var(--red)' : 'var(--blu)' }} aria-label={`Confirm PO price for ${r.spec}`}>
                        {num(r.poPrice) > 0 ? '₹' + num(r.poPrice).toFixed(2) : '-'}
                      </td>
                      {repPo && <td style={{ textAlign: 'right' }} aria-label={`Confirm FG for ${r.spec}`}>{num(r.fgQty) > 0 ? dash(r.fgQty) : '—'}</td>}
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{rate > 0 ? rupees(base) : '-'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--g)' }}>{rate > 0 ? rupees(withGst(base)) : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
              {/* Issues 3.0 §5: the grand total is stated twice — without GST and with
                  GST — with the tax between them, so both figures are read off directly. */}
              <tfoot>
                {(() => {
                  const base = selPO.reduce((t, r) => t + num(r.poQty) * orderPrice(r.spec, r.poQty, mods.prices), 0);
                  return (
                    <>
                      <tr>
                        <td colSpan={repPo ? 14 : 13} style={{ textAlign: 'right', fontWeight: 700 }}>Grand Total (without GST)</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{rupees(base)}</td>
                      </tr>
                      <tr>
                        <td colSpan={repPo ? 14 : 13} style={{ textAlign: 'right', fontWeight: 600, color: 'var(--i3)' }}>GST @ {GST_PCT}%</td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--i3)' }}>{rupees(withGst(base) - base)}</td>
                      </tr>
                      <tr>
                        <td colSpan={repPo ? 14 : 13} style={{ textAlign: 'right', fontWeight: 700 }}>Grand Total (with {GST_PCT}% GST)</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--g)' }}>{rupees(withGst(base))}</td>
                      </tr>
                    </>
                  );
                })()}
              </tfoot>
            </table>
          </div>
          <div className="act">
            <button className="btn btn-s" onClick={() => setStep(2)} disabled={busy}>← Back</button>
            {/* 30.09 PE3: from a rep's PO the last step is the push the Superstar was asked to make */}
            <button className="btn btn-g" onClick={submit} disabled={busy}>{busy ? 'Writing…' : (repPo ? '🚀 Push to OAB' : '✓ Add to OAB')}</button>
          </div>
        </div>
      )}

      {step === 4 && added && (
        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>✅</div>
          <div style={{ fontSize: 14, color: 'var(--g)', fontWeight: 600, marginBottom: 14 }}>
            {added.count} row{added.count > 1 ? 's' : ''} added &nbsp;·&nbsp; SO{added.count > 1 ? 's' : ''}:{' '}
            <span className="so-pill">{added.first}</span>{added.count > 1 ? <> → <span className="so-pill">{added.last}</span></> : null}
          </div>
          {shortages.length > 0 && (
            <div className="al al-r" style={{ textAlign: 'left', margin: '0 auto 14px', maxWidth: 640, fontSize: 12 }}>
              <b>⚠ Low stock on {shortages.length} item{shortages.length > 1 ? 's' : ''}{filmShort ? ', including film' : ''}.</b>{' '}
              {filmShort
                ? <>This sale order cannot be processed until the film is in.</>
                : <>Stores &amp; Super Admin have been alerted.</>}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn btn-g" onClick={reset}>+ New PO</button>
            <button className="btn btn-s" onClick={() => nav('/oab?sheet=SF')}>View OAB →</button>
          </div>
        </div>
      )}

      {allocRows && (
        <FgAllocModal rows={allocRows} busy={busy} onConfirm={applyAlloc} onCancel={() => setAllocRows(null)} />
      )}
    </div>
  );
}
