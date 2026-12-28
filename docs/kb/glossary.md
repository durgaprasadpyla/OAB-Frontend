# Glossary

Terms used across the OAB / BloomFlex screens and this knowledge base.

| Term | Meaning in this app |
|---|---|
| **OAB** | The order book: every sale order, kept on two sheets, **Stay Fresh (SF)** and **Others (OT)**. Also the name of the whole application. |
| **SO** | Sale order: one line on the OAB, raised from a customer PO (New PO or PO → SO). |
| **PO** | Purchase order. A **customer PO** creates sale orders; a **purchase PO** (P Dashboard / Purchase) buys material from a supplier. |
| **JSS / Spec** | A product specification, identified by a spec code (e.g. `A1404`). It holds the job name, customer, sub-brand, job type, material structure, dimensions, route and artwork. The JSS login edits these specs. |
| **CSA** | Customer Sample Analysis: QC's technical study of a sales sample (GSM, printing, lamination, pouch sizes), the first step before a JSS exists. |
| **Lead / Customer** | A lead is a prospect handled by Sales; it becomes a customer only when it is **converted** (it then joins the Customer Master). A matching name alone does not convert it. |
| **Item Master** | The list of raw-material item codes (material type, sub-group, specialty, microns, width, UOM, department), maintained in P Dashboard. |
| **ASL** | Approved Supplier List: which supplier may supply which item codes. |
| **Material Type / Sub Group / Specialty** | The three-level classification of an item (e.g. INK → C I FLEXO → Surface). Pickers narrow in that order. |
| **UOM** | Unit of measure. **Rolls are always counted in metres**; "Kgs" means weight. |
| **BOM** | Bill of materials: the recipe of items per department needed to make a spec, entered in QC → Route and BOM. |
| **Route / Stage** | The ordered departments a job passes through (e.g. Printing → Lamination 1 → Lamination 2 → Slitting → Pouching). Each stage is planned separately. |
| **Production order number (BLM/Prod)** | The number a sale order's production gets, e.g. **BLM/Prod/26/004** (financial year, then the next number). Planned in parts, each part is **(1/n) … (n/n)** and handled like any other production order. |
| **Operation production order (OPO)** | One route operation of one planned part, e.g. **OPO-000004-01**: started, stopped, QC-checked and completed on its own. |
| **Daily Production Report – Printing** | The client's form BLM/PRD/F/05 on a printing production order: one per date and shift, input and output rolls in kg and metres, wastage, downtime, prepared → checked → approved. |
| **Daily Production Report – Blown Film / Lamination / Slitting / Pouching** | The same daily report on the other departments' own forms: BLM/PRD/F/01, F/08, F/10 and F/12. Pouching counts pieces, the others kg and metres. |
| **Alternate material** | A different item used on ONE production order instead of the BOM material (e.g. 625 mm film for 600 mm). Needs a remark and both QC and Production Manager approval; the JSS BOM is not changed. The extra width is **Alt. material trim**, its own waste item. |
| **Operations flow switch** | The Super Admin's ON/OFF on Operations → Go-live & switch. OFF returns every login to the old screens (Planning board, Daily Update, Invoice) without deleting anything. |
| **Weight allowance** | The % added to pouch, sleeve and label weights (default 2 %), set by the Super Admin. |
| **Operation output item** | `<JSS>/<operation>` (A31048/PRINTING, A31048/LAMINATION) — what one operation makes, issued to the next operation; `<JSS>/FG` after the last one; `<JSS>/<operation>-WS` for its set-up / wastage. A department the route passes through twice is numbered: A31048/LAMINATION-1, A31048/LAMINATION-2. |
| **Department** | A production area (Printing, Lamination, Slitting, Pouching, Film Extrusion, Packing…); machines and BOM lines belong to one. |
| **Ready to Plan** | PLAN's declaration that an SO may be planned: **✓ Ready to Plan — Full** or **◐ Ready to Plan — Partial** (a ready quantity in metres), locked until the order's BOM is approved. **✕ Not Ready…** records the reason and a tentative date. |
| **Coverage %** | How much of an SO's measured BOM lines are covered by allocated material. Inks with no free stock are "mixed on the spot" and skipped. |
| **Allocation** | Stock held for a specific SO. Stores can issue material to an SO only once it is allocated. |
| **PPC** | Production planning and control: the login and workspace that plans jobs onto machines (weekly planner, daily board). |
| **PM** | Plant Manager login: has the same planning screens as PPC, plus production oversight. |
| **MIS** | Status-board login that follows planned orders and records actuals. |
| **Daily Board** | The machine-by-shift board where SOs are dragged from Ready to Plan onto machines. |
| **Overrun** | A planned operation running past its slot; dependent operations that haven't started are moved automatically (V6). |
| **GRN** | Goods receipt note: Stores' record of material received from a supplier, roll by roll, with stickers. |
| **Issue / Return (ISS / RET)** | Material sent from Stores to a department for an SO, and material sent back. Each produces a slip. |
| **PI** | Purchase indent: Stores' request to Purchase, which Purchase turns into a purchase PO. |
| **FIFO** | First in, first out: the oldest roll or FG batch is used or dispatched first. |
| **FG** | Finished goods, booked in FG Entry: **U1** books non-StayFresh jobs, **U2** books StayFresh jobs. Stock is marked Moving or Non-moving. |
| **SFG** | Semi-finished goods: material out on the floor, between stages. |
| **Proforma / Tax invoice** | Proforma is the pre-invoice; the tax invoice is raised by the Account login, numbered in the BL series. |
| **Dispatch** | Sending invoiced goods out. The Dispatches login works invoices (shown as Not-Opened until opened); Dispatch by SO reports per order. |
| **Price Master** | Sale prices per spec, with quantity slabs ("from this quantity upward") and a price date. |
| **Projections** | Monthly sales forecasts by group / customer / JSS, compared with the actual POs. |
| **CAPA** | Corrective & Preventive Actions: QC's complaint register. |
| **Super Admin / view as** | The full-access login. Its role badge can switch to "view as" another role to see that role's screens. |
| **Superstar** | The operations login (role `user`): New PO, OAB sheets, Daily Update, Dispatch by SO. |
