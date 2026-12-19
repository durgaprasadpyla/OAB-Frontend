// BloomFlex V6 — API client and shared helpers for the Operations workspace.
// Every state change goes to the server (no browser storage); the calls that must
// never act twice send an Idempotency-Key so a double click or a retry is harmless.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const enc = encodeURIComponent;

export function idemKey(prefix) {
  const rnd = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now();
  return `${prefix}-${rnd}`.slice(0, 80);
}

const post = (path, body, key) => api(path, { method: 'POST', body: body || {}, headers: key ? { 'Idempotency-Key': key } : {} });
const put = (path, body) => api(path, { method: 'PUT', body: body || {} });

export const v6 = {
  // 10.12: a Super Admin "viewing as" a login is shown THAT login's buttons (the server
  // honours `as` for the Super Admin only; every action is still checked there).
  me: () => { const as = viewingAs(); return api('/api/v6/me' + (as ? `?as=${enc(as)}` : '')); },
  saveBomRules: (spec, lines) => put(`/api/v6/jss/${enc(spec)}/bom-rules`, { lines }),
  permissions: () => api('/api/v6/permissions'),
  setPermission: (key, roles) => put(`/api/v6/permissions/${enc(key)}`, { roles }),

  jssRegister: () => api('/api/v6/jss'),
  jss: (spec) => api(`/api/v6/jss/${enc(spec)}`),
  jssDecide: (spec, tab, action, remarks) => post(`/api/v6/jss/${enc(spec)}/tabs/${tab}/${action}`, { remarks }),
  jssMds: (spec) => api(`/api/v6/jss/${enc(spec)}/mds`),
  saveMds: (spec, stageSeq, machineId, values) => put(`/api/v6/jss/${enc(spec)}/mds/${stageSeq}/${machineId}`, { values }),
  jssVersion: (spec, no) => api(`/api/v6/jss/${enc(spec)}/versions/${no}`),
  gates: (spec) => api(`/api/v6/jss/${enc(spec)}/gates`),

  templates: () => api('/api/v6/templates'),
  saveTemplate: (code, body) => post(`/api/v6/templates/${enc(code)}/revisions`, body),
  approveTemplate: (id) => post(`/api/v6/templates/${id}/approve`, {}),

  routes: () => api('/api/v6/routes'),
  setDependencies: (routeId, dependencies) => put(`/api/v6/routes/${routeId}/dependencies`, { dependencies }),
  setOperationKey: (routeId, seq, operationKey) => put(`/api/v6/routes/${routeId}/stages/${seq}/operation-key`, { operationKey }),
  // Client 15.12: route options master (1A BLOWN - A … 10D PACK - LAB/SLV-BOX), one per route step
  routeOptions: () => api('/api/v6/route-options'),
  addRouteOption: (body) => post('/api/v6/route-options', body),
  saveRouteOption: (code, body) => put(`/api/v6/route-options/${enc(code)}`, body),
  setStageOption: (routeId, seq, optionCode) => put(`/api/v6/routes/${routeId}/stages/${seq}/option`, { optionCode }),
  // Client 15.12: the split parts (1/n) of an order's production order, with each part's material
  orderParts: (so) => api(`/api/v6/order/parts?so=${enc(so)}`),

  orders: (includeClosed = false) => api(`/api/v6/orders?includeClosed=${includeClosed}`),
  order: (so) => api(`/api/v6/order?so=${enc(so)}`),
  setReady: (so, materialReadyQty, exceptionReason) => put(`/api/v6/order/readiness?so=${enc(so)}`, { materialReadyQty, exceptionReason }),
  orderMaterial: (so) => api(`/api/v6/order/material?so=${enc(so)}`),
  reconciliation: (so) => api(`/api/v6/order/reconciliation?so=${enc(so)}`),
  closeOrder: (so, reason) => post(`/api/v6/order/close?so=${enc(so)}`, { reason }),
  allocate: (so, unitId, qty) => post('/api/stores/allocations', { so, unitId, qty }),
  reschedule: (id, body) => post(`/api/v6/operation-pos/${id}/reschedule`, body || {}),
  followOverruns: () => post('/api/v6/schedule/follow-overruns', {}),
  /** Boards: first move not-started orders whose prerequisites overran, then list (rows.moves = what moved). */
  posAfterCheck: async (status) => {
    let moves = [];
    try { moves = (await v6.followOverruns()) || []; } catch { /* the list still loads */ }
    const rows = await v6.pos(status);
    return Object.assign(Array.isArray(rows) ? rows : [], { moves });
  },
  setHandoff: (routeId, seq, handoffMin) => put(`/api/v6/routes/${routeId}/stages/${seq}/handoff`, { handoffMin }),
  preview: (so, qty, from) => post('/api/v6/plans/preview', { so, qty, from }),
  createRun: (so, qty, from, key) => post('/api/v6/runs', { so, qty, from }, key),
  runs: (so) => api('/api/v6/runs' + (so ? `?so=${enc(so)}` : '')),
  releaseRun: (id, key) => post(`/api/v6/runs/${id}/release`, {}, key),
  cancelRun: (id, reason) => post(`/api/v6/runs/${id}/cancel`, { reason }),

  pos: (status, so) => api('/api/v6/operation-pos?' + [status ? `status=${enc(status)}` : '', so ? `so=${enc(so)}` : ''].filter(Boolean).join('&')),
  po: (id) => api(`/api/v6/operation-pos/${id}`),
  poCommand: (id, cmd, body, key) => post(`/api/v6/operation-pos/${id}/${cmd}`, body, key),
  issue: (id, lines, key) => post(`/api/v6/operation-pos/${id}/issue`, { lines }, key),
  returnRoll: (id, issueTxnId, qty, location, key) => post(`/api/v6/operation-pos/${id}/return`, { issueTxnId, qty, location }, key),
  documents: (id) => api(`/api/v6/operation-pos/${id}/documents`),
  saveDpr: (id, rows, inkKeys) => put(`/api/v6/operation-pos/${id}/dpr`, { rows, inkKeys }),
  orderSplits: () => api('/api/v6/order/splits'),
  // Client 15.12: Daily Production Report – Printing (BLM/PRD/F/05)
  dailyReportCodes: () => api('/api/v6/daily-reports/codes'),
  dailyReports: (poId) => api(`/api/v6/operation-pos/${poId}/daily-reports`),
  createDailyReport: (poId, date, shift) => post(`/api/v6/operation-pos/${poId}/daily-reports`, { date, shift }),
  dailyReport: (id) => api(`/api/v6/daily-reports/${id}`),
  saveDailyReport: (id, body) => put(`/api/v6/daily-reports/${id}`, body),
  dailyReportAction: (id, action, body) => post(`/api/v6/daily-reports/${id}/${action}`, body || {}),
  deleteDailyReport: (id) => api(`/api/v6/daily-reports/${id}`, { method: 'DELETE' }),
  // client 19.12: Operations go-live — start date, moving open orders in, the switch back to the old flow
  flow: () => api('/api/v6/flow'),
  setFlow: (body) => put('/api/v6/flow', body),
  flowPreview: () => api('/api/v6/flow/migration'),
  flowMigrate: () => post('/api/v6/flow/migration', {}),
  // client 19.12: alternate material on one production order (QC + PM approve)
  alternates: (poId) => api(`/api/v6/operation-pos/${poId}/alternates`),
  requestAlternate: (poId, body) => post(`/api/v6/operation-pos/${poId}/alternates`, body),
  pendingAlternates: () => api('/api/v6/alternates/pending'),
  alternateAction: (aid, action, body) => post(`/api/v6/alternates/${aid}/${action}`, body || {}),
  saveTravel: (id, rows) => put(`/api/v6/operation-pos/${id}/travel-card`, { rows }),

  reviews: (status) => api('/api/v6/master-reviews' + (status ? `?status=${enc(status)}` : '')),
  review: (id, body) => post(`/api/v6/master-reviews/${id}`, body),

  balances: () => api('/api/v6/dispatch/balances'),
  dispatches: (so) => api('/api/v6/dispatches' + (so ? `?so=${enc(so)}` : '')),
  createDispatch: (body, key) => post('/api/v6/dispatches', body, key),

  dashboard: () => api('/api/v6/dashboard'),
  report: (name, params = {}) => api(`/api/v6/reports/${name}?` + Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${enc(v)}`).join('&')),

  // existing endpoints the workspace reuses
  bomApproval: (so) => api(`/api/planning/bom-approval?so=${enc(so)}`),
  approveBom: (so, note) => post('/api/planning/bom-approval', { so, note }),
  units: () => api('/api/stores/units'),
};

/** Load data with loading / error state and a reload function. */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await fnRef.current();
      setState({ data, error: '', loading: false });
    } catch (e) {
      setState({ data: null, error: e.message || String(e), loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

/**
 * Client 15.12: a run is a split part of the order's production order — "BLM/Prod/26/004 (1/2)".
 * Runs planned before the numbering existed fall back to their run number.
 */
export function prodLabel(r) {
  if (!r || !r.prodNo) return r ? r.runNo : '';
  if (r.status === 'CANCELLED' || !r.splitOf) return r.prodNo;
  return `${r.prodNo} (${r.splitNo}/${r.splitOf})`;
}

export const num = (v, d = 0) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: 0 }) : String(v);
};

export const hhmm = (m) => (m === null || m === undefined ? '—' : `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

export const STATUS_LABEL = {
  DRAFT: 'Draft', RELEASED: 'Released', MATERIAL_ISSUED: 'Material issued', RUNNING: 'Running', PAUSED: 'Paused',
  QC_HOLD: 'QC hold', QC_CLEARED: 'QC cleared', COMPLETED: 'Completed', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
  PENDING: 'Pending', SUBMITTED: 'Submitted', CHECKED: 'Checked', APPROVED: 'Approved', ACTIVE: 'Active', SUPERSEDED: 'Superseded',
  RECONFIRMED: 'Reconfirmed', CHANGED: 'Changed', PARTIAL: 'Partial', FULL: 'Full', OPEN: 'Open',
  PARTIALLY_DISPATCHED: 'Partially dispatched', FULLY_DISPATCHED: 'Fully dispatched', FULLY_INVOICED: 'Fully invoiced', RETIRED: 'Retired',
};

export function tone(status) {
  const s = String(status || '').toUpperCase();
  if (['APPROVED', 'ACTIVE', 'COMPLETED', 'QC_CLEARED', 'CLEARED', 'RECONFIRMED', 'FULL', 'FULLY_INVOICED', 'FULLY_DISPATCHED'].includes(s)) return 'green';
  if (['REJECTED', 'CANCELLED'].includes(s)) return 'red';
  if (['PENDING', 'SUBMITTED', 'DRAFT', 'QC_HOLD', 'PAUSED', 'CHANGED', 'PARTIAL', 'PARTIALLY_DISPATCHED'].includes(s)) return 'amber';
  if (['RUNNING', 'RELEASED', 'MATERIAL_ISSUED', 'OPEN', 'CHECKED'].includes(s)) return 'blue';
  return 'gray';
}

export const TAB_LABEL = { SPEC: '1 · Specifications', ROUTE: '2 · Route', BOM: '3 · BOM', MDS: '4 · Machine Data Sheet' };

/** Which workspace pages a role sees. The server checks every action again. */
export const PAGES = [
  { key: '', label: 'Operations Dashboard', icon: '◫', group: 'Workspace' },
  { key: 'jss', label: 'JSS Master', icon: '▤', group: 'Job & order' },
  { key: 'orders', label: 'Sales Orders', icon: '▣', group: 'Job & order' },
  { key: 'readiness', label: 'Material Readiness', icon: '▧', group: 'Production planning', roles: ['superadmin', 'planner', 'ppc', 'pm', 'plan', 'stores', 'qc'] },
  { key: 'calendar', label: 'Machine Calendar', icon: '◷', group: 'Production planning', roles: ['superadmin', 'planner', 'ppc', 'pm'] },
  { key: 'planner', label: '3-Day Planner', icon: '▦', group: 'Production planning', roles: ['superadmin', 'planner', 'ppc', 'pm', 'plan'] },
  { key: 'pos', label: 'Production Orders', icon: '⊞', group: 'Shop floor' },
  { key: 'execution', label: 'Production Execution', icon: '⚙', group: 'Shop floor', roles: ['superadmin', 'plant', 'mis', 'pm', 'ppc', 'planner'] },
  { key: 'qc', label: 'Quality Control', icon: '✓', group: 'Shop floor', roles: ['superadmin', 'qc', 'pm'] },
  { key: 'reviews', label: 'Master Reviews', icon: '⟳', group: 'Shop floor', roles: ['superadmin', 'qc', 'jss'] },
  { key: 'stores', label: 'Stores & Rolls', icon: '▥', group: 'Stores & dispatch', roles: ['superadmin', 'stores', 'pm', 'plant'] },
  { key: 'dispatch', label: 'FG & Dispatch', icon: '▤', group: 'Stores & dispatch', roles: ['superadmin', 'dispatch', 'padmin', 'u1', 'u2', 'user', 'account'] },
  { key: 'invoicing', label: 'Invoicing', icon: '▣', group: 'Stores & dispatch', roles: ['superadmin', 'account', 'padmin', 'dispatch'] },
  { key: 'reports', label: 'Reports', icon: '◩', group: 'Monitoring & setup' },
  { key: 'routes', label: 'Routes & Operations', icon: '⇢', group: 'Monitoring & setup', roles: ['superadmin', 'qc', 'jss'] },
  { key: 'golive', label: 'Go-live & switch', icon: '⏻', group: 'Monitoring & setup', roles: ['superadmin'] },
];

export const pagesFor = (role) => PAGES.filter((p) => !p.roles || p.roles.includes(role));

/** The signed-in user's V6 permission keys (from the server's configurable permissions). */
// Keyed by the role being viewed as, so switching "view as" never shows a stale list.
const permCache = {};
function viewingAs() { try { return sessionStorage.getItem('blm_view_as') || ''; } catch { return ''; } }
export function usePerms() {
  const as = viewingAs();
  const [perms, setPerms] = useState(permCache[as] || []);
  useEffect(() => {
    let live = true;
    v6.me().then((m) => { permCache[as] = (m && m.permissions) || []; if (live) setPerms(permCache[as]); }).catch(() => {});
    return () => { live = false; };
  }, [as]);
  return { can: (k) => perms.includes(k), perms };
}
