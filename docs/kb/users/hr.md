# HR guide

## Who this is for

- **HR login** (role `hr`) — the person who keeps employee records, marks attendance, pays the
  monthly salaries, pays PF / ESI / PT, and records advances, APB, increments, leave and exits.
- **Super Admin** — sees the same screen from the **👥 HR Dashboard** tab in the main menu, plus
  one more tab, **🎯 Employee scores** (see [Employee scores](#-employee-scores-super-admin-only)).
  The Super Admin is also the only person who can create departments and designations (see
  [Departments and designations](#departments-and-designations)).

Nobody else can open HR. The server refuses HR data to every other login, so even a direct link
shows *"You do not have permission to view HR data."*

**Dates** are shown and typed as **DD/MM/YYYY** (day, month, year) all through HR and the task
pages. Type the date (the slashes go in by themselves: `24122026` becomes `24/12/2026`) or click
📅 in the box to pick it from a calendar.

## How to sign in and where you land

1. Sign in on the **Sign in to Bloomflex** page with the username and password you were given.
2. On your **first sign-in** (or after an administrator has reset your password) you are asked to
   **Choose a new password** before you can continue: enter the **Current password**, a
   **New password** and **Confirm new password**. The new one must be different from the old one.
3. You land on **Human Resources**. The HR login has no other menu tabs — everything is on this one
   page, split into ten tabs across the top. If HR's own login is linked to an employee record,
   a **✅ My tasks** button at the top opens HR's own task page (see the [Tasks guide](tasks.md)).

Forgot your password? There is no self-service reset — the **Forgot password?** link tells you to
contact an administrator (the Super Admin resets it under Dashboard → Users & Access).

## The HR tabs

| Tab | Use it to |
|---|---|
| 📊 **Overview** | See every active employee at a glance, who is due an appraisal, and birthdays / work anniversaries coming up |
| 👥 **Employee details** | Add and edit employees, the gross-based salary, PF / ESI numbers and documents |
| 🗓 **Attendance** | Mark each day of the month: present, absent, leave, canteen and OT hours |
| 💰 **Salary processing** | Work out and pay the month's salaries, download the bank letter, pay APB, record advances, set guest-house and canteen rates and holidays |
| 🧾 **Salary slips** | View and print the computer-generated pay slip of every paid salary |
| 🏛 **HR Statutory Compliances** | See PF, ESI and PT owed month by month, mark them paid, download the statements |
| 📈 **Increments & Bonus** | Record salary revisions |
| 🌴 **Leave details** | Book leave; add CL / EL / comp offs; see every balance; maintain leave types |
| ✅ **Tasks** | Give each employee their checklist tasks — what, how (proof), how often, by when |
| 🛠 **Admin details** | Mark employees as left with the exit checklist and letters (or current again); see the HR audit log |
| 🎯 **Employee scores** | *Super Admin only* — everyone's task and 12-week goal scores |

---

## 📊 Overview

The landing tab. It lists **active employees only** (people who have left are not shown) with
Department, Designation, Reporting manager, Official phone, Office location, Date of joining,
**With us for**, **Last appraisal** and **Next appraisal due**.

- The next-appraisal column turns amber when it is **30 days or less** away and red when it is
  overdue (*"N days overdue"*).
- Use the search box to find someone by name, code, department, designation, manager or location.
- **↻ Refresh** re-reads the list.
- **Coming up this week** (above the list) shows a chip for every birthday and work anniversary in
  the next 7 days, for example *Asha Rao — 4 years with us in 5 days (29/12/2026)*. It is hidden
  when there is none.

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
5. **Salary details** — everything starts from the **actual gross salary**:
   - **Actual gross salary \*** (a month), **Special allowance**, **Cash part — monthly** (the part
     paid by hand, not to the bank — a fixed amount, paid in full every month) and **Hired for (hours a day)** (used for OT).
   - The grey **breakdown** under them fills itself in: **Actual basic** = 50% of the gross,
     **Actual HRA** = 40% of the basic, **Actual conveyance** ₹800 and **Actual medical** ₹700 up to
     a ₹21,000 gross (₹1,600 and ₹1,250 above), **Actual other** = the rest, then **Actual gross**,
     **Special allowance** and **Actual net salary** = gross + special.
   - **APB (a year)**, **APB to be paid** (**Once** or **Twice** — twice means two halves) and the
     **APB payable month(s)**.
   - **Stays in the company guest house** (Yes / No — the rent of their work location is deducted
     every month), **PF applies**, **ESI applies** and **PT applies** (each Yes / No; Yes unless
     changed). With **No**, that deduction is not taken and the employee is left off its statement.
   - **TDS a month (if in a tax bracket)** and **OT rate per hour (optional)** — left blank, the OT
     rate is (gross + special) ÷ days in the month ÷ hours a day, and the box shows that figure.
   - **UAN number (PF)**, **PF member ID** and **ESI number** — they print on the pay slip and the
     statutory statements. The **UAN** is the employee's own 12-digit PF number that stays with them
     from job to job. The **PF member ID** is the PF account number EPFO gives them at Bloomflex (for
     example *TS/HYD/0012345/000/0000123*); it prints as **PF NO** on the salary slip. Leave it blank
     if you only use the UAN.
   - An employee saved before December 2026 may only have the old CTC. The form says so; enter the
     gross to start paying them through Salary processing.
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

The Super Admin (also while viewing the app as HR) sees one more box on a new employee:
**12-week goal (Super Admin)** — tick **Eligible for a 12 week goal** and pick the **Start date**.
It is saved with the employee, and their task page then shows the 12-week score next to the task
score.

Once the employee is saved, two more sections appear on their form:

- **Task page login** — the login that opens the employee's own task page.
  - **New login**: type a login name and a first password (at least 6 characters) and click
    **Create login**. The employee must choose a new password at the first sign-in. These logins are
    listed under **Users & Access → 🧑‍💼 Created by HR**.
  - **Sales and Marketing staff** (a department whose name has *Sales* or *Marketing* in it) get a
    **New sales login** instead: it is added to the **Sales Users** table, the employee signs in on the
    normal login page with it, sees their leads, and their tasks under **✅ My tasks** in the top bar.
    **Existing login** can also link a sales user that is already there (type its login name).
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

**Comp offs** — on a saved employee, under the task page login:

- **Given**, **Taken** and **Available** comp offs. The **Available** number (and **📄 Remarks / print**)
  opens the comp-off sheet: the employee's name, ID, department, designation and reporting manager,
  every comp off with the **day worked**, the **remarks** HR entered, when and by whom, and every comp
  off taken. **🖨 Print** prints it.
- **＋ Give a comp off** — the **Day worked** (a weekly off or holiday, not a future day), the **Days**
  (half days allowed) and the **Remarks** (required — what the day's work was).
- **✕** on a line removes a comp off (not once it has been taken).

The employee list shows Leaves remaining, **Gross**, **Actual net** (*not set* when only the old CTC
is on file), Monthly cash, APB, whether Aadhaar / PAN are on file, Previous employment and Status.

---

## 🗓 Attendance

One grid per month: a row for every employee, a column for every day. Each employee's **weekly off**
(set per unit — Sunday unless HR changes it) and the holidays are shaded; days before joining or
after leaving are hatched. Pick the **month**, and narrow the rows by unit, department or name.
**📅 Weekly offs & holidays** opens the weekly off of each unit and the holiday list (the same as
Salary processing → Pay settings); the grid redraws when they change.

**Marking a day**

1. Click a day. A bar opens above the grid with **P** (present), **A** (absent), **CL**, **EL**,
   **CO** (comp off), **LOP** (loss of pay) and **✕** (clear), a **canteen** tick and an **OT hours**
   box. The canteen can be ticked on **any day** — also on leave, absent and off days, for people who
   live in the company accommodation and eat there. OT counts only on a day present.
2. The keyboard works too: **P**, **A**, **C** (canteen on / off), **Del** (clear) and the arrow keys
   to move.
3. Changes show at once but are **not saved** until you click **💾 Save (N)**; **Discard** throws them
   away.

**Row tools** — **✓ Mark unmarked working days present** fills every empty working day of the month
(or one row) with P; **🍽 Canteen on every present day** ticks canteen on every P; **No canteen this
month** clears every canteen tick of the row.

**The totals** at the end of each row: **Paid** days, **P**, **Leave**, **LOP**, **Canteen**,
**OT h** and **Unmarked**. Unmarked working days have a dashed outline and count as loss of pay until
they are marked.

**Leave on the grid is real leave.** A CL / EL / CO / LOP put on the grid books a one-day leave on
**Leave details** (and the balance drops); leave booked on Leave details shows on the grid by itself,
so a day is never counted twice. A leave of more than one day can only be changed on Leave details
(its canteen ticks can still be set on the grid). No leave is needed on a weekly off or holiday.

**Working on a weekly off or holiday** — mark the day **P** and save. The bar then offers **Worked on
the weekly off — ＋ Give comp off**: give the days and the remarks, and the comp off is added (the
day shows a small **CO**, and the bar says **Comp off given ✓**). It is taken later — usually in the
next week — as a **CO** day on the grid or on Leave details.

Once a salary is paid, that employee's row for the month is **🔒 paid** and cannot be changed — a
paid slip must match the attendance it was paid on. To correct it:

- **Whole month** (for example after a trial payroll run): the yellow note above the grid says how
  many employees are paid. Click **🔓 Reopen &lt;month&gt; for editing** and confirm — every payment of
  the month is taken back, the rows open, and the salaries are worked out again from the attendance.
- **One person**: select a day on their row and click **🔓 Undo the payment to edit**.

Then pay the salaries again under **Salary processing**. Both are refused while PF, ESI or PT for that
month is marked paid — the message names which; take it back first on **HR Statutory Compliances**
(the **✕** on its chip).

---

## 💰 Salary processing

Four buttons at the top: **Salary processing**, **APB**, **Advances** and **Pay settings**.

### Salaries for the month

Pick the **month**. Every current employee's salary is worked out from the attendance grid and the
employee form, the way the November 2026 payroll workbook does it:

- **Paid days** = days present + weekly offs / holidays + paid leave. Absent days, LOP and unmarked days
  are loss of pay.
- **Earned** = the actual salary × paid days ÷ days in the month, part by part (basic, HRA, …).
- **OT** = OT hours × the OT rate. **Arrears** (typed in) are added.
- **Deductions**: PF (12% of the earned basic, capped at a ₹25,000 basic, when PF applies), ESI
  (0.75%, for a gross up to ₹21,000, when ESI applies), PT (₹0 up to ₹15,000, ₹150 up to ₹20,000,
  ₹200 above, when PT applies), canteen
  (canteen days × the employee's share of a meal), guest-house rent, the advance instalment and TDS.
- **Net salary** = earned + OT + arrears − deductions. The **cash part** is paid by hand; the rest
  goes to the bank. The cash part is **fixed per month**: it is paid in full however many days
  are paid, and is only left out in a month with no paid day at all.

The tiles at the top show **Employees**, **Net salary (all)**, **Ticked to pay** and **Statutory
deducted** (PF / ESI / PT). Filter by unit, department, name and **Paid and unpaid / Unpaid only /
Paid only**.

**HR's inputs on the line** — **Advance**, **TDS** and **Arrears** boxes. Leave a box empty to use the
default (shown in grey: the advance instalment, the TDS on the employee form, no arrears); type a
figure to change it for this month. Click away to save.

**Warnings** (⚠ under the name) — for example *No gross salary on the employee form*, *N working days
not marked on the attendance grid*, *No bank account — not in the bank report*, or an advance more
than what is still owed. A salary with no gross, deductions above the salary or a month still to
come cannot be ticked.

A month is paid on the salary in force on its last day, while the employee form shows the salary in
force today. When the gross was entered on a salary dated after the month (for example, the first
salary is dated the day it was saved if the form had no joining date yet), the month uses that gross
and says so: *Gross taken from the salary dated …*. Check the figure before paying; the dates are under
Increments & Bonus → History.

**Paying**

1. Tick the salaries to pay (the box at the top ticks every one that can be paid).
2. Click **Pay N salaries**. In the dialog set **Paid on** and **Pay from our CC account (for the
   letter)** — the account is remembered on this computer.
3. Click **🏦 Pay and download the bank letter**. The salaries are frozen as paid, the advance
   instalments are booked, and the **Bank Sheet** Excel downloads: the letter to the bank with every
   bank-paid employee's ID, name, beneficiary (account holder) name, account, IFSC, branch, monthly
   gross salary and the amount paid, and the totals.

A paid line shows **✓ Paid &lt;date&gt;**; it no longer moves if attendance, rates or holidays change.
**⬇ Bank letter (paid)** downloads the letter again for a paid date. **Undo** takes a payment back
(and the advance instalment with it); **↩ Undo all payments** takes back every paid salary of the
month at once (a trial run). Both are refused once PF, ESI or PT for that month is marked paid.

**Downloads** — **⬇ Salary sheet** (the full sheet in the workbook's columns), **⬇ Cash sheet** (the
cash parts to hand over). Click a name to see that employee's **pay slip**.

### APB

**Annual performance bonus — &lt;year&gt;** lists everyone with an APB on their salary: the **APB**,
how it is **Paid in** (once, or two halves in the chosen months), **Paid**, **Balance** and **Due
now**. To record a payment, check the amount (it starts at what is due), choose **Bank** or **Cash**
and the month, and click **Record**. A payment shows as a chip; **✕** on it removes it. What is paid
comes off the balance, and the APB can never be overpaid. **⬇ APB sheet** downloads the year.

### Advances

1. Under **Record a salary advance** choose the **Employee**, enter **Advance taken**,
   **To be repaid in (instalments)**, **Taken on** and an optional **Advance note**.
2. Click **＋ Record advance**. The amount must be more than zero and instalments at least 1.
3. The **Advances** list shows Current gross, Advance taken, To be repaid in (editable), Per month,
   Repaid, Balance, **Balance instalments** and Status.

The instalment is deducted on the month's salary line (change it in the line's **Advance** box) and
booked against the advance **when the salary is paid**.

### Pay settings

- **Weekly off, guest house and canteen — per unit**: for each work location, the **weekly off**
  (click the days, up to 3; Sunday unless changed), the **guest-house rent a month**, the **meal
  cost** and the **employee pays** % — the per-meal employee and company parts show beside them.
  Click **💾 Save** on the row. A weekly off is a paid day off for everyone at that unit; leave booked
  over it does not count it. Changing it changes the grid of months not yet paid; paid salaries stay
  as they are.
- **Holidays**: add a date and a name, or **✕** to remove one. Holidays are paid days off for
  everyone, like the weekly off, and are not counted inside a leave.

---

## 🧾 Salary slips

**Salary slips — &lt;month&gt;** lists every paid salary of the month with payable days, earnings,
deductions, net pay and the paid date. **View** opens the slip; **🖨 Print** prints one;
**🖨 Print N slips** prints them all, one per page.

The slip follows the company's format: BLOOMFLEX PVT.LTD and the address, *SALARY PAY SLIP
&lt;MONTH-YEAR&gt;*, the employee's details (ID, designation, department, joining date, bank, ESI no,
PF no, UAN, account number), the days (total, leave, LOP, payable, OT hours), the earnings and
deductions table, the net pay in figures and words, and *This is a computer-generated pay slip and
needs no signature.* Salaries not paid yet have no slip — the list says how many.

---

## 🏛 HR Statutory Compliances

**HR statutory compliances — &lt;year&gt;** shows, for each month, the PF (employee 12% + employer
13%), ESI (0.75% + 3.25%) and PT on the salaries paid, and the tiles show what is **still to pay**
for each.

1. Click **Mark paid** under PF, ESI or PT. The amount owed is filled in; enter the **date** and the
   **challan / reference** and save.
2. The month then shows **✓ Paid &lt;date&gt; · &lt;reference&gt;**; **✕** takes the latest payment back.
3. If a salary for that month is paid **after** PF / ESI / PT was paid, the extra owed shows as
   **Pay the rest ₹N**.

**Statements** opens the month's per-employee figures (UAN / ESI number, earned basic and gross, PF,
EPS, employer shares, ESI, PT, paid days and NCP days); **⬇ EPF · ESI · PT sheets** downloads them
as Excel.

---

## 📈 Increments & Bonus

Two buttons switch between **Increments** and **Bonus**.

### Increments

1. In the **Increments** list, click **✎ Edit** on an employee.
2. The **Increment — &lt;name&gt;** card shows their Designation, joining date and joining gross, and
   last increment amount and date, with a **Current** and **Revised** column for the **Gross
   salary**, **Special allowance**, **APB** and **Cash part**.
3. Enter the revised figures, **Revised salary effective from \*** (required) and optionally
   **Next increment due on**. The line under the card says the increment, for example
   *Increment: ₹2,000 a month on the gross.*
4. Click **💾 Save**. The revised gross must be more than zero.

From the effective date the revised salary is the one Salary processing uses. Click **History** on
any row to see the employee's full **Salary history** (each revision, its effective date, gross,
APB, cash and increment).

### Bonus

The **Annual bonus** table is from before December 2026: its paid figures came from the old salary
runs and no longer change. The annual performance bonus (APB) on each salary is now paid under
**Salary processing → APB**.

---

## 🌴 Leave details

HR books leave directly — employees do not apply.

### The leave list

**Leave details — current employees** lists everyone who has not left, with **Leaves available**,
**Total leaves**, **CL available**, **EL available**, **Comp offs** available (click the number for the
comp offs with HR's remarks — printable) and **Loss of pay** taken this year (the leave
year is the calendar year). An employee with no CL / EL split yet shows *not set*; the yellow bar
under the list can give all of them a default (for example 12 CL and 15 EL a year) in one go — each
can still be changed on Employee details.

### Book leave

1. Select the **radio button** next to the employee. The **Book leave — &lt;name&gt;** card at the top
   shows their balances.
2. Set **From** and **To**, pick **Casual leave**, **Earned leave**, **Comp off** or **Loss of pay**,
   and an optional **Reason**. **Comp off available** opens the comp offs with HR's remarks.
3. The card counts the **working days** (the employee's weekly off and the holidays are not counted)
   and warns in red when the days are
   more than the CL / EL left — book the rest as earned leave or loss of pay. Loss of pay has no cap.
4. Click **💾 Save leave**. The balances in the list update at once.

The days on booked leave are left out of the employee's task score, and their tasks go to their
**peer** for those days.

### Leave additions — casual leave, earned leave, comp off

CLs and ELs on top of the yearly entitlement, and comp offs for a weekly off or holiday worked (a comp
off can also be given on Employee details or straight from the attendance grid):

1. Choose the **Employee** — their CL, EL and comp off available show under the form.
2. Pick **Casual leave**, **Earned leave** or **Comp off** and the **Days** (half days allowed).
3. For CL / EL set **Added on** (they count for that calendar year) and an optional note; for a comp
   off set the **Day worked (weekly off / holiday)** and the **Remarks** (required). Click **＋ Add**.

**Added so far** lists every addition with who added it; **✕** removes one. A comp off stays until
it is taken.

### Leave taken

**Leave taken this year** lists every booking (pick an employee to see only theirs). **Cancel** on a
booking gives the days back. **⬇ Download for signature** exports the list for the reporting manager
to sign. Requests made under the old apply-and-approve flow, if any are still waiting, show in
**Requests waiting for a decision** with **Approve** / **Reject**.

### Leave types

At the bottom of the tab, **Leave Types** lists each type with its **Default days** and whether it is
**Active**. Casual Leave, Earned Leave, Comp Off and Loss of Pay are the four the booking card and
the attendance grid use.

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
2. Select the **Left** radio button. The **Mark as left — &lt;name&gt;** checklist opens. If the employee
   is still someone's **reporting manager** or **peer**, or a sales person who still holds **leads**, a
   pop-up first lists them — they must be handed over before the employee can be signed off.
3. Set the **Last working day** (defaults to today). **Total experience** is worked out for you.
4. Pick a **Reason** (for example *Served notice period*, *Absconding*, *Asked to leave*).
5. **Equipment — returned?** — a **Yes / No** for every item on the employee's form.
6. **Soft assignments — disabled?** — a **Yes / No** for every email ID and login.
7. **Tasks** — every live task of the employee must go to someone: pick a current person of the
   **same department** for each (different tasks may go to different people), or **✕ Stop this
   task**. If nobody else is in the department, stop the tasks or move them from the Tasks tab first.
8. **Reporting manager for** — for each person who reports to the employee, choose who they report to
   now (the same people offered as reporting manager on Employee details).
9. **Peer for** (highlighted) — for each person the employee covers on leave, choose a new peer from
   their department, or **No peer for now**.
10. **Sales leads and follow-ups** (sales staff only) — every lead the employee owns, one line per
    lead and category, with the stage and the next follow-up (red when it is overdue). Pick another
    active sales person for each line, or use **Give all leads to** and change only the exceptions.
    Each lead's follow-ups go with it.
11. Click **Confirm — mark as left**. It refuses while a reason, a task, a reportee, a peer link or a
    sales lead is still open. The new reporting managers and peers are saved on those employees, the
    leads move to the people you picked, and the employee's sales login is closed (status *Left*).

If the employee had their own task-page login (role *Employee*), it is switched off. A shared login
that was only linked (for example a manager's) is left as it is.

A sales employee whose sales login was never linked on Employee details is matched by name. If no
sales user matches, the checklist says so: check **Sales Users** for any leads still in their name.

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

## 🎯 Employee scores (Super Admin only)

Every current employee with their **Live tasks**, task score **This week** and **Till date**, and the
12-week goal score this week and overall. On-time % is the score — green 90 and above, orange
75–89, red below 75. Select an employee to see and change their tasks. (This was the Employees tab
under Dashboard; it moved here in December 2026.)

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

**A salary can't be ticked to pay.**
Read the ⚠ under the name: usually there is no gross on the employee form, or the deductions are
more than the salary. A month that has not started cannot be paid.

**The salary looks low — paid days are short.**
Working days not marked on the attendance grid count as loss of pay. Mark them (or use
**✓ Mark unmarked working days present**) and the line updates.

**I need to change a paid salary.** / **The attendance is locked after a payroll run.**
Click **Undo** on the line (or **🔓 Reopen &lt;month&gt; for editing** on the Attendance grid for the whole
month), fix the attendance or inputs, and pay it again. Undo is refused once
PF, ESI or PT for that month is marked paid — take that payment back first on HR Statutory
Compliances.

**Why didn't an advance reduce this month?**
The advance instalment is booked when the salary is **paid**, not before.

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
- [Super Admin](superadmin.md) — Drop-down selections, user management, the HR Dashboard
- [Operations / Superstar](operations-superstar.md) · [Purchase](purchase.md) · [Sales](sales.md)
- [Planning](planning.md) · [Stores](stores.md) · [QC / JSS](qc-jss.md) ·
  [FG, Account and Dispatch](fg-account-dispatch.md) · [Scrap](scrap.md)
- [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
