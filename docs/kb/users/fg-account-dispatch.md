# FG Entry, Account (Invoicing) and Dispatches — user guide

This guide covers the logins that handle finished goods after production, the tax invoice, and
the dispatch of each invoice:

| Login (badge in the top bar) | What it is for | Lands on |
|---|---|---|
| **FG — Others** (U1) | Books finished goods (FG) for every job **except** StayFresh | FG Entry sheet |
| **FG — StayFresh** (U2) | Books finished goods for **StayFresh** jobs only | FG Entry sheet |
| **Account** | Raises tax invoices, proforma invoices and packing lists | Invoice screen |
| **Dispatches** | Works through the invoices Account raises, marking each one opened | Dispatches desk |

The Super Admin and Purchase Admin also reach FG Entry and Invoice (for oversight), and the
Super Admin also reaches the Dispatches desk. **Dispatch by SO** is an ops-workspace screen (see
the last section).

---

## How to sign in and where you land

1. Sign in on the normal login screen (see [getting-started.md](getting-started.md)).
2. You land on your own screen automatically:
   - U1 → **FG Entry — Other Jobs**
   - U2 → **FG Entry — StayFresh**
   - Account → **Account — Invoicing** (the Invoice screen)
   - Dispatches → **Dispatches**
3. The top bar has two links: your own screen and **⚙ Operations** (the V6 Operations
   workspace, see [Operations workspace pages](#operations-workspace-pages-v6) below), plus
   **Sign Out**.

These logins see no other tabs — there is no New PO, OAB board or Dashboard here.

---

## 1. FG Entry (U1 / U2)

Page title: **📦 FG Entry — JSS / Finished Goods Sheet**. A tag after the title shows which jobs
the login covers: **StayFresh jobs** (U2) or **Other jobs** (U1).

### What it is for

Record the finished goods produced for a spec (JSS) on a given date. The sheet keeps, per spec:

- **Produced (in stock)** — everything booked, less anything that has already gone out on an invoice
- **Allocated to SOs** — FG set aside for sale orders (from New PO and Daily Update) that are not yet invoiced
- **Available FG** = Produced − Allocated. This is the pool New PO and Daily Update draw from.

It is the **same sheet** the Stores login and the Super Admin use, so everybody sees one FG figure
and one moving / non-moving report (see [stores.md](stores.md)).

### Which jobs each login sees

- A spec counts as **StayFresh** when its JSS job type is a StayFresh type.
- **U2** can only pick and see StayFresh specs; **U1** sees every other spec.
- A spec with no JSS or no job type counts as "others" — it appears for U1 only.
- You cannot book FG for the other login's jobs, and the app gives no hint about them.

U1 and U2 see **quantities only** — no money tiles and no prices.

### Book today's production

1. In **Select Spec (type or pick any one — the others auto-fill)**, type or pick in any one of:
   **JSS / Spec #**, **Group**, **Customer**, or **SKU / Job Name**.
   - Picking an exact spec (or an SKU from the list) fills the other fields.
   - Typing a Group or Customer narrows the other lists.
2. If you only know part of a name, type it and click **🔍 Search FG** — the summary table below
   filters to every matching spec.
3. Once a spec is selected, a green panel shows **Available FG** (in pouches), **Produced (in
   stock)**, **Allocated to SOs**, and the spec's **FG status** (Moving / Non-moving).
4. In **Add Today's Production**:
   - **Production Date \*** — defaults to today.
   - **FG Produced on this date \*** — the quantity made.
   - **FG status** — **Moving FG** (default) or **Non-moving FG**.
5. Click **+ Add Production**. A green message confirms the quantity added and the new available
   figure.

Rules the app enforces:

- You must select a spec first (**⚠ Select a spec first**).
- The quantity must be greater than 0 (**⚠ Enter a production quantity greater than 0**).
- Entries are **append-only**: each booking adds to the running total. Earlier days cannot be
  edited or overwritten from this screen.
- The FG status only classifies the spec for the moving / non-moving report — it never changes a
  quantity and never stops the FG being offered against a sale order.

### FG for an inactive JSS

Inactive JSS (status Inactive, Redundant or Sample) are hidden from the picker by default.

1. Tick **Include inactive JSS (n) — booked as non-moving FG** at the top-right of the picker card.
2. Pick the spec — it shows a red tag with its status.
3. Book the production as usual. The **FG status** box is locked to **Non-moving FG**: an inactive
   JSS's FG is always non-moving.

If you type an inactive spec with the box unticked, a yellow hint tells you to tick **"Include
inactive JSS"**.

### Production History

With a spec selected you also see:

- **Production History — {spec}**: Date, FG Produced, Running Total, Note. If some FG has gone out
  on invoices, a line **Less: dispatched on invoice (SO …)** shows the deduction.
- **FG Drawn Down (allocations to sale orders)**: Date, SO #, Source (**New sale order** or
  **Daily Update**), Qty Allocated. Allocations whose SO has been invoiced drop off this list.

### All Specs — FG Summary

The table at the bottom lists every spec in your scope that still has **Available** FG:
Spec, Customer Or Group, SKU / Job Name, Produced, Allocated, Available, FG status.

- Tiles at the top show **Moving FG** and **Non-moving FG** quantities. (The Super Admin also
  sees the money tiles; U1 / U2 do not.)
- Search with **Search spec / customer or group / SKU...**, and filter with **All FG / Moving FG /
  Non-moving FG**.
- Click a row to jump to that spec in the picker.
- Change a spec's classification straight from the **FG status** drop-down on its row
  (**Moving** / **Non-moving**).
- **↻ Refresh** re-reads the ledger. The sheet also re-reads automatically each time it opens and
  whenever you come back to the browser tab; the line **Figures as of hh:mm** shows when.
- Specs whose available FG is zero (fully allocated and dispatched) are not listed.

Who can edit: U1, U2, Stores, Superstar (ops), Purchase Admin and Super Admin can book FG and set
the moving / non-moving flag. The server checks this on every save.

---

## 2. Invoice (Account login)

Page title: **Invoice**. Flow: **Select PO → fill details → pick SKUs & enter prices → Generate →
check → Confirm → print / PDF.**

### Create a tax invoice

1. **Invoice Details** (left card):
   - **Invoice Number \*** — pre-filled with the next number in the series (for example
     `BL/26-27/…`). You may type a different number; it must not already exist.
   - **Invoice Date \*** — defaults to today.
   - **PO Number \*** — only POs that still have an **open** (not closed) sale order are listed.
     A PO with one closed and one open SO offers only the open one.
   - **Transporter Name \***, **DC # / LR #**, **Vehicle Number**, **Driver Name & Mobile**.
   - **Place of Supply \*** — chosen from the customer's dispatch locations; it defaults to the
     warehouse the SO was created against.
   - **Payment Terms** — defaults to *30 days*.
   - **Freight (₹)** and **Transport borne by** (**Customer** / **Bloomflex**) — see
     [Transport / freight](#transport--freight).
   - **GST Type** — **IGST 18%** or **CGST 9% + SGST 9%**.
2. **Customer / Consignee Details** (middle card) fills itself from the Customer Master when you
   pick the PO: **Customer Name \***, **Billing Address**, **Shipping Address (if different)**,
   **Billing GSTIN**, **Shipping GSTIN**, **Contact Person**, **Contact Number**. You can edit any
   of these for this invoice.
3. **SKUs & Pricing** (right card) lists each SO on the PO, showing **SO**, **Available** (balance
   still to invoice) and **FG in stock** for that SO. For each SKU you are billing:
   - Tick the checkbox.
   - Enter **Invoice Qty in {unit} (max …)** — the unit shown is the one printed on the invoice
     (Pcs, Mtrs or Kgs; see [Roll invoices in Kgs](#roll-invoices-in-kgs)).
   - **FG to be used (auto)** is read-only — FG allocated to this SO is consumed automatically,
     up to the invoice quantity. Any FG beyond that stays with the SO.
   - **Rate per Piece (₹)** — pre-filled from the Price Master (quantity slab), editable.
4. Click **Generate Invoice →**.

Checks made when you click Generate (a pop-up names the problem):

- Invoice Number, Invoice Date, Transporter Name and Place of Supply must be filled.
- The invoice number must not already be on the register.
- At least one SKU must be ticked, each with a quantity greater than 0.
- No line may exceed the SO's available balance (*"Invoice qty … exceeds available balance …"*).

### Check, then Back to Edit or Confirm

Generate **does not save anything**. It shows the finished invoice sheet with a yellow banner:
**Nothing has been saved yet.** Below it are three buttons:

| Button | What it does |
|---|---|
| **← Back to Edit** | Returns to the form with every field, quantity and rate as you left them. |
| **✓ Confirm and Update OAB** | The only step that writes. Saves the invoice, posts the dispatched quantity to the OAB and consumes the FG. |
| **✕ Discard** | Throws the draft away and resets the form. |

On Confirm:

- The server recalculates the totals, GST and FG use itself — amounts typed on screen are not
  trusted.
- If the number was taken meanwhile, you are told to go **Back to Edit** and change it.
- If you typed a number ahead of the series, it is accepted and the series jumps past it.
- A double click or retry never bills twice.
- On success: **✅ Invoice … saved — dispatched qty updated.** The buttons change to the output set
  below.
- If the save fails, the draft stays on screen exactly as it was so you can try Confirm again.

For orders released through the V6 Operations workspace, the server only lets you invoice the
quantity that has been **dispatched and not yet invoiced** (*"… dispatch the finished goods
first"*).

### Print, PDF and packing list

After Confirm (or when you open an invoice from the register):

- **⬇ Save as PDF** — downloads the invoice as a single A4 page (long invoices are scaled to fit
  one page).
- **🖨 Print** — prints the same sheet.
- **📦 Create Packing List** — opens the packing list (see below).
- **✕ Close — back to Invoices** — clears the screen for the next invoice.

### What the printed invoice shows

- Items table: S.No, HSN Code (GST), Description of Goods, Qty, UOM, Rate, Total, Discount,
  GST%, Taxable Value, and a **Total No. Of Pouches** row.
- Totals block: **Sub Total**, **Freight** (only when the customer bears it), the GST lines,
  **Total**, **Round Off**, **TCS 0.00%**, **Invoice Amount Rs.**, and the amount in words.
- GST is 18% on (Sub Total + billed freight):
  - **IGST 18%** → IGST 18.0% line; CGST and SGST show 0.0%.
  - **CGST 9% + SGST 9%** → the GST split equally into CGST 9.0% and SGST 9.0%; IGST shows 0.0%.
- When you pick a PO, the GST type is set automatically from the billing GSTIN: a Telangana GSTIN
  (starting **36**) gives CGST + SGST, any other gives IGST. You can still change it.

### Roll invoices in Kgs

Orders and balances for rolls are kept in **metres**, but the unit **printed** on the invoice,
proforma and packing list comes from the dispatch form:

- Rolls print **Kgs** by default.
- The Super Admin can change the printed unit per dispatch form under **Dashboard → 🧩 Drop-down
  selections → Invoice unit per dispatch form**.
- The unit appears on the quantity label in **SKUs & Pricing** so you know what you are entering.
- For a roll billed in Kgs, **Metres off the order** shows how many metres come off the balance:
  *metres = kg × 1000 ÷ (film width in m × GSM)*. Type the actual metres there if they differ.
  If the JSS has no film width or GSM, or the job is a shrink sleeve, the box is called **Order
  quantity to deduct** and must be typed, in the same unit as the order.

### Transport / freight

- **Transport borne by** starts from the customer's **Transport Borne By** setting in the Customer
  Master and can be changed per invoice.
- **Customer** — the freight is added to the bill and GST is charged on it.
- **Bloomflex** — the freight is **not** charged on the invoice and the Freight line does not
  print; a note under the field says *"Not charged on this invoice; recorded as Bloomflex's
  cost."* The amount is still recorded for the Super Admin's **🚚 Transport Reports**.
- For a Bloomflex-borne invoice, type **what Bloomflex pays the transporter** in **Freight**. If it
  is left at 0 the report shows Bloomflex spending nothing (a yellow hint under the field says so).
- If the transporter's bill comes later, enter it on **Dashboard → 🚚 Transport Reports** under
  **Bloomflex-borne invoices without a transport cost**, or correct an entered one with **Edit** on
  the invoice-wise line. The invoice's amount and GST do not change, because this freight is never
  billed. Freight already billed to a customer cannot be changed there.

### Packing list

1. Click **📦 Create Packing List** (or **📦 PL** on a register row).
2. One section per invoice line opens. If the spec has a **Qty per Bag** in its JSS, the bag
   ranges are pre-filled (full bags plus one remainder bag); otherwise fill in bag ranges by hand.
   Items billed in **Kgs** or **Mtrs** are always filled in by hand, and take decimals (25.5).
   Every line and total prints in the item's own invoice unit; an invoice with both shows each
   total separately (*520.5 kgs + 45,000 pcs*). A red note warns when the bags add up to more
   than the invoice.
   For items billed in **Kgs** only, each bag line also has **No. of Reels** and **Packing Wt
   (kgs)**, both per bag. **Gross Wt** = net weight (Qty Per Bag) + packing weight, worked out by
   the app. The sub-total multiplies them by the number of bags. Pcs items do not have these.
3. Use **🖨 Print**, **⬇ Download PDF**, **💾 Save & Close** or **✕ Close**. Closing saves the bag
   ranges with the invoice, so the register re-opens them later. A green dot (**📦 PL ●**) marks
   invoices with a saved packing list.

### Invoice Register

Below the form: **Invoice Register** (or **Previous Invoices for PO: …** once a PO is picked —
that view shows the PO's full history and hides the filters).

- Filters: **This Month / Last Month / Custom Range / All Time**, **All POs**, **Newest first /
  Oldest first**, and **Search invoice # / PO / customer…**.
- Columns: Invoice No, Date, PO #, Customer, Qty, Amount, Certificates, PDF, Packing List.
- Click the **invoice number** or **📄 PDF** to open the invoice on screen. Nothing downloads until
  you click **⬇ Save as PDF** or **🖨 Print**.
- **Certificates**: **COA** and **FG** badges. **⏳** = not issued yet, **●** = issued for some
  lines, **✓** = all lines. Click an issued badge to download it. Certificates are raised by QC
  (see [qc-jss.md](qc-jss.md)).

### Proforma invoice

Click **🧾 Create Proforma Invoice** in the page sub-title. A proforma is a standalone document for
quotes or advance-payment requests — **it is not linked to the OAB** and changes no balance.

1. **Proforma Details**: Proforma No (pre-filled `PF/…`), Date, Payment Terms, GST Type, Customer,
   Sub Brand, Dispatch Location (Ship To).
2. **Customer / Consignee Details** fill from the Customer Master; add **Freight (₹)** and
   **Special Notes** (printed above the signature block).
3. **SKUs & Pricing**: pick each SKU, enter Qty; the rate fills from the Price Master and updates
   with the quantity slab until you type your own rate. **+ Add Item** adds rows, **✕** removes one.
4. Click **⬇ Save as Excel** or **⬇ Save as PDF**.

Checks: a customer is required, at least one item, and every item row needs a SKU and a
quantity. The proforma is not stored on the register.

Who can create invoices: Account, Superstar (ops), Purchase Admin, Super Admin (server-checked).

---

## 3. Dispatches desk

Page title: **🚚 Dispatches**. Every invoice on the register appears here automatically — there
is nothing to import.

### Status

- **● Not Opened** (red row) — nobody on the Dispatches desk has opened it yet.
- **✓ Opened** — opened; hover to see who opened it.

The count **n not opened** is shown beside the filters.

### Work an invoice

1. Use **Search invoice # / PO / customer…** and the filter **All invoices / Not Opened / Opened**.
2. Click **📂 Open** (or the invoice number). The invoice is marked **Opened** for everyone
   (**✅ Invoice … marked Opened.**) and the tax invoice is shown above the list.
3. Click **🖨 Print** to print it, then **✕ Close — back to Dispatches**.
4. An already-opened invoice shows **👁 View** — viewing it again does not change who opened it.

Only the Dispatches login and the Super Admin can mark invoices opened. This desk cannot edit or
cancel an invoice.

---

## 4. Dispatch by SO

Page title: **Dispatch by Sale Order**. Reached from the **📊 Dispatch by SO** tab by the Superstar
(ops), Purchase Admin and Super Admin logins — not by U1, U2, Account or Dispatches.

It lists every **open** sale order (closed SOs are excluded) with: SO#, Spec, Job Name, Customer,
PO#, Ordered, Invoiced, Manual, Dispatched (= invoiced + manual), Balance, Age (d), Status.

- **Status**: **⚠ Over** (dispatched more than ordered — row red, balance shows "+… over"),
  **Pending** (balance left), **Done**.
- **Age (d)** = days since the PO date: green under 21 days, amber from 21, red from 45.
- Sort: **Over-dispatched first** (default; then oldest), **Newest first**, **Oldest first**,
  **By value (balance × rate)**.
- Tick **Over-dispatched only** to see just the SOs needing a correction.
- Search: **Search SO / spec / job / customer / PO…**.

This screen is read-only.

---

## Operations workspace pages (V6)

The **⚙ Operations** link opens the V6 workspace. Each login sees only its own pages:

- **FG & Dispatch** (U1, U2, Account, Dispatches, and ops logins): FG released by QC per sales
  order. Click **Dispatch** on an order with FG available, enter **Quantity**, **Dispatch date**,
  **Vehicle / transporter** (required), **DC / LR reference**, **Packing details**, then
  **Post dispatch**. Posting is allowed for the Dispatches, U1, U2 and Purchase Admin logins (and
  Super Admin). The **Dispatch register** lists every dispatch.
- **Invoicing** (Account, Dispatches, Purchase Admin): the sales order financial position —
  Dispatched, Invoiced, **Dispatched, not invoiced**. Account sees **Invoice →**, which opens the
  Invoice screen with that SO's PO already picked. Account can also **Close order** (fully
  invoiced) or **Short-close** (requires a reason). **Invoices against dispatches** shows which
  dispatch each invoice line billed.

---

## Common questions

**My spec is not in the FG picker.**
It is either the other login's job type (StayFresh vs others), or its JSS is inactive — tick
**Include inactive JSS**. A spec with no JSS job type only shows for U1.

**The FG status box is greyed out.**
The spec's JSS is inactive, so its FG is always non-moving.

**FG figures differ from what a colleague sees.**
Click **↻ Refresh**. The sheet also re-reads when you return to the tab.

**I cannot correct a wrong FG entry.**
Entries are append-only on this screen. Ask the Super Admin.

**A spec disappeared from the FG Summary.**
Its available FG reached zero (everything allocated or invoiced). Pick it in the picker to see its
history.

**My PO is not in the PO Number list on the Invoice screen.**
Only POs with at least one open (not closed) SO are listed. A closed SO cannot be invoiced.

**The quantity box is greyed out for one SKU.**
That SO has no balance left (*No balance left*).

**"Invoice number … already exists."**
Change the number (Back to Edit if you are on the draft) — numbers cannot be reused.

**"… dispatch the finished goods first".**
The order runs through V6: post a dispatch on **⚙ Operations → FG & Dispatch** before invoicing.

**Freight doesn't appear on the invoice.**
**Transport borne by** is set to **Bloomflex**, so the freight is not billed to the customer.

**A roll invoice shows Kgs but the order is in metres.**
That is intentional — the customer is billed in Kgs and the order balance stays in metres. The
invoice screen converts the Kgs to metres before reducing the balance.

**Clicking PDF in the register did not download anything.**
By design it only opens the invoice. Use **⬇ Save as PDF** above the sheet.

**The certificate badge shows ⏳.**
QC has not issued it yet. If clicking an issued badge says *Certificate not saved yet*, QC must
fill it in and Submit under QC → Certificates.

**An invoice keeps showing Not Opened.**
Only the Dispatches login (or Super Admin) can open it. Other logins cannot change the status.

---

## Related guides

- [getting-started.md](getting-started.md) — signing in, roles, passwords
- [stores.md](stores.md) — the same FG sheet from the Stores login
- [operations-superstar.md](operations-superstar.md) — New PO, OAB, Daily Update (FG allocation)
- [superadmin.md](superadmin.md) — Customer Master, Price Master, Drop-down selections, Transport Reports
- [qc-jss.md](qc-jss.md) — JSS job types, certificates
- [planning.md](planning.md) · [purchase.md](purchase.md) · [sales.md](sales.md) · [hr.md](hr.md) · [scrap.md](scrap.md)
- [../glossary.md](../glossary.md) · [../troubleshooting/README.md](../troubleshooting/README.md)
