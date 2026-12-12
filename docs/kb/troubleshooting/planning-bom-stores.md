# Planning, BOM, allocation and Stores

## "Drag to plan doesn't work" — the order stays in Ready to Plan

Usually **not a bug**. An order leaves the Ready-to-Plan pool only when **every route stage**
(Printing, Lamination, Slitting, Pouching…) is planned. The card shows
"Planned 1 of 3 stages: ✓ PRINTING ⏳ …". Machines that can't take the order are dimmed with the
reason (*not a stage for this order*, *already fully planned*, *not eligible on this JSS*).

Also check:
- The order is **closed** → closed orders are never plannable, even if still marked ready.
- The login can't write planning (see the PM case in
  [empty-screens-and-permissions.md](empty-screens-and-permissions.md)).
- Double lamination: Lamination 1 and Lamination 2 are separate stages keyed by stage sequence.

## Partial readiness rejected

Both **✓ Ready to Plan — Full** and **◐ Ready to Plan — Partial** stay locked until the
order's **BOM is approved** (Super Admin can override). A Partial ready quantity must be
**more than 0 and no more than the PO quantity**, in **metres** for rolls. Orders marked ready
before the metres change keep their old snapshot until re-marked.

## Every order shows "Blocked 0 %" coverage

Coverage counts each measured BOM line. **Inks with no free stock are "mixed on the spot"** and
are skipped, not counted as 0 %. If everything is still blocked, check that BOMs actually have
lines and that the stores hold free (unallocated) stock of the other materials.

Note: **Super Admin bypasses the BOM-approval gate** on Ready to Plan — test the block with a
PLAN login, not as Super Admin. After a demo, **release any demo allocations**.

## BOM saved but nothing downstream sees it

1. Open the BOM again — does it have lines? Incomplete rows now block the save with the
   department and reason; older BOMs saved before that fix may be empty.
2. Are the items tagged to a **department** in the Item Master? Untagged items are not offered on
   a BOM row.
3. Is the item in the normalized item master (`/api/master/items`)? See the item-mirror case in
   [empty-screens-and-permissions.md](empty-screens-and-permissions.md).

## Stores

| Symptom | Cause / what to do |
|---|---|
| GRN refuses an item: "supplier is approved for N item codes that are not available in the Item Master" | the code exists in Purchase but hasn't reached the item master; save in P Dashboard once, then hard refresh |
| GRN supplier list too long | pick Material Type → Sub Group → Speciality first; the supplier list narrows to ASL companies for that material |
| Roll / sticker number shows "auto" | the next-codes call lost a race (re-fetch loop); reload — report if it repeats |
| Stores issue blocked | issues are allocation-aware: the material must be allocated to that SO first |
| Return flow lost the picked line | changing the department resets only the filters, never the picked item/unit — report if not |
| Issued quantity can't be edited | by design: GRN qty is locked once anything from it has been issued |
| Super Admin needs to delete a GRN that was drawn on | the API answers 409; the forced delete is Super Admin only |
| KG total excludes some items | the "Total on hand (KG)" tile sums only kg-based UOMs and states how many non-kg items it left out |
