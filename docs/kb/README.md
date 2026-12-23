# OAB / BloomFlex knowledge base

How the OAB / BloomFlex application works, for the people who use it, maintain it and support it.
Written against `main` as of December 2026 (V6 release).

## 1. Using the app: guides by login

Start with **[Getting started](users/getting-started.md)**. It explains signing in and lists
every login with the guide to read.

| Login(s) | Guide |
|---|---|
| Super Admin | [users/superadmin.md](users/superadmin.md) |
| Superstar (operations), Purchase Admin ops tabs | [users/operations-superstar.md](users/operations-superstar.md) |
| Purchase Admin, Purchase | [users/purchase.md](users/purchase.md) |
| Sales Admin, Quotation Desk, Sales Rep | [users/sales.md](users/sales.md) |
| HR | [users/hr.md](users/hr.md) |
| Employee (task page), Coordinator, reporting managers | [users/tasks.md](users/tasks.md) |
| PLAN, PPC, Plant Manager, MIS, Planner, Plant | [users/planning.md](users/planning.md) |
| Stores | [users/stores.md](users/stores.md) |
| QC, JSS | [users/qc-jss.md](users/qc-jss.md) |
| FG (U1 / U2), Account, Dispatches | [users/fg-account-dispatch.md](users/fg-account-dispatch.md) |
| Scrap | [users/scrap.md](users/scrap.md) |

## 2. Maintaining the app: developer docs

| Topic | Page |
|---|---|
| How the system fits together | [developers/architecture.md](developers/architecture.md) |
| Where the code lives | [developers/codebase-tour.md](developers/codebase-tour.md) |
| Blob modules, tables, migrations | [developers/data-model.md](developers/data-model.md) |
| Who can see and change what | [developers/roles-and-permissions.md](developers/roles-and-permissions.md) |
| Running and testing locally | [developers/local-development.md](developers/local-development.md) |
| Shipping, migrating, rolling back | [developers/deployment.md](developers/deployment.md) |
| How changes are made here | [developers/conventions.md](developers/conventions.md) |

## 3. Supporting the app: troubleshooting

[troubleshooting/README.md](troubleshooting/README.md): symptom → cause → fix playbooks taken
from real production incidents.

## Reference

- [Glossary](glossary.md): OAB, SO, JSS, CSA, BOM, GRN, FG, PPC and other terms.

## Keeping this up to date

- When a change alters a screen, update the matching user guide in the same commit.
- When an incident teaches something new, add it to the right troubleshooting playbook.
- Never put passwords, keys, database hosts or seed credentials in these pages.
