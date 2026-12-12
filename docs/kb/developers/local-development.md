# Local development

How to run and test the frontend and backend on a workstation. Paths: `FE:` = `OAB-Frontend`,
`BE:` = `OAB-back/OAB-Backend`.

**Never point a local backend at the production database.** The production RDS is private
anyway. For a full app in a browser, use the throwaway in-memory H2 setup (§4).

## 1. Prerequisites

| Tool | Version | Used for |
|---|---|---|
| JDK | 21 (Temurin is used in CI) | backend build and tests |
| Maven | 3.9+ | backend (`pom.xml`: Spring Boot 3.4.1) |
| Node.js | 20 in CI; 24 works locally with the flags in §5 | frontend (Vite 5, Vitest 2) |
| npm | bundled with Node | `npm ci` |
| MySQL 8 | optional | only for the `dev` profile against a local database |
| Python 3 + `pymysql` (+ `bcrypt`) | optional | only for `BE:scripts/*.py` migration runners and checkers |
| AWS CLI | optional | deploy and runner scripts only |

## 2. Frontend

```bash
cd OAB-Frontend
npm ci
npm run dev        # Vite on http://localhost:5173
npm run build      # dist/ (reads .env.production)
npm run preview    # serves dist/ on :4173
```

- The API origin comes from `VITE_API_BASE` (`FE:.env` for dev, `FE:.env.production` for builds;
  read in `FE:src/config.js`). Leave it **empty** to use the Vite proxy: `/api`, `/rest` and
  `/h2-console` go to `VITE_BACKEND_URL` or `VITE_API_BASE`, default `http://localhost:8080`
  (`FE:vite.config.js`).
- Do not point a dev server at the production API unless you mean to work on live data. The
  production API also rejects `localhost` origins through CORS.
- Excel and PDF export need CDN globals (SheetJS, jsPDF, html2canvas) loaded by `FE:index.html`.
  Offline, those buttons fail; the rest of the app works.

## 3. Backend against MySQL (`dev` profile)

`spring.profiles.active=dev` is the default (`BE:src/main/resources/application.properties`).
The dev datasource reads `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, with a localhost MySQL fallback
(`application-dev.properties`).

```bash
cd OAB-back/OAB-Backend
# one-time, against your own local MySQL:
mysql -u <user> -p < scripts/schema-mysql.sql
mysql -u <user> -p oabdb < scripts/seed-users.sql
mvn spring-boot:run                 # http://localhost:8080, health: GET /api/health
```

On startup the `*SchemaUpgrade` runners and `V6Schema` add any newer tables and columns
(see [data-model.md](data-model.md) §3). A fresh `schema-mysql.sql` database therefore reaches
the current shape on first boot.

## 4. Whole app in a browser on throwaway H2 (recommended for UI checks)

`BE:scripts/dev/dev-h2.cmd` (Windows) starts the backend on an in-memory H2 database built from
the **test** schema and a small seed:

- Schema: `BE:src/test/resources/schema.sql`. V6 and the upgrade runners add the rest at startup.
- Seed: `BE:scripts/dev/dev-seed.sql`. It creates a few logins (Super Admin, Stores, HR; the dev
  passwords are in its header comment), blob modules 1/2/6/9, spec prices, departments, items
  and more.
- CORS is allowed for `http://localhost:5173`.

Then start Vite with `VITE_API_BASE` empty so the proxy forwards to `:8080`.

`FE:.claude/launch.json` has ready-made pairs:

| Name | Port | What |
|---|---|---|
| `oab-backend-h2` | 8080 | `scripts/dev/dev-h2.cmd` |
| `oab-frontend` | 5173 | Vite, proxies to :8080 |
| `oab-backend-h2-alt` | 8090 | `scripts/dev/dev-h2-alt.cmd` (database `oabdev2`, CORS :5175) |
| `oab-frontend-alt` | 5175 | Vite with `VITE_BACKEND_URL=http://localhost:8090` |

Use the `-alt` pair when another session already holds 8080/5173.

How the script works, and the gotchas behind each setting (each one has cost a restart):

1. **H2 is a test-scope dependency**, so the run needs `-Dspring-boot.run.useTestClasspath=true`.
2. **`application-dev.properties` would still win the datasource** and silently try MySQL. Every
   request then fails with "Failed to obtain JDBC Connection". The script therefore forces the
   H2 URL, driver, `spring.sql.init.*` and file locations through `SPRING_APPLICATION_JSON`.
3. **`classpath:schema.sql` does not resolve under `spring-boot:run`**. The script uses `file:`
   with an absolute path.
4. It runs Maven **offline** (`mvn -o`), so build online once first to fill `~/.m2`.
5. Blobs seeded straight into `oab_module` are **not mirrored** until saved. Screens that read
   mirrored tables (for example the invoice register reading `invoice`) stay empty until you
   `POST /api/admin/resync` as Super Admin, or save the module once from the UI.
6. Data is lost when the process stops, which is the point.

On macOS/Linux, export the same `SPRING_APPLICATION_JSON` and `APP_CORS_ALLOWED_ORIGINS` the
script sets, then run `mvn spring-boot:run -Dspring-boot.run.useTestClasspath=true`.

## 5. Tests

### Backend

```bash
cd OAB-back/OAB-Backend
mvn test -DargLine="-javaagent:<path to ~/.m2>/repository/net/bytebuddy/byte-buddy-agent/1.15.11/byte-buddy-agent-1.15.11.jar -Xmx640m"
```

Why the flags:
- Every `@SpringBootTest` triggers Mockito's inline mock maker, which **self-attaches** a ByteBuddy
  agent. On JDK 21 under memory pressure the self-attach can fail. Mockito caches the failure, so
  **every** test class then errors with `Could not initialize plugin: MockMaker`. That is
  environmental, not a code bug. Loading the agent up front with `-javaagent` avoids the
  self-attach completely.
- `-Xmx640m` stops forked JVMs failing to start ("forked VM terminated without saying goodbye")
  on a memory-constrained machine.
- `pom.xml` sets no `<argLine>` of its own (only `net.bytebuddy.experimental=true`), so passing
  `-DargLine` on the command line is safe.
- CI on Linux runs plain `mvn -B -ntp clean package` without these flags.

Tests run on in-memory H2 (`BE:src/test/resources/application.properties` + `schema.sql`) with
MockMvc. No database or network is needed. V6 JSS gates are off by default in tests
(`oab.v6.enforce-gates=false`); the V6 tests switch them on.

### Frontend

```bash
cd OAB-Frontend
NODE_OPTIONS="--max-old-space-size=1536" npx vitest run --pool=forks --poolOptions.forks.singleFork=true --fileParallelism=false
# one file:
npx vitest run src/test/login.test.jsx
```

Why the flags: on Node 24 the default parallel workers can exhaust memory. Symptoms are
"Worker exited unexpectedly" or "Committing semi space failed". One fork, run sequentially, is
slower but reliable. CI (Node 20) runs plain `npm test`.

Things that look like failures but are not:
- `src/test/live.e2e.test.js` and `src/test/mergeLive.e2e.test.js` are opportunistic live checks.
  They skip when nothing answers on `http://localhost:8080` (override the target with
  `OAB_E2E_BASE`). If a stale or empty backend **is**
  running there, they run and fail (for example on an empty sales module). Stop that backend,
  or ignore those two files.
- A suite that **hangs** with one node process growing to gigabytes is almost always a React
  render loop in the component under test, not the runner. The usual culprit is a
  `useCallback`/`useEffect` that depends on a caller-supplied inline function prop. Find the
  hanging file by running files one at a time.
- Leftover vitest processes from killed runs make results unreliable. Kill old `node` processes
  before re-running.

Test infrastructure: `FE:src/test/setup.js` stubs jsdom gaps and the CDN globals.
`FE:src/test/harness.jsx` `installFetch(modules, { role, conflictOnce, forbidRead, … })` mocks
the whole backend contract: blob GET/POST with versions, 409 once, 403 reads, `/api/seq`,
module-1 granular endpoints, `/api/auth/me`.

## 6. Useful local checks

- Bad-credential login probe: `POST /api/auth/login` with a nonsense user should answer `401`
  quickly. A `5xx` or a hang means the app or database is unhealthy.
- `GET /api/health` is public.
- Role behaviour: sign in with the real login for that role. Super Admin view-as does not
  exercise backend permissions (see [roles-and-permissions.md](roles-and-permissions.md)).
