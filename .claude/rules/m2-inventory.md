---
paths:
  - "server/src/modules/inventory/**"
  - "client/src/modules/inventory/**"
  - "shared/src/inventory/**"
---
Owner: M2. Purpose: warehouse stock, from goods receipt to issue and transfer.
Record services: MaterialRecords, StockRecords, TransitRecords, InventoryApprovals. Read docs/design/05_API_CONTRACT.md, section 5, before changing one.

- Only StockRecords and TransitRecords change stock. Stock never goes below zero.
- Only accepted goods receipt quantity enters stock. Delivered = accepted + rejected.
- A posting happens exactly once, also when submitted twice or at the same time.
- Stock adjustment is for physical count differences only, never to correct a goods receipt.
- Update docs/guides/M2_INVENTORY_GUIDE.md in the same pull request.
