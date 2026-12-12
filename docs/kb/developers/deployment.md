# Deployment

How code reaches production, how schema changes are applied, and how to roll back. Paths:
`FE:` = `OAB-Frontend`, `BE:` = `OAB-back/OAB-Backend`. No secrets appear here. Database
credentials, the JWT secret and the CORS allow-list live only in the Lambda's environment
configuration.

## 1. Production at a glance

| Piece | Name / location | Notes |
|---|---|---|
| Region | `ap-south-1` | |
| Backend | Lambda `oab-backend` (Java 21), behind an API Gateway HTTP API | VPC-attached; reaches RDS privately |
| Database | MySQL 8 on RDS, schema `oabdb` | private (security-group locked to the app) |
| Frontend | S3 bucket + CloudFront distribution | identifiers are in `FE:.github/workflows/deploy.yml` (`BUCKET`, `DISTRIBUTION_ID`, `LIVE_URL`) |
| CI | GitHub Actions + AWS OIDC (no stored keys) | one workflow per repo, push to `main` deploys |

`main` is production in both repos. **A push to `main` goes straight to users.** Use a branch
for anything that should not be live yet.

## 2. CI pipelines

### Backend: `BE:.github/workflows/deploy.yml`

Trigger: push to `main` (re-checked against the repo's real default branch), or manual
"Run workflow". Steps:

1. JDK 21 (Temurin), `mvn -B -ntp clean package`. This runs **all tests on H2**; a failure stops the deploy.
2. Confirm `target/oab-backend-1.0.0.jar` exists.
3. Assume the OIDC role `oab-cicd-backend`, which may only update this function's code.
4. `aws lambda update-function-code --zip-file fileb://target/oab-backend-1.0.0.jar`, then
   `aws lambda wait function-updated`.
5. Verify `State=Active`, `LastUpdateStatus=Successful`.
6. Smoke test: `POST /api/auth/login` with a nonsense user. `400/401/403` passes, `5xx`/no
   response fails.

It is a **code-only** deploy. It never touches the database, environment variables, VPC or IAM
(`BE:CICD-SETUP.md`). Concurrency group `deploy-backend` runs one at a time and never cancels
a running deploy.

### Frontend: `FE:.github/workflows/deploy.yml`

1. Node 20, `npm ci`, `npm test` (a failure stops the deploy), `npm run build` (bakes
   `VITE_API_BASE` from `.env.production`).
2. Assume the OIDC role `oab-cicd-frontend`.
3. `aws s3 sync dist/ s3://<bucket>/ --delete`.
4. `aws cloudfront create-invalidation --paths "/*"`, then wait for it to complete.
5. Fetch the live URL. It must return 200 and reference an `/assets/index-*.js` bundle.

Concurrency group `deploy-frontend` cancels an in-flight run when a newer push arrives.

A full backend run takes about 2 minutes. Watch it in the repo's Actions tab, or with `gh run watch`.

## 3. Manual fallback (when CI is unavailable)

Only from a clean checkout of the exact commit you mean to ship. Do not deploy a working tree
that contains another session's uncommitted edits.

**Backend (code only):**
```bash
cd OAB-back/OAB-Backend
mvn -B clean package                         # tests must pass
aws lambda publish-version --function-name oab-backend --region ap-south-1 \
    --description "pre-<commit>"             # rollback point for the CURRENT code (optional but recommended)
aws lambda update-function-code --function-name oab-backend --region ap-south-1 \
    --zip-file fileb://target/oab-backend-1.0.0.jar
aws lambda wait function-updated --function-name oab-backend --region ap-south-1
```

**Frontend:**
```bash
cd OAB-Frontend
npm ci && npm test && npm run build
aws s3 sync dist/ s3://<bucket>/ --delete
aws cloudfront create-invalidation --distribution-id <distribution-id> --paths "/*"   # REQUIRED
```
Without the invalidation, users keep getting the old bundle (CloudFront caches for about a day).
Users who already have the app open may still need a hard refresh.

**Infrastructure / environment** (memory, VPC, DB URL, JWT secret, CORS origins): `sam deploy`
with `BE:template.yaml` (see `BE:DEPLOYMENT-LAMBDA.md`), or `aws lambda update-function-configuration`.
`--environment` replaces the **whole** variable map, so send every existing variable, not just
the one you changed. A new frontend origin must also be added to the API Gateway CORS
configuration (two CORS gates; see [architecture.md](architecture.md)).

## 4. Schema changes and deploy order

Code that reads a column the database does not have fails, usually as 500 or 502 on every
affected screen. In one case **every login** returned 502 because `app_user.phone` was missing.
Order of operations:

1. **Schema first.** Use one of these:
   - **Self-applying upgrade** (preferred for additive changes): a `*SchemaUpgrade`
     `ApplicationRunner` in the backend adds the table or column at startup, before the
     container serves requests. See [data-model.md](data-model.md) §3. This ships with the
     backend deploy itself, but you must confirm it applied (step 4 below).
   - **SQL migration + runner** for anything not purely additive or that must exist first:
     `BE:scripts/migrate-<name>.sql` plus `BE:scripts/apply-<name>.py`. The runner reads the
     connection from the Lambda's configuration with the AWS CLI. The database is private, so
     running it needs a temporary network path to RDS (your IP added to the database security
     group for 3306 and removed afterwards, or a tunnel through the bastion). Run a `SELECT`
     dry run of any backfill first.
2. **Snapshot** the RDS instance before any migration that changes or rewrites data:
   `aws rds create-db-snapshot --db-instance-identifier <instance> --db-snapshot-identifier <instance>-pre-<change>-<yyyymmdd>`.
3. **Backend** next (it must understand the new schema and still serve the old frontend).
4. Check CloudWatch Logs for the upgrade lines ("… column(s) added on this start" /
   "already there"). An upgrade that failed only **logs** an error; the API still starts.
5. **Frontend** last. It may call endpoints that only the new backend has.

Policy notes from operations:
- Destructive SQL (`UPDATE`, `DELETE`, `DROP`) against production is run by a person, reviewed,
  never as a side effect of a deploy.
- MySQL has no `ADD COLUMN IF NOT EXISTS`. Runners and upgrades must check
  `information_schema` themselves.
- New tables must use `utf8mb4_0900_ai_ci` to match the app tables, or JOINs fail.

## 5. Rollback

| What | How |
|---|---|
| Backend code | Fastest: re-push or re-run CI on the previous good commit. Or `update-function-code` with a jar built from that commit. If you published a version before deploying (§3), restore that code: `aws lambda get-function --function-name oab-backend --qualifier <n>` returns a download URL for the version's package. Upload it with `update-function-code`. In `template.yaml` the API Gateway integration targets the unqualified function (`$LATEST`, no alias), so publishing a version alone does not change what is served. |
| Frontend | Re-run CI on the previous commit, or rebuild it and `s3 sync` + invalidate. |
| Schema (additive) | Usually leave it. Old code ignores extra columns and tables. |
| Data | Restore the pre-change RDS snapshot to a **new** instance and repoint (`DB_URL`) or copy the affected rows back. This is heavy and needs a decision from the owner. Take a snapshot before every risky migration so this option exists. |

Record the rollback point (Lambda version number, snapshot id, previous commits) before every
release.

## 6. Checklists

### Before deploying

- [ ] The commit is on `main`, pushed, and contains **only** your change (`git status`, `git diff --stat origin/main`). Other sessions may have uncommitted edits in the same repo.
- [ ] Backend tests and frontend tests are green locally (with the flags in [local-development.md](local-development.md)).
- [ ] Schema needs are identified. Runner executed or self-upgrade written, and test `schema.sql` updated.
- [ ] Frontend ⇄ backend permission changes agree ([roles-and-permissions.md](roles-and-permissions.md)).
- [ ] Rollback point recorded: Lambda version published, RDS snapshot if data changes.
- [ ] Deploy order planned: schema → backend → frontend.

### After deploying

- [ ] CI runs green (both repos, if both changed).
- [ ] **Bad-credential login probe:** `POST <api>/api/auth/login` with
      `{"username":"__probe__","password":"x"}`. Expect **401 fast** (about 1 s warm). A `502`/`503`, a
      timeout or a multi-second hang means the backend cannot reach the database, not "your code
      is broken". Check these first: RDS instance status (it has been stopped by AWS once, after
      a KMS key problem), and the RDS security group still allowing the Lambda's security group
      (a missing rule once caused "Service Unavailable" on every screen).
- [ ] CloudWatch: no startup exceptions; schema-upgrade log lines as expected.
- [ ] Live frontend serves the new bundle (`index.html` references the new `assets/index-*.js` hash).
- [ ] Sign in with the **real** affected role(s) and exercise the change. Super Admin view-as is not enough.
- [ ] Tell the business about any one-time action they must take (for example a button they must click once).

## 7. Who is "live"?

Before saying a change is deployed, check all of these: committed, pushed, merged to `main`, CI
green, and the live artifact matches. For the frontend that means the asset hash in `index.html`.
For the backend it means the Lambda's `LastModified` / `CodeSha256` from
`aws lambda get-function-configuration`. Several people and sessions work in these repos at once.
