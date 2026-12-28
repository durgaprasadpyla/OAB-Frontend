# Roles and permissions

Access is enforced in **two independent layers**:

1. **Frontend routing** decides which screens a role sees: `canAccess(role, path)`,
   `navTabs(role)` and `landingPath(role)` in `FE:src/lib/roles.js`, enforced by
   `FE:src/components/RoleRoute.jsx`, plus V6 page lists in `FE:src/lib/v6.js`. This is UX only.
2. **Backend authorization** decides what actually happens: `@PreAuthorize` on controllers,
   `AuthzService` for blob modules and number allocation, and `PermissionService` for V6 actions.

**Both layers must agree.** Past production bugs came from a route opened in the frontend
whose data or action the backend refused, for example:

- The PM login was given the planning board, but `PLAN_WRITE` did not include `PM`, so every
  drop came back 403 (`BE:.../web/PlanningController.java`, comment "Issues 05.11").
- QC's "BOM (legacy)" tab showed "0 defined" and refused saves until `qc` was added to module 13
  (`AuthzService`).
- The Stores GRN supplier picker and PO tab were empty until `stores` could read module 6.
- PM's Purchase Orders tab was empty until `pm` could read module 6.

A refused **read** of a blob module is silent: the module just stays empty and the screen
shows dashes or "0 defined", not an error. When a screen is mysteriously empty for one login,
check the module read matrix first.

Paths: `FE:` = `OAB-Frontend`, `BE:` = `OAB-back/OAB-Backend/src/main/java/com/bloomflex/oab`.

## 1. Roles

Authoritative list: `ROLE_ORDER` in `BE:web/UserAdminController.java`. A role outside it cannot be
assigned. Labels are in `ROLE_LABEL`, `FE:src/lib/roles.js`.

| Role | Label / meaning | Lands on |
|---|---|---|
| `superadmin` | Super Admin | `/po` |
| `user` | Superstar (operations) | `/po` |
| `padmin` | Purchase Admin | `/po` |
| `plant` | Plant | `/plant` |
| `qc` | QC | `/qc` |
| `pm` | Plant Manager / Production | `/pm` |
| `scrap` | Scrap | `/scrap` |
| `purchase` | Purchase | `/purchase` |
| `sadmin` | Sales Admin | `/sdashboard` |
| `quote` | Quotation Desk | `/quotes` |
| `sales` | Sales Rep (issued by `/api/auth/sales-rep-login`, not stored in `app_user`) | `/rep` |
| `hr` | HR | `/hr` |
| `planner` | Planner | `/planner` |
| `stores` | Stores | `/stores` |
| `ppc` | PPC | `/ppc` |
| `mis` | MIS | `/mis` |
| `plan` | PLAN (ready-to-plan gatekeeper) | `/plan` |
| `jss` | JSS editor only | `/jss` |
| `u1` | FG Others | `/fg` |
| `u2` | FG StayFresh | `/fg` |
| `account` | Account (invoicing) | `/invoice` |
| `dispatch` | Dispatches | `/dispatches` |
| `employee` | Employee — own task page only (HR creates it from the employee form) | `/tasks` |
| `coordinator` | Coordinator — every employee's task board | `/coordinator` |

## 2. Frontend: role × route (`canAccess`)

`Y` = allowed. Columns: SA superadmin, US user, PA padmin, PL plant, QC qc, PM pm, SC scrap,
PU purchase, SD sadmin, QT quote, SR sales, HR hr, PN planner, ST stores, PP ppc, MI mis,
PG plan, JS jss, U1, U2, AC account, DI dispatch.

| Route | SA | US | PA | PL | QC | PM | SC | PU | SD | QT | SR | HR | PN | ST | PP | MI | PG | JS | U1 | U2 | AC | DI |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/po` `/po-to-so` `/oab` `/daily` `/specdisp` | Y | Y | Y | | | | | | | | | | | | | | | | | | | |
| `/fg` | Y | | Y | | | | | | | | | | | | | | | | Y | Y | | |
| `/invoice` | Y | | Y | | | | | | | | | | | | | | | | | | Y | |
| `/dispatches` | Y | | | | | | | | | | | | | | | | | | | | | Y |
| `/dashboard` | Y | | | | | | | | | | | | | | | | | | | | | |
| `/pdashboard` | Y | | Y | | | | | | | | | | | | | | | | | | | |
| `/plant` | | | | Y | | | | | | | | | | | | | | | | | | |
| `/qc` | | | | | Y | | | | | | | | | | | | | | | | | |
| `/pm` | | | | | | Y | | | | | | | | | | | | | | | | |
| `/scrap` | | | | | | | Y | | | | | | | | | | | | | | | |
| `/purchase` | | | | | | | | Y | | | | | | | | | | | | | | |
| `/hr` | Y | | | | | | | | | | | Y | | | | | | | | | | |
| `/master` | Y | | Y | | | | | | | | | | Y | Y | | | | | | | | |
| `/stores` | Y | | | | | | | | | | | | | Y | | | | | | | | |
| `/production` | Y | | | Y | | Y | | | | | | | Y | | | Y | | | | | | |
| `/planner` `/board` | Y | | | | | Y | | | | | | | Y | | Y | | | | | | | |
| `/reports` | Y | | | Y | | Y | | | | | | | Y | | Y | Y | Y | | | | | |
| `/ppc` | Y | | | | | Y | | | | | | | | | Y | | | | | | | |
| `/overview` | Y | | | | | Y | | | | | | | | | Y | | | | | | | |
| `/mis` | Y | | | | | | | | | | | | | | | Y | | | | | | |
| `/plan` | Y | | | | | | | | | | | | | | | | Y | | | | | |
| `/projections` | Y | | Y | | | | | Y | Y | | | | Y | | Y | Y | Y | | | | | |
| `/sdashboard` | Y | | | | | | | | Y | | | | | | | | | | | | | |
| `/quotes` | Y | | | | | | | | Y | Y | | | | | | | | | | | | |
| `/rep` | | | | | | | | | | | Y | | | | | | | | | | | |
| `/jss` | Y | | | | | | | | | | | | | | | | | Y | | | | |
| `/ops/*` (V6) | Y | Y | Y | Y | Y | Y | | | | | | | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| `/tasks` (HRMS) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| `/coordinator` (HRMS) | Y | | | | | | | | | | | Y | | | | | | | | | | |

Notes:
- HRMS: `/tasks` opens for every login (plus `employee`, whose landing it is), but it shows tasks
  only when the login is linked to an `hr_employee` row (`hr_employee.login_username`); otherwise it
  explains that HR must link it. `/coordinator` also opens for `coordinator`, whose landing it is.
- The Super Admin cannot open `/plant`, `/qc`, `/pm`, `/scrap`, `/purchase` or `/rep` as
  themselves. They use **view as** (`FE:src/components/RoleSwitcher.jsx`). View-as changes only
  the effective `role` in the UI. Requests still carry the Super Admin token, so the backend
  answers as `superadmin`. A screen that works under view-as can still fail for the real login.
- Anything not listed above returns `false`, and `RoleRoute` redirects to the role's landing.
- Inside `/ops`, `PAGES` in `FE:src/lib/v6.js` narrows the sub-pages further. Pages without a
  `roles` list (Dashboard, JSS Master, Sales Orders, Production Orders, Reports) are visible to every
  V6 role. Readiness, Calendar, 3-Day Planner, Execution, QC, Master Reviews, Stores & Rolls,
  FG & Dispatch, Invoicing and Routes list their own roles.

## 3. Backend: blob modules (`AuthzService`)

| Module | Write | Read (in addition to writers) |
|---|---|---|
| 1 OAB + invoices | user, padmin, superadmin | plant, pm, plan, ppc, qc, mis, stores, account, dispatch, u1, u2 |
| 2 JSS | qc, superadmin, jss | user, padmin, pm, plan, ppc, mis, planner, stores, u1, u2, account |
| 3 prices | superadmin | user, padmin, account |
| 4 customers | sadmin, superadmin | user, padmin, qc, sales, jss, account, u1, u2 |
| 5 prodStatus | plant, superadmin | user, padmin |
| 6 purchase | purchase, padmin, superadmin | stores, pm |
| 7 pmData | pm, superadmin | user, padmin |
| 8 scrap | scrap, padmin, superadmin | (none) |
| 9 FG ledger | user, padmin, superadmin, stores, u1, u2 | (none) |
| 10 projections | sadmin, superadmin | ppc, mis, plan, planner, padmin, purchase, user |
| 11 CAPA | qc, superadmin | (none) |
| 12 sales | sadmin, quote, sales, superadmin, qc, pm, user | jss, account (rep passwords visible only to sadmin, superadmin) |
| 13 BOM blob | qc, superadmin | (none) |
| 9001–9031 backups | user, padmin, superadmin, plant, pm | same |

Number allocation (`POST /api/seq/{type}`, `checkSeqAllocate`): `SO` and `INV` → user, padmin,
superadmin; `PO` → purchase, padmin, superadmin. The granular create endpoints assign numbers
server-side, so a screen does not normally call the allocator.

## 4. Backend: `/api/**` endpoints (`@PreAuthorize` / `requireRole`)

| Endpoint(s) | Read | Write / action |
|---|---|---|
| `/api/auth/login`, `/sales-rep-login`, `/api/health` | public | n/a |
| `/api/auth/me`, `/change-password` | any valid token | own account only |
| `/api/customers`, `/prices`, `/specs`, `/spec-customers`, `/suppliers`, `/oab-rows`, `/invoices` (`ApiController`) | module read matrix for 4, 3, 2, 2, 6, 1, 1 | n/a |
| `/api/summary` | user, padmin, superadmin | n/a |
| `/api/invoices/open` | n/a | dispatch, superadmin |
| `/api/sales-orders`, `/api/oab-rows/{dispatch,close,reopen,delete}` (`Module1Controller`) | n/a | user, padmin, superadmin |
| `/api/invoices`, `/api/invoices/packing-list` | n/a | user, padmin, superadmin, account |
| `/api/oab-rows/sync-spec` | n/a | jss, qc, superadmin, user, padmin |
| `/api/oab-rows/stage` | n/a | plant, superadmin |
| `/api/purchase-orders/**` | purchase, padmin, superadmin | same; `cancel` and `sync-stores` padmin, superadmin |
| `/api/purchase-indents` | stores, purchase, padmin, superadmin | raise: stores, superadmin |
| `/api/rm-rates` | any | PUT: superadmin, padmin |
| `/api/master/**` | any | config (departments, machines, routes, …): superadmin; items: purchase, padmin, superadmin; item stock: stores, purchase, padmin, superadmin; `items/sync-from-purchase`: qc, padmin, superadmin |
| `/api/jss/**`, `/api/bom/**` | any | qc, superadmin |
| `/api/jss-artwork/**` | any | qc, jss, superadmin |
| `/api/planning/**` (incl. `/auto`, `/machine-calendar`) | planner, ppc, mis, plan, superadmin, pm, plant, stores | plan: planner, ppc, pm, superadmin; `/ready`: plant, pm, plan, superadmin; BOM approval: read adds qc, approve = plan, ppc, pm, qc, superadmin, revoke = superadmin |
| `/api/production/**` | any | plant, pm, mis, superadmin |
| `/api/reports/**` | planner, ppc, mis, plan, superadmin, pm, plant | n/a |
| `/api/overview/**` | superadmin, pm, ppc | n/a |
| `/api/stock/check` | user, padmin, superadmin, planner | n/a |
| `/api/stock/alerts` | superadmin, stores, pm, padmin | recompute: superadmin |
| `/api/stores/**` | any | stores, superadmin; allocations: plan, planner, ppc, stores, superadmin; GRN edit/delete/purge, unit edits, price, locations: superadmin; FG movement flag: stores, superadmin, user, padmin, u1, u2 |
| `/api/stores` stock counts (`StockCountController`) | any | stores, superadmin; approve: superadmin |
| `/api/hr/**` | hr, superadmin | same; designations: superadmin |
| `/api/tasks/me`, `/board`, `/done`, `/score`, `/team/**`, `/delegate`, `/{id}/cancel`, `/goals/**` | any (the login must be linked to an employee; team / delegate / cancel only for that employee's reporting manager; goals only when eligible) | same |
| `/api/tasks/coordinator` | coordinator, hr, superadmin | n/a |
| `/api/tasks/admin/**` | superadmin | superadmin (12-week eligibility) |
| `/api/admin/users/**`, `/api/admin/resync`, `/api/audit`, `/api/sales-history/**` | superadmin | superadmin |
| `/api/notifications` (list, count, mark read) | any | any |
| `/api/v6/**` | superadmin, user, padmin, qc, jss, planner, ppc, pm, plant, mis, plan, stores, dispatch, account, u1, u2 | per action, from `app_permission` (below) |

"any" = any authenticated role, including `sales` and `hr`. Check the controller before relying
on this table for a sensitive change. Annotations change often.

## 5. V6 configurable permissions (`app_permission`)

`BE:v6/PermissionService.java`. The Super Admin edits these at runtime
(`PUT /api/v6/permissions/{key}`). `superadmin` always holds every permission. Seeded defaults
(`V6Seeder`, applied once):

| Key | Meaning | Seeded roles |
|---|---|---|
| `JSS_PREPARE` | prepare/edit JSS tabs, submit | qc, jss |
| `JSS_APPROVE_SPEC` / `_ROUTE` / `_BOM` / `_MDS` | approve JSS tabs 1–4 | (Super Admin only) |
| `TEMPLATE_APPROVE` | approve machine document templates | (Super Admin only) |
| `RUN_PLAN`, `RUN_RELEASE` | plan / release runs, cancel production orders | planner, ppc, pm |
| `PO_EXECUTE` | start/pause/resume/stop operation POs, DPR | plant, mis, pm |
| `MAT_ISSUE` | issue/return rolls to operation POs | stores |
| `QC_DECIDE` | QC holds, completing operation POs | qc |
| `MASTER_REVIEW` | post-production master reconfirmation | qc |
| `DISPATCH` | dispatch FG against V6 orders | dispatch, padmin, u1, u2 |
| `READY_OVERRIDE` | confirm material-ready above allocation | (Super Admin only) |
| `ORDER_CLOSE` | close / short-close V6 orders | account, padmin |
| `DPR_CHECK` | "Checked by" on the daily production reports (BLM/PRD/F/01, 05, 08, 10, 12) | pm, ppc |
| `DPR_APPROVE` | "Approved by" on that report | qc |
| `ALT_REQUEST` | Request an alternate material on one production order | qc, pm, ppc, planner, plant, stores |
| `ALT_APPROVE_QC` | The QC approval of an alternate material | qc |
| `ALT_APPROVE_PM` | The Production Manager approval of an alternate material (must be a different person from the QC approver) | pm |

The live table may differ from these defaults. Read it with `GET /api/v6/permissions`.

V6 JSS approval gates are on in production (`oab.v6.enforce-gates`, default `true` in
`JssVersionService`). The test suite turns them off (`BE:src/test/resources/application.properties`)
except in the V6 tests.

## 6. Checklist when changing access

1. Frontend: `canAccess` (and `navTabs` / `landingPath` if needed) in `FE:src/lib/roles.js`; V6
   `PAGES` in `FE:src/lib/v6.js` if it is an Operations page.
2. Backend: every endpoint the screen calls. That includes blob **reads** at sign-in (module read
   matrix), granular endpoints, and `/api/**` the screen fetches with `useApi`.
3. Write a backend test that signs in as the **real** role and calls each endpoint (see
   `BE:src/test/java/.../Phase12RoleLoginsTest.java`, `RoleListTest.java` for patterns).
4. Write a frontend test that renders the page as that role (`installFetch(..., { role })` in
   `FE:src/test/harness.jsx`).
5. Confirm with the real login in a browser, not just Super Admin view-as.
