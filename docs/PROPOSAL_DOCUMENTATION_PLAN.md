# Proposal: documentation structure and source of truth

> **Superseded.** This was the plan from the start. Do not use it. The current files are listed in `HANDOVER_PACKAGE.md`.

**Status: accepted in principle by the user on 2026-12-25.** `design/00`, `07`, `08` and `09` are final for the requirements stage. `design/01` is approved. `design/02` to `05` and `10` are proposed. The other new folders and files have not been created yet.

## 1. Folder tree

`[have]` exists now. `[new]` created after approval. `[code]` created by Claude Code in VS Code, Phase 1.

```text
ConstructFlow/
  CLAUDE.md                                [have] rules Claude Code reads automatically
  README.md                                [have] what the project is, how to run it
  .gitignore                               [code]
  .env.example                             [code] setting names only, never values
  client/                                  [code] React + Tailwind
  server/                                  [code] Express + Mongoose
  docs/
    PROJECT_STATUS.md                      [have] current phase and readiness
    DECISIONS.md                           [have] every decision, open or accepted
    BUILD_PHASES.md                        [have] build order and checkpoints
    DEVELOPMENT_LOG.md                     [have] what was developed, by date
    design/                                       approved design. Code must match it
      00_REQUIREMENTS.md                   [have] final features with IDs, stages, balance
      01_ARCHITECTURE.md                   [have] layers, module boundaries, login flow, diagrams
      02_STATUSES.md                       [have] statuses and allowed changes for every record
      03_PERMISSIONS.md                    [have] role and permission matrix, scope, approvals
      04_DATA_MODEL.md                     [have] collections, fields, indexes, ER diagram
      05_API_CONTRACT.md                   [have] endpoints, request and response, error codes
      06_SCREENS.md                        [new]  every page, menu, route, matching mockup
      07_TEST_PLAN.md                      [have] business-critical test cases
      08_MATERIAL_COSTING.md               [have] costing lifecycle and the M2-M4 contract
      09_DOCUMENT_LINES.md                 [have] line references and partial fulfilment
      10_REPOSITORY_STRUCTURE.md           [have] folders, ownership, Git, order of work
    standards/                                    how to write the code
      SECURITY_PLAN.md                     [have] moves here from docs/
      CODING_STANDARDS.md                  [new]  naming, OOP, errors, validation, Git, tests
    team/                                         who owns what, plus viva preparation
      MEMBER_1_PROCUREMENT.md              [new]
      MEMBER_2_INVENTORY.md                [new]
      MEMBER_3_SITE.md                     [new]
      MEMBER_4_FINANCE.md                  [new]
      SHARED_FOUNDATION.md                 [new]  login, layout, audit: who builds each part
    fixes/
      FIXES_NEEDED.md                      [have] open problems
      FIXED.md                             [have] solved problems with proof
    reference/                                    supplied material. Read-only
      01_DEVELOPMENT_PLAN.md               [have]
      02_SECURITY_OOP_ERROR_STANDARD.md    [have] text copy of the Word file
      03_UI_BRIEF.md                       [have]
      04_ISP_BLUEPRINT.md                  [have] text copy of the Word file
      05_REQUIREMENTS_NOTES.md             [new]  your three pasted texts, unchanged
      originals/                           [have] the two Word files
      ui/                                  [have] the nine PNG images
      prototype/                           [have] HTML prototype and demo backend
```

## 2. Where your supplied files go

| Your file | Location in the project |
|---|---|
| `ConstructFlow_Full_Development_Plan.md` | `docs/reference/01_DEVELOPMENT_PLAN.md` |
| `ConstructFlow_Security_OOP_Error_Handling.docx` | `docs/reference/originals/`, text copy as `02_...md` |
| `ConstructFlow_Claude_UI_Implementation_Brief.md` | `docs/reference/03_UI_BRIEF.md` |
| `ConstructFlow_Complete_ISP_Project_Blueprint.docx` | `docs/reference/originals/`, text copy as `04_...md` |
| Nine UI images | `docs/reference/ui/`, original names kept |
| `ConstructFlow_Working_Prototype.html` and demo backend ZIP | `docs/reference/prototype/`, unzipped |
| Three texts pasted in chat | `docs/reference/05_REQUIREMENTS_NOTES.md` |
| UI reference ZIP | Not needed, identical to the nine images and the brief |

Your files in `D:\Construction doc` stay untouched.

## 3. Source of truth

Each topic has **one** main document. If two disagree, `DECISIONS.md` (accepted items) wins.

| Topic | Follow this | Based on |
|---|---|---|
| Any accepted change or conflict | `docs/DECISIONS.md` | your approvals |
| Functional requirements and scope | `design/00_REQUIREMENTS.md` | references 01, 04, 05 |
| Costing, budget and commitments | `design/08_MATERIAL_COSTING.md` | D13, D17 |
| Document lines and matching | `design/09_DOCUMENT_LINES.md` | D19 |
| Other rules and formulas | `design/00_REQUIREMENTS.md` | reference 01 |
| Statuses and approvals | `design/02_STATUSES.md`, `03_PERMISSIONS.md` | references 01, 02 |
| Architecture | `design/01_ARCHITECTURE.md` | reference 01, sections 8 and 11 |
| Database | `design/04_DATA_MODEL.md` | reference 01, section 9 |
| API | `design/05_API_CONTRACT.md` | reference 01, section 10 |
| Security | `standards/SECURITY_PLAN.md` | reference 02 |
| OOP, errors, code style | `standards/CODING_STANDARDS.md` | reference 02, sections 7 and 8 |
| Visual design | nine images and `reference/03_UI_BRIEF.md` | not rewritten |
| Page list and menu | `design/06_SCREENS.md` | images, prototype menu |
| Who builds what | `docs/team/` | references 01, 05 |
| Build order | `docs/BUILD_PHASES.md` | reference 01, section 14 |

Until a design document is approved, its reference document applies.
The prototype is never a source of truth. It only shows examples of the rules.

## 4. CLAUDE.md

The current file already covers: project summary, what to read first, which document wins, business rules that must never break, code rules, end-of-work updates, one phase at a time.

Proposed changes after approval:

- Point to the numbered design files and the `standards/` and `team/` folders
- Add: "Ask which member is working. Change only that member's module. Shared code or another module needs agreement."
- Add: "Never change an approved file in `docs/design/` or `docs/standards/`. Propose the change in `DECISIONS.md` as OPEN."
- Add: "No AI, OCR, machine learning, payment gateway or feature outside `00_REQUIREMENTS.md`."
- Add: run, test and seed commands, once Phase 1 creates them

It stays short, because it is loaded in every session. Details stay in the documents it points to.

## 5. How decisions move between this chat and VS Code

Both use the same folder, so nothing needs copying.

1. We discuss here. The result is written into `DECISIONS.md` or `docs/design/`.
2. Claude Code in VS Code reads those files and builds one phase.
3. It records work in `DEVELOPMENT_LOG.md`, and problems in `FIXES_NEEDED.md`.
4. You return here. The documents are compared with the real code before the next phase.

A decision that exists only in a chat does not count. It must be in a file.

## 6. Simplifications

To avoid unnecessary complexity:

- No separate glossary, risk register or changelog. The blueprint, `DECISIONS.md` and the development log already cover them.
- Repository classes only where there is real database logic. No empty pass-through classes.
- One `main` branch plus short feature branches. No extra `develop` branch.
- Inheritance only for error classes. Report exporters show polymorphism.
- No microservices, message queues, Redis or real-time updates.

## 7. What approval means

- [ ] Folder structure in section 1
- [ ] Source of truth in section 3
- [ ] CLAUDE.md changes in section 4
- [x] The 11 priority decisions, approved with conditions on 2026-12-25
- [x] The enhanced scope with 26 CRUD groups, 2026-12-25
- [x] All requirements decisions D01 to D42, 2026-12-25
- [x] Architecture decisions D43 to D50, 2026-12-25
- [ ] Statuses, permissions, schema, API and repository structure (design 02 to 05 and 10), D51 to D54

After approval, the design documents are written, ending with `06_SCREENS.md`, reviewed here, and only then does Phase 1 start in VS Code.
