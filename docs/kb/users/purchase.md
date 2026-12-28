# Purchase guide

## Who this is for

| Login | Badge | What it does |
|---|---|---|
| **Purchase** (role `purchase`) | Purchase | Raises purchase orders (POs) to suppliers, turns stores indents (PIs) into POs, links the stores GRNs, marks bills paid |
| **Purchase Admin** (role `padmin`) | Purchase Admin | Owns the **📦 P Dashboard**: tracks every PO, maintains the **Approved Supplier List (ASL)** and the **Item Master**, cancels POs, sees price trends, payments, stock and scrap |
| **Super Admin** | Super Admin | Has the same P Dashboard and can do everything the Purchase Admin can |

The Purchase Admin also has the operations tabs (New PO, OAB, Daily Update, FG Entry, Invoice…) —
those are covered in [operations-superstar.md](operations-superstar.md).

## How to sign in and where you land

1. Sign in on **Sign in to Bloomflex**. On a first sign-in, or after a reset, you must
   **Choose a new password** before continuing.
2. Where you land:
   - **Purchase** → the **Purchase** page (top bar reads *"Purchase — Generate, Track & Close POs"*).
     There are no other menu tabs.
   - **Purchase Admin** → **New PO** (the operations workspace). Click **📦 P Dashboard** in the
     menu bar for the purchase screens.
   - **Super Admin** → **📦 P Dashboard** is in the menu bar.

---

## Part 1 — The Purchase login

The **Purchase** page has five buttons across the top:

| Button | Use it to |
|---|---|
| **① Generate PO** | Raise a new purchase order |
| **📝 PIs** (with a count of open ones) | Turn a stores purchase indent into a PO |
| **② PO Tracking & GRN** | Follow open POs, link the stores GRN, close POs |
| **③ Payments** | See what is due and mark bills paid / unpaid |
| **④ Suppliers by Item** | Find which approved suppliers carry an item |

A yellow **⚠ Follow-up needed** banner at the top lists any POs past their expected delivery date
and how many days late each is.

### ① Generate PO

1. Choose the **Supplier** (only suppliers on the Approved Supplier List are offered). If the list
   is empty you see *"No suppliers in the Approved Supplier List yet — add suppliers before raising a
   PO."* — ask the Purchase Admin to add them.
2. Set the **PO Date**, **Expected Delivery** and **GST %**.
3. For each line, enter the **Item Code** — the Description, Material, Sub-Group, Speciality,
   Microns, Width (mm) and UOM fill in from the Item Master. Enter **Qty** and **Rate**; the
   **Amount** is calculated.
4. **+ Add Row** for more lines; **✕** removes a row (the last row cannot be removed).
5. Add **Notes (optional)** — delivery instructions, references.
6. Click **✓ Create PO**. The PO number is assigned automatically and the message
   *"✓ &lt;PO number&gt; generated and saved."* appears; the PO document can then be opened to print.

Rules:

- *"Select a supplier first."* — a supplier is required.
- *"Add at least one item with a quantity and rate."*
- If the chosen supplier is **not listed on the ASL for an item** on the PO, you are warned
  (with the suppliers who *do* carry it) and asked whether to generate the PO anyway.

### 📝 PIs — purchase indents from the stores desk

The stores team raises **purchase indents (PIs)** when material is needed. They arrive here.

1. Select an open PI with its **radio button** (only **OPEN** PIs can be picked).
2. A card shows the item and quantity, and the **suppliers on the ASL that carry that item code**
   with their Basic price, MOQ, Lead time, Payment terms and Transport.
3. Pick a supplier and click **→ Create PO from &lt;PI number&gt;**.
4. The **① Generate PO** form opens pre-filled, with a blue note *"Raising this PO against … —
   saving it closes the PI."* Check it and click **✓ Create PO**.
   - Click **Not from a PI** if you want to raise the PO without tying it to the PI.
5. To reject a PI, click **✕ Cancel PI** and give a reason — the stores desk sees it.

If no approved supplier carries the item you see *"No supplier in the Approved Supplier List carries
&lt;code&gt;"* — add the item to a supplier on the ASL (Purchase Admin) or raise the PO by hand.

### ② PO Tracking & GRN

Filters at the top (status, material type, speciality, item description) apply to both lists below.

**GRN Entry — Open & Partially Received POs** shows one row per item line with Rate, Amount,
PO Qty, **Qty Recd** and Receipt.

Select a PO with its radio button; the buttons at the top then act on it:

- **📄 PO** — open the PO document (print / PDF).
- **🔗 Link GRN** — connect the stores receipt to the PO:
  1. Under **GRN Reference**, pick the GRN the stores desk booked against this PO. If there is
     exactly one, it is pre-selected. You cannot type a GRN number — it must come from the list.
  2. **Receipt Date** comes from the stores GRN (read-only).
  3. Optionally attach a **Receipt Photo**.
  4. Check the quantities shown, then **🔗 Save GRN link**. Received quantities come from the
     stores units, so linking the same GRN twice does not double-count.
  - If nothing is listed: *"The stores desk has not booked a receipt against &lt;PO&gt; yet."* The
    stores team must receive it on **Stores → GRN** and pick this PO first.
  - A warning appears if the GRN also brought in items that are not on this PO.
- **✖ Close PO** — close a PO without waiting for the rest of the goods (you are asked to confirm;
  it can be reopened later). **Force Close** inside the GRN panel does the same.

**Recently Closed & Cancelled POs** lists finished POs with Closed On and Final Delay; use
**↺ Reopen** to bring a closed (not cancelled) PO back.

### ③ Payments

Lists each PO with Amount, Payment Terms, **Due Date** and **Due In** (negative = overdue). Due dates
count from the actual receipt date, or the PO date if not yet received. Use **✓ Mark Paid** /
**Mark Unpaid**. **⬇ Export Excel** downloads the list. Cancelled POs are not bills and do not
appear.

### ④ Suppliers by Item

Pick any of the filters — each list narrows to what the others allow — to see which approved
suppliers carry an item, at what price. **Clear** resets; **⬇ Export Excel** downloads.

---

## Part 2 — The P Dashboard (Purchase Admin and Super Admin)

**📦 P Dashboard** — *"Every purchase order raised by the Purchase login, and the stage each one is
at"*. Seven tabs:

| Tab | Use it to |
|---|---|
| 📦 **PO Tracking** | Watch every PO and its stage; **cancel** a PO |
| 🏭 **Approved Suppliers** | Maintain suppliers, their items, prices and certifications (the ASL) |
| 🗂 **Item Master** | Maintain the item codes everyone else uses |
| 📦 **Stock on Hand** | Read-only view of the stores stock |
| 📈 **Price Trends** | See how each item's purchase price has moved |
| 💳 **Payments** | Supplier bills due, overdue and paid |
| ♻️ **Scrap Details** | Scrap buyers, buying prices and scrap sales |

### 📦 PO Tracking

Tiles show **Total POs**, **⏳ Open**, **◐ Partial**, **✓ Closed**, **✕ Cancelled** and **⚠ Overdue**.
The table **📦 All Purchase Orders — Stage & Status** shows one row per item line (PO #, Date,
Supplier, Item Code, Item Description, Material Type, Speciality, Rate, Amount, PO Qty, Qty Recd,
Expected, Actual Receipt, GRN Ref, Stage, Delay). Filter by supplier; **⬇ Export Excel**; **🖨**
opens the PO document.

Stages: **⏳ Open**, **⚠ Overdue**, **◐ Partially Received**, **◐ Partial (Overdue)**, **✓ Closed**,
**✕ Cancelled**.

#### Cancel a purchase order

Only the **Purchase Admin** or **Super Admin** can cancel (the Purchase login cannot).

1. Click **✕** in the **Cancel** column of the PO.
2. Type the reason when asked. The PO **keeps its number and history** but leaves the open list,
   the stores' expected receipts and payables.
3. The row then shows a red **Cancelled** tag (hover to see the reason).

A PO that has **already received goods** shows *"received"* instead of ✕ — close it or raise a return
instead.

### 🏭 Approved Suppliers (ASL)

The **Approved Supplier List** groups items under each supplier.

**Add a supplier**

1. Click **＋ Add Supplier**. Enter **Company Name \*** (required, must be unique) and the details:
   Primary Contact / Phone / Email, Secondary Contact / Phone, GSTN, Address, Pincode, Speciality,
   **Payment Terms**, **Transport Costs** (*Vendor* or *Bloomflex*).
2. Click **💾 Save Supplier**, then add its items.

**Add items to a supplier**

1. Click **＋ Add Item** at the top of the supplier's item list. The new line opens right below it.
2. Type a known **Item Code** and pick it from the dropdown — the row fills itself. The item's
   identity (description, material type…) is **edited only in the Item Master tab**.
3. Enter the supplier-specific **Basic Price**, **MOQ** and **Lead Time**.

An item can be linked to the same supplier **only once**. A repeated code is marked *"Already linked
to this supplier"* and the list is not saved until you remove the line or change its code. Duplicates
saved before this rule are marked too, but do not stop you saving — remove the extra line with **✕**.
The same item can still be linked to other suppliers.

**Other actions**: **✎ Details** edits the supplier's details; **📎 Certifications / Documents**
attaches images or PDFs; **🗑 Delete** removes the supplier and all its item rows; **✕** removes one
item row (the supplier is kept).

**Important:** changes to the list are only stored when you click **💾 Save ASL** (deleting a
supplier says *"Click "Save ASL" to persist."*). Supplier details print on the PO document.
**⬇ Export Excel** downloads the list.

### 🗂 Item Master

The single list of item codes used by Purchase, Stores, the BOM, QC and MIS.

**Add an item**

1. In **＋ Add New Item**, the **Item Code (auto)** is assigned for you — you never type it.
2. Enter the **Description** (required).
3. Pick **Material Type**, **Sub Group**, **Specialty** and **UOM** from the dropdowns. Each list
   offers the existing values plus **＋ Add new …** to type a new one. Sub Group narrows to the
   chosen material type, and Specialty to the chosen sub group: what items already use, plus what
   the Super Admin linked under **Dashboard → 🧩 Drop-down selections → Material Types, Sub Groups &
   Specialities**.
4. Enter **Microns** and **Width (mm)**, and choose the **Department**.
5. Click **＋ Add Item** (or **💾 Update Item** when editing; **Cancel** to stop editing).

Rules the app enforces:

- *"Enter a Description for the item."*
- If you chose **＋ Add new …** you must type the new value.
- **Width must be a number of millimetres** (e.g. 1200), and it is **required for FILM** items —
  film rolls are allocated and slit by width.
- Saving an item also updates the same code on every supplier row in the ASL.

**The item list**: search, filter by **All Material Types** / **All Sub-Groups** (the sub-group
filter narrows to the chosen material type),
**⬇ Export**, **⬆ Import** and **💾 Save**.

- **⬆ Import** reads an Excel file; existing item codes are **overwritten** (description, material
  type, sub-group, specialty, microns, width, UOM, department) and new codes added. You are asked
  to confirm first.
- Deleting an item also removes it from every supplier mapping.
- If an item is described differently here and on the ASL, a yellow banner says so. **The wording
  in the Item Master is what Stores, the BOM and MIS use.** Click **Use the supplier list wording
  on all N** to adopt the ASL wording instead.

**🔗 Link specialities to a material type and sub group** (below the form) controls which
specialities are offered for each material type / sub group.

**Items from Approved Suppliers**, below the list, is read-only — codes that exist only on the ASL.

**Items made in production** at the foot is read-only — the items the plant makes itself, such as
A31048/PRINTING (after Printing), A31048/FG (finished goods) and A31048/PRINTING-WS (waste). The system
creates them when production is planned. They have no supplier, are not in **⬇ Export**, and are never
offered on a purchase order or a GRN.

### 📦 Stock on Hand

Read-only view of the stores stock on hand. It is maintained by the stores desk (see
[stores.md](stores.md)).

**Super Admin only:** each row has a **🗑** button to delete the item code (for codes entered by
mistake). With no stock it asks *"Do you really want to delete …?"*. With stock still in the racks it
asks what happens to it first: **move it onto another item code** of the same material and
sub-group (the rolls keep their stickers, GRN and history), or **write it off** (the stock was never
real). The code is removed from the Item Master and its supplier mappings too. The yellow box of
items already deleted from the Item Master that still hold stock offers the same **Move** and
**Write off** actions.

### 📈 Price Trends

**Price Trends by Item** summarises each item's purchase price over time from the POs, with paid /
unpaid totals; **📈 Price Fluctuation Records** lists the individual price points.

### 💳 Payments

Tiles: **⚠ Bills Overdue**, **💰 Total Payable**, **📅 Outstanding Today**, **📆 Outstanding in 15
Days**, **✓ Total Paid (This Month)** (always from all bills, not the filtered view).
**💳 Supplier Payments** can be filtered by supplier, payment terms and status, and exported. Bills
are marked paid from the Purchase login's **③ Payments** tab.

### ♻️ Scrap Details

Tiles for **Total Scrap Revenue**, **Received in Cash**, **Received into Account** and **Scrap
Buyers**. Maintain **✎ Scrap Buyers** (Name, Contact, Phone, Address, GSTN) and click
**💾 Save Buyers** — removal only takes effect on save; past sales are kept. Also shows
**Today's Buying Prices**, **Scrap Price Trends**, **Recent Buying Prices** and **💰 Scrap Sales**
(with **⬇ Export**). The scrap entries themselves are made from the Scrap login — see
[scrap.md](scrap.md).

---

## Who can do what

| Action | Purchase | Purchase Admin | Super Admin |
|---|---|---|---|
| Raise a PO, create a PO from a PI, cancel a PI, link a GRN, close / reopen a PO, mark paid | Yes (Purchase page) | — (no Purchase page) | Only by viewing the app as Purchase |
| Cancel a PO | No | Yes | Yes |
| Maintain the ASL and Item Master | — (screens are on the P Dashboard) | Yes | Yes |
| Raise a purchase indent (PI) | No — the stores desk raises PIs | No | — |

## Common questions

**The Supplier dropdown on Generate PO is empty.**
No suppliers are on the Approved Supplier List yet. The Purchase Admin adds them on
P Dashboard → 🏭 Approved Suppliers and clicks **💾 Save ASL**.

**The GRN Reference list says "no GRN booked by stores against this PO yet".**
The stores desk has not received the goods against this PO number. Ask them to book the GRN on
Stores → GRN and select this PO.

**There is no ✕ to cancel a PO.**
Only the Purchase Admin / Super Admin see the Cancel column. A PO that has already received goods
shows "received" and cannot be cancelled.

**I edited the ASL but other screens did not change.**
The ASL is saved only when you click **💾 Save ASL**. An item's description and material type
come from the **Item Master**, not from the ASL row.

**Stores / BOM show a different description from the supplier list.**
The Item Master wording wins. Use the yellow banner on the Item Master tab to reconcile.

**I can't save a film item.**
Film items need a **Width (mm)** as a plain number.

## Related guides

- [Getting started](getting-started.md) · [Super Admin](superadmin.md)
- [Operations / Superstar](operations-superstar.md) — the Purchase Admin's ops tabs
- [Stores](stores.md) — GRNs, purchase indents, stock
- [Sales](sales.md) · [HR](hr.md) · [Planning](planning.md) · [QC / JSS](qc-jss.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
