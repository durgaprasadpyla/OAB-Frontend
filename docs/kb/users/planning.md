# Production planning, plant and MIS

## Who this is for

This guide covers every login that plans or runs production:

| Login (role label) | Main job | Lands on |
|---|---|---|
| **Planning** (PLAN) | Decides whether each open sale order is ready to plan, checks its material and allocates rolls | `/plan`: **Planning — Ready to Plan** |
| **PPC** | Plans sale orders onto machines and shifts | `/ppc`: **PPC — Production Planning Dashboard** |
| **Production** (Plant Manager, "PM") | Runs the plant. Has the PPC dashboard, Today's Plan, printing progress, material and purchase orders | `/pm`: **Production — Printing Progress** |
| **MIS** | Records actual metres, wastage and times, and follows each order's status | `/mis`: **MIS — Production Status** |
| **Planner** | Machine planning on the weekly planner and daily board | `/planner`: **Weekly Planner** |
| **Plant** | Production floor: floor status, stage and recording production | `/plant`: **Production Floor** |

The Super Admin can open all of these screens too. Sign-in, passwords and general screen conventions are in [getting-started.md](getting-started.md).

---

## How planning works, in one picture

1. **QC** gives each spec a **route** (the departments the job passes through, in order) and a **BOM** (bill of materials). See [qc-jss.md](qc-jss.md).
2. **PLAN** approves the order's BOM, checks and allocates its material, and marks the order **Ready to Plan**. Ready can mean the whole order or only part of it (in metres).
3. **PPC / Planner / PM** place the ready quantity on machines, by date and shift, **one route stage at a time**.
4. **MIS / Plant / PM** record what was actually produced, the wastage and the times. Good output moves on to the next stage automatically.
5. Reports compare planned with actual, wastage, machine utilisation and delayed starts.

### Route stages (including double lamination)

- Every department on a route is a **stage**, numbered in order (1. Printing, 2. Lamination, 3. Slitting …).
- A department can appear **twice** on one route, for example *Lamination 1* and *Lamination 2* for a double-laminated job. These are **two separate stages**, each with its own number, its own machines, its own BOM lines and its own planned and actual figures. Planning Lamination 1 does not plan Lamination 2.
- In planning drop-downs a stage is shown with its number, for example `2. Lamination (rem 12000)`. "rem" is the quantity still to plan at that stage.
- An order stays in the **Ready to Plan** pool until **every stage on its route** is planned in full.

### Shifts

| Shift | Meaning |
|---|---|
| **Shift A** | Day |
| **Shift B** | Night |
| **Shift C** | Overnight. Only shown on a machine whose Machine Calendar has a Shift C window that day |

A shift with no operating window on a machine that day shows as **Unavailable**, and nothing can be scheduled into it.

### Delays and plan changes

- A **delayed start** is a job whose actual start time was later than its planned start. Delayed starts are listed on the PPC dashboard, the MIS screen and Reports, with **Late by**.
- A job edited after the plan was first saved is a **plan change**. It is highlighted (⚠ changed) so the floor knows the plan moved.

### Inks "mixed on the spot"

If an ink on the BOM has **no stock at all** in the stores, the app treats it as mixed on the spot. The line is tagged **mixed on the spot** and it does **not** count as a shortage, so it never holds up the order's coverage or readiness. An ink that the stores *do* hold counts like any other material.

---

## PLAN login: Ready to Plan (`/plan`)

Top bar links: **✅ Ready to Plan** · **📈 Reports** · **⚙ Operations**.

### What the screen shows

- **Tiles**: Open sale orders · Ready to Plan · Not ready (with reason) · Unmarked.
- **Sale orders** table: every open order from both OAB sheets, with SKU, customer, dispatch location, PO Qty, Dispatched, Balance, substrate, **Film W** (highlighted, because you judge plannability on it), thickness, GSM, pouch size, **Total Kg**, **Total Mt**, **BOM**, **Material** and **Readiness**.
- Use **Search SO / customer / spec / SKU…** and **All specs** to narrow the list.

### Pick an order

Click the radio button (or anywhere on the row) to select an order. The selected row turns yellow, and two things happen:
- the **Material for \<SO\>** panel opens **above** the table
- the action bar above the table becomes active, showing **Selected: \<SO\>**, its spec, artwork and current status

### Approve the BOM

The **BOM** column shows whether the order's BOM is approved.
- **Approve** in that column, or **✓ Approve BOM** in the material panel (you can add a note), approves it.
- If no BOM is saved for the spec, there is nothing to approve. QC must add it under **Route and BOM**.
- BOMs can be approved by **PLAN, PPC, PM, QC and Super Admin**. Only the Super Admin can withdraw an approval.

### Check and allocate material (coverage %)

The material panel lists the order's **own BOM**, grouped by department. Each line is scaled to the order quantity, and the panel states the factor: *"The BOM for X is written for N; this order is for M — so every line below is the recipe × F."*

For each line you see **Needs**, **Allocated**, **Issued**, **Still to assign** and **In stores**.

To allocate a roll:
1. In **Assign a roll**, pick a roll. Rolls are listed **oldest first** (FIFO), so take the one marked ①.
2. The quantity box fills with what the roll has free. Change it if you only need part of the roll.
3. Click **Assign**.

Rules:
- A roll you assign is **held** for this order. It is no longer offered to any other order, and Stores cannot issue it elsewhere.
- Allocated and issued material are counted together. Once they cover the BOM quantity the line shows **✓ BOM covered** and takes no more.
- **✕ Release** removes a hold.
- To use something the BOM does not name (a substitution), tick **assign something the BOM does not name** and use **Assign anyway**.
- Allocations can be made by **PLAN, Planner, PPC, Stores and Super Admin**.

**Coverage %** (Material column and panel header) is how much of the order the allocated and issued material covers. It is worked out from the **weakest BOM line**, with each line capped at 100 %. Possible statuses: **Ready** (100 %), **Partial**, **Blocked** (0 %), **No BOM**. Inks mixed on the spot are left out.

**Mat Report**: **⬇ Mat Report (Excel)** or **⬇ PDF** downloads the material allocated to the job. For each BOM line it shows needed / allocated / issued / still open / cover %, and below that every roll held for or issued to the order. **↻ Refresh** re-reads the stores position.

### Mark Ready to Plan

With an order selected, use the action bar:

| Button | What it does |
|---|---|
| **✓ Ready to Plan — Full** | The entire order is ready. Status becomes **Entire SO**. |
| **◐ Ready to Plan — Partial** | Opens **Metres ready for \<SO\>**. Enter the metres that are ready and click **Save**. Status becomes **Partial · N m**. |
| **Clear Ready** | Takes the order out of the planning pool. |
| **✕ Not Ready…** | Choose why (**Plates / Material / Others**), enter the **tentative ready date**, and for *Others* describe what is stopping planning. Then click **Save**. |
| **📦 Material ↑** | Scrolls back up to the material panel. |

Validations:
- Partial metres must be **greater than 0** and **cannot exceed the metres the order runs to** (Total Mt). The limit is in metres, not pieces.
- Not Ready needs a reason **and** a date. *Others* also needs a description.
- **Full / Partial are locked while the BOM is not approved.** Hover over the button to see *"BOM not approved — approve the BOM first"*. A Super Admin may override after confirming.
- Ready to Plan can be set by **Plant, PM, PLAN and Super Admin** (Plant and PM do it from the Production screen).

### Below the table

- **Download plans**: **⬇ Daily Plan (xlsx)**, **⬇ Daily Plan with Artwork (PDF)** (the day's plan plus the artwork of every spec on it), **⬇ Weekly Plan (xlsx)**, and department-wise **⬇ Day by Department** / **⬇ Week by Department** in Excel or PDF.
- **Wastage by Sale Order & Department** for the last 7 days.
- **⚠ Plan changes this week**: jobs edited after the PPC saved the plan.

---

## PPC login (`/ppc`)

Top bar links: **📊 Dashboard** · **🧭 Overview** · **🗓 Weekly** · **📋 Today's Plan** · **📈 Reports** · **⚙ Operations**.

The PPC page is one workspace with these tabs:

| Tab | Use it for |
|---|---|
| **📊 Dashboard** | At-a-glance planned vs actual and wastage |
| **🕐 Machine Availability** | Hours per machine per day |
| **📅 Machine Calendar** | Real shift windows per machine and date |
| **⚙ 3-Day Planner** | Automatic draft plan, then review and publish |
| **🗓 Weekly Plan** | Assign orders to machines by date (form-based) |
| **📋 Daily Planning** | The drag-and-drop daily machine board |
| **🏭 Machine-wise Planning** | The week's jobs per machine |

### Dashboard

- Pick a period (**From** / to, or **Today**, **7 days**, **30 days**) and click **↻ Refresh**.
- **Tiles**: Ready to Plan · Planned qty · Actual qty · Wastage · Over-booked days · Delayed starts · Plan changes.
- **Planning workspace** buttons: **🗓 Weekly Planner**, **📋 Daily Machine Board**, **📈 Reports**.
- Tables: **Planned vs Actual + Wastage (by department)**, **⏰ Delayed Starts**, **⚠ Plan changes**, **Machine Load** (used vs capacity minutes per machine per day, with over-booked days flagged).
- Department-wise SO BOM downloads are also on this tab.

### Machine Availability

Hours each machine runs on each day of the week. The **Default (Super Admin)** column is the machine's standard hours. Type a figure in a day's cell to override it for that date, or leave it blank to use the default. Use **← Prev week** / **Next week →** to move between weeks.

### Machine Calendar

Seven days of each machine's operating windows, for example `A 06:00–14:00 · B 14:00–18:00`, or **OFF**.

1. Click a cell to edit that machine's day.
2. Add, change or remove windows with **＋ Add window** and **✕**. A Shift C window may cross midnight.
3. Optionally choose a **Reason for this date**: Maintenance, Breakdown, Holiday, Extra shift or Other.
4. Click **Save for this date**, or **Save as weekly \<day\> pattern** to repeat it every week on that weekday. **Use weekly pattern** removes a date override.

Cell markings:
- **✎** marks a date override.
- **default** means nobody has set a calendar for that machine yet, so its standard hours apply.

**Scheduling guarantee:** a window change that would put a **started** job outside the windows is refused. Planned jobs that no longer fit are listed for you to reschedule. Regenerate unpublished drafts after changing availability.

Machine Calendar, Machine Availability, planning and the 3-Day Planner can be changed by **Planner, PPC, PM and Super Admin**.

### 3-Day Planner (automatic draft)

1. Choose the **Start date**, a **Department** (or all), and a **Priority**: **FIFO (PO date)** or **Earliest due**.
2. Click **⚙ Auto-generate draft**. The app places every ready order's route stages into the machines' calendar windows for Today, Tomorrow and the day after. A later stage never starts before the previous stage, and nothing is placed over an existing job.
3. Review the result. **Not placed in these 3 days** lists stages that did not fit, with the reason. Draft jobs also appear on the Daily Planning board marked **Draft**.
4. Click **✓ Publish draft**. Publishing checks every draft again and is all-or-nothing. If anything is wrong, **Why the draft cannot be published** lists each problem. Once published, the jobs are the plan the floor follows.
5. **✕ Clear drafts** removes the drafts. **⬇ Download plan sheet (CSV)** exports the plan.

MIS and the production screens only ever see **published** jobs.

### Weekly Plan (form-based)

1. Use **Week from**, **← Prev week**, **Next week →** or **This week** to pick the week.
2. The **Ready to Plan** list shows each order's route, readiness (**Complete** / **Partial**), Ready qty, Planned and Balance. Click **Plan** on an order.
3. In **Plan SO**, choose:
   - **Department**: the route stage. A department on the route twice appears twice.
   - **Machine (eligible)**: only machines set as eligible on the order's JSS are listed, with their speed and changeover.
   - **Date** and **Shift** (Shift A — day / Shift B — night).
   - **Quantity**: the remaining quantity at that stage is shown.
4. Click **Assign**. If the machine is now over capacity, the message says *"Assigned — but the machine is over-booked for that day"*.
5. Use **✕** on a planned job to remove it.

Capacity is calculated as **quantity ÷ machine speed + changeover**. A department cannot be planned beyond its ready quantity, so an order can never be planned twice. **This Week's Load** shows used vs capacity minutes per machine per day.

### Daily Planning: the daily machine board (drag to plan)

Pick the **Date** and click **↻ Refresh**. On the left is the **Ready to Plan** queue. On the right are the machines grouped by department, each with a lane per shift.

**Plan an order by dragging**
1. Each queue card shows its readiness and **Planned X of Y stages**, with a tag per stage (✓ planned, or ⏳ with the quantity still to plan).
2. Drag the card. Machines that can take it light up, and the others dim with the reason: *different department*, *not a stage for this order*, *already fully planned*, or *not eligible on this JSS*.
3. Drop it on a shift lane. A box asks how much to plan:
   - **All ready qty on this machine**, or
   - **Split across machines**: type the **Quantity on this machine**.
4. Click **Plan it**. The stage tag turns ✓. The card **stays in the queue until every stage of the route is planned**. This is expected and does not mean the drop failed.

**Move, reorder, time**
- Drag a job card to another machine **in the same department**, or to another shift, to move it.
- **↑ / ↓** reorder jobs on a machine. **✕** removes a job.
- Each job shows its **start–end** time from the shift queue. Type a real start in the 🕐 box to fix it. It is then tagged **set**, and the rest of that machine's queue follows on from it. Clear the box to go back to the queue.

**Filters** (view only, they never change the plan): text search, **Waiting at**, **Ready: Complete only / Partial only**, **Department**, **Machine**, **Shift**, **Find SO on the board**, and **Show** (machines with jobs / with free time). **✕ Clear filters** resets them.

Refusal messages and what they mean:
- *"SO … does not pass through \<department\>"*: that department is not on the order's route.
- *"… is not eligible for SO … — set it on the JSS (QC → Machines)"*: ask QC to add the machine to the JSS.
- *"… is already fully planned at …"*: nothing is left to plan at that stage.
- An over-booked machine shows a yellow warning. Move a job or adjust the hours.

### Machine-wise Planning

Pick a week to see every planned job per machine: date, shift, SO, department, qty, start–end, estimated minutes, and whether it **changed** after saving.

---

## Production (Plant Manager) login (`/pm`)

Top bar links: **Printing Progress** · **🧭 Overview** · **📊 Dashboard** · **🏭 Production** · **🗓 Planner** · **📋 Today's Plan** · **📈 Reports** · **⚙ Operations**.

Tabs on the PM page:

| Tab | What it is |
|---|---|
| **📊 Dashboard** | The PPC dashboard (see above) |
| **🖨 Production Tracker** | Printing progress for every open order |
| **📋 Today's Plan** | The daily machine board (same as PPC's Daily Planning) |
| **🔬 CSA — plant comments** | Plant comments on CSA requests |
| **🧱 Raw Material** | Raw material requirement view |
| **📦 Raw Material on Hand** | The stores stock board, read-only |
| **🧾 Purchase Orders** | Purchase orders on their way, read-only (only Stores can revise them) |

**Production Tracker**
1. Filter by spec, group, customer or location, or search.
2. For each order, enter **Print Date**, **Printed Kg** and **Plant comments**. **Printed Mt** is calculated (Printed Kg × Total Mt ÷ Total Kg), along with **Bal Kg** / **Bal Mt**.
3. **⚠ Unsaved changes** shows until you click **💾 Save All**.
4. **⬇ Export Excel** exports the rows that are currently filtered.

The PM can also plan (Weekly / Today's Plan / 3-Day Planner), mark Ready to Plan and approve BOMs.

---

## MIS login (`/mis`)

Top bar links: **📋 Status** · **🏭 Record Actuals** · **📈 Reports** · **⚙ Operations**.

Tiles: Open sale orders · Pending stages · Planned qty · Actual qty · Wastage. Choose a period and click **↻ Refresh**.

### Status board

Every order the PPC has planned, with group, spec, substrate, PO Qty, metres planned and wastage. Open an order to see a grid with **one column per route stage** (double lamination gives two columns). For each stage:

1. Read **Planned mtrs**, **Planned date** and the planned start time.
2. Enter **Actual mtrs**, **Wastage** and **Rejected** (made but failed QC). Add a **Note**, which is needed when there is wastage, a rejection or the stage closes short.
3. Enter the **Actual date** (defaults to today), **Start time** and **End time**. **Time taken** and a **⏰ started … late** warning work themselves out as you type.
4. Optionally set **Status** (**In Progress** / **Completed**).
5. Click **💾 Save** under that column.

If you save with nothing filled in, the screen asks you to *enter the actual metres, the wastage, or a status*. **⬇ Excel** exports the board.

### Planned vs Actual / Machine Utilization tabs

- **Planned vs Actual**: planned, actual, wastage and variance per department.
- **Machine Utilization**: available, planned, actual, changeover and idle minutes, Util %, actual qty and wastage per machine.
- **Delayed Starts** for the period.

Each table has its own **⬇ Excel** button.

---

## Production screen: recording actuals (`/production`)

Used by **Plant, PM, MIS and Super Admin** to record. The **Planner** can only view it.

1. Open an order from **Pending Stages** (**Open**), from **Open a Sale Order**, or by typing the number and clicking **Open**.
2. If it says *"No route stages yet for this SO"*, click **Initialise from route**.
3. The stage table shows Input · Completed · Wastage · Rejected · Remaining · Status. Click **Record** on a stage.
4. Fill in **Actual produced (good)**, **Wastage**, **Rejected (failed QC)**, **Note**, **Date**, **Start time (actual)**, **End time (actual)** and optionally **Machine**. Click **Record**.

Rules:
- Quantities cannot be negative, and at least one must be entered.
- Produced + wastage + rejected **cannot exceed what remains** at the stage.
- **Good output moves to the next stage automatically.** The rest stays pending, so a stage can be completed in parts.
- Duration and any delayed start are calculated for you. The **Production log** lists every entry, with **on time** or the delay.

**Ready to Plan from this screen** (Plant, PM, PLAN, Super Admin): choose **Ready to Plan – Complete** or **Ready to Plan – Partial** (with **Metres ready**), then click **Mark Ready** / **Update readiness**. **Remove from pool** clears it.

---

## Plant login: Production Floor (`/plant`)

Top bar links: **Floor Status** · **🏭 Production** · **📈 Reports** · **⚙ Operations**.

- Choose **Stay Fresh OAB** or **Others OAB**. Each open order shows PO Qty, Dispatched, Balance and **Age** (days since the PO date).
- Set **Prod Status**: **Ready**, **NR-Plates**, **NR-Material** or **NR-Others**.
- Set **Stage** (Need to Print, Need to Slit, Need to Laminate, Need to SF, Need to Pouch, Need to Sleeve, Need to Punch, Need to Blow). Stage can only be chosen while Prod Status is **Ready**. Choosing an NR status clears the stage when you save.
- Click **Save Changes**. **🖨 PDF** and **⬇ Excel** export the list.

---

## Planner login

Lands on the **Weekly Planner** (`/planner`). Top bar links: **🗓 Weekly** · **📋 Today's Plan** · **📈 Reports** · **⚙ Operations**. The Planner works exactly as described under *Weekly Plan* and *Daily Planning* above, can allocate rolls and change machine hours and calendars, and can view (not record) the Production screen.

---

## Reports (`/reports`)

Open to Planner, PPC, MIS, PLAN, PM, Plant and Super Admin. Read-only.

- Choose **From** / to, or **Today**, **7 days** or **30 days**.
- **Planned vs Actual** tab: by department or by machine (planned, actual, wastage, rejected, variance).
- **Machine Utilization** tab (including planned qty).
- **Delayed Starts**: date, SO, department, machine, started, ended, duration, **Late by**, and who recorded it.

## Operations Overview (`/overview`)

For **PM, PPC and Super Admin**. Read-only. One page showing:
- tiles: open orders, ready, not ready, SOs short of material, BOM pending, draft plan jobs, machine load today, jobs today, delayed starts, good output today, invoices today, and stock counts pending
- the order-to-dispatch workflow as links
- **Operations requiring attention**: orders with shortages or not ready
- today's machine capacity

---

## Operations workspace (V6) and automatic overrun moves

The **⚙ Operations** link opens the step-by-step workspace. The planning logins see:
- **Material Readiness** (PLAN, PPC, PM, Planner)
- **Machine Calendar** and **3-Day Planner** (PPC, PM, Planner; PLAN sees the 3-Day Planner)
- **Production Orders**
- **Production Execution** (Plant, MIS, PM, PPC, Planner)

In this workspace, releasing a planned run creates **one production order per route operation**. Operators **Start**, **Pause**, **Resume** and **Stop / DPR** each production order on the **Production Execution** page.

**Split production orders (1/n).** A sale order gets one production order number, **BLM/Prod/26/004** (the financial year and the next number). Planning the order in parts makes each planned run one part of it: **BLM/Prod/26/004 (1/2)**, **(2/2)**. Each part is handled like any other production order.
- The label shows on the Planner, Production Orders, Production Execution, Quality Control and Sales Orders pages, and under the SO number on the **OAB sheet** ("split 1/2 · 2/2"; hover for each part's quantity and status).
- Cancelling a part renumbers the parts left: the old (2/2) becomes (1/1).
- **Material Readiness** shows a **Production order …** panel with one card per part: each item's required, issued and short quantity, and whether that part's material is issued, partly issued or not issued. A part can be issued what has arrived while the rest is awaited.

**Every operation's output is an item (route flow, 21.12).** JSS A31048 on route Printing → Lamination → Slitting → Pouching makes **A31048/PRINTING**, **A31048/LAMINATION**, **A31048/SLITTING** and, after the last operation, **A31048/FG**. The items are created when the run is released; **P Dashboard → Item Master → Items made in production** lists them, and the JSS BOM shows which one each operation takes.
- Each operation after the first lists the previous operation's item as its input (production order → Materials). Stores issues those rolls to it like any other material — scan or pick the roll — and the operation can start once its material is issued.
- QC → **Complete → stock** asks how the accepted quantity is split into rolls (one roll by default; the pieces must add up to what QC accepted). For every roll enter its **weight (kg)**, its **length (m)** or both; finished goods may leave them blank. Both print on the sticker, above the pieces. Each roll gets its own roll ID (BLMU-…) in stores stock; FG goes to the FG ledger as before.
- Set-up, wastage, rejected and anything QC did not accept are booked against the waste item **A31048/LAMINATION-WS** — recorded, never stock.
- Production order → Overview → **Output — item and rolls** lists the rolls with what each was made from; **🏷 Sticker** / **Print all stickers** prints the client's sticker: item code, roll ID barcode, description, "Roll ID: input roll 1 + input roll 2 + adhesive", and the GRN roll / adhesive / ink IDs.

**Alternate material — one production order only.** When the BOM material is not available (for example 600 mm film, and a 625 mm roll is in stores), open the production order → **Overview** → **Alternate material — this production order only** → **＋ Use alternate material**.
- Pick the BOM material to replace and the alternate item code (any Item Master item — another width, micron or speciality), the quantity needed and a **remark (required)**.
- The widths come from the Item Master (or the "NNN mm" in the item name). **Trim** = quantity × (alternate width − BOM width) ÷ alternate width; it can be corrected before sending.
- **QC and the Production Manager both approve**, as two different people (**Approve as QC**, **Approve as PM**). Either can **Reject** with a reason. A yellow note at the top of Production Orders lists the requests waiting for you.
- Once both approve, this production order's material line becomes the alternate: Material Readiness, the per-part card and the stores issue follow it. **The JSS BOM is not changed.**
- **Withdraw** (with a reason) goes back to the BOM material — not once the alternate has been issued; return it to stores first.
- The trim shows as its own waste item, **Alt. material trim**, in Reports → Planned vs Actual + Wastage and Wastage by Sale Order, once the order has stopped.

**Stop — what the operator enters.** **Good quantity**, **QC hold quantity** (output the operator is not sure of — QC decides), **Setup quantity**, **Waste** and **Rejected**.
- The total cannot exceed what the order could work on ("Total entered … of … this order can use").
- Waste or rejected needs a production note.
- Setup quantity is counted as wastage in the production figures.
- When the roll-wise **Production sheet / DPR** tab has quantities, good, waste and rejected must match it.

**Daily Production Report – Printing (BLM/PRD/F/05).** A printing production order has a **Daily report – Printing** tab, laid out like the paper form. There is one report per date and shift (A, B or G).
- **＋ New report** fills in the rolls issued to the order, its machine, substrate, width, thickness and the colours of its machine data sheet. Change anything that differs on the day.
- Enter the job times, power readings, input rolls, output rolls (flag OF / OS / MS / SJ / IM with details), wastage by type, downtime by code (1–10), the team, remarks and reconciliation.
- Totals are worked out for you: input, output, wastage, **balance = input − output − wastage**, defective rolls (flagged output rolls), total downtime and power consumed. You cannot submit while output plus wastage is more than the input.
- **Submit for checking** → someone with *Check daily production reports* presses **Mark checked** → someone with *Approve daily production reports* presses **Approve**. Nobody checks or approves a report they prepared, and the checker cannot also approve. Either can **Return for correction** with a reason; the report goes back to draft.
- **⎙ Print** gives the report in the client's paper format.
- The report is in kg and metres. It sits alongside the order's Stop quantities and does not change them.

**The other departments' daily reports.** A blown film, lamination, slitting or pouching production order has the same tab with its own form. New report, submit, check, approve, return and print work as above. Grey boxes are worked out for you.

| Tab | Form | What it adds up |
|---|---|---|
| **Daily report – Blown Film** | BLM/PRD/F/01 | Material per grade (total, consumed, closing balance), output rolls in kg and metres, wastage by reason, power. Balance = RM used − output − wastage, once material is entered. |
| **Daily report – Lamination** | BLM/PRD/F/08 | Rolls of substrate 1 and 2 less what is left over, laminated rolls, wastage, adhesive. The balance shows once **Adhesive solid used** is filled in, because the laminate weighs both films and the adhesive. |
| **Daily report – Slitting** | BLM/PRD/F/10 | Input rolls, output rolls (each picks the input roll it came from), wastage and trimming kept separate. Balance = input − output − wastage − trimming. |
| **Daily report – Pouching** | BLM/PRD/F/12 | Pouches: total by counter, accepted, hold, rejected and what is not accounted for. Type the **total quantity**; it is not worked out from the counter readings. |

- You cannot submit when a slitting report has more output, wastage and trimming than input, when a lamination balance is more than its rolls weigh, or when accepted + hold + rejected pouches are more than the total.
- Blown film and lamination only warn when output and wastage are more than the material used.
- Other departments (Stay Fresh, Punching, Sleeving …) have no daily report form yet.

**Automatic rescheduling when an operation overruns.** If an operation starts late, runs past its slot, finishes late or waits in QC hold, the app automatically moves every **not-yet-started** operation that depends on it. The dependent operation goes to the next free machine window after the earlier one can finish, plus the route's handoff time, and its own dependants follow.
- Operations that have **already started are never moved**.
- The check runs after each Start / Resume / Stop / QC / Complete, and whenever the 3-Day Planner, Production Orders or Production Execution boards are opened.
- Those boards then show a yellow notice: **"Moved automatically — a prerequisite operation overran:"**, followed by each production order's old → new time and machine.
- If no free window exists, the order stays where it is. It is listed as *could not be moved automatically … — reschedule it*, and on Production Execution it is flagged **prerequisite late — reschedule**. You then reschedule it yourself.
- Every automatic move is recorded in the order's history as made by "auto", with the cause.

---

## Common questions

**The order is not in the Ready to Plan pool on the PPC / Weekly / Daily board.**
It has not been marked Ready to Plan (PLAN, Plant, PM or Super Admin do that), or it is already planned in full.

**I dropped an order on a machine but the card is still in the queue.**
That is expected. An order stays until **every stage** of its route is planned. Check the stage tags: the one you planned now shows ✓.

**The Ready to Plan — Full / Partial buttons are greyed out.**
Either no order is selected, or the order's BOM is not approved. Approve it in the BOM column. If there is no BOM, ask QC to add one under **Route and BOM**.

**"Metres ready cannot exceed …"**
Partial is measured in **metres**, limited to the order's Total Mt, not its piece count.

**A machine is dimmed when I drag.**
Hover over it for the reason. Usually the machine is not eligible on the JSS: QC sets eligible machines.

**The material panel says "No BOM saved for …".**
QC must attach a BOM to the spec under **Route and BOM**. Until then nothing can be measured or allocated.

**Coverage shows Blocked 0 % although ink is missing only.**
An ink with **no stock at all** is treated as mixed on the spot and ignored. An ink that the stores hold but that is not allocated still counts. Allocate it or wait for stock.

**A Shift lane says Unavailable.**
The machine has no window in that shift that day. Change it in **📅 Machine Calendar**.

**I cannot change machines or routes.**
Machines and routes are set up by the Super Admin (Master Data). The machines eligible for a particular job are set on its JSS by QC.

**The Super Admin's planning tab.**
The Super Admin reaches all of this from the **🗂 Planning** tab, which opens the PPC workspace.

---

## Related guides

[getting-started.md](getting-started.md) · [superadmin.md](superadmin.md) · [operations-superstar.md](operations-superstar.md) · [purchase.md](purchase.md) · [sales.md](sales.md) · [hr.md](hr.md) · [stores.md](stores.md) · [qc-jss.md](qc-jss.md) · [fg-account-dispatch.md](fg-account-dispatch.md) · [scrap.md](scrap.md) · [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
