# Login failures and outages

## Step 0 — the login probe (always do this first)

Send a login with a deliberately wrong password to the live API and time it.

| Result | Meaning | Go to |
|---|---|---|
| **401 in < 1 s** | Backend and database are healthy. The problem is the user's account or the browser. | [A](#a-backend-healthy-one-user-cannot-log-in) |
| **502 / 504 after ~15–30 s** | Backend is up but cannot reach the database. | [B](#b-slow-502504-on-every-login) |
| **502 immediately** after a deploy | The new backend crashes on a query (usually a missing column). | [C](#c-502-right-after-a-backend-deploy) |
| **403 "Invalid CORS request"** | The site's origin is not allowed by the backend. | [D](#d-cors-errors-in-the-browser-console) |

---

## A. Backend healthy, one user cannot log in

1. **Is it a Sales Rep?** Sales reps are stored in the Sales module (Dashboard → Users & Access →
   Sales Users), not in the staff user table, and sign in through `/api/auth/sales-rep-login`.
   The login screen tries the staff login first and falls back to the rep login. A
   "Failed login attempt for username" warning in the Lambda logs for a name listed under Sales
   Users points here — check the rep's password in that list.
2. **First login?** New and reset accounts must change their password on first sign-in. If they
   close the tab at that step they are asked again next time — that is expected.
3. **Deleted / inactive user?** Check Super Admin → Dashboard → users list.
4. **Stale browser bundle.** Ask for a hard refresh (Ctrl + F5) after any deploy.

## B. Slow 502/504 on every login

The Lambda logs show `Connection timed out` from the MySQL driver. Check in this order:

1. **Is the RDS instance running?** `aws rds describe-db-instances` → status.
   - On 2026-09-15 the shared RDS instance was **stopped by AWS** after its KMS key was briefly
     unreachable (status `inaccessible-encryption-credentials-recoverable`). Fix:
     `aws rds start-db-instance --db-instance-identifier <instance> --region ap-south-1`;
     it is `available` again in about 7 minutes. Then check AWS Billing for a payment hold.
2. **Has the database security group lost the Lambda rule?** In Oct 2026 clients saw
   "Service Unavailable" on every screen because the inbound rule allowing the `oab-backend`
   Lambda's security group on port 3306 had disappeared from the RDS security group. Re-add it.
3. Only after both are fine, look at recent deploys.

## C. 502 right after a backend deploy

The new code selects a column the production database doesn't have yet
(e.g. `Unknown column 'phone'` in the logs — this caused two login outages in Aug 2026).

- **Immediate fix:** roll back — point the function at the previous published Lambda version
  (or redeploy the previous jar).
- **Proper fix:** apply the migration first, then redeploy. Newer releases self-apply their
  schema changes at startup (`*SchemaUpgrade` classes) — check the logs for that step failing.
  See [deploys-and-migrations.md](deploys-and-migrations.md).

## D. CORS errors in the browser console

CORS is enforced in **two places** and both must list the frontend origin:

1. API Gateway CORS configuration (answers the browser's preflight `OPTIONS`).
2. Spring, via the Lambda environment variable `APP_CORS_ALLOWED_ORIGINS` (checks the real
   request; a refused origin gets **403 `Invalid CORS request`** before authentication).

Symptom of fixing only the gateway: preflight returns 204, the real POST returns 403.

## E. "It works for me but not for them"

Almost always a cached old frontend. CloudFront caches files, so every frontend deploy needs an
invalidation, and users with an open tab need a hard refresh. Compare the `index-XXXX.js` bundle
name in their browser's network tab with the one live on CloudFront.
