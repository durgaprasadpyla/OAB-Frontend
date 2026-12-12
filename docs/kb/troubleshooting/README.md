# Troubleshooting playbooks

Each playbook is **symptom → how to confirm → root cause → fix**. They come from real production
incidents on OAB / BloomFlex, so start here before changing code.

| If users report… | Read |
|---|---|
| "Can't log in", "Service Unavailable", every screen fails, 502 / 504 | [login-and-availability.md](login-and-availability.md) |
| A dropdown or tab is empty, a button is missing, "Save failed" | [empty-screens-and-permissions.md](empty-screens-and-permissions.md) |
| Two screens show different values for the same item / spec / customer | [data-disagreements.md](data-disagreements.md) |
| Planning, BOM, allocation, Stores or GRN behaves oddly | [planning-bom-stores.md](planning-bom-stores.md) |
| A fix "isn't live", a deploy broke something, a migration is needed | [deploys-and-migrations.md](deploys-and-migrations.md) |

## Three habits that solved most incidents

1. **Probe before you blame the code.** A bad-credential login (`POST /api/auth/login` with a
   wrong password) should answer **401 in well under a second**. A slow 502/504 means the backend
   cannot reach the database — an infrastructure problem, not a code problem.
2. **Look at what the database actually stored**, not at screenshots. Several "it doesn't save"
   reports were silent drops or stale browser bundles.
3. **When two screens disagree, look for two implementations of one rule** (or one key stored
   twice) before suspecting caching or a bad deploy.

See also: [../developers/deployment.md](../developers/deployment.md),
[../developers/roles-and-permissions.md](../developers/roles-and-permissions.md).
