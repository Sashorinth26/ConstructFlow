<!-- Text copy of originals/ConstructFlow_Security_OOP_Error_Handling.docx, converted so Claude Code can read it. -->

# ConstructFlow

Security, object-oriented programming and error handling standards

Mandatory implementation guide for the SLIIT ISP team. Version 1.0 (proposed), 25 December 2026.

# 1. Engineering policy and threat model

All four members will implement the same security, validation, OOP and exception-handling standard. The goal is a reliable university system with defensible business controls, not a claim of production certification. The downloadable prototype uses synthetic data and simulated roles; do not confuse it with production authentication.

| Threat / failure | Required control |
|---|---|
| Unauthorized staff reads or approves another project | Authentication plus server-side permission and project/warehouse assignment checks on every request. |
| Tampered price, quantity, supplier or role | Validate allowlisted payloads; read trusted references and prices from database; never accept client roles or computed totals. |
| Stock duplication or negative balance | Atomic posting, unique event keys, conditional update, transactions and race tests. |
| Fake/duplicate invoice or payment | PO/GRN line matching, prior invoiced quantities, unique supplier invoice and payment references, manager approval. |
| Data theft through export or upload | Scope export to assigned records, whitelist uploads and secure storage; log downloads. |
| Session theft, injection and exposed secrets | HTTPS, protected session cookies, CSRF and injection controls, rate limits and secrets outside source. |
| Loss/corruption and accidental delete | Immutable posted transactions, authorized reversal, backups, restore tests, audit history. |

## Core priority

Implement authentication, authorization, validation, transaction integrity, audit and errors before adding optional features. Every sensitive action must fail closed. The approved requirements are provisional until validated with a real client and the official rubric.

# 2. Authentication and session management

Recommendation: a same-origin React and Express deployment using server-managed sessions. A securely implemented access/refresh token design is also possible, but choose one, not both. Do not store secrets or long-lived bearer tokens in Local Storage.

| Control | How to implement |
|---|---|
| Identity | Login with approved employee account. Admin provisions users; public sign-up not required. Store unique normalized username/email and account status. Never return password hashes. |
| Password hashing | Use maintained Argon2id package with calibrated parameters; OWASP baseline 19 MiB, 2 iterations, parallelism 1. If unavailable, select suitable scrypt; bcrypt only with justified constraints. Never plaintext or fast unsalted SHA. |
| Session lifecycle | Use unpredictable session IDs, server-side expiry, rotate on login/privilege change, invalidate on logout/deactivation. Cookie Secure (HTTPS), HttpOnly, SameSite=Lax or Strict, narrow host scope. |
| CSRF and CORS | Cookie-authenticated unsafe methods require a CSRF token and origin validation; SameSite is supplemental. Same-origin default; narrowly allow trusted origins, not wildcard credentials. |
| Login protection | Rate limit and throttle abuse by account/IP; generic login failure; avoid disclosing account existence; log safely. Consider MFA for managers in commercial deployment. |
| HTTPS and headers | TLS in deployment; secure headers such as CSP, frame protection and nosniff. Prevent cache of sensitive responses; do not use debug credentials in production. |

## Implementation sequence

- Build User model with password hash and active flag; implement login, logout and /auth/me.

- Add session/auth middleware before protected routes; obtain user identity from trusted server context.

- Test missing/expired/deactivated session, bad password, repeated login, CSRF attempts and logout.

Reference: OWASP Password Storage Cheat Sheet

Reference: OWASP Session Management Cheat Sheet

# 3. Authorization and separation of duties

Authentication identifies a user; authorization decides whether that user can perform the particular operation on the particular resource. UI hiding is convenience only. Deny by default and check permissions on every backend route, then within services for sensitive state transitions.

| Role | Allowed primary operations | Restricted action |
|---|---|---|
| Procurement officer | Supplier/draft requisition/quote/PO creation and edit. | Cannot approve own purchase or post GRN/payment. |
| Procurement manager | Authorize requisition and PO; review quotations. | No inventory or finance posting. |
| Storekeeper / warehouse manager | Prepare warehouse events; authorized manager posts within assigned warehouse. | Cannot change quote/PO price or invoice. |
| Site engineer / supervisor | Plan/request, confirm assigned site receipt, usage/waste/return. | No warehouse posting, invoice approval or other-project access. |
| Project manager | Approve material plan/request within assigned project; read cost summary. | Cannot fabricate supplier receipt/payment records. |
| Finance officer / manager | Enter invoice/payment/budget; authorized manager approves verified items. | Cannot edit PO or receipt quantities. |
| Administrator | Manage accounts and role assignments. | Does not automatically approve business transactions. |
| Owner / auditor | Authorized read-only dashboard, reference data, reports and audit. | No mutation or approval. |

## Role and object checks

Use named permissions such as procurement.po.issue or inventory.grn.post. Middleware verifies user permission, then repository queries filter by permitted project/warehouse and record ID. Verify ownership/assignment on child records as well. Prevent self-approval when a distinct approver is required. Do not trust client-supplied role, userId or project assignment.

Reference: OWASP Authorization Cheat Sheet

# 4. Component-specific controls — M1 and M2

## M1 Supplier and Procurement

| Control | Acceptance criterion |
|---|---|
| Supplier master | Code unique; valid contact fields, rating range; cannot remove supplier used by open orders; deactivation blocks new offers. |
| Requisition approval | Only approved site shortage/authorized purchase; quantity bounded by unresolved requirement; manager cannot approve own request under separation policy. |
| Quotation scoring | Backend derives price, delivery and quality data from comparable validated records. Reject zero/negative values and invalid rating. |
| PO issue | Authorized approver; active supplier and approved requisition; immutable agreed price/quantity snapshot; duplicate issuance blocked. |
| PO receipt status | Read authoritative M2 accepted quantity totals. No direct client edit of received quantity. |

## M2 Inventory and Warehouse

| Control | Acceptance criterion |
|---|---|
| Material, warehouse | Standard unit and material code controlled; assigned warehouse access. No unit changes for referenced material. |
| GRN accepted quantity | Issued PO line exists; 0 ≤ accepted ≤ delivered; accepted + rejected = delivered; accepted does not exceed remaining order quantity under core policy. |
| Posting | Atomic balance and immutable movement record; unique reference/idempotency; posting again rejected; authorized warehouse only. |
| Material issue | Approved request and available stock; conditional stock decrement; reject concurrent insufficient balance. |
| Returned materials | Link M3 dispatched return; accepted usable qty bounded by outstanding return; cannot post same return twice. |
| Optional transfer/adjustment | Dispatch and receipt separately; reason and manager authorization; history preserved. |

# 5. Component-specific controls — M3 and M4

## M3 Site Material Planning and Utilization

| Control | Acceptance criterion |
|---|---|
| Project access | Only assigned site/project staff can change the project-related plan, request or consumption records. |
| Plan and request | Valid material and positive planned quantity. Warn on requests above approved plan; obtain authorized override under policy. Cancel only unprocessed. |
| Site receipt | Reference actual warehouse issue; accepted quantity bounded by outstanding issue; one confirmed receipt in simplified core. |
| Consumption/waste | Record finite positive quantities; prevent site balance below zero; distinguish productive use and waste. |
| Returns | Require unused site stock; deduct at dispatch; M2 posts usable receipt once. |
| Variance/waste alerts | Derive from approved plan and posted records; handle zero denominators and define material-specific threshold. |

## M4 Cost, Invoice and Supplier Payments

| Control | Acceptance criterion |
|---|---|
| Budget | Positive approved amount; authorized review; recognized cost basis defined; no duplicate charge when paying invoices. |
| Invoice | Unique supplier + invoice number; valid linked PO line, approved supplier, exact price and remaining billable quantity. |
| Match/approve | Re-run three-way match at approval within a transaction; lock/conditionally update relevant aggregate to guard concurrent approvals. Mismatch blocks payment. |
| Payment | Approved invoice only; positive amount ≤ current unpaid balance; unique external reference; atomic confirmation; no real bank transfer. |
| Financial reports | Use integer cents or Decimal128; consistent rounding; restrict sensitive details and exports to permitted users. |

# 6. API, data and operational security

| Control | Required implementation |
|---|---|
| Input and NoSQL injection | Schema validation for IDs, strings, enums, lengths, range and numbers; reject unexpected keys, object-shaped IDs and raw operators. Construct explicit queries; never pass req.body or arbitrary query filters directly to MongoDB. |
| XSS and exports | React escapes rendered text by default; avoid unsafe HTML injection. Encode where appropriate. Sanitize CSV cells starting with spreadsheet formula markers. |
| Mass assignment | Explicit DTO fields and separate commands for status changes. Ignore/reject client totals, actor IDs, approval flags and internal fields. |
| Uploads | Optional invoice/quotation PDF and image attachments: allowlist types/extension, verify signatures, size limit, random server filename, store outside public root, authorize downloads, scan if available. Never execute file. |
| Secrets and DB | Environment config validated at startup, .env ignored, restricted DB user with least privileges, DB network access controlled. Separate dev/test/staging. |
| Audit logging | Log actor, action, entity/reference, timestamp, outcome and request ID; capture reason/version where useful. No passwords, tokens, full sensitive documents in logs. Protect audit from normal users. |
| Backup and recovery | Set backup cadence, encryption and access; test restore to isolated DB; document steps and retention. Never overwrite production from a demo reset. |
| Dependency hygiene | Use lockfile, maintained packages, review vulnerability results, patch regularly; no exposed debug endpoints. |

Reference: OWASP REST Security Cheat Sheet

Reference: OWASP File Upload Cheat Sheet

# 7. Required object-oriented programming design

Use business service classes and injected dependencies to make modules understandable and testable. Mongoose schemas and React functional components are valid; OOP must be demonstrated through meaningful responsibilities, not needless inheritance.

| Concept | ConstructFlow application |
|---|---|
| Class and object | ProcurementService, InventoryService, SiteService and FinanceService instances own domain methods. |
| Encapsulation | Private helpers and public service methods centralize numerical and state rules; controllers cannot bypass posting methods. |
| Abstraction | Repository/adapter contract exposes findById, insert, query and transactional operations; caller does not need MongoDB implementation details. |
| Inheritance | AppError base class with ValidationError, ConflictError, ForbiddenError and NotFoundError. Avoid making unrelated modules inherit just for marks. |
| Polymorphism | Different report exporters implement export(records) (CSV/PDF) or repository interfaces allow in-memory test and Mongo production adapters. |
| Composition and dependency injection | Services receive repositories, audit and policy dependencies via constructor for unit tests; no global hidden mutable business state. |

## Illustrative service skeleton (not complete production code)

class InventoryService {
  constructor(stockRepo, movementRepo, transactionRunner, audit) {
    this.stock = stockRepo; this.movements = movementRepo;
    this.transactions = transactionRunner; this.audit = audit;
  }
  async dispatchIssue(input, actor) {
    return this.transactions.run(async session => {
      const issue = await validateApprovedIssue(input, actor, session);
      await this.stock.decrementIfAvailable(issue, session);
      await this.movements.insertUnique(issue, session);
      await this.audit.record('issue.dispatched', actor, issue.id, session);
      return issue;
    });
  }
}

The transaction runner, validation, repositories and authorization must be implemented; this sketch demonstrates dependency injection and encapsulation.

# 8. Error handling and HTTP contract

Never catch an error and return success. Validate early, throw typed business errors, roll back unfinished work, and translate centrally. Known failures use stable error codes. Unexpected details are logged privately with request ID.

| HTTP | Example error and UI behavior |
|---|---|
| 400 | Malformed JSON, invalid syntax; show message and correct input. |
| 401 | Missing/expired authentication; return to login. |
| 403 | Authenticated user lacks permission; show access denied. |
| 404 | Record unavailable (including appropriate non-disclosure policy). |
| 409 | Duplicate reference, invalid state transition, insufficient stock, concurrent update; refresh data and review. |
| 413 / 415 | Too-large payload or unsupported media type; choose supported input. |
| 422 | Domain validation failed, e.g. negative amount or invalid quantity; show field errors. |
| 429 | Rate limit; retry after appropriate delay. |
| 500 | Unexpected server error; generic message with request ID; log private cause. |

## Illustrative Express pattern

class AppError extends Error {
  constructor(code, status, message) {
    super(message); this.code = code; this.status = status; }
}
class ConflictError extends AppError {
  constructor(message) { super('CONFLICT', 409, message); } }
const asyncRoute = fn => (req, res, next) =>
  Promise.resolve().then(() => fn(req, res, next)).catch(next);
// Mount after routes. Keep private cause in protected logs.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const known = err instanceof AppError;
  logSafely(err, req.id);
  res.status(known ? err.status : 500).json({error: {
    code: known ? err.code : 'INTERNAL_ERROR',
    message: known ? err.message : 'Unexpected problem',
    requestId: req.id }}); });

Use try-catch for recovery, database error translation and cleanup. React must show loading, success, field errors and retry states.

# 9. Atomic operations, consistency and testing

Use a replica set or MongoDB Atlas when multi-document transactions are required. One transaction includes business validation, conditional state change, inventory/finance totals, unique movement or payment reference, and audit event. Avoid external effects inside retryable transactions.

| Critical test | Expected result |
|---|---|
| Duplicate post on GRN, issue, site receipt or return | One confirmed event only; repeated request returns conflict or original idempotent result; balance unchanged. |
| Two simultaneous warehouse issues | Conditional update prevents overdraw; failure rolls back partial records. |
| Two concurrent invoice approvals or payments | Recompute remaining billable/outstanding and update authoritative summary atomically; one excess rejected. |
| Bad JSON, wrong types, unknown fields | Validation failure; no mutation or stack trace. |
| Changing URL ID to another site/warehouse | Record inaccessible; no read or mutation, even if UI button hidden. |
| Forged status/role or computed price | Server ignores/rejects untrusted fields and verifies permission. |
| Invalid quote, invoice mismatch, excessive consumption | Specific business error; UI displays correct message; no incomplete posting. |
| Upload invalid type or oversized file | Rejected without exposing private storage path. |
| Unexpected DB failure | Transaction abort; protected error log with request ID; safe user-facing error. |
| Backup and restore | Restore isolated database and verify sample accepted quantities, payment balances and audit history. |

## Per-member evidence

Present authorization route tests, unit tests for each formula, positive/negative CRUD tests and a module integration test. Show one exception caught and explained in viva; never count an error handler alone as proof that a failure is correctly handled.

Reference: MongoDB manual — Transactions

# 10. Implementation gates and sign-off

| Stage | Must be demonstrated before proceeding |
|---|---|
| Shared foundation | Agreed roles/permissions and project access; login/logout; schema validation; application error class and error middleware; separate secrets and test fixtures. |
| M1 | Supplier and requisition lifecycle, meaningful weighted scoring, protected PO authorization, invalid quote and approval tests. |
| M2 | GRN/issue/return validation, consistent stock movement service, duplicate and concurrency tests. |
| M3 | Project/plan/request/receipt/consumption/waste/return rules, site authorization, plan and balance tests. |
| M4 | Budget/invoice/matching/payment controls, amount precision and duplicate/overpayment tests. |
| Team verification | Integrated end-to-end scenario, authentication/authorization regression, negative inputs, audit and backup restore demonstration. |
| Release | Security and dependencies reviewed, real secrets excluded, demo reset disabled for production, test evidence and rollback plan documented. |

## Required coding checklist

- No real data or keys in repository; .env.example contains names only.

- Every endpoint has server-side authentication, action permission, scope and payload validation.

- All posted records maintain an authoritative reference and cannot be silently deleted.

- Each member shows a service class, typed error, unit test and actual report aggregate.

- Stock and financial events use transactions, conditional updates and unique IDs; retry safely.

- Error responses include correct status and safe message; no traces or sensitive fields.

- Approved access to reports and attachments; safe charts and CSV exports.

- All acceptance tests passed or known limitations documented.

The HTML/Node sample is intentionally a local teaching demonstration, not production-safe MERN authentication or a compliance-certified system. Upgrade and verify the controls in this document before handling real company data.
