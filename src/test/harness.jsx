import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth.jsx';
import { DataProvider, KEY_TO_ID } from '../data.jsx';

const ID_TO_KEY = Object.fromEntries(Object.entries(KEY_TO_ID).map(([k, v]) => [v, k]));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function res(status, body, json = true) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (h) => (h.toLowerCase() === 'content-type' ? (json ? 'application/json' : 'text/plain') : null) },
    json: async () => body,
    text: async () => (json ? JSON.stringify(body) : String(body ?? '')),
  };
}

function findRow(oab, so) {
  for (const k of ['SF', 'OT']) {
    const hit = ((oab.OAB && oab.OAB[k]) || []).find((r) => r.so === so);
    if (hit) return hit;
  }
  return null;
}

/**
 * Installs a fetch mock that serves the 8 module blobs from `modules` and records
 * every write into `saved`. It models the backend's optimistic-lock `version`
 * (GET/POST on /rest), the `/api/seq/{type}` allocator, and the Phase-1 granular
 * module-1 endpoints (sales-orders, invoices, oab-rows dispatch/close/reopen/stage).
 * Granular writes mutate `modules.oab` in place (so a follow-up reload reflects
 * them) and push { id:1, key:'oab', data:<blob snapshot>, endpoint, body } into
 * `saved`, so existing blob assertions keep working and tests can also assert the
 * page hit the new endpoint.
 *
 * Options: conflictOnce { [moduleId]: true } — the next /rest POST to that module
 * returns 409 once (simulating a concurrent writer).
 */
export function installFetch(modules, { conflictOnce = {}, forbidRead = {}, failRead = {}, role = 'user', user = 'superstar', meRole = null, meUnauthorized = false, hr = null, mustChangePassword = false, tasks = null } = {}) {
  const saved = [];
  const versions = {};
  Object.entries(KEY_TO_ID).forEach(([key, id]) => { versions[id] = modules[key] != null ? 1 : 0; });
  const pendingConflict = { ...conflictOnce };

  const record = (id, endpoint, body) => {
    versions[id] = (versions[id] || 0) + 1;
    saved.push({ id, key: ID_TO_KEY[id], data: JSON.parse(JSON.stringify(modules[ID_TO_KEY[id]])), endpoint, body });
  };
  const recordOab = (endpoint, body) => record(1, endpoint, body);
  const findPo = (pur, poNum) => (pur.pos || []).find((p) => p.poNum === poNum);

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};

    if (u.includes('/api/auth/login')) return res(200, { token: 't', username: user, role, mustChangePassword });
    if (u.includes('/api/auth/me')) {
      if (meUnauthorized) return res(401, { error: 'Not authenticated' });   // invalid/expired token
      return res(200, { username: user, role: meRole || role, mustChangePassword }); // server-authoritative role + forced-change flag
    }

    // The server's role list (UserAdminController.ROLE_ORDER) — superadmin-only there too.
    if (u.includes('/api/admin/users/roles')) {
      if (role !== 'superadmin') return res(403, { error: 'Forbidden' });
      return res(200, ['superadmin', 'user', 'padmin', 'plant', 'qc', 'pm', 'scrap', 'purchase', 'sadmin', 'quote',
        'sales', 'hr', 'planner', 'stores', 'ppc', 'mis', 'plan', 'jss',
        'u1', 'u2', 'account', 'dispatch', 'employee', 'coordinator'].map((r) => ({ role: r })));
    }

    if (u.includes('/api/seq/')) {
      const type = u.split('/api/seq/')[1].split(/[?#]/)[0].toUpperCase();
      const sample = { SO: '26/401', INV: 'BL/26-27/223', PO: 'BLM/PUR/2026-2027/1' };
      return res(200, { type, number: sample[type] || 'SEQ-1' });
    }

    // ── Phase-1 granular module-1 endpoints ──
    if (u.includes('/api/sales-orders') && method === 'POST') {
      const oab = modules.oab || (modules.oab = { OAB: { SF: [], OT: [] }, INV_REG: [], lastSO: { y: '26', n: 0 }, lastInvNo: 0 });
      if (!oab.OAB) oab.OAB = { SF: [], OT: [] };
      if (!oab.lastSO) oab.lastSO = { y: '26', n: 0 };
      let mx = num(oab.lastSO.n);
      ['SF', 'OT'].forEach((k) => (oab.OAB[k] || []).forEach((r) => {
        const m = /^(\d{2})\/(\d+)$/.exec(String(r.so || '')); if (m) mx = Math.max(mx, parseInt(m[2], 10));
      }));
      const y = oab.lastSO.y || '26';
      const created = [];
      (body.items || []).forEach((it) => {
        mx += 1;
        const so = `${y}/${mx}`;
        const sheet = it.jobType === 'StayFresh' ? 'SF' : 'OT';
        if (!oab.OAB[sheet]) oab.OAB[sheet] = [];
        const mxSno = oab.OAB[sheet].reduce((m, r) => Math.max(m, parseInt(r.sno, 10) || 0), 0);
        oab.OAB[sheet].push({
          ...it, so, sno: mxSno + 1, customer: body.customer, dispLoc: body.dispLoc,
          poNum: body.poNum, poDate: body.poDate, poExp: body.poExp,
          invDisp: 0, manDisp: 0, fg: 0, stage: '', closed: false,
        });
        oab.lastSO.n = mx;
        created.push(so);
      });
      recordOab('/api/sales-orders', body);
      return res(201, { created });
    }

    // Persist the packing list onto a SAVED invoice — must be matched before the
    // generic /api/invoices POST below (substring overlap).
    if (u.includes('/api/invoices/packing-list') && method === 'POST') {
      const entry = ((modules.oab && modules.oab.INV_REG) || []).find((e) => e.no === body.no);
      if (!entry) return res(404, { status: 404, message: 'No invoice ' + body.no + ' in the register' });
      entry.packingList = body.packingList || [];
      recordOab('/api/invoices/packing-list', body);
      return res(200, { no: body.no, items: (body.packingList || []).length });
    }

    // 23.12: Bloomflex's transport cost on a saved invoice — refused where freight was
    // billed to the customer (Module1Service.setBloomflexFreight). Before the generic POST.
    if (u.includes('/api/invoices/bloomflex-freight') && method === 'POST') {
      const entry = ((modules.oab && modules.oab.INV_REG) || []).find((e) => e.no === body.no);
      if (!entry) return res(404, { status: 404, message: 'No invoice ' + body.no + ' in the register' });
      const h = entry.header || (entry.header = {});
      if (!/^\s*bloomflex\s*$/i.test(String(h.freightBorneBy || '')) && num(h.freight) > 0) {
        return res(409, { status: 409, message: 'Invoice ' + body.no + ' billed freight to the customer' });
      }
      h.freight = num(body.freight); h.freightBorneBy = 'Bloomflex';
      recordOab('/api/invoices/bloomflex-freight', body);
      return res(200, { no: body.no, freight: h.freight, freightBorneBy: 'Bloomflex' });
    }

    // 27.11 Dispatches: mark an invoice Opened — matched before the generic POST.
    if (u.includes('/api/invoices/open') && method === 'POST') {
      const entry = ((modules.oab && modules.oab.INV_REG) || []).find((e) => e.no === body.no);
      if (!entry) return res(404, { status: 404, message: 'No invoice ' + body.no });
      entry.opened = true; entry.openedBy = user; entry.openedAt = '2026-11-27T10:00:00';
      recordOab('/api/invoices/open', body);
      return res(200, { no: body.no, opened: true, openedBy: user, openedAt: entry.openedAt });
    }

    if (u.includes('/api/invoices') && method === 'POST') {
      const oab = modules.oab;
      const prices = modules.prices || {};
      const no = `BL/26-27/${num(oab.lastInvNo) + 1}`;
      let amount = 0, margin = 0, totalQty = 0;
      const items = [];
      (body.lines || []).forEach((ln) => {
        const qty = num(ln.qty), rate = num(ln.rate);
        amount += qty * rate; totalQty += qty;
        const cost = (prices[ln.spec] && num(prices[ln.spec].costPrice)) || 0;
        margin += (rate - cost) * qty;
        const row = findRow(oab, ln.so);
        if (row) { row.invDisp = num(row.invDisp) + (num(ln.balanceQty) || qty); if (num(ln.fgToUse) > 0) row.fg = Math.max(0, num(row.fg) - num(ln.fgToUse)); }
        items.push({ spec: ln.spec, jobName: ln.jobName, rate, qty, dispatchForm: ln.dispatchForm });
      });
      const h = body.header || {};
      const entry = {
        no, date: h.date || h.ivDt, po: h.po, customer: h.customer, qty: totalQty, amount, margin, items,
        packingList: body.packingList || [], pos: h.placeOfSupply, billingAddr: h.billingAddr,
        shipAddr: h.shippingAddr, contact: h.contactPerson, contactNo: h.contactNo, dispLoc: h.placeOfSupply, header: { ...h },
      };
      if (!Array.isArray(oab.INV_REG)) oab.INV_REG = [];
      oab.INV_REG.unshift(entry);
      oab.lastInvNo = num(oab.lastInvNo) + 1;
      recordOab('/api/invoices', body);
      return res(201, { no, qty: totalQty, amount, margin, gst: {}, entry });
    }

    // GET /api/oab-rows?sheet=SF&open=true — the normalized read the OAB board now
    // uses instead of the whole `oab` blob. Derives rows from the seeded module and
    // returns each as { payload:<row JSON> }, mirroring the real endpoint's SELECT *.
    if (u.includes('/api/oab-rows') && method === 'GET') {
      const oab = modules.oab || { OAB: { SF: [], OT: [] } };
      const sheetM = /[?&]sheet=([^&]+)/.exec(u);
      const openM = /[?&]open=([^&]+)/.exec(u);
      const wantSheet = sheetM ? decodeURIComponent(sheetM[1]) : null;
      const wantOpen = openM ? openM[1] === 'true' : null;
      const out = [];
      (wantSheet ? [wantSheet] : ['SF', 'OT']).forEach((sh) =>
        (((oab.OAB && oab.OAB[sh]) || [])).forEach((r) => {
          if (wantOpen === true && r.closed) return;
          if (wantOpen === false && !r.closed) return;
          out.push({ so: r.so, sheet: sh, closed: !!r.closed, payload: JSON.stringify(r) });
        }));
      return res(200, out);
    }

    // 30.09 §QC: POST /api/oab-rows/sync-spec — a JSS edit's identity copied onto every
    // OAB row on that spec (trim, case-insensitive), non-blank fields only. Must sit
    // before the generic /api/oab-rows/ branch below (substring overlap).
    if (u.includes('/api/oab-rows/sync-spec') && method === 'POST') {
      const oab = modules.oab || { OAB: { SF: [], OT: [] } };
      const key = (v) => String(v == null ? '' : v).trim().toUpperCase();
      let updated = 0;
      ['SF', 'OT'].forEach((sh) => (((oab.OAB && oab.OAB[sh]) || [])).forEach((r) => {
        const j = (body.specs || []).find((x) => key(x.spec) && key(x.spec) === key(r.spec));
        if (!j) return;
        let dirty = false;
        ['customer', 'subBrand', 'jobName', 'dispatchForm', 'jobType'].forEach((f) => {
          const v = String(j[f] == null ? '' : j[f]).trim();
          if (v && r[f] !== v) { r[f] = v; dirty = true; }
        });
        if (dirty) updated += 1;
      }));
      if (updated && modules.oab) recordOab('/api/oab-rows/sync-spec', body);
      else saved.push({ endpoint: '/api/oab-rows/sync-spec', body });
      return res(200, { updated });
    }

    if (u.includes('/api/oab-rows/')) {
      const oab = modules.oab;
      const row = findRow(oab, body.so);
      if (u.includes('/dispatch')) {
        if (row) {
          if (num(body.addQty) > 0) {
            if (!Array.isArray(row.manDispLog)) row.manDispLog = [];
            row.manDispLog.push({ date: '2026-07-31', invNo: (body.invNo || '').trim(), qty: num(body.addQty) });
            row.manDisp = num(row.manDisp) + num(body.addQty);
          }
          if (body.fg != null) row.fg = num(body.fg);
          if (body.stage) row.stage = body.stage;
        }
        recordOab('/api/oab-rows/dispatch', body);
        return res(200, { so: body.so, manDisp: row ? num(row.manDisp) : 0 });
      }
      if (u.includes('/close')) {
        if (row) { const disp = num(row.invDisp) + num(row.manDisp); row.closed = true; row.closedDate = '2026-07-31'; row.shortClosed = disp < num(row.poQty); }
        recordOab('/api/oab-rows/close', body);
        return res(200, { so: body.so, closed: true });
      }
      if (u.includes('/reopen')) {
        if (row) { row.closed = false; row.shortClosed = false; }
        recordOab('/api/oab-rows/reopen', body);
        return res(200, { so: body.so, closed: false });
      }
      if (u.includes('/stage')) {
        if (row) row.stage = body.stage || '';
        recordOab('/api/oab-rows/stage', body);
        return res(200, { so: body.so, stage: row ? row.stage : '' });
      }
    }

    // ── Phase-2 granular purchase (module 6) endpoints ──
    if (u.includes('/api/purchase-orders')) {
      const pur = modules.purchase || (modules.purchase = { asl: [], pos: [], priceHistory: [], counter: 0, itemsExtra: [] });
      if (!Array.isArray(pur.pos)) pur.pos = Array.isArray(pur.po) ? pur.po : [];
      if (!Array.isArray(pur.priceHistory)) pur.priceHistory = [];
      const status = (po) => {
        const all = (po.items || []).every((i) => num(i.receivedQty) >= num(i.qty));
        const any = (po.items || []).some((i) => num(i.receivedQty) > 0);
        return all ? 'Closed' : any ? 'Partial' : 'Open';
      };
      // ── Issues 30.09 (CONTRACTS §9-§11): link a stores GRN, backfill, cancel ──
      if (u.includes('/link-grn')) {
        const po = findPo(pur, body.poNum);
        const booked = (modules.storeGrns || []).some((g) => g.grnNo === body.grnNo
          && String(g.poNum || '').trim().toUpperCase() === String(body.poNum || '').trim().toUpperCase());
        if (!po || !booked) return res(400, { message: `GRN ${body.grnNo} was not booked by the stores desk against PO ${body.poNum}` });
        if (po.status === 'Cancelled') return res(400, { message: `${body.poNum} was cancelled` });
        if (!Array.isArray(po.receipts)) po.receipts = [];
        let rec = po.receipts.find((r) => r.ref === body.grnNo);
        if (!rec) { rec = { date: '2026-07-31', ref: body.grnNo, source: 'stores' }; po.receipts.push(rec); }
        Object.assign(rec, { linked: true, linkedBy: user, linkedAt: '2026-07-31' }, body.receiptImage ? { image: body.receiptImage } : {});
        po.grnRef = body.grnNo;
        record(6, '/api/purchase-orders/link-grn', body);
        return res(200, { poNum: po.poNum, status: po.status, grnRef: po.grnRef });
      }
      if (u.includes('/sync-stores')) {
        record(6, '/api/purchase-orders/sync-stores', body);
        return res(200, { synced: 0 });
      }
      if (u.includes('/cancel')) {
        const po = findPo(pur, body.poNum);
        if (po) Object.assign(po, { status: 'Cancelled', cancelled: true, cancelledDate: '2026-07-31', cancelReason: body.reason || '' });
        record(6, '/api/purchase-orders/cancel', body);
        return res(200, { poNum: body.poNum, status: 'Cancelled' });
      }
      if (u.includes('/grn')) {
        const po = findPo(pur, body.poNum);
        if (po) {
          (po.items || []).forEach((it, idx) => {
            const already = num(it.receivedQty); const bal = Math.max(0, num(it.qty) - already);
            let v = num(body.qty && body.qty[idx]); if (v < 0) v = 0; if (v > bal) v = bal; it.receivedQty = already + v;
          });
          po.status = status(po); po.grnRef = body.grnRef; po.actualReceiptDate = '2026-07-31';
          po.manualClosed = false; po.closedDate = po.status === 'Closed' ? '2026-07-31' : '';
          if (!Array.isArray(po.receipts)) po.receipts = [];
          po.receipts.push({ date: '2026-07-31', ref: body.grnRef });
        }
        record(6, '/api/purchase-orders/grn', body);
        return res(200, { poNum: body.poNum, status: po ? po.status : 'Open' });
      }
      if (u.includes('/close')) {
        const po = findPo(pur, body.poNum); if (po) { po.status = 'Closed'; po.manualClosed = true; po.closedDate = '2026-07-31'; }
        record(6, '/api/purchase-orders/close', body); return res(200, { poNum: body.poNum, status: 'Closed' });
      }
      if (u.includes('/reopen')) {
        const po = findPo(pur, body.poNum); if (po) { po.status = status(po); po.manualClosed = false; po.closedDate = ''; }
        record(6, '/api/purchase-orders/reopen', body); return res(200, { poNum: body.poNum, status: po ? po.status : 'Open' });
      }
      if (u.includes('/pay')) {
        const po = findPo(pur, body.poNum); if (po) { po.paymentStatus = 'Paid'; po.paymentDate = '2026-07-31'; }
        record(6, '/api/purchase-orders/pay', body); return res(200, { poNum: body.poNum, paymentStatus: 'Paid' });
      }
      if (u.includes('/unpay')) {
        const po = findPo(pur, body.poNum); if (po) { po.paymentStatus = 'Unpaid'; po.paymentDate = ''; }
        record(6, '/api/purchase-orders/unpay', body); return res(200, { poNum: body.poNum, paymentStatus: 'Unpaid' });
      }
      if (method === 'POST') {           // create PO
        const n = num(pur.counter) + 1;
        const poNum = `BLM/PUR/2026-2027/${n}`;
        const gst = num(body.gstPercent);
        // 29.09: the line carries its item's identity (code, material, sub-group, speciality).
        const built = (body.items || []).map((it) => ({
          itemCode: it.itemCode || '', item: it.item, materialType: it.materialType || '', subGroup: it.subGroup || '', specialty: it.specialty || '',
          unit: it.unit, qty: num(it.qty), rate: num(it.rate), amount: num(it.qty) * num(it.rate), receivedQty: 0,
        }));
        const sub = built.reduce((s, i) => s + i.amount, 0);
        const total = sub + sub * gst / 100;
        pur.pos.unshift({ poNum, poDate: '2026-07-31', supplier: body.supplier, items: built, totalAmount: total, expectedDelivery: body.expectedDelivery || '', gstPercent: gst, status: 'Open', grnRef: '', actualReceiptDate: '', closedDate: '', manualClosed: false, receipts: [], paymentStatus: 'Unpaid', paymentDate: '', notes: body.notes || '', createdBy: 'purchase' });
        pur.counter = n;
        built.forEach((i) => pur.priceHistory.push({ supplier: body.supplier, item: i.item, rate: i.rate, date: '2026-07-31', poNum }));
        record(6, '/api/purchase-orders', body);
        return res(201, { poNum, totalAmount: total });
      }
      return res(200, (modules.purchase && modules.purchase.pos) || []);   // GET
    }

    // Superadmin observability endpoints (normalized rollups + audit trail + resync).
    if (u.includes('/api/summary') && method === 'GET') {
      const oab = modules.oab || {};
      const count = (pred) => ['SF', 'OT'].reduce((n, k) => n + ((oab.OAB && oab.OAB[k]) || []).filter(pred).length, 0);
      return res(200, {
        customers: (modules.customers || []).length,
        specs: (modules.jss || []).length,
        suppliers: ((modules.purchase && modules.purchase.asl) || []).length,
        specsPriced: Object.keys(modules.prices || {}).length,
        oabRowsOpen: count((r) => !r.closed),
        oabRowsClosed: count((r) => r.closed),
        invoices: ((oab.INV_REG) || []).length,
        invoicedAmount: ((oab.INV_REG) || []).reduce((s, i) => s + num(i.amount), 0),
        byCustomer: [],
      });
    }
    if (u.includes('/api/audit') && method === 'GET') {
      return res(200, [
        { id: 2, entity_type: 'INVOICE', entity_id: 'BL/26-27/1', action: 'CREATE', actor: 'superstar', ts: '2026-08-10T10:05:00', details: '{"qty":100}' },
        { id: 1, entity_type: 'SALES_ORDER', entity_id: '26/1', action: 'CREATE', actor: 'superstar', ts: '2026-08-10T10:00:00', details: '{"poQty":1000}' },
      ]);
    }
    if (u.includes('/api/admin/resync') && method === 'POST') {
      return res(200, { status: 'ok', resynced: 8 });
    }
    // GET /api/invoices — the normalized invoice register the Invoice screen now reads.
    // Each row carries `payload` = the exact INV_REG entry (newest first), like the API.
    if (u.includes('/api/invoices') && method === 'GET') {
      const regList = (modules.oab && modules.oab.INV_REG) || [];
      return res(200, regList.map((e) => ({
        id: e.no, inv_no: e.no, inv_date: e.date, po: e.po, customer: e.customer,
        qty: e.qty, amount: e.amount, margin: e.margin, items: e.items || [],
        // 27.11 Dispatches: the open / not-opened status travels with each row.
        opened: !!e.opened, openedBy: e.openedBy || null, openedAt: e.openedAt || null,
        payload: JSON.stringify(e),
      })));
    }

    // ── HRMS task desk (/api/tasks/**) — served from the `tasks` fixture. Without one the
    // login is simply not linked to an employee (GET /me → {linked:false}).
    if (u.includes('/api/tasks/')) {
      const path = u.split('/api/tasks/')[1].split('?')[0];
      const t = tasks || {};
      if (method === 'GET') {
        if (path === 'me') return res(200, t.me || { linked: false });
        if (path === 'board') return t.board ? res(200, t.board) : res(403, { message: 'Your login is not linked to an employee record yet' });
        if (path === 'score' || /^team\/\d+\/score$/.test(path) || /^admin\/employees\/\d+\/score$/.test(path)) {
          if (t.scoreCalls) t.scoreCalls.push(path + (u.includes('?') ? '?' + u.split('?')[1] : ''));
          return res(200, t.score || { from: '2026-12-14', to: '2026-12-20', rows: [], total: { due: 0 } });
        }
        if (path === 'team') return res(200, t.team || { reportees: [], delegated: [] });
        if (path === 'coordinator') return t.coordinator ? res(200, t.coordinator) : res(403, { message: 'forbidden' });
        if (path === 'goals') return t.goals ? res(200, t.goals) : res(403, { message: 'You are not set up for the 12-week goals' });
        if (path === 'goals/week') return res(200, t.weekCard || { week: 1, tactics: [] });
        if (path === 'admin/employees') return t.adminEmployees ? res(200, t.adminEmployees) : res(403, { message: 'forbidden' });
        if (/^admin\/employees\/\d+$/.test(path)) {
          const id = Number(path.split('/')[2]);
          return res(200, (t.adminEmployee && t.adminEmployee[id]) || { employee: { id, goalEligible: false }, tasks: [], scores: {}, goals: { eligible: false, cycle: null, history: [] } });
        }
        return res(404, { message: 'No route ' + path });
      }
      saved.push({ tasksPath: path, method, body });
      if (path === 'done') {
        const r = t.doneResponse || { onTime: true, delayMin: 0, message: 'Wow you completed this task on time today' };
        if (t.board) {
          const mark = (o) => (o.taskId === body.taskId && o.dueDate === body.dueDate
            ? { ...o, status: r.onTime ? 'DONE_ON_TIME' : 'DONE_LATE', onTime: r.onTime, delayMin: r.delayMin, canMark: false } : o);
          t.board = { ...t.board, todays: (t.board.todays || []).map(mark), overdue: (t.board.overdue || []).filter((o) => !(o.taskId === body.taskId && o.dueDate === body.dueDate)) };
        }
        return res(200, r);
      }
      if (path === 'delegate') return res(201, { id: 9001, ...body, typeLabel: body.adhoc ? 'Delegated ad hoc' : 'Delegated', status: 'ACTIVE' });
      if (path === 'goals/week') return res(200, t.goals || {});
      if (/^admin\/employees\/\d+\/goal$/.test(path)) return res(200, { eligible: !!body.eligible, cycle: body.eligible ? { startDate: body.startDate, currentWeek: 1, endDate: '2027-03-07' } : null, goals: [], history: [] });
      return res(200, t.goals || { ok: true });
    }

    // ── HR (/api/hr/**) — served from the `hr` fixture when a test supplies one.
    // Without a fixture every HR call 403s, which is what a non-HR role really sees.
    if (u.includes('/api/hr/')) {
      if (!hr) return res(403, { error: 'forbidden' });
      // Mirror HrExitService.exitCheck: the equipment, the logins, the live tasks and who in
      // the department can take them; the letters unlock only when every answer is yes.
      const GONE = ['Left', 'Resigned', 'Terminated', 'Inactive'];
      const exitCheckOf = (id) => {
        const emp = (hr.employees || []).find((e) => e.id === id) || {};
        return {
          employee: emp, assets: emp.assets || [], access: emp.access || [], login: { username: emp.loginUsername || null },
          tasks: (hr.tasks || []).filter((x) => x.employeeId === id && x.status !== 'CANCELLED'),
          reassignTo: (hr.employees || []).filter((e) => e.id !== id && e.departmentId === emp.departmentId && !GONE.includes(e.status)),
          allClear: [...(emp.assets || []).map((a) => a.returned), ...(emp.access || []).map((a) => a.disabled)].every(Boolean),
          // Dec 25: who still reports to this person, and whose peer they are — each with who can take over
          reportees: (hr.employees || []).filter((e) => e.reportingManagerId === id && !GONE.includes(e.status)).map((e) => ({
            id: e.id, empCode: e.empCode, fullName: e.fullName, department: e.department, designation: e.designation,
            options: (hr.employees || []).filter((o) => o.id !== id && o.id !== e.id && /manager|head|director/i.test(String(o.designation || '')) && !GONE.includes(o.status)),
          })),
          peerOf: (hr.employees || []).filter((e) => e.peerEmployeeId === id && !GONE.includes(e.status)).map((e) => ({
            id: e.id, empCode: e.empCode, fullName: e.fullName, department: e.department, designation: e.designation,
            options: (hr.employees || []).filter((o) => o.id !== id && o.id !== e.id && o.departmentId === e.departmentId && !GONE.includes(o.status)),
          })),
          // Dec 25: a sales employee's lead lines (hr.salesBook[id]) and who can take them
          ...(hr.salesBook && hr.salesBook[id] ? { sales: { linked: true, matchedBy: 'linked', ...hr.salesBook[id] } } : {}),
        };
      };
      const compOffsOf = (id) => {
        const emp = (hr.employees || []).find((e) => e.id === id) || {};
        const given = (hr.leaveCredits || []).filter((c) => c.employeeId === id && c.code === 'CO');
        const credited = given.reduce((t, c) => t + Number(c.days || 0), 0);
        const taken = (hr.compOffTaken || []).filter((t) => t.employeeId === id);
        const used = taken.reduce((t, c) => t + Number(c.days || 0), 0);
        return { employee: { id, empCode: emp.empCode, fullName: emp.fullName, department: emp.department, designation: emp.designation, reportingManager: emp.reportingManager || null },
          given, taken, credited, takenDays: used, available: credited - used };
      };
      const applyAnswers = (id, b) => {
        hr.employees = (hr.employees || []).map((e) => (e.id !== id ? e : {
          ...e,
          assets: (e.assets || []).map((a) => { const x = (b.assets || []).find((y) => y.id === a.id); return x ? { ...a, returned: x.returned } : a; }),
          access: (e.access || []).map((a) => { const x = (b.access || []).find((y) => y.id === a.id); return x ? { ...a, disabled: x.disabled } : a; }),
        }));
      };
      const path = u.split('/api/hr/')[1].split('?')[0];
      const query = Object.fromEntries(new URLSearchParams(u.includes('?') ? u.split('?')[1] : ''));

      if (method === 'GET') {
        if (path === 'dashboard') return res(200, hr.dashboard || {});
        // HR 2.0 reads (mirror HrController's new endpoints)
        if (path === 'overview') return res(200, (hr.employees || []).filter((e) => !['Left', 'Resigned', 'Terminated', 'Inactive'].includes(e.status)));
        if (path === 'increments') return res(200, hr.increments || []);
        if (path === 'bonus') return res(200, hr.bonus || []);
        if (path === 'advances') return res(200, (hr.advances || []).filter((a) => query.includeClosed || a.status !== 'Closed'));
        if (path === 'payroll') return res(200, hr.payroll || { month: query.month, runId: null, status: 'Preview', lines: [] });
        if (/^employees\/\d+\/salary-history$/.test(path)) return res(200, hr.salaryHistory || []);
        // HR salaries (Dec 2026): pay settings, leave additions, the attendance grid, the
        // salary run, APB and statutory dues — served from fixtures the tests supply.
        if (path === 'pay-settings') return res(200, hr.paySettings || { locations: [], holidays: [] });
        if (path === 'leave-credits') return res(200, (hr.leaveCredits || []).filter((c) => !query.employeeId || String(c.employeeId) === String(query.employeeId)));
        if (path === 'attendance') return res(200, hr.attendance || { month: query.month, days: [], employees: [] });
        if (path === 'salary-run') return res(200, hr.salaryRun || { month: query.month, label: query.month, daysInMonth: 30, lines: [], totals: {} });
        if (path === 'apb') return res(200, hr.apb || { year: Number(query.year), rows: [] });
        if (path === 'statutory') return res(200, hr.statutory || { year: Number(query.year), months: [], pfDue: 0, esiDue: 0, ptDue: 0 });
        if (/^statutory\/\d{4}-\d{2}$/.test(path)) return res(200, hr.statutoryMonth || { month: path.split('/')[1], rows: [] });
        if (/^documents\/\d+\/file$/.test(path)) return res(200, { id: Number(path.split('/')[1]), title: 'aadhaar.pdf', docType: 'Aadhaar', data: 'data:application/pdf;base64,AAAA' });
        if (path === 'meta') {
          return res(200, hr.meta || {
            statuses: ['Active', 'On Notice', 'Inactive', 'Resigned', 'Terminated', 'On Leave', 'Left'],
            employmentTypes: ['Permanent', 'Casual', 'Intern', 'Training'], genders: ['Male', 'Female', 'Other'],
            workLocations: ['Unit 1', 'Unit 2', 'Head Office'],
            leftReasons: ['Served notice period', 'Absconding', 'Asked to leave'],
            docTypes: ['Aadhaar', 'PAN', 'Previous employment', 'Bank statement'],
          });
        }
        if (path === 'employees') {
          let list = hr.employees || [];
          if (query.q) list = list.filter((e) => [e.fullName, e.empCode].some((v) => String(v || '').toLowerCase().includes(query.q.toLowerCase())));
          if (query.status) list = list.filter((e) => e.status === query.status);
          if (query.departmentId) list = list.filter((e) => String(e.departmentId) === String(query.departmentId));
          if (query.current) list = list.filter((e) => !['Left', 'Resigned', 'Terminated', 'Inactive'].includes(e.status));
          return res(200, list);
        }
        // Mirror HrController: default = active-only; includeInactive=1 lists all.
        // The Org management panels rely on includeInactive so a DEACTIVATED row
        // (which still owns its unique name) stays visible and re-enableable.
        const activeOnly = (list) => (query.includeInactive === '1' || query.includeInactive === 'true'
          ? list : list.filter((r) => r.active !== false));
        if (path === 'departments') return res(200, activeOnly(hr.departments || []));
        if (path === 'designations') return res(200, activeOnly(hr.designations || []).filter((d) => !query.departmentId || String(d.departmentId) === String(query.departmentId)));
        if (path === 'leave-types') return res(200, activeOnly(hr.leaveTypes || []));
        if (path === 'leave-requests') {
          let list = hr.leaveRequests || [];
          if (query.status) list = list.filter((r) => r.status === query.status);
          return res(200, list);
        }
        if (path === 'audit') return res(200, hr.audit || []);
        // HRMS (Dec 2026) reads
        if (path === 'manager-options') return res(200, hr.managerOptions || (hr.employees || []).filter((e) => /manager|head|director/i.test(String(e.designation || '')) && String(e.id) !== String(query.excludeId)));
        if (path === 'peer-options') return res(200, (hr.employees || []).filter((e) => String(e.departmentId) === String(query.departmentId) && String(e.id) !== String(query.excludeId) && !['Left', 'Resigned', 'Terminated', 'Inactive'].includes(e.status)));
        if (path === 'tasks') return res(200, (hr.tasks || []).filter((x) => x.status !== 'CANCELLED' && (!query.employeeId || String(x.employeeId) === String(query.employeeId))));
        if (/^employees\/\d+\/exit-check$/.test(path)) return res(200, hr.exitCheck || exitCheckOf(Number(path.split('/')[1])));
        if (/^employees\/\d+\/comp-offs$/.test(path)) return res(200, compOffsOf(Number(path.split('/')[1])));
        if (/^employees\/\d+\/documents$/.test(path)) return res(200, hr.documents || []);
        // Mirror HrService.getEmployeeProfile: the list row + documents + leave data.
        if (/^employees\/\d+$/.test(path)) {
          const id = Number(path.split('/')[1]);
          const emp = (hr.employees || []).find((e) => e.id === id);
          if (!emp) return res(404, { error: 'No employee ' + id });
          return res(200, {
            ...emp,
            documents: hr.documents || [],
            leaveRequests: (hr.leaveRequests || []).filter((r) => r.employeeId === id),
            leaveBalance: hr.leaveBalance || [],
          });
        }
      }

      // Writes are recorded so tests can assert the request, then applied to the
      // fixture so a follow-up reload reflects them.
      saved.push({ hrPath: path, method, body });
      if (path === 'departments' && method === 'POST') {
        // Mirror HrService.createDepartment: the UNIQUE name is case-insensitive on
        // MySQL and held by INACTIVE rows too; Spring renders the reason as
        // {"message": "..."} (server.error.include-message=always).
        if ((hr.departments || []).some((d) => String(d.name).toLowerCase() === String(body.name || '').toLowerCase())) {
          return res(409, { message: `A department named '${body.name}' already exists` });
        }
        const row = { id: (hr.departments || []).length + 700, active: true, ...body };
        hr.departments = [...(hr.departments || []), row];
        return res(201, row);
      }
      if (path === 'employees' && method === 'POST') {
        // Mirror HrService.createEmployee's rejections so the UI's error handling is
        // exercised against the real contract, not a permissive stub. HR 2.0: the
        // employee code is generated when blank.
        if (!body.firstName) return res(400, 'First name is required');
        if (body.empCode && (hr.employees || []).some((e) => e.empCode === body.empCode)) {
          return res(409, `Employee ID '${body.empCode}' already exists`);
        }
        const n = (hr.employees || []).length + 1;
        const row = { id: (hr.employees || []).length + 900, empCode: body.empCode || ('EMP-' + String(n).padStart(4, '0')),
          fullName: `${body.firstName} ${body.lastName || ''}`.trim(), ...body, status: body.status || 'Active' };
        hr.employees = [...(hr.employees || []), row];
        return res(201, row);
      }
      if (/^employees\/\d+$/.test(path) && method === 'PUT') {
        const id = Number(path.split('/')[1]);
        hr.employees = (hr.employees || []).map((e) => (e.id === id ? { ...e, ...body, salary: body.salary ? { ...(e.salary || {}), ...body.salary } : e.salary } : e));
        return res(200, hr.employees.find((e) => e.id === id));
      }
      if (/^employees\/\d+\/exit$/.test(path)) {
        const id = Number(path.split('/')[1]);
        hr.employees = (hr.employees || []).map((e) => (e.id === id
          ? (body.left ? { ...e, status: 'Left', exitDate: body.lastWorkingDay, leftReason: body.leftReason } : { ...e, status: 'Active', exitDate: null, leftReason: null })
          : e));
        if (body.left && (hr.tasks || []).some((x) => x.employeeId === id && x.status !== 'CANCELLED') && !(body.reassign || []).length) {
          return res(400, { message: 'Reassign or cancel every task first' });
        }
        (body.reportees || []).forEach((r) => { hr.employees = hr.employees.map((e) => (e.id === r.employeeId ? { ...e, reportingManagerId: r.managerId } : e)); });
        (body.peers || []).forEach((r) => { hr.employees = hr.employees.map((e) => (e.id === r.employeeId ? { ...e, peerEmployeeId: r.noPeer ? null : r.peerId } : e)); });
        if (body.left && hr.salesBook && hr.salesBook[id]) {
          const given = new Map((body.salesLeads || []).map((l) => [l.key, l.repId]));
          if (hr.salesBook[id].lines.some((l) => !given.get(l.key))) return res(400, { message: 'Give every lead to another sales person first' });
          hr.salesBook[id] = { ...hr.salesBook[id], status: 'Left', lines: [] };
        }
        applyAnswers(id, body);
        (body.reassign || []).forEach((r) => {
          hr.tasks = (hr.tasks || []).map((x) => (x.id !== r.taskId ? x : r.cancel ? { ...x, status: 'CANCELLED' } : { ...x, employeeId: r.toEmployeeId }));
        });
        const emp = hr.employees.find((e) => e.id === id);
        return res(200, { ...emp, experienceYears: 2.4, experienceText: '2 years 5 months', clearance: exitCheckOf(id) });
      }
      if (/^employees\/\d+\/increments$/.test(path)) {
        const id = Number(path.split('/')[1]);
        const row = { id: 800 + (hr.salaryHistory || []).length, kind: 'INCREMENT', employeeId: id, ...body, ctc: body.revisedCtc, takeHome: body.revisedTakeHome, apb: body.revisedApb, monthlyCash: body.revisedCash };
        hr.salaryHistory = [...(hr.salaryHistory || []), row];
        return res(201, row);
      }
      if (/^employees\/\d+\/bonus$/.test(path)) {
        const id = Number(path.split('/')[1]);
        hr.bonus = (hr.bonus || []).map((b) => (b.employeeId === id ? { ...b, ...body, pending: Math.max(0, (body.annualBonus ?? b.annualBonus) - (b.paid || 0)) } : b));
        return res(200, hr.bonus.find((b) => b.employeeId === id) || { employeeId: id, ...body });
      }
      if (/^employees\/\d+\/documents$/.test(path) && method === 'POST') {
        const id = Number(path.split('/')[1]);
        const row = { id: 600 + (hr.documents || []).length, employeeId: id, docType: body.docType, title: body.title, hasFile: !!body.data };
        hr.documents = [...(hr.documents || []), row];
        const flag = body.docType === 'Aadhaar' ? 'aadhaar' : body.docType === 'PAN' ? 'pan' : body.docType === 'Previous employment' ? 'previousEmployment' : 'bankStatement';
        hr.employees = (hr.employees || []).map((e) => (e.id === id ? { ...e, docs: { ...(e.docs || {}), [flag]: true } } : e));
        return res(201, row);
      }
      if (path === 'advances' && method === 'POST') {
        const emp = (hr.employees || []).find((e) => e.id === Number(body.employeeId)) || {};
        const row = { id: 400 + (hr.advances || []).length, employeeId: body.employeeId, empCode: emp.empCode, fullName: emp.fullName,
          currentTakeHome: emp.salary ? emp.salary.takeHome : null, amount: body.amount, installments: body.installments,
          instalmentAmount: Math.round((body.amount / body.installments) * 100) / 100, repaid: 0, balance: body.amount,
          balanceInstalments: body.installments, takenOn: body.takenOn, note: body.note, status: 'Open' };
        hr.advances = [...(hr.advances || []), row];
        return res(201, row);
      }
      if (/^advances\/\d+$/.test(path) && method === 'PUT') {
        const id = Number(path.split('/')[1]);
        hr.advances = (hr.advances || []).map((a) => (a.id === id ? { ...a, ...body } : a));
        return res(200, hr.advances.find((a) => a.id === id));
      }
      if (path === 'payroll' && method === 'POST') {
        hr.payroll = { ...(hr.payroll || { lines: [] }), month: body.month, runId: 77, status: 'Draft' };
        hr.payroll.lines = (hr.payroll.lines || []).map((l, i) => ({ id: l.id || i + 1, ...l }));
        return res(201, hr.payroll);
      }
      if (/^payroll\/\d+\/lines\/\d+$/.test(path)) {
        if (hr.payroll && hr.payroll.status === 'Finalised') return res(409, { message: 'The salary run is finalised' });
        const lineId = Number(path.split('/')[3]);
        hr.payroll.lines = hr.payroll.lines.map((l) => {
          if (l.id !== lineId) return l;
          const n = { ...l, ...body, edited: true };
          n.netPayable = Math.max(0, (n.takeHome || 0) - (n.advanceDeduction || 0) - (n.canteenDeduction || 0) - (n.otherDeductions || 0) - (n.lopDeduction || 0) + (n.bonusIncluded || 0));
          return n;
        });
        return res(200, hr.payroll.lines.find((l) => l.id === lineId));
      }
      if (/^payroll\/\d+\/finalise$/.test(path)) {
        if (hr.payroll && hr.payroll.status === 'Finalised') return res(409, { message: 'Already finalised' });
        hr.payroll = { ...hr.payroll, status: 'Finalised' };
        return res(200, hr.payroll);
      }
      if (/^employees\/\d+\/status$/.test(path)) {
        const id = Number(path.split('/')[1]);
        hr.employees = (hr.employees || []).map((e) => (e.id === id ? { ...e, status: body.status } : e));
        return res(200, hr.employees.find((e) => e.id === id));
      }
      if (/^leave-requests\/\d+\/(approve|reject)$/.test(path)) {
        const id = Number(path.split('/')[1]);
        const status = path.endsWith('approve') ? 'Approved' : 'Rejected';
        hr.leaveRequests = (hr.leaveRequests || []).map((r) => (r.id === id ? { ...r, status } : r));
        return res(200, { id, status });
      }
      // HRMS writes
      if (/^employees\/\d+\/clearance$/.test(path)) {
        const id = Number(path.split('/')[1]);
        applyAnswers(id, body);
        return res(200, exitCheckOf(id));
      }
      if (path === 'leaves' && method === 'POST') {
        if (hr.bookLeaveError) return res(400, { message: hr.bookLeaveError });
        const emp = (hr.employees || []).find((e) => e.id === Number(body.employeeId)) || {};
        const row = { id: (hr.leaveRequests || []).length + 700, employeeId: emp.id, employeeName: emp.fullName, empCode: emp.empCode,
          leaveType: { CL: 'Casual Leave', EL: 'Earned Leave', LOP: 'Loss of Pay' }[body.kind], leaveCode: body.kind, fromDate: body.fromDate, toDate: body.toDate, days: 1, status: 'Approved', approver: 'hradmin' };
        hr.leaveRequests = [...(hr.leaveRequests || []), row];
        const key = body.kind === 'CL' ? 'clAvailable' : body.kind === 'EL' ? 'elAvailable' : null;
        if (key) hr.employees = (hr.employees || []).map((e) => (e.id === emp.id ? { ...e, [key]: (e[key] || 0) - 1, leavesRemaining: (e.leavesRemaining || 0) - 1 } : e));
        return res(201, row);
      }
      if (/^leave-requests\/\d+\/cancel$/.test(path)) {
        const id = Number(path.split('/')[1]);
        hr.leaveRequests = (hr.leaveRequests || []).map((r) => (r.id === id ? { ...r, status: 'Cancelled' } : r));
        return res(200, { id, status: 'Cancelled' });
      }
      if (/^tasks\/\d+$/.test(path) && method === 'PUT') {
        const id = Number(path.split('/')[1]);
        hr.tasks = (hr.tasks || []).map((x) => (x.id === id ? { ...x, ...body, frequencyLabel: body.frequency || x.frequencyLabel } : x));
        return res(200, hr.tasks.find((x) => x.id === id));
      }
      if (/^tasks\/\d+\/cancel$/.test(path)) {
        const id = Number(path.split('/')[1]);
        hr.tasks = (hr.tasks || []).map((x) => (x.id === id ? { ...x, status: 'CANCELLED' } : x));
        return res(200, { id, status: 'CANCELLED' });
      }
      if (path === 'tasks' && method === 'POST') {
        const row = { id: 3000 + (hr.tasks || []).length, kind: 'CHECKLIST', typeLabel: 'Checklist', status: 'ACTIVE', frequencyLabel: body.frequency, ...body };
        hr.tasks = [...(hr.tasks || []), row];
        return res(201, row);
      }
      // HR salaries writes — mirror HrSalaryService closely enough for the screens.
      if (path === 'attendance' && method === 'PUT') {
        if (hr.attendanceError) return res(409, { message: hr.attendanceError });
        const g = hr.attendance;
        (body.changes || []).forEach((c) => {
          const row = (g.employees || []).find((e) => e.employeeId === c.employeeId);
          if (!row) return;
          row.cells = { ...(row.cells || {}) };
          if (!c.status) delete row.cells[c.date];
          else if (['CL', 'EL', 'CO', 'LOP'].includes(c.status)) row.cells[c.date] = { leave: c.status, lop: c.status === 'LOP', leaveFrom: c.date, leaveTo: c.date };
          else row.cells[c.date] = { s: c.status, canteen: !!c.canteen, ot: c.otHours ?? null };
        });
        return res(200, g);
      }
      if (/^salary-run\/\d{4}-\d{2}\/pay$/.test(path) && method === 'POST') {
        const run = hr.salaryRun;
        run.lines = run.lines.map((l) => ((body.employeeIds || []).includes(l.employeeId) ? { ...l, status: 'Paid', paidOn: body.paidOn, canPay: false } : l));
        run.totals = { ...(run.totals || {}), paid: run.lines.filter((l) => l.status === 'Paid').length };
        return res(200, { ...run, paidNow: body.employeeIds });
      }
      if (/^salary-run\/\d{4}-\d{2}\/lines\/\d+$/.test(path) && method === 'PUT') {
        const empId = Number(path.split('/')[3]);
        const run = hr.salaryRun;
        run.lines = run.lines.map((l) => {
          if (l.employeeId !== empId) return l;
          const n = { ...l };
          if ('advance' in body) { n.advanceOverride = body.advance; n.advance = body.advance ?? l.advanceSuggested; }
          if ('tds' in body) { n.tdsOverride = body.tds; n.tds = body.tds ?? l.tdsDefault; }
          if ('arrears' in body) n.arrearsInput = body.arrears;
          n.totalDeductions = (n.pf || 0) + (n.esi || 0) + (n.pt || 0) + (n.canteen || 0) + (n.guestHouse || 0) + (n.advance || 0) + (n.tds || 0);
          n.netSalary = (n.subtotal || 0) - n.totalDeductions;
          return n;
        });
        return res(200, run);
      }
      if (/^salary-run\/\d{4}-\d{2}\/lines\/\d+\/undo$/.test(path) && method === 'POST') {
        const empId = Number(path.split('/')[3]);
        const run = hr.salaryRun;
        if (run) run.lines = run.lines.map((l) => (l.employeeId === empId ? { ...l, status: 'Unpaid', paidOn: null, canPay: true } : l));
        if (hr.attendance) hr.attendance = { ...hr.attendance, employees: hr.attendance.employees.map((r) => (r.employeeId === empId ? { ...r, locked: false } : r)) };
        return res(200, run || {});
      }
      // Client 26.12: take back every payment of the month (a trial run)
      if (/^salary-run\/\d{4}-\d{2}\/undo$/.test(path) && method === 'POST') {
        const run = hr.salaryRun;
        const paid = run ? run.lines.filter((l) => l.status === 'Paid').length : (hr.attendance ? hr.attendance.employees.filter((r) => r.locked).length : 0);
        if (!paid) return res(409, { message: 'No salary for this month is marked paid' });
        if (hr.statutoryPaidMonth) return res(409, { message: 'PF / ESI / PT for this month are already marked paid — take that back on HR Statutory Compliances first' });
        if (run) run.lines = run.lines.map((l) => (l.status === 'Paid' ? { ...l, status: 'Unpaid', paidOn: null, canPay: true } : l));
        if (hr.attendance) hr.attendance = { ...hr.attendance, employees: hr.attendance.employees.map((r) => ({ ...r, locked: false })) };
        return res(200, run || {});
      }
      if (path === 'leave-credits' && method === 'POST') {
        const emp = (hr.employees || []).find((e) => e.id === Number(body.employeeId)) || {};
        hr.leaveCredits = [{ id: 950 + (hr.leaveCredits || []).length, employeeId: emp.id, empCode: emp.empCode, fullName: emp.fullName, ...body, createdBy: 'hradmin' }, ...(hr.leaveCredits || [])];
        return res(200, emp);
      }
      if (path === 'statutory-payments' && method === 'POST') {
        hr.statutory = { ...hr.statutory, months: (hr.statutory.months || []).map((m) => (m.month !== body.payMonth ? m
          : { ...m, [body.kind.toLowerCase()]: { ...m[body.kind.toLowerCase()], due: 0, payment: { id: 1, kind: body.kind, paidOn: body.paidOn, reference: body.reference, amount: body.amount, payments: [{ id: 1, amount: body.amount, paidOn: body.paidOn, reference: body.reference }] } } })) };
        return res(200, hr.statutory);
      }
      if (/^employees\/\d+\/login$/.test(path) && method === 'POST') {
        const id = Number(path.split('/')[1]);
        const who = (hr.employees || []).find((e) => e.id === id) || {};
        const sales = /sales|marketing/i.test(String(who.department || ''));   // Dec 25: Sales / Marketing → a sales user
        hr.employees = (hr.employees || []).map((e) => (e.id === id ? { ...e, loginUsername: body.username, salesRepId: sales ? 'rep_' + id : null } : e));
        if (sales) return res(200, { username: body.username, exists: true, kind: 'sales', role: 'sales', personal: true });
        return res(200, { username: body.username, exists: true, role: body.password ? 'employee' : 'pm', personal: !!body.password });
      }
      if (path === 'leave-requests' && method === 'POST') {
        const row = { id: (hr.leaveRequests || []).length + 500, status: 'Pending', ...body };
        hr.leaveRequests = [...(hr.leaveRequests || []), row];
        return res(201, row);
      }
      return res(200, { ok: true });
    }

    if (u.includes('/api/auth/change-password')) {
      saved.push({ endpoint: '/api/auth/change-password', body });
      if (!body.currentPassword || !body.newPassword) return res(400, { error: 'missing' });
      if (body.currentPassword === 'wrong') return res(400, 'Current password is incorrect');
      return res(200, { ok: true });
    }

    // Production-planning masters + stock/notifications default to empty lists, so a page
    // that reads them on mount (MasterData — now embedded in the Super Admin Dashboard, §6)
    // renders cleanly without every test having to stub them.
    // The Item Master backs every JSS material / speciality / micron / film-width
    // dropdown now, so a test can seed it with `modules.masterItems` and the spec
    // form offers exactly those. Anything else under /api/master/ stays empty.
    // ── Issues 30.09: the stores desk's GRNs (CONTRACTS §8) and PO expected dates ──
    // `modules.storeGrns` is the GRN list; each entry may carry `units` (an array, as
    // GET /api/stores/grns/{id} returns them) — the list itself reports their COUNT.
    // A GRN booked against a PO moves that PO's received quantity and closes it when
    // everything ordered is in, the way the server now does.
    if (u.includes('/api/stores/grns')) {
      const grns = modules.storeGrns || (modules.storeGrns = []);
      const listRow = (g) => ({ ...g, units: Array.isArray(g.units) ? g.units.length : (g.units ?? 0) });
      const idM = /\/api\/stores\/grns\/(\d+)/.exec(u);
      if (method === 'GET' && idM) {
        const g = grns.find((x) => String(x.id) === idM[1]);
        return g ? res(200, { ...g, units: Array.isArray(g.units) ? g.units : [] }) : res(404, { message: 'No GRN ' + idM[1] });
      }
      if (method === 'GET') return res(200, grns.map(listRow));
      if (method === 'POST' && !u.includes('/purge')) {
        const id = grns.reduce((m, g) => Math.max(m, num(g.id)), 0) + 1;
        const grnNo = body.grnNo || `GRN/2026/${id}`;
        const byId = new Map((modules.masterItems || []).map((it) => [String(it.id), it]));
        const units = (body.lines || []).map((l, i) => {
          const it = byId.get(String(l.itemId)) || {};
          return { id: id * 100 + i, itemId: l.itemId, itemCode: it.code || '', itemName: it.name || '', qtyReceived: num(l.qty), uom: l.uom || it.uom || '', internalCode: l.internalCode || `BLMU-${id * 100 + i}`, parentUnitId: null };
        });
        const pur = modules.purchase;
        const po = body.poNum && pur && (pur.pos || []).find((p) => String(p.poNum).trim().toUpperCase() === String(body.poNum).trim().toUpperCase());
        if (po && po.status === 'Cancelled') return res(400, { message: `${po.poNum} was cancelled` });
        grns.unshift({ id, grnNo, poNum: po ? po.poNum : (body.poNum || ''), supplier: body.supplier, grnDate: body.grnDate || '2026-07-31', invoiceNo: body.invoiceNo || '', units });
        let poStatus = null;
        if (po) {
          units.forEach((un) => {
            const line = (po.items || []).find((ln) => String(ln.itemCode || '').toUpperCase() === String(un.itemCode).toUpperCase());
            if (line) line.receivedQty = num(line.receivedQty) + un.qtyReceived;
          });
          const all = (po.items || []).every((ln) => num(ln.receivedQty) >= num(ln.qty));
          const any = (po.items || []).some((ln) => num(ln.receivedQty) > 0);
          po.status = all ? 'Closed' : any ? 'Partial' : 'Open';
          if (po.status === 'Closed') po.closedDate = body.grnDate || '2026-07-31';
          if (!Array.isArray(po.receipts)) po.receipts = [];
          po.receipts.push({ date: body.grnDate || '2026-07-31', ref: grnNo, source: 'stores' });
          poStatus = po.status;
          versions[6] = (versions[6] || 0) + 1;
        }
        saved.push({ endpoint: '/api/stores/grns', body });
        return res(201, { id, grnNo, poNum: po ? po.poNum : body.poNum, poStatus, units: units.map((x) => ({ unitId: x.id, internalCode: x.internalCode })) });
      }
    }
    if (u.includes('/api/stores/po-eta')) {
      if (method === 'GET') return res(200, modules.storeEtas || []);
      saved.push({ endpoint: '/api/stores/po-eta', method, body });
      return res(200, { ok: true });
    }
    if (u.includes('/api/master/items')) return res(200, modules.masterItems || []);
    // Issues 26.10: the printing / lamination machines of the Specifications sheet
    if (u.includes('/api/master/machines')) return res(200, modules.masterMachines || []);
    if (u.includes('/api/master/')) return res(200, []);
    if (u.includes('/api/stock/alerts')) return res(200, []);
    if (u.includes('/api/notifications')) return res(200, []);

    if (u.includes('/rest/v1/oab_data')) {
      if (method === 'GET') {
        // Bulk read (id=in.(1,2,3,…)) — the SPA loads all modules in one request. It
        // SKIPS modules the role may not read (no per-row 403); a genuine read failure
        // 500s the whole request (mirrors OabDataController.get).
        const inM = /id=in\.\(([^)]*)\)/.exec(u);
        if (inM) {
          const ids = inM[1].split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
          if (ids.some((id) => failRead[id])) return res(500, { error: 'boom' });
          const out = [];
          ids.forEach((id) => {
            if (forbidRead[id]) return;                  // skipped, not 403
            const val = modules[ID_TO_KEY[id]];
            if (val != null) out.push({ id, data: JSON.stringify(val), version: versions[id] || 0 });
          });
          return res(200, out);
        }
        const m = /id=eq\.(\d+)/.exec(u);
        const id = m ? Number(m[1]) : 0;
        if (forbidRead[id]) return res(403, { error: 'forbidden' });   // single read: strict per-module 403
        if (failRead[id]) return res(500, { error: 'boom' });          // genuine server failure
        const val = modules[ID_TO_KEY[id]];
        if (val == null) return res(200, []);
        return res(200, [{ data: JSON.stringify(val), version: versions[id] || 0 }]);
      }
      const id = body.id;
      const key = ID_TO_KEY[id];
      if (pendingConflict[id]) {
        pendingConflict[id] = false;
        versions[id] = (versions[id] || 0) + 1;
        return res(409, { error: 'version conflict' });
      }
      const data = JSON.parse(body.data);
      if (key) modules[key] = data;
      versions[id] = (versions[id] || 0) + 1;
      saved.push({ id, key, data, version: versions[id], sentVersion: body.version });
      return res(201, { id, version: versions[id] });
    }
    return res(200, {});
  };
  return saved;
}

/** Render a screen inside Router + Auth + Data providers with seeded modules. */
export function renderApp(ui, { modules = {}, role = 'user', user = 'superstar', route = '/', conflictOnce = {}, forbidRead = {}, failRead = {}, meRole = null, meUnauthorized = false, hr = null, mustChangePassword = false, repId = '', tasks = null } = {}) {
  localStorage.setItem('blm_token', 't');
  localStorage.setItem('blm_user', user);
  localStorage.setItem('blm_role', role);
  // Sales reps live in the module-12 blob, so their screens key off blm_rep_id
  // rather than the username. (auth.jsx repLogin)
  if (repId) { localStorage.setItem('blm_rep_id', repId); localStorage.setItem('blm_rep_name', user); }
  else { localStorage.removeItem('blm_rep_id'); localStorage.removeItem('blm_rep_name'); }
  const mods = JSON.parse(JSON.stringify(modules));
  const saved = installFetch(mods, { conflictOnce, forbidRead, failRead, role, user, meRole, meUnauthorized, hr, mustChangePassword, tasks });
  const utils = render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <DataProvider>{ui}</DataProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
  return { ...utils, saved, mods };
}

/** Convenience: an OAB module seeded with the given SF/OT rows. */
export function oabModule({ SF = [], OT = [], INV_REG = [], lastSO = { y: '26', n: 400 }, lastInvNo = 222 } = {}) {
  return { OAB: { SF, OT }, INV_REG, lastSO, lastInvNo };
}
