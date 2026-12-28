# Stores guide

## Who this is for

The **Stores** login: the people who receive raw material at the gate, keep the racks, issue rolls and cans to the shop floor against sale orders, take returns back, and count stock.

The Super Admin can open the same Stores desk (to oversee it and to correct receipts). Other logins only read stores data on their own screens.

## How to sign in and where you land

1. Sign in on the normal login screen (see [getting-started.md](getting-started.md)).
2. You land on **🏬 Stores** — "Stock on hand, goods receipts, and material issued to (and returned from) the shop floor."
3. The top bar has two links: **Stores** (this desk) and **⚙ Operations** (the V6 Operations workspace, see the end of this guide), plus **Sign Out**.

The Stores desk has nine tabs, in the order the day runs:

| Tab | What it is for |
|---|---|
| **📦 Raw Material on Hand** | Every item, its closing stock, MSL and value; expands into the individual rolls / cans |
| **🏭 SFG (semi-finished)** | Material issued to the floor and not yet back or finished, per spec |
| **✅ FG (finished)** | The shared FG Entry sheet (moving / non-moving FG) |
| **📄 Purchase Orders** | What Purchase has ordered, and the date stores expects it |
| **📥 GRN** | Receive material (goods receipt note) and print roll stickers |
| **🔄 Issues & Returns** | Issue rolls to a department against a sale order; receive returns; split rolls |
| **📝 Purchase Indents** | Raise a PI (purchase indent) for Purchase to buy |
| **⚖️ Stock Reconciliation** | Enter physical counts against the system stock |
| **📊 Stock Movement** | Opening / receipts / issues / returns / closing for a date range |

---

## 📦 Raw Material on Hand

The landing board. **Closing stock is the sum of the rolls / cans actually in the racks** — nothing else.

### The figures at the top

| Tile | Meaning |
|---|---|
| **Items listed** | Item codes shown with the current filters |
| **Below MSL** | Items whose closing stock is under their MSL (shown in red) |
| **Stock value** | Value of what is shown (becomes "Value — *status*" when a status filter is set) |
| **Total on hand (KG)** | Kilograms on hand. Items stocked in other units (metres, litres, numbers) are **not** added in — the tile says "excl. N non-kg items" |

### The board

Columns: **Item Code, Description, Material, Sub-Group, Speciality, Microns, Department, Closing Stock, Reserved, Free, UOM, MSL, 3-mo avg, Stock Value**.

- **Reserved** = allocated to sale orders on live rolls. **Free** = closing stock less reserved.
- Rows below MSL are highlighted and their closing stock is red.

**Filters** (just above the table): search box ("Search item / code / internal code (BLMU-…)…"), **All item codes**, **All materials**, **All sub-groups**, **All specialities**, **All microns**, **All departments**, **All stock** (status).

### See the individual rolls / cans

1. Click an item row (▶).
2. The panel "Rolls / cans of *code*" opens — **oldest first; issue in this order (FIFO)**.
3. Each roll shows **Internal Code, Supplier, Supplier Label, Location, Width (mm), Remaining, Price, Expiry, Received, Status**.
4. Click the sticker button next to an internal code to show / reprint its sticker with the **current** quantity.
5. A roll cut from another roll carries a **split ↗** tag. Click it to see where it came from: the parent roll, the issue line it went out on, the return slip that booked it, and its sibling rolls. **⬇ Issue slip PDF** and **⬇ Return slip PDF** download from there.

### Set a roll's status

Each roll has a **Status** dropdown: **Moving**, **Non-moving**, **Rejected**, **Returned**, **Sample**. Change it and it saves immediately ("*code* → *status*").

### Set MSL (minimum stock level)

- Type a number in the **MSL** box of a row and click away — it saves ("MSL for *code* set to *n*").
- Or press **⚙ Set MSL from 3-month average** to set every item's MSL to its average monthly consumption over the last three months (column **3-mo avg**). The button is disabled until there is consumption history ("issue material first").

### Export to Excel

1. Set the filters you want (for example one item code).
2. Press **⬇ Export to Excel**.
3. The file `Raw_Material_On_Hand_<date>.xlsx` has two sheets:
   - **Material on hand** — every roll / can with location and status, an **ITEM TOTAL** row per item and a **GRAND TOTAL** (the KG total excludes non-kg items, and says so).
   - **Item totals** — one line per item code.

If nothing matches the filters you get "Nothing to export — no rolls or cans match these filters."

**↻ Refresh** re-reads the board.

---

## 🏭 SFG (semi-finished)

"Semi-finished goods, per spec": material issued from stores against each spec's orders and not returned — it is on the floor until it becomes FG.

- Columns: **Spec, Job Name, Customer, Material on the floor, PO Qty, FG so far**.
- Expand a row to see per sale order: **Stage, Department, In, Completed, Wastage, Status**.
- "Nothing in process" means stores has not issued anything against a sale order yet.
- "No open production stage recorded" means material is issued but production has not booked a stage yet.

This tab is read-only.

---

## ✅ FG (finished)

The same FG Entry sheet the FG logins use (shared with the Super Admin and the U1 / U2 logins), without money columns. Every booking says whether the FG is **moving** or **non-moving**; it defaults to moving. A spec whose JSS is not Active can only be booked as non-moving (tick "Include inactive JSS").

For the full FG Entry steps see [fg-account-dispatch.md](fg-account-dispatch.md).

---

## 📄 Purchase Orders

"Purchase orders raised by Purchase" — one line per PO item: **PO #, PO Date, Supplier, Item Code, Item Description, Material Type, Speciality, Ordered, Received, Status, Expected On**.

- Tick **Open POs only** to hide closed / cancelled ones; the filter row narrows by supplier, item and so on.
- **Expected On** starts at the date Purchase put on the PO. If the supplier tells you a different date, revise it here — the line then shows it as revised by stores. Only the stores desk revises it.
- That date matters: the PLAN login shows it as the date a not-ready order is waiting for.
- **Received** moves automatically as GRNs are booked against the PO; a PO closes itself once everything ordered has come in.

---

## 📥 GRN (goods receipt)

Before you start: **check the purchase order physically first — price, item description and quantity.** Only items already in the **Item Master** can be received. If something new arrives, ask the **Purchase Admin** to add it to the Item Master first. If the item came from a supplier it is not mapped to, call the **Super Admin** to get the association done.

### Receive material

**① The paperwork**

1. **GRN No.** — leave as "auto" unless you have a number to use.
2. **PO Number (optional)** — pick from the open POs ("— no PO (direct purchase) —" if there is none). Picking a PO also fills its supplier. A blue box "Verify against *PO*" lists each ordered line, its rate, what was already received and what is still **to come**.
3. **GRN Date**, **Invoice Date**, **Invoice No.**

**② What arrived**

4. Narrow the material first: **Material Type → Sub Group → Speciality**. This shortens both the supplier list ("*n* of *m* suppliers supply this material") and the item list.
5. **Supplier \*** — pick from the approved-supplier list. Changing the supplier clears the lines (one GRN = one supplier). If the supplier is approved for item codes that are not in the Item Master, the screen names them in amber — ask the Purchase Admin to add them.

**The lines** (one line = one physical roll / can)

6. **Item Code \*** — type the code off the carton or pick it (needs a supplier first). **Description** and **Material / Sub-Group** fill in from the Item Master.
7. **Supplier Label Code**, **Batch Code** (optional — printed on the sticker).
8. **Internal Code** — shows the code the roll *will* get (for example a BLMU- number). It is fixed the moment you press Receive. You may type another code instead.
9. **Qty \*** and **Price**. **UOM** comes from the Item Master and cannot be changed here.
10. **Location** — pick the rack / bay (the rack list is a Super Admin master).
11. **Expiry** if the material has one.
12. **＋ Add line** for the next roll; **✕** removes a line.
13. Press **📥 Receive material**.

**After receiving**

- The message reads "✓ *GRN* received — print stickers for *codes*". If this receipt completed the PO it adds "*PO* is now fully received and closed."
- The sticker window opens: "*GRN* posted · stickers ready". Press **🖨 Print sticker** / **Print all *n* stickers**. Stick each label on its roll before it goes to the rack.
- Each sticker carries the internal code as a barcode and in text, the item identity, supplier and batch, rack, expiry and the current quantity.

**Rules the app enforces**

- "Choose the supplier this material came from." — no supplier, no receipt.
- "Add at least one line with an item and a quantity."
- Width is not typed — it is taken from the item in the Item Master.
- An item not on the supplier's approved list still receives, but you are warned.

### Recent receipts

Below the form: **Recent receipts**. Click a GRN number to see what came in on it (item, internal code, qty, UOM, location, price, supplier, invoice, who entered it).

**Correcting a GRN is Super Admin only.** The desk can open and read any receipt, but cannot change it. The screen says: "To correct this receipt, ask the Super Admin — Dashboard → GRN Entries." A quantity already issued cannot be rewritten by anyone.

---

## 🔄 Issues & Returns

Rolls are listed **oldest first — issue from the top (FIFO)**. Issues and returns change the closing stock on the Material on Hand board immediately. With a sale order chosen, the department comes from its **route** and the material from its **BOM** — nothing else is offered.

Two modes at the top: **↗ Issue material** and **↙ Receive a return**.

### Issue material to a department

**① The order and the department**

1. **Sale order** — pick the SO. SOs planned today are listed first ("· planned today"). Under the box you see the JSS, customer, job and route.
2. **Department** — "(from the route of *SO*)". Only the departments on that order's route are offered (double lamination shows each lamination stage of the route).
3. **Note** (optional).

**What the order already has**

- If rolls are **allocated** to the SO (by PLAN or by stores), a blue box lists them: "*n* roll(s) are allocated to *SO* — issue these first." Use **↧ Put on slip** to take one onto the slip, or **✕ Release** to free it ("it is free stock again").
- **BOM of *SO* — what this order needs** shows each BOM line: required, allocated, issued and still open. **⬇ Mat Report (Excel)** and **⬇ Mat Report (PDF)** download the material allocated to the job.

**② The material**

4. Narrow with **Material type / Sub group / Speciality**, then pick the **Item code** — only items on that SO's BOM for that department, with stock, are listed.
5. **Roll / can (oldest first)** — pick the roll. The order's own allocated rolls lead the list (★). A roll that other orders hold entirely is shown but cannot be picked.
6. **Quantity** fills in by itself: **a roll is issued whole** — return the unused balance on the same roll.
7. Press **＋ Add to slip**. Repeat for every roll going to this department.
   - Or press **📌 Allocate to *SO*** to *hold* the roll for this order without issuing it.

**③ The slip**

8. Each roll gets its own line number (ISS/…/N.1, N.2 …).
9. Press **↗ Issue & print slip (PDF)**. One slip goes to one department; the PDF downloads. **⬇ Slip *no* again** re-downloads it.

You can also scan a roll barcode (BLMU-…) instead of picking it.

**Rules the app enforces (issue)**

| You will see | Why |
|---|---|
| "No route is allocated to *SO* … Material cannot be issued against this order until then." | QC / Super Admin must allocate a route under Route and BOM first |
| "The BOM of *SO* has no material for *department*" | Pick another department, or ask QC to add that department's BOM lines |
| "The BOM line for *code* on *SO* is complete — no more can be allocated or issued." | Allocated + issued already meets what the BOM needs |
| "Material cannot be allocated to *SO* yet. … BOM not approved" | The JSS's BOM is waiting for approval in Operations › JSS Master. Allocate after it is approved |
| "… is not on the BOM of *SO* … it cannot be issued against this order." | Scanned roll is not on the BOM |
| "… is allocated to *other orders* — release that first." | The roll is held for another SO |
| "Pick the department this material goes to." | Department is required |
| "… finish this *dept* slip first — one slip goes to one department." | Mixed departments on one slip |
| "… is empty — nothing is left on it to issue." | Roll at zero |

Withdrawn items (deleted from the Item Master) are not offered anywhere in Stores and cannot be issued.

### Receive a return

1. Switch to **↙ Receive a return**.
2. Pick the **Issue slip** and the **Roll-wise issue number \*** the roll went out on — or scan the roll barcode ("Scan / type roll barcode (return)").
3. **③ The roll** — enter the quantity returned.
4. Press **↙ Receive return & print return slip (PDF)**. The return slip (RET/…) downloads; **⬇ *RET no*** re-downloads it.
5. Press **🏷 Print updated label** — "The roll keeps its barcode — the label now shows what is left on it. Replace the old label on the roll."

If nothing will come back on an issue line, press **✔ Nothing is coming back — close this line** so it leaves the returns list.

### Split a roll (returned as narrower rolls)

Only a **film** roll can come back cut into narrower rolls.

1. In return mode, pick the roll that came back.
2. Tick **The roll came back cut into narrower rolls**.
3. For each returned width enter **Rolls \***, **Width · item code \*** (the item codes of the same material type, sub-group and speciality), **Weight each \***, optional **Internal code** and **Location**. **＋ Another roll back** adds a row.
4. Watch the totals box: rolls back, total width of the parent width, total weight, remaining.
5. Receive the return. Each child becomes its own roll with its own sticker (**Print *n* new labels**); the original roll is left at zero.

Rules: **the widths and the weights cannot add up to more than the roll they were cut from.** If no narrower width exists for that material, the screen says to ask the Super Admin to add the item in the Item Master. Every row needs a count, a width and a weight.

### Recent issues & returns

The history table lists each issue / return line (kind, slip / line no., download, item, roll, qty, sale order, department). Filter by date and the dropdowns; **✕ Clear** resets.

**Close to Return:** tick the issue lines whose material was used up and press **✔ Close to Return** — they are no longer offered in the returns dropdown. Nothing about the stock moves.

---

## 📝 Purchase Indents (PI)

Ask Purchase to buy something.

1. Under **📝 Raise a purchase indent** fill **Item code \***, **Quantity \***, **Tentative expected date \***, **For department** (required when departments exist) and optional **Remarks**.
2. Press **＋ Raise PI**.
3. The **Purchase indents** list shows **PI, Raised, Item, Qty, Expected by, Department, Raised by, Status, PO** — the PO column fills in when Purchase turns the PI into a purchase order.

Stores and Super Admin raise PIs; Purchase and Purchase Admin read and act on them (see [purchase.md](purchase.md)).

---

## ⚖️ Stock Reconciliation (stock count)

"Physical inventory reconciliation". System closing = opening + GRN receipts − issues + returns (month to date).

1. Search the item.
2. Type the physically counted figure in **Actual counted**. **Variance** fills in.
3. Any variance needs a reason in **Comments** ("*code*: a reason is required for a variance of …").
4. Submit the row — "Count for *code* submitted for approval."

The counts list shows **Status** (Pending / Approved / Rejected). **Only the Super Admin approves or rejects**, and approval records an audit decision — **it does not change stock**.

---

## 📊 Stock Movement

1. Set **From (inclusive)** and **To (inclusive)** and press **Apply** ("From" must be on or before "To").
2. Columns: **Item, Opening, Receipts, Issues, Returns, Closing, UOM**.
3. Tick **Hide items with no stock or movement** to shorten the list; search by code / name.
4. **⬇ Excel** downloads it.

---

## Stock alerts

Low-stock alerts (Sale Order, Item Code, Item Description, Needed by, Required, Available, Shortage) are on the **🔔 Stock Alerts** tab of the Master Data page (address `/master`). The Stores login can **Resolve** an alert there; Super Admin can too. PM and Purchase Admin can view alerts.

---

## Who can do what

| Action | Stores | Super Admin | Others |
|---|---|---|---|
| Receive GRN, issue, return, split, set roll status / MSL | Yes | Yes | No |
| Correct / delete a booked GRN, reprice stock | No | Yes | No |
| Allocate a roll to a sale order | Yes | Yes | PLAN, Planner, PPC |
| Raise a PI | Yes | Yes | No (Purchase / PAdmin read) |
| Submit a stock count | Yes | Yes | No |
| Approve / reject a count | No | Yes | No |
| Edit the rack (location) list | No | Yes | No |
| Read stock on hand | Yes | Yes | Every signed-in login reads it where its screens show it |

---

## Operations workspace (⚙ Operations)

The Stores login also sees the V6 **Operations** workspace. Its stores pages are **Material Readiness** and **Stores & Rolls** ("one physical roll keeps one barcode through receipt, issue and return — only its quantity and location change"), where whole rolls are issued and returned against **production orders**. Labels, GRNs and counts are still done on the Stores desk (the page links back: **Stores desk (GRN, labels, counts)**).

---

## Common questions

**The Supplier dropdown says "no suppliers on file" / my supplier is missing.**
The approved-supplier list is kept by the Purchase Admin on the P Dashboard. If you narrowed by material and get "No approved supplier on file for this material — showing all", the supplier is not mapped to that material yet.

**The item I received is not in the item list.**
Only Item Master items can be received. Ask the Purchase Admin to add it. If the amber note names it as "not in the Item Master", that is the cause.

**The Item code box is greyed out on the GRN.**
Choose the supplier first ("choose a supplier first").

**The Department dropdown is greyed out on Issues.**
The sale order has no route yet ("— no route allocated —"). QC / Super Admin must allocate one under Route and BOM.

**The Item code list on Issues is empty.**
With an SO chosen, only the BOM's materials for that department that have stock are listed. Check the department, or ask QC to complete the BOM.

**I cannot type the issue quantity.**
By design — a roll is issued whole. Return the unused balance on the same roll.

**A roll in the list cannot be selected.**
It is fully allocated to other sale orders. Release it from that order (or ask PLAN to) first.

**I cannot edit a GRN I booked.**
Correction is Super Admin only (Dashboard → GRN Entries). A quantity already issued cannot be rewritten at all.

**The Total KG tile looks low.**
It only adds items stocked in kg; the tile notes how many non-kg items it left out.

**The sticker number showed "auto".**
The projected internal code appears once an item is on the line; it is fixed when you press Receive. Refresh the page if it stays blank.

## Related guides

- [getting-started.md](getting-started.md) — signing in, passwords, roles
- [purchase.md](purchase.md) — POs, approved suppliers, Item Master
- [planning.md](planning.md) — PLAN allocation, Ready to Plan, Mat Report
- [qc-jss.md](qc-jss.md) — Route & BOM (why an SO has no route / BOM)
- [fg-account-dispatch.md](fg-account-dispatch.md) — FG Entry, invoicing, dispatch
- [superadmin.md](superadmin.md) — GRN corrections, count approvals, rack list
- [operations-superstar.md](operations-superstar.md)
- [../glossary.md](../glossary.md)
- [../troubleshooting/README.md](../troubleshooting/README.md)
