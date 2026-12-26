# ConstructFlow

Integrated construction material and procurement management system. SLIIT ISP project, four members.

Follows construction materials from site request to purchase, warehouse, site use, invoice and payment.

**Stack:** React, Tailwind CSS, Node.js, Express, MongoDB. No AI/ML.
**Status:** master data phase. You can log in and manage users, suppliers, materials, warehouses, projects and sites, post opening stock, see its value, and prepare and approve project budgets. There is no purchasing, receiving or payment yet. How to install and start it: the master guide, section 16. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

| File or folder | Purpose |
|---|---|
| `CLAUDE.md` | Rules Claude Code reads automatically |
| `docs/PROJECT_STATUS.md` | Where we are now |
| `docs/HANDOVER_PACKAGE.md` | Start here: which file is current, which is old, what is unresolved |
| `docs/DEVELOPMENT_READINESS.md` | The whole plan on one page |
| `docs/DECISIONS.md` | Open, accepted and superseded decisions |
| `docs/SCOPE_REVIEW.md` | Why the scope was chosen |
| `docs/BUILD_PHASES.md` | Build order and integration checkpoints |
| `docs/SECURITY_PLAN.md` | Security features and progress |
| `docs/DEVELOPMENT_LOG.md` | What was developed |
| `docs/fixes/` | `FIXES_NEEDED.md` and `FIXED.md` |
| `docs/CLAUDE_CODE_HANDOVER.md` | How each member works with Claude Code |
| `docs/FIRST_DEVELOPMENT_PROMPT.md` | The message that started step F1 |
| `docs/design/` | Design documents. Open `ui_designs.html`, `database_erd.html` and `architecture_diagrams.html` in a browser |
| `docs/guides/` | Learning guides: one for the whole system, one for each member |
| `docs/reference/` | Original plan, security standard, UI images, prototype. Read-only |

| `client/`, `server/`, `shared/` | The three workspaces: website, server, rules used by both |
| `e2e/` | Tests in a real browser |
| `scripts/lint-rules/` | Lint rules for the module borders, with tests |

## Checks

Needs Node.js 22.13 or newer in the 22 line, 24, or 26 and later.

```bash
npm ci         # install exactly the versions in package-lock.json
npm run lint   # code rules, including the module borders
npm test       # automatic tests (Docker Desktop must be running)
npm run test:e2e   # browser tests (Docker, Google Chrome and Microsoft Edge)
npm run docs:check # the guides name only things that exist
```

Switch on the secret scan before each push, once on each laptop (Windows):

```bash
winget install --id Gitleaks.Gitleaks --exact --version 8.30.1
git config core.hooksPath .githooks
```

Then close and reopen VS Code.
