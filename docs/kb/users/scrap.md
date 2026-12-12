# Scrap — user guide

## Who this is for

The **Scrap** login is for the person who sells the factory's scrap (trim waste, printed waste,
lamination waste, cores, mixed scrap). It keeps three things:

- a list of **scrap buyers**,
- the **rate** each buyer offers per scrap item, day by day,
- every **scrap sale** (quantity, rate, amount, cash or account).

Management reads the same data on the Purchase Admin's **P Dashboard → ♻️ Scrap Details** tab
(revenue, buyers, price-trend chart and sales).

## How to sign in and where you land

1. Sign in on the normal login screen (see [getting-started.md](getting-started.md)).
2. You land on the **Scrap** page. The top bar reads **Bloomflex — Scrap** and has a **Logout**
   button.
3. This login has one page only — there are no other tabs and no Operations workspace link.

Everything is on one scrolling page, top to bottom.

---

## Add Scrap Buyer

1. Fill **Buyer Name \*** (required). Optional: **Contact Person**, **Phone**, **Address**,
   **GSTN**, **Notes**.
2. Click **+ Add Buyer**. Message: **✓ Buyer added.**

Rules:

- The buyer name is required (**Enter the scrap buyer name.**).
- Duplicate names are refused, ignoring capital letters (**"…" already exists.**).
- Each buyer gets a code such as **SB001**, **SB002** … shown next to the name in the directory.

## Set Today's Price

Record the rate a buyer is offering today for an item.

1. Pick the **Buyer**.
2. Pick or type the **Scrap Item** — the list starts with *Trim Waste, Printed Waste, Lamination
   Waste, Core, Mixed Scrap*, plus any item already used. Typing a new name adds it to the list.
3. Enter **Rate ₹ / unit**.
4. Click **Set Price**. Message: **✓ Price updated for {buyer}.**

Rules:

- Buyer, item and a valid rate (0 or more) are required.
- The price is always dated **today**. Setting a price again for the same buyer and item on the
  same day **replaces** that day's rate rather than adding a second one.

## Record Scrap Sale

1. **Date** (defaults to today), **Buyer**, **Scrap Item**.
2. **Quantity**, **Rate ₹ / unit**, **Mode** (**Cash** or **Account**).
3. Check the **Amount** shown beside the button (Quantity × Rate).
4. Click **Record Sale**. Message: **✓ Scrap sale recorded — ₹… (Cash/Account).**

Rules:

- Buyer and item are required; quantity must be greater than 0; rate must be 0 or more.
- Recording a sale also logs its rate as a price point for that date (unless the same rate is
  already recorded), so the price trends stay up to date.
- After saving, the buyer and mode stay selected for the next sale.

## The lists below the forms

| Section | Shows |
|---|---|
| **Today's Buying Prices** | Every rate posted today, by buyer: Buyer, Item, Rate ₹ |
| **Buyer Directory** | Each buyer with contact, phone, GSTN, address, notes, and a **Buying Rates** table of their latest rate per item (Item, Rate ₹, As of) |
| **Recent Prices** | The latest 50 price points: Date, Buyer, Item, Rate |
| **Recent Sales** | The latest 50 sales: Date, Buyer, Item, Qty, Rate, Amount, Mode |

The count tag beside each heading is the total on file, even though the recent lists show the
latest 50.

## Who can edit

The Scrap login, the Purchase Admin and the Super Admin can write scrap data (the server checks
this on every save). The Scrap page is **add-only**: there is no edit or delete button for
buyers, prices or sales here.

---

## Common questions

**I made a mistake in a sale — how do I fix it?**
The Scrap page cannot edit or delete. The Purchase Admin's **P Dashboard → ♻️ Scrap Details** can
edit or remove **buyers** (**💾 Save Buyers**) and export sales (**⬇ Export**), but it has no
button to change a recorded sale either — ask the Super Admin.

**I entered the wrong price today.**
Set the price again for the same buyer and item — today's rate is replaced.

**A buyer is missing from the Buyer drop-down.**
Add them in **Add Scrap Buyer** first. If the name already exists (even with different capitals),
the app refuses the duplicate.

**"Save failed: …".**
Usually your session has expired or you are offline. Sign in again and retry; see
[../troubleshooting/README.md](../troubleshooting/README.md).

**Why don't I see older sales?**
The Recent lists show the latest 50 entries. The full sales list (with **⬇ Export**) is on the
P Dashboard → ♻️ Scrap Details tab.

---

## Related guides

- [getting-started.md](getting-started.md) — signing in, passwords, roles
- [purchase.md](purchase.md) — Purchase Admin's P Dashboard, including Scrap Details
- [superadmin.md](superadmin.md)
- [operations-superstar.md](operations-superstar.md) · [planning.md](planning.md) · [stores.md](stores.md) · [qc-jss.md](qc-jss.md) · [fg-account-dispatch.md](fg-account-dispatch.md) · [sales.md](sales.md) · [hr.md](hr.md)
- [../glossary.md](../glossary.md) · [../troubleshooting/README.md](../troubleshooting/README.md)
