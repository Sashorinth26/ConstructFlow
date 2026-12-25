---
paths:
  - "server/src/modules/site/**"
  - "client/src/modules/site/**"
  - "shared/src/site/**"
---
Owner: M3. Purpose: projects, sites, material plans, requests and use on site.
Record services: ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords, SiteApprovals. Read docs/design/05_API_CONTRACT.md, section 5, before changing one.

- Site stock never goes below zero.
- Material becomes project cost once, when the site confirms receipt. Use and waste never add it again.
- A site request is approved in full or rejected with a reason (D65).
- A site closes only when nothing is unfinished. Correct errors only after opening it for correction (D59).
- Update docs/guides/M3_SITE_PLANNING_GUIDE.md in the same pull request.
