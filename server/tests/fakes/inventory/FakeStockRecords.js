// Fake of StockRecords (05_API_CONTRACT.md, section 5). Owner: M2. Deleted at IC2.
import { ConflictError, NotFoundError } from '../../../src/common/errors/errors.js';
import { copy, find, requireSession } from '../fake.js';

export class FakeStockRecords {
  // warehouses: { warehouseId, code, name, active }
  // balances:   { warehouseId, materialId, onHandQuantity, reservedQuantity }
  constructor({ warehouses, balances } = {}) {
    this.sent = new Map();
    this.warehouses = copy(warehouses);
    this.balances = copy(balances);
    this.reservations = new Map(); // "request line|warehouse|material" -> thousandths
    this.sources = new Set();
    this.received = new Map(); // source -> what came in
    this.accepted = new Map(); // order line -> thousandths
  }

  #balance({ warehouseId, materialId }) {
    let balance = this.balances.find((b) => b.warehouseId === warehouseId && b.materialId === materialId);
    if (!balance) {
      balance = { warehouseId, materialId, onHandQuantity: 0, reservedQuantity: 0 };
      this.balances.push(balance);
    }
    return balance;
  }

  // In: warehouse. Out: { warehouseId, code, name }. Only for NEW work (D61). Read only.
  // Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActiveWarehouse(warehouseId) {
    const { active, ...warehouse } = find(this.warehouses, 'warehouseId', warehouseId);
    if (!active) throw new ConflictError('WRONG_STATUS', 'This warehouse is inactive.');
    return warehouse;
  }

  // In: { siteRequestId, siteRequestLineId, warehouseId, materialId } and thousandths.
  // Out: { reservedQuantity } really reserved now, which may be less than asked, or 0.
  async reserve(requestLine, quantity, session) {
    requireSession(session);
    const balance = this.#balance(requestLine);
    const reserved = Math.max(0, Math.min(quantity, balance.onHandQuantity - balance.reservedQuantity));
    balance.reservedQuantity += reserved;
    const key = `${requestLine.siteRequestLineId}|${requestLine.warehouseId}|${requestLine.materialId}`;
    this.reservations.set(key, (this.reservations.get(key) ?? 0) + reserved);
    return { reservedQuantity: reserved };
  }

  // In: warehouse, material. Out: { onHandQuantity, reservedQuantity, availableQuantity }.
  async getAvailable(warehouseId, materialId) {
    const { onHandQuantity, reservedQuantity } = this.#balance({ warehouseId, materialId });
    return { onHandQuantity, reservedQuantity, availableQuantity: onHandQuantity - reservedQuantity };
  }

  // In: as reserve. Out: { reservedQuantity } still held for the line.
  // Errors: EXCEEDS_REQUEST (more than the line holds).
  async release(requestLine, quantity, session) {
    requireSession(session);
    const key = `${requestLine.siteRequestLineId}|${requestLine.warehouseId}|${requestLine.materialId}`;
    const held = this.reservations.get(key) ?? 0;
    if (quantity > held) throw new ConflictError('EXCEEDS_REQUEST', 'More than is reserved.');
    this.reservations.set(key, held - quantity);
    this.#balance(requestLine).reservedQuantity -= quantity;
    return { reservedQuantity: held - quantity };
  }

  #once({ sourceType, sourceId, sourceLineId }) {
    const source = `${sourceType}|${sourceId}|${sourceLineId}`;
    if (this.sources.has(source)) throw new ConflictError('DUPLICATE_NUMBER', 'This was already posted.');
    this.sources.add(source);
  }

  // Goods come in. In: { sourceType, sourceId, sourceLineId, warehouseId, materialId,
  // quantity, orderLineId (for a goods receipt) }. Out: the new balance
  // { onHandQuantity, reservedQuantity }. Errors: DUPLICATE_NUMBER for the same source line.
  async receive(event, session) {
    requireSession(session);
    this.#once(event);
    const balance = this.#balance(event);
    balance.onHandQuantity += event.quantity;
    const { sourceType, sourceId, sourceLineId, warehouseId, materialId, quantity } = event;
    this.received.set(`${sourceType}|${sourceId}|${sourceLineId}`, { warehouseId, materialId, quantity });
    if (event.orderLineId) {
      this.accepted.set(event.orderLineId, (this.accepted.get(event.orderLineId) ?? 0) + event.quantity);
    }
    return { onHandQuantity: balance.onHandQuantity, reservedQuantity: balance.reservedQuantity };
  }

  // Takes a goods receipt line back. In: { sourceType, sourceId, sourceLineId }. Out: the
  // new balance. Errors: NOT_FOUND, ALREADY_REVERSED, INSUFFICIENT_STOCK (the stock that
  // is not reserved is less than what came in).
  async reverseReceipt({ sourceType, sourceId, sourceLineId }, session) {
    requireSession(session);
    const source = `${sourceType}|${sourceId}|${sourceLineId}`;
    const received = this.received.get(source);
    if (!received) throw new NotFoundError();
    if (received.reversed) throw new ConflictError('ALREADY_REVERSED', 'This receipt is already reversed.');
    const balance = this.#balance(received);
    if (balance.onHandQuantity - balance.reservedQuantity < received.quantity) {
      throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough of this stock is left.');
    }
    received.reversed = true;
    balance.onHandQuantity -= received.quantity;
    return { onHandQuantity: balance.onHandQuantity, reservedQuantity: balance.reservedQuantity };
  }

  // Goods go out, using the reservation of the request line first. In: { sourceType,
  // sourceId, sourceLineId, warehouseId, materialId, quantity, siteRequestLineId }.
  // Out: { onHandQuantity, reservedQuantity, releasedReservation }.
  // Errors: INSUFFICIENT_STOCK (also: stock reserved for others is not used).
  async dispatch(event, session) {
    requireSession(session);
    const balance = this.#balance(event);
    const key = `${event.siteRequestLineId}|${event.warehouseId}|${event.materialId}`;
    const own = this.reservations.get(key) ?? 0;
    if (event.quantity > own + balance.onHandQuantity - balance.reservedQuantity) {
      throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough stock in this warehouse.');
    }
    this.#once(event);
    const used = Math.min(own, event.quantity);
    const { sourceType, sourceId, sourceLineId, warehouseId, materialId, quantity } = event;
    this.sent.set(`${sourceType}|${sourceId}|${sourceLineId}`, { warehouseId, materialId, quantity });
    this.reservations.set(key, own - used);
    balance.reservedQuantity -= used;
    balance.onHandQuantity -= event.quantity;
    return {
      onHandQuantity: balance.onHandQuantity,
      reservedQuantity: balance.reservedQuantity,
      releasedReservation: used,
    };
  }

  // Brings a dispatched line back; the stock is free. In: { sourceType, sourceId,
  // sourceLineId }. Out: the new balance. Errors: NOT_FOUND, ALREADY_REVERSED.
  async reverseDispatch({ sourceType, sourceId, sourceLineId }, session) {
    requireSession(session);
    const sent = this.sent.get(`${sourceType}|${sourceId}|${sourceLineId}`);
    if (!sent) throw new NotFoundError();
    if (sent.reversed) throw new ConflictError('ALREADY_REVERSED', 'This dispatch is already reversed.');
    const balance = this.#balance(sent);
    sent.reversed = true;
    balance.onHandQuantity += sent.quantity;
    return { onHandQuantity: balance.onHandQuantity, reservedQuantity: balance.reservedQuantity };
  }

  // Read only, for reconciliation. Out: { balances: [{ warehouseId, materialId,
  // onHandQuantity, reservedQuantity }], acceptedLines: [{ orderLineId, acceptedQuantity }] }.
  async getCheckFigures() {
    return {
      balances: copy(this.balances),
      acceptedLines: [...this.accepted].map(([orderLineId, acceptedQuantity]) => ({ orderLineId, acceptedQuantity })),
    };
  }
}
