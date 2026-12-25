# First development prompt

**Status: used on 2026-12-25 to start step F1.** Whether coding is allowed is written only in `PROJECT_STATUS.md`.

## Before you paste it

| Step | Who | What |
|---|---|---|
| 1 | You | Change the line in `docs/PROJECT_STATUS.md` to "Coding allowed: YES". Claude Code must never do this |
| 2 | You | Create `CLAUDE.local.md` in `D:\ConstructFlow` with the text below. Step F1 belongs to M1 |
| 3 | You | Check that Node.js LTS, Git and VS Code are installed. Docker Desktop is needed from step F2 |
| 4 | You | Open `D:\ConstructFlow` in VS Code and start Claude Code there, not in a subfolder |

Text for `CLAUDE.local.md`:

```text
I am Member 1 (M1 Procurement).
Edit only files owned by M1 in docs/design/10_REPOSITORY_STRUCTURE.md, section 5.
Explain every step in simple English. Ask me one question to check that I understand.
```

M1 to M4 are ownership numbers until the real names are assigned. When you work on a step of another member, change the first two lines first. The development log must still say who really did the work.

## Prompt 1: plan step F1 (copy this)

```text
We start the development of ConstructFlow. The design is finished and approved.

Before you create or change any file, read in this order:
1. CLAUDE.md and CLAUDE.local.md
2. docs/PROJECT_STATUS.md. If it does not say "Coding allowed: YES", stop and tell me.
3. docs/HANDOVER_PACKAGE.md (which documents are current), docs/DECISIONS.md and docs/fixes/FIXES_NEEDED.md
4. docs/design/13_DEVELOPMENT_PLAN.md, sections 1 and 2
5. docs/design/10_REPOSITORY_STRUCTURE.md, sections 1 to 3, 5, 7, 9 and 10
6. docs/design/12_CODING_STANDARDS.md, also section 9 about the learning guides, and docs/SECURITY_PLAN.md
7. Tests T-A03 and T-S05 in docs/design/07_TEST_PLAN.md

Do not read the other design files now. Each later step reads the files it needs.

Task: step F1 only, "Repository, folders, workspaces and checks", as Member 1.

F1 contains:
- .gitignore with .env, CLAUDE.local.md, .claude/settings.local.json, node_modules, build results and handover/
- Git repository. .gitignore exists before the first commit. The first commit contains the existing documents
- package.json for the root, client, server and shared, connected as workspaces
- the folders of the approved structure, only where a file is needed now
- lint rules for the module borders: a module imports only another module's index.js,
  and never uses populate, $lookup or mongoose.model for another module's collection
- .github/ with CODEOWNERS, pull request template and checks.yml
- .claude/settings.json and the four files in .claude/rules/

F1 does NOT contain: Docker, database, server start, login, screens, helpers or business code.
Those are steps F2 to F16.

Rules for this step:
- Do not change the approved architecture, scope, 26 CRUD groups or decisions D01 to D65.
- If two documents disagree or something is missing, stop and ask me. Do not guess.
- Change nothing in docs/reference/.
- CODEOWNERS needs GitHub names that we do not have yet. Use clear placeholders and tell me.
- Create no GitHub repository, push nothing and install no program on my computer without my approval.
- Never commit .env, passwords or real company data.

Documentation, for this step and every later step:
- Update the master guide and the owner's guide in the same piece of work as the code:
  code explanation, module connections, security, OOP, error handling and test results.
- Explain only real code, with the real file and method. Mark each feature Planned, Implemented or Tested.
  Never write Tested for a test that did not run.
- Record real progress, technical changes, problems and AI help in docs/DEVELOPMENT_LOG.md.
- M1 to M4 say who OWNS a part. They do not prove who DEVELOPED it. Name the person who really did the work.
  Never commit under another person's name.

Now only plan. Do not create or change any file yet. Show me:
1. the current versions of Node.js and Git on this computer
2. each file you will create, its purpose and its owner
3. each npm package, why it is needed, its current stable version, and a simpler alternative if there is one
4. how you will prove that T-A03 and T-S05 fail when a border is crossed
5. the small steps, in order, each small enough to explain in a viva
6. open questions

Explain professional words the first time. Then wait for my approval.
```

## Prompt 2: build in small steps (after you approve the plan)

```text
I approve the plan for F1. Do step 1 only.
Then stop and show me: what changed, why, the exact commands you ran and their real results.
Explain it so that I can explain it in a viva, and ask me one question about it.
If something fails, show the real error and the cause. Do not weaken a check to make it pass.
```

Repeat with "Do step 2 only", and so on.

## Prompt 3: finish step F1

```text
Check F1 against the definition of done in docs/design/12_CODING_STANDARDS.md.
1. Run all checks and show the real output. Show T-A03 and T-S05 failing on a wrong import, then passing again.
2. Show git status. Check that no .env, secret, CLAUDE.local.md or handover/ file is included.
3. Update docs/guides/MASTER_SYSTEM_GUIDE.md and docs/guides/M1_PROCUREMENT_GUIDE.md only for what really exists.
   Use "Implemented" or "Tested" only if it is true.
4. Update docs/DEVELOPMENT_LOG.md (who, what, checks, AI help), docs/PROJECT_STATUS.md and the fix lists.
   Do not change the line "Coding allowed".
5. List what is not done or not checked.
Then wait. I decide about the commit, GitHub and the next step.
```

## After F1

| Next | Owner | Task |
|---|---|---|
| F2 | M2 | Docker database as replica set |
| F3 | M4 | Settings check, server start, refusal without transactions |
| F4 | M3 | Error classes, error handler, request ID, validation |
| F5 | M4 | `TransactionRunner` and test database |

For each step, use the "Start a task" message in `CLAUDE_CODE_HANDOVER.md`, section 4, and change `CLAUDE.local.md` to the owner of that step. The complete list is in `design/13_DEVELOPMENT_PLAN.md`, section 2.
