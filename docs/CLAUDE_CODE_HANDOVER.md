# Claude Code handover

How the four members use Claude Code to build ConstructFlow.
**Status: APPROVED by the user, 2026-12-25.** Whether coding is allowed is written only in `PROJECT_STATUS.md`.

## 1. Before anybody codes

- [x] D55 is decided and applied
- [x] Detailed design, development plan and this handover are approved
- [ ] Members have their numbers M1 to M4. Until then, work as the number that owns the task
- [x] SLIIT rules about AI coding tools are confirmed by the user
- [ ] The required form of the AI declaration is written here
- [ ] Each member has a GitHub account. The repository is **public** (the user's choice, 2026-12-25)
- [ ] Node.js LTS, Git, Docker Desktop, VS Code and Claude Code are installed on each laptop
- [ ] The real deadline is known, or the user decides to start with the provisional 12 weeks
- [x] `PROJECT_STATUS.md` says "Coding allowed: YES". **Only the user changes this line, never Claude Code**

## 2. Setup

**M1 does this once:** create the public GitHub repository from `D:\ConstructFlow`, with the documents as the first commit. Done on 2026-12-25: `github.com/Sashorinth26/ConstructFlow`. The first coding step is F1.

**Every member does this on their own laptop:**

1. Clone the repository. Always start Claude Code in its main folder.
2. Create `CLAUDE.local.md` with your own number. Git ignores it:

```text
I am Member 2 (M2 Inventory).
Edit only files owned by M2 in docs/design/10_REPOSITORY_STRUCTURE.md, section 5.
Explain every step in simple English. Ask me one question to check that I understand.
```

3. Create `.claude/settings.local.json` from section 10 of `10_REPOSITORY_STRUCTURE.md`, with the other members' folders.
4. Switch on the secret scan before each push: run `winget install --id Gitleaks.Gitleaks --exact --version 8.30.1`, then `git config core.hooksPath .githooks`.
5. Check it. Ask: "Which member am I, and which folders may you edit?"

## 3. Which file answers which question

| Question | File |
|---|---|
| What is allowed now? | `PROJECT_STATUS.md` |
| Which file is current, which is old? | `HANDOVER_PACKAGE.md` |
| Where is the short overview of everything? | `DEVELOPMENT_READINESS.md` |
| What was decided? | `DECISIONS.md` |
| What do I build next? | `design/13_DEVELOPMENT_PLAN.md` |
| Where does the file go, and who owns it? | `design/10_REPOSITORY_STRUCTURE.md` |
| Which statuses and permissions? | `design/02_STATUSES.md`, `03_PERMISSIONS.md` |
| Which fields? | `design/04_DATA_MODEL.md` |
| Which address and which service method? | `design/05_API_CONTRACT.md` |
| What does the screen look like? | `design/06_SCREENS.md`, `ui_designs.html` |
| How is cost calculated? | `design/08_MATERIAL_COSTING.md` |
| How do material lines work? | `design/09_DOCUMENT_LINES.md` |
| How do I write code, tests and guides? | `design/12_CODING_STANDARDS.md` |
| Which tests must pass? | `design/07_TEST_PLAN.md` |

Read only the files needed for the task. Reading everything each time wastes effort.

## 4. Messages to copy

The very first message, for step F1, is in `FIRST_DEVELOPMENT_PROMPT.md`.

**Start a task**

> Read CLAUDE.md, CLAUDE.local.md and docs/PROJECT_STATUS.md. I want to do task [number and name] from my sequence in docs/design/13_DEVELOPMENT_PLAN.md. Read only the design files it needs. Show me: the files you will change, the contracts you use, the tests you will write, and any open question. Wait for my approval before writing code.

**Build in small steps**

> Do step [number] only. Then stop, show me what changed, and explain it so that I can explain it in a viva. Run the tests and show the real result.

**Before a pull request**

> Check my changes against the definition of done in docs/design/12_CODING_STANDARDS.md. Look for missing permission, scope, validation, transaction session and audit entry. Do not change anything yet. List what is missing.

**Update the guide**

> This feature is implemented and tested. Update my section in docs/guides/[my guide]. Use only the real code: check every path, method, line, address and field. Set the state correctly. Do not write "Tested" for a test that was not run.

**Integration checkpoint**

> We are at checkpoint [IC number]. Follow the routine in docs/design/13_DEVELOPMENT_PLAN.md, section 6. Report every failure. Do not fix anything until we have seen the list.

**A bug**

> This is wrong: [what you did, what happened, what you expected]. First reproduce it with a failing test and explain the cause. Then propose the smallest fix.

## 5. Claude Code must stop and ask when

- `PROJECT_STATUS.md` does not allow the work
- the member is unknown, or the file belongs to another member
- a decision is OPEN, or two documents disagree
- a contract, status, permission or database field must change
- a new package is needed
- a test fails and the reason is not understood
- something would delete data, change Git history or touch `.env`

## 6. Claude Code must never

- use fakes in `server/src`, or invent results, paths or line numbers
- weaken a check or a test only to make it pass
- read or change another module's collection directly, also not with `populate`, `$lookup` or `mongoose.model`
- put stock, reservation, cost, matching, budget or payment logic into `crudRoutes` or `statusChange`
- remove a repeat key, or delete a record that was ever submitted
- change "Coding allowed" in `PROJECT_STATUS.md`
- commit secrets, real company data or personal data
- add AI, OCR, machine learning or features outside `00_REQUIREMENTS.md`
- write that a member developed something they did not develop

## 7. When the design must change

1. Stop the affected work. Continue with something else.
2. Add the question to `DECISIONS.md` as OPEN, with a recommendation.
3. Discuss it in the planning chat. The user decides.
4. Change the design document first, then code, tests and guides in the same pull request.

Small mistakes in a document, such as a wrong link, can be corrected directly.

## 8. Finishing a work session

1. Tests run, real result written down
2. Guide updated
3. `DEVELOPMENT_LOG.md`: what, who, checks, what is not done
4. `PROJECT_STATUS.md` and the fix lists
5. Commit with your own account. State the AI help as the university requires

## 9. The first five tasks

| No | Task | Member | Then |
|---|---|---|---|
| 1 | F1 Repository, folders and checks | M1 | Others clone it |
| 2 | F2 Docker database | M2 | Everybody starts it |
| 3 | F3 Server start and database check | M4 | F5, F7 |
| 4 | F4 Errors and validation | M3 | F13 |
| 5 | F8 Login | M1 | F9, F10 |

F2, F3 and F4 can be prepared at the same time, after F1 is merged.
