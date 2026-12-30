# Decisions

- **OPEN**: recommendation written, waiting for the user or team. Do not build on it yet.
- **ACCEPTED**: approved. Overrides the reference documents.

When a decision is accepted, change its status and add the date.

## Summary

| Group | Decisions |
|---|---|
| **Accepted: requirements** (42) | D01 to D42 |
| **Accepted: architecture** (8) | D43 to D50 |
| **Accepted: schema and API** (4) | D51 to D54 |
| **Accepted: simplification and workload** (2) | D55, D56 |
| **Accepted: allocation state, corrections of the final review** (3) | D57 to D59 |
| **Accepted: last rules before development** (6) | D60 to D65 |
| **Accepted: module borders and ownership, step F1** (3) | D66 to D68 |
| **Accepted: working alone for now** (1) | D69 |
| **Accepted: during the foundation steps** (14) | D70 to D83 |
| **Accepted: first screens of Phase 2** (6) | D84 to D89 |
| **Accepted: projects, sites and phases** (8) | D90 to D97 |
| **Accepted: suppliers and opening stock** (9) | D98 to D106 |
| **Open** | None. Questions for people outside the project are in section D |

**The requirements stage is closed.**

## Superseded decisions

The user approved the enhanced scope on 2026-12-25 (`SCOPE_REVIEW.md`). **The old rules below are no longer valid.** Do not follow them if they appear in an older log entry, mockup or reference file.

| ID | Old rule | New rule |
|---|---|---|
| D02 | 23 CRUD groups *(was accepted)* | All 26, in stages |
| D13 | Refill stock never adds project cost *(was accepted)* | Adds project cost when a site receives it |
| D19 | One material per document *(was accepted)* | 1 to 20 materials |
| D30 | One project is one site *(was accepted)* | A project has one or more sites |
| D10 | Correct a goods receipt with a stock adjustment | Linked reversal. Costing rule added |
| D06 | One budget total | Total plus material categories |
| D15 | Opening quantity | Opening quantity and unit cost |
| D16 | No reservation | Simple reservation |
| D17 | Budget uses invoices | Budget uses delivered cost and commitments |
| D20 | Earlier shared work lists | New list in D20 |
| D25 | Fixed 50/30/20 | Default 50/30/20, adjustable under control |
| D26 | One final price | Line discount and separate delivery charge |
| D27 | Uploads optional | Uploads in Stage C |
| D34 | Rating typed by a manager | Rating comes from evaluations |
| D38 | Warehouse stock costs the project nothing | Solved by costing |

**Technical design replaced by D55.** These were proposals, never built:

| Part | Old design | New design |
|---|---|---|
| S1 | REJECTED status and a "revise" action | Rejecting returns the record to DRAFT, with protected history |
| S3 | A `contract.js` file in each module | Contract in `design/05`, comments and contract tests |
| S4 | A `CLAUDE.md` in every module folder | Four files in `.claude/rules/` |
| S5 | Repositories "for difficult queries", without a list | Seven named repositories |
| S6 | List, form and details page for every group, 94 module screens | Side panel for simple records, 62 module screens |
| S8 | Repeat key on every approval | Five approvals that change only a status use the status check |

## Conditions on the accepted decisions

These rules show how the user's approval conditions of 2026-12-25 are met. They are binding.

### D01 Login
- Argon2id password hashing. Sessions stored on the server. Secure, HttpOnly, SameSite cookie. New session ID at login. CSRF token.
- Role permission **and** project or warehouse scope are checked on the server for every request. Hiding a button is not security.
- Changing a role or deactivating a user ends that user's sessions at once.

### D02 Scope and balance
All 26 CRUD groups. Balance is judged on business logic, frontend, backend, integration, security, testing, documentation and shared work, not on CRUD counts. The table and stages are in `design/00_REQUIREMENTS.md`.

### D10 Corrections
One pattern for all members: **reverse the whole wrong record, then enter a new correct one.** The original stays visible. The reversal is a new linked record with a reason, user and time, saved together with its audit entry in one transaction. A record can be reversed only once.

A correction is refused if later records depend on it. Correct the latest record first.

| Record | Who approves | Refused when |
|---|---|---|
| Goods receipt (M2) | Warehouse manager | Remaining accepted quantity would be below what approved invoices billed, or there is not enough unreserved stock |
| Material issue (M2) | Warehouse manager | The site has already confirmed it |
| Site receipt (M3) | Project manager | The site no longer holds that quantity, or its missing quantity already has a decision |
| Consumption or waste (M3) | Project manager | Already reversed |
| Site return (M3) | Project manager | The warehouse has already received it |
| Return receipt (M2) | Warehouse manager | There is not enough unreserved stock |
| Transfer (M2) | Warehouse manager | Sent: already received. Received: not enough unreserved stock |
| Material expense (M4) | Finance manager | Already reversed |
| Authorized loss (M2) | Finance manager | Already reversed |
| Invoice (M4) | Finance manager | It has a payment that is not reversed |
| Payment (M4) | Finance manager | Already reversed |

**Stock adjustment (M2) is only for physical count differences.** It must not be used to correct a goods receipt: the purchase order would still show the wrong accepted quantity, and a wrong invoice could then pass matching.

The value taken back by each reversal is defined in `design/08_MATERIAL_COSTING.md`, section 10.

### D13 Costing without accounting complexity
- M2 owns warehouse quantity. M4 owns value and all cost calculations. The contract is in `design/08_MATERIAL_COSTING.md`.
- Material becomes a project cost **once**, when the site confirms receipt. Use, waste, invoices and payments never add it again.
- A refill requisition has no project and uses no project budget. The procurement manager approves it. A site requisition must have a project. The server enforces both.
- Weighted average only. No journals, FIFO or batches.

### D14 Quantities
- One shared helper converts, checks and displays quantities. No module does its own conversion.
- Each material has one unit and 0 to 3 allowed decimals, never more than its unit allows (D71). Both are locked after first use.
- Too many decimals, zero, negative, or not a number is refused. Never rounded silently.
- Money is rounded half up to a cent, on the running total of the line, so partial deliveries and invoices end at the exact total.

### D19 Several materials per document
- 1 to 20 lines, each material once. Every line points to the line before it. The server checks every reference.
- Full rules are in `design/09_DOCUMENT_LINES.md`.

### D29 Safe saving
One shared transaction helper, used by all four members in the same order:

1. Start the transaction
2. Read the record and check status, permission and scope
3. Update balances only if the condition is still true (for example `onHand >= quantity`). Nothing updated means stop with a conflict error
4. Save the record and its movement with a unique reference
5. Save the audit entry
6. Commit. Any error cancels everything

- Every query inside uses the same transaction session. No emails or files inside, because a transaction may run again.
- Another module's balance changes only through that module's service, inside the same transaction.
- Simple draft edits do not need this pattern.

## A. The documents disagree

| ID | Conflict | Recommendation | Status |
|---|---|---|---|
| D01 | **Login.** Blueprint and early notes say JWT + bcrypt. Security standard says server sessions + Argon2id. | Server sessions stored in MongoDB, HttpOnly cookie, CSRF token, Argon2id. Logout and account deactivation work instantly, and no token sits in browser storage. | ACCEPTED (user, 2026-12-25) |
| D02 | **Scope.** Early notes list 26 CRUD groups. The plan marks several as optional. | All 26 CRUD groups in three stages: core workflow, remaining groups, enhancements. | ACCEPTED (user, 2026-12-25) |
| D03 | **Colours.** Plan section 12, UI brief, prototype and the blueprint's pictures each use a different palette. | UI brief section 2, because it matches the nine mockups. The blueprint pictures are an older style. | ACCEPTED (user, 2026-12-25) |
| D04 | **API paths.** Blueprint uses `/api/site/requests`, plan uses `/api/v1/site-requests`. | Plan version. | ACCEPTED (user, 2026-12-25) |
| D05 | **Status names.** Mockups show Sourcing, Authorized, Mismatch, Overdue and "Submit for posting". The plan does not define them. | Write one status list per record in `docs/design/`. Show Overdue as calculated from the due date, not stored. | ACCEPTED (user, 2026-12-25) |
| D06 | **Budgets.** Early notes use phase or category. Plan uses project with optional category. | One approved budget per project, with amounts per material category. Blocking uses the total. Changes only through an approved revision. | ACCEPTED (user, 2026-12-25) |
| D07 | **Reorder level.** Prototype keeps it per material. Plan keeps it per warehouse and material. | Per warehouse and material. | ACCEPTED (user, 2026-12-25) |
| D08 | **Example scores.** Early notes show 97.5 and 83.7 in one place, 98.7 and 84.7 in another. | 98.7 / 84.7 / 78.9 are correct (recalculated). Use them as test values. | ACCEPTED (user, 2026-12-25) |
| D25 | **Scoring weights.** Pasted notes let the user change the weights. UI brief and plan fix them at 50/30/20. | Default 50/30/20. The procurement manager may set other weights on an RFQ, total 100. Locked when the first quotation is recorded. Every change is audited. | ACCEPTED (user, 2026-12-25) |
| D26 | **Discounts and delivery charges.** Pasted notes add them to quotation totals. The brief, plan and mockup 03 use unit price only. | Line discount gives a net unit price, used everywhere. The delivery charge is separate, counts in the score, and becomes a project expense. | ACCEPTED (user, 2026-12-25) |
| D27 | **Attachments.** Pasted notes require quotation and invoice uploads. The security standard calls them optional and the brief does not mention them. | Included in Stage C through one shared upload service. The upload rules in `SECURITY_PLAN.md` are Must. | ACCEPTED (user, 2026-12-25) |

## B. Situations the documents do not cover

| ID | Gap | Why it matters | Recommendation | Status |
|---|---|---|---|---|
| D09 | **Short-closed purchase orders.** 300 ordered, 290 accepted, supplier never sends the last 10. | The PO never completes, and 10 bags count as "incoming" forever, so replenishment is always wrong. | Add a "Closed short" action for the procurement manager, with a reason. The remaining quantity stops counting as incoming. | ACCEPTED (user, 2026-12-25) |
| D10 | **Correcting posted mistakes.** Posted records cannot be edited, and stock adjustment is optional. | One typing error in a posted GRN could never be corrected. | Linked reversal, then a new correct record. Stock adjustment only for physical count differences. Refused when later records depend on it. | ACCEPTED (user, 2026-12-25) |
| D11 | **Lost between warehouse and site.** 100 dispatched, 95 received. | 5 bags disappear from both balances with no record. | Site receipt records accepted and missing quantities with a reason. The missing part stays in transit until the finance manager authorizes the loss or it is found. A replacement is a new dispatch, allowed only after that decision. Rules in `design/08_MATERIAL_COSTING.md`, section 5. | ACCEPTED (user, 2026-12-25) |
| D12 | **Damaged returns.** Site returns 10, warehouse accepts 8. | 2 bags disappear in the same way. | Return receipt stores usable and unusable quantities with a reason. | ACCEPTED (user, 2026-12-25) |
| D13 | **Buying for stock, not for a site.** Replenishment suggests 200 bags, but a requisition needs a site request and a project. | M2's main feature has nowhere to send its result, and no budget to charge. | Requisition has a source: `SITE_REQUEST` or `REPLENISHMENT`. Refill stock is valued in the warehouse and charged to a project when a site receives it. | ACCEPTED (user, 2026-12-25) |
| D14 | **Decimal quantities.** Sand is m³ and steel is kg, but only whole numbers are handled. | Normal JavaScript decimals cause small stock errors. | Store quantities as whole thousandths (like money in cents). Each material sets allowed decimals: 0 for bags, up to 3 for kg and m³. | ACCEPTED (user, 2026-12-25) |
| D15 | **Opening stock.** No screen or record for stock that exists on day one. | Balances cannot start correctly. | One "Opening" movement per warehouse and material, with a unit cost, posted by the warehouse manager. | ACCEPTED (user, 2026-12-25) |
| D16 | **80 bags not reserved.** While 120 bags are being purchased, another site can take the 80. | The main demo scenario can fail for a real reason. | Simple reservation. Approving a request reserves available stock. Goods bought for a request are reserved for it when accepted. | ACCEPTED (user, 2026-12-25) |
| D17 | **Over-budget purchase orders.** "Warn or require approval" is not decided. | Two members would build it differently. | Block until a finance manager approves the override with a reason. Formula in `design/08_MATERIAL_COSTING.md`, section 13. | ACCEPTED (user, 2026-12-25) |
| D18 | **Supplier delivers extra.** Prototype rejects it. Plan does not say. | The storekeeper needs to record what really arrived. | Allow delivered above ordered. Accepted can never exceed the remaining order. The extra is recorded as rejected. | ACCEPTED (user, 2026-12-25) |
| D19 | **Lines per document.** Plan mixes single-material and multi-line records. | Hard to change after the schema is built. | 1 to 20 materials per document, with line references. One supplier per order. | ACCEPTED (user, 2026-12-25) |
| D28 | **Delivery warehouse missing from the PO.** The plan's requisition and PO have no warehouse field. The prototype has one. | "Incoming stock" is calculated per warehouse, so replenishment cannot work without it. | Add a delivery warehouse to the requisition and the PO. | ACCEPTED (user, 2026-12-25) |
| D29 | **No stored site balance or running totals.** The plan calculates site balance, PO accepted quantity, billed quantity and paid amount by adding up records. | Two people saving at the same moment can both pass the check. This breaks "no negative stock" and "no overpayment". | Add a `siteBalances` collection (M3). Keep running totals on PO lines, request and invoice. Update them conditionally in the same transaction, only through the owner's service. | ACCEPTED (user, 2026-12-25) |
| D30 | **Project or site?** The plan stores one location per project. Mockups show "5 sites across 4 projects" and "Harbour Heights / Site A". | It changes almost every table and access rule. | A project has one or more sites. Stock, plans, requests and use belong to a site. Budgets belong to a project. Orders and invoices for a site request belong to its project. Site staff are assigned to sites, project managers to projects. | ACCEPTED (user, 2026-12-25) |
| D31 | **Waste has no phase.** Plans and consumption have a phase. Waste, returns and site balance do not. | Plan variance includes waste, so variance by phase cannot be calculated. | Consumption and waste both link to a material plan line. Site balance stays per project and material. | ACCEPTED (user, 2026-12-25) |
| D32 | **Who posts?** The plan lets the storekeeper confirm receipts. Mockup 08 needs a warehouse manager. Mockup 09 lets the site engineer confirm use alone. | Two members would build different approval rules. | Storekeeper prepares; warehouse manager posts GRN, issue, return receipt and adjustment. Site engineer or supervisor posts site receipts, use, waste and returns for assigned projects. | ACCEPTED (user, 2026-12-25) |
| D33 | **Assignments stored twice.** Users have assignments, and so do projects and warehouses. | If the two lists disagree, someone sees data they should not. | Keep assignments only on the user record. The administrator changes them, and every change is audited. | ACCEPTED (user, 2026-12-25) |
| D34 | **Supplier rating can be changed freely.** In the prototype, raising one supplier's rating changed who ranked first (tested). | One officer can steer the recommendation. | The rating is the average of finalized supplier evaluations. Nobody types it. Quotations keep the rating from the day they were recorded. | ACCEPTED (user, 2026-12-25) |
| D35 | **Buying the same material twice.** With an approved requisition for 120 bags, the prototype still suggests buying 220 (tested). | Stock and money are wasted. | Projected = available + incoming refill, with each quantity counted at one stage only. Stock bought for a site request is not counted. Formula in `design/09_DOCUMENT_LINES.md`, section 4. | ACCEPTED (user, 2026-12-25) |
| D36 | **Cash payments have no bank reference.** Every payment needs a unique reference. | Staff will invent references for cash. | Cash uses a receipt or voucher number. Unique per payment method. | ACCEPTED (user, 2026-12-25) |
| D37 | **Dates.** The prototype uses UTC, so before 5:30 in the morning in Sri Lanka it records yesterday. It also accepts a payment dated 2099 (tested). | Wrong due dates and monthly reports. | Business dates use Asia/Colombo. Receipts, use and payments cannot be in the future. | ACCEPTED (user, 2026-12-25) |
| D38 | **Cost of stock already in the warehouse.** Project cost comes only from invoices, so the 80 bags from stock cost the project nothing. The same is true for stock bought through replenishment (D13). | Budget reports understate the real cost. | Solved by costing. Warehouse stock is charged at average cost when a site receives it. | ACCEPTED (user, 2026-12-25) |
| D39 | **Inactive supplier with an unpaid order.** In the prototype, a supplier can be deactivated after delivery, and then the invoice for that delivery is refused (tested). | A genuine bill cannot be recorded. | Inactive blocks new quotations and POs only. Invoices and payments for existing POs still work. | ACCEPTED (user, 2026-12-25) |
| D40 | **Notifications.** The bell and a collection are listed, but no events are defined. | Extra work with an unclear result. | "Waiting for my approval" list calculated from records. Stored notifications, email and SMS are not included. | ACCEPTED (user, 2026-12-25) |
| D41 | **Returned material arrives damaged or missing.** D12 records the quantity, but not who pays. | The project's cost would differ between M3 and M4. | The project keeps the cost as "return loss". Material lost on the way **to** a site is a company loss. | ACCEPTED (user, 2026-12-25) |
| D42 | **Who is paid the delivery charge?** D26 makes it an expense, but the supplier bills it on the invoice. | It could be recorded twice, or never paid. | The invoice has one delivery charge field, limited to the ordered charge. Approving the invoice creates the expense once, and voiding the invoice reverses it. It is never part of the material value. For refill orders it is a general company expense. | ACCEPTED (user, 2026-12-25) |

## C. Team and technical choices

| ID | Question | Recommendation | Status |
|---|---|---|---|
| D20 | Who builds the shared parts? The plan says they are nobody's component. | M1 login, sessions, users, permissions, audit log, uploads. M2 quantity helper, document numbers, seed data, exports *(moved from M3 by D56)*. M3 layout, shared UI components, error handling. M4 transaction helper, money helper. *(Error handling moved from M4 to M3 to balance M4's costing work.)* | ACCEPTED (user, 2026-12-25) |
| D21 | JavaScript or TypeScript? | JavaScript. All reference examples use it and it is easier to explain. Zod gives runtime checking. | ACCEPTED (user, 2026-12-25) |
| D22 | Database for development | MongoDB as a single-node replica set in Docker (already installed on this PC). Atlas for the shared demo. Transactions need a replica set. | ACCEPTED (user, 2026-12-25) |
| D23 | Design approach | Tailwind CSS with the UI brief colours as theme tokens. | ACCEPTED (user, 2026-12-25) |
| D24 | Work split | Design, decisions and review happen in the desktop chat. Coding happens in Claude Code in VS Code. | ACCEPTED (user, 2026-12-25) |

## Architecture decisions

Options, advantages and disadvantages are in `design/01_ARCHITECTURE.md`.

| ID | Question | Recommendation | Status |
|---|---|---|---|
| D43 | Architectural pattern | Modular monolith. Inside each module, **action services** use **record services**, never the other way | ACCEPTED (user, 2026-12-25) |
| D44 | Database | One MongoDB database (replica set). Each collection has one owner. Lines are embedded | ACCEPTED (user, 2026-12-25) |
| D45 | Repository | One repository with `client/`, `server/` and a small `shared/` | ACCEPTED (user, 2026-12-25) |
| D46 | Frontend | React single-page app: Vite, React Router, TanStack Query, React Hook Form, Recharts | ACCEPTED (user, 2026-12-25) |
| D47 | Module communication | Direct service calls inside the server, in one transaction | ACCEPTED (user, 2026-12-25) |
| D48 | Git workflow | One protected `main`, short feature branches, reviewed pull requests | ACCEPTED (user, 2026-12-25) |
| D49 | Testing tools | Vitest, Supertest, real MongoDB in Docker, Playwright for a few full flows | ACCEPTED (user, 2026-12-25) |
| D50 | Deployment | One container serves API and website from one address, with MongoDB Atlas. Laptop copy as backup | ACCEPTED (user, 2026-12-25) |

### Conditions on the architecture

The user approved D43 to D50 on 2026-12-25 with these conditions:

1. Each member owns their models, controllers, services, routes and business logic. Exact files: `design/10_REPOSITORY_STRUCTURE.md`, section 5.
2. Cross-module actions use one transaction, opened only by the action service. Record services never open one.
3. Development, test and demo databases must support transactions. The server refuses to start without this.
4. Fake services are only for development and tests. They live outside `server/src`, and `server/dev` is deleted at IC2.
5. Shared and record services have written contracts in `design/05_API_CONTRACT.md`, section 5.
6. All 26 CRUD groups are preserved.

### Found while designing the schema and API

| ID | Question | Why it matters | Recommendation | Status |
|---|---|---|---|---|
| D51 | What rating does a **new supplier** have? | Ratings come from evaluations (D34), so a new supplier has none and cannot be scored | Use a neutral 3.0 out of 5 for scoring, and show a "New" label | ACCEPTED (user, 2026-12-25) |
| D52 | Who may **reverse** a posted record? | The rule needs a different person from the one who posted, so one warehouse manager alone cannot do it | Keep the rule. The company needs at least two warehouse managers and two finance managers. Demo data includes them | ACCEPTED (user, 2026-12-25) |
| D53 | Who **creates** projects and warehouses? | Only the administrator assigns users (D33) | The administrator creates and assigns. The project manager then manages the project | ACCEPTED (user, 2026-12-25) |
| D54 | What is the **expected price** of a material never bought before? | The budget check needs a price | The project manager enters an estimate when approving. It is replaced when the order is issued | ACCEPTED (user, 2026-12-25) |

### Simplification and workload

| ID | Question | Why it matters | Recommendation | Status |
|---|---|---|---|---|
| D55 | Do we accept the **technical simplifications** S1 to S8? | Less repeated code. No CRUD group or business rule is removed | S1 and S3 to S8 accepted with conditions. **S2 rejected** | ACCEPTED (user, 2026-12-25) |
| D56 | Who builds **PDF and CSV exports**? | M3 has the highest workload | M2 builds them, not M3 | ACCEPTED (user, 2026-12-25) |

### Allocation state

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D57 | How do we stop a quantity from being released twice? | Rejecting a requisition gives 120 bags back. Cancelling the returned draft must not give them back again, or the shortage becomes 240 | **The system saves the allocation state and releases only what is still held.** Details: `design/09_DOCUMENT_LINES.md`, section 4 | ACCEPTED (rule stated by the user, 2026-12-25) |

**Both details approved by the user on 2026-12-25:**

1. When an order is closed short, the missing quantity becomes a shortage of the site request again, so it can be bought again.
2. `requisitionedQuantity` means "being bought now". It falls when goods are accepted.

**The user's condition:** received quantities reduce the outstanding purchasing quantity only when they are **accepted and correctly allocated**. These updates and the shortage releases are atomic and never duplicated.

| Part of the condition | How it is met |
|---|---|
| Only accepted | Draft receipts and rejected bags change nothing. Only posting a goods receipt does, and only by the accepted quantity |
| Correctly allocated | The same posting reserves the bags for the request line that the order line points to. If that request needs fewer bags, the rest becomes free stock, visible as such |
| Atomic | Order, requisition, request, reservation, stock, value and audit are saved in one transaction, or none |
| Not duplicated | Repeat key, status check and saved allocation state. Tests T-S10 to T-S13 |

The user also confirmed on 2026-12-25: the final D55 decisions, including repeat protection for budget revisions and every other action with a business effect.

### Corrections from the final design review

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D58 | Accept the corrections for F026 to F031? | Without F026, a closed request could keep an allocation. Without F027, developers would read other modules' data directly | Yes, with the conditions below | ACCEPTED by the user, 2026-12-25 |
| D59 | How are genuine errors corrected after a site is closed? | Under D58 alone, they could not be corrected | The project manager opens the site **for correction only**, with a reason, and closes it again. All authorization, audit, reversal, validation and transaction rules stay. Rules in `design/02`. Tests T-G13 to T-G15 | ACCEPTED (user, 2026-12-25) |

| Condition or correction | Where it is defined |
|---|---|
| Outstanding order quantity and active allocation are two different numbers. Closing a site request ends its allocation once. Issued orders stay open, and their goods become free stock | `design/09`, section 4. T-G01 to T-G06 |
| All updates across modules are atomic and use the same released quantity | `design/05`, section 5. T-G06, T-G10 |
| Read-only methods respect ownership and permission | `design/05`, "Read-only methods". T-G11 |
| A site closes only when nothing is unfinished. Afterwards its records cannot be posted or reversed. A project is completed only when all sites are closed | `design/02`. T-G07 to T-G09 |
| Reversals after dispatch are one listed connection, I20 | Guides, `design/07`. T-G10 |

**Correction of the review text:** the first example for F026 let the allocation fall when goods arrive for a closed request. That was imprecise. The allocation of a closed request must already be 0, as `design/09` says for replenishment. This needs one more method that changes data: `RequisitionRecords.endClaims`, owned by M1 and called by M3 inside the closing transaction.

### Last concerns before the final package

Found in the last check, 2026-12-25. Examples: `FINAL_DESIGN_REVIEW.md`, section 9. The user also confirmed R1 to R8, and that M1 to M4 are used as names until the team is assigned.

**The user approved D60 to D65 on 2026-12-25 with clarifications.** They are part of the text below. Four details follow directly from them and were added to the design:

1. **`correctsId`** on dispatches, transfers and site returns. Without it, a wrong dispatch of a project on hold could be reversed, but the correct one never entered.
2. **`MaterialRecords.get`**: existing work must be able to read an inactive material.
3. **End of a delivery charge commitment.** Without it, a charge that the supplier never bills would block project money forever.
4. **First administrator**: created once by a setup command.

| ID | Question | Why it matters | Recommendation | Status |
|---|---|---|---|---|
| D60 | May an administrator give **themselves** a business role? | One person could create a second role and approve payments | Nobody changes their own roles, places or active state. Administrator is never combined with another role. The last active administrator stays, also when two administrators act at the same moment. Checked on the server. Rules in `design/03`, section 4. Tests T-G16, T-G17 | ACCEPTED (user, 2026-12-25) |
| D61 | What happens to open documents when a **material or warehouse** becomes inactive? | An ordered delivery could be refused at the gate | Inactive blocks new work only. Existing transactions can be completed and corrected with permission. Table in `design/02`. Tests T-G18, T-G19 | ACCEPTED (user, 2026-12-25) |
| D62 | What is blocked while a **project is on hold**? | Members would build it differently | On hold blocks new work only. Completion, reconciliation and authorized correction stay possible. A correct entry after a reversal names the reversed record in `correctsId`. Table in `design/02`. Tests T-G20, T-G21 | ACCEPTED (user, 2026-12-25) |
| D63 | Who pays the **delivery charge** when the site request was closed before the goods arrived? | D42 says project, or company for refill. This case is in between | The project written on the order pays the delivery charge, once, through the approved invoice. The goods become free company stock and are not charged to this project. Rules in `design/08`, section 6. Tests T-G22, T-G24 | ACCEPTED (user, 2026-12-25) |
| D64 | What if a project has **no approved budget**, or a revision would be lower than what is already used? | The budget check would have no meaning | No approved budget: approving requests and issuing project orders is refused. A revision below cost + expenses + commitments is refused. Each amount is counted once. Refill buying has no project and stays separate. Rules in `design/08`, section 13. Test T-G23 | ACCEPTED (user, 2026-12-25) |
| D65 | May the approver of a site request **reduce the quantity**? | The schema has an approved quantity, but the API does not say if it can differ | Full approval, or rejection with a reason. Earlier submitted quantities and reasons stay in the audit history. The field `approvedQuantity` is removed, because it would always equal the requested quantity. Test T-G25 | ACCEPTED (user, 2026-12-25) |

### Module borders and ownership, decided in step F1

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D66 | How strict is the automatic database check (T-S05)? | Lint cannot tell which collection `populate` reaches, so a rule for "another module's collection" cannot be checked reliably | In **all** of `server/src/modules/`, also for a module's own collections: no `populate`, no `$lookup`, `$unionWith` or `$graphLookup` (they read other collections), no `$merge` or `$out` (they can write into another collection), no looking up a model by name, no direct database driver call. Defining your own model in `models/` is allowed, and so is other aggregation on the module's own collection. Inside `models/`, `model()` takes no third argument (a collection name). The rule does not apply to `server/src/common/`, `server.js` or test setup. This is stricter than the earlier wording of D55 S5 | ACCEPTED (user, 2026-12-25) |
| D67 | How can `app.js` and the containers reach inside a module, when `index.js` exposes record services only? | They need routes and action services to connect the server | A narrow exception. `app.js` may import only `modules/*/routes/`. `container.js` and `server/dev/container.dev.js` may import from a module only `actions/`, `records/`, `reports/`, `repositories/` and `index.js`, never models, controllers or routes. Tests may import what they test. Nobody else gets an exception, also not `seeds/`: seeds use `container.js`. All may use `shared/`. A module's `index.js` imports and exports only from its own `records/`. `server/` and `client/` never import each other. `shared/` imports only from `shared/` and from packages Tests cover what these files may and may not import | ACCEPTED (user, 2026-12-25) |
| D68 | Who owns `server/src/config/`? | It was listed under M1, but M4 builds the settings check in step F3 | `config/` belongs to M4 | ACCEPTED (user, 2026-12-25) |

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D69 | Who approves while only one person develops? | Several rules need the approval of another member, and no other member has an account yet | The user develops alone for now. M1 to M4 stay as module ownership. Until other members have accounts, the user reviews each pull request personally, and **required automatic checks replace the approval of another member**. When a second member has an account, the approval rules apply again. This overrides every document that asks for another member's approval. `main` was protected on 2026-12-25, so both checks are required | ACCEPTED (user, 2026-12-25) |
| D70 | Which status and code for broken JSON and for a body that is too large? | `05_API_CONTRACT.md` had none. The security standard says 400 and 413 | 400 `MALFORMED_REQUEST` and 413 `PAYLOAD_TOO_LARGE`, added to the contract | ACCEPTED (user, 2026-12-25) |
| D71 | What decides how many decimals a quantity may have, and which units exist? | D14 says the material. No unit list was written | The unit sets the maximum: `BAG`, `NOS` (pieces) 0 decimals; `KG`, `M`, `M2`, `M3`, `L` up to 3. A material may use fewer, never more. List in `shared/src/quantity.js` | ACCEPTED (user, 2026-12-25) |
| D72 | Which values are too large? | T-N06 needs a limit and none was written | One quantity entry up to 1,000,000. Unit price up to LKR 10,000,000.00. Any money amount up to LKR 1,000,000,000,000.00 | ACCEPTED (user, 2026-12-25) |
| D73 | What does the user get when a transaction still conflicts after the last repeat? | The contract had no code for it | 409 `TRY_AGAIN`, added to the contract. Nothing was saved. At most 5 attempts | ACCEPTED (user, 2026-12-25) |
| D74 | What are the login numbers? | The security plan only suggested some | Password 12 to 128 characters. A session ends after 30 minutes without activity or 8 hours at most. 5 wrong passwords lock the login for 15 minutes. 20 wrong logins from one address in 15 minutes get 429. No forced monthly change | ACCEPTED (user, 2026-12-25) |
| D75 | Which passwords count as common? | A list was required and none was supplied | A short list of our own (`server/src/common/auth/commonPasswords.js`), plus one repeated piece, number or keyboard runs, and the user's own name or email. No download | ACCEPTED (user, 2026-12-25) |
| D76 | What does the scope check do for a role with no assigned place of that kind? | `03_PERMISSIONS.md` lets some roles read places they are never assigned to, and says in section 2 that they see assigned places | A role is limited only for the kinds it is assigned to: `SK` and `WM` warehouses, `SE` sites, `PJ` projects and their sites. Other roles that have the permission see all. **Every** place of a record is checked (an issue is seen by a site engineer only if it goes to their site, from any warehouse). A role that needs places and has none sees nothing. With several roles, each is checked with its own permission and places. Every route names all kinds of places of its record, or it does not start | ACCEPTED (user, 2026-12-25) |
| D77 | Which prefix does each document number have, and when does numbering restart? | The design showed only `PO-` and `GRN-` | `REQ` requisition, `RFQ` request for quotation, `QT` quotation, `PO` purchase order, `GRN` goods receipt, `ISS` material issue (as on the approved screens), `TR` warehouse transfer, `ADJ` stock adjustment, `RR` return receipt, `TD` transit discrepancy, `MP` material plan, `SR` site request, `SRC` site receipt, `USE` consumption, `WST` waste, `RET` site return, `BR` budget revision, `INV` invoice, `DSP` invoice dispute, `PAY` payment, `EXP` material expense. Numbering starts at 0001 again each year, by the Sri Lanka date (D37) | ACCEPTED (user, 2026-12-25) |
| D78 | What does a request get when its `Idempotency-Key` is missing or not valid? | The contract had no code for it | 422 `INVALID_INPUT`, on the field `Idempotency-Key` | ACCEPTED (user, 2026-12-25) |

### Shared input rules, decided in step F13

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D79 | May `shared/` use a downloaded package? (F045) | `CLAUDE.md` puts input schemas in `shared/`, but a browser-safety test allowed only its own files | `shared/` may import `zod`, and nothing else from outside. Only the safety test `shared/tests/money.test.js` changed for this | ACCEPTED (user, 2026-12-26) |

### Errors on screen, decided at the review of F13

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D80 | When does the website show the request ID? | It was shown under every error, also a wrong password, where it only confuses | Only for the error code `UNEXPECTED`, in small text as "Error reference: ...". Not for a wrong password, a locked login, wrong input, not allowed or no connection. Only what the website shows changes: the server still sends the request ID in every answer and writes it in its log | ACCEPTED (user, 2026-12-26) |

### Service contracts, decided in step F15

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D81 | Is the reconciliation check due at IC2 or IC3? `BUILD_PHASES.md` and `design/13` section 6 said IC2, `design/13` section 4 said IC3 | It decides whether the `getCheckFigures` methods are needed now | **IC2.** The row in section 4 is corrected. The IC2 hours in `design/13` section 5 were not recalculated | ACCEPTED (user, 2026-12-26) |
| D82 | Which field names do the service methods use, and which methods does IC2 need? Section 5 named the methods but not their fields | Contract tests fix these names for all four modules | The forward flow only, 35 methods. Names proposed from `design/04` and `design/08`, written in `design/05` section 5 | ACCEPTED (user, 2026-12-26) |
| D83 | May a costing event carry a price for opening stock? `design/08` said the caller sends no price; D15 needs a typed unit cost | M4 has no other way to learn it | Yes, `unitCostCents`, for `OPENING_STOCK` only | ACCEPTED (user, 2026-12-26) |

### First screens of Phase 2

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D84 | When are the screens built? `design/13` puts them at IC3 and IC5 | The user develops alone and reviews every feature in the browser | Build each screen with its feature: users, materials and warehouses now | ACCEPTED (user, 2026-12-26) |
| D85 | Which values has the material category, a "fixed list" in `design/04`? | Budgets are split by it later | Cement and concrete, Aggregates, Steel, Masonry, Timber, Plumbing, Electrical, Finishes, Other | ACCEPTED (user, 2026-12-26) |
| D86 | Where does the `code` of a material or warehouse come from? | It is unique, and no endpoint sends it | The server numbers it: `MAT-0001`, `WH-0001`, with no year, never reused or edited | ACCEPTED (user, 2026-12-26) |
| D87 | What is the "history" of a record with no approvals? | `design/06` puts a history on every details panel | From the audit log: who did what and when, for anybody who may read the record | ACCEPTED (user, 2026-12-26) |
| D88 | May a user be given an unknown or inactive warehouse? (F038) | The design did not say | No, not newly. One the user already has stays | ACCEPTED (user, 2026-12-26) |
| D89 | May two materials, or two warehouses, have the same name? | The design made only the code unique, so the same material could be entered twice | No. Capital letters and spaces at the start and end do not count, and inactive records count too. The database enforces it. A material and a warehouse may share a name | ACCEPTED (user, 2026-12-26) |
| D90 | Where do the codes of projects and sites come from? | They must be unique, and no one types them | The server numbers them: `PRJ-0001` for projects, `SITE-01`, `SITE-02` inside each project. Never edited, never reused. A site code is unique within its project, enforced by the database | ACCEPTED (user, 2026-12-26) |
| D91 | May two projects, or two sites of one project, have the same name? | The same project could be entered twice | No, compared and protected like D89. Two projects may each have a "Site A" | ACCEPTED (user, 2026-12-26) |
| D92 | Which projects does a site engineer see? | D76 limits the role by sites only | Only projects that have a site assigned to them, and in those only their assigned sites | ACCEPTED (user, 2026-12-26) |
| D93 | Which statuses has a phase? | No document lists them | `PLANNED`, `IN_PROGRESS`, `COMPLETED`, any change allowed. Progress 0 to 100 typed by the project manager; planned is 0 and completed is 100. A phase is never deleted. Names are unique within a site | ACCEPTED (user, 2026-12-26) |
| D94 | Which projects and sites may be newly given to a user? (F038) | A finished project needs no new people | Projects that are planned, active or on hold; sites that are active or under correction. What a user already has stays. `ProjectRecords` gets read-only methods for this and for D92 | ACCEPTED (user, 2026-12-26) |
| D95 | What may still be changed when a site is closed or a project completed? | The design only blocked postings and new requests | Only the status. A closed or under-correction site and a completed project are read-only, and a completed project gets no new site. Planned and on hold can be edited | ACCEPTED (user, 2026-12-26) |
| D96 | Which fields of a project are required? | Not said | Name, client name, location and start date; the end date is optional and never before the start. A site needs name and address | ACCEPTED (user, 2026-12-26) |
| D97 | The site-closing checks of D58 need features that do not exist yet | A check that is forgotten lets a site close with material on it | Binding: the feature that creates each kind of record is **not complete** until its site-closing check is built and tested. Listed in `design/13` and `FIXES_NEEDED.md`. Until then, closing a site is only partly checked | ACCEPTED (user, 2026-12-26) |
| D98 | Where does a supplier's code come from? | It is unique, and no one types it | The server numbers it: `SUP-0001`. Never edited, never reused | ACCEPTED (user, 2026-12-26) |
| D99 | May two suppliers have the same name? | The same supplier could be entered twice | No, compared and protected like D89 | ACCEPTED (user, 2026-12-26) |
| D100 | Which values has a supplier category? | Not said | The same fixed list as materials (D85) | ACCEPTED (user, 2026-12-26) |
| D101 | How is a wrong opening stock corrected? | One per warehouse and material; adjustments are only for count differences; posted records are never edited | A linked reversal (D10) by a different warehouse manager (D52), with a reason, only while it is that pair's only movement and nothing is reserved. Quantity and value go back in one transaction; a new opening stock can then be posted | ACCEPTED (user, 2026-12-26) |
| D102 | Which supplier fields are required? | Not said | Name, contact person, phone and at least one category. Email and address are optional | ACCEPTED (user, 2026-12-26) |
| D103 | Does the warehouse manager see the cost they typed? | They have no `finance.cost.read` | No. Nobody without that permission gets a cost or value from the server | ACCEPTED (user, 2026-12-26) |
| D104 | Does the audit log show the cost of an opening stock? | The administrator reads it and has no `finance.cost.read` | The audit entry holds no cost. It is kept only in finance's cost entry | ACCEPTED (user, 2026-12-26) |
| D105 | Where do roles with `finance.cost.read` see stock value? | The stock page lists no cost | In the stock value report (`GET /reports/finance/stock-value`) and its page. Stock pages and addresses carry no cost for anyone. A project manager sees all warehouses there (D76) | ACCEPTED (user, 2026-12-26) |
| D106 | Which rules have reorder and target levels? | Not said | Target never below reorder; 0 means none. May be set before the opening stock. Refused for an inactive material or warehouse. Setting a level counts as first use (D14) | ACCEPTED (user, 2026-12-26) |

**Repository visibility:** the user chose a **public** GitHub repository on 2026-12-25: `github.com/Sashorinth26/ConstructFlow`. Earlier documents planned a private one. Everything committed and pushed can be read by anyone.

### Conditions on D55

| ID | Decision | The user's condition | How it is met |
|---|---|---|---|
| S1 | Accepted | Rejection history, reasons and earlier submissions stay protected | Full copy of every submit in the audit log. Never deletable after a submit. Returned drafts can only be cancelled. T-S01, T-S02 |
| S2 | **Rejected** | Keep reserved quantities and release controls | `reservedQuantity` stays on the request line. Closing releases it. T-C09, T-S10 |
| S3 | Accepted | Explicit contracts, API documentation and contract tests stay | `design/05`, section 5, plus method comments. T-A06 |
| S4 | Accepted | | `.claude/rules/` |
| S5 | Accepted | No unauthorized access to another module's data | Lint rule and automatic check. T-A03, T-S05 |
| S6 | Accepted | Complete function, validation, history and usability | `design/06`, section 2, rule 15. T-S09 |
| S7 | Accepted | Special business logic stays outside helpers | `design/10`, section 4. T-S06, T-S07 |
| S8 | Accepted for listed status-only approvals | No duplicate approvals, audit entries or effects. Strong protection for all material transactions | Five approvals without a key: requisition, purchase order, material plan, budget, budget override. T-S04 |

**S8, correction:** the proposal listed six approvals and said that all change only a status. That was wrong for the **budget revision**: its approval also replaces the budget amounts. Following the user's condition, it keeps the key.

### Documentation requirement

The user requires learning guides that are maintained together with the code (2026-12-25). Five guides are in `docs/guides/`. The rules are in `design/12_CODING_STANDARDS.md`, section 9, and in `CLAUDE.md`.

## Open: found while building suppliers and opening stock

| ID | Question | What the documents say | Now | State |
|---|---|---|---|---|
| D107 | What does a costing reversal receive? | `design/05`, section 5: `reverse(source, session)`, the source document. `design/08`, rule 5: the original entry's ID | Accepted by the user on 2026-12-26, as built: the source document. `design/08`, rule 5, corrected | **ACCEPTED** |

## Accepted: project budgets (user, 2026-12-26)

| ID | Question | What the documents said | Decision | State |
|---|---|---|---|---|
| D108 | May a project get a new budget after one was cancelled? Who may not approve? | `design/04`: unique project (active). "Never the preparer or submitter" | One budget per project that is not cancelled, so a new one may follow a cancelled one. Whoever created, **edited** or submitted a budget cannot approve it. An approved budget cannot be cancelled; it changes only through a revision (M4.6, not built) | ACCEPTED (user, 2026-12-26) |
| D109 | May a category be 0, must the total be above 0, must all categories be filled? | Not said | An explicit 0 is allowed and saved. A category left out is not budgeted. A draft may total 0; submit needs more than 0 | ACCEPTED (user, 2026-12-26) |
| D110 | For which project statuses may a budget be created, submitted and approved? | `design/02`: budget allowed on hold | Planned, Active and On hold. Not Completed. Editing a draft, reject and cancel stay allowed | ACCEPTED (user, 2026-12-26) |
| D111 | What do "used" and "available" show while costs and commitments are not built? | Not said | "Not tracked yet". The server sends no figure. The real `BudgetRecords` only reads the approved budget; the over-budget check stays a fake; no budget-position address or export yet | ACCEPTED (user, 2026-12-26) |
| D112 | Can somebody decide on a record that changed after they opened it? (found in the review of pull request 13) | The server checked only the status | No. Submit, approve, reject, cancel and every later decision send the version the person was looking at. It is required, and checked inside the transaction after the status, so a repeated approval still gets `WRONG_STATUS` (D55 S8). An old version gets 409 `OLD_VERSION` and changes nothing. The page then loads the record again and never decides by itself. In the shared `statusChange` | **ACCEPTED** |
| D113 | Who sees amounts in the audit log? (F068) | Anybody with `shared.audit.read` | Only who has the permission to read that record **and** has it in their scope, by the same scope rules. Otherwise the server removes the amounts from the answer; the saved entry is never changed. An unknown project counts as outside for anybody limited to projects. No new audit permission. Later records with prices get a rule of their own | **ACCEPTED** |

## Accepted: way of working (user, 2026-12-26)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D114 | When does the user review the screens by hand? | A review after every task slows the build | When the complete system is built, with `docs/MANUAL_ACCEPTANCE_TEST_PLAN.md`. Automated, integration, security and browser tests and the GitHub checks still run after every task, none weakened or skipped. Every pull request still needs the user's approval before merging. A critical issue that needs a manual review now is reported at once | **ACCEPTED** |

## Accepted: safe repeated requests (user, 2026-12-26)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D115 | May a saved answer of an `Idempotency-Key` be given without checking access again? (F046) | A user who lost access within 24 hours saw it once more | No. Before any saved answer, and before `KEY_REUSED`, the server reads the user again and checks the **current** permission and the record's **current** scope, with the same rules as every request, on every path. `repeats.run` refuses to work without an access check from the action. Access only, never status: an honest repeat gets the first answer although the record has moved on. A refused repeat changes nothing (401, 403 or 404 as usual). Saved answers hold no cost or price. Site request approval is not complete without this | **ACCEPTED** |

## Accepted: material plans and site requests (user, 2026-12-26)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D116 | May a site have more than one active plan? | A material appears once in a plan, and revisions are not built | Several plans for one site | **ACCEPTED** |
| D117 | When does a request take quantity from the plan? | `design/02` said submit, `design/09` section 4 said approval | At submit. Rejecting or cancelling gives it back once; closing gives back what is closed. Replaces the line in `design/09` | **ACCEPTED** |
| D118 | What does the budget page show once commitments exist? | D111 showed no figure | Committed, Used and Available from the formula of `design/08` section 13, for an approved budget. Replaces D111. Because they are made of prices, they are sent only to roles with `finance.cost.read` (D103), so not to the procurement manager | **ACCEPTED** |
| D119 | Priorities, the expected price before any purchase, and planned projects | Not said | Priorities `NORMAL` and `URGENT`. The expected price is the latest purchase price; until there is one, the latest opening stock cost. A planned project may have plans approved; a site request needs an active project and site | **ACCEPTED** |
| D120 | May a request take more than the plan has left, with a reason? | `design/09` allowed "or a manager's reason" | No, never. Said by the user with the task | **ACCEPTED** |

## Accepted: who sees a cost or budget figure (user, review of pull request 14, 2026-12-27)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D121 | A user has two roles on different projects. Which figures do they see? (F078) | The role on one project showed the figures of another | A cost or budget figure is sent only when a role that gives that permission also has this record in its scope. `finance.cost.read` and `finance.budget.read` are checked separately, each with its own roles. One shared check, `ScopeService.allows`, used for requests, budgets and the audit log | **ACCEPTED** |
| D122 | Where are goods for a site request delivered? | Two different warehouses for one need would break the link to the request and its reservation | Always to the supply warehouse of that site request. The server sets it and never takes it from the client; the form only shows it. A refill chooses its warehouse. Decided by the user | Accepted |
| D123 | Free stock arrives after a request was approved with a shortage. May the shortage still be requisitioned? | The shortage is saved at approval; newer stock is not reserved for the request | Yes. The available stock of the delivery warehouse is shown beside each line to the person who prepares and the person who approves. The free stock stays unreserved (F081): ask the user about it before material issues are built. Decided by the user | Accepted |
| D124 | What does approving a requisition check and show? | The budget is already checked at request approval and will be checked when an order is issued | No budget check. A requisition shows no price and no budget figure. Every step sends the version (D112); submit, reject and cancel also use a repeat key. Exports come later (F073). Accepted by the user | Accepted |
| D125 | Does a user who is only a project manager see refill requisitions? | A refill has no project (D13) | No. Accepted by the user | Accepted |

## Accepted: requests for quotation (user, 2026-12-28)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D126 | May a draft requisition of a closed site request be edited? | Nothing more may be bought for a closed request (D58) | No. It can be cancelled, or deleted if it was never submitted. Decided by the user | **ACCEPTED** |
| D127 | May a requisition line be in two requests for quotation? | The same need could be asked and ordered twice | It is in at most one open RFQ (DRAFT or SENT). After that RFQ is closed or cancelled, the line may be asked again. Decided by the user | **ACCEPTED** |
| D128 | May a requisition with an open RFQ be cancelled? | Suppliers would price something that is no longer wanted | No. The RFQ is cancelled first. The message names it. Decided by the user | **ACCEPTED** |
| D129 | How many suppliers must be invited? | One price cannot be compared | At least 1. With only 1, the screen reminds that 2 or more allow a comparison. Decided by the user | **ACCEPTED** |
| D130 | What does "send" do? | The design did not say how a supplier is told | It records that the RFQ was sent. The system sends no email; the officer contacts the suppliers. Decided by the user | **ACCEPTED** |
| D131 | May the due date of an RFQ be in the past? | A supplier cannot answer by a day that is over | No. Creating, changing the date and sending are refused if it is before today in Sri Lanka (D37). Today is allowed. Chosen by the user | **ACCEPTED** |
| D132 | May a supplier be invited whose categories do not include the materials of the lines? | Categories may be incomplete | Yes, any active supplier. The form shows each supplier's categories and marks those that match no chosen line. Chosen by the user | **ACCEPTED** |

## Accepted: choices made while building requests for quotation (user, 2026-12-28)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D133 | May a scoring weight have decimals? | Weights must total exactly 100 | No, whole numbers only. Proposed in pull request 16, accepted by the user | **ACCEPTED** |
| D134 | How many suppliers may one RFQ invite at most? | D129 gave only the lowest number | 20. Proposed in pull request 16, accepted by the user | **ACCEPTED** |
| D135 | Until when may the weights of a sent or closed RFQ be changed? | D25 locks them at the first quotation | Until the first quotation is recorded, also after sending or closing. Proposed in pull request 16, accepted by the user | **ACCEPTED** |
| D136 | A supplier on a draft RFQ becomes inactive. What happens to the draft? | Inactive blocks new work only (D61) | The draft keeps the supplier, but cannot be sent with them. Proposed in pull request 16, accepted by the user | **ACCEPTED** |

## Accepted: supplier quotations (user, 2026-12-28)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D137 | When may a quotation be recorded? | A supplier may answer late | Only while its RFQ is SENT. After the due date it is still accepted and marked "Late". Decided by the user | **ACCEPTED** |
| D138 | What does selecting a quotation change? | The same need could be asked or bought twice | It closes the RFQ in the same transaction. The other RECORDED quotations become NOT_SELECTED. A requisition line with a selected quotation cannot be in a new RFQ. Selection is possible from a SENT or CLOSED RFQ, and is refused if one of its lines is in another open RFQ or already has a selected quotation. Decided by the user | **ACCEPTED** |
| D139 | Can a selection be undone? | A wrong selection would block the lines | No. Before an order exists, the procurement manager can cancel the requisition. A selected quotation of a cancelled requisition can never become an order. Decided by the user | **ACCEPTED** |
| D140 | Which values may a quotation hold? | A free or impossible offer would distort the score | Unit price above 0; discount from 0 to below 100 percent; delivery 1 to 365 whole days; delivery charge 0 or more. Decided by the user | **ACCEPTED** |

## Accepted: choices made while building supplier quotations (user, 2026-12-29)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D141 | May a quotation hold the supplier's own reference number? | Staff match it with the paper offer | Yes, in an optional field. Decided by the user | **ACCEPTED** |
| D142 | What if a price is less than one cent after the discount? | A free line would distort the score | It is refused. Decided by the user | **ACCEPTED** |
| D143 | May a quotation be withdrawn after its RFQ is closed? | A supplier can take an offer back late | Yes. Decided by the user | **ACCEPTED** |
| D144 | May a quotation be recorded for a project on hold or a closed site request? | The offer arrived and should be kept | Yes. Only selecting is refused. Decided by the user | **ACCEPTED** |
| D145 | How does the finance manager read quotations? | They may not open RFQs | Through a "Quotations" menu page. Decided by the user | **ACCEPTED** |
| D146 | Who sees the reason typed at selection in the audit log? | It can mention prices | It is hidden from readers who may not see prices. Decided by the user | **ACCEPTED** |
| D147 | What does the RFQ list show? | Staff see which requests have answers | The number of quotations received. Decided by the user | **ACCEPTED** |

## Accepted: purchase orders (user, 2026-12-29)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D148 | May a selected quotation that has expired be ordered? | The supplier may no longer give the price | Yes. If it is expired when the order is issued, the person issuing types a note that the supplier confirmed the price. Who, when and the note are saved. Decided by the user | **ACCEPTED** |
| D149 | Who sees order prices, totals and the delivery charge? | Storekeepers and warehouse managers read orders | People with `procurement.quotation.read`, or `finance.cost.read` for that project (D121). Others see materials, quantities, dates and status. Also in the list, history and audit log. Decided by the user | **ACCEPTED** |
| D150 | When is the promised date checked? | An approval can happen after the date | Today or later in Sri Lanka when the order is created, changed or submitted. Not again at approval or issue. Decided by the user | **ACCEPTED** |
| D151 | May a requisition with an order be cancelled? | The order would have no request behind it | No, while it has an order that is not cancelled. The message names the order. Decided by the user | **ACCEPTED** |

**Made while building:** shown to the user and accepted by them on 2026-12-29 (D154).

- `design/05` names `RequestRecords.setExpectedPrice` for issuing an order. It is not called. A request line holds one expected price, but only the ordered quantity has the order price. Instead the budget position asks `OrderRecords.getOrderedPrices` and prices exactly that quantity at the order price. The method stays for later use.
- Reasons typed on an order (return, cancel, close short, price confirmation) are hidden from readers who may not see prices, like D146.
- Creating or editing a draft is allowed on hold or with inactive records, as the `design/02` table says. Submit, approve and issue are refused.
- A partly ordered requisition can still get a request for quotation and a selection for its other lines.

## Accepted: after the review of pull request 18 (user, 2026-12-29)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D152 | May an order with a line closed short be cancelled? | The closed quantity is short again, so cancelling let the same goods be ordered twice (F088) | No. The remaining lines are closed short instead. As a second protection, an order for a site request needs every line to still hold its full claim. Decided by the user | **ACCEPTED** |
| D153 | Can lines of a partly ordered requisition be given up? | Lines that will not be bought kept their claim on the shortage | Yes. The procurement manager releases lines without an order that is not cancelled and without an open RFQ, with a reason, the version and a repeat key. Lines of one selected quotation are released together. Only what is still claimed goes back, once. A released line is never asked for, selected or ordered again from that requisition. The requisition becomes ORDERED when all other lines are ordered. Allowed on hold and with inactive records. Decided by the user | **ACCEPTED** |
| D154 | Are the choices made while building purchase orders accepted? | They were made without a decision | Yes, all four above. Also: an order may be cancelled even if that raises the commitment above the budget. Decided by the user | **ACCEPTED** |

## Accepted: goods receipts (user, 2026-12-29)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D155 | Which received date is allowed? | A wrong date falsifies delivery records and supplier performance | Today or earlier in Sri Lanka, and not before the day the order was issued. Checked when the draft is created, changed and posted. Decided by the user | **ACCEPTED** |
| D156 | May a delivery note number be used twice? | The same delivery could be entered twice | The number is required and is not used twice for one purchase order, ignoring upper and lower case and extra spaces, unless the earlier receipt was reversed. The database enforces it. Decided by the user | **ACCEPTED** |
| D157 | Can a receipt where everything was rejected be posted? | The rejection must be on record | Yes. It saves quantities and reasons and changes no stock, cost, order quantity or allocation. Decided by the user | **ACCEPTED** |

**Made while building:** shown to the user and accepted by them on 2026-12-29.

1. A receipt is prepared and posted only for an order that is Issued or Partly received. Extra goods that arrive after an order is complete cannot be recorded.
2. The person who prepared or edited a receipt can neither post nor reverse it, also with both roles (design/03, "another person").
3. Goods accepted for a site request stay committed in the budget at the order price until they reach the site (design/08, section 13; F070).
4. Post and reverse send the version the person is looking at, as every decision does (D112).

## Accepted: material issues (user, 2026-12-29)

| ID | Question | Why it matters | Decision | Status |
|---|---|---|---|---|
| D158 | A goods receipt is reversed after some of its goods were sent. It reserved 70 bags for a request, only 50 are still reserved, and the warehouse has other free bags. May they be used? | Refusing would leave a wrong receipt on record although the stock is there | Yes. The bags still reserved are released and go back to "being bought". The rest is taken from free stock, at the current average cost, with a purchase correction difference (design/08, section 10). The bags that were sent stay sent, so they are not bought again; when the order delivers again they arrive as free stock. Refused when the free stock is not enough. Decided by the user | **ACCEPTED** |
| D159 | How do free stock and the shortage of an approved request belong together (F081)? | The same need could be met from stock and bought as well | The warehouse manager of the request's warehouse can reserve free stock for an approved, open request, line by line, with the quantity, the version, a repeat key and an audit entry. At most the smaller of the free stock and the unclaimed shortage (design/09, section 4), both read inside the transaction. Every active requisition claim counts (submitted, approved, partly ordered, ordered); a draft claims nothing. Reserving never changes a claim or an order, and no cost or budget figure. Blocked when the project is on hold; allowed for an inactive material or warehouse. New permission for the warehouse manager only. The page says that the reservation ends only when the goods are sent or the request is closed, and shows free stock, reserved, being bought and unclaimed shortage beside each line. Decided by the user | **ACCEPTED** |
| D160 | Is the vehicle number needed for a dispatch? | A delivery on the way must be traceable | It is required for every dispatch. Decided by the user | **ACCEPTED** |
| D161 | Which received date is allowed for a site receipt? | A wrong date falsifies the delivery record | Today or earlier in Sri Lanka, and not before the day the issue was dispatched, as D155. Checked inside the confirmation. Decided by the user | **ACCEPTED** |
| D162 | A site receipt is reversed while its missing quantity has no decision. What happens to the missing-delivery record? | The design had no status for it | It becomes CANCELLED, a status only the system sets. It stays visible with the reason of the reversal and counts for nothing: not for closing a site, not for replacements. Confirming again makes a new record. Decided by the user | **ACCEPTED** |
| D163 | May a site receipt be reversed while its missing goods are marked Found and the finance manager has not decided? | Otherwise a receipt with a wrong accepted quantity could never be corrected | Yes. The record becomes CANCELLED (D162), and the warehouse manager confirms Found again after the new receipt. A record with a finance decision (loss authorized or returned to stock) still refuses the reversal. Decided by the user | **ACCEPTED** |
| D164 | While a project is on hold, may a correct dispatch (correctsId) send more than the reversed one? | On hold blocks new work (D62) | No. While on hold it may hold only lines of the reversed dispatch, each at most its quantity, checked inside the dispatch. An active project has no extra limit. Decided by the user | **ACCEPTED** |
| D165 | Found goods are returned to stock and the request is still open. Reserved or free? | The request still needs them | Reserved again for that request line, as when a dispatch is reversed. For a closed request they become free stock and are given back to the material plan (F089). Decided by the user | **ACCEPTED** |
| D166 | What does one replacement issue cover? | An issue has one `replacesDiscrepancyId`, and each missing material has its own record | One record and one line: the same request line, at most the missing quantity. One replacement per record that is not reversed; after its reversal a new one may be made. Two missing materials need two issues. Allowed only after the finance decision. Decided by the user | **ACCEPTED** |
| D167 | An authorized loss is reversed. In which state is the missing-delivery record? | The design said "marked as found". A loss authorized from Open then became Found with no warehouse confirmation, and could be returned to stock. Found by the review of pull request 21 | Reversing a loss puts the record back to the state before the decision: FOUND only if a warehouse manager had confirmed the goods, otherwise OPEN, and the warehouse manager must confirm before a return to stock. The service also refuses a return to stock without that confirmation. Decided by the user | **ACCEPTED** |
| D168 | Four choices Claude Code made while building M3.4 | Each went beyond the design | All four accepted by the user on 2026-12-30: a loss is not reversed once the goods were replaced, reserved, bought or planned again; a delivery may be confirmed while a site is open for correction; missing deliveries are one page with a panel; the new service methods in `design/05_API_CONTRACT.md` | **ACCEPTED** |

## D. Only people outside this project can answer

- [ ] Official SLIIT ISP rubric: is AI compulsory? How is individual work marked? Are AI coding tools allowed, and must they be declared?
- [ ] Supervisor approval of the title and scope
- [ ] At least one interview with a contractor, storekeeper or site engineer
- [ ] Which team member owns which module
- [ ] Final submission date. A 12-week schedule is assumed until confirmed
