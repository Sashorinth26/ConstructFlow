# Automated test results

**These are not manual acceptance.** A green run does not make any test in `docs/MANUAL_ACCEPTANCE_TEST_PLAN.md` Passed: only the user does that (D114).

Newest first. Each line says where the run happened.

| Date | Commit | Where | Unit, integration and security tests | Browser tests | Other checks |
|---|---|---|---|---|---|
| 2026-12-29 | 991fa1f (pull request 19) | GitHub | **1 failed**, 1434 passed | not reached | secret scan passed. A test assumed that closing a site request always finishes before a posting sent at the same moment. The app was right to refuse the close; the test was corrected and a case added that forces this order |
| 2026-12-29 | 1d71671 (`m2/goods-receipts`) | One Windows laptop | 1433 passed, 2 skipped (server 1032, website 139, other 262) | 30 passed, Chrome and Edge | lint, docs:check, build, audit (0), gitleaks passed. A first run of the "other" group had 1 failure: the three new pages were missing from the list docs:check uses; fixed and that group run again |
| 2026-12-29 | e276756 (`m1/purchase-orders`, review fixes) | One Windows laptop, the groups one after another | 1378 passed, 2 skipped (server 982 and 2 skipped, website 134, other 262) | 30 passed, Chrome and Edge, run alone | lint, docs:check, website build, audit (0) passed. The fault F088 was reproduced by a failing test first. 22 new rules and three existing locks switched off one at a time, each caught by a test in the end; one extra lock that changed no outcome was removed |
| 2026-12-29 | f1f00c2 (`m1/purchase-orders`, purchase orders) | One Windows laptop, the groups one after another | 1355 passed, 2 skipped (server 963 and 2 skipped, website 130, other 262) | 30 passed, Chrome and Edge, run alone | lint, docs:check, website build, audit (0) passed. 32 rules switched off one at a time, each caught by a test in the end. Two showed weak tests, which were added or corrected, and one lock that changed no outcome was removed |
| 2026-12-28 | 816d73c (`m1/quotations`, quotations) | One Windows laptop | 1269 passed, 2 skipped | 30 passed, Chrome and Edge, run alone | lint, docs:check, website build, audit (0) passed. 36 rules switched off one at a time, each caught by a test. An earlier full run of the same day had 1 failure (the documentation check did not know the three new pages), fixed before this one |
| 2026-12-28 | 7a0ef6a (`m1/rfqs`, RFQs) | One Windows laptop | 1205 passed, 2 skipped (before two history labels were added; website tests then 120 passed) | 30 passed, Chrome and Edge (also before the labels) | lint, docs:check, build, audit (0) passed. 21 rules switched off one at a time, each caught by a test. One full run was stopped by low memory during the browser tests; they were then run alone |
| 2026-12-27 | 280cbf4 (`m1/requisitions`, requisitions) | One Windows laptop | 1159 passed, 2 skipped | 30 passed, Chrome and Edge | lint, docs:check, build, audit (0) passed. An earlier run of the same day had 2 failures in `docs:check` (F082 and one guide line number), fixed before this one |
| 2026-12-27 | 3f15d6f (pull request 14, review fixes) | One Windows laptop | 1099 passed, 2 skipped | 30 passed, Chrome and Edge | lint, docs:check, build, audit (0) passed |
| 2026-12-27 | 23bc4ca (`m3/plans-requests`) | One Windows laptop | 1081 passed, 2 skipped | 30 passed, Chrome and Edge | lint, docs:check, build, audit (0) passed |
| 2026-12-27 | before 23bc4ca, same code and tests except one test preparation step | One Windows laptop | **1 failed**, 1080 passed, 2 skipped, then 1081 passed, 2 skipped on a repeat | not run | the failure is F077 |
| 2026-12-26 | 7187e7f (pull request 13) | GitHub | 970 passed | 28 passed, Chrome 158.0.8127.88 and Edge 158.0.4370.45 | lint, build, audit, secret scan passed |
| 2026-12-26 | 7187e7f (pull request 13) | One Windows laptop | 968 passed, 2 skipped | 28 passed | lint, docs:check, build, audit (0) passed |
