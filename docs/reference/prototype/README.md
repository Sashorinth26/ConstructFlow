# ConstructFlow local demo backend

This is a **local, single-user educational prototype**, not the production MERN application. Do not expose it to the internet or use real company data. All data is synthetic. The role switch demonstrates permitted module operations but is not verified authentication. It does not have MongoDB, TLS, real multi-user authorization, production audit/backup, or full transaction isolation.

## Run

1. Extract the ZIP.
2. Open the folder in VS Code or a terminal, with Node.js 18 or later installed.
3. Run `node server.js`.
4. Open http://127.0.0.1:4173 in Chrome or another modern browser. Header should read **Local HTTP backend**.
5. The server creates `demo-data.json` after the first write. Use Reset sample data to restore synthetic seed. Press Ctrl+C to stop.

No npm install required. To test domain logic, run `node test.js`. To smoke-test view and form generation, run `node ui-smoke.js`. The same standalone HTML can also be opened directly without the server, using browser storage where permitted. The prototype intentionally uses whole LKR, not production money representation.

## Guided flow (reset first)

1. Open Overview; MR-001 needs 200 cement bags at Harbour Residences. Central Warehouse has 80. PR-001 approved for 120.
2. Procurement → Quotations: compare offers; issue PO for BuildPro at 1,920/bag. The purchase order is 230,400 LKR.
3. Inventory → Goods receipts: choose new PO; deliver/accept 120. Try an invalid overreceipt first.
4. Inventory → Material issues: dispatch 200 against MR-001 from Central Warehouse.
5. Site → Site receiving: confirm the issue once. Record 185 consumption, 5 waste and 10 unused returns.
6. Inventory → Return receiving: confirm the 10 bags. Warehouse now has 10 cement bags; site has 0.
7. Finance → Supplier invoices: create invoice from new PO for 120 bags at LKR 1,920. Try quantity 121 to see mismatch, then correct draft to 120.
8. Verify and approve; record partial external payment LKR 100,000, outstanding LKR 130,400. Overpayment is blocked.
9. Compare updated overview dashboards and activity log. Use CSV exports from tables.

## Files

- ConstructFlow_Working_Prototype.html — all styling and client + rule engine bundled; works offline or with local server.
- engine.js — shared OOP services, seed data and business operations.
- server.js — built-in Node HTTP server and single-process JSON-file persistence.
- test.js — positive and negative end-to-end tests and CRUD check.
- ui-smoke.js — render-generation smoke test using a mock DOM (not a real browser). Run with node ui-smoke.js.
- app.js and shell.html — editable UI source; shell has engine and app replacement markers. Run `node build.js` to regenerate the bundled HTML.
- build.js — bundles the engine and interface source.

## API (demo only)

GET /api/state — synthetic state; POST /api/action — {action, payload, role}; POST /api/reset — {}. All endpoints are restricted to localhost with basic origin checks, but **no actual authentication**, because this is a teaching prototype.

## Final application

Use the Full Development Plan and Security/OOP/Error Handling standard. Build separate React components, Express routes/services and Mongoose collections with real authenticated role and resource permissions, atomic posting, tests, and production deployment controls. The prototype simplifies many features and is not a production system.
