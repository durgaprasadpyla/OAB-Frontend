# Super Admin guide

## Who this is for

The **Super Admin** (role `superadmin`) oversees the whole business: every operations tab, the
Business Dashboard (masters, prices, users, reports), HR, sales, purchase and planning. The Super
Admin is also the only login that can **create and delete users**, maintain the **Price Master**, and
**view the app as any other role**.

## How to sign in and where you land

1. Sign in on **Sign in to Bloomflex**. On a first sign-in, or after a reset, you must **Choose a new
   password** (current, new, confirm; the new one must differ from the old one).
2. You land on **New PO Entry** (the operations workspace).

### The header

- **☁ Synced / ⏳ Syncing… / ⚠ Sync error** — whether your changes have reached the server.
- **👤 &lt;you&gt; (Super Admin) ▾** — the role switcher (see below).
- **⬇ Backup** — downloads both OAB sheets as Excel.
- **Sign Out**.

### The menu tabs

| Tab | What it is | Full guide |
|---|---|---|
| **New PO** | Enter a customer PO as sale orders (with duplicate-PO warning) | [operations-superstar.md](operations-superstar.md) |
| **🧾 PO → SO** | Sales reps' POs waiting to go on the OAB | [operations-superstar.md](operations-superstar.md) |
| **Stay Fresh OAB** / **Others OAB** | The live order book | [operations-superstar.md](operations-superstar.md) |
| **Daily Update** | Manual dispatches, FG allocation, close SOs | [operations-superstar.md](operations-superstar.md) |
| **📦 FG Entry** | Book finished goods per spec | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **Invoice** | Raise tax invoices, proforma, packing list | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **📊 Dispatch by SO** | Ordered vs dispatched vs balance per SO | [operations-superstar.md](operations-superstar.md) |
| **🚚 Dispatches** | Invoices waiting to be opened and dispatched | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **📊 Dashboard** | The Business Dashboard — masters, prices, users, reports | this guide |
| **👥 HR Dashboard** | Human Resources, plus the Employee scores tab | [hr.md](hr.md) |
| **💼 S Dashboard** | Sales admin dashboard | [sales.md](sales.md) |
| **📦 P Dashboard** | Purchase admin dashboard | [purchase.md](purchase.md) |
| **🗂 Planning** | PPC — Production Planning Dashboard (links to weekly, daily board, production, reports) | [planning.md](planning.md) |
| **🧭 Overview** | Manufacturing Operations Overview — order-to-dispatch picture, items needing attention, machine capacity | [planning.md](planning.md) |
| **📈 Projections** | Future Projections — expected monthly orders vs actual | [sales.md](sales.md) |
| **⚙ Operations** | BloomFlex V6 Operations workspace (all pages) | [planning.md](planning.md) |

---

## "View as role" — the badge switcher

The badge **👤 &lt;you&gt; (Super Admin) ▾** in the header is a dropdown.

1. Click it. **View the app as** lists every role on the server, except *Employee* (the task-page logins HR creates, listed under Users & Access → 🧑‍💼 Created by HR).
2. Pick a role. The app shows that role's landing page, menus and screens. The badge turns amber and
   reads **Viewing as &lt;Role&gt;**.
3. To return, open the badge and choose **↩ Back to Super Admin** (or pick **Super Admin — your
   dashboard**).

Important:

- You are **not** signed in as that role. The server still treats every action as the Super Admin,
  so anything you save is saved with Super Admin rights and recorded under your name.
- Use it to see exactly what another login sees (for example, why a button is missing for them).
- The choice lasts for the browser tab; signing out clears it.

---

## 📊 Dashboard — the Business Dashboard

*"Sales, open orders, dispatch and loss of business analysis."*

Above the tabs sit the **raw-material rates** — **BOPP**, **AF BOPP**, **AF LDPE** — with
**✓ Push Rates**. These rates feed every cost and margin figure on the dashboard.

| Tab | Use it to |
|---|---|
| 📊 **Summary** | Sales in Period, Open Sales Orders, Short Closes / Loss of Business, Sale Margin; each with **⬇ Export Excel** |
| 📈 **Trends & Forecast** | Orders by Customer (open SOs), Material Projection / Next-Order Forecast |
| 📜 **Sales History** | Month-by-month sales (live from invoicing) with margins; upload past months |
| 🚚 **Transport Reports** | Freight by customer, month by month, invoice-wise, and who bore it. Bloomflex-borne invoices with no transport cost entered are listed with a box to enter it |
| 💰 **Price Master** | Sale and cost price per spec, with **quantity slabs** |
| 💹 **FG Value** | Finished-goods stock on hand valued at sale price |
| 📋 **JSS Editor** | Edit the JSS specifications (see [qc-jss.md](qc-jss.md)) |
| ✏ **Edit SOs** | Correct or delete live sale orders |
| 🏢 **Customers** | The Customer Master; manage groups and customers |
| 🌱 **Leads** | Sales leads; convert to customers |
| 🎯 **Customer KAM & Targets** | Each customer's KAM (rep), order frequency, monthly target and achievement |
| 👤 **Users & Access** | Create, edit, disable and delete logins; see passwords |
| 🧩 **Drop-down selections** | All shared lists and small masters |
| 🗂 **Machines** | Machines and the department each runs under |
| 🛣 **Routes** | Production routes — ordered department stages per dispatch form |
| 🔔 **Stock Alerts** | Open low-stock shortages |
| 📥 **GRN Entries** | Correct or delete a goods receipt; clear all GRN data |
| 💱 **RM Prices** | Reprice raw material in stock |
| 🧱 **BOM** | Bills of materials (see [qc-jss.md](qc-jss.md)) |
| 🧮 **Raw Material** | What stores hold, above what the BOMs need |
| 🧮 **SO Costing** | Cost and net margin of one sale order |
| 🧾 **Audit Log** | Who did what, newest first |
| 🛠 **System** | Server roll-ups and **♻ Rebuild read model (resync)** |

> "Master Data" is not a separate tab any more: machines are under **🗂 Machines**, routes under
> **🛣 Routes**, and departments under **🧩 Drop-down selections**.

### 👤 Users & Access — managing logins

**Add a user**

1. Under **Add User** enter **Username**, **Password** (at least 4 characters), **Phone** (contact /
   WhatsApp) and choose the **Role**, for example *Operations — OAB / Daily Update / Invoice*
   (Superstar), *Purchase Admin*, *Super Admin*, *Plant / Production floor*, *Production Manager*,
   *QC — Add Spec*, *Purchase*, *Scrap*, *Sales Admin*, *Quotation Desk*, *HR*, *Production Planner*,
   *Stores*, *PPC*, *MIS*, *Planning — Ready to Plan*, *JSS Editor*, *FG Entry — StayFresh jobs only*
   (U2), *FG Entry — all other jobs* (U1), *Account — Invoicing*, *Dispatches*.
2. Click **+ Add User**. The new user must choose their own password at first sign-in.

**The Users list** has two tabs:

- **👤 Users** — the staff logins. A login HR only linked to an employee (for example a manager's)
  stays here.
- **🧑‍💼 Created by HR** — the task-page logins HR created on Employee details, with an **Employee**
  column saying whose each one is. Sales and Marketing staff get a sales login instead, listed under
  **Sales Users** below.

Each tab has the same columns (Username, Phone, Role, Status, Password, Actions):

- **Phone** — edit in place; it saves when you click away.
- **Role** — change from the dropdown; it saves immediately.
- **Password** — masked. Click to reveal, click again to hide. Every reveal is recorded in the audit
  log. An account whose password was set before this feature shows *"— after next sign-in"*: the
  copy is captured automatically the next time that person signs in. **Reset PW** makes it visible
  immediately.
- **Reset PW** — enter a new password (at least 4 characters). The user is asked to change it at
  their next sign-in.
- **Disable / Enable** — a disabled user cannot sign in but stays on the list.
- **Delete** — permanently removes the login. You confirm, then **type the username** to confirm
  again. Use **Disable** if you only want to park the account.

Safety rules the server enforces:

- The **last active Super Admin** cannot be deleted, disabled or demoted.
- You cannot delete the account you are signed in with.

**💼 Sales Users** (below) manages sales rep logins — a separate list, with passwords shown and the
**Module allocation** of portal tabs. See [sales.md](sales.md).

### 🧩 Drop-down selections

*"Edited here, used everywhere. Blank lists fall back to the built-in defaults."* Pick a list on the
left; it shows where it is used. Lists include:

- **Departments**, **Machines**, **Store Locations**, **UOM**, **Designations & HR-only departments**
- **JSS Job Types**, **SKU Categories**, **Dispatch Forms — Sales SKUs**, **Customer Payment Types**,
  **Lead Statuses**, **Contact Designations**, **Locations (cities)**, **Machine Locations**,
  **Log Visit — Activity Types**, **Next Ping Types**, **CSA Responsible Persons**, **CSA Substrates**
- Super Admin-only panels: **Material Types, Sub Groups & Specialities**, **Material Densities**,
  **Printing sleeves & lamination rollers**, **Invoice unit per dispatch form** (e.g. roll invoices
  printed in Kgs)

For simple lists: edit rows, **＋ Add**, **✕** to remove, then **💾 Save**. A **custom** tag means the
list has been changed from the default; **Reset to default** restores the built-in list.

**Material Types, Sub Groups & Specialities** is a three-step chain for the PAdmin Item Master:

1. **Step 1 — Material Types**: click a type, or type a new one in **New type** and **＋ Add**.
2. **Step 2 — Sub Groups** under that type: **Link an existing sub group…** (one already used under
   another type) or type a **New sub group** and **＋ Add**.
3. **Step 3 — Specialities** of the chosen sub group: **Link an existing speciality…** or add a new
   one.

On the Item Master, choosing a material type then offers only its sub groups, and choosing a sub
group offers only its specialities. A pair an item already uses is linked automatically and shows
its item count; it cannot be unlinked here (change the items instead). A link added here shows
**linked** and has an **✕** to unlink it. A sub group with no specialities linked yet still offers
every speciality, so a new sub group is never a dead end.

Rules:

- Deleting a UOM or designation that is in use **retires** it instead, so existing records keep
  reading correctly.
- A department can be deleted only when no employee is filed under it; otherwise merge it or disable
  it.
- Only the Super Admin creates departments and designations — HR can only pick them.

### 💰 Price Master

**Price Master — sale & cost per spec.** Filter **All / Active / Redundant**, search, **⬇ Export
Excel**.

1. Edit **Sale ₹**, **Cost ₹** and **Transport** for any spec in the table; **Margin** updates.
2. To price by quantity, select the spec's radio button. A card opens:
   - **From quantity (the smallest order priced)** and **Sale price (₹) — up to the next quantity**.
   - Add **quantity slabs** with **＋ Add quantity slab**: each slab is *"From quantity (this much or
     more)"* and its *"Sale price (₹)"*. **✕** removes a slab. The slabs are summarised in words.
   - Click **💾 Save**.
3. Click **💾 Save Price Master** to save the table.

An order below the first quantity is shown in **red** on the sale order. New PO, PO → SO and the
projections all read their rates from here.

### ✏ Edit SOs

Only **live (open)** sale orders are listed — closed ones cannot be edited here.

- **✎ Edit Spec** — re-point an SO to another spec (it must already exist in the JSS master). Its SKU,
  customer and sub-brand follow the new spec.
- **✎ Edit PO#** — correct the PO number, PO date, dispatch location or PO quantity. The PO quantity
  must be more than zero and **cannot be set below what has already been dispatched**.
- **Delete** — removes the SO from the OAB permanently. Invoices already raised are not affected.

### 🏢 Customers

A top form adds or edits a customer (pick **+ Add new group…** / **+ Add new customer…** inside the
dropdowns); the table is read-only with an **Edit** button per row and **⬇ Export**.
**🧹 Manage Groups & Customers** renames or deletes a group or customer; renaming to an existing
name merges them. Changes cascade to the JSS master and the order rows.

### 📥 GRN Entries and 💱 RM Prices

- **GRN Entries**: search any goods receipt and **✎ Edit** it (supplier, dates, invoice, units).
  **🗑 Delete** removes one receipt and the units it created; if stock from it has already been issued
  you are warned and must choose **Delete anyway**.
- **🗑 Clear all GRN data** removes every receipt, roll, issue, return and allocation so a fresh stock
  report can be entered. The item master, suppliers, POs and SOs are not touched. You must type the
  confirmation phrase shown. **This cannot be undone.**
- **RM Prices**: set the price of an item *as on today*; clearing it falls back to the GRN prices.
  A price cannot be negative.

### 📜 Sales History — upload past months

Each month is read **live from invoicing**, unless a sheet has been uploaded for it.

1. Under **Upload a past month's sales sheet** pick the month and year and the Excel file.
2. **Every sheet** in the file is read. Each needs a **Customer** and / or **Group** column, a
   **Spec**, a **Quantity** and a **Total sale** column. Pivot / summary sheets are left out.
3. Check the preview (sheets read, rows, total), then **⬆ Add &lt;month&gt; to the history**.

A month that already has a sheet is replaced (you confirm first). The **current month is always live**
and cannot be uploaded. Download with **⬇ PDF** / **⬇ Excel**.

### 🛠 System and 🧾 Audit Log

- **Audit Log** — who did what, newest first; **↻ Refresh**.
- **System** — server roll-ups. **♻ Rebuild read model (resync)** rebuilds the reporting tables from
  the stored data; use it only when advised.

---

## ⚙ Operations — daily-report sign-off

**Daily Production Reports – Printing, Blown Film, Lamination, Slitting and Pouching.** Who may press **Mark checked** and **Approve** is set on the
Permissions tab: *Check daily production reports* (PM and PPC by default) and *Approve daily
production reports* (QC by default). Nobody checks or approves a report they prepared,
and the checker cannot also approve it — so if you mark a report checked, someone else must approve it.

**New boxes on the offset data sheets.** The MK Offset and Thallo templates have a new draft revision
with the boxes on the client's sheets that were missing (sleeve weight, input film in metres and kg,
lay-on pressure, repeat length to maintain, print type and, for Thallo, roll diameter and format
correction). The approved revision stays in use until you approve the new one under **Routes &
Operations → Machine document templates**.

## ⏻ Operations go-live and the switch back to the old flow

Operations → **Go-live & switch** (Super Admin only):
1. **Start date** — the day every new sale order goes through Operations (21 Dec 2026 as agreed).
2. **Switch** — **Return to the old flow…** (reason required) switches Operations **OFF**: the Planning
   board, Daily Update dispatch and Invoice work for every order as before Operations, and a new SO does
   not need an approved JSS. Operations stays readable but starts no new production run or dispatch;
   orders already running can be finished. Every Operations page shows "Operations is switched off".
   **Switch Operations back ON…** returns to the new flow. Nothing is deleted either way; each change is in
   the History list.
3. **Bring the open sale orders into Operations** — lists every open order (balance left, not closed)
   not in Operations yet. **Move … orders into Operations** adds them on their JSS's approved version.
   Orders whose JSS has no approved Specifications + Route are listed with the reason; approve the JSS
   and run it again (a re-run only adds what is missing). Run it again after switching back ON.

## ⚖ Weight allowance

Drop-down selections → **Material Densities** → **Weight allowance**. The % added to every pouch,
sleeve and label weight on the Specifications sheet (default 2 %, i.e. × 1.02). Only the Super Admin
changes it; every spec sheet shows the value it used ("× 1.02 (2% allowance, set by the Super Admin)").

## Common questions

**A user says a button or tab is missing.**
Use **View as** their role to see what they see. Many screens belong to one login only (for
example FG Entry → U1 / U2, Invoice → Account).

**I can't delete or demote a Super Admin.**
The last active Super Admin is protected. Create or enable another Super Admin first.

**The Password column shows "— after next sign-in".**
That password was set before passwords were stored for display. Wait for the user's next sign-in, or
use **Reset PW**.

**A rate shows red on a new sale order.**
The order quantity is below the Price Master's first quantity, or the PO price is below the slab
price. Check the Price Master slabs.

**I saved something while viewing as another role — who did it?**
You did. Viewing as a role never changes who you are signed in as.

**An SO is missing from Edit SOs.**
It is closed. Reopen it from the OAB's **🗄 Closed SOs** first.

## Related guides

- [Getting started](getting-started.md)
- [Operations / Superstar](operations-superstar.md) · [Purchase](purchase.md) · [Sales](sales.md) ·
  [HR](hr.md)
- [Planning](planning.md) · [Stores](stores.md) · [QC / JSS](qc-jss.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
