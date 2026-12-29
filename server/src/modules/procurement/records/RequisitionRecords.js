// What other modules may ask and tell about requisitions (05_API_CONTRACT.md, section 5).
// Owner: M1. The claims of a requisition change only here or in RequisitionActions.
import { requisitionModel } from '../models/requisition.model.js';

// Approved, and at least a part not ordered yet.
const TO_ORDER = ['APPROVED', 'PARTLY_ORDERED'];

export class RequisitionRecords {
  #requisitions;

  constructor({ connection }) {
    this.#requisitions = requisitionModel(connection);
  }

  // A site request is closed. In: its line IDs. Out: { requestLines: [{ siteRequestLineId,
  // endedQuantity }] }, one for each line given; a second call gives 0 (D58). The lines of
  // every requisition of them are marked, also of a draft, which claims nothing.
  async endClaims(requestLineIds, session) {
    if (!session?.inTransaction()) throw new Error('endClaims needs the session of an open transaction.');
    const ended = new Map(requestLineIds.map((id) => [String(id), 0]));
    const found = await this.#requisitions
      .find({ 'lines.siteRequestLineId': { $in: requestLineIds } })
      .session(session)
      .lean();
    for (const requisition of found) {
      let changed = false;
      for (const line of requisition.lines) {
        const id = String(line.siteRequestLineId);
        if (!ended.has(id) || line.allocationEnded) continue;
        ended.set(id, ended.get(id) + line.claimedQuantity);
        line.claimedQuantity = 0;
        line.allocationEnded = true;
        changed = true;
      }
      if (!changed) continue;
      // The new version makes an open page load the requisition again.
      await this.#requisitions.updateOne(
        { _id: requisition._id },
        { $set: { lines: requisition.lines }, $inc: { version: 1 } },
        { session },
      );
    }
    return { requestLines: [...ended].map(([siteRequestLineId, endedQuantity]) => ({ siteRequestLineId, endedQuantity })) };
  }

  // In: warehouse, material. Out: { unorderedQuantity }: approved refill that is not ordered
  // yet, for the replenishment calculation (design/09, section 4). Read only.
  async getUnorderedRefill(warehouseId, materialId) {
    const found = await this.#requisitions
      .find({ sourceType: 'REPLENISHMENT', status: { $in: TO_ORDER }, warehouseId })
      .lean();
    const unorderedQuantity = found
      .flatMap((requisition) => requisition.lines)
      .filter((line) => String(line.materialId) === String(materialId) && !line.releasedAt)
      .reduce((sum, line) => sum + line.quantity - line.orderedQuantity, 0);
    return { unorderedQuantity };
  }

  // Read only, for reconciliation. Out: { requestLines: [{ siteRequestLineId,
  // claimedQuantity }] }, one entry for each request line, adding up its requisition lines.
  async getCheckFigures() {
    const found = await this.#requisitions.find({ sourceType: 'SITE_REQUEST' }).sort({ _id: 1 }).lean();
    const claimed = new Map();
    for (const { siteRequestLineId, claimedQuantity } of found.flatMap((requisition) => requisition.lines)) {
      const id = String(siteRequestLineId);
      claimed.set(id, (claimed.get(id) ?? 0) + claimedQuantity);
    }
    return {
      requestLines: [...claimed].map(([siteRequestLineId, claimedQuantity]) => ({
        siteRequestLineId,
        claimedQuantity,
      })),
    };
  }
}
