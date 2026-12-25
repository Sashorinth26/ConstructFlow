---
paths:
  - "server/src/modules/procurement/**"
  - "client/src/modules/procurement/**"
  - "shared/src/procurement/**"
---
Owner: M1. Purpose: buying, from supplier to purchase order.
Record services: SupplierRecords, RequisitionRecords, OrderRecords, ProcurementApprovals. Read docs/design/05_API_CONTRACT.md, section 5, before changing one.

- Release only the quantity still held, once, in the same transaction (D57).
- Outstanding on an order and active allocation for a site request are two numbers (D58).
- A record that was ever submitted is never deleted. Rejecting returns it to draft with a reason.
- Nobody types a supplier rating. It comes from finalized evaluations (D34).
- Update docs/guides/M1_PROCUREMENT_GUIDE.md in the same pull request.
