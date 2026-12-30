# Permissions

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** No application code before "Coding allowed: YES".

## 1. Three checks on every request

1. **Permission:** may this role do this action?
2. **Scope:** does this record belong to a project, site or warehouse assigned to this user?
3. **Different person:** some actions cannot be done by the person who did the previous step.

All three run on the server. A user with two roles still cannot approve their own work.

## 2. Roles and scope

| Code | Role | Sees |
|---|---|---|
| PO | Procurement officer | All purchasing |
| PM | Procurement manager | All purchasing |
| SK | Storekeeper | Assigned warehouses |
| WM | Warehouse manager | Assigned warehouses |
| SE | Site engineer / supervisor | Assigned sites, and only the projects of those sites (D92) |
| PJ | Project manager | Assigned projects and all their sites |
| FO | Finance officer | All projects, finance data |
| FM | Finance manager | All projects, finance data |
| AD | Administrator | Users, projects and warehouses. No business approvals |
| AU | Owner / auditor | Everything, read only |

A record outside the user's scope returns 404, so its existence is not revealed.

## 3. Permission table

"Other person" means: not the person who created, submitted or posted the record.

### M1 Procurement

| Permission | PO | PM | SK | WM | SE | PJ | FO | FM | AD | AU | Other person |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `procurement.supplier.read` | ✔ | ✔ | ✔ | ✔ |  |  | ✔ | ✔ |  | ✔ |  |
| `procurement.supplier.manage` | ✔ | ✔ |  |  |  |  |  |  |  |  |  |
| `procurement.supplier.deactivate` |  | ✔ |  |  |  |  |  |  |  |  |  |
| `procurement.requisition.read` | ✔ | ✔ | ✔ | ✔ |  | ✔ |  | ✔ |  | ✔ |  |
| `procurement.requisition.prepare` | ✔ |  |  | ✔ |  |  |  |  |  |  |  |
| `procurement.requisition.approve` |  | ✔ |  |  |  |  |  |  |  |  | Yes |
| `procurement.rfq.read` | ✔ | ✔ |  |  |  |  |  |  |  | ✔ |  |
| `procurement.rfq.manage` | ✔ |  |  |  |  |  |  |  |  |  |  |
| `procurement.rfq.setWeights` |  | ✔ |  |  |  |  |  |  |  |  |  |
| `procurement.quotation.read` | ✔ | ✔ |  |  |  |  |  | ✔ |  | ✔ |  |
| `procurement.quotation.record` | ✔ |  |  |  |  |  |  |  |  |  |  |
| `procurement.quotation.select` | ✔ |  |  |  |  |  |  |  |  |  |  |
| `procurement.order.read` | ✔ | ✔ | ✔ | ✔ |  | ✔ | ✔ | ✔ |  | ✔ |  |
| `procurement.order.prepare` | ✔ |  |  |  |  |  |  |  |  |  |  |
| `procurement.order.approve` |  | ✔ |  |  |  |  |  |  |  |  | Yes |
| `procurement.order.issue` | ✔ | ✔ |  |  |  |  |  |  |  |  |  |
| `procurement.order.close` |  | ✔ |  |  |  |  |  |  |  |  |  |
| `procurement.evaluation.read` | ✔ | ✔ |  |  |  |  |  |  |  | ✔ |  |
| `procurement.evaluation.record` | ✔ |  |  |  |  |  |  |  |  |  |  |
| `procurement.evaluation.finalize` |  | ✔ |  |  |  |  |  |  |  |  | Yes |

### M2 Inventory

| Permission | PO | PM | SK | WM | SE | PJ | FO | FM | AD | AU | Other person |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `inventory.material.read` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |  | ✔ |  |
| `inventory.material.manage` |  |  |  | ✔ |  |  |  |  |  |  |  |
| `inventory.warehouse.read` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |  | ✔ | ✔ | ✔ |  |
| `inventory.warehouse.manage` |  |  |  |  |  |  |  |  | ✔ |  |  |
| `inventory.stock.read` | ✔ | ✔ | ✔ | ✔ |  | ✔ |  | ✔ |  | ✔ |  |
| `inventory.stock.configure` |  |  |  | ✔ |  |  |  |  |  |  |  |
| `inventory.stock.reserve` |  |  |  | ✔ |  |  |  |  |  |  |  |
| `inventory.receipt.read` | ✔ | ✔ | ✔ | ✔ |  |  | ✔ | ✔ |  | ✔ |  |
| `inventory.receipt.prepare` |  |  | ✔ |  |  |  |  |  |  |  |  |
| `inventory.receipt.post` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.receipt.reverse` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.issue.read` |  |  | ✔ | ✔ | ✔ | ✔ |  |  |  | ✔ |  |
| `inventory.issue.prepare` |  |  | ✔ |  |  |  |  |  |  |  |  |
| `inventory.issue.dispatch` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.issue.reverse` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.transfer.read` |  |  | ✔ | ✔ |  |  |  | ✔ |  | ✔ |  |
| `inventory.transfer.prepare` |  |  | ✔ |  |  |  |  |  |  |  |  |
| `inventory.transfer.dispatch` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.transfer.receive` |  |  |  | ✔ |  |  |  |  |  |  |  |
| `inventory.transfer.reverse` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.adjustment.read` |  |  | ✔ | ✔ |  |  |  | ✔ |  | ✔ |  |
| `inventory.adjustment.prepare` |  |  | ✔ |  |  |  |  |  |  |  |  |
| `inventory.adjustment.post` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.returnReceipt.read` |  |  | ✔ | ✔ | ✔ | ✔ |  |  |  | ✔ |  |
| `inventory.returnReceipt.prepare` |  |  | ✔ |  |  |  |  |  |  |  |  |
| `inventory.returnReceipt.post` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.returnReceipt.reverse` |  |  |  | ✔ |  |  |  |  |  |  | Yes |
| `inventory.discrepancy.read` |  |  | ✔ | ✔ | ✔ | ✔ |  | ✔ |  | ✔ |  |
| `inventory.discrepancy.confirmFound` |  |  |  | ✔ |  |  |  |  |  |  |  |
| `inventory.discrepancy.decide` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `inventory.discrepancy.reverse` |  |  |  |  |  |  |  | ✔ |  |  | Yes |

### M3 Site

| Permission | PO | PM | SK | WM | SE | PJ | FO | FM | AD | AU | Other person |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `site.project.read` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |  |
| `site.project.create` |  |  |  |  |  |  |  |  | ✔ |  |  |
| `site.project.manage` |  |  |  |  |  | ✔ |  |  |  |  |  |
| `site.plan.read` |  |  |  |  | ✔ | ✔ |  |  |  | ✔ |  |
| `site.plan.prepare` |  |  |  |  | ✔ |  |  |  |  |  |  |
| `site.plan.approve` |  |  |  |  |  | ✔ |  |  |  |  | Yes |
| `site.request.read` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |  | ✔ |  | ✔ |  |
| `site.request.prepare` |  |  |  |  | ✔ |  |  |  |  |  |  |
| `site.request.approve` |  |  |  |  |  | ✔ |  |  |  |  | Yes |
| `site.request.close` |  |  |  |  |  | ✔ |  |  |  |  |  |
| `site.stock.read` |  |  |  |  | ✔ | ✔ |  | ✔ |  | ✔ |  |
| `site.receipt.read` |  |  | ✔ | ✔ | ✔ | ✔ |  |  |  | ✔ |  |
| `site.receipt.confirm` |  |  |  |  | ✔ |  |  |  |  |  |  |
| `site.receipt.reverse` |  |  |  |  |  | ✔ |  |  |  |  | Yes |
| `site.usage.read` |  |  |  |  | ✔ | ✔ |  |  |  | ✔ |  |
| `site.usage.post` |  |  |  |  | ✔ |  |  |  |  |  |  |
| `site.usage.reverse` |  |  |  |  |  | ✔ |  |  |  |  | Yes |
| `site.return.read` |  |  | ✔ | ✔ | ✔ | ✔ |  |  |  | ✔ |  |
| `site.return.dispatch` |  |  |  |  | ✔ |  |  |  |  |  |  |
| `site.return.reverse` |  |  |  |  |  | ✔ |  |  |  |  | Yes |

### M4 Finance

| Permission | PO | PM | SK | WM | SE | PJ | FO | FM | AD | AU | Other person |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `finance.budget.read` |  | ✔ |  |  |  | ✔ | ✔ | ✔ |  | ✔ |  |
| `finance.budget.prepare` |  |  |  |  |  |  | ✔ |  |  |  |  |
| `finance.budget.approve` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.override.request` |  | ✔ |  |  |  | ✔ |  |  |  |  |  |
| `finance.override.decide` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.invoice.read` |  | ✔ |  |  |  |  | ✔ | ✔ |  | ✔ |  |
| `finance.invoice.record` |  |  |  |  |  |  | ✔ |  |  |  |  |
| `finance.invoice.approve` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.invoice.void` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.dispute.manage` |  |  |  |  |  |  | ✔ |  |  |  |  |
| `finance.dispute.resolve` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.payment.read` |  |  |  |  |  |  | ✔ | ✔ |  | ✔ |  |
| `finance.payment.prepare` |  |  |  |  |  |  | ✔ |  |  |  |  |
| `finance.payment.post` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.payment.reverse` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.expense.read` |  |  |  |  |  | ✔ | ✔ | ✔ |  | ✔ |  |
| `finance.expense.record` |  |  |  |  |  |  | ✔ |  |  |  |  |
| `finance.expense.approve` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.expense.reverse` |  |  |  |  |  |  |  | ✔ |  |  | Yes |
| `finance.cost.read` |  |  |  |  |  | ✔ | ✔ | ✔ |  | ✔ |  |
| `finance.reconciliation.run` |  |  |  |  |  |  |  | ✔ |  | ✔ |  |

### Shared

| Permission | PO | PM | SK | WM | SE | PJ | FO | FM | AD | AU | Other person |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `shared.user.manage` |  |  |  |  |  |  |  |  | ✔ |  |  |
| `shared.audit.read` |  |  |  |  |  |  |  |  | ✔ | ✔ |  |

**Amounts in the audit log (D113).** `shared.audit.read` shows who did what and when. The amounts of a budget entry also need `finance.budget.read` and the project in the reader's scope. So the owner / auditor sees them and the administrator does not. A deleted draft whose project cannot be told is hidden from anybody limited to certain projects.

**Cost and budget figures in any answer (D121).** `finance.cost.read` and `finance.budget.read` count only through a role that also has the record in its scope, each permission checked on its own. Example: a site engineer of project A who is project manager of project B sees the figures of B and none of A.

## 4. Notes for approval

- **D52:** a reversal needs a different person from the one who posted. So there must be at least two warehouse managers and two finance managers. The demo data includes them.
- **D53:** the administrator creates projects and warehouses, because only the administrator assigns users to them (D33). The project manager then manages the project.
- The administrator cannot approve purchases, stock or payments.

**Rules for roles and assignments (D60).** `UserActions` checks them on the server for every create, edit, activate and deactivate. Hiding a button is not enough.

1. Nobody changes their own roles, projects, sites, warehouses or active state. Answer: `SAME_PERSON`.
2. Administrator is never combined with another role. Answer: `INVALID_INPUT`.
3. The last active administrator can never be deactivated or lose the role. Answer: `WRONG_STATUS`.
4. Two administrators could remove each other at the same moment. So the transaction first raises the `version` of **every** active administrator, then checks again that the acting user is still an active administrator and that one stays. The database lets only one of the two transactions pass. The other one repeats and is refused.
5. Each change ends the sessions of the changed user and saves old and new roles and places in the audit log. A refused attempt is also logged (F008).

**Limit to state honestly:** an administrator can create accounts and reset passwords. Software cannot fully stop somebody from misusing this. The auditor sees every new account, role change and reset in the audit log, and the user notices that the old password no longer works.

## 5. First login and forgotten password (F007)

The administrator creates the user with a temporary password. The user must change it at the first login. For a forgotten password, the administrator resets it the same way. All old sessions end. No email is needed.

**The first administrator** is created once with a setup command on the server (`scripts/create-admin.js`, step F8). It asks for the password and never saves it in a file. It refuses if an active administrator already exists.
