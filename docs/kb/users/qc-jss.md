# QC and JSS logins: guide

This guide covers two logins that look after the **JSS** (the Job Specification
Sheet: the master "recipe" for every job the plant makes):

| Login | Badge in the header | Lands on | What it is for |
|---|---|---|---|
| QC | **QC** | `/qc` (QC workspace) | Writes CSA reports for samples, makes new JSS specs, sets each spec's route, machines and department-wise BOM, and handles certificates and CAPA |
| JSS | **JSS** | `/jss` (JSS Editor) | Edits the existing JSS specs and nothing else. It is mainly used for the one-time job of rebuilding the older specs on the Item Master |

Both logins also get an **⚙ Operations** link in their header bar. See
[The Operations workspace](#the-operations-workspace-v6) below.

---

## Who this is for

- **QC staff.** You receive samples from sales reps, write the CSA (sample
  analysis) report, turn accepted CSAs into JSS specs, and set up how each job runs
  (its route, machines and BOM).
- **JSS editors.** You correct and complete specs that already exist, working
  through the list one spec at a time.

## Signing in and where you land

1. Sign in on the normal sign-in screen with the user name and password the Super
   Admin gave you. On your first sign-in you must choose a new password. See
   [getting-started.md](getting-started.md).
2. The **QC** login opens on **QC — JSS Spec Entry** (the **➕ Add JSS Spec** tab).
3. The **JSS** login opens on **📋 JSS Editor**. It cannot open any other screen
   except the Operations workspace.

---

## Part 1: QC login

The QC workspace has five tabs across the top:

| Tab | What it is for |
|---|---|
| **➕ Add JSS Spec** | Create a new JSS spec, and see, filter and export every spec |
| **🗺 Route and BOM** | For each spec: the dispatch form, the route, eligible machines (speed, setup and changeover) and the department-wise BOM |
| **📄 Certificates (COA / Food Grade)** | Make COA and Food Grade certificates against invoiced lines |
| **🛠 CAPA** | Complaint register with corrective and preventive actions |
| **🧪 CSA Reports** | Samples waiting for analysis, writing CSA reports, and the CSA history |

### The "samples waiting" banner

When sales reps have samples waiting for a CSA report, an orange banner shows at
the top of **every** QC tab. It reads:
**🧪 N samples received and sent — waiting for a CSA report**.

- The banner shows one chip per requester, with how many samples they are waiting
  on and how old the oldest one is.
- Click **Open CSA Reports** to go straight to the CSA tab.
- The **🧪 CSA Reports** tab label also shows a red count of pending samples.

---

### Tab: 🧪 CSA Reports

A CSA report records the analysis of a customer's sample: its film structure,
specifications and QC remarks. The plant then comments on it, and the quotation
desk prices from it.

#### Samples pending analysis

This table lists the samples reps have sent. It shows:

- the customer or lead
- the job name, dispatch and dispatch location
- the tentative quantity and sample date
- how many days the sample has been waiting

Tags on each sample show **Sample received** and **Sample sent**, as the rep marked
them.

**To write a CSA report for a sample:**

1. Click **Add CSA Report** on the sample's row. The form opens with what the rep
   already sent: the dispatch form, the requisition and the pouch, sleeve, roll or
   label measurements.
2. Check the **📨 From the sales rep — correct anything here** block (Dispatch
   form, Dispatch location, Tentative quantity, Tentative dispatch date). You may
   correct these.
3. Under **Structure**, pick each layer's **Substrate**, **Speciality** and micron
   for the Primary, Secondary and Third layers. These lists come from the **Item
   Master**, the same list the JSS is built from.
4. Fill in the **Specifications** sheet. See
   [The Specifications sheet](#the-specifications-sheet) below.
5. Add **QC remarks**, and if you need it, a **Comment requested from the plant**.
6. Click **✓ Save CSA report**. The message reads "CSA report saved and sent to the
   plant." The sample is marked as having its CSA, and the report goes to the plant
   (Plant Manager login) for comments.

**A CSA for a walk-in sample (no rep request):** click **＋ Direct CSA report**.

1. Choose **A customer** or **A lead**.
2. Pick the **Customer** or **Lead**.
3. Enter the **Job name** and choose the **Responsible person**. Both are required,
   as is the customer or lead.
4. Fill in the rest of the form as above, then save.

#### CSA history

The **CSA history** table lists every report, newest first. You can search it and
filter it by group, customer and status.

- **View** opens the report read-only.
- **→ JSS** converts the report into a new JSS spec. The **➕ Add JSS Spec** form
  opens with every field filled in, and you can still edit all of them.
- **Edit a report:** pick its radio button in the **Edit** column. The report opens
  in the form above, filled in.

**Editing a report the plant has already seen:**

1. Make your changes, then click **✓ Save CSA report**.
2. If nothing actually changed, you see "Nothing changed — the report is as it
   was." and nothing is saved.
3. If something changed, a **✎ Re-approve — what did you change?** box appears.
   Type **Your comments for the plant** (required), then click **✓ Save and send
   to the plant**.
4. The plant's earlier comments are cleared, and the report goes back into the
   plant's queue as *Pending Plant*.
5. If the quotation desk had already quoted this report, it is flagged for them to
   re-check.

---

### Tab: ➕ Add JSS Spec

#### CSAs awaiting a JSS

The **📋 CSAs awaiting a JSS** panel at the top lists accepted CSAs that still have
no JSS. A CSA appears here when:

- the sales rep marked the quotation accepted, **and**
- the Super Admin has converted that lead into a customer.

Click **Hide** or **Show** to collapse the panel.

**To make a JSS from a waiting CSA:**

1. Pick the radio button on the CSA's row. The **Add New Spec** form fills in and
   shows a **from CSA** tag. A green note tells you what still needs choosing, for
   example a layer material the Item Master does not carry.
2. Check the fields, then click **Add Spec**.
3. The new JSS number is written back onto the rep's SKU, so the rep's PO can carry
   it.
4. If the spec saved but the link onto the SKU did not, a yellow message appears.
   Click **↻ Retry linking … to the SKU**. Do **not** make the spec again. If you
   pick that CSA again, the app links the existing JSS instead of giving it a new
   number.

#### Add New Spec form

Every field is chosen from a list that the business maintains. **The Job Name is
the only field you type.** The fields are:

| Field | Notes |
|---|---|
| **Spec Code** | Shown read-only. It is the next free number in the **A** series (for example A1405), given out when you save |
| **Group**, **Customer** *, **Sub Brand** | From the Customer Master. Sub Brand narrows to the picked customer |
| **Job Name** * | Free text: "what this job is called" |
| **Dispatch Form** * | Pouch, Roll, Label and so on, from the Super Admin's dispatch types |
| **Job Type** * | From the Super Admin's job-type list (Dashboard → Drop-down selections) |
| **Status** | Active, Sample, Inactive or Redundant |
| **STRUCTURE**: **Primary / Secondary / Third Material**, **Speciality**, **Micron** | From the Item Master. Only the **Primary** layer shows, unless the Job Type is a laminate job (a name containing "LAMI", or Ice Cream Cone). Then all three layers show |
| **Primary / Secondary / Third Film Width (mm)** | Widths the Item Master stocks for each layer's film. **Not mandatory** on any layer. A yellow note warns if a width is stocked for some layers but not all |
| **DISPATCH SPECS** | The sizes the job is dispatched in. The boxes depend on the **Dispatch Form** picked above (until one is picked, the section asks for it), and a tag shows the type: |
| · **Type 1** — Pouch, Bulk Bag, Shrink Sleeve, Others | **SKU Width (mm)**, **SKU Height (mm)**, **Gusset (A + B)** (for a single gusset, leave B blank) and **Qty per Bag (packing)** (pieces per bag; it drives the automatic packing list) |
| · **Type 2** — Label | **SKU Height with Bleed (mm)** and **SKU Width with Bleed (mm)** |
| · **Type 3** — Roll | **Film Width (mm)** — the roll's width as dispatched. It starts at the Primary Film Width and can be changed |
| | A size left blank is taken from the Specifications sheet where it has one. **Ups** and **GSM** are no longer typed on the form: both come from the Specifications sheet (the total GSM is shown there) |
| **Specifications** | The shared specifications sheet (see below) |
| **QC remarks** | Free text |
| **Pouch Weight (g)** | Type it in, or click **↺** to calculate it from Height, Width, Gusset and GSM. If you leave it blank, the calculated figure is saved |
| **Artwork** | **🖼 Browse artwork…** attaches an image. It is saved with the spec |

**To save:** click **Add Spec**.

- If anything required is missing, the message names it, for example "Still to
  choose: Customer, Job Type."
- On success you see "Spec A… saved successfully." The form clears, but keeps the
  group and customer so you can enter the next spec quickly.

**Rules the app enforces:**

- The spec number is taken from the latest saved list at the moment you save. Two
  QC users saving at the same time can never get the same number.
- If the sales SKU already carries a JSS, no new spec is made.
- A film width wider than the chosen printing machine can take blocks the save.
  See the next section.

#### All Specs list

The **All Specs** list is newest first. You can:

- search by spec, customer, job or material
- filter by **All Groups**, **All Customers**, **All Statuses** or **JSS number…**

**What QC can change from this list:**

- **Status:** change the Status drop-down on a row. It saves at once. QC changes
  **only** the status from this list. To correct any other field, use the JSS
  Editor (JSS login or Super Admin).
- **Artwork:** pick the 🖼 radio button on a row. Then use **🖼 Browse artwork…**
  or **🖼 Replace artwork…**. A 🖼 mark after the spec code means it has artwork.
- **Report:** **View** opens the JSS report, which includes the specifications, QC
  remarks and any plant comments from the CSA.
- **Export JSS Excel** downloads the whole JSS master.

---

### The Specifications sheet

The same sheet appears on the CSA report, the QC Add Spec form and the JSS Editor.
It has these sections:

- **GSM** (ink, adhesive and total)
- **Printing** (Coating, Printing direction for despatch, the printing machine, Sleeve repeat)
- lamination machines, with a **Roller on … (mm)** size and a **QC comment**
- a block that depends on the dispatch form: **Pouch**, **Sleeve**, **Label** or
  **Roll — specifications** (seal, gusset, flap, open sizes, core, per reel and so on)
- **Packing material / packing specifications**

Rules:

- **Film width limit.** If the film width is more than the maximum the Super Admin
  set for the chosen printing machine, a red message appears and the save is
  refused. It names the machine, its maximum width and how many tracks fit.
- **Empty machine lists.** If there are no printing or lamination machines, the
  sheet says so. The Super Admin adds them under Drop-down selections → Machines.

---

### Tab: 🗺 Route and BOM

This tab sets up how a spec runs on the floor. The planning and stores logins use
what you save here.

1. In the **JSS List**, click **Open** on a spec.
2. Under **Dispatch Type & Route**, the dispatch form is read from the spec. If the
   spec has none, set it on the spec first. Then choose one of the **routes**
   configured for that dispatch form.
3. **Setup time.** Enter the job's fallback setup time and click **Save setup
   time**. It is used when a machine has no setup time of its own.
4. **Eligible Machines · Speed · Changeover.** Each route stage is listed in order,
   for example "1. Printing" and "2. Lamination 1". For each stage:
   - tick **Use** on the machines that can run it
   - set the Speed unit, Ideal speed, Job speed / min, Setup time (min) and
     Changeover (min)
   - click **Save machines**

   Use **All stages** or a stage filter to narrow the list.
5. **Department-wise BOM** opens only after machines are saved.
   1. Set the **Base quantity** and **Base UOM** (the base UOM is filled in
      automatically from the dispatch form).
   2. For each stage, click **＋ Add item**.
   3. Pick **Material Type**, **Sub-Group** and **Specialty**, then the **Item**
      (type to search) or its **Item Code**, and enter **Qty / base**. Microns
      and UOM are filled in automatically.
   4. Click **Save BOM**.

   The requirement for an order works out as (SO qty ÷ base) × qty per base.

**Rules:**

- **Each stage of the route is set up on its own.** A route that laminates twice
  (Lamination 1 and Lamination 2) gets its own machines and BOM lines for each
  pass.
- **An unfinished BOM line blocks the whole save.** The message starts "Nothing was
  saved." and names each line that needs fixing:
  - a typed item that is not in the master
  - a line with no item chosen
  - a line with no quantity per base

  The app never quietly drops a line.
- **Items come from the Item Master.** An item shows under a stage only if it is
  tagged to that stage's department (Master Data → Items).
- **Specialty choices** come from the specialties recorded on Item Master items.
  They appear automatically when an item carries one.
- **Downloading a sale order's BOM.** Under the panel, QC can also download a sale
  order's department-wise BOM as Excel or PDF.

---

### Tab: 📄 Certificates (COA / Food Grade)

This tab lists invoiced lines (Invoice, Date, Customer, Spec).

1. Click **COA** or **Food Grade** on a line.
2. Fill in **Attributes (Standard vs Observation)**. Use **+ Add attribute** to add
   a row, or **✕** to remove one.
3. Click **🖨 Preview / Download**, then **🖨 Print** or **⬇ PDF**.

### Tab: 🛠 CAPA

This is the register of customer complaints and the corrective and preventive
actions taken.

- **+ New CAPA** raises a new entry.
- Each row has **Edit**, **Copy**, **PDF** and **Delete**.
- The PDF view offers **🖨 Print** and **⬇ PDF**.

Only QC and the Super Admin can write to the CAPA register.

---

## Part 2: JSS login (📋 JSS Editor)

The JSS Editor is the same editor the Super Admin has on the Dashboard. It edits
specs with the **same fields QC uses to create a spec**.

### The screen

- A toolbar with:
  - **Search spec / customer / job…**
  - a status filter: **All Status**, **Active Only**, **Sample Only**, **Inactive
    Only**, **Redundant Only**, or **Not yet built from the Item Master**
  - **💾 Save All Changes**, **⬇ Export Excel** and **⬆ Import Excel**
- A progress bar: **N of M specs have their structure from the Item Master**. Click
  **Show the N still to do** to filter to the specs not yet rebuilt.
- A read-only table of every spec. The table has an **Edit** radio button and a
  **Del** button on each row.

### Editing a spec

1. Pick the spec's radio button in the **Edit** column. The **✏ Editing …** form
   opens above the table.
2. The form has the **Spec No. \*** box, the same fields as QC's Add New Spec form
   (Group, Customer, Sub Brand, Job Name, Dispatch Form, Job Type, Status,
   Structure layers from the Item Master, Film Width, and so on), the
   **Specifications** sheet and **Pouch Weight (g)** with its **↺** button.
3. Click **💾 Save spec** to save and stay on the spec. Click **💾 Save & next** to
   save and open the next spec in the filtered list. Use this with the "Not yet
   built from the Item Master" filter to work through the backlog. Click
   **Cancel** to close the form.
4. When the save succeeds, the message reports how many order rows were updated,
   for example "· 3 order rows synced". The spec's identity (dispatch form,
   material and so on) is copied onto the open orders on that spec automatically.
   The JSS login itself never opens the order book.

**Rules the editor enforces:**

| Rule | Message |
|---|---|
| A row must be picked first | "Pick a spec with its radio first." |
| Spec number is required | "A Spec No. is required." |
| Job Name is required | "A Job Name is required." |
| Dispatch Form is required | "A Dispatch Form is required." |
| An existing material cannot be blanked | "Material cannot be cleared — pick the film this spec runs on." (An old spec that never had a material can still be saved without one.) |
| Film width over the printing machine's maximum | Save refused, naming the machine |
| Re-using a spec number held by another row | Asks you to confirm "Spec … is already on another row" before keeping it |
| The spec saved but the open orders could not be updated | A yellow ⚠ message: the spec **is** saved, but the orders were not updated |

- **Dispatch Form choices.** The JSS Editor offers the built-in forms (Pouch, Roll,
  Bulk Bags, Label, Sleeve, Punch, Lids, Roll Form) plus any the Super Admin added.
- **Del** permanently deletes a spec after a confirmation. Sale orders and FG
  history that use the spec stay, but the spec itself cannot be brought back.
- **⬆ Import Excel** reads a sheet with the same columns as the export. A **Spec
  No.** column is required. Specs that already exist are updated by Spec No., and
  new ones are added. Then review the changes and click **💾 Save All Changes**.

### The duplicate-spec banner

If one spec number is on more than one row, a yellow banner appears. It reads:
**"N spec number(s) is/are on more than one row."**

For each duplicate the banner lists:

- the code
- how many rows hold it
- which fields the rows disagree on, for example Dispatch Form (Label / Shrink
  Sleeve)
- which row is **in force**

The whole app reads **one** row for each code: the Active, most recent one. In the
table, the duplicate rows show a **dup** tag. **Fix:** delete the stale row with
**Del**, so the two stop disagreeing.

### Artwork

The JSS Editor page has no artwork control. Artwork is attached from QC's **➕ Add
JSS Spec** tab: on the new-spec form, or with the 🖼 radio button in the All Specs
list.

---

## The Operations workspace (V6)

Both logins have an **⚙ Operations** link in the header. It opens the BloomFlex V6
workspace, which shows only the pages your login is allowed to see:

| Page | QC | JSS |
|---|---|---|
| Operations Dashboard, JSS Master, Sales Orders, Production Orders, Reports | yes | yes |
| Material Readiness, Quality Control | yes | no |
| Master Reviews, Routes & Operations | yes | yes |

- **JSS Master.** QC, JSS and PLAN can prepare and edit the JSS tabs and **Submit for
  approval**; the Super Admin (or whoever holds that tab's approval permission) approves.
  - **＋ New JSS** (top of the register; QC, JSS and Super Admin) opens the same form as
    **Add New Spec** right on the page. **＋ Add JSS** gives it the next number and opens it,
    with all four tabs pending.
  - **✎ Edit JSS** (QC, JSS and Super Admin) opens the selected JSS's specification for editing
    inside its Specifications tab. **💾 Save changes** saves it; **Cancel** leaves it as it was.
    Editing **approved** specifications sends the Specifications tab back for approval, and new
    sales orders for that JSS wait until it is approved again — the form says so before you save.
    Open orders on the JSS pick up a changed customer, job name, dispatch form or job type.
  Whoever submitted a tab cannot approve it themselves. Approval opens three checkpoints, shown
  as tiles above the tab:
  - **Gate 1 · Specifications + Route** permits sales orders.
  - **Material check · BOM** (Specifications + Route + BOM) permits the material check and
    allocation on Material Readiness.
  - **Gate 2 · BOM + Machine Data Sheet** (all four tabs) permits planning and production release.
  - **Route (Tab 2).** Each step of the route carries a **route option** from the client's list —
    1A BLOWN - A, 2A PRINT-CI - SOMA, 3A LAMI - SOLVENT … 10D PACK - LAB/SLV-BOX. The code shows
    beside the step (for example 2A → 3A → 6G) and in the **Route option** column. A step with no
    prerequisite that is not the first reads **"None — starts alongside the others"**: it runs at
    the same time as the other steps (for example Blown alongside Printing).
  - **BOM (Tab 3).** Below the BOM lines, **Specifications (Part A), for reference** shows the
    job's specification — substrates, material, speciality, micron, film width and GSM — so the BOM
    can be entered without opening another screen. Nothing is filled into the BOM from it; every
    BOM line is entered by hand.
    The item each operation takes from the operation before it (for example A31048/3A under
    operation 5A) and the item it makes are shown by the system from the route, here and under each
    department in **Route and BOM**. They are not typed, saved or approved as BOM lines.
  - **Machine Data Sheet (Tab 4)** is each machine's setting sheet for the job — film and roll
    width, print repeat, tensions, solvent ratios, temperatures and, for printing, ink / anilox /
    viscosity per station. It is printed on the production order's job card. It does not hold
    setup time or speed (those stay in the JSS editor). Tab 4 can only be approved once the
    Super Admin has approved that machine's template (Routes & Operations → Machine document
    templates); until then the values can still be entered and saved.
- **Quality Control** (QC only). Decide on QC holds (**Inspect / decide**) and
  **Complete → stock**. The accepted quantity can be up to the operator's **good + QC hold**
  quantity: output the operator was unsure of and put on QC hold is QC's to accept or reject.
- **Master Reviews.** Post-production reconfirmation of the master data (**QC
  reconfirm**).
- **Alternate material** (Production Orders → a production order → Overview). A request to use a
  different item on one production order needs **Approve as QC** and the Production Manager's
  approval, by two different people; QC can also **Reject** it with a reason. See
  [planning.md](planning.md).
- **Routes & Operations.** Shows each route's steps. Only the **Super Admin** picks a step's route
  option (a step offers only the options of its own department; switched-off options are hidden)
  and maintains the **Route options** tab — see [superadmin.md](superadmin.md).

---

## Who can edit what

| Data | QC | JSS | Others |
|---|---|---|---|
| JSS specs: create (Add Spec) | yes | no | Super Admin |
| JSS specs: edit every field (JSS Editor) | status only from the All Specs list | yes | Super Admin |
| Artwork | yes | yes (where the screen offers it) | Super Admin |
| Route, machines and setup time (Route and BOM) | yes | no | Super Admin |
| Department-wise BOM | yes | no | Super Admin |
| CSA reports | yes (write) | no | The plant (PM) comments; sales and the quotation desk read them |
| CAPA register | yes | no | Super Admin |

The server checks these permissions on every save. A screen you can see is not
proof that you can save on it.

---

## Common questions

**The material, speciality or micron drop-downs are empty.**
They come from the Item Master. If you see "No FILM or PAPER items in the Item
Master yet", or "— no micron in the Item Master —", the Super Admin or Purchase
Admin has to add the item, or its micron or specialty, first. QC cannot type a
material in.

**I can only see one material layer.**
The Job Type is not a laminate job. Pick a laminate Job Type to show the Secondary
and Third layers.

**Add Spec says "Still to choose: …".**
Every field named in the message is required: Customer, Job Name, Dispatch Form,
Job Type and Primary Material.

**A CSA I accepted is not in "CSAs awaiting a JSS".**
The list shows only CSAs that meet all three of these:

- the quotation is marked accepted by the rep
- the lead has been converted into a customer by the Super Admin
- no JSS is linked yet

A CSA for a lead can be filled in with **→ JSS**, but it needs a customer before
the spec can be saved.

**The BOM section says "Select and SAVE the eligible machines above first".**
The BOM opens only after the route is set and its machines are saved.

**The BOM item list for a department is empty.**
No Item Master items are tagged to that department. Tag them in Master Data →
Items.

**"Nothing was saved." when saving a BOM.**
At least one line is unfinished: a typed name that is not an item, no item chosen,
or no quantity. Fix the lines named in the message, or remove them with **✕**.

**The same JSS number reads differently on two screens.**
It is a duplicate spec number. Use the duplicate-spec banner in the JSS Editor and
delete the stale row.

**Why can't QC change a spec's material from the list?**
From the list, QC changes only the Status. Other corrections go through the JSS
Editor, which the JSS login and the Super Admin have.

---

## Related guides

- [Getting started](getting-started.md): signing in, passwords, roles
- [Super Admin](superadmin.md): Item Master, drop-down lists, machines, routes, the JSS Editor on the Dashboard
- [Sales](sales.md): reps' samples, CSA requests, quotations
- [Planning](planning.md): how routes, machines and BOMs are used to plan
- [Stores](stores.md): issuing material against the BOM
- [Operations / Superstar](operations-superstar.md)
- [Purchase](purchase.md) · [FG, Account & Dispatch](fg-account-dispatch.md) · [HR](hr.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
