// Fake of RequisitionRecords (05_API_CONTRACT.md, section 5). Owner: M1. Deleted at IC2.
import { copy, requireSession } from '../fake.js';

export class FakeRequisitionRecords {
  // lines: { siteRequestLineId (null for refill), claimedQuantity, sourceType, status,
  //   warehouseId, materialId, quantity, orderedQuantity, allocationEnded, releasedAt }
  constructor({ lines } = {}) {
    this.lines = copy(lines);
  }

  // A site request is closed. In: its line IDs. Out: { requestLines: [{ siteRequestLineId,
  // endedQuantity }] }, one for each line given; a second call gives 0.
  async endClaims(requestLineIds, session) {
    requireSession(session);
    return {
      requestLines: requestLineIds.map((siteRequestLineId) => {
        let endedQuantity = 0;
        for (const line of this.lines.filter((entry) => entry.siteRequestLineId === siteRequestLineId)) {
          endedQuantity += line.claimedQuantity;
          line.claimedQuantity = 0;
          line.allocationEnded = true;
        }
        return { siteRequestLineId, endedQuantity };
      }),
    };
  }

  // In: warehouse, material. Out: { unorderedQuantity }: approved refill not ordered yet.
  async getUnorderedRefill(warehouseId, materialId) {
    const unorderedQuantity = this.lines
      .filter((line) => line.sourceType === 'REPLENISHMENT' && ['APPROVED', 'PARTLY_ORDERED'].includes(line.status))
      .filter((line) => line.warehouseId === warehouseId && line.materialId === materialId && !line.releasedAt)
      .reduce((sum, line) => sum + line.quantity - line.orderedQuantity, 0);
    return { unorderedQuantity };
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
