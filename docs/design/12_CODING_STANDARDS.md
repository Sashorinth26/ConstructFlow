# Coding and documentation standards

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** Applies to all members and to Claude Code.

## 1. Simple code first

- Write code that its owner can explain line by line. A longer clear version is better than a short clever one.
- One function does one job. If it needs more than about 40 lines, look for a second job inside it.
- Use the same pattern as the existing features. A new pattern needs the team's agreement.
- No new package without the team's agreement. Explain what it does and why we cannot do without it.

## 2. Names

| Thing | Style | Example |
|---|---|---|
| Class and its file | PascalCase | `GoodsReceiptActions.js` |
| Function, variable | camelCase, says what it does | `calculateScore`, `openQuantity` |
| Yes/no value | is, has, can | `isActive` |
| React page | Name + `Page` | `InvoiceDetailPage.jsx` |
| Collection | plural | `purchaseOrders` |
| Status, error code | CAPITALS | `POSTED`, `EXCEEDS_ORDER` |
| Money, quantity | Unit in the name | `totalCents`, `acceptedQuantity` |

Use the business words from the design. Do not call the same thing "supplier" and "vendor".

## 3. Layers

- A controller has no business rules. A model does not know other modules.
- Every changing action goes through an action service and `TransactionRunner`.
- Record services receive the `session` and pass it to **every** database call.
- Modules import other modules only through `index.js`. The only exceptions are `app.js`, the two containers and tests (D67, `10_REPOSITORY_STRUCTURE.md`, section 7).
- Services receive other services in the constructor. They never create them.
- Above every record service method, a comment gives inputs, result and errors, the same as `05_API_CONTRACT.md`, section 5. There is no separate contract file (D55 S3).
- Use only your own module's models. Inside `server/src/modules/`, never use `populate`, `$lookup`, `$unionWith`, `$graphLookup`, `$merge`, `$out`, a model looked up by name, or a direct database driver call, also not for your own collections. Defining your own model in `models/` and other aggregation on your own collection are allowed (D55 S5, D66).
- `crudRoutes` and `statusChange` do only general work. Stock, reservation, cost, matching, budget and payment logic stays in your own action service and `domain/` (D55 S7).

## 4. Money, quantity, time

- Only the shared `Money` and `Quantity` helpers calculate. No `parseFloat`, no decimals.
- Save times in UTC. Show Asia/Colombo.
- Never add quantities with different units.

## 5. Errors

- Throw a typed error with a code from `05_API_CONTRACT.md`. Never return `false` for a broken rule.
- Never catch an error and stay silent.
- A repeated click ends with 409 or with the first answer. It never creates a second approval, audit entry or effect (D55 S8).
- Messages tell the user what to do: "Only 20 bags are left on this order line."

## 6. Security

- Every route: login, permission, scope, Zod validation.
- Prices, totals, statuses and user IDs come from the server.
- Every submit saves a full copy in the audit log. A record that was ever submitted is never deleted (D55 S1).
- No passwords, tokens or personal data in logs, code or guides. Demo data is fictional.

## 7. Screens

- Use shared components and theme colours. No fixed hex colours in components.
- Every page handles loading, empty, error and "not allowed".
- Every input has a label, and all actions work with the keyboard.

## 8. Tests

- Each calculation: normal case, limit and zero.
- Each action: success, wrong role, record outside scope, wrong status.
- Each action with several modules: a forced failure leaves nothing saved.
- Never change a test only to make it pass. Find out why it fails.

## 9. Documentation

Five guides in `docs/guides/` teach the system. **Updating them is part of the work, not a later task.**

| You change... | Update |
|---|---|
| A feature | The owner's guide: its section, state and walkthrough |
| A connection between modules | The master guide, section 9, and the guides of **both** members |
| Architecture, security or a shared part | The master guide |
| An API, field, status or permission | The design document first, then the guide |

**States**

| State | Allowed when |
|---|---|
| Planned | It is in the design |
| Implemented | The code is merged. Every path, method, address and field in that section exists |
| Tested | Automatic tests pass. The test file is named |

**Rules**

1. Describe only code that exists. Everything else stays marked "planned".
2. Write a walkthrough only after the feature is implemented and tested.
3. Copy short parts of the real code. Do not write imagined code.
4. Give the method name with each line number, because line numbers move.
5. The owner reads the walkthrough and explains it in their own words to another member. If they cannot, it is not finished.
6. "Who did what" follows the Git history. Name real helpers, including AI tools. Never write that someone developed code they did not develop.

**Walkthrough template**

```text
Feature:            state, date, commit that was checked
The click:          page file, line, function
The request:        api file, method and address, real example input
The checks:         route file, permission, schema
The controller:     file, line, method
The action service: file, line, method. Explain each step in one sentence
Other modules:      method called, what it checks, what it changes
The database:       records before and after, with real demo numbers
The answer:         real example, and what the screen does with it
When it fails:      one real refused example, its code and its message
Tests:              files and what each one proves
```

**Automatic check, planned for Phase 1:** `npm run docs:check` reads the sections marked Implemented or Tested. It fails when a file, method, line reference or API address does not exist in the code. It cannot check whether an explanation is correct. That is the reviewer's job.

## 10. Definition of done

A feature is done only when all of these are true:

- [ ] It follows the design and the business rules
- [ ] Login, permission, scope and validation are in place
- [ ] Tests exist, were run and pass
- [ ] Errors, loading and empty states are shown
- [ ] The member guide is updated, with walkthrough and state
- [ ] The master guide is updated, if architecture, connections, security or shared parts changed
- [ ] `DEVELOPMENT_LOG.md` and `PROJECT_STATUS.md` are updated
- [ ] Another member reviewed it (while D69 applies: the user reviewed the pull request and the required checks passed)
- [ ] The owner can explain it without help
