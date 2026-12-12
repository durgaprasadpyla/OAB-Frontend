# Operations (Superstar) guide

## Who this is for

| Login | Badge | What it does |
|---|---|---|
| **Superstar / Operations** (role `user`) | your username only | Enters customer POs as sale orders (SOs), keeps the OAB up to date, logs manual dispatches, closes SOs |
| **Purchase Admin** (role `padmin`) | Purchase Admin | Everything above **plus** **📦 FG Entry** and **Invoice** (and the purchase screens — see [purchase.md](purchase.md)) |
| **Super Admin** | Super Admin | Has all of these tabs too (see [superadmin.md](superadmin.md)) |

Since the 27 November split, the Superstar login **no longer books FG or raises invoices**. Those
moved to the **U1 / U2** (FG entry) and **Account** (invoicing) logins — see
[fg-account-dispatch.md](fg-account-dispatch.md). The Purchase Admin and Super Admin keep both tabs
for oversight.

## How to sign in and where you land

1. Sign in on **Sign in to Bloomflex**. On a first sign-in (or after a reset) you must
   **Choose a new password** before continuing.
2. You land on **New PO Entry**.

### The header

- Menu tabs: **New PO**, **🧾 PO → SO**, **Stay Fresh OAB**, **Others OAB**, **Daily Update**,
  (Purchase Admin: **📦 FG Entry**, **Invoice**), **📊 Dispatch by SO**, (Purchase Admin:
  **📦 P Dashboard**), **⚙ Operations**.
- **☁ Synced / ⏳ Syncing… / ⚠ Sync error** shows whether your changes have reached the server. Every
  action saves on its own — there is no separate "Save OAB" button.
- **⬇ Backup** downloads both OAB sheets (Stay Fresh and Others) as an Excel file.
- If someone else changed the same data while you were working, a yellow banner says *"This data
  was changed elsewhere and has been reloaded."* Check the values and make your change again;
  **Dismiss** closes it.

---

## New PO — enter a customer PO as sale orders

**New PO Entry** has three steps: **① PO & Location → ② Select SKUs → ③ Confirm**.

### ① PO & Location

1. Enter **PO Number \***. If this PO number is **already on the OAB**, a red line appears straight
   away: *"⚠ PO Number is already in OAB — &lt;SO numbers&gt;"*.
2. Enter **PO Date \*** and optionally **PO Expiry**.
3. **Starting SO #** is filled in automatically.
4. Pick the **Group** (optional, narrows the customers) and the **Customer \***.
5. Pick or type the **Dispatch Location \*** — it applies to all SKUs on this PO. Where a customer
   has two locations with the same name, the warehouse is shown so you pick the right one.
6. Click **Next: Select SKUs →**.

**Duplicate PO warning.** If the PO number is already on the OAB you are asked *"PO Number is already
in OAB. Do you want to continue?"* with the SO numbers and customer. It is a warning, not a block —
choose OK for a genuine second batch or amendment, Cancel to stop.

Other messages: *"Enter PO Number"*, *"Enter PO Date"*, *"Select Customer"*,
*"Select / enter Dispatch Location"*.

### ② Select SKUs

The list shows only **Active** JSS specs that this customer may order (another customer's or a
redundant spec never appears). Columns: Spec, Job Name, Sub Brand, Disp Form, W, H, Mic,
**PO Qty\***, UOM, **Rate (₹)** (from the Price Master for that quantity) and **PO price (₹)**
(optional: the price on the customer's PO).

1. Tick the SKUs on this PO (**Select all active** ticks every one).
2. Enter the **PO Qty** for each, and the customer's PO price if you have it.
3. Click **Review →** (or **← Back**).

Rules:

- *"Select at least one SKU"*; every ticked SKU needs a quantity.
- If BloomFlex V6 gates are switched on, a SKU whose JSS **Specifications and Route are not
  approved** cannot be ordered — the reason is shown and you cannot continue.
- *"No active specs found for this customer"* means QC has not created (or activated) a JSS for
  them. A yellow banner *"No JSS loaded yet"* means no specs exist at all.

### ③ Confirm

**Confirm — these rows will be added to OAB.** Check each row: SO#, Spec, Job Name, Type
(Stay Fresh or other), Customer, Location (and warehouse), PO#, Date, Qty, UOM,
**Base Price (₹) per unit**, **PO price (₹)**, **Base Value (₹) without GST** and **Total (₹) with GST**.
The foot shows **Grand Total (without GST)**, the **GST** and **Grand Total (with GST)**.

- The rate is re-read from the Price Master here, as a second check. A rate or PO price shown in
  **red** is below the Price Master price for that quantity (or below the minimum quantity) — the
  note beside it explains which slab applies.
- Click **✓ Add to OAB** (or **🚀 Push to OAB** for a rep's PO). Then **+ New PO** or **View OAB →**.

SKUs with a Stay Fresh job type go to the **Stay Fresh OAB**; all others to the **Others OAB**.

---

## 🧾 PO → SO — POs entered by the sales reps

**PO → SO — OAB entry pending** lists the purchase orders sales reps have entered against accepted
quotations that are not yet on the OAB.

1. Search by PO / customer / location if needed.
2. Select the PO's radio button. The row shows PO #, date, customer, dispatch location (and
   warehouse), the sales rep, the SKUs with JSS, quantity and rep price beside the Price Master price,
   total quantity and PO value.
3. Click **➕ Add to OAB**. **New PO Entry** opens pre-filled — customer, PO number and date, dispatch
   location and warehouse, and the SKUs ticked with their quantity and PO price.
4. Press **Next**, check the SKUs. For a rep's PO two extra columns appear: **FG available** and
   **Use FG** — enter how much finished stock to use against each line (not negative, not more than is
   available, not more than the PO quantity).
5. **Review →**, check, then **🚀 Push to OAB**. The PO leaves the pending list.

If a JSS on the rep's PO is not an active spec of that customer you are told which ones; tick them by
hand once QC has fixed the spec. *"Nothing pending — every PO from the sales reps is on the OAB."*
means the list is clear.

---

## Stay Fresh OAB / Others OAB — the order book

**OAB — Order & Production Balance**: a live view of all open orders, printable for the floor.
The two menu tabs open the two sheets; the **Sheet** dropdown switches too.

Tiles: **SOs**, **PO Qty**, **Dispatched**, **FG**, **Bal to Produce**, **Bal Mtrs**, **Bal Kg's**
(hover the **i** for how each is worked out). Metres include a **5% wastage allowance**. A warning
under Bal Kg's lists specs with no film width / GSM or pouch weight, which cannot be weighed.

Columns include SO#, Spec, Disp, Customer, Job Name, Sub Brand, Location, Loc Code, PO#, PO Date,
**Age** (days since the PO date — amber over 45, red over 90), Qty, **Inv** (invoiced), **Man**
(manual dispatch), FG, **Bal**, **Mtrs**, **Kgs**, **Status** and **Stage**.

- Filter by search, **All groups**, **All customers**, **All specs**, **All stages**; **↻** refreshes.
- **🖨 Print**, **⬇ PDF**, **⬇ Excel** export the current view.
- **🗄 Closed SOs** shows closed orders and the invoices that closed them. **Reopen** moves an SO back
  onto the OAB (operations logins only). **← Open SOs** goes back.

The OAB itself is read-only — quantities change through invoices, Daily Update and FG entry.

---

## Daily Update — manual dispatches, FG allocation and closing SOs

*"Set total manual dispatched, FG, stage and machines. Invoice dispatches are tracked separately and
shown read-only."*

1. Choose **Stay Fresh** or **Others**, optionally a PO (**All POs**) or search.
2. For each SO you can:
   - **Add Man Disp Qty** — quantity dispatched *now* without an invoice. It is **added** to the
     existing Man Disp total, not a replacement. Enter the **Man Disp Inv #** (invoice or DC number).
   - **Allocate FG** — finished goods drawn from that spec's FG pool and **added** to the SO's FG.
3. Click **✓ Save All Changes**.

Click the Man Disp figure to see the **Manual dispatches** log for that SO (date, Inv / DC #, qty).

Rules:

- *"Manual dispatch exceeds balance"* — you cannot manually dispatch more than the SO's remaining
  balance.
- *"⛔ FG not allocated …"* — you tried to allocate more FG than is available for that spec. Add the
  production on the **FG Entry** page first. FG allocation cannot be negative.
- *"No changes to save"* — nothing was typed.

### Close an SO

Click **Close SO** on the row.

- Fully dispatched: *"Close SO … It is fully dispatched."*
- Not fully dispatched: a **short close** — the message shows PO Qty, Dispatched and **Short by**.
  Short closes appear in the Super Admin's *Short Closes / Loss of Business* report.

A closed SO moves to **🗄 Closed SOs** on the OAB and can be reopened from there.

---

## 📊 Dispatch by SO

**Dispatch by Sale Order** — every open SO with Ordered, Invoiced, Manual, Dispatched, **Balance**,
**Age (d)** and Status. Closed SOs are excluded; **over-dispatched SOs are flagged in red**.

- Search by SO / spec / job / customer / PO.
- Sort: **Over-dispatched first**, **Newest first**, **Oldest first**, **By value (balance × rate)**.
- Tick **Over-dispatched only** to see just the problem rows.

---

## 📦 FG Entry (Purchase Admin and Super Admin)

**📦 FG Entry — JSS / Finished Goods Sheet.** Record finished goods produced per spec on a date.
Entries are **append-only** — each day's production is added to the running total and cannot be
edited. Available FG is what New PO and Daily Update draw from. The Stores login uses the same sheet,
so everyone sees one FG figure.

1. Under **Select Spec**, type or pick any one of **JSS / Spec #**, **Group**, **Customer**,
   **SKU / Job Name** — the others fill in. **🔍 Search FG** filters the summary when you only know
   part of a name.
2. In **Add Today's Production** enter the **Production Date \*** and **FG Produced on this date \***.
3. Leave **FG status** as **Moving FG** (default) or change it to **Non-moving FG**. An inactive
   JSS is always non-moving.
4. Click **+ Add Production**.

Below are the **Production History**, **FG Drawn Down (allocations to sale orders)** and **All Specs —
FG Summary**. Full details: [fg-account-dispatch.md](fg-account-dispatch.md).

## Invoice (Purchase Admin and Super Admin)

*"Select PO → fill details → pick SKUs & enter prices → Generate saves the invoice and updates OAB →
print / PDF."*

1. **Invoice Details**: **Invoice Number \***, **Invoice Date \***, **PO Number \***, **Transporter
   Name \***, DC # / LR #, Vehicle Number, Driver Name & Mobile, **Place of Supply \***, Payment
   Terms, Freight (₹), Transport borne by, GST Type.
2. **Customer / Consignee Details**: **Customer Name \***, addresses, GSTINs, contact.
3. **SKUs & Pricing**: tick each SKU, enter the **Invoice Qty** (up to the available balance) and
   **Rate per Piece (₹)**. **FG to be used (auto)** shows the SO's FG consumed automatically.
4. Click **Generate Invoice →**. *Nothing is saved yet* — check the draft.
5. **← Back to Edit** to correct, **✓ Confirm and Update OAB** to issue it, or **✕ Discard**.
6. After confirming: **⬇ Save as PDF**, **🖨 Print**, **📦 Create Packing List**.

The invoice number must be unique; quantity cannot exceed the SO balance. **🧾 Create Proforma
Invoice** is linked at the top. Full details: [fg-account-dispatch.md](fg-account-dispatch.md).

---

## ⚙ Operations

The BloomFlex V6 Operations workspace. For these logins it shows the **Operations Dashboard**,
**JSS Master**, **Sales Orders**, **Production Orders**, **FG & Dispatch** and **Reports**
(Purchase Admin also **Invoicing**). See [planning.md](planning.md) and
[fg-account-dispatch.md](fg-account-dispatch.md).

## Who can do what

| Action | Superstar (`user`) | Purchase Admin | Super Admin |
|---|---|---|---|
| New PO, PO → SO, Daily Update, close / reopen SO | Yes | Yes | Yes |
| View OAB sheets, Dispatch by SO | Yes | Yes | Yes |
| FG Entry | No (U1 / U2 logins) | Yes | Yes |
| Invoice | No (Account login) | Yes | Yes |

## Common questions

**The customer's SKU is missing from step ②.**
Only **Active** specs that this customer may order are listed. Ask QC to create / activate the JSS.

**Why is the rate red on Confirm?**
The PO price or quantity is below the Price Master price for that quantity. Check with sales before
pushing.

**I can't allocate FG on Daily Update.**
The spec's FG pool does not have enough. Book the production on FG Entry first (U1 / U2 login, or
Purchase Admin / Super Admin).

**Where did the FG Entry and Invoice tabs go?**
They left the Superstar login on 27 November. FG is booked from the U1 / U2 logins and invoices from
the Account login.

**I saw "This data was changed elsewhere and has been reloaded."**
Another user saved the same data first. Your screen now shows their values — redo your change.

**The OAB shows a stale number after an invoice.**
Click **↻** to refresh, or reload the page.

## Related guides

- [Getting started](getting-started.md) · [Super Admin](superadmin.md)
- [Sales](sales.md) — how rep POs are created
- [FG, Account and Dispatch](fg-account-dispatch.md) · [QC / JSS](qc-jss.md) ·
  [Planning](planning.md) · [Stores](stores.md)
- [Purchase](purchase.md) · [HR](hr.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
