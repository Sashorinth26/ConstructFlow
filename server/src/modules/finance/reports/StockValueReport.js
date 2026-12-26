// Quantity, average price and value of the stock of each warehouse (M4, D105). Owner: M4.
// The only answer that holds a value, and only for "finance.cost.read".
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

export class StockValueReport {
  #costing;
  #stock;
  #materials;
  #scope;

  constructor({ costing, stockRecords, materialRecords, scope }) {
    this.#costing = costing;
    this.#stock = stockRecords;
    this.#materials = materialRecords;
    this.#scope = scope;
  }

  // Out: { rows: [{ warehouse, material, quantity, averageCost, value }], totalValue }.
  async run(actor) {
    const balances = await this.#costing.getStockValues(
      await this.#scope.filter(actor, { warehouse: 'locationId' }),
    );
    let total = Money.zero();
    const rows = [];
    for (const balance of balances) {
      const material = await this.#materials.get(balance.materialId);
      const quantity = Quantity.fromThousandths(balance.quantity, material);
      const value = Money.fromCents(balance.valueCents);
      total = total.add(value);
      rows.push({
        warehouse: await this.#stock.getWarehouse(balance.warehouseId),
        material,
        quantity: quantity.toText(),
        averageCost: value.perUnit(quantity).toText(),
        value: value.toText(),
      });
    }
    return { rows, totalValue: total.toText() };
  }
}
