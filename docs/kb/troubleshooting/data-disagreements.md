# When two screens disagree

Before suspecting caching or a stale deploy, check these three shapes. Together they explain
most "screen A says X, screen B says Y" reports.

## 1. The same key is stored twice

| Data | Where the duplicate lives | The single rule now |
|---|---|---|
| **JSS spec code** (e.g. A1404 shown as Label on one screen and Shrink Sleeve on another) | the JSS list (module 2) can hold several rows with the same Spec No. | `src/lib/specs.js`: **Active beats retired; among equals the most recent row wins.** The JSS editor shows a duplicate banner. |
| **Item identity** (description, specialty, microns) | module 6 keeps it in the Item Master (`itemsExtra`) **and** on every approved-supplier (ASL) row | merged field by field; a blank never erases a value the other copy has; P Dashboard shows conflicts with a one-click "adopt" |
| **Customer dispatch location** | two Customer Master rows can share a location name and differ only by warehouse | New PO keys the location on the row (location + warehouse) |

**How to check:** search the underlying list for the key and count the rows.

## 2. Two implementations of one rule

Example (Sept 2026): Super Admin screens treated "lead name is in the Customer Master" as
converted, while the rep portal used the stored `converted_to_customer` flag. Each screen looked
right on its own. Fix: both call one function (`isCustomerLead()` in `src/lib/repFlow.js`), and
S Dashboard → Leads shows **"⚠ Not converted"** with a **"Convert all N"** banner for the backlog.

**How to check:** grep for the rule's logic in both screens; if they compute it differently,
move it into `src/lib/` and call it from both.

## 3. Units

- **Rolls are always metres.** A roll PO quantity was once read as kg, turning 10,000 m into
  6.72 lakh m. `calcMetres` / `calcKg` and the backend's planning metres must agree.
- Roll **invoices** may print kilograms (invoice UOM mapping in Super Admin); orders and balances
  stay in metres, so an invoice-in-kg vs balance-in-metres gap is expected.
- Order value uses quantity price slabs (`orderPrice()` in `src/lib/pricing.js`) — a screen that
  reads only the base price will disagree.

## 4. Two stores for one concept (historical)

BOMs once lived in two unconnected places (QC's normalized `bom` tables and the module 13 blob),
so QC-entered recipes didn't appear in Super Admin → BOM. They are now layered via
`plannedBomMap()` in `src/lib/bom.js`. If a new screen reads only one of them, it will disagree.

## 5. A figure nobody types in

Example (Dec 2026): Transport Reports showed **₹0 borne by Bloomflex** for Amazon although the
Customer Master says Bloomflex bears Amazon's transport. The borne-by logic was right; every one
of the 65 Bloomflex-borne invoices simply had **Freight = 0**, because the Freight box was where
freight is *billed*, and Bloomflex's own cost was never billed so nobody typed it. Fix: the report
lists those invoices (`awaitingBloomflexFreight()` in `src/lib/transport.js`) with a box per
invoice that saves through `POST /api/invoices/bloomflex-freight`, and the invoice page hints at
it. That endpoint refuses invoices whose freight was billed to the customer.

**How to check:** before changing a report's logic, read the stored values it adds up. If they are
all 0, the gap is in capture, not in the sum.
