# HR guide

## Who this is for

- **HR login** (role `hr`) — the person who keeps employee records, runs monthly salaries,
  records advances, increments, bonus and leave, and marks exits.
- **Super Admin** — sees exactly the same screen from the **👥 HR** tab in the main menu, and is
  the only person who can create departments and designations (see
  [Departments and designations](#departments-and-designations)).

Nobody else can open HR. The server refuses HR data to every other login, so even a direct link
shows *"You do not have permission to view HR data."*

## How to sign in and where you land

1. Sign in on the **Sign in to Bloomflex** page with the username and password you were given.
2. On your **first sign-in** (or after an administrator has reset your password) you are asked to
   **Choose a new password** before you can continue: enter the **Current password**, a
   **New password** and **Confirm new password**. The new one must be different from the old one.
3. You land on **Human Resources**. The HR login has no other menu tabs — everything is on this one
   page, split into six tabs across the top.

Forgot your password? There is no self-service reset — the **Forgot password?** link tells you to
contact an administrator (the Super Admin resets it under Dashboard → Users & Access).

## The six HR tabs

| Tab | Use it to |
|---|---|
| 📊 **Overview** | See every active employee at a glance and who is due an appraisal |
| 👥 **Employee details** | Add and edit employees, salary structure and documents |
| 💰 **Salary & advances** | Run monthly salaries, export the bank sheet, record advances |
| 📈 **Increments & Bonus** | Record salary revisions; set each person's annual bonus |
| 🌴 **Leave details** | Raise, approve or reject leave; maintain leave types |
| 🛠 **Admin details** | Mark employees as left (or current again); see the HR audit log |

---

## 📊 Overview

The landing tab. It lists **active employees only** (people who have left are not shown) with
Department, Designation, Reporting manager, Official phone, Office location, Date of joining,
**With us for**, **Last appraisal** and **Next appraisal due**.

- The next-appraisal column turns amber when it is **30 days or less** away and red when it is
  overdue (*"N days overdue"*).
- Use the search box to find someone by name, code, department, designation, manager or location.
- **↻ Refresh** re-reads the list.

---

## 👥 Employee details

### Find an employee

The **Employees** card has three filters:

- **Search name / code…**
- **Status** — defaults to **Current employees** (leavers are hidden). Choose **All statuses
  (incl. left)** or a specific status to see others.
- **Department** — **All departments** or one department.

The filters apply immediately. **✕ Clear** appears once any filter is changed and puts them back.

Select the **radio button** next to a name to bring that employee to the top of the page for editing.

### Add a new employee

1. Click **＋ Add new employee**. A **New employee** form opens.
2. Fill in the personal details: **Employee ID** (leave blank — it is generated automatically),
   **First Name \*** (required), Last Name, Gender, Date of Birth, Personal mobile number, Personal
   email ID, Official phone number, Date of Joining, Number of leaves, Aadhaar number, PAN number,
   Address.
3. **Bank details**: Account name, Account number, IFSC code, Bank branch.
4. **Position**:
   - **Department** — only the departments the Super Admin has approved are offered (production
     departments plus the HR-only ones such as Accounts or Billing).
   - **Designation** — the list refreshes itself when you click into it, so a designation the
     Super Admin has just enabled shows up without reloading the page.
   - **Reporting Manager**, **Employment Type**, **Work Location** (closed lists),
     **Previous employment**, **Remarks**.
5. **Salary details**: CTC, Monthly cash, APB, **APB payout in** (1 month / 2 months),
   **APB month 1** (and **APB month 2** if paid in two parts), ESI, PF, PT, Insurance, Take-home.
   - **Take-home fills itself in** as CTC − APB − monthly cash − ESI − PF − PT − insurance. You may
     overwrite it.
6. **Documents**: four upload fields — **Aadhaar card**, **PAN card**, **Previous employment
   letters**, **Previous bank statements**. Files picked before the employee is saved are uploaded
   automatically as soon as you save. A ✓ shows once a document is on file; use **View** to open it
   or **✕** to remove it.
7. Click **💾 Save Employee**. The message *"Employee added as &lt;code&gt;"* confirms the new
   employee code.

### Edit an employee

1. Select the employee's radio button.
2. Change any field and click **💾 Save Employee** (or **Cancel** to discard).

Rules the app enforces:

- If an employee is still filed under a department the Super Admin has **retired**, it shows as
  *"(retired)"* with the hint *"This department was retired by the Super Admin — pick an approved
  one."* Pick a current department when you next save.
- An old free-text Employment Type or Work Location (from before the closed lists) still displays,
  but is left unchanged unless you pick one of today's options.
- A salary **revision with a future date** is not made here — use **Increments & Bonus**.

The employee list shows Leaves remaining, CTC, Take-home, Monthly cash, APB, whether Aadhaar / PAN
are on file, Previous employment and Status.

---

## 💰 Salary & advances

Two buttons at the top switch between **Monthly salaries** and **Advances**.

### Monthly salaries

1. Choose the **Salary month**. Until a run exists you see a **preview** built from current
   salaries and advances (*"a preview cannot be edited"*).
2. Click **＋ Create salary run**. The run is created from everyone's current salary.
3. Edit the line boxes — type into a box and click away to save. Editable columns:
   Days present, Cash part, Advance deduction, Canteen deduction, PF, PT, ESI / insurance,
   Deductions, if any, Loss of pay, Bonus included.
   - Advance, PF, PT and ESI are **filled in automatically** and can be corrected.
   - A **highlighted bonus** means bonus is pending for this month — enter the amount in
     **Bonus included** to pay it.
   - **Net payable** = Take-home − advance − canteen − other deductions − loss of pay + bonus.
4. **↻ Refresh auto figures** re-pulls the automatic figures before you finalise.
5. **⬇ Export for the bank** downloads the payment Excel for the month.
6. **✓ Finalise &lt;month&gt;** locks the run. On confirmation, advance repayments are booked
   against each advance and bonus payouts are recorded. **A finalised run can no longer be
   edited.**

The tiles at the top show **Employees**, **To the bank**, **Cash part** and **Bonus pending this
month**.

### Advances

1. Under **Record a salary advance** choose the **Employee**, enter **Advance taken**,
   **To be repaid in (instalments)**, **Taken on** and an optional **Advance note**.
2. Click **＋ Record advance**. The amount must be more than zero and instalments at least 1.
3. The **Advances** list shows Current take-home, Advance taken, To be repaid in (editable),
   Per month, Repaid, Balance, **Balance instalments** and Status.

Repayments are booked **automatically when a salary run is finalised** — you do not enter them by
hand. Balance instalments = what is still owed ÷ the instalment.

---

## 📈 Increments & Bonus

Two buttons switch between **Increments** and **Bonus**.

### Increments

1. In the **Increments** list, click **✎ Edit** on an employee.
2. The **Increment — &lt;name&gt;** card shows their Designation, joining date and salary, and last
   increment amount and date, with a **Current** and **Revised** column for each salary component.
3. Enter the revised figures, **Revised salary effective from \*** (required) and optionally
   **Next increment due on**.
4. Click **💾 Save**. The revised CTC must be more than zero.

Click **History** on any row to see the employee's full **Salary history** (each revision, its
effective date, CTC, take-home, APB, cash and increment).

### Bonus

The **Annual bonus** table lists every employee with **Annual bonus** (editable), **To be paid on**
(the payout month), **Annual bonus paid** and **Annual bonus pending**. Paid and pending are worked
out from the bonus included in **finalised** salary runs this year; the payout month decides when
the salary sheet suggests the bonus.

---

## 🌴 Leave details

### Raise a leave request

1. Under **Leave request** choose the **Employee**, **Leave Type**, **From**, **To** and a
   **Reason**.
2. Click **Submit request**. **To** cannot be before **From**.
3. If the employee has used up their entitlement the request is still accepted, but the message
   says it is **loss of pay** — it will be deducted on that month's salary sheet.

### Approve or reject

The **Leave requests** list (filter by status) shows Leaves available, Type, dates, Days, Reason and
Status. Use **Approve** or **Reject** in the **Decision** column.

**⬇ Download for signature** exports the requests as a sheet for the reporting manager to sign.

### Leave types

At the bottom of the tab, **Leave Types** lists each type with its **Default days** and whether it is
**Active**. Add a new type with a name and default days and **＋ Add**; untick Active to retire one.

---

## 🛠 Admin details

### Mark an employee as left

1. In **Current or left**, find the employee (the dropdown narrows to current only / left only).
2. Select the **Left** radio button. A yellow panel opens.
3. Set the **Last working day** (defaults to today). **Total experience** is worked out for you.
4. Pick a **Reason** (for example *Served notice period*, *Absconding*, *Asked to leave*).
5. Click **Confirm — mark as left**. A reason is required.

To bring someone back, select **Current** on their row.

The **Left employees** card below lists everyone who has left, latest first, with last working day,
experience and reason.

### HR Audit

**HR Audit — who changed what** shows every change to HR records, newest first. Filter it by entity
(employees, designations and so on).

---

## Departments and designations

HR **reads** departments and designations but cannot create them. They are maintained by the
**Super Admin** under **📊 Dashboard → 🧩 Drop-down selections**:

- **Designations & HR-only departments** — the designations list (with **Aa Capitalise all**) and
  the **HR-only departments** (for example Accounts) that are not production departments.
- **Departments** — the production departments, shared with the Item Master, BOM, machines,
  routes and stores.

Deleting a designation that employees hold **retires** it instead, so their records keep reading
correctly. A retired designation already held by an employee stays selectable on that employee.

---

## Common questions

**The Designation dropdown is empty.**
No designations have been created yet. Ask the Super Admin to add them under Drop-down selections →
Designations (HR). The form shows this hint itself.

**I can't find an employee who left.**
The Employees list hides leavers by default. Change **Status** to **All statuses (incl. left)**, or
look in **Admin details → Left employees**.

**A salary line won't let me type.**
Either the month is still a **preview** (click **＋ Create salary run** first) or the run is
**Finalised** and locked.

**Why didn't an advance reduce this month?**
Advance repayments are booked when the month's salary run is **finalised**, not when the run is
created.

**I see "You do not have permission to view HR data."**
You are signed in with a login other than HR or Super Admin.

**A department I used to pick has disappeared.**
The Super Admin retired it. Existing employees show it as "(retired)"; choose an approved
department on the next save.

## Related guides

- [Getting started](getting-started.md)
- [Super Admin](superadmin.md) — Drop-down selections, user management
- [Operations / Superstar](operations-superstar.md) · [Purchase](purchase.md) · [Sales](sales.md)
- [Planning](planning.md) · [Stores](stores.md) · [QC / JSS](qc-jss.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
