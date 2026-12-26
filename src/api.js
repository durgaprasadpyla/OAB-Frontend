// Minimal API client. Paths are prefixed with API_BASE (empty = same-origin in the
// bundled build; set VITE_API_BASE to run the frontend on its own origin). Vite also
// proxies /api and /rest to the backend in dev. Attaches the JWT and signals a global
// 'auth:expired' event on 401 so the app can bounce to login.
//
// Error taxonomy (so screens react correctly, per the stabilization work order):
//   401 -> session expired: clear token, fire 'auth:expired' (logout). ONLY 401 does this.
//   409 -> optimistic-lock conflict: err.code='conflict' (recoverable — reload & retry).
//   403 -> not allowed for this role: err.code='forbidden' (NOT a session error).
// The thrown Error carries `.status` (HTTP code) and, for the two above, `.code`.
import { API_BASE } from './config.js';

export function getToken() {
  try { return localStorage.getItem('blm_token') || ''; } catch { return ''; }
}

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const opts = { method, headers: { ...headers } };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const token = getToken();
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;

  const res = await fetch(API_BASE + path, opts);
  if (res.status === 401) {
    try { localStorage.removeItem('blm_token'); } catch {}
    window.dispatchEvent(new CustomEvent('auth:expired'));
    const err = new Error('Session expired — please sign in again.');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    // Prefer the human reason the backend puts in the error body (Spring's
    // {"message": "..."} / {"detail": "..."} / our {"error": "..."} shapes) over a raw
    // JSON dump, so a banner reads "A department named 'printing' already exists", not
    // "HTTP 409". `detail` is the RFC-7807 field Spring uses when problemdetails are on
    // (application.properties) — without it a ResponseStatusException's reason, e.g.
    // "You cannot delete the account you are signed in with", surfaced as raw JSON.
    let reason = '';
    try {
      const j = JSON.parse(t);
      if (j && typeof j === 'object') reason = j.message || j.error || j.detail || '';
    } catch { /* not JSON — fall through to the raw text */ }
    const err = new Error(reason ? String(reason).slice(0, 300)
      : 'HTTP ' + res.status + (t ? ': ' + t.slice(0, 200) : ''));
    err.status = res.status;
    if (res.status === 409) err.code = 'conflict';       // stale save — recoverable
    else if (res.status === 403) err.code = 'forbidden'; // wrong role — not a logout
    throw err;
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : res.text();
}

/**
 * Reserve the next server-authoritative document number (type ∈ 'SO'|'INV'|'PO').
 * The server increments an atomic counter so concurrent creators never collide.
 * Returns the formatted number string, e.g. "BL/26-27/424".
 */
export async function allocateNumber(type) {
  const r = await api('/api/seq/' + encodeURIComponent(type), { method: 'POST' });
  return r && r.number;
}

// ── Granular module-1 endpoints (Phase 1) ──────────────────────────────────
// These replace whole-blob saves for orders/invoices: the server assigns numbers,
// recomputes money, and touches only the affected rows. Callers reload module 'oab'
// afterwards (the server-updated blob is the read model). Errors surface via api()
// (403 wrong role, 400 validation, 409 conflict) — callers show err.message.
export const ordersApi = {
  createSalesOrders: (body) => api('/api/sales-orders', { method: 'POST', body }),
  // V6: a key per Generate — a retried or double-clicked request returns the first invoice instead of billing twice
  createInvoice: (body, idemKey) => api('/api/invoices', { method: 'POST', body, headers: idemKey ? { 'Idempotency-Key': idemKey } : {} }),
  // 23.12: Bloomflex's transport cost on an invoice already raised (never billed, so the
  // invoice's amount and GST stay as issued). Refused (409) where freight was billed.
  setBloomflexFreight: (no, freight) => api('/api/invoices/bloomflex-freight', { method: 'POST', body: { no, freight } }),
  dispatch: (body) => api('/api/oab-rows/dispatch', { method: 'POST', body }),
  close: (so) => api('/api/oab-rows/close', { method: 'POST', body: { so } }),
  reopen: (so) => api('/api/oab-rows/reopen', { method: 'POST', body: { so } }),
  setStage: (so, stage) => api('/api/oab-rows/stage', { method: 'POST', body: { so, stage } }),
  // Permanent server-side row delete. A whole-blob save can't delete a module-1 row
  // (the 3-way merge re-adds it), so deletion goes through this granular endpoint.
  deleteRow: (so) => api('/api/oab-rows/delete', { method: 'POST', body: { so } }),
  // Persist the packing list onto an already-saved invoice (built after Generate).
  saveInvoicePackingList: (no, packingList) => api('/api/invoices/packing-list', { method: 'POST', body: { no, packingList } }),
  // 27.11 Dispatches: mark an invoice "Opened" in the Dispatches desk (dispatch /
  // superadmin only). Invoices land there "Not Opened" until this is called once.
  openDispatch: (no) => api('/api/invoices/open', { method: 'POST', body: { no } }),
  // 30.09 §QC: a JSS edit carries the spec's identity (customer, sub-brand, job name,
  // dispatch form, job type) onto every OAB row on that spec, server-side — so the
  // JSS login, which may neither read nor write module 1, still syncs the orders.
  // specs: [{ spec, customer, subBrand, jobName, dispatchForm, jobType }] → { updated }
  syncSpecIdentity: (specs) => api('/api/oab-rows/sync-spec', { method: 'POST', body: { specs } }),
};

// Granular purchase (module 6) endpoints — server assigns PO numbers, atomic GRN.
export const purchaseApi = {
  createPO: (body) => api('/api/purchase-orders', { method: 'POST', body }),
  receiveGRN: (body) => api('/api/purchase-orders/grn', { method: 'POST', body }),
  close: (poNum) => api('/api/purchase-orders/close', { method: 'POST', body: { poNum } }),
  reopen: (poNum) => api('/api/purchase-orders/reopen', { method: 'POST', body: { poNum } }),
  // 29.09: the Padmin withdraws a PO the purchase login raised (never one already received).
  cancelPO: (poNum, reason) => api('/api/purchase-orders/cancel', { method: 'POST', body: { poNum, reason } }),
  pay: (poNum) => api('/api/purchase-orders/pay', { method: 'POST', body: { poNum } }),
  unpay: (poNum) => api('/api/purchase-orders/unpay', { method: 'POST', body: { poNum } }),
  // Issues 30.09 §PU2: link a GRN the stores desk booked against this PO — picked, not
  // typed; the quantities are the stores' units, so linking twice never double counts.
  linkGrn: ({ poNum, grnNo, receiptImage }) => api('/api/purchase-orders/link-grn', { method: 'POST', body: { poNum, grnNo, receiptImage } }),
  // §S7b backfill: re-read every PO's received quantity from the stores GRNs (Padmin / SA).
  syncStores: () => api('/api/purchase-orders/sync-stores', { method: 'POST' }),
};

// Issues 11.11 — purchase indents: the stores desk raises them, the purchase desk turns
// them into POs (createPO with `indentIds`).
export const indentApi = {
  list: (status) => api('/api/purchase-indents' + (status ? '?status=' + encodeURIComponent(status) : '')),
  departments: (itemId) => api('/api/purchase-indents/departments?itemId=' + encodeURIComponent(itemId)),
  create: (body) => api('/api/purchase-indents', { method: 'POST', body }),
  cancel: (id, reason) => api('/api/purchase-indents/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: { reason } }),
};

// Issues 11.11 — the artwork of a JSS, one image per spec.
export const artworkApi = {
  index: () => api('/api/jss-artwork'),
  get: (spec) => api('/api/jss-artwork/' + encodeURIComponent(spec)),
  images: (specs) => api('/api/jss-artwork/images?specs=' + encodeURIComponent(specs.join(','))),
  put: (spec, body) => api('/api/jss-artwork/' + encodeURIComponent(spec), { method: 'PUT', body }),
};

// Raw-material ₹/kg rates (server-side; was per-device localStorage).
export const rmRatesApi = {
  get: () => api('/api/rm-rates'),
  put: (rates) => api('/api/rm-rates', { method: 'PUT', body: rates }),
};

// User administration (superadmin only). Backed by the app_user table + bcrypt;
// passwords are write-only (create / reset) and never returned.
export const usersApi = {
  list: () => api('/api/admin/users'),
  create: (body) => api('/api/admin/users', { method: 'POST', body }),
  update: (id, body) => api('/api/admin/users/' + encodeURIComponent(id), { method: 'PUT', body }),
  // Click-to-reveal for the superadmin Password column (audited server-side).
  revealPassword: (id) => api('/api/admin/users/' + encodeURIComponent(id) + '/password'),
  // Issues 3.0 §1 — permanently remove an account (superadmin only, audited).
  remove: (id) => api('/api/admin/users/' + encodeURIComponent(id), { method: 'DELETE' }),
  // The roles the application supports, in display order — [{ role }]. Read by the
  // Super Admin's "view as role" switcher in the header.
  roles: () => api('/api/admin/users/roles'),
};

// Superadmin observability & maintenance: server-computed rollups (/api/summary),
// the append-only audit trail (/api/audit), and a read-model rebuild (/api/admin/resync).
export const adminApi = {
  summary: () => api('/api/summary'),
  audit: (query = '') => api('/api/audit' + query),
  resync: () => api('/api/admin/resync', { method: 'POST' }),
};

// Column values come back lowercase from MySQL and uppercase from H2 — read either.
export function field(row, key) {
  if (row == null) return '';
  const v = row[key] ?? row[key.toUpperCase()];
  return v == null ? '' : v;
}

// ── Human Resources (module: hr_* tables, /api/hr/**) ──────────────────────
// Server-enforced: the whole controller is @PreAuthorize HR or SUPERADMIN, so a
// wrong role gets a 403 (err.code='forbidden') and the HR area simply stays shut.
const qs = (params) => {
  const p = Object.entries(params || {}).filter(([, v]) => v !== '' && v != null);
  return p.length ? '?' + p.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
};

export const hrApi = {
  dashboard: () => api('/api/hr/dashboard'),
  meta: () => api('/api/hr/meta'),

  listEmployees: (filters) => api('/api/hr/employees' + qs(filters)),
  getEmployee: (id) => api('/api/hr/employees/' + encodeURIComponent(id)),
  createEmployee: (body) => api('/api/hr/employees', { method: 'POST', body }),
  updateEmployee: (id, body) => api('/api/hr/employees/' + encodeURIComponent(id), { method: 'PUT', body }),
  setEmployeeStatus: (id, status, remarks) =>
    api(`/api/hr/employees/${encodeURIComponent(id)}/status`, { method: 'POST', body: { status, remarks } }),

  listDocuments: (id) => api(`/api/hr/employees/${encodeURIComponent(id)}/documents`),
  addDocument: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/documents`, { method: 'POST', body }),
  deleteDocument: (docId) => api('/api/hr/documents/' + encodeURIComponent(docId), { method: 'DELETE' }),

  // HR 2.0: departments are the Super Admin's department master (read here; edited
  // under Dashboard → Drop-down selections → Departments).
  listDepartments: (p) => api('/api/hr/departments' + qs(p)),

  // Designations per department — kept by the Super Admin under Drop-down selections.
  listDesignations: (p) => api('/api/hr/designations' + qs(p)),
  createDesignation: (body) => api('/api/hr/designations', { method: 'POST', body }),
  updateDesignation: (id, body) => api('/api/hr/designations/' + encodeURIComponent(id), { method: 'PUT', body }),
  deleteDesignation: (id) => api('/api/hr/designations/' + encodeURIComponent(id), { method: 'DELETE' }),

  listLeaveTypes: (p) => api('/api/hr/leave-types' + qs(p)),
  createLeaveType: (body) => api('/api/hr/leave-types', { method: 'POST', body }),
  updateLeaveType: (id, body) => api('/api/hr/leave-types/' + encodeURIComponent(id), { method: 'PUT', body }),

  listLeaveRequests: (filters) => api('/api/hr/leave-requests' + qs(filters)),
  createLeaveRequest: (body) => api('/api/hr/leave-requests', { method: 'POST', body }),
  approveLeave: (id, comment) => api(`/api/hr/leave-requests/${encodeURIComponent(id)}/approve`, { method: 'POST', body: { comment } }),
  rejectLeave: (id, comment) => api(`/api/hr/leave-requests/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { comment } }),

  audit: (p) => api('/api/hr/audit' + qs(p)),

  // ── HR 2.0 (the "HR MODULE" brief, 2026-09) ──
  overview: () => api('/api/hr/overview'),
  getDocumentFile: (docId) => api('/api/hr/documents/' + encodeURIComponent(docId) + '/file'),
  salaryHistory: (id) => api(`/api/hr/employees/${encodeURIComponent(id)}/salary-history`),
  listIncrements: () => api('/api/hr/increments'),
  addIncrement: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/increments`, { method: 'POST', body }),
  listBonus: () => api('/api/hr/bonus'),
  setBonus: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/bonus`, { method: 'PUT', body }),
  addBonusPayout: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/bonus-payouts`, { method: 'POST', body }),
  listAdvances: (p) => api('/api/hr/advances' + qs(p)),
  createAdvance: (body) => api('/api/hr/advances', { method: 'POST', body }),
  updateAdvance: (id, body) => api('/api/hr/advances/' + encodeURIComponent(id), { method: 'PUT', body }),
  addRepayment: (id, body) => api(`/api/hr/advances/${encodeURIComponent(id)}/repayments`, { method: 'POST', body }),
  // HR salaries (Dec 24): pay settings, holidays, leave additions, attendance grid,
  // the salary run, APB and the statutory payments.
  paySettings: () => api('/api/hr/pay-settings'),
  savePaySetting: (body) => api('/api/hr/pay-settings', { method: 'PUT', body }),
  addHoliday: (body) => api('/api/hr/holidays', { method: 'POST', body }),
  deleteHoliday: (id) => api('/api/hr/holidays/' + encodeURIComponent(id), { method: 'DELETE' }),
  leaveCredits: (p) => api('/api/hr/leave-credits' + qs(p)),
  addLeaveCredit: (body) => api('/api/hr/leave-credits', { method: 'POST', body }),
  deleteLeaveCredit: (id) => api('/api/hr/leave-credits/' + encodeURIComponent(id), { method: 'DELETE' }),
  compOffs: (employeeId) => api(`/api/hr/employees/${encodeURIComponent(employeeId)}/comp-offs`),
  attendance: (month) => api('/api/hr/attendance?month=' + encodeURIComponent(month)),
  saveAttendance: (month, changes) => api('/api/hr/attendance', { method: 'PUT', body: { month, changes } }),
  salaryRun: (month) => api('/api/hr/salary-run?month=' + encodeURIComponent(month)),
  updateSalaryLine: (month, employeeId, body) => api(`/api/hr/salary-run/${encodeURIComponent(month)}/lines/${encodeURIComponent(employeeId)}`, { method: 'PUT', body }),
  paySalaries: (month, body) => api(`/api/hr/salary-run/${encodeURIComponent(month)}/pay`, { method: 'POST', body }),
  undoSalary: (month, employeeId) => api(`/api/hr/salary-run/${encodeURIComponent(month)}/lines/${encodeURIComponent(employeeId)}/undo`, { method: 'POST' }),
  undoSalaryMonth: (month) => api(`/api/hr/salary-run/${encodeURIComponent(month)}/undo`, { method: 'POST' }),
  apb: (year) => api('/api/hr/apb' + qs({ year })),
  addApbPayment: (body) => api('/api/hr/apb-payments', { method: 'POST', body }),
  deleteApbPayment: (id) => api('/api/hr/apb-payments/' + encodeURIComponent(id), { method: 'DELETE' }),
  statutory: (year) => api('/api/hr/statutory' + qs({ year })),
  statutoryMonth: (month) => api('/api/hr/statutory/' + encodeURIComponent(month)),
  addStatutoryPayment: (body) => api('/api/hr/statutory-payments', { method: 'POST', body }),
  deleteStatutoryPayment: (id) => api('/api/hr/statutory-payments/' + encodeURIComponent(id), { method: 'DELETE' }),
  payroll: (month) => api('/api/hr/payroll?month=' + encodeURIComponent(month)),
  createPayroll: (month) => api('/api/hr/payroll', { method: 'POST', body: { month } }),
  updatePayrollLine: (runId, lineId, body) => api(`/api/hr/payroll/${encodeURIComponent(runId)}/lines/${encodeURIComponent(lineId)}`, { method: 'PUT', body }),
  finalisePayroll: (runId) => api(`/api/hr/payroll/${encodeURIComponent(runId)}/finalise`, { method: 'POST' }),
  setExit: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/exit`, { method: 'POST', body }),

  // ── HRMS (Dec 2026): leave booked by HR, the exit checklist, the employee's login, tasks ──
  managerOptions: (p) => api('/api/hr/manager-options' + qs(p)),
  peerOptions: (p) => api('/api/hr/peer-options' + qs(p)),
  bookLeave: (body) => api('/api/hr/leaves', { method: 'POST', body }),
  cancelLeave: (id) => api(`/api/hr/leave-requests/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  defaultEntitlement: (body) => api('/api/hr/leave-entitlements/default', { method: 'POST', body }),
  exitCheck: (id) => api(`/api/hr/employees/${encodeURIComponent(id)}/exit-check`),
  saveClearance: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/clearance`, { method: 'PUT', body }),
  linkLogin: (id, body) => api(`/api/hr/employees/${encodeURIComponent(id)}/login`, { method: 'POST', body }),
  unlinkLogin: (id) => api(`/api/hr/employees/${encodeURIComponent(id)}/login`, { method: 'DELETE' }),
  listTasks: (p) => api('/api/hr/tasks' + qs(p)),
  createTask: (body) => api('/api/hr/tasks', { method: 'POST', body }),
  updateTask: (id, body) => api('/api/hr/tasks/' + encodeURIComponent(id), { method: 'PUT', body }),
  cancelTask: (id, reason) => api(`/api/hr/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason } }),
};

/**
 * HRMS task desk (/api/tasks/**): the employee's own tasks and score, the reporting
 * manager's team + delegation, the 12-week goals, the coordinator's board and the Super
 * Admin's Employees tab.
 */
export const tasksApi = {
  me: () => api('/api/tasks/me'),
  board: () => api('/api/tasks/board'),
  done: (taskId, dueDate, note) => api('/api/tasks/done', { method: 'POST', body: { taskId, dueDate, note } }),
  score: (p) => api('/api/tasks/score' + qs(p)),
  team: (p) => api('/api/tasks/team' + qs(p)),
  reporteeScore: (id, p) => api(`/api/tasks/team/${encodeURIComponent(id)}/score` + qs(p)),
  delegate: (body) => api('/api/tasks/delegate', { method: 'POST', body }),
  cancel: (id, reason) => api(`/api/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason } }),
  coordinator: (p) => api('/api/tasks/coordinator' + qs(p)),

  goals: () => api('/api/tasks/goals'),
  addGoal: (body) => api('/api/tasks/goals', { method: 'POST', body }),
  updateGoal: (id, body) => api('/api/tasks/goals/' + encodeURIComponent(id), { method: 'PUT', body }),
  removeGoal: (id) => api('/api/tasks/goals/' + encodeURIComponent(id), { method: 'DELETE' }),
  completeGoal: (id, completed) => api(`/api/tasks/goals/${encodeURIComponent(id)}/complete`, { method: 'PUT', body: { completed } }),
  addTactic: (goalId, body) => api(`/api/tasks/goals/${encodeURIComponent(goalId)}/tactics`, { method: 'POST', body }),
  updateTactic: (id, body) => api('/api/tasks/tactics/' + encodeURIComponent(id), { method: 'PUT', body }),
  removeTactic: (id) => api('/api/tasks/tactics/' + encodeURIComponent(id), { method: 'DELETE' }),
  weekCard: () => api('/api/tasks/goals/week'),
  scoreWeek: (answers) => api('/api/tasks/goals/week', { method: 'POST', body: { answers } }),

  adminEmployees: () => api('/api/tasks/admin/employees'),
  adminEmployee: (id) => api('/api/tasks/admin/employees/' + encodeURIComponent(id)),
  adminScore: (id, p) => api(`/api/tasks/admin/employees/${encodeURIComponent(id)}/score` + qs(p)),
  setGoal: (id, body) => api(`/api/tasks/admin/employees/${encodeURIComponent(id)}/goal`, { method: 'PUT', body }),
};

/** Forced password change after a first login or an admin reset. */
export const changePassword = (currentPassword, newPassword) =>
  api('/api/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });

// ── Production-planning master data (Stage 2: /api/master/**) ────────────────
// Normalized masters (departments, specialties, machines, routes+stages, dispatch
// types) and the item master (+ stock ledger). Reads need any token; config writes
// are superadmin-only, item writes purchase/padmin/superadmin, stock writes add
// stores — all enforced server-side (403 surfaces as err.code='forbidden').
export const masterApi = {
  // Issues 2.6: the units-of-measure master — the Item Master / GRN pickers read it,
  // the Super Admin edits it under Dashboard → Drop-down selections → UOM.
  listUoms: (p) => api('/api/master/uoms' + qs(p)),
  createUom: (body) => api('/api/master/uoms', { method: 'POST', body }),
  updateUom: (id, body) => api('/api/master/uoms/' + encodeURIComponent(id), { method: 'PUT', body }),
  deleteUom: (id) => api('/api/master/uoms/' + encodeURIComponent(id), { method: 'DELETE' }),
  listDepartments: (p) => api('/api/master/departments' + qs(p)),
  createDepartment: (body) => api('/api/master/departments', { method: 'POST', body }),
  updateDepartment: (id, body) => api('/api/master/departments/' + encodeURIComponent(id), { method: 'PUT', body }),
  // Hard delete (Issues 1.0 #5) — the server refuses with the blockers when still referenced.
  deleteDepartment: (id) => api('/api/master/departments/' + encodeURIComponent(id), { method: 'DELETE' }),
  // Issues 6 §5: clear the departments HR added on its own (merged into the Super
  // Admin's twin where one exists, retired otherwise), and move everything under one
  // department onto another.
  retireHrAddedDepartments: () => api('/api/master/departments/retire-hr-added', { method: 'POST' }),
  mergeDepartment: (id, targetId) => api('/api/master/departments/' + encodeURIComponent(id) + '/merge-into/' + encodeURIComponent(targetId), { method: 'POST' }),

  listSpecialties: (p) => api('/api/master/specialties' + qs(p)),
  createSpecialty: (body) => api('/api/master/specialties', { method: 'POST', body }),
  updateSpecialty: (id, body) => api('/api/master/specialties/' + encodeURIComponent(id), { method: 'PUT', body }),

  listMachines: (p) => api('/api/master/machines' + qs(p)),
  createMachine: (body) => api('/api/master/machines', { method: 'POST', body }),
  updateMachine: (id, body) => api('/api/master/machines/' + encodeURIComponent(id), { method: 'PUT', body }),

  listRoutes: (p) => api('/api/master/routes' + qs(p)),
  getRoute: (id) => api('/api/master/routes/' + encodeURIComponent(id)),
  createRoute: (body) => api('/api/master/routes', { method: 'POST', body }),
  updateRoute: (id, body) => api('/api/master/routes/' + encodeURIComponent(id), { method: 'PUT', body }),

  listDispatchTypes: (p) => api('/api/master/dispatch-types' + qs(p)),
  createDispatchType: (body) => api('/api/master/dispatch-types', { method: 'POST', body }),
  updateDispatchType: (id, body) => api('/api/master/dispatch-types/' + encodeURIComponent(id), { method: 'PUT', body }),

  listItems: (p) => api('/api/master/items' + qs(p)),
  getItem: (id) => api('/api/master/items/' + encodeURIComponent(id)),
  createItem: (body) => api('/api/master/items', { method: 'POST', body }),
  updateItem: (id, body) => api('/api/master/items/' + encodeURIComponent(id), { method: 'PUT', body }),
  adjustStock: (id, body) => api('/api/master/items/' + encodeURIComponent(id) + '/stock', { method: 'POST', body }),
  // One-shot bridge: seed the normalized item master from the purchase catalogue.
  syncItemsFromPurchase: () => api('/api/master/items/sync-from-purchase', { method: 'POST' }),
  // Bulk import (§15): rows validated server-side; returns {imported,duplicates,failed,errors}.
  importItems: (rows) => api('/api/master/items/import', { method: 'POST', body: { rows } }),
};

// ── JSS planning attributes (Stage 3: /api/jss/**) ───────────────────────────
// Per-JSS (keyed by spec code) dispatch type + auto-resolved route, ordered route
// departments, and eligible machines per department (multi, with speed + changeover).
// Reads need any token; writes are QC / superadmin (403 -> err.code='forbidden').
export const jssApi = {
  // 19.11: every JSS's route at once, for the OAB Excel
  routes: () => api('/api/jss/routes'),
  get: (spec) => api('/api/jss/' + encodeURIComponent(spec)),
  routeDepartments: (spec) => api('/api/jss/' + encodeURIComponent(spec) + '/route-departments'),
  setConfig: (spec, body) => api('/api/jss/' + encodeURIComponent(spec) + '/config', { method: 'PUT', body }),
  setMachines: (spec, machines) => api('/api/jss/' + encodeURIComponent(spec) + '/machines', { method: 'PUT', body: { machines } }),
};

// ── Department-wise BOM (Stage 3: /api/bom/**) ───────────────────────────────
export const bomApi = {
  // Every saved BOM with its lines — the one store QC's Route and BOM writes to.
  list: () => api('/api/bom'),
  get: (spec) => api('/api/bom/' + encodeURIComponent(spec)),
  set: (spec, body) => api('/api/bom/' + encodeURIComponent(spec), { method: 'PUT', body }),
};

// ── Stock check + low-stock alerts (Stage 4: /api/stock/**) ──────────────────
// check: compute an SO's material requirement and raise/clear its alerts (ops/
// planner). recompute: all open SOs (superadmin). alerts: OPEN shortages
// (superadmin/stores/pm/padmin). Every rule is enforced server-side.
export const stockApi = {
  check: (so) => api('/api/stock/check', { method: 'POST', body: { so } }),
  recompute: () => api('/api/stock/recompute', { method: 'POST' }),
  alerts: (status = 'OPEN') => api('/api/stock/alerts?status=' + encodeURIComponent(status)),
  resolveAlert: (id) => api('/api/stock/alerts/' + encodeURIComponent(id) + '/resolve', { method: 'POST' }),
};

// ── Role-aware notifications (Stage 4: /api/notifications/**) ─────────────────
// The server returns only the caller-role's notifications, so there's no leakage.
export const notificationsApi = {
  list: (unread) => api('/api/notifications' + (unread ? '?unread=1' : '')),
  count: () => api('/api/notifications/count'),
  markRead: (id) => api('/api/notifications/' + encodeURIComponent(id) + '/read', { method: 'POST' }),
};

// ── Production workflow (Stage 5: /api/production/**) ────────────────────────
// The route state machine: init an SO's stage balances, record actual + wastage at
// a stage (good output auto-moves to the next department, remainder stays pending),
// and read progress / the pending work pool. Writes are Plant / Plant Manager /
// Super Admin; reads any token. SO numbers contain '/', so they go in the body/query.
export const productionApi = {
  get: (so) => api('/api/production?so=' + encodeURIComponent(so)),
  pending: () => api('/api/production/pending'),
  // Issues 3.0: the MIS status board — every planned SO, a column per department.
  statusBoard: () => api('/api/production/status-board'),
  init: (so) => api('/api/production/init', { method: 'POST', body: { so } }),
  record: (body) => api('/api/production/record', { method: 'POST', body }),
  setStatus: (so, stageSeq, status) => api('/api/production/status', { method: 'POST', body: { so, stageSeq, status } }),
};

// ── Weekly planning (Stage 6: /api/planning/**) ──────────────────────────────
// Ready-to-Plan pool, planner date-specific machine hours, and machine-job
// assignment (eligibility-checked, capped at the department's remaining qty,
// transaction-safe, with a capacity/over-booked result). Reads for the planning &
// production roles; assignment is planner/superadmin; marking ready adds plant/pm.
export const planningApi = {
  // Plant is the source of truth for material readiness: mode = 'COMPLETE' (whole job)
  // or 'PARTIAL' (readyQty meters). readyQty is ignored for COMPLETE / unmarking.
  // Not ready (§47-54): extra = { notReadyReason: 'PLATES'|'MATERIAL'|'OTHERS',
  // expectedReadyDate: 'yyyy-MM-dd' (mandatory with a reason), notReadyNote (OTHERS) }.
  setReady: (so, ready, mode, readyQty, extra) => api('/api/planning/ready', { method: 'POST', body: { so, ready, mode, readyQty, ...(extra || {}) } }),
  // Every SO's readiness row incl. the not-ready reason/date/note — the PLAN board.
  readiness: () => api('/api/planning/readiness'),
  pool: () => api('/api/planning/pool'),
  soPlan: (so) => api('/api/planning/so?so=' + encodeURIComponent(so)),
  machineHours: (from, to) => api('/api/planning/machine-hours?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
  setMachineHours: (machineId, date, hours, note) => api('/api/planning/machine-hours', { method: 'PUT', body: { machineId, date, hours, note } }),
  week: (from, to) => api('/api/planning/week?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
  assign: (body) => api('/api/planning/assign', { method: 'POST', body }),
  unassign: (jobId) => api('/api/planning/unassign', { method: 'POST', body: { jobId } }),
  // Issues 2.4 §5: the PPC's own start time for a planned job ('' clears it).
  setJobStart: (jobId, startTime) => api('/api/planning/job-start', { method: 'POST', body: { jobId, startTime } }),
  move: (body) => api('/api/planning/move', { method: 'POST', body }),
  reorder: (body) => api('/api/planning/reorder', { method: 'POST', body }),
};

// ── Reports (Stage 8: /api/reports/**) — planned-vs-actual, wastage, utilization,
// and delayed job starts (§59/§82).
export const reportsApi = {
  production: (from, to, groupBy = 'department') =>
    api('/api/reports/production?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to) + '&groupBy=' + encodeURIComponent(groupBy)),
  utilization: (from, to) =>
    api('/api/reports/utilization?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
  delays: (from, to) =>
    api('/api/reports/delays?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
  // P6: planned/actual/wastage per SALE ORDER per department (PLAN + PPC dashboards).
  soProduction: (from, to) =>
    api('/api/reports/so-production?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
};

// Stores Login — the physical stock the business holds, unit by unit: the on-hand
// board (closing stock derived from the units, with each item's MSL), the rolls /
// cans behind an item, GRNs against a purchase order, issues and returns to the
// shop floor (including a roll returned split into narrower rolls), the expected
// arrival dates the planner waits on, and the value blocked per disposition.
export const storesApi = {
  onHand: () => api('/api/stores/on-hand'),
  units: (itemId, includeEmpty) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/units' + (includeEmpty ? '?includeEmpty=1' : '')),
  setMsl: (itemId, msl) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/msl', { method: 'PUT', body: { msl } }),
  setUnitStatus: (unitId, status) => api('/api/stores/units/' + encodeURIComponent(unitId) + '/status', { method: 'PUT', body: { status } }),
  grns: () => api('/api/stores/grns'),
  createGrn: (body) => api('/api/stores/grns', { method: 'POST', body }),
  issue: (body) => api('/api/stores/issues', { method: 'POST', body }),
  receiveReturn: (body) => api('/api/stores/returns', { method: 'POST', body }),
  txns: (p) => api('/api/stores/txns' + qs(p)),
  etas: () => api('/api/stores/po-eta'),
  setEta: (body) => api('/api/stores/po-eta', { method: 'PUT', body }),
  summary: () => api('/api/stores/summary'),
  // Semi-finished (material out on the floor) and finished goods, both per spec.
  sfg: () => api('/api/stores/sfg'),
  fg: () => api('/api/stores/fg'),
  // Issues 3.1: mark a spec's finished goods moving or non-moving — an internal
  // segregation; it changes no quantity and FG is offered on a sale order either way.
  setFgMovement: (spec, moving) => api('/api/stores/fg/' + encodeURIComponent(spec) + '/movement', { method: 'PUT', body: { moving } }),
  // Stores 5.1: every spec's moving / non-moving flag (+ the mirrored sale price) —
  // the classification column of the FG sheet both logins now share.
  fgFlags: () => api('/api/stores/fg-flags'),
  // Stores 5.1: the internal label numbers the next N rolls will get, so the sticker
  // can be written while the GRN (or the split return) is being made. A preview —
  // the number is fixed when the booking lands.
  nextCodes: (count = 1) => api('/api/stores/next-codes?count=' + encodeURIComponent(count)),
  // Stores 5.1: every roll / can with its item, location and disposition — the
  // row-wise Excel behind Raw Material on Hand.
  allUnits: (includeEmpty) => api('/api/stores/units' + (includeEmpty ? '?includeEmpty=1' : '')),
  // The MSL the last three months' consumption suggests, and adopting it.
  mslSuggestions: (months = 3) => api('/api/stores/msl-suggestions?months=' + encodeURIComponent(months)),
  applyMslSuggestions: (months = 3) => api('/api/stores/msl-suggestions/apply?months=' + encodeURIComponent(months), { method: 'POST' }),
  // Planner: rolls still free to promise (oldest first = FIFO), and the earmarks.
  available: (p) => api('/api/stores/available' + qs(p)),
  // Issues 2.4 §13: the racks a received unit is put away in. Every signed-in role
  // reads them (the GRN picker); only the Super Admin maintains the list.
  locations: (includeInactive) => api('/api/stores/locations' + (includeInactive ? '?includeInactive=1' : '')),
  createLocation: (body) => api('/api/stores/locations', { method: 'POST', body }),
  updateLocation: (id, body) => api('/api/stores/locations/' + encodeURIComponent(id), { method: 'PATCH', body }),
  deleteLocation: (id) => api('/api/stores/locations/' + encodeURIComponent(id), { method: 'DELETE' }),
  // Issues 2.7 — correcting a receipt after it was booked, and repricing material
  // already in stock. Both are Super Admin only, enforced server-side.
  grn: (id) => api('/api/stores/grns/' + encodeURIComponent(id)),
  updateGrn: (id, body) => api('/api/stores/grns/' + encodeURIComponent(id), { method: 'PUT', body }),
  updateUnit: (unitId, body) => api('/api/stores/units/' + encodeURIComponent(unitId), { method: 'PUT', body }),
  // 2026-09-09: deleting a receipt outright. Without `force` the server refuses (409)
  // a receipt whose rolls have been issued, returned or allocated and says what it is
  // holding; `force` is the Super Admin having read that and gone ahead anyway.
  deleteGrn: (id, force) => api('/api/stores/grns/' + encodeURIComponent(id) + (force ? '?force=true' : ''), { method: 'DELETE' }),
  // Clear the whole stores ledger so a stock report can be entered from scratch. The
  // phrase is typed by the user and travels with the request — nothing else clears it.
  purgeGrns: (confirm) => api('/api/stores/grns/purge', { method: 'POST', body: { confirm } }),
  rmPrices: () => api('/api/stores/rm-prices'),
  setItemPrice: (itemId, price) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/price', { method: 'PUT', body: { price } }),
  allocations: (so) => api('/api/stores/allocations' + (so ? '?so=' + encodeURIComponent(so) : '')),
  // 24.09: close an issue line the material is never coming back from, so the return
  // picker stops offering it (and re-open it when the wrong one was closed).
  closeIssueLine: (txnId, closed = true) => api('/api/stores/issue-lines/' + encodeURIComponent(txnId) + '/close?closed=' + (closed ? 'true' : 'false'), { method: 'POST' }),
  // Issues 30.09: the lines ticked in the history, closed in one call →
  // { closed, lines:[lineNo…], skipped:[{ txnId, lineNo, reason }] } (skips are not errors).
  closeIssueLines: (txnIds, closed = true) => api('/api/stores/issue-lines/close', { method: 'POST', body: { txnIds, closed } }),
  allocate: (body) => api('/api/stores/allocations', { method: 'POST', body }),
  releaseAllocation: (id) => api('/api/stores/allocations/' + encodeURIComponent(id), { method: 'DELETE' }),
  // Issues 6: a sale order's route and BOM, read through its JSS — what the
  // Issues & Returns desk narrows the Department and Material pickers to.
  soContext: (so) => api('/api/stores/so-context?so=' + encodeURIComponent(so)),
  // Issues 30.09: one order's material position — what its BOM needs (on the PO qty),
  // what is allocated (and by whom), what has been issued net of returns.
  soMaterial: (so) => api('/api/stores/so-material?so=' + encodeURIComponent(so)),
  // Issues 6 §13: several rolls to one department for one sale order on ONE slip —
  // the response is the slip the desk prints and hands over with the material.
  issueBatch: (body) => api('/api/stores/issues/batch', { method: 'POST', body }),
  slip: (no) => api('/api/stores/slips?no=' + encodeURIComponent(no)),
  // Issues 7: the roll-wise issue lines (ISS/2026/3.1 …) a return is booked against,
  // and where a roll came from (parent roll, issue line, return slip).
  issueLines: (p) => api('/api/stores/issue-lines' + qs(p)),
  unitTrace: (unitId) => api('/api/stores/units/' + encodeURIComponent(unitId) + '/trace'),
  // Issues 6 §2: items deleted from the Item Master that still hold stock, and the
  // Super Admin's move of that stock onto the code that replaced them.
  withdrawn: () => api('/api/stores/withdrawn'),
  moveUnits: (itemId, toItemId) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/move-units', { method: 'POST', body: { toItemId } }),
  // 10.12: the Super Admin deletes an item code from Stock on Hand — what it touches,
  // the delete itself (its stock moved onto another code or written off), and the
  // write-off of an item already deleted from the Item Master.
  itemUsage: (itemId) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/usage'),
  deleteItem: (itemId, { moveTo, writeOff } = {}) => api('/api/stores/items/' + encodeURIComponent(itemId)
    + (moveTo ? '?moveTo=' + encodeURIComponent(moveTo) : writeOff ? '?writeOff=true' : ''), { method: 'DELETE' }),
  writeOff: (itemId) => api('/api/stores/items/' + encodeURIComponent(itemId) + '/write-off', { method: 'POST' }),
  // 10.12b: remove ONE roll / can (BLMU-985) from stock — Super Admin
  writeOffUnit: (unitId, reason) => api('/api/stores/units/' + encodeURIComponent(unitId) + '/write-off', { method: 'POST', body: { reason: reason || '' } }),
};

// Issues 6 §18-§37: Sales History (Super Admin). The current month is read live
// off the invoice register each time; past months may be uploaded as a sheet.
export const salesHistoryApi = {
  lines: (from, to) => api('/api/sales-history/lines?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)),
  uploads: () => api('/api/sales-history/uploads'),
  upload: (body) => api('/api/sales-history/uploads', { method: 'POST', body }),
  deleteUpload: (period) => api('/api/sales-history/uploads/' + encodeURIComponent(period), { method: 'DELETE' }),
};
