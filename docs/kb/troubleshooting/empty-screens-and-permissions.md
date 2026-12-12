# Empty dropdowns, missing tabs, refused saves

## Rule of thumb: an empty list is usually a missing READ permission

The frontend loads data module by module (`src/data.jsx`). If the backend refuses one module with
**403**, the app deliberately swallows the error and leaves that module **empty** — so the user
sees a blank dropdown or tab, not an error message.

**Confirm:** open the browser network tab, find the request for that module or endpoint, and
look for 403. Or check the role against `AuthzService` module read/write lists in the backend.

**Fix:** add the role to the module's READ list (and WRITE only if it must edit), deploy the
backend. Both layers must agree: the frontend route gate in `src/lib/roles.js` (`canAccess`)
and the backend authorization.

### Past cases

| Symptom | Missing grant |
|---|---|
| Stores → GRN supplier dropdown empty; Stores PO Tracking empty | `stores` had no READ on module 6 (purchase) |
| PM → Purchase Orders empty | `pm` had no READ on module 6 |
| PM could open Today's Plan but every drop was refused | planning write list (`PLAN_WRITE`) lacked `pm` — the frontend route had been opened but not the backend |
| QC BOM could not save | module 13 (BOM) authz missing for `qc` |
| PLAN screen could not read orders | `plan` lacked module 2 read |

## "Save failed" or saved data disappears

1. **Look at the response body.** A **409** means someone else saved the same module first
   (optimistic concurrency) — reload and redo the change.
2. **Check what the database stored.** In Sept 2026 the BOM screen said "BOM saved" while
   dropping every row whose item never resolved — two of three production BOMs had zero lines.
   The rule now: an incomplete row blocks the save and the success message states the line count.
3. **A control that looks like a column but is only a filter** will "reset" after every save.
   Values shown in a row must come from stored data.

## A picker exists but has no options

| Picker | Why it was empty | Fix |
|---|---|---|
| QC BOM → Specialty | Item Master specialty is free text; the sync matched it against an empty `specialty` table | sync now creates specialties on first sight |
| Items added in P Dashboard → Item Master not visible in Stores / QC / PLAN / MIS | the purchase blob was only copied to the `item` table when one QC screen was opened | every purchase save now mirrors the item master; users need a hard refresh |
| Microns dropdown | no Item Master micron for that sub-group + specialty | fill microns on the Item Master items |

## Buttons or radios that don't respond

- A radio/checkbox styled with the `.cb` class rendered **0 px wide** when its wrapper was a
  `<span>` instead of a `<label>` — check computed width.
- A modal that appears "cut off" was below the sticky header (z-index 60 vs 200).
- Colour confusion: `var(--g)` is **blue**, not green.

## A value keeps flipping back to "auto" / the screen keeps reloading

A callback passed as a prop without `useCallback` makes every child that depends on it re-fetch
on every render (seen as several identical API calls in the same second in CloudWatch). Fix it
where the callback is created.
