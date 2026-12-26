// Fake of SiteStockRecords (05_API_CONTRACT.md, section 5). Owner: M3. Deleted at IC2.
import { copy, requireSession } from '../fake.js';

export class FakeSiteStockRecords {
  // balances: { siteId, materialId, onHandQuantity }
  constructor({ balances } = {}) {
    this.balances = copy(balances);
  }

  // Goods arrive at the site. In: { sourceType, sourceId, sourceLineId, siteId, materialId,
  // quantity }. Out: the new balance { onHandQuantity }.
  async receive({ siteId, materialId, quantity }, session) {
    requireSession(session);
    let balance = this.balances.find((b) => b.siteId === siteId && b.materialId === materialId);
    if (!balance) {
      balance = { siteId, materialId, onHandQuantity: 0 };
      this.balances.push(balance);
    }
    balance.onHandQuantity += quantity;
    return { onHandQuantity: balance.onHandQuantity };
  }

  // Read only, for reconciliation. Out: { balances: [{ siteId, materialId, onHandQuantity }] }.
  async getCheckFigures() {
    return { balances: copy(this.balances) };
  }
}
