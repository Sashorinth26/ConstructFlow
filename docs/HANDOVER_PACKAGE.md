# Planning handover package

**Version:** 4, accepted by the user on 2026-12-25. The repository has changed since then. Whether coding is allowed is written only in `PROJECT_STATUS.md`.
This is the entry page. It does not repeat the rules. It says **which file is right**, which is old, and what is still unknown.

New to the project? Read `DEVELOPMENT_READINESS.md`, then `guides/MASTER_SYSTEM_GUIDE.md`, then the guide of your own component.

**Newest document:** `FINAL_DESIGN_REVIEW.md`. R0 to R8 and D59 to D65 are approved. This is **version 4** of the package. Versions 1 to 3 are old.

## 1. Contents

| No | Part | File | State |
|---|---|---|---|
| 1 | Requirements and scope | `design/00_REQUIREMENTS.md` | Approved |
| | Decisions D01 to D69 | `DECISIONS.md` | Approved |
| | Material costing | `design/08_MATERIAL_COSTING.md` | Approved |
| | Material lines, reservation, allocation state | `design/09_DOCUMENT_LINES.md` | Approved, with the user's conditions on D57 and D58 |
| 2 | Architecture | `design/01_ARCHITECTURE.md`, `design/architecture_diagrams.html` | Approved |
| 3 | Repository and code ownership | `design/10_REPOSITORY_STRUCTURE.md` | Approved |
| 4 | Database schema and ERD | `design/04_DATA_MODEL.md`, `design/database_erd.html` | Approved |
| 5 | API contracts, web and between modules | `design/05_API_CONTRACT.md` | Approved |
| 6 | Permissions | `design/03_PERMISSIONS.md` | Approved |
| | Statuses | `design/02_STATUSES.md` | Approved |
| 7 | Screen inventory | `design/06_SCREENS.md` | Approved |
| | UI designs | `design/ui_designs.html` (15 added), `reference/ui/` (9 original) | Approved. The originals show style only |
| 8 | Security | `SECURITY_PLAN.md` | Approved requirements. Sections 4 and 5 are suggestions |
| | Coding and documentation standards | `design/12_CODING_STANDARDS.md` | Approved |
| 9 | Phases and checkpoints | `BUILD_PHASES.md`, `design/13_DEVELOPMENT_PLAN.md` | Approved. 12 weeks provisional |
| | Files and workload for each member | `design/11_IMPLEMENTATION_BREAKDOWN.md` | Approved. Hours are estimates |
| | Tests | `design/07_TEST_PLAN.md` | Approved |
| 10 | Master guide and four member guides | `guides/` | First version. Features are planned. Step F1 is described in the master and M1 guides |
| 11 | Rules for Claude Code | `CLAUDE.md` in the main folder | In use |
| | Claude Code handover | `CLAUDE_CODE_HANDOVER.md` | Approved |
| | First development prompt | `FIRST_DEVELOPMENT_PROMPT.md` | Used on 2026-12-25 to start step F1 |
| 12 | Consistency review | `CONSISTENCY_REVIEW.md` | Done |
| | Readiness summary | `DEVELOPMENT_READINESS.md` | Done |

**Approved** means the user said yes.

## 2. Which document is right

If two documents disagree, the higher one wins. Report the difference.

1. `DECISIONS.md`, accepted decisions only
2. `design/`. For one topic, use the file in section 1. The HTML pictures follow the Markdown files
3. `SECURITY_PLAN.md`, then `reference/02_SECURITY_OOP_ERROR_STANDARD.md`
4. `reference/01_DEVELOPMENT_PLAN.md`, only where nothing above answers the question
5. `reference/03_UI_BRIEF.md` and `reference/ui/`, only for visual style

These files explain or record. They never create a rule: this page, `DEVELOPMENT_READINESS.md`, `CONSISTENCY_REVIEW.md`, `guides/` and `DEVELOPMENT_LOG.md`.
Always current: `PROJECT_STATUS.md` (what is allowed now), `fixes/FIXES_NEEDED.md` (known problems).

## 3. Superseded and historical documents

Keep them, because they show how decisions were made. **Never build from them.**

| Document | State | Use instead |
|---|---|---|
| `PROPOSAL_DOCUMENTATION_PLAN.md` | Superseded | This page |
| `SCOPE_REVIEW.md` | Historical, explains why the scope was enlarged | `design/00_REQUIREMENTS.md`, `DECISIONS.md` |
| `D55_SIMPLIFICATION_REVIEW.md` | Historical, explains the reasons | `DECISIONS.md`, "Conditions on D55" |
| `reference/01_DEVELOPMENT_PLAN.md` | Partly superseded: 23 groups, one material per document, one site per project, cost from invoices | `design/00`, `08`, `09` |
| `reference/04_ISP_BLUEPRINT.md` | Background only | `design/00_REQUIREMENTS.md` |
| `reference/ui/` | Partly superseded: content of the pictures | `design/06_SCREENS.md` |
| `reference/prototype/` | Example only. No login, no database, some wrong rules (F010 to F013, F017) | `design/` |
| `reference/originals/` | Original Word files, unchanged | The Markdown versions in `reference/` |

Superseded **rules** are listed in `DECISIONS.md`, "Superseded decisions".

## 4. Unresolved items

| No | Item | Who answers | Blocks coding? |
|---|---|---|---|
| U3 | Real names for M2, M3 and M4. One person develops for now (D69) | Team | No. `CODEOWNERS` names one account until then |
| U4 | University rules for AI tools: **confirmed by the user on 2026-12-25.** Still to add here: the required form of declaration | User | No |
| U5 | Real submission deadline | Team | No. The schedule stays provisional |
| U6 | Free hours of each member. The plan needs about 17 a week, up to about 22 in the first half | Team | No, but it decides if 12 weeks are enough |
| U7 | How individual work is marked, required report format | Supervisor | No |
| U8 | Supervisor approval of title and scope | Supervisor | Strongly recommended first |
| U9 | Interview with a contractor, storekeeper or site engineer | Team | No. Do it before Phase 3 |
| U10 | GitHub: required reviews by file owners. The repository is public, so GitHub offers them, but they are not switched on, and one person cannot approve their own pull request | M1 | No |

No design decision is open. Known problems are in `fixes/FIXES_NEEDED.md`. They stay there until the code exists and a test proves the solution.

## 5. What each member reads first

| Everybody | Then |
|---|---|
| `DEVELOPMENT_READINESS.md` | M1: `guides/M1_PROCUREMENT_GUIDE.md` |
| `guides/MASTER_SYSTEM_GUIDE.md` | M2: `guides/M2_INVENTORY_GUIDE.md` |
| `design/12_CODING_STANDARDS.md` | M3: `guides/M3_SITE_PLANNING_GUIDE.md` |
| `CLAUDE_CODE_HANDOVER.md` | M4: `guides/M4_FINANCE_GUIDE.md` |

Then read your own part in `design/10_REPOSITORY_STRUCTURE.md`, section 5, and your sequence in `design/13_DEVELOPMENT_PLAN.md`, section 4.

## 6. The package file

`handover/ConstructFlow_Planning_Handover_v4.zip` is a **copy** of the files as they were when version 4 was accepted. It is now older than the repository. The Git repository is the only place where documents are changed. `MANIFEST.txt` inside lists every file with its SHA-256 fingerprint. The ZIP is not added to Git.
