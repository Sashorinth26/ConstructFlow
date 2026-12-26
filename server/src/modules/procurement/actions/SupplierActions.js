// Suppliers (M1.1). Owner: M1.
// NOT BUILT: performance (on-time rate, rejected quantity) and evaluations, which need
// orders and receipts. A supplier's rating stays "New".
import { MasterDataActions } from '../../../common/actions/MasterDataActions.js';
import { supplierModel } from '../models/supplier.model.js';

const FIELDS = ['name', 'contactName', 'phone', 'email', 'address', 'categories'];

export class SupplierActions extends MasterDataActions {
  constructor({ connection, ...services }) {
    super({ ...services, model: supplierModel(connection), kind: 'supplier', fields: FIELDS });
  }

  view(record) {
    const view = super.view(record);
    // null: not rated yet. No figure is shown that was not calculated.
    const rating = record.ratingCount > 0 ? record.ratingHundredths / 100 : null;
    return { ...view, email: record.email ?? '', address: record.address ?? '', categories: [...record.categories], rating };
  }
}
