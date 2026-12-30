// Every change of a quantity at a site (05_API_CONTRACT.md, section 5). Owner: M3.
// NOT BUILT: use, waste and sendBack. They come with the features that need them.
import { ConflictError } from '../../../common/errors/errors.js';
import { siteBalanceModel } from '../models/siteBalance.model.js';

function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('SiteStockRecords needs the session of an open transaction.');
}

export class SiteStockRecords {
  #balances;

  constructor({ connection }) {
    this.#balances = siteBalanceModel(connection);
  }

  async prepare() {
    await this.#balances.init();
  }

  // Goods arrive at the site. In: { sourceType, sourceId, sourceLineId, siteId, materialId,
  // quantity (thousandths), projectId?, material? (as saved on the line) }.
  // Out: the new balance { onHandQuantity }.
  async receive({ siteId, projectId, materialId, material, quantity }, session) {
    requireSession(session);
    const balance = await this.#balances
      .findOneAndUpdate(
        { siteId, materialId },
        { $inc: { onHandQuantity: quantity }, $set: { projectId, material } },
        { upsert: true, returnDocument: 'after', session },
      )
      .lean();
    return { onHandQuantity: balance.onHandQuantity };
  }

  // A site receipt is reversed (D10). In: as receive. Out: { onHandQuantity }.
  // Errors: HAS_DEPENDENT_RECORDS (the site no longer holds that quantity).
  async reverseReceipt({ siteId, materialId, quantity }, session) {
    requireSession(session);
    const balance = await this.#balances
      .findOneAndUpdate(
        { siteId, materialId, onHandQuantity: { $gte: quantity } },
        { $inc: { onHandQuantity: -quantity } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!balance) throw new ConflictError('HAS_DEPENDENT_RECORDS', 'The site no longer holds these goods.');
    return { onHandQuantity: balance.onHandQuantity };
  }

  // Read only, for reconciliation. Out: { balances: [{ siteId, materialId, onHandQuantity }] }.
  async getCheckFigures() {
    const balances = await this.#balances.find({}).sort({ _id: 1 }).lean();
    return {
      balances: balances.map(({ siteId, materialId, onHandQuantity }) => ({
        siteId: String(siteId),
        materialId: String(materialId),
        onHandQuantity,
      })),
    };
  }
}
