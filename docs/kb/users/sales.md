# Sales guide

## Who this is for

| Login | Badge | Lands on | What it does |
|---|---|---|---|
| **Sales Admin** (role `sadmin`) | Sales Admin | **📊 S Dashboard** | Runs the sales team: leads, conversions, targets, reps, CSA tracking, projections |
| **Quotation Desk** (role `quote`) | Quotation Desk | **Quotation Desk** | Prices the SKUs the reps bring in and issues versioned quotations |
| **Sales Rep** (role `sales`) | Sales Rep | **Sales Rep Portal** | Works their own leads and customers: visits, SKUs, CSA requests, quotes, POs |

The **Super Admin** can open all three screens too (see [superadmin.md](superadmin.md)).

## How to sign in

Everyone uses the same **Sign in to Bloomflex** page.

- Sales Admin and Quotation Desk are staff accounts created by the Super Admin. On a first sign-in,
  or after a reset, you must **Choose a new password**.
- Sales reps are created in the sales user list (**🔐 Users & Access** on the S Dashboard, or by the
  Super Admin). The username is not case-sensitive; the password is.

---

## The sales flow, end to end

1. **Lead** — a company the rep is working on (allocated by the Sales Admin, imported, or added by the
   rep).
2. **Lead → Customer** — only the **Sales Admin / Super Admin** converts a lead. A rep can mark a lead
   *Converted*; that is a *request* until the admin converts it.
3. **SKU + CSA** — the rep adds the SKU with its dispatch details and presses **🧪 Send for CSA to QC**.
   QC writes the CSA (Customer Sample Analysis) report.
4. **Quotation** — the Quotation Desk prices the SKU in slabs and issues the quotation.
5. **Rep's quote** — the rep may **raise** the desk's price but **never go below it** (the "floor"),
   sends the quote, and marks it accepted.
6. **JSS** — QC creates the JSS (job specification) from the accepted CSA.
7. **PO** — the rep enters the customer's purchase order against the accepted quote and its JSS.
8. **Sale order** — the Superstar (operations) team sees the PO on **🧾 PO → SO** and pushes it onto the
   OAB as sale orders (see [operations-superstar.md](operations-superstar.md)).

---

## Part 1 — Sales Admin: the S Dashboard

**📊 S Dashboard** — *"Sales pipeline snapshot pulled live from SalesOS"*. Thirteen tabs:

| Tab | Use it to |
|---|---|
| 📊 **Overview** | KPIs: Leads, Hot 🔥 / Warm / Cold ❄️ / Converted ✅, POs received, Today's activity, Unallocated lines, costs; **Rep summary**; **Needs a nudge** (follow-ups due today or overdue) |
| 📋 **Daily Updates** | The activity log of every rep visit / update |
| 🧪 **CSA & Quote** | Track CSA reports, quotation-pending ageing and comment-writing delays; filter by CSA status |
| 💸 **Sales Costs** | Visit / meeting costs behind the Overview cost tiles; **⬇ Export** |
| 📦 **All POs** | Every PO the reps have entered |
| 🎯 **Targets** | Set each rep's targets |
| 📈 **Leads** | All leads; import, assign, change status, **convert to customers** |
| 👥 **Contacts** | Every contact across all leads; Edit / Delete; **⬇ Export Excel** |
| 🗂 **Category Allocation** | Assign each customer × category to a rep |
| 🔐 **Users & Access** | Create sales rep logins and choose their portal tabs |
| ⬇ **Export Data** | **📥 Download Excel Export** of the whole sales book, or single-sheet extracts |
| 🧹 **Manage** | Rename / merge / delete customers and groups; change a customer's categories |
| ⚙ **Dropdown Lists** | Edit the shared drop-down lists (lead statuses, categories, locations…) |

### 📈 Leads — convert leads to customers

**Waiting conversions.** When reps mark leads *Converted*, a yellow banner appears:
*"🔔 N leads marked Converted are waiting for you to convert them"*. Until you convert a lead here,
the rep still sees it as a lead.

- **Convert all N** — converts every waiting lead at once (you are asked to confirm). Each joins the
  **Customer Master** if it is not there yet and moves to the customer side in every rep's login.
- Or convert one at a time with **→ Customer** on its row.

**Other ways a lead's status changes:**

- Choosing **Converted** in a lead's **Status** dropdown converts it (after confirmation).
- Choosing any other status answers a rep's conversion request with a *no*.
- **↩ Lead** on a converted customer moves it back to a lead: its Customer Master rows are removed, so
  it disappears from sale-order creation. JSS specs and existing orders are not touched.

Tags you may see: **✓ Customer** (converted), **⏳ Requested by &lt;rep&gt;** (waiting for you),
**⚠ Not converted** (already in the Customer Master but the conversion was never recorded — press
**→ Customer** to record it).

Filters: search, **All categories**, **All reps** (including **— Unassigned —**), **All stages**
(including **⏳ Awaiting conversion**). **⬇ Export** downloads the visible rows.

#### ⬆ Import leads

1. Click **⬆ Import leads** and choose the Lead List Excel (the *TOOL FORMAT* sheet: one row per
   contact).
2. Rows of the same company become **one lead with all its contacts**. Companies already on the list
   are **not duplicated** — they only gain contacts they do not have.
3. Check the preview tiles — **New leads**, **New contacts**, **Already listed**, **Rows skipped**
   (rows with no company name are skipped and listed).
4. Click **Import N lead(s)**.

### 🎯 Targets

1. Pick a rep (only active reps are listed).
2. Choose the period (monthly / quarterly / half-yearly / annual).
3. Under **Category Targets** and the dispatch-form targets, pick a category or dispatch form, enter
   **Target ₹** and **+ Add**.

A sale counts toward **both** its category target and its dispatch-form target. Reps see their
progress on **🎯 My Targets**.

### 🗂 Category Allocation

Each row is one customer × category. Assigning a rep writes the owner **for that category only**, so
the other categories of a shared customer are left alone.

### 🔐 Users & Access — sales rep logins

1. Under **＋ Add a sales user** enter **Full name \***, **Username \***, **Password \***, Phone and
   **Status** (Active / Inactive / Left).
2. Tick the **Module allocation** — which portal tabs the rep gets: Follow-ups, Log Visit, Enter PO,
   My Targets, My Leads, My Customers, My Contacts, SKUs, Quotations, Send Quote, Quote Accepted.
3. Click **Add sales user**.

On the list: **reset** sets a new password; **Delete** removes the rep (their login stops working;
their leads stay, shown as unassigned).

### 🧹 Manage

- **✏ Change or delete a customer name** — **Rename / Merge** renames everywhere (leads, contacts,
  Customer Master, JSS, sale orders); renaming to an existing name merges. **Delete** removes the
  customer's sales records and Customer Master entries.
- **🏷 Edit or delete a group** — **Rename** or **Delete** (customers stay, but become ungrouped).
- **📂 Change the categories a customer deals in.**

Every rename / delete asks for confirmation first.

### 📈 Future Projections

What each month is expected to bring, set against the orders that actually arrive, so material can
be bought and the floor planned early. The Sales Admin and Super Admin **enter** projections; the
planning and purchase logins can only read them.

> The Sales Admin login has no menu button for this page. Open it by adding `/projections` to the
> end of the app's web address (the Super Admin has a **📈 Projections** tab).

**Add a projection** (**＋ Project a month**):

1. **This projection is from** — *The customer list (JSS)* or *A lead*.
2. For the customer list: narrow by **Group** and **Customer**, then pick the **JSS Number \***; the
   SKU fills in. For a lead: pick the **Lead** (or leave it) and type **Customer \*** and **SKU \***.
3. **Dispatch location** (blank = every location), **Month \***, **Quantity \*** (or **Tentative
   quantity \*** for a lead), **Marketing person \***, **Note**.
4. Click **＋ Add projection** (or **💾 Update projection**).

Rules: the JSS must exist and be **Active**; quantity must be more than zero; the month and the
marketing person are required. A lead's projection has no JSS yet, so it is **left out of the
material total** and counted as **unpriced** in order value.

The page then shows **Monthly projections** (open a month to see the clients and the film it will
take, with **Material this month needs** — *For what is still to come* or *For the whole month as
projected*), **Projected order value** (quantity × Price Master sale price) and **Projected against
actual**. Filter by group, customer, JSS or marketing person.

### Things the Sales Admin does *not* do

- **Sales History** uploads and the **Price Master** are on the Super Admin's Dashboard.
- The **Quotation Desk** screen can be opened by the Sales Admin (by adding `/quotes` to the web
  address), but day-to-day pricing belongs to the Quotation Desk login.

---

## Part 2 — Quotation Desk

**Quotation Desk** — *"Price slabs per SKU with GST, plate cost and fine print. Quotes are versioned
per customer."* Four tabs:

### 📥 Pending for Quotation

CSA reports pushed to the desk, with QC and PM comments. Rows highlighted **amber** were edited after
a quote — re-check them. A day counter shows how long each has been pending.

- **Make Quotation** — opens **🧾 New Quotation** for that customer and SKU.
- **Push plates→rep** — sends the plate information to the rep.
- **✓ Reviewed** — marks the row reviewed.

### 🧾 New Quotation

1. Pick the customer (**— Select customer —**). Their SKUs are listed.
2. Tick each SKU to quote and fill in **Item code**, **Anti-fog**, **MOQ**, **GST %** and the
   **price slabs** (quantity and price; **＋ slab** adds one, **✕** removes one) and plate details.
   The rep's **Target ₹** is shown for reference.
3. Optionally fill the **Costing notes** (RM snapshot, Ink cost, Wastage, Notes) and the **Fine
   print** (pre-filled with the standard proposal text — one point per line).
4. Click **✓ Issue quotation vN**.

Quotations are **versioned per customer**. Revising (**New ver** on a sent quote) issues a new
version and leaves the earlier one intact.

### 📤 Quotations Sent

Every issued quotation. **📄 View** opens it (with **🖨 Print** and **⬇ PDF**); **New ver** revises
it; **Freeze** marks the final version.

### 💬 Negotiations

One discussion thread per SKU between the desk and the rep. Opening a thread marks it read.

The desk's slab prices become the **floor** the rep cannot go below.

---

## Part 3 — Sales Rep Portal

The header reads *"Signed in as &lt;name&gt; — N leads and N customers allocated to you. A lead becomes a
customer when the Super Admin converts it."* You only see the tabs the Sales Admin allocated to you.

| Tab | Use it to |
|---|---|
| 🗓 **Follow-ups** | See who to contact today, quotes awaiting follow-up |
| 📋 **Log Visit** | Record a visit / update |
| 🧾 **Enter PO** | Enter a customer's purchase order |
| 🎯 **My Targets** | See your targets and progress |
| 📈 **My Leads** | Your leads; add a lead |
| 🏆 **My Customers** | Your converted customers |
| 📇 **My Contacts** | Your contacts |
| 📦 **SKUs** | Add SKUs and send them for CSA |
| 💬 **Quotations** | Set your price from the desk's quotation |
| 📤 **Send Quote** | Prepare, print and send the quotation |
| ✅ **Quote Accepted** | Accepted quotes (read-only) |

### 📋 Log a visit

1. Pick the lead / customer, the **Activity Type** and write **Outcome / Notes \***.
2. Optionally enter **Cost incurred (₹)**, **Next Ping Date** and **Next Ping Type**.
3. Click **✓ Save Update**. It appears under **Recent Updates** and on the admin's Daily Updates.

### 📦 Add a SKU and send it for CSA

1. Pick the lead or customer.
2. Enter **SKU Name \***, Structure, **Category \***, **Dispatch Form \***, *Sample received?*
3. Under **🚚 Dispatch details**: **Dispatch location \***, **Target price (₹) \***, **Tentative order
   quantity \*** and **Tentative dispatch date \***.
4. Click **✓ Add SKU**, then **🧪 Send for CSA to QC**. Sending again replaces the requisition.

The **My SKUs — workflow** list shows each SKU's stage, set by QC and the quote desk. Stages marked
**\*** must be done before a PO can be entered. Select a SKU's radio button to correct it or send it
for CSA.

### 💬 Quotations — set your price

1. Select a SKU's radio button in **Quotations received**.
2. The desk's price per MOQ is filled in. Use **▲** to raise a slab (▼ brings it back down, **never
   below the quote desk's price**). Typing a lower price snaps back to the floor.
3. Use **💬 Discuss with the quote desk** if you need a different price.

### 📤 Send Quote and ✅ Quote Accepted

- **Send Quote**: tick the SKUs (*"Tick at least one SKU."*), preview, **🖨 Print** and **📤 Sent
  Quote**. Sent history is read-only — to change an amount, edit it on Quotations and send again.
- **Quote Accepted** is read-only: QC creates the JSS from these and the PO is entered against them.
  **＋ Add a quotation for a customer already past the CSA** records agreed slabs directly
  (**✓ Record as accepted**).

### 🧾 Enter a PO

1. Pick the **Customer \*** — **customers only**; leads cannot place POs.
2. **Dispatch location \***, **PO Number \***, **PO Date \***.
3. Under **SKUs on this PO**, add lines. Only SKUs with an **accepted quotation for which QC has
   created the JSS** are offered; the price comes from the accepted quotation for that quantity.
4. Click **✓ Save PO**. It appears in **My POs** and on the Superstar's **PO → SO** list.

---

## Common questions

**A rep says a customer still shows as a lead.**
The rep marked it *Converted* but no admin has converted it yet. Use **Convert all** or
**→ Customer** on the Leads tab.

**The rep can't pick a SKU on Enter PO.**
The SKU needs an accepted quotation **and** a JSS created by QC. Check the SKU's workflow stage.

**The ▼ button is greyed out.**
The price is already at the quote desk's floor. Reps can only go up.

**A rep can't see a tab.**
It is not ticked in their **Module allocation** (S Dashboard → 🔐 Users & Access).

**A rep's password doesn't work.**
Passwords are case-sensitive. Use **reset** on the sales user list.

**A projection won't save: "only an Active JSS can be projected".**
The JSS is inactive or redundant. Use an active JSS, or project against a lead.

## Related guides

- [Getting started](getting-started.md) · [Super Admin](superadmin.md)
- [Operations / Superstar](operations-superstar.md) — PO → SO and the OAB
- [QC / JSS](qc-jss.md) — CSA reports and JSS creation
- [Purchase](purchase.md) · [HR](hr.md) · [Planning](planning.md) · [Stores](stores.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
