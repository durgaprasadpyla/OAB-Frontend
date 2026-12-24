# Tasks, scores and 12-week goals

## Who this is for

- **Employees** with a task-page login (role `employee`, created by HR) — they see only their own
  task page.
- **Reporting managers** — anyone with people reporting to them gets a **👥 My team** tab.
- Any other login that HR has **linked** to an employee record (for example a Plant Manager or HR
  itself) — a **✅ My tasks** button opens the same page.
- **Coordinator** (role `coordinator`) — the colour board of everyone's tasks.
- **Super Admin** — **👥 HR Dashboard → 🎯 Employee scores** for every employee's scores and tasks.

Tasks come from two places: **HR** gives **checklist** tasks (HR → ✅ Tasks, see the
[HR guide](hr.md#-tasks)); the **reporting manager** gives **delegated** tasks, periodic or
**ad hoc** (one time).

## Signing in

HR creates the login on the employee's form (**Task page login → New login**). At the first sign-in
the employee chooses a new password, then lands on **My tasks**. A login that is not linked to an
employee record shows *"Your login is not linked to an employee record yet."* — ask HR to link it.

---

## ✅ My tasks

The top of the page shows **Hello, &lt;name&gt;** and the **score**:

- the big number is **this week's on-time %** — the score;
- beside it, smaller, the **completion %** (*done*);
- for someone on a 12-week goal, a purple box with the **12-week goal score** and the week.

The score is green at **90% and above**, orange from **75% to 89%** and red **below 75%**. Click it
for the breakdown (below).

### Today

Every task due today, with its type (**Checklist**, **Delegated**, **Delegated ad hoc**), how often,
**How:** (the proof of completion expected) and the time it is due by. Click **✓ Done** when it is
done:

- on time — *"Wow you completed this task on time today"* 🎉
- late — *"You completed this task with a delay of N minutes today. Try to complete it on time
  tomorrow."* ⏱

Other cards on the page:

- **🔔 Reminders** — the day before a weekly or longer task: *"Tomorrow you have this monthly task
  due: …"*.
- **Still open from earlier** (red) — earlier tasks not yet done. Closing one now counts as done
  late; once the next one of the same task falls due, the old one stays **Not done**.
- **Coming up this week** — weekly, monthly and one-time tasks due in the next 7 days. Finishing one
  early counts as on time.
- **Covering for &lt;name&gt;** — while a colleague who named you as their **peer** is on booked leave,
  their tasks show on your page and count in your score.

### The score breakdown

Click the score. The breakdown shows four tiles — **On time (score)**, **Done late**, **Not done**
and **Completion** — then blue (completion) and orange (on time) bars per type, and a table:
**Type, Due, On time, Late, Missed, Score**.

Choose the period: **This week**, **Last week**, **This month**, **Last month**, **This year**,
**Last year**, or **From – To…** with your own dates. **◀ / ▶** step a week back or forward.

How it is counted:

| Figure | Is |
|---|---|
| Completion % | tasks done ÷ tasks due |
| On-time % (the score) | tasks done on time ÷ tasks due |
| Done late | Completion − On time |

- Every day of a daily task is one task. Daily tasks fall due **Monday to Saturday**.
- A task with no time is due by the end of its day.
- Tasks the manager **cancelled** and days on **booked leave** are left out.
- A new task does not count backwards — only from the day it was given.

---

## 👥 My team (reporting managers)

**My reportees** lists each person who reports to you with this week's score; click a score for
their breakdown.

To delegate a task:

1. Select the radio button next to the reportee.
2. Fill in **What is to be done**, **How it should be done — proof of completion**, and choose
   **Periodic (repeats)** with **How often**, or **Ad hoc (one time)** with the date it is due.
3. Set the date and **Done by (time)** (mandatory for daily tasks).
4. Click **➕ Delegate task**.

**Tasks I delegated** lists everything you gave, with **Cancel** (and an optional reason). A
cancelled task no longer falls due and is not counted against the employee.

---

## 🎯 12 week goal

Shown only to employees the Super Admin has made **eligible for a 12 week goal** (with a start
date). Week 1 is the week (Monday to Sunday) that holds the start date; the year runs 12 weeks.

- **Goals** — Goal 1, 2, … each **Professional** or **Personal**. Add them under **Add a goal**.
- **Tactics** under each goal — the actions, each due **Every week**, in **Week N**, or daily /
  monthly. Mark the result ones as **LAG** (the win); the rest are lead tactics (the effort).
  A Week-N tactic shows from week N, and carries forward each week until it is answered *Yes*.
- **Goals and tactics can be changed on Mondays only.** On other days the page says so.
- **📝 Score for this week** opens on **Saturday** only: a **✅ Yes / ❌ No** for every tactic due that
  week. The card adds them up — for example *3 of 4 = 75%* — and **💾 Save week score** records it.
- The **12-week score** is the average of the weeks scored. With several goals, a week's score is
  their average. Professional and personal goals are scored apart.
- **Only you see the personal score.** The professional score shows on your main score box and to
  the Super Admin.
- After the 12 weeks, answer **Goal complete? Yes / No** for each goal. The finished year moves to
  **Completed 12-week years** and is kept for the appraisal.

---

## 🚦 Task board (Coordinator)

The coordinator lands on **Task board**: every employee's checklist and delegated tasks from the
last 7 days and the next 3, coloured:

| Colour | Means |
|---|---|
| 🔴 Red | **Delayed — not done**: the due time has passed |
| 🟠 Orange | **Nearing deadline** — due within the next 24 hours |
| 🟡 Yellow | **Due in the next 3 days** |
| 🟢 Green | **Completed** (on time, or how late) |

Click a colour tile to show only that colour. Narrow by **Department**, **Employee**, or search a
task or person. The board refreshes every 2 minutes. HR and the Super Admin can open it too.

---

## 🎯 Employee scores (Super Admin)

**👥 HR Dashboard → 🎯 Employee scores** lists every current employee with **Live tasks**, **This week**
(score and completion), **Till date**, and for those on a 12-week goal **12-week · this week** and
**12-week · overall** (professional goals only). Someone with no task due in a period shows **nothing due**
rather than a score. Checklist tasks show **HR** as the giver; delegated ones show the manager.

Select an employee's radio button to see:

- their scores for this week, last week, this month, last month and till date — click one for the
  breakdown;
- every task they have, HR's and the manager's, with **✎ Edit** (what, how, how often, date, time)
  and **Stop**;
- the 12-week goal: eligibility and start date, the professional score by week, each goal with its
  tactics, and **Lead effort per win** — how many lead tactics were done for each lag (win) done;
- the completed 12-week years, for the appraisal.

## Related guides

- [HR guide](hr.md) — giving checklist tasks, the employee form, booking leave, exits
- [Super Admin](superadmin.md) · [Getting started](getting-started.md) · [Glossary](../glossary.md)
