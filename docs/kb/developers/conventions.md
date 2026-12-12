# Conventions

How changes are made in this codebase: patterns already in the code, recipes for common
additions, testing expectations and git hygiene. Paths: `FE:` = `OAB-Frontend`,
`BE:` = `OAB-back/OAB-Backend` (Java under `src/main/java/com/bloomflex/oab/`).

## 1. Conventions in the code

**Work arrives as client "issue documents"** (for example "Issues 30.09", "27.11 Enhancements",
"V6 BF-G08"). Code comments cite the document and item that motivated a rule, and explain the
**why**, often including the bug that was found. Keep doing this. It is the main way the next
person learns why a strange-looking rule exists. Tests are named after the batch too
(`FE:src/test/issues30sa.test.jsx`, `BE:src/test/java/.../Issues30PurchaseTest.java`).

**Backend**
- Spring MVC controllers in `web/`, logic in `service/` (V6 in `v6/`). Data access is
  `JdbcTemplate` with hand-written SQL. There is no JPA or repository layer.
- Authorization lives on the server, always: `@PreAuthorize` with role-set constants declared
  at the top of each controller (`READ`, `WRITE`, `PLAN_WRITE`, …), or `AuthzService` for blob
  modules. Never rely on the frontend hiding a button.
- Errors are `ResponseStatusException(status, "reason written for an end user")`. The reason is
  shown in the UI (`server.error.include-message=always`), so make it a sentence a factory user
  understands, and never put internals or secrets in it.
- Conflicts are `409` (`VersionConflictException`). Wrong role is `403`. Only an invalid or
  expired token is `401`; the SPA logs out only on 401.
- Money, document numbers and stock movements are **server-authoritative**. The client may
  display its own calculation, but the server recomputes (for example `Module1Service` for
  invoices and `SequenceService` for numbers).
- State-changing calls that must not double-apply accept an `Idempotency-Key` header (invoice
  create, V6 actions via `v6/IdempotencyService.java`).
- Notable writes are recorded with `AuditService` (`audit_log`).
- Schema changes that can be additive are applied by the app at startup (`*SchemaUpgrade`).
  One-shot jobs are guarded by `StartupMarkers`. See [data-model.md](data-model.md) §3.
- New settings that must come from the Lambda environment need an `envToSysProp` line in
  `StreamLambdaHandler`.

**Frontend**
- Business rules live in `src/lib/*.js` as plain functions with unit tests. Pages and components
  compose them. When two screens disagreed on a rule, the fix was to move it into **one**
  function and use that everywhere (for example `src/lib/specs.js` for "which JSS row is spec X",
  and `src/lib/itemIdentity.js`).
- Numbers that must match the legacy app (OAB balances, pricing) are ports with line references
  (`src/lib/calc.js`, `src/lib/pricing.js`). Do not "simplify" them without checking the output.
- Blob data: `useData()` / `save(key, prev => next)` (always the functional form, so a 409 retry
  re-applies your change to fresh data) and `useFreshModule(key, tab)` to re-read a module when a
  screen or tab opens.
- Relational data: `useApi(path)` or an `xxxApi` helper in `src/api.js` / a `src/lib/*Api.js` file.
- Contended module-1 or module-6 operations go through granular endpoints (`ordersApi`,
  `purchaseApi`) followed by `reloadModule(...)`, never a whole-blob save.
- `localStorage` is never the source of truth for data. It holds only the session token and
  username. The role is re-confirmed by `/api/auth/me`.
- Gate on the **effective** `role` from `useAuth()`. Use `realRole` only for things that belong
  to the signed-in identity (for example showing the view-as switcher).
- Styling is plain CSS in `src/index.css`.
- **UI restyles change the look only.** Never rename headings or labels, drop, merge or hide
  columns, or add invented panels as part of a restyle; the client reads exact screen text. A
  text-parity checker (`wt/textparity.py`) lives in the shared workspace folder, outside both
  repos.

## 2. Recipes

### Add a new role (login)

Backend:
1. Add it to `ROLE_ORDER` in `web/UserAdminController.java`. Users & Access and the view-as
   switcher list roles from here.
2. Grant blob access in `service/AuthzService.java` (`MODULE_READ_ROLES` for every module the
   role's screens load, and `MODULE_WRITE_ROLES` only where it saves).
3. Add the role to each `@PreAuthorize` it needs, and to the class-level list on
   `v6/V6Controller.java` plus default `PermissionService.DEFINITIONS` if it uses Operations.
4. If an account must exist at go-live, seed it once with a `StartupMarkers`-guarded runner
   (pattern: `service/JssLoginSeeder.java`) or a reviewed seed SQL. Seed accounts must start
   with `must_change_password = TRUE`.
5. Tests: sign in as the role and call every endpoint the screens use. Assert both allowed
   (2xx) and refused (403) cases (patterns: `Phase12RoleLoginsTest`, `RoleListTest`).

Frontend:
1. `src/lib/roles.js`: `ROLE_LABEL`, `landingPath`, `canAccess` for each route; `navTabs` if it is
   an ops role; `V6_ROLES` and the `PAGES` roles in `src/lib/v6.js` if relevant.
2. A landing page and route in `src/App.jsx` if the role has its own screen.
3. Tests: render as the role with `installFetch(modules, { role: '<role>' })` from
   `src/test/harness.jsx`. Assert it lands on the right page and cannot open others.

Then go through the checklist in [roles-and-permissions.md](roles-and-permissions.md) §6.

### Add a new blob module

Prefer a relational table for anything new. Blobs suit small, low-contention, document-shaped
data. If a blob is still right:
1. Pick the next free id (14 at the time of writing; ids 9001–9031 are reserved for backups).
2. Frontend: add it to `KEY_TO_ID` and `emptyModules()` in `src/data.jsx`, and to the harness
   if tests need it.
3. Backend: add read and write role sets in `AuthzService`. A module missing from the maps is
   refused for everyone.
4. Optionally add a `MirrorService` case if other services need to query it relationally.
5. Use the functional `save` form and expect 409s.

### Add a new screen backed by a new table

1. **Schema:** add the table to `BE:src/test/resources/schema.sql` (H2) and
   `BE:scripts/schema-mysql.sql`, plus a `*SchemaUpgrade` runner (next free `@Order`) that
   creates it on MySQL with `utf8mb4_0900_ai_ci`, checks before every `ALTER`, and logs instead of
   throwing.
2. **Service:** `service/XxxService.java` with `JdbcTemplate`, `@Transactional` on multi-statement
   writes, user-facing `ResponseStatusException` reasons, and `AuditService` for notable writes.
3. **Controller:** `web/XxxController.java` with role constants and `@PreAuthorize` on every method.
4. **Backend tests:** MockMvc on H2 for happy path, validation and role refusals.
5. **Frontend API:** helper in `src/api.js` or `src/lib/xxxApi.js`. Business maths goes in `src/lib/xxx.js`.
6. **Screen:** `src/pages/Xxx.jsx` or a panel in `src/components/`; route in `src/App.jsx`
   wrapped in `RoleRoute`; `canAccess` (and `navTabs`) in `src/lib/roles.js`.
7. **Frontend tests:** a `src/test/xxx.test.jsx` that drives the flow through the harness.
8. **Docs:** update the user guide for the affected login in `docs/kb/users/` in the same commit.
9. **Deploy:** schema → backend → frontend ([deployment.md](deployment.md)).

## 3. Testing expectations

- Every behaviour change ships with tests in the repo it touches. Bug fixes start with a test
  that reproduces the bug.
- Both full suites must be green before pushing to `main`, because CI blocks the deploy on any
  failure. Run them locally with the flags in [local-development.md](local-development.md).
- Permission changes need a test that uses the **real role**, on the backend at minimum.
- UI changes: also check in a real browser on the throwaway H2 backend, signed in as the real
  role. Unit tests run on jsdom and miss layout problems (for example a column rendered 27 px
  wide).
- Do not change a test's expectation to make it pass unless the client asked for that behaviour
  change. Say so in the commit message.
- Keep tests deterministic. Avoid hard-coded calendar dates that will age out; one projections
  test had to be fixed for this.

## 4. Git hygiene (several sessions share these repos)

More than one person or session works in the same checkouts at the same time.

- **Never `git add -A` / `git add .` / `git commit -a`.** Stage the exact files you changed:
  `git add path/one path/two`.
- Run `git status` and `git diff --staged` before every commit. Anything you did not write is
  someone else's work in progress. Leave it alone: do not stage it, stash it, check it out or
  reset it.
- Never `git stash`, `git checkout -- <file>`, `git reset --hard` or `git clean` in a shared
  checkout without asking. They destroy other people's uncommitted work.
- Branch for work that should not deploy yet. `main` is production in both repos.
- Pull or rebase before pushing. If `main` moved, re-run the tests on the rebased result.
- Commit messages: one line saying what changed from the user's point of view, with the issue
  reference if any (for example `V6: QC 'Cleared' decision badge in green`).
- Never commit secrets, `.env.local` files, database dumps, crash logs (`hs_err_pid*.log`) or
  scratch JSON from login probes.
- "Deployed" means committed, pushed, CI green **and** the live artifact matches. Check all of
  them before you report it ([deployment.md](deployment.md) §7).
