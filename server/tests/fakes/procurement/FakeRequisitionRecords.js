// Fake of RequisitionRecords (05_API_CONTRACT.md, section 5). Owner: M1. Deleted at IC2.
import { copy } from '../fake.js';

export class FakeRequisitionRecords {
  // lines: { siteRequestLineId (null for refill), claimedQuantity }
  constructor({ lines } = {}) {
    this.lines = copy(lines);
  }

  // Read only, for reconciliation. Out: { requestLines: [{ siteRequestLineId, claimedQuantity }] },
  // one entry for each request line, adding up its requisition lines.
  async getCheckFigures() {
    const claimed = new Map();
    for (const { siteRequestLineId, claimedQuantity } of this.lines) {
      if (!siteRequestLineId) continue;
      claimed.set(siteRequestLineId, (claimed.get(siteRequestLineId) ?? 0) + claimedQuantity);
    }
    return {
      requestLines: [...claimed].map(([siteRequestLineId, claimedQuantity]) => ({
        siteRequestLineId,
        claimedQuantity,
      })),
    };
  }
}
