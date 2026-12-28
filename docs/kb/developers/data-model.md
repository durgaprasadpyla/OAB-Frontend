# Data model

The database is MySQL 8, schema `oabdb`, on a private AWS RDS instance. The backend reaches it
from inside the VPC. You cannot connect from a laptop unless someone opens a path for you.
Data lives in two layers:

1. **Blob modules**: JSON documents in `oab_module`, one row per module id, edited by the SPA.
2. **Relational tables**: written either by the mirror (from blobs) or directly by `/api/**`
   services (planning, stores, HR, V6, users, items…).

Paths: `FE:` = `OAB-Frontend`, `BE:` = `OAB-back/OAB-Backend`.

## 1. Blob modules (`oab_module`)

```sql
oab_module(id BIGINT PK, name VARCHAR(64), data LONGTEXT /* JSON */, version BIGINT, updated_at TIMESTAMP)
```

The frontend map is `KEY_TO_ID` in `FE:src/data.jsx`. Read/write roles come from
`MODULE_READ_ROLES` / `MODULE_WRITE_ROLES` in `BE:.../service/AuthzService.java`.

| Id | FE key | Holds | Write roles | Extra read-only roles | Mirrored to |
|---|---|---|---|---|---|
| 1 | `oab` | OAB order board (`OAB.SF` StayFresh / `OAB.OT` Others rows), invoice register `INV_REG`, `lastSO`, meta | user, padmin, superadmin | plant, pm, plan, ppc, qc, mis, stores, account, dispatch, u1, u2 | `oab_row`, `invoice`, `invoice_item`, `app_meta` |
| 2 | `jss` | JSS spec master (list of spec rows) | qc, superadmin, jss | user, padmin, pm, plan, ppc, mis, planner, stores, u1, u2, account | `spec` |
| 3 | `prices` | Price Master / cost (sensitive) | superadmin | user, padmin, account | `spec_price` |
| 4 | `customers` | Customer master, groups, dispatch locations, leads | sadmin, superadmin | user, padmin, qc, sales, jss, account, u1, u2 | `customer` |
| 5 | `prodStatus` | Production status | plant, superadmin | user, padmin | not mirrored |
| 6 | `purchase` | Approved supplier list (`asl`), POs (`pos`), Padmin item master (`itemsExtra`) | purchase, padmin, superadmin | stores, pm | `supplier`, `purchase_order`; also syncs `item` (`MasterDataService.syncItemsFromPurchase`) |
| 7 | `pmData` | Plant-manager print data / plant comments | pm, superadmin | user, padmin | not mirrored |
| 8 | `scrap` | Scrap register | scrap, padmin, superadmin | (none) | not mirrored |
| 9 | `fgLedger` | FG ledger per spec: `prod` and `alloc` lists (`FE:src/lib/fg.js`) | user, padmin, superadmin, stores, u1, u2 | (none) | not mirrored |
| 10 | `projections` | Future Projections per month | sadmin, superadmin | ppc, mis, plan, planner, padmin, purchase, user | not mirrored |
| 11 | `capa` | QC CAPA register | qc, superadmin | (none) | not mirrored |
| 12 | `sales` | Sales system: CSA, leads, quotations, nego, rep users (`sales_users`), rep POs, dropdowns, invoice UOM mapping | sadmin, quote, sales, superadmin, qc, pm, user | jss, account | not mirrored; rep passwords redacted for all but sadmin/superadmin |
| 13 | `bom` | Legacy per-spec BOM blob | qc, superadmin | (none) | not mirrored (relational BOM lives in `bom` / `bom_item`) |
| 9001–9031 | n/a | Daily OAB backup slots (9000 + day of month) from the legacy monolith | user, padmin, superadmin, plant, pm (read and write) | n/a | not mirrored |

Notes:
- Every write role can also read.
- The React app's header "Backup" button downloads a file. It does not write slots
  9001–9031. Those slots are still authorised on the backend for compatibility.
- `schema-mysql.sql` comments still say "ids 1..8". Modules 9–13 were added later; the table
  needs no change for a new id.

### Endpoint contract

`BE:.../web/OabDataController.java` emulates the PostgREST endpoint the legacy app used:

```
GET  /rest/v1/oab_data?id=eq.{n}&select=data          → [{"data":"<json string>","version":n}]
GET  /rest/v1/oab_data?id=in.(1,2,...)&select=id,data,version   (bulk; unreadable ids are skipped)
POST /rest/v1/oab_data  {"id":n,"data":"<json string>","version":n}  → {"id":n,"version":n+1}
```

The SPA loads all modules in one bulk request at sign-in (`loadAllBulk` in `FE:src/data.jsx`).
It falls back to per-module loads, where a `403` for a module just leaves that module empty.

### Optimistic concurrency (OCC)

- `ModuleStore.save` (`BE:.../service/ModuleStore.java`) runs
  `UPDATE oab_module SET … version = version + 1 WHERE id = ? AND version = ?`. If no row is
  updated, the save was stale and gets `VersionConflictException` → **HTTP 409**.
- A save **without** a version is allowed only to create a module that does not exist yet. It
  can never overwrite an existing one.
- `DataWriteService` writes the blob and runs the mirror in **one transaction**. A mirror failure
  rolls back the blob save too, so the two layers never diverge.
- Frontend (`FE:src/data.jsx` `save`): on 409 it reloads the module, re-runs the functional
  updater on fresh data, and retries once. It shows a non-destructive banner if that is not
  possible. **A 409 never logs the user out.**
- Module 1 gets extra protection. Before every save the SPA re-reads the server copy and does a
  field-aware 3-way merge (`FE:src/lib/merge.js`), because OCC cannot detect stale fields inside
  a same-version blob. This was added after a real incident where a stale tab reverted 27 rows
  and 26 invoices.
- Reads that race a save of the same module are dropped and re-issued after the save lands
  (`writeSeqRef` / `inFlightRef` in `data.jsx`, used by `useFreshModule`).

### Granular endpoints that write blobs server-side

Contended operations do not ship whole blobs. The server edits the blob under a row lock
(`SELECT … FOR UPDATE`), assigns numbers, recomputes money and re-mirrors. The screen then
calls `reloadModule(...)`.

| Blob | Endpoints | Service |
|---|---|---|
| 1 | `POST /api/sales-orders`, `/api/invoices` (+ `Idempotency-Key`), `/api/invoices/packing-list`, `/api/invoices/open`, `/api/oab-rows/{dispatch,close,reopen,delete,stage,sync-spec}` | `Module1Service`, `ApiController` |
| 6 | `/api/purchase-orders` (create, grn, close, reopen, cancel, pay, unpay, link-grn, sync-stores) | `PurchaseService` |

Deleting a module-1 row **must** go through `/api/oab-rows/delete`. A whole-blob save cannot
delete a row because the 3-way merge treats a missing row as "keep theirs".

### Mirroring (`MirrorService`)

Rebuild-on-write: on each save of a mirrored module the owned tables are cleared and repopulated
from the JSON (`BE:.../service/MirrorService.java`).

| Module | Tables |
|---|---|
| 1 | `oab_row`, `invoice`, `invoice_item`, `app_meta` |
| 2 | `spec` |
| 3 | `spec_price` |
| 4 | `customer` |
| 6 | `supplier`, `purchase_order`, then item-master catch-up into `item` (failure is logged, never blocks the save) |

If blobs were changed directly in the DB (for example a seed), the mirrored tables stay stale until the next
save or `POST /api/admin/resync` (Super Admin). For example, the invoice register reads the
`invoice` table, not the blob.

## 2. Relational tables by domain

Base tables are in `BE:scripts/schema-mysql.sql`, with an H2 twin in
`BE:src/test/resources/schema.sql`. Later additions come from migrations or startup upgrades (§3).

| Domain | Tables |
|---|---|
| Core / infra | `oab_module`, `doc_counter` (atomic SO/INV/PO counters, `SequenceService`), `app_meta`, `audit_log` (also holds one-shot startup markers, entity type `SYSTEM`), `notification`, `idempotency_key`, `v6_lock` |
| Users / auth | `app_user` (bcrypt `password_hash`, reversible `password_enc`, `role`, `phone`, `disabled`, `must_change_password`, `last_login`), `app_permission` (V6 permission → role) |
| Orders and invoicing (mirror of module 1) | `oab_row`, `invoice`, `invoice_item`, `invoice_dispatch` (Dispatches desk "opened" state) |
| Sales/customer/pricing mirrors | `customer`, `spec_price`, `spec`, `sales_history_upload`, `sales_history_line` |
| Purchase | `supplier`, `purchase_order` (mirrors), `purchase_indent`, `rm_rate` |
| Item and master data | `item`, `item_stock_txn`, `specialty`, `department` (`scope` PRODUCTION/HR), `dispatch_type`, `stock_alert` |
| Routes, machines, JSS planning | `route`, `route_stage`, `route_stage_dependency`, `machine`, `machine_daily_capacity`, `machine_shift_window`, `jss_plan_config`, `jss_machine`, `jss_artwork`, `bom`, `bom_item` |
| Planning and production | `so_planning` (ready mode/qty, BOM approval), `so_stage_balance`, `machine_job`, `production_run` |
| Stores | `store_grn`, `store_unit` (roll/unit level stock), `store_txn` (issues/returns/slips), `store_allocation`, `store_location`, `store_po_eta`, `store_fg_flag`, `stock_count` |
| HR | `hr_department`, `hr_designation`, `hr_employee`, `hr_employee_document`, `hr_leave_type`, `hr_leave_request`, `hr_salary`, `hr_advance`, `hr_advance_repayment`, `hr_bonus`, `hr_bonus_payout`, `hr_payroll_run`, `hr_payroll_line`, `hr_audit_log` |
| HRMS (Dec 2026, self-applied by `HrmsSchemaUpgrade`) | `hr_employee_asset` (equipment, returned?), `hr_employee_access` (email / logins, disabled?), `hr_task` (checklist + delegated tasks; a schedule edit closes the row and starts a new version via `previous_task_id`), `hr_task_done` (one row per completed occurrence: due_at, done_at, delay_min, on_time, covering_for), `hr_goal_cycle`, `hr_goal`, `hr_goal_tactic`, `hr_goal_score`; new `hr_employee` columns `peer_employee_id`, `login_username`, `cl_entitled`, `el_entitled`, `goal_eligible`; leave-type codes CL / EL / LOP |
| HR payroll (Dec 2026, also `HrmsSchemaUpgrade`) | `hr_attendance` (one row per employee per day: status P/A, canteen, ot_hours; leave lives in `hr_leave_request`), `hr_holiday`, `hr_pay_setting` (per work location: guest-house rent, meal cost, employee share %), `hr_leave_credit` (CL / EL / CO additions; CO carries `worked_on`), `hr_pay_line` (one per employee per month: HR's advance / TDS / arrears inputs while unpaid, then the frozen JSON snapshot once paid), `hr_apb_payment`, `hr_statutory_payment` (PF / ESI / PT per month; several rows per kind add up); new `hr_employee` columns `duty_hours`, `uan_no`, `esi_no`, `pf_member_id`, `pf_applicable`, `guest_house`, `tds_monthly`, `ot_rate`; `hr_salary.gross`, `hr_salary.special_allowance`; `hr_advance_repayment.pay_line_id`; leave-type code CO. The arithmetic is `PayCalc` (pure, mirrors the Nov-2026 payroll workbook); `HrSalaryService` runs it. The old `hr_payroll_run` / `hr_payroll_line` are no longer written |
| V6 operations (`BE:.../v6/V6Schema.java`) | `jss_version`, `jss_tab_approval`, `mds_template`, `jss_mds_setting`, `v6_order_line`, `plan_run`, `operation_po`, `operation_po_material`, `operation_po_event`, `dpr_entry`, `dpr_report` + `dpr_report_roll` (daily production reports, one per production order, date and shift; `form_code` empty = Printing with its own columns and rolls, otherwise the boxes are JSON in `data_json`, defined and added up by `DailyReportForms.java`), `operation_po_alternate` (alternate material on one production order: QC + PM approvals, trim), `v6_setting` (the Operations ON/OFF switch and start date), `operation_output_roll` (the rolls / waste line one operation booked, with the input rolls as JSON; SFG rolls are `store_unit` rows with `operation_po_id`), `travel_card_entry`, `qc_release`, `output_movement`, `master_review`, `v6_dispatch`, `v6_invoice_dispatch` |

Data access is plain `JdbcTemplate` SQL in the services. There are no JPA entities or
repositories, so search the services for a table name to find its writers.

## 3. Self-applying schema upgrades

Production schema changes are often made by the backend itself at startup. These are
`ApplicationRunner` beans that check `information_schema`, apply **additive** DDL only if it is
missing, log the result and never stop the app if they fail. They run in `@Order`:

| Order | Class | Applies |
|---|---|---|
| 1 | `service/Issues7SchemaUpgrade` | `department.scope`, `store_txn.line_no/return_no/parent_txn_id`; backfills scope |
| 2 | `service/Issues24SchemaUpgrade` | `store_txn.closed_at/closed_by` |
| 10 | `service/Issues30SchemaUpgrade` | `store_allocation.source/department`; index on `store_txn.parent_txn_id` |
| 11 | `service/StageSchemaUpgrade` | `stage_seq` on `jss_machine`, `bom_item`, `machine_job` + re-keyed unique constraints (double lamination) |
| 12 | `service/MachineDetailSchemaUpgrade` | `machine.machine_make/location/actual_speed` |
| 13 | `service/Issues1111SchemaUpgrade` | tables `purchase_indent`, `jss_artwork` |
| 14 | `service/BfRollStickerSchemaUpgrade` | `store_unit.batch_code` |
| 15 | `service/BfStockCountSchemaUpgrade` | table `stock_count` |
| 16 | `service/BfBomApprovalSchemaUpgrade` | `so_planning.bom_approved_by/at/approval_note` |
| 17 | `service/BfMachineCalendarSchemaUpgrade` | table `machine_shift_window` |
| 18 | `service/BfAutoPlannerSchemaUpgrade` | `machine_job.plan_status/auto_generated` |
| 19 | `service/BfOpsOverviewSchemaUpgrade` | `production_run.reject_qty/note`, `so_stage_balance.qty_reject` |
| 31 | `service/InvoiceDispatchSchemaUpgrade` | table `invoice_dispatch` |
| 40 | `v6/V6Schema` | all V6 tables + V6 columns on `route_stage`, `bom_item`, `machine_shift_window`, `machine_job`, `production_run`, `store_txn`, `store_allocation`, `audit_log`; created in **the collation of `oab_row`** |

One-shot jobs are guarded by `audit_log` markers (`service/StartupMarkers.java`). The marker is
written after the first success. If the marker read fails, the job does **not** run:

| Order | Class | Job |
|---|---|---|
| 20 | `service/JssLoginSeeder` | creates the `jss` login once |
| 30 | `service/Issues30PurchaseBackfill` | carries stores GRN receipts onto their POs once |
| 41 | `v6/V6Seeder` | seeds default V6 permissions; baselines every JSS as V6 version 1 (when gates are enforced) |

Rules when you write a new upgrade:

- **MySQL has no `ADD COLUMN IF NOT EXISTS`.** Check `information_schema.columns` first, as the
  existing `addIfMissing` / `columnExists` helpers do.
- **Collation:** production app tables are `utf8mb4_0900_ai_ci`. A new table in a different
  collation makes JOINs fail ("Illegal mix of collations", surfacing as 502/500). Create new
  tables with `utf8mb4_0900_ai_ci`, or copy `oab_row`'s collation as `V6Schema.appCollation()` does.
- Use the H2/MySQL branch (`isMySql()`) for type differences (`DATETIME` vs `TIMESTAMP`, `AFTER` clauses).
- Keep it additive. Renames, drops and data rewrites belong in a reviewed SQL migration run by a person.
- Add the same table or column to `src/test/resources/schema.sql` (and `scripts/schema-mysql.sql`)
  so tests and fresh installs match.
- Wrap in try/catch and log. A failed upgrade must not keep the API from starting.

## 4. SQL scripts and runners (`BE:scripts/`)

| Script | Purpose |
|---|---|
| `schema-mysql.sql` | Fresh provisioning of the base schema (creates `oabdb`). |
| `seed-users.sql`, `seed-hr-users.sql`, `seed-planning-users.sql` | Initial logins (dev passwords; change them in production). |
| `migrate-existing-db.sql`, `migrate-planning.sql`, `migrate-planning-collation.sql`, `migrate-stores.sql`, `migrate-enhancements2.sql`, `migrate-jss-machine-setup.sql`, `migrate-dispatch-routes.sql`, `migrate-user-password-visible.sql`, `migrate-issues*.sql`, `migrate-hr-2.sql`, `hr-migration.sql`, `add-user-phone.sql` | Historical one-off migrations, in roughly chronological order. Already applied to production. |
| `fix-invoice-counter.sql` | One-off invoice counter correction. |
| `apply-*.py` | Runners for the matching `migrate-*.sql`. They read the DB connection from the Lambda configuration with the AWS CLI (or `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`), refuse unexpected statements and print before/after state. Need `pymysql` and network access to the private RDS. |
| `check-bom.py`, `check-despatch-forms.py` | Read-only diagnostics against the live DB. |
| `reset-user-password.py` | Reset one login and force a change at next sign-in. |
| `dev/dev-seed.sql` | Throwaway H2 seed for local preview. |

Caveat: `schema-mysql.sql` declares most tables `utf8mb4_unicode_ci`, which differs from
production's `utf8mb4_0900_ai_ci`. On a fresh install, keep every table on one collation.
`migrate-planning-collation.sql` exists because this mismatch broke planning JOINs once.

## Related

- [roles-and-permissions.md](roles-and-permissions.md): who may read/write what
- [deployment.md](deployment.md): migration order (schema before backend)
