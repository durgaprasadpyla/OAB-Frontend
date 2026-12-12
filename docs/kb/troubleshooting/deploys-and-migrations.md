# Deploys and migrations

For the full procedure see [../developers/deployment.md](../developers/deployment.md). This page
covers what goes wrong.

## "The fix isn't live"

Check all four before saying something is deployed:

1. **Committed?** `git status` — this repo is often edited by more than one session at once;
   stage only your own files (never `git add -A`).
2. **Pushed to `main`?** Push-to-main triggers the GitHub Actions deploy.
3. **Did the workflow succeed?** Check the Actions run (the AWS OIDC credential step has failed
   before; then deploy manually).
4. **Is it in the live bundle?** The frontend `index-XXXX.js` name on CloudFront must match the
   new build. CloudFront needs an invalidation; users need a hard refresh.

## Migration order

**Database first, backend second.** A backend that selects a column the database lacks makes
the affected endpoints — including login — return 502.

- Newer releases self-apply additive schema changes at startup (`*SchemaUpgrade` classes) and
  run one-shot backfills guarded by an `audit_log` marker. Check the first cold-start logs.
- MySQL has **no `ADD COLUMN IF NOT EXISTS`** — scripts must check `information_schema` first.
- **Collation trap:** new tables must use the app's collation (`utf8mb4_0900_ai_ci`). A table
  created as `utf8mb4_unicode_ci` makes JOINs fail with "Illegal mix of collations" (502).
- Dry-run any backfill as a `SELECT` first — in one case grade codes were being read as widths.
- `scripts/schema-mysql.sql` still creates most tables as `utf8mb4_unicode_ci`, so a fresh
  install from it would recreate this mismatch. Check collation after any fresh install.
- Take an RDS snapshot before a schema change. **CI does not publish Lambda versions**, so
  publish one by hand (`aws lambda publish-version`) before a risky deploy if you want a
  rollback point.

## Rolling back

- **Backend:** point the function at the previous published Lambda version (or redeploy that jar).
- **Frontend:** redeploy the previous build to S3 and invalidate CloudFront.
- **Database:** restore the pre-change snapshot only as a last resort — it loses data written since.

## Running a migration on production

The production database is private. Migrations are run by a person with database access (via
the bastion SSM tunnel or a temporary, removed-afterwards security-group rule), using the
backend repository's migration scripts and runners in `scripts/` (`migrate-*.sql`,
`apply-*.py`). Credentials come from the Lambda configuration and
must never be printed or committed.
