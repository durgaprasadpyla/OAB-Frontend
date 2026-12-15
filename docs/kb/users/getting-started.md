# Getting started with the BloomFlex OAB app

This guide is for **everyone who uses the app**. It explains how to sign in, what to do the first time, which login you have and where it takes you, and the few habits that apply to every screen.

---

## 1. Signing in

There is one sign-in screen for everybody, titled **Sign in to Bloomflex**. Staff logins and Sales Rep logins both use it. You do not have to choose which kind you are. The app tries your details as a staff login first, then as a Sales Rep login.

1. Open the app in your browser. If you are not signed in, you land on the sign-in screen.
2. Type your **Username** and **Password**.
   - The eye icon in the password box shows or hides what you typed.
   - Tick **Remember me** if you want the app to fill in your username next time on this computer. It remembers only the username, never the password.
3. Click **Sign In**. While it works, the button reads **Signing in…**.
4. The app takes you straight to your login's own start page. See the [roles table](#3-roles-who-is-who-and-where-you-land).

**If it fails:** the message reads **Invalid username or password**. It says the same thing whether the username or the password is wrong. Check Caps Lock and try again.

**Forgot password?** Clicking this link does not send an email. It shows: *"Passwords are reset by an administrator — please contact them."* Ask your Super Admin to reset it. See [section 2](#2-first-sign-in-and-changing-your-password).

> A disabled account cannot sign in. If your details are correct but you still cannot get in, ask the Super Admin whether your login is active.

---

## 2. First sign-in and changing your password

### Forced password change

The app makes you choose a new password the **first time you sign in**, and again **after an administrator resets your password**. Until you do this, a box titled **Choose a new password** covers the whole app and nothing else can be used.

1. **Current password**: the password you just signed in with (the one you were given).
2. **New password**: at least **8 characters**, and different from the current one.
3. **Confirm new password**: type the new password again.
4. Click **Update password**. The box closes and you continue to your start page.

The app checks for these problems:

| Message | What to do |
|---|---|
| Enter your current password. | Fill in the first box. |
| New password must be at least 8 characters. | Choose a longer password. |
| New password must be different from the current one. | Pick something new. |
| The two new passwords do not match. | Re-type the confirmation. |
| Current password is incorrect | The first box does not match what you signed in with. |

### Changing your password later

There is no "change my password" button on the normal screens. To change it:

1. Ask the Super Admin to **Reset PW** for your login (in their Users screen).
2. Sign in with the password they give you.
3. The **Choose a new password** box appears. Set your own password as described above.

Sales Rep logins are managed separately by the Sales Admin. See [sales.md](sales.md).

---

## 3. Roles: who is who and where you land

Each login has one **role**. The role decides which screens you see and what you may change. The app also checks your permissions on the server, so hiding a screen is not the only protection.

Your role's name shows in the top bar, either as the workspace name (for example *Stores*, *Production Planning & Control*) or next to your username.

| Role (as shown in the app) | Who it is for | You land on | Read this guide |
|---|---|---|---|
| **Super Admin** | Owner / system administrator: sees everything, sets up masters, users, prices | New PO (main workspace) | [superadmin.md](superadmin.md) |
| *(no label)*, the "Superstar" operator | Order desk: enters POs and sale orders and keeps the OAB up to date | New PO (main workspace) | [operations-superstar.md](operations-superstar.md) |
| **Purchase Admin** | Purchase head: purchase dashboard, suppliers, item master, plus order-desk screens | New PO (main workspace) | [purchase.md](purchase.md) |
| **Purchase** | Purchase staff: raise, track and close purchase orders | Purchase | [purchase.md](purchase.md) |
| **Sales Admin** | Head of sales: leads, customers, reps, targets, projections | S Dashboard | [sales.md](sales.md) |
| **Quotation Desk** | Prepares and prices quotations | Quotation Desk | [sales.md](sales.md) |
| **Sales Rep** | Field sales (separate rep login) | Rep portal | [sales.md](sales.md) |
| **HR** | Human resources: employees, payroll, advances | HR | [hr.md](hr.md) |
| **Planning** (PLAN) | Readiness gatekeeper: marks sale orders Ready to Plan, checks and allocates material | Planning — Ready to Plan | [planning.md](planning.md) |
| **PPC** | Production Planning & Control: plans machines and shifts | PPC dashboard | [planning.md](planning.md) |
| **Production** (Plant Manager, "PM") | Runs the plant: printing progress, today's plan, material | Production (Printing Progress) | [planning.md](planning.md) |
| **MIS** | Records actual output, wastage and times, and watches status | MIS — Production Status | [planning.md](planning.md) |
| **Planner** | Machine planner (weekly and daily boards) | Weekly Planner | [planning.md](planning.md) |
| **Plant** | Production floor supervisor | Production Floor | [planning.md](planning.md) |
| **Stores** | Stores desk: stock, GRNs, issues and returns | Stores | [stores.md](stores.md) |
| **QC** | Quality: specifications, route and BOM, CSA | QC / Spec Entry | [qc-jss.md](qc-jss.md) |
| **JSS** | Edits job specifications (JSS) only | JSS Editor | [qc-jss.md](qc-jss.md) |
| **FG — Others** (U1) | Books finished goods for all non-StayFresh jobs | FG Entry | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **FG — StayFresh** (U2) | Books finished goods for StayFresh jobs | FG Entry | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **Account** | Raises invoices | Invoice | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **Dispatches** | Works the invoices Account raises (Not Opened → opened) | Dispatches | [fg-account-dispatch.md](fg-account-dispatch.md) |
| **Scrap** | Records scrap buyers, daily scrap price and scrap sales | Scrap | [scrap.md](scrap.md) |

If you type the address of a screen your role cannot use, the app takes you back to your own start page.

### The Operations workspace

Most production-side logins also have an **⚙ Operations** link in their top bar. Operations is the newer, step-by-step workspace that runs from JSS through production orders, QC and stock to dispatch and invoicing. Each login sees only its own pages there. The guides for each role describe the Operations pages that role uses.

The Operations page menu on the left starts **collapsed** to a strip of icons, so the page itself gets the room. Move the mouse onto the strip to open the full menu; it folds away again once you have picked a page and moved off it. Click **»** at the top of the menu to keep it open (**«** collapses it again); your browser remembers the choice. On a phone or a narrow window the menu is a single **☰** bar showing the page you are on; tap it to see every page.

### Super Admin "view as role"

A Super Admin's username badge in the top bar is also a menu. Choosing a role from it shows the app **as that role would see it**, which is useful for checking what a user sees. This changes only what is displayed. The Super Admin keeps their own permissions, and the choice applies only to that browser tab. To go back, choose Super Admin again. See [superadmin.md](superadmin.md).

---

## 4. Signing out

Click **Sign Out** at the top right (on the Scrap screen the button reads **Logout**). You return to the sign-in screen.

The app may also sign you out by itself when your session expires. You then land on the sign-in screen and simply sign in again. Unsaved typing on the screen you were using is lost, so save your work regularly.

---

## 5. How the screens work (conventions)

**The top bar**
- **Main workspace** (Super Admin, Superstar, Purchase Admin): a tab bar (New PO, Stay Fresh OAB, Others OAB, Daily Update, …) plus a sync indicator:
  - **☁ Synced**: everything you changed is saved.
  - **⏳ Syncing…**: a save is in progress. Wait before closing the tab.
  - **⚠ Sync error**: the last save failed. Do not assume your change is stored. Refresh and check.
  - **⬇ Backup** downloads an Excel copy of both OAB sheets.
- **Single-purpose logins** (Stores, PPC, MIS, …): the workspace name at the top, and a row of links if the login has more than one screen.

**Saving**
- Most actions save on their own when you click the action button (for example **Assign**, **Save**, **Record**).
- Some screens have an explicit **Save Changes** or **💾 Save** button and show **⚠ Unsaved changes** until you click it.
- A green bar means success. A red bar explains what was refused and why. Read it, because it usually tells you exactly what to fix.

**"This data was changed elsewhere"**
If someone else saved the same data while you were editing, a yellow bar appears: *"⚠️ This data was changed elsewhere and has been reloaded. Review the latest values and save your change again."* Your change was **not** saved. Check the latest figures, make your change again, and save.

**Greyed-out buttons**
A greyed-out button means a condition is not met yet. Common reasons: nothing is selected, or a required field is empty. Hover over the button, because many show a tooltip saying why.

**Lists, filters and exports**
- Search boxes and filter drop-downs only change **what you see**. They never delete or change data.
- **⬇ Excel** / **⬇ PDF** buttons download what is currently on screen. Where a filter is on, usually only the filtered rows are downloaded.

**Numbers**
- Amounts and quantities use Indian grouping (1,00,000).
- Roll and film quantities are in **metres** unless a column says Kg.

---

## 6. After an update: do a hard refresh

When a new version of the app is released, your browser may keep showing the old one from its memory. You might then see old screens, missing buttons or "nothing happens" clicks. Do a **hard refresh**:

| Computer | Keys |
|---|---|
| Windows / Linux (Chrome, Edge, Firefox) | **Ctrl + Shift + R** (or **Ctrl + F5**) |
| Mac | **Cmd + Shift + R** |

If that does not help, sign out, close every tab of the app, open it again and sign in.

---

## 7. Where to go next

- Open the guide for your role from the table in [section 3](#3-roles-who-is-who-and-where-you-land).
- Terms such as OAB, SO, JSS, BOM, GRN and FG are explained in the [glossary](../glossary.md).
- If something is not working, see [troubleshooting](../troubleshooting/README.md).

**Related guides:** [superadmin.md](superadmin.md) · [operations-superstar.md](operations-superstar.md) · [purchase.md](purchase.md) · [sales.md](sales.md) · [hr.md](hr.md) · [planning.md](planning.md) · [stores.md](stores.md) · [qc-jss.md](qc-jss.md) · [fg-account-dispatch.md](fg-account-dispatch.md) · [scrap.md](scrap.md) · [Glossary](../glossary.md) · [Troubleshooting](../troubleshooting/README.md)
