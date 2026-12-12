# Architecture

How the OAB / BloomFlex ERP fits together. Written against committed `main`:
frontend `465661d`, backend `442cb96` (both include the V6 release).

Two repositories:

| Repo | What it is | Root used in paths below |
|---|---|---|
| `OAB-Frontend` | React 18 + Vite single-page app (HashRouter), static files | `FE:` |
| `OAB-Backend` (under `OAB-back/`) | Spring Boot 3.4 / Java 21 API, runs on AWS Lambda | `BE:` |

## 1. The big picture

```mermaid
flowchart LR
    subgraph Browser
        SPA["React SPA<br/>(HashRouter, JWT in localStorage)"]
    end
    subgraph AWS["AWS ap-south-1"]
        CF["CloudFront<br/>(HTTPS, SPA 403/404 → index.html)"]
        S3[("S3 bucket<br/>static dist/")]
        APIGW["API Gateway HTTP API<br/>(payload v2, CORS preflight gate)"]
        subgraph VPC["VPC (private subnets)"]
            L["Lambda oab-backend<br/>StreamLambdaHandler → Spring Boot<br/>(JWT filter, Spring CORS gate, controllers)"]
            RDS[("MySQL 8 on RDS<br/>schema oabdb (private)")]
        end
        CW["CloudWatch Logs"]
    end
    SPA -- "GET index.html / assets" --> CF --> S3
    SPA -- "fetch /api/**, /rest/** + Bearer JWT" --> APIGW --> L
    L -- "JDBC (Hikari, pool of 2)" --> RDS
    L -- stdout --> CW
```

- The frontend never talks to the database. Every read and write goes through the API.
- The frontend is built once with the API base URL baked in (`VITE_API_BASE` from
  `FE:.env.production`, read by `FE:src/config.js`; `FE:src/api.js` prefixes every call with it).
- There is no server-side session. The browser holds a signed JWT and sends it as
  `Authorization: Bearer …` on each request.

## 2. Request flow, step by step

1. **Static load.** The browser fetches `index.html` and the hashed `assets/index-*.js`
   from CloudFront, which serves them from the S3 bucket. CloudFront caches aggressively,
   so every frontend deploy must be followed by an invalidation (see [deployment.md](deployment.md)).
   Routing is hash-based (`#/po`, `#/stores`, …), so deep links never reach S3 as real paths.
2. **Preflight.** Calls are cross-origin (CloudFront origin → API Gateway origin), so the
   browser sends an `OPTIONS` preflight. In the live setup API Gateway answers it from its own
   CORS configuration (gate 1).
3. **Lambda invocation.** API Gateway proxies the request (`ANY /{proxy+}`) to the
   `oab-backend` function. `BE:src/main/java/com/bloomflex/oab/StreamLambdaHandler.java`
   boots Spring once per container (static initializer = cold start) and then hands every
   event to Spring MVC through `aws-serverless-java-container` (`getHttpApiV2ProxyHandler`).
4. **Spring Security chain** (`BE:.../config/SecurityConfig.java`):
   - Spring CORS (`BE:.../config/CorsConfig.java`) checks the `Origin` against
     `app.cors.allowed-origins` (gate 2). A disallowed origin gets `403 Invalid CORS request`
     before authentication even runs.
   - `JwtAuthFilter` (`BE:.../security/JwtAuthFilter.java`) parses the bearer token and puts a
     single authority `ROLE_<ROLE>` on the request. A bad or expired token leaves the request
     anonymous.
   - `/api/auth/**`, `/api/health`, `/error` are public; `/api/**` and `/rest/**` need a valid
     token (else `401 {"error":"Unauthorized"}`); anything else is denied.
5. **Authorization.** Two styles, both on the server:
   - `@PreAuthorize("hasAnyRole(...)")` on controllers (most `/api/**` endpoints).
   - `AuthzService` (`BE:.../service/AuthzService.java`) for the blob-module endpoint
     (`checkModuleRead` / `checkModuleWrite`), the number allocator (`checkSeqAllocate`) and
     ad-hoc `requireRole` calls.
   - V6 actions additionally check data-driven permissions in `app_permission`
     (`BE:.../v6/PermissionService.java`).
   See [roles-and-permissions.md](roles-and-permissions.md).
6. **Service + JDBC.** Services use `JdbcTemplate` directly (no JPA entities). Writes that
   must be atomic are `@Transactional`.
7. **Response.** Errors are `ResponseStatusException`s whose reason is shown to the user
   (`server.error.include-message=always` in `BE:src/main/resources/application.properties`).
   `FE:src/api.js` turns them into an error taxonomy: `401` logs out, `403` = `forbidden`
   (not a logout), `409` = `conflict` (reload and retry).

### CORS: two gates

| Gate | Where | Configured by |
|---|---|---|
| 1. Preflight | API Gateway HTTP API CORS configuration | AWS console/CLI (out of band; not in `template.yaml`) |
| 2. Actual request | Spring `http.cors()` → `CorsConfig` | Lambda env var `APP_CORS_ALLOWED_ORIGINS` |

A new frontend origin must be added to **both**. The symptom of updating only gate 1 is a
`204` preflight followed by `403 Invalid CORS request` on the real call. This is documented in
`BE:DEPLOYMENT-LAMBDA.md` ("CORS has TWO gates").

> Note: the comments in `BE:template.yaml` say CORS is deliberately *not* configured on API
> Gateway. That describes the template, not the live stack: production has CORS set on API
> Gateway as well (changed with the CLI). Do not "fix" one side without the other.

### Configuration on Lambda

`aws-serverless-java-container` does not expose Lambda environment variables to Spring's
`Environment`. `StreamLambdaHandler`'s static block therefore copies them into JVM system
properties before Spring starts:

| Lambda env var | System property |
|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | `spring.datasource.url/username/password` |
| `APP_JWT_SECRET` | `app.jwt.secret` |
| `APP_CORS_ALLOWED_ORIGINS` | `app.cors.allowed-origins` |
| `SPRING_PROFILES_ACTIVE` | `spring.profiles.active` |

It also defaults the MySQL driver and a tiny Hikari pool (`minimum-idle=0`,
`maximum-pool-size=2`), because a Lambda container serves one request at a time.

If you add a new setting that must come from the Lambda environment, add an
`envToSysProp(...)` line here. Putting `${MY_VAR}` in a properties file is not enough on Lambda.

## 3. Authentication

### Staff login

- `POST /api/auth/login` (`BE:.../web/AuthController.java`) looks the user up in `app_user`
  (case-insensitive username), checks the bcrypt hash and the `disabled` flag, records
  `last_login`, and returns `{token, username, role, mustChangePassword}`.
- Tokens are HS256, carry `sub` = username and a `role` claim, and live for
  `app.jwt.expiration-ms` (24 h) (`BE:.../security/JwtService.java`).
- The frontend stores the token, user and role in `localStorage` (`blm_token`, `blm_user`,
  `blm_role`) (`FE:src/auth.jsx`).
- On every page load `GET /api/auth/me` re-validates the token. The role the **server** reports
  replaces whatever is in `localStorage`, so editing `blm_role` by hand changes nothing.
  `401/403` logs out. A network failure keeps the session.
- The role comes from the **token**, not a fresh database read. A role change made in
  Users & Access takes effect when the user signs in again.

### Sales-rep login

- Sales reps are **not** in `app_user`. They live in module 12 (`sales_users` in the sales blob),
  managed by the Sales Admin.
- `POST /api/auth/sales-rep-login` scans that blob and, on a match, issues a JWT with role
  `sales`. The response also carries `repId` and `display_name`, which the SPA keeps
  (`blm_rep_id`, `blm_rep_name`) because every rep allocation in the blob is keyed by rep id.
- Rep passwords are stored in the blob as entered (no hashing). `OabDataController` removes them
  from module 12 for every role except `sadmin` and `superadmin`, and puts them back when those
  roles save the blob (`BE:.../web/OabDataController.java`).
- The Login page (`FE:src/pages/Login.jsx`) has one form. It tries the staff `login` first
  and, if that fails, retries the same credentials with `repLogin`.
- `app_user` also keeps a reversible `password_enc` copy so the Super Admin can reveal a
  password in Users & Access (`GET /api/admin/users/{id}/password`). It is captured at the
  next successful login for older accounts (`UserService.rememberPasswordIfMissing`).

### Forced first-login password change

- `app_user.must_change_password` is set for newly provisioned and reset accounts.
- `login` and `/me` both return `mustChangePassword`. The SPA does not persist that flag; it
  trusts the server each time.
- `FE:src/App.jsx` `Protected` renders `ChangePasswordGate` (`FE:src/components/ChangePasswordGate.jsx`)
  in place of the whole app until the change succeeds.
- `POST /api/auth/change-password` takes the username from the token (never the body),
  re-checks the current password, requires at least 6 characters and a different value, then
  clears the flag (`UserService.changeOwnPassword`).

### Super Admin "view as" role switcher

- A Super Admin can render the app as any other role from the header badge
  (`FE:src/components/RoleSwitcher.jsx`, roles listed from `GET /api/admin/users/roles`).
- `FE:src/auth.jsx` exposes two values:
  - `realRole`: the signed-in identity's role (from the server).
  - `role`: the **effective** role every screen gates on. It is the viewed role while a
    Super Admin is viewing as one, otherwise `realRole`.
- The choice is kept in `sessionStorage` (`blm_view_as`), so it is per browser tab. It is
  honoured only while the server still says `superadmin`.
- This is a **UI preference only**. The token is unchanged, so every request is still
  authorised as `superadmin` on the backend. A screen that looks right "as PLAN" can still call
  an endpoint the real `plan` login would be refused. Always verify permissions with the real
  login or a backend test.

## 4. Data architecture in one paragraph

Much business data is stored as **JSON "blob modules"**: one row per module in `oab_module`
(1 = OAB orders + invoice register, 2 = JSS specs, 6 = purchase / item master, 9 = FG ledger,
12 = sales, 13 = BOM, …). The SPA loads them at sign-in through a PostgREST-compatible endpoint
(`/rest/v1/oab_data`), edits them in memory and saves whole blobs back with an optimistic-lock
`version` (stale save → `409`). Some blobs are mirrored into relational tables in the same
transaction (`MirrorService`). Contended operations such as creating sales orders, invoices,
purchase orders and GRNs use granular `/api/**` endpoints that change the blob server-side.
Newer domains (planning, production, stores, HR, V6 operations) are fully relational. Details:
[data-model.md](data-model.md).

## 5. Where each concern lives

| Concern | Frontend | Backend |
|---|---|---|
| Routing + route gating | `src/App.jsx`, `src/components/RoleRoute.jsx`, `src/lib/roles.js` | n/a |
| Nav tabs per role | `src/lib/roles.js` `navTabs`, `src/components/Shell.jsx` | n/a |
| V6 Operations pages per role | `src/lib/v6.js` `PAGES`, `src/pages/ops/OpsWorkspace.jsx` | `v6/PermissionService.java` |
| Auth state, view-as | `src/auth.jsx`, `src/components/RoleSwitcher.jsx` | `web/AuthController.java`, `security/*` |
| HTTP client + error taxonomy | `src/api.js` | `web/ApiErrorHandler.java`, `web/VersionConflictException.java` |
| Blob load/save, OCC, module-1 merge | `src/data.jsx`, `src/lib/merge.js`, `src/lib/useFreshModule.js` | `web/OabDataController.java`, `service/ModuleStore.java`, `service/DataWriteService.java` |
| Blob → relational mirror | n/a | `service/MirrorService.java` |
| Module read/write authz | (tolerates 403 per module) | `service/AuthzService.java` |
| Document numbers (SO/INV/PO) | `src/api.js` `allocateNumber`, `src/lib/seq.js` | `service/SequenceService.java`, `web/SeqController.java` (`doc_counter`) |
| Orders / invoices (module 1) | `ordersApi` in `src/api.js` | `web/Module1Controller.java`, `service/Module1Service.java` |
| Purchase / indents (module 6) | `purchaseApi`, `indentApi` in `src/api.js` | `web/PurchaseController.java`, `service/PurchaseService.java`, `service/IndentService.java` |
| Master data (items, machines, routes, departments) | `src/pages/MasterData.jsx` | `web/MasterDataController.java`, `service/MasterDataService.java` |
| Planning / production | `src/pages/PpcDashboard.jsx`, `WeeklyPlanner.jsx`, `DailyBoard.jsx`, `Production.jsx` | `web/PlanningController.java`, `service/PlanningService.java`, `service/ProductionService.java`, `service/AutoPlannerService.java`, `service/MachineCalendarService.java` |
| Stores (GRN, rolls, issues, allocations) | `src/pages/Stores.jsx` + `src/components/Stores*` | `web/StoresController.java`, `service/StoresService.java`, `service/StockCountService.java` |
| HR | `src/pages/HR.jsx` | `web/HrController.java`, `service/HrService.java`, `service/HrPayService.java` |
| V6 operations (JSS versions, runs, operation POs, QC, dispatch) | `src/pages/ops/*`, `src/lib/v6.js` | `v6/*` (`V6Controller`, `JssVersionService`, `V6PlanService`, `OperationPoService`, …) |
| Audit trail | n/a | `service/AuditService.java` (`audit_log`), `web/AuditController.java` |
| Schema evolution at startup | n/a | `service/*SchemaUpgrade.java`, `v6/V6Schema.java` |
| Lambda bootstrap | n/a | `StreamLambdaHandler.java`, `template.yaml` |
| CI/CD | `.github/workflows/deploy.yml` | `.github/workflows/deploy.yml` |

## Related

- [codebase-tour.md](codebase-tour.md): folder map and what to read first
- [deployment.md](deployment.md): pipelines, migrations, rollback
- `BE:DEPLOYMENT-LAMBDA.md`, `BE:CICD-SETUP.md`, `FE:CICD-SETUP.md`
