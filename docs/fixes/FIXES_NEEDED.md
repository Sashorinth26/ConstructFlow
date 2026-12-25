# Fixes needed

Open problems only. When fixed **and tested**, move the item to `FIXED.md`.
Severity: **High** = wrong stock, money or access. **Medium** = feature works badly. **Low** = appearance or wording.

| ID | Found | Module | Severity | Problem | What to do |
|---|---|---|---|---|---|
| F001 | 2026-12-25 | Design | Medium | No mockups for login, users, audit log, list pages, projects, warehouses, site receipts, replenishment or supplier performance | List them in `design/06_SCREENS.md`. Reuse the existing layouts. The prototype already has simple versions of most list pages, but none of login or users |
| F002 | 2026-12-25 | Design | Medium | The mockup sidebar has no links for projects, warehouses, site receipts or replenishment | Use the prototype's menu as the starting point: it includes all four |
| F003 | 2026-12-25 | Finance mockup 06 | Low | "Approved invoices, recognized material costs" shows LKR 3.20M, but the project bars add up to about 5.4M | Do not copy the numbers. Show approved invoices and project material cost as two separate figures (D13) |
| F004 | 2026-12-25 | Procurement mockup 03 | Low | Text overlaps the first bar in the evaluation weights card | Do not copy the spacing |
| F005 | 2026-12-25 | UI brief colours | Medium | Several text colours are below the 4.5:1 accessibility contrast level for small text: positive badge 3.84, info badge 3.84, warning badge 4.31, danger badge 4.40, teal links 4.38 | Use slightly darker text shades for badges and links. Keep the approved colours for icons, bars and backgrounds |
| F006 | 2026-12-25 | Design | Medium | Settings, Reports and Help are in the mockup menu but have no requirements | Settings = own profile, password and sessions. Reports = links to module exports. Remove Help from core |
| F007 | 2026-12-25 | Shared | High | No process for forgotten passwords or first login | Administrator issues a temporary password that must be changed. Add to `design/03_PERMISSIONS.md` and `design/06_SCREENS.md` |
| F008 | 2026-12-25 | Shared | High | The audit entry is written inside the transaction, so a refused or failed action would leave no record | Successful actions: inside the transaction. Refused actions: written separately |
| F009 | 2026-12-25 | Shared | Medium | Error codes are inconsistent: the prototype returns 422 for exceeding a PO but 409 for exceeding stock | One error-code list in `design/05_API_CONTRACT.md`. 422 = bad input. 409 = conflicts with current stock, status or balance |
| F010 | 2026-12-25 | All modules | High | Prototype skips required approvals: material plans and budgets are active immediately, PO has no draft, GRN, issue, usage and payment have no draft, nothing can be rejected | Define all of these in `design/02_STATUSES.md`. Do not follow the prototype here |
| F011 | 2026-12-25 | M3 | Medium | Prototype lets an approved plan be cut from 500 to 1 after 200 was already requested (tested) | An approved plan changes only through a manager-approved revision, never below the quantity already approved in requests |
| F012 | 2026-12-25 | M4 | High | Prototype accepts invoice `LBS 2026 088` when `LBS-2026-088` already exists (tested) | Compare invoice numbers without spaces, symbols or letter case |
| F013 | 2026-12-25 | Shared | High | Prototype shows every module's data to every role, and only blocks the action (tested: Site role can see payments) | Reading needs permission and scope too, on the server |
| F014 | 2026-12-25 | M1 | Low | On-time delivery has no exact definition | On time = the delivery that completes the PO is on or before the promised date |
| F015 | 2026-12-25 | Design | Low | Sample project names differ between mockups (Harbour Heights) and prototype (Harbour Residences) | Choose one fictional data set for seed data and the demo |
| F016 | 2026-12-25 | Design | Medium | The mockups show one material per document and no site selector, but the approved scope has several of both | Add line tables and a site selector in `design/06_SCREENS.md`, in the same visual style |
| F017 | 2026-12-25 | Prototype | Medium | The prototype counts project cost from invoices and has no stock value | Do not follow it. Use `design/08_MATERIAL_COSTING.md` |
| F018 | 2026-12-25 | Design, all modules | High | A rejected record could be revised to draft and then deleted, so the rejected document would disappear | A record that was ever submitted can never be deleted. Rule added to `design/02` and `05`. Test it for every group |
| F019 | 2026-12-25 | Design, exports | Medium | PDF and CSV exports are in scope, but the API contract had no address for them | List and report addresses accept `format=csv` or `format=pdf`, with the same permission, scope and filters. Added to `design/05`, section 1 |
| F020 | 2026-12-25 | Design, guides | Medium | The goods receipt connection (I4, I5) in the guides did not show the call that updates the reserved quantity of the site request | Added `RequestRecords.addReserved` and `removeReserved` to the guides. Follow `design/05`, section 5 |
| F021 | 2026-12-25 | Design, M3, M4 | High | After D55 S1, a returned draft of a plan, budget, budget revision, invoice or expense could not be deleted and not be closed. It would stay open forever | "Cancel" with a reason added to these five. In `design/02` and `05`. Test T-S02 |
| F022 | 2026-12-25 | Design, M1, M3 | High | Submitting a requisition takes quantity from the site request's shortage, but no document said that rejecting or cancelling gives it back. That material could never be bought. The release of reserved stock when a request is closed was also missing in the guides | Connections I17 and I18 added. A draft holds nothing, so cancelling a returned draft must not give the quantity back a second time. Tests T-S03 and T-S10 |
| F023 | 2026-12-25 | Design, all modules | High | The audit log kept only changed values, so the content of an earlier submission could be lost after editing | Every submit saves a full copy in the audit log. Test T-S01 |
| F024 | 2026-12-25 | Design, M1 to M4 | Medium | Some actions that change reservations, plans or commitments had no repeat key, for example closing a site request or confirming found material | Key added. List in `design/05`, section 4. Tests T-S04, T-S10 |
| F025 | 2026-12-25 | Design, M1, M3 | High | Nothing said how the open shortage is calculated after goods arrive, or that an order closed short gives its missing quantity back. That material could never be bought again | Allocation state (D57) in `design/09`, section 4. Connection I19. Tests T-S11 and T-S12 |
| F026 | 2026-12-25 | Design, M1 to M3 | High | D57 changes "being bought" when goods are accepted or a receipt is reversed, but connections I4 and I5 do not say how M3 learns the exact quantity. If the request needs fewer bags than accepted, the two numbers differ | Designed (D58): `released` and `restored`. Closing a request ends its allocation. Tests T-G01 to T-G06 |
| F027 | 2026-12-25 | Design, all modules | Medium | Reconciliation, supplier performance, my approvals, warehouse check and project check need data of another module, but have no contract | Designed (D58): read-only methods in `design/05`, section 5. Tests T-G11, T-G12 |
| F028 | 2026-12-25 | Design, M3 | Medium | A site can be closed while a delivery is on the way to it | Designed (D58): rules in `design/02`. Tests T-G07 to T-G09 |
| F029 | 2026-12-25 | Design, guides | Medium | Reversals of a dispatch, site receipt, use, return and decision are missing in the connection list | Designed (D58): connection I20. Test T-G10 |
| F030 | 2026-12-25 | Design | Low | `01_ARCHITECTURE.md` uses `getLinePrice`, mentions contract files, and figure 2 misses `BudgetRecords` to `OrderRecords` | Corrected in the document and the diagrams, 2026-12-25 |
| F031 | 2026-12-25 | Design, shared | Low | `GET /approvals/mine` has no named server file and owner | Designed (D58): M1, `common/auth/ApprovalList.js` |
| F032 | 2026-12-25 | Design, M3 | Medium | A genuine error on a closed site cannot be corrected | Designed (D59): open for correction. Tests T-G13 to T-G15 |
| F034 | 2026-12-25 | Design, all modules | High | Missing rules: roles of the administrator, inactive materials and warehouses, project on hold, delivery charge after closing, missing or too low budget, approved quantity | Designed (D60 to D65). Tests T-G16 to T-G25 |
| F035 | 2026-12-25 | Design, M1, M2, M3, M4 | High | Correct entry after a reversal was impossible while a project is on hold or a warehouse is inactive. Existing work could not read an inactive material. A never-billed delivery charge stayed committed forever. No rule for the first administrator | Designed: `correctsId`, `MaterialRecords.get`, calculated end of the commitment, setup command. Tests T-G16 to T-G24 |
| F033 | 2026-12-25 | Design, M2, M4 | Low | Connection list missed the reversal of a warehouse transfer and the match at invoice submit. T-S08 and T-S09 had no checkpoint | Corrected in the design, 2026-12-25. Tests T-G10, T-S08 |

## Entry format

`| F005 | date | module | severity | what is wrong and how to repeat it | what should happen |`
