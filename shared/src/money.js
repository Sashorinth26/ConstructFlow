// The only place that reads, calculates and shows money (LKR). Owner: M4.
// Inside: a whole number of cents (LKR 1,920.00 is 192000). Outside: text ("1920.00").
// Multiplying and dividing use BigInt, so no accuracy is lost. A result is rounded
// half up to a cent: exactly half a cent goes up.
//
// Partial receipts and invoices round the RUNNING TOTAL, not each part
// (08_MATERIAL_COSTING.md, section 9): see valueStillToAdd.
import { InputError } from './inputError.js';
import { Quantity } from './quantity.js';

// The largest values (D72), in cents.
export const MAX_UNIT_PRICE_CENTS = 1_000_000_000; // LKR 10,000,000.00
export const MAX_AMOUNT_CENTS = 100_000_000_000_000; // LKR 1,000,000,000,000.00

// Digits, then optionally a dot and one or two digits. No sign, spaces or commas.
const PLAIN_AMOUNT = /^([0-9]+)(?:\.([0-9]{1,2}))?$/;

// numerator / denominator as BigInt, rounded half up. Both are zero or more.
const roundHalfUp = (numerator, denominator) => (numerator * 2n + denominator) / (denominator * 2n);

export class Money {
  #cents;

  // Use parse, parseUnitPrice, fromCents or zero.
  constructor(cents) {
    if (!Number.isSafeInteger(cents) || cents < 0) {
      throw new Error(`Not a valid amount in cents: ${cents}`);
    }
    if (cents > MAX_AMOUNT_CENTS) throw new InputError('The amount is too large.');
    this.#cents = cents;
  }

  // Text typed by a person or sent by the browser, for example a delivery charge
  // or a payment. Zero is refused unless the field may be zero.
  static parse(text, { field, allowZero = false, maxCents = MAX_AMOUNT_CENTS } = {}) {
    const refuse = (message) => new InputError(message, field);
    if (typeof text !== 'string') throw refuse('Send the amount as text.');
    if (text.startsWith('-')) throw refuse('The amount cannot be negative.');
    const match = text.length <= 30 ? PLAIN_AMOUNT.exec(text) : null;
    if (!match) throw refuse('Enter an amount, for example 1920 or 1920.50.');

    const [, rupees, fraction = ''] = match;
    const cents = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, '0'));
    if (cents > BigInt(maxCents)) throw refuse('The amount is too large.');
    if (cents === 0n && !allowZero) throw refuse('The amount must be more than zero.');
    return new Money(Number(cents));
  }

  static parseUnitPrice(text, { field } = {}) {
    return Money.parse(text, { field, maxCents: MAX_UNIT_PRICE_CENTS });
  }

  // A number already saved in the database.
  static fromCents(cents) {
    return new Money(cents);
  }

  static zero() {
    return new Money(0);
  }

  get cents() {
    return this.#cents;
  }

  isZero() {
    return this.#cents === 0;
  }

  static #check(value, type) {
    // A mistake in the program, not in what a person typed.
    if (!(value instanceof type)) throw new Error(`Expected a ${type.name}.`);
  }

  add(other) {
    Money.#check(other, Money);
    return new Money(this.#cents + other.cents);
  }

  // A result below zero is refused: check with compare first and give a clear message.
  subtract(other) {
    Money.#check(other, Money);
    return new Money(this.#cents - other.cents);
  }

  // Below 0: smaller than other. 0: equal. Above 0: larger.
  compare(other) {
    Money.#check(other, Money);
    return Math.sign(this.#cents - other.cents);
  }

  // Price of one unit x quantity, rounded half up to a cent.
  times(quantity) {
    Money.#check(quantity, Quantity);
    const cents = roundHalfUp(BigInt(this.#cents) * BigInt(quantity.thousandths), 1000n);
    if (cents > BigInt(MAX_AMOUNT_CENTS)) throw new InputError('The amount is too large.');
    return new Money(Number(cents));
  }

  // This amount less a discount in hundredths of a percent (1250 is 12.50%), rounded half
  // up to a cent. A discount is from 0 to below 100%.
  lessPercent(hundredths) {
    if (!Number.isInteger(hundredths) || hundredths < 0 || hundredths >= 10_000) {
      throw new Error(`Not a valid discount: ${hundredths}`);
    }
    return new Money(Number(roundHalfUp(BigInt(this.#cents) * BigInt(10_000 - hundredths), 10_000n)));
  }

  // The price of one unit, when this amount is what `quantity` is worth. For showing an
  // average only: values are never calculated from a rounded average.
  perUnit(quantity) {
    Money.#check(quantity, Quantity);
    if (quantity.isZero()) throw new Error('An average needs a quantity that is more than zero.');
    return new Money(Number(roundHalfUp(BigInt(this.#cents) * 1000n, BigInt(quantity.thousandths))));
  }

  // The share of this amount that belongs to `part` of `whole`, rounded half up.
  // Used for the average cost and to split a delivery into accepted and lost.
  // Taking everything gives the whole amount, so no cent is left behind.
  portion(part, whole) {
    Money.#check(part, Quantity);
    Money.#check(whole, Quantity);
    if (whole.isZero() || part.compare(whole) > 0) {
      throw new Error('The part must be inside a whole that is more than zero.');
    }
    const cents = roundHalfUp(BigInt(this.#cents) * BigInt(part.thousandths), BigInt(whole.thousandths));
    return new Money(Number(cents));
  }

  // "1920.00"
  toText() {
    const digits = String(this.#cents).padStart(3, '0');
    return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
  }
}

// What a new partial receipt or invoice is worth:
// round(price x total quantity so far) - value already recorded.
export function valueStillToAdd(unitPrice, totalQuantitySoFar, alreadyRecorded) {
  return unitPrice.times(totalQuantitySoFar).subtract(alreadyRecorded);
}
