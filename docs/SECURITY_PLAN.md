# Security plan

Builds on `reference/02_SECURITY_OOP_ERROR_STANDARD.md`.
Source: **Doc** = already required by your documents. **New** = added suggestion.
Tick a box only when a test or screenshot proves it.

In this kind of system the biggest risk is staff fraud and mistakes: fake invoices, self-approval, missing stock. Outside hackers matter too, but the business controls in section 2 are what make this project's security special.

## 1. Must: login and access

| Done | Feature | What it does | Source |
|---|---|---|---|
| [x] | Argon2id password hashing | Stolen database does not reveal passwords | Doc |
| [x] | Server-side sessions | HttpOnly, Secure, SameSite cookie. New session ID at login. Logout really ends it (D01, accepted) | Doc |
| [x] | CSRF token and origin check | Other websites cannot act as a logged-in user | Doc |
| [x] | Login rate limit | Slows password guessing. Same error message whether or not the account exists | Doc |
| [x] | Permission on every route | Named permissions such as `inventory.grn.post`. Denied by default | Doc |
| [ ] | Project and warehouse scope | Site A's engineer cannot open Site B's record by changing the URL | Doc |
| [x] | Admin-created accounts only | No public sign-up. Temporary password must be changed at first login | Doc + New |
| [x] | Instant deactivation | Disabling a user or changing their role ends their sessions immediately | Doc |
| [x] | Roles and places are protected | Nobody changes their own. Administrator is never combined with another role. The last active administrator stays, also when two act at the same moment (D60) | New |
| [x] | Idle and maximum session time | Shared site-office computers do not stay logged in. Suggested: 30 minutes idle, 8 hours maximum | Doc + New |
| [x] | Password rules | Minimum 12 characters, common passwords refused, no forced monthly change | New |

## 2. Must: fraud and business control

| Done | Feature | What it does | Source |
|---|---|---|---|
| [ ] | No self-approval | The server compares creator and approver by user ID, even if one user holds both roles | Doc |
| [ ] | Server calculates money | Prices, totals, scores and statuses from the browser are ignored | Doc |
| [ ] | Post exactly once | Unique key and transaction for each GRN, issue, receipt, return and payment | Doc |
| [ ] | No negative stock | Conditional update inside a transaction | Doc |
| [ ] | Posted records are locked | Corrections are linked reversals with a reason and approval. Refused when later records depend on them (D10) | Doc |
| [ ] | Three-way match at approval | Checked again inside the transaction, not only on screen | Doc |
| [ ] | Smarter duplicate-invoice check | `BP-044`, `bp 044` and `BP044` count as the same number for one supplier | New |
| [ ] | Reason for every override | Over budget, over plan, not the top-scored supplier, stock adjustment, short-closed PO | Doc + New |
| [ ] | Two people editing | Version check stops one user silently overwriting another | Doc |

## 3. Must: data and server

| Done | Feature | What it does | Source |
|---|---|---|---|
| [ ] | Strict Zod validation | Unknown fields and MongoDB operators such as `$ne` are rejected | Doc |
| [x] | Security headers | Helmet with a content security policy | Doc |
| [ ] | Safe errors | User sees a message, never a stack trace. The request ID is shown as an error reference only for an unexpected error (D80) | Doc |
| [x] | Audit log | Who, what, when, result, reason. No screen or route can edit or delete it | Doc |
| [x] | Failed access is logged | 403s and failed logins are recorded, not only successes | New |
| [ ] | Safe CSV export | Cells starting with `=`, `+`, `-` or `@` cannot run as formulas in Excel | Doc |
| [ ] | Exports follow permissions | Same scope as the screen, and every export is logged | Doc |
| [ ] | Secrets outside Git | `.env` ignored, checked at startup. Secret scan before each push | Doc + New |
| [ ] | Dependency check | Lockfile, plus `npm audit` on each pull request | Doc |
| [ ] | Backup and restore test | Restored once into a separate database and compared | Doc |
| [ ] | Demo reset locked | Seed and reset commands refuse to run in production | Doc |

## 4. Should: strong extras for the viva

| Done | Feature | What it does | Source |
|---|---|---|---|
| [ ] | Approval limits by amount | Example: above LKR 500,000 a second approver is needed. The company sets the figure | New |
| [ ] | Order-splitting warning | Flags several POs to one supplier within a few days that together pass the limit | New |
| [ ] | Password again for big actions | Re-enter password before posting a payment, overriding a budget or changing roles | New |
| [ ] | Two-step login for managers | Authenticator app code for finance manager and administrator | Doc (commercial) |
| [ ] | Tamper-evident audit log | Each entry includes a hash of the previous one, so a changed entry is detected | New |
| [x] | My active sessions | User can see their logins and sign out other devices | New |
| [ ] | Safe file uploads | Real file type checked, size limit, random name, private storage, permission to download. **Must when uploads are built in Stage C (D27)** | Doc |

## 5. Could: commercial version

- Security alerts screen (many failed logins, unusual stock adjustments)
- QR code on PO PDFs so a supplier can check the order is genuine
- User name and date printed on exported reports
- Supplier bank details with two-person approval for changes. **Do not store bank details at all in the ISP version.**
- Virus scanning, log monitoring, outside penetration test

## 6. Who builds what

Every member secures their own routes. Shared parts follow D20.

| Member | Their security story for the viva |
|---|---|
| M1 | No self-approval, locked PO prices, reason when not choosing the top supplier |
| M2 | Post once, no negative stock with two simultaneous issues |
| M3 | Site-level access, cannot use more than the site holds |
| M4 | Three-way match, duplicate invoice, overpayment, each cost recorded once |

## 7. Limits to state honestly

This is a university project. Completing this list does not make it certified or ready for real company data. That needs an independent security review.
