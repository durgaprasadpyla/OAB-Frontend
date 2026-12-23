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
   page, split into seven tabs across the top. If HR's own login is linked to an employee record,
   a **✅ My tasks** button at the top opens HR's own task page (see the [Tasks guide](tasks.md)).

Forgot your password? There is no self-service reset — the **Forgot password?** link tells you to
contact an administrator (the Super Admin resets it under Dashboard → Users & Access).

## The seven HR tabs

| Tab | Use it to |
|---|---|
| 📊 **Overview** | See every active employee at a glance and who is due an appraisal |
| 👥 **Employee details** | Add and edit employees, salary structure and documents |
| 💰 **Salary & advances** | Run monthly salaries, export the bank sheet, record advances |
| 📈 **Increments & Bonus** | Record salary revisions; set each person's annual bonus |
| 🌴 **Leave details** | Book casual / earned leave or loss of pay; see every balance; maintain leave types |
| ✅ **Tasks** | Give each employee their checklist tasks — what, how (proof), how often, by when |
| 🛠 **Admin details** | Mark employees as left with the exit checklist and letters (or current again); see the HR audit log |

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
   Address. Instead of one "Number of leaves" there are two: **Casual leaves (CL) a year** and
   **Earned leaves (EL) a year**.
3. **Bank details**: Account name, Account number, IFSC code, Bank branch.
4. **Position**:
   - **Department** — only the departments the Super Admin has approved are offered (production
     departments plus the HR-only ones such as Accounts or Billing).
   - **Designation** — the list refreshes itself when you click into it, so a designation the
     Super Admin has just enabled shows up without reloading the page.
   - **Reporting Manager** — only people from a management or office department (any department
     whose name contains *Management*, *Office*, *Admin* or *Director*, and the HR-only departments),
     plus the supervisors / heads of the employee's own department. Helpers and operators are never
     offered.
   - **Peer (covers tasks on leave)** — a current employee of the **same department**. While this
     employee is on booked leave, their checklist and delegated tasks show on the peer's task page
     as *Covering for &lt;name&gt;*. Pick the department first.
   - **Employment Type**, **Work Location** (closed lists), **Previous employment**, **Remarks**.
5. **Salary details**: CTC, Monthly cash, APB, **APB payout in** (1 month / 2 months),
   **APB month 1** (and **APB month 2** if paid in two parts), ESI, PF, PT, Insurance, Take-home.
   - **Take-home fills itself in** as CTC − APB − monthly cash − ESI − PF − PT − insurance. You may
     overwrite it.
6. **Documents**: four upload fields — **Aadhaar card**, **PAN card**, **Previous employment
   letters**, **Previous bank statements**. Files picked before the employee is saved are uploaded
   automatically as soon as you save. A ✓ shows once a document is on file; use **View** to open it
   or **✕** to remove it.
7. **Equipment assigned**: tick **Laptop**, **Mobile phone**, **Keypad phone**, **Printer** or
   **Others**. A ticked item gets a box for the model / serial number (for **Others**, say which
   item — this is required). **＋ another** adds a second one of the same kind.
8. **Soft assignments**: **Email ID**, **OAB tool access** and **Any other login** (for example a
   Tally user) — plain text, whatever was given to the employee.
9. Click **💾 Save Employee**. The message *"Employee added as &lt;code&gt;"* confirms the new
   employee code.

Once the employee is saved, two more sections appear on their form:

- **Task page login** — the login that opens the employee's own task page.
  - **New login**: type a login name and a first password (at least 6 characters) and click
    **Create login**. The employee must choose a new password at the first sign-in.
  - **Existing login (e.g. a manager's)**: type the login name of an account that already exists
    (for example the Plant Manager's) and click **Link** — that login then also gets a
    **✅ My tasks** button.
  - **Unlink** removes the link (the login itself stays).
- **12 week goal** (Super Admin only) — tick **Eligible for a 12 week goal**, set the **Start
  date** and click **Save**. The employee then gets a **🎯 12 week goal** tab on their task page.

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

HR books leave directly — employees do not apply.

### The leave list

**Leave details — current employees** lists everyone who has not left, with **Leaves available**,
**Total leaves**, **CL available**, **EL available** and **Loss of pay** taken this year (the leave
year is the calendar year). An employee with no CL / EL split yet shows *not set*; the yellow bar
under the list can give all of them a default (for example 12 CL and 15 EL a year) in one go — each
can still be changed on Employee details.

### Book leave

1. Select the **radio button** next to the employee. The **Book leave — &lt;name&gt;** card at the top
   shows their balances.
2. Set **From** and **To**, pick **Casual leave**, **Earned leave** or **Loss of pay**, and an
   optional **Reason**.
3. The card counts the **working days** (Sundays are not counted) and warns in red when the days are
   more than the CL / EL left — book the rest as earned leave or loss of pay. Loss of pay has no cap.
4. Click **💾 Save leave**. The balances in the list update at once.

The days on booked leave are left out of the employee's task score, and their tasks go to their
**peer** for those days.

### Leave taken

**Leave taken this year** lists every booking (pick an employee to see only theirs). **Cancel** on a
booking gives the days back. **⬇ Download for signature** exports the list for the reporting manager
to sign. Requests made under the old apply-and-approve flow, if any are still waiting, show in
**Requests waiting for a decision** with **Approve** / **Reject**.

### Leave types

At the bottom of the tab, **Leave Types** lists each type with its **Default days** and whether it is
**Active**. Casual Leave, Earned Leave and Loss of Pay are the three the booking card uses.

---

## ✅ Tasks

The checklist tasks HR gives each employee: **what** is to be done, **how** (the proof of
completion), **how often** and **by when**.

1. Select the employee on the left (the number beside each name is their live tasks).
2. Under **Give a checklist task to &lt;name&gt;** fill in:
   - **What is to be done \*** — for example *Check print registration on the first roll*.
   - **How it should be done — proof of completion \*** — for example *Photo of the first-roll
     print sheet in the Printing WhatsApp group*.
   - **How often \*** — Daily, Weekly, Bi-weekly, Monthly, Bi-monthly, Quarterly, Bi-annually or
     Annually.
   - The **date**: for weekly / bi-weekly it sets the weekday; for monthly and longer it sets the day
     of the month (and for annual, the date of the year). Daily tasks only need the date they start.
   - **Done by (time)** — **mandatory for daily tasks**; for the others, no time means *by the end
     of that day*.
3. Click **➕ Add task**.

The list under the form shows each task with its proof (**How:**), its type (**Checklist**,
**Delegated** or **Delegated ad hoc** — with who delegated it), and **When**: how often, the time it
is due by and the next date it falls due.

Daily tasks fall due Monday to Saturday. **✎ Edit** changes a task — a change of how often, the date
or the time counts from now on, so what was already due keeps its score. **Stop** ends a task (it no
longer falls due). Tasks a reporting manager delegated show in the same list, read-only (the Super
Admin can edit them too).

---

## 🛠 Admin details

### Mark an employee as left — the exit checklist

1. In **Current or left**, find the employee (the dropdown narrows to current only / left only).
2. Select the **Left** radio button. The **Mark as left — &lt;name&gt;** checklist opens.
3. Set the **Last working day** (defaults to today). **Total experience** is worked out for you.
4. Pick a **Reason** (for example *Served notice period*, *Absconding*, *Asked to leave*).
5. **Equipment — returned?** — a **Yes / No** for every item on the employee's form.
6. **Soft assignments — disabled?** — a **Yes / No** for every email ID and login.
7. **Tasks** — every live task of the employee must go to someone: pick a current person of the
   **same department** for each (different tasks may go to different people), or **✕ Stop this
   task**. If nobody else is in the department, stop the tasks or move them from the Tasks tab first.
8. Click **Confirm — mark as left**. It refuses while a reason or a task is still open.

If the employee had their own task-page login (role *Employee*), it is switched off. A shared login
that was only linked (for example a manager's) is left as it is.

### Experience and conduct letters

The **Experience letter** and the **Conduct letter** unlock only when **every** equipment answer and
**every** soft-assignment answer is **Yes**. Until then the checklist shows *🔒 The experience and
conduct letters unlock once every answer above is Yes.*

Things often come back after the last day, so the checklist stays open: in **Left employees**, the
**Exit clearance** column shows *✓ all clear* or *N of M cleared*, and **📋 Clearance & letters**
opens the same Yes / No list. Change the answers and click **💾 Save answers**.

Each letter opens as a printable page on the company letterhead, dated today, with the employee's
name, ID, designation, department, joining date and last working day (the experience letter adds the
total experience) and a blank **signature space** for HR. On the conduct letter choose *good*, *very
good* or *satisfactory*. Use **🖨 Print** or **⬇ PDF**.

To bring someone back, select **Current** on their row.

The **Left employees** card lists everyone who has left, latest first, with last working day,
experience, reason and the exit clearance.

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

**The Reporting Manager list doesn't have the person I want.**
Only management / office people and the supervisors of the employee's own department are offered —
never a helper or operator. Move the manager into a management or office department (or give them a
supervisor / head designation) on their own record first.

**Confirm — mark as left says a task is still open.**
Every live task must be given to someone in the same department or stopped. Pick a name or
**✕ Stop this task** on each task row.

**The letters are greyed out.**
At least one equipment answer or soft-assignment answer is still **No**. Open **📋 Clearance &
letters** once it is back or disabled and change it to **Yes**.

**I see "You do not have permission to view HR data."**
You are signed in with a login other than HR or Super Admin.

**A department I used to pick has disappeared.**
The Super Admin retired it. Existing employees show it as "(retired)"; choose an approved
department on the next save.

## Related guides

- [Getting started](getting-started.md)
- [Tasks and scores](tasks.md) — the employee's task page, reporting managers, the coordinator, 12-week goals
- [Super Admin](superadmin.md) — Drop-down selections, user management, the Employees tab
- [Operations / Superstar](operations-superstar.md) · [Purchase](purchase.md) · [Sales](sales.md)
- [Planning](planning.md) · [Stores](stores.md) · [QC / JSS](qc-jss.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
