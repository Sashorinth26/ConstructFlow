# D55: review of the eight technical simplifications

> **Historical.** Explains the reasons only. Current rules: `DECISIONS.md` and `design/`.

**Status: DECIDED by the user, 2026-12-25. S1 and S3 to S8 accepted with conditions, S2 rejected.** The conditions and tests are in `DECISIONS.md`, "Conditions on D55". This page explains the reasons. If a number differs, the design documents win.

I tested each proposal again with four questions: does it keep every **function**, every **security control**, the **audit history** and all **26 CRUD groups**? This changed my own advice: **S2 is withdrawn, and S1, S7 and S8 get conditions.**

| ID | Proposal | Decision |
|---|---|---|
| S1 | Rejecting returns a record to draft | Accepted, with two rules |
| S2 | Remove the reserved quantity from the request line | **Rejected** |
| S3 | No separate `contract.js` files | Accepted |
| S4 | One Claude Code rule file for each member | Accepted |
| S5 | Only seven named repositories | Accepted |
| S6 | Side forms for simple records | Accepted |
| S7 | Two shared helpers for repeated code | Accepted, with two rules |
| S8 | Repeat protection only where it is needed | Accepted, with a fixed list |

## S1 Rejecting returns a record to draft

**Now:** reject gives REJECTED. The user presses "Revise", which gives DRAFT, then edits.
**New:** reject gives DRAFT directly. The screen shows "Rejected by ..., reason: ...". A mismatched invoice can be edited directly. Editing always removes the old match result, so it must be matched again.
**Saves:** 8 "revise" endpoints and 7 statuses.
**Found while applying it:** a returned draft that nobody needs could not be deleted or closed. So material plans, budgets, budget revisions, invoices and expenses got a "cancel" action (5 endpoints). The total is 251 - 8 + 5 = **248**.

| Keeps | How |
|---|---|
| Function | Approver can still reject, and the user can still correct and submit again |
| Security | Same permissions. The person who submitted still cannot approve |
| Audit | Every rejection stays in the audit log with person, time and reason |

**Rule 1:** a record that was ever submitted can never be deleted. Otherwise a rejected record could be deleted as a "draft".
**Rule 2:** the reason must be shown on the draft until it is submitted again.
**Condition of the user:** earlier submissions stay protected. Every submit saves a full copy in the audit log. A list of old and new values alone would not be enough.

Rule 1 was needed in any case: before, a user could revise a rejected record to draft and then delete it (F018).

## S2 Remove the reserved quantity from the request line: withdrawn

**The idea:** the reserved quantity is stored in three places, so remove one.
**Why I changed my mind:** the third number protects a rule.

Example: a request is waiting for 120 bags. At the same moment:

1. The project manager **closes** the request.
2. The storekeeper **posts** 120 bags that were bought for it, and the system reserves them.

Now both actions change the same request line, so the database notices the conflict and repeats one of them. Without the number on the line, they change different records. Both could succeed, and 120 bags would stay reserved for a closed request. Nobody could use them.

**Result:** keep the design as it is. A new test, T-C09, checks this case. The saving was only two small methods.

## S3 No separate `contract.js` files

**Now:** each contract is written in `05_API_CONTRACT.md`, in `contract.js` and in the contract tests.
**New:** the document explains it, comments above each method repeat the inputs, and the contract tests prove it.
**Saves:** 4 files that could disagree with the code.

| Keeps | How |
|---|---|
| Function | No effect for users |
| Security, audit | No effect. The checks are in the services |
| Team safety | Fake and real services must still pass the same contract tests |

## S4 One Claude Code rule file for each member

**Now:** a `CLAUDE.md` in every server module and every client module: 8 files.
**New:** `.claude/rules/m1-procurement.md` and so on: 4 files. Each file names its folders, and Claude Code loads it when it opens a file there.
**Limit:** these rules guide Claude Code. They are not a lock, and the old files were not a lock either. GitHub review stays the real protection.
**Function, security of the system, audit:** no effect.

## S5 Only seven named repositories

**Now:** the design says "repositories only for difficult queries" but gives no list.
**New:** exactly seven, listed in `11_IMPLEMENTATION_BREAKDOWN.md`, section 4. Other services use the Mongoose model of their **own** module directly.
**Saves:** up to 33 almost empty files.

| Keeps | How |
|---|---|
| Function | Same queries, fewer files between |
| Security | A module still cannot read another module's data. The scope filter is still required |
| Design | More repositories can be added when a query becomes difficult |

## S6 Side forms for simple records

**Now:** list, form and details page for each of the 26 groups, and 16 other pages.
**New:** simple records open in a panel beside the list. **Documents with several materials keep their full pages.**
**Saves:** about 32 pages. 62 module screens remain, and 7 shared ones.

| Keeps | How |
|---|---|
| Function | Create, read, update, delete and every action stay for all 26 groups |
| Security | The server checks are the same for a panel and a page |
| Audit | The history is shown at the bottom of the panel |
| Direct links | The address keeps the ID, for example `/consumptions?id=...`, so a link still opens the record |

## S7 Two shared helpers for repeated code

- **`crudRoutes`** (M3): prepares list, details, create, edit and delete addresses.
- **`statusChange`** (M1): checks status, "different person" and reason, and writes the audit entry.

**Saves:** the same code in about 20 groups. It also makes security more equal, because nobody can forget a check.
**The risk:** a mistake in a helper affects all groups.

**Rule 1:** the helper refuses to start when a permission or scope rule is missing. "No permission given" never means "allowed".
**Rule 2:** stock, cost, matching and payment logic is never put into a helper. It stays visible in the member's own action service, so each member can explain it.

Both helpers are written with tests and reviewed by all four members, because everyone must explain them.

## S8 Repeat protection only where it is needed

**Before:** every approval needed an `Idempotency-Key`.
**Now:** five approvals do not: requisition, purchase order, material plan, budget and budget override. They change only a status.

**Keeps the key:** everything that changes stock, reservations, plans, budget amounts, cost, debt or payments. This includes approving a site request, an invoice, an expense and a **budget revision**. The revision was on my first list by mistake: it also replaces the budget amounts.

**Added while applying it:** closing a site request, closing or cancelling an order, submitting, rejecting or cancelling a requisition, submitting an invoice, confirming found material and deciding a plan revision now need the key too. They change more than a status.

| Keeps | How |
|---|---|
| Function | Same buttons |
| Security | The status check runs inside the transaction. The second attempt gets 409 |
| Audit | Exactly one entry. The second attempt is only in the technical log, not in the audit log |

## Result

| | Before | Now |
|---|---|---|
| CRUD groups | 26 | **26** |
| Business rules | All | **All, with stronger rules for submitted records** |
| Endpoints | 251 | 248 |
| Module screens | 94 | 62 |
| Security controls | All | **All** |
| Audit entries | All | **All, plus a copy of every submission** |
