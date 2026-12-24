// Central role model — the authoritative access rules the app gates on.
// Mirrors the legacy authCheckSaved() routing and the DASH_ROLES gate.

export const OPS_ROLES = ['user', 'padmin', 'superadmin'];

// Header badge suffix per role (blank for the default operator role).
export const ROLE_LABEL = {
  plant: 'Plant', padmin: 'Purchase Admin', purchase: 'Purchase',
  pm: 'Production', scrap: 'Scrap', superadmin: 'Super Admin', qc: 'QC', user: '',
  hr: 'HR',
  sadmin: 'Sales Admin', quote: 'Quotation Desk', sales: 'Sales Rep',
  planner: 'Planner', stores: 'Stores',
  // Production-planning module logins (Enhancements 2.0). Each lands on its own
  // role-specific page: PPC = planning dashboard, MIS = status board, PLAN = readiness.
  ppc: 'PPC', mis: 'MIS', plan: 'Planning',
  // 30.09 §QC: a login that does ONE thing — edit the JSS specs (the one-time
  // structuring of ~500 specs against the Item Master).
  jss: 'JSS',
  // 27.11 Enhancements — the Superstar login split into single-purpose logins:
  //   U1 / U2 book FG (U2 StayFresh jobs only, U1 all other jobs); Account raises
  //   invoices; Dispatches works the invoices Account creates.
  u1: 'FG — Others', u2: 'FG — StayFresh', account: 'Account', dispatch: 'Dispatches',
  // HRMS (Dec 2026): an employee's own task login, and the task coordinator.
  employee: 'Employee', coordinator: 'Coordinator',
};

/** Where a role lands after sign-in. */
export function landingPath(role) {
  switch (role) {
    case 'plant': return '/plant';
    case 'qc': return '/qc';
    case 'pm': return '/pm';
    case 'scrap': return '/scrap';
    case 'purchase': return '/purchase';
    case 'hr': return '/hr';
    case 'sadmin': return '/sdashboard';
    case 'quote': return '/quotes';
    case 'sales': return '/rep';
    // Production-planning roles. Planner lands on the weekly planner; stores lands
    // on its own desk (stock on hand, GRNs, issues and returns).
    case 'planner': return '/planner';
    case 'stores': return '/stores';
    // Enhancements 2.0 planning module logins → each to its own role-specific landing:
    // PPC → planning dashboard (planned-vs-actual + wastage), MIS → status board,
    // PLAN → Ready-to-Plan readiness screen.
    case 'ppc': return '/ppc';
    case 'mis': return '/mis';
    case 'plan': return '/plan';
    // 30.09 §QC: the JSS login has the JSS editor and nothing else.
    case 'jss': return '/jss';
    // 27.11: FG-entry logins land on the FG sheet (scoped to their jobs); the Account
    // login on the Invoice screen; the Dispatches login on its own desk.
    case 'u1': case 'u2': return '/fg';
    case 'account': return '/invoice';
    case 'dispatch': return '/dispatches';
    // HRMS: the employee's task page; the coordinator's colour board of everyone's tasks.
    case 'employee': return '/tasks';
    case 'coordinator': return '/coordinator';
    default: return '/po'; // user / padmin / superadmin → main workspace
  }
}

/** BloomFlex V6: the logins that reach the Operations workspace (each sees only its own pages). */
export const V6_ROLES = ['superadmin', 'user', 'padmin', 'qc', 'jss', 'planner', 'ppc', 'pm', 'plant', 'mis', 'plan', 'stores', 'dispatch', 'account', 'u1', 'u2'];

/** Operational nav tabs, role-gated (Dashboard = superadmin, P Dashboard = padmin/superadmin). */
export function navTabs(role) {
  if (!OPS_ROLES.includes(role)) return [];
  const tabs = [
    { to: '/po', label: 'New PO' },
    // Sales Login §71: the sales reps' POs waiting to be entered on the OAB.
    { to: '/po-to-so', label: '🧾 PO → SO' },
    { to: '/oab?sheet=SF', label: 'Stay Fresh OAB', match: '/oab', sheet: 'SF' },
    { to: '/oab?sheet=OT', label: 'Others OAB', match: '/oab', sheet: 'OT' },
    { to: '/daily', label: 'Daily Update' },
    // 27.11 Enhancements: "Remove the invoicing and FG update features or tabs from the
    // Superstar user login." FG Entry moved to the U1 / U2 logins and Invoice to the
    // Account login, so the Superstar (role 'user') no longer carries either tab. The
    // Super Admin and Purchase Admin keep them (break-glass / admin oversight).
    ...(role === 'user' ? [] : [{ to: '/fg', label: '📦 FG Entry' }, { to: '/invoice', label: 'Invoice' }]),
    { to: '/specdisp', label: '📊 Dispatch by SO' },
  ];
  // 27.11: the Super Admin oversees the Dispatches desk too (the Dispatches login owns it).
  if (role === 'superadmin') tabs.push({ to: '/dispatches', label: '🚚 Dispatches' });
  if (role === 'superadmin') tabs.push({ to: '/dashboard', label: '📊 Dashboard' });
  // Superadmin keeps the full operations view AND gets an HR tab; role 'hr' has
  // an HR-only workspace and never reaches these ops tabs at all.
  // HR-SALARIES: "Next to the Dashboard there is the HR tab. We'll make it the HR Dashboard."
  if (role === 'superadmin') tabs.push({ to: '/hr', label: '👥 HR Dashboard' });
  if (role === 'superadmin') tabs.push({ to: '/sdashboard', label: '💼 S Dashboard' });
  if (role === 'padmin' || role === 'superadmin') tabs.push({ to: '/pdashboard', label: '📦 P Dashboard' });
  // Enhancements 2.0 §6: Master Data is NOT a main-header tab — it is a tab INSIDE the
  // Super Admin Dashboard (next to Drop-down selections). The standalone /master route
  // still exists for the panel roles that land there (stores) / read it (planner).
  // Planning is consolidated behind ONE Super Admin entry — the PPC dashboard is a hub
  // that links out to Weekly, Daily Board, Production and Reports. We intentionally do
  // NOT add a separate nav tab per planning screen (Enhancements 2.0: role-specific
  // landing pages, not extra tabs); the PPC / MIS / PLAN logins reach those directly.
  if (role === 'superadmin') tabs.push({ to: '/ppc', label: '🗂 Planning' });
  // BloomFlex V2: the order → dispatch overview (also reached from the PPC / PM bars).
  if (role === 'superadmin') tabs.push({ to: '/overview', label: '🧭 Overview' });
  // Future projections: what sales expect to sell before the POs exist. The Sales
  // Admin owns the entry; Super Admin reads it alongside the rest of the business.
  if (role === 'superadmin') tabs.push({ to: '/projections', label: '📈 Projections' });
  // BloomFlex V6: the Operations workspace (JSS → production orders → QC → dispatch).
  tabs.push({ to: '/ops', label: '⚙ Operations', match: '/ops' });
  return tabs;
}

/** Whether a role may view a route (base path, query ignored). */
export function canAccess(role, path) {
  const p = String(path || '').split('?')[0];
  // 27.11: FG Entry and Invoice left the Superstar (role 'user') login. FG Entry is now
  // the U1 (non-StayFresh) / U2 (StayFresh) logins — plus padmin / superadmin oversight;
  // Invoice is the Account login — plus padmin / superadmin. The remaining ops screens
  // are unchanged for every ops role.
  if (['/po', '/po-to-so', '/oab', '/daily', '/specdisp'].includes(p)) return OPS_ROLES.includes(role);
  if (p === '/fg') return ['padmin', 'superadmin', 'u1', 'u2'].includes(role);
  if (p === '/invoice') return ['padmin', 'superadmin', 'account'].includes(role);
  // Dispatches desk: the Dispatches login plus the Super Admin.
  if (p === '/dispatches') return role === 'dispatch' || role === 'superadmin';
  if (p === '/dashboard') return role === 'superadmin';
  if (p === '/pdashboard') return role === 'padmin' || role === 'superadmin';
  if (p === '/plant') return role === 'plant';
  if (p === '/qc') return role === 'qc';
  if (p === '/pm') return role === 'pm';
  if (p === '/scrap') return role === 'scrap';
  if (p === '/purchase') return role === 'purchase';
  if (p === '/hr') return role === 'hr' || role === 'superadmin';
  // Master Data hub: superadmin + padmin (config/items), planner + stores (read /
  // stock). Per-section write permission is enforced again on the backend.
  if (p === '/master') return ['superadmin', 'padmin', 'planner', 'stores'].includes(role);
  // Stores desk: the stores role plus Super Admin (who also reads the stock value).
  if (p === '/stores') return role === 'stores' || role === 'superadmin';
  // Production execution: Plant + Plant Manager (record), Super Admin, Planner (view),
  // MIS (records actuals — Enhancements 2.0 §51).
  if (p === '/production') return ['plant', 'pm', 'mis', 'superadmin', 'planner'].includes(role);
  // Weekly planner + daily board: Planner + PPC + Super Admin (plan), Plant Manager (view).
  if (p === '/planner' || p === '/board') return ['planner', 'ppc', 'superadmin', 'pm'].includes(role);
  // Reports: planning + production management (shared by all planning logins, §53).
  if (p === '/reports') return ['planner', 'ppc', 'mis', 'plan', 'superadmin', 'pm', 'plant'].includes(role);
  // Enhancements 2.0 planning-module landings — each strictly for its own login
  // (Super Admin keeps a break-glass view to oversee planning from one place).
  // 28.09 §PM: "Include the PPC login dashboard in the PM login and also include the
  // daily board in the PM login." The two logins plan the same machines off the same
  // data — the Plant Manager was simply missing the two screens.
  if (p === '/ppc') return ['ppc', 'superadmin', 'pm'].includes(role);
  // BloomFlex V2: Operations Overview — the same three who run the planning desk.
  if (p === '/overview') return ['superadmin', 'pm', 'ppc'].includes(role);
  if (p === '/mis') return role === 'mis' || role === 'superadmin';
  if (p === '/plan') return role === 'plan' || role === 'superadmin';
  // Sales surfaces. Superadmin keeps a break-glass view of all three, matching
  // the backend's module-12 grant {sadmin, quote, sales, superadmin}.
  // Future projections. The Sales Admin makes them; the roles that have to BUY and
  // PLAN against them read them — planning sees what is coming, purchase sees the
  // material it implies. Writing is gated again on the backend (module 10).
  if (p === '/projections') return ['sadmin', 'superadmin', 'ppc', 'mis', 'plan', 'planner', 'padmin', 'purchase'].includes(role);
  if (p === '/sdashboard') return role === 'sadmin' || role === 'superadmin';
  if (p === '/quotes') return role === 'quote' || role === 'sadmin' || role === 'superadmin';
  if (p === '/rep') return role === 'sales';
  // 30.09 §QC: "only the JSS editor functionality that exists in super admin". The
  // jss login reaches this page and no other (it is not an ops role, so every path
  // above is already false for it); the Super Admin may open it too.
  if (p === '/jss') return role === 'jss' || role === 'superadmin';
  // BloomFlex V6 Operations workspace (and its sub-pages).
  if (p === '/ops' || p.startsWith('/ops/')) return V6_ROLES.includes(role);
  // HRMS: every login may open its task page — what it shows depends on the employee
  // record HR linked the login to (none linked → a short note saying so).
  if (p === '/tasks') return !!role;
  if (p === '/coordinator') return ['coordinator', 'superadmin', 'hr'].includes(role);
  return false;
}
