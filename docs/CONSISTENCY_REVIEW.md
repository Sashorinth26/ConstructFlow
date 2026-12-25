# Final planning consistency review

**Date:** 2026-12-25, after D55, D57 and D58 were decided. **Scope:** `CLAUDE.md`, `README.md` and all documents in `docs/`, except the read-only reference files.
**Limit:** this compares documents with each other. It does not prove that the design works in code. No application code or application test exists.

## 1. General checks

| Check | Result |
|---|---|
| 26 CRUD groups have endpoints, screens, a guide section and hours | All 26 |
| Every API address, permission, test number and file name in the documents exists | Yes, except one example in `SECURITY_PLAN.md`, see section 4 |
| Same counts everywhere: 40 collections, 249 endpoints, 93 permissions, 69 screens | Yes |
| Page files in `10_REPOSITORY_STRUCTURE.md` match the screens | 62 pages, 62 module screens |
| Connections between modules have a method in `05_API_CONTRACT.md` | All 24 |
| Hours of each member add up | 200, 202, 202, 190 |
| All diagrams of the guides, the architecture and the ERD draw correctly | Yes. The two picture files were drawn again from the current documents |
| Every document is marked as approved, final proposal, superseded or historical | Yes, in `HANDOVER_PACKAGE.md` |
| Original reference files changed | No |
| Coding allowed | NO. No code folder exists |

## 2. Your D55 conditions

| Condition | Result |
|---|---|
| S1: history, reasons and earlier submissions protected | Rule in `02`, fields in `04`, history in `05`, design 15, tests T-S01 and T-S02 |
| S1: every returned draft can be closed | Yes, all eight documents that can go back to draft have "cancel" |
| S2: reserved quantity and release stay | Yes. The release when a request is closed is now shown as connection I18 |
| S3: contracts, API documentation, contract tests | Yes |
| S5: no access to another module's data | Lint rule and automatic check planned, T-A03 and T-S05 |
| S6: full function, validation, history, usability | Rule 15 in `06_SCREENS.md`, test T-S09 |
| S7: special logic outside the helpers | Rule in `CLAUDE.md`, `10` and `12`, tests T-S06 and T-S07 |
| S8: only listed approvals without a key | Exactly five. API contract and guides agree for every action |
| OOP, error handling, security, audit, five guides | Kept. Nothing removed |

## 3. Problems found and corrected in this review

| ID | Problem | Correction |
|---|---|---|
| F021 | A returned draft of five document types could not be closed | "Cancel" added |
| F022 | Rejecting a requisition did not give the quantity back to the site request | Connection I17 and test T-S03 |
| F023 | Content of an earlier submission could be lost | Full copy at every submit |
| F024 | Some actions with real effects had no repeat key | Key added |
| F025 | Quantity could be released twice, and the missing part of a closed-short order could never be bought again | Allocation state (D57) in `09`, `02`, `04`, `05`, guides and tests |
| | My S8 list called the budget revision "status only". Its approval also replaces budget amounts | It keeps the key |
| | A repeated click was going to be written to the audit log as refused | Only in the technical log |

Corrected earlier: F018 to F020, see `fixes/FIXES_NEEDED.md`. These are corrected **in the design**. They move to `FIXED.md` only when the code exists and the test passes.

F026 to F031 came from the final design review. They are corrected with D58 in `01`, `02`, `04`, `05`, `07`, `09`, `10`, the guides and the diagrams.

## 4. Known and accepted

| Point | Why it stays |
|---|---|
| `SECURITY_PLAN.md` uses `inventory.grn.post` as an example. The real name is `inventory.receipt.post` | Only an example. `03_PERMISSIONS.md` wins |
| Original pictures show one material and no site | They are read-only. `06_SCREENS.md` explains what replaces them |
| Old log entries and `SCOPE_REVIEW.md` contain old numbers | They are history |

## 5. Still open

See `DEVELOPMENT_READINESS.md`, section 9.
