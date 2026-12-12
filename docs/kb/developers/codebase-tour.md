# Codebase tour

A map of both repositories and the files to read first. Paths are relative to each repo root
(`FE:` = `OAB-Frontend`, `BE:` = `OAB-back/OAB-Backend`). Snapshot: FE `465661d`, BE `442cb96`.

## Read these first (about an hour)

| # | File | Why |
|---|---|---|
| 1 | `FE:src/lib/roles.js` | Every role, its landing page, its nav tabs and which routes it may open. |
| 2 | `FE:src/App.jsx` | The full route table. Every route is wrapped in `RoleRoute`. |
| 3 | `FE:src/auth.jsx` | Login, rep login, `/me` re-validation, `role` vs `realRole` (view-as). |
| 4 | `FE:src/api.js` | The HTTP client, error taxonomy and every granular API helper (`ordersApi`, `purchaseApi`, `indentApi`, …). |
| 5 | `FE:src/data.jsx` | How blob modules are loaded, versioned, saved, merged and retried on 409. `KEY_TO_ID` is the module id map. |
| 6 | `BE:src/main/java/com/bloomflex/oab/service/AuthzService.java` | Who may read/write each blob module, and who may allocate SO/INV/PO numbers. |
| 7 | `BE:src/main/java/com/bloomflex/oab/web/OabDataController.java` | The `/rest/v1/oab_data` compatibility endpoint the SPA loads/saves blobs through. |
| 8 | `BE:src/main/java/com/bloomflex/oab/service/ModuleStore.java` + `DataWriteService.java` + `MirrorService.java` | Optimistic locking and the blob → relational mirror. |
| 9 | `BE:src/main/java/com/bloomflex/oab/StreamLambdaHandler.java` | How Spring boots on Lambda and why env vars become system properties. |
| 10 | `BE:scripts/schema-mysql.sql` | The provisioning schema: every base table, with comments. |

Then read the screen you are about to change, its `src/lib/*` helpers and its tests.

## Frontend (`OAB-Frontend`)

```
.github/workflows/deploy.yml   push to main → test → build → S3 sync → CloudFront invalidation → live check
.claude/launch.json            local preview configs (vite :5173 / :5175, backend-on-H2 :8080 / :8090)
.env / .env.production         VITE_API_BASE (API origin); production value is baked in at build time
index.html                     loads CDN globals used by exports (SheetJS, jsPDF, html2canvas)
vite.config.js                 dev server :5173, /api + /rest proxy, vitest config (jsdom, src/test/setup.js)
README.md, CICD-SETUP.md       overview + pipeline notes
MIGRATION.md                   history of the parity migration from the legacy monolith (background only)
docs/kb/                       this knowledge base
src/
  main.jsx                     HashRouter + AuthProvider; guards number inputs against mouse-wheel edits
  App.jsx                      route table; Protected (auth + forced password change); Landing redirect
  auth.jsx                     AuthProvider / useAuth
  api.js                       fetch wrapper + granular endpoint helpers
  config.js                    API_BASE from VITE_API_BASE
  data.jsx                     DataProvider: blob modules, versions, save/reload, conflict banner
  index.css                    all styling (V2 look); no CSS framework
  components/                  ~80 shared panels and documents (see below)
  pages/                       one file per routed screen
  pages/ops/                   BloomFlex V6 Operations workspace (/ops/*)
  lib/                         business logic, pure where possible, unit-tested
  test/                        vitest suites, harness.jsx (fetch mock), setup.js (jsdom stubs)
```

### `src/pages/` (one per route)

| Area | Pages |
|---|---|
| Operations (Superstar / Padmin / SA) | `NewPO`, `PoToSo`, `OabBoard`, `DailyUpdate`, `FGLedger`, `Invoice`, `DispatchBySO`, `Dispatches` |
| Dashboards | `Dashboard` (Super Admin), `PDashboard` (Padmin), `SalesAdmin` (`/sdashboard`), `OpsOverview` |
| Department logins | `Plant`, `QC`, `PM`, `Scrap`, `Purchase`, `HR`, `Stores`, `JssDesk` |
| Sales | `RepPortal` (`/rep`), `QuotationDesk` (`/quotes`), `SalesAdmin` |
| Planning | `PpcDashboard` (`/ppc`), `MisStatus` (`/mis`), `PlanReadiness` (`/plan`), `WeeklyPlanner` (`/planner`), `DailyBoard` (`/board`), `Production`, `Reports`, `Projections` |
| Admin | `MasterData` (`/master`) |
| Auth | `Login` |
| V6 | `pages/ops/OpsWorkspace.jsx` (layout + sub-routes from `lib/v6.js` `PAGES`) and its pages: `JssMaster`, `SalesOrders`, `MaterialReadiness`, `CalendarPage`, `PlannerV6`, `ProductionOrders`, `Execution`, `QualityControl`, `MasterReviews`, `StoresRolls`, `DispatchV6`, `Invoicing`, `ReportsV6`, `RoutesOps`, `OpsDashboard`, `OpDocuments` |

### `src/components/` (grouped)

- **Shell and access:** `Shell.jsx` (header, nav, view-as switcher), `RoleRoute.jsx`, `RoleSwitcher.jsx`, `ChangePasswordGate.jsx`, `Modal.jsx`, `V2Ui.jsx`, `badges.jsx`.
- **Documents (print/PDF):** `InvoiceDoc`, `ProformaDoc`, `ProformaModal`, `PackingListModal`, `PurchaseOrderDoc`, `RollSticker`, `SpecSheet`, `JssReport`.
- **JSS / BOM / QC:** `JssEditor`, `JssPlanningPanel`, `BomPanel`, `BomApproval`, `SpecFields`, `SubstrateLayers`, `Artwork`, `CapaPanel`, `CertificatePanel`, `CsaPanel`, `CsaRequestCard`, `CsaToJssPanel`.
- **Stores and stock:** `StoresStockPanel`, `StoresIssueHistory`, `StockMovementReport`, `StockReconciliation`, `RollScanBox`, `GrnAdmin`, `RawMaterialPanel`, `MaterialAssignPanel`, `IndentPanel`, `FgEntryPanel`, `FgValuePanel`, `FgAllocModal`.
- **Planning:** `ThreeDayPlanner`, `MachineCalendar`, `MachineHoursPanel`, `MisStatusBoard`, `PlanDownloads`, `SoBomDownloads`, `SoWastagePanel`.
- **Sales:** `Rep*Tab`, `Sales*Tab`, `SalesUsersPanel`, `SalesHistoryPanel`, `LeadsAdmin`, `LeadImport`, `LeadCustomerPicker`, `KamPanel`, `NegoPanel`, `ConversionQueue`.
- **Admin:** `UsersAccess`, `CustomersAdmin`, `DropdownAdmin`, `PurchaseOrdersTab`, `SupplierFinder`, `PortalEntry`, `TransportReport`.

### `src/lib/` (the business rules)

| File | What it owns |
|---|---|
| `roles.js` | role labels, landing paths, nav tabs, `canAccess(role, path)`, `V6_ROLES` |
| `v6.js` | V6 API client and the Operations page list with per-page roles |
| `useApi.js` | small fetch hook for relational endpoints (race-safe) |
| `useFreshModule.js` | re-read a blob module when a screen or tab opens |
| `merge.js` | field-aware 3-way merge for module 1 saves (prevents stale-tab reverts) |
| `calc.js` | core OAB balance maths ported from the legacy app (keep numbers identical) |
| `specs.js` | one rule for "which JSS row is spec X" when the JSS list has duplicates |
| `bom.js`, `bomExport.js`, `soMaterial.js` | BOM requirement scaling, department-wise BOM export, SO material |
| `pricing.js` | Price Master lookup, sale/cost pricing |
| `fg.js` | FG ledger maths (module 9) |
| `itemIdentity.js`, `itemWidth.js`, `material.js` | item identity kept consistent across module 6's two copies; widths |
| `seq.js` | document number formats (must match `SequenceService`) |
| `sales.js`, `salesAdmin.js`, `repFlow.js`, `repPortal.js`, `csa.js`, `csaFields.js`, `nego.js`, `kam.js`, `salesTargets.js`, `salesHistory.js` | sales system (module 12) |
| `projections.js` | Future Projections (module 10) |
| `invoicePdf.js`, `oabPdf.js`, `issueSlipPdf.js`, `tablePdf.js`, `pdf.js`, `xlsx.js`, `oabExport.js` | PDF / Excel output |
| `transport.js`, `dashboard.js`, `matReport.js`, `scrapChart.js` | reports |

## Backend (`OAB-Backend`)

```
.github/workflows/deploy.yml   push to main → mvn clean package (tests) → update-function-code → smoke test
template.yaml                  SAM: Lambda oab-backend + HTTP API + IAM role (infra changes only)
pom.xml                        Spring Boot 3.4.1, Java 21, aws-serverless-java-container, jjwt 0.12, H2 (test), shade plugin
README.md                      API overview, provisioning, authz matrix (partly historical)
DEPLOYMENT-LAMBDA.md           SAM deploy, CORS two gates, frontend redeploy
CICD-SETUP.md                  pipeline + "code-only deploy" warning
HR-MODULE.md                   HR module + auth hardening notes
scripts/                       schema, migrations, Python runners, read-only checkers, dev H2 seed
src/main/java/com/bloomflex/oab/
  OabBackendApplication.java   Spring Boot main (local runs)
  StreamLambdaHandler.java     Lambda entry point
  config/                      SecurityConfig (filter chain, public paths), CorsConfig
  security/                    JwtService (issue/verify HS256), JwtAuthFilter
  web/                         REST controllers (~30)
  service/                     business logic, schema upgrades, startup markers
  v6/                          BloomFlex V6 (controller, services, schema, seeder, permissions)
src/main/resources/            application.properties (+ -dev, -prod, -lambda)
src/test/java/...              46 JUnit/SpringBootTest classes + 1 support class (MockMvc on H2)
src/test/resources/            application.properties (H2), schema.sql (H2 mirror of the MySQL schema)
```

### Controllers (`web/`) by base path

| Base path | Controller | Service(s) |
|---|---|---|
| `/api/auth` | `AuthController` | `UserService`, `JwtService`, `ModuleStore` |
| `/rest/v1/oab_data` | `OabDataController` | `ModuleStore`, `DataWriteService`, `MirrorService` |
| `/api` (reads: customers, prices, specs, suppliers, oab-rows, invoices, summary) | `ApiController` | JDBC over mirrored tables |
| `/api` (sales-orders, invoices, oab-rows/*) | `Module1Controller` | `Module1Service` |
| `/api/seq` | `SeqController` | `SequenceService` |
| `/api/purchase-orders` | `PurchaseController` | `PurchaseService` |
| `/api/purchase-indents` | `IndentController` | `IndentService` |
| `/api/rm-rates` | `RmRateController` | `RmRateService` |
| `/api/master` | `MasterDataController` | `MasterDataService` |
| `/api/jss`, `/api/jss-artwork`, `/api/bom` | `JssController`, `ArtworkController`, `BomController` | `JssPlanService`, `BomService` |
| `/api/planning`, `/api/planning/auto`, `/api/planning/machine-calendar` | `PlanningController`, `AutoPlannerController`, `MachineCalendarController` | `PlanningService`, `BomApprovalService`, `AutoPlannerService`, `MachineCalendarService` |
| `/api/production` | `ProductionController` | `ProductionService` |
| `/api/reports` | `ReportController` | `ReportService` |
| `/api/overview` | `OverviewController` | `OverviewService` |
| `/api/stock` | `StockController` | `StockService` |
| `/api/stores` | `StoresController`, `StockCountController` | `StoresService`, `StockCountService` |
| `/api/hr` | `HrController` | `HrService`, `HrPayService` |
| `/api/sales-history` | `SalesHistoryController` | `SalesHistoryService` |
| `/api/notifications` | `NotificationController` | `NotificationService` |
| `/api/audit` | `AuditController` | `AuditService` |
| `/api/admin`, `/api/admin/users` | `AdminController` (resync), `UserAdminController` | `MirrorService`, `UserService` |
| `/api/v6` | `v6/V6Controller` | `JssVersionService`, `MdsService`, `RouteOpsService`, `V6PlanService`, `OperationPoService`, `V6DispatchService`, `V6ReportService`, `PermissionService`, `IdempotencyService` |

Cross-cutting: `web/ApiErrorHandler.java` (error bodies), `web/VersionConflictException.java` (→ 409),
`service/AuditService.java` (`audit_log`), `service/StartupMarkers.java` (one-shot job markers).

### `scripts/`

| Kind | Files |
|---|---|
| Provisioning | `schema-mysql.sql`, `seed-users.sql`, `seed-hr-users.sql`, `seed-planning-users.sql` |
| Migrations (SQL) | `migrate-*.sql`, `hr-migration.sql`, `add-user-phone.sql`, `fix-invoice-counter.sql` |
| Migration runners (Python) | `apply-*.py`: read DB connection from the Lambda's configuration via the AWS CLI, so nothing is typed or stored |
| Read-only checkers | `check-bom.py`, `check-despatch-forms.py` |
| Support | `reset-user-password.py` (sets a new hash and forces a change at next sign-in) |
| Local dev | `dev/dev-h2.cmd`, `dev/dev-h2-alt.cmd`, `dev/dev-seed.sql` (see [local-development.md](local-development.md)) |

Note: the backend working folder also holds git-ignored JVM crash logs (`hs_err_pid*.log`,
`replay_pid*.log`) and scratch JSON from local runs. They are not part of the repo.

## Related

- [architecture.md](architecture.md) · [data-model.md](data-model.md) · [roles-and-permissions.md](roles-and-permissions.md)
