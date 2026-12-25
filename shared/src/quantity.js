// The only place that reads, checks, adds and shows quantities (D14). Owner: M2.
// Inside: a whole number of thousandths (1.5 m³ is 1500). Outside: text ("1.500").
// No decimal numbers are used, so nothing is ever rounded by accident.
import { InputError } from './inputError.js';

// The units and the most decimals each may have (D71).
export const UNIT_DECIMALS = Object.freeze({
  BAG: 0,
  NOS: 0, // pieces, such as bricks or pipes
  KG: 3,
  M: 3,
  M2: 3,
  M3: 3,
  L: 3,
});

// The largest quantity one entry may have (D72). Totals may grow beyond it.
export const MAX_ENTRY_QUANTITY = 1_000_000;

const MAX_ENTRY_THOUSANDTHS = BigInt(MAX_ENTRY_QUANTITY) * 1000n;
// Digits, then optionally a dot and more digits. No sign, spaces, commas or "1e3".
const PLAIN_NUMBER = /^([0-9]+)(?:\.([0-9]+))?$/;

// A material may allow fewer decimals than its unit, never more.
function checkUnit(unit, decimals) {
  if (!Object.hasOwn(UNIT_DECIMALS, unit)) throw new InputError(`Unknown unit: ${unit}`, 'unit');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > UNIT_DECIMALS[unit]) {
    throw new InputError(`${unit} allows 0 to ${UNIT_DECIMALS[unit]} decimals.`, 'decimals');
  }
}

const fitsDecimals = (thousandths, decimals) => thousandths % 10 ** (3 - decimals) === 0;

export class Quantity {
  #thousandths;
  #unit;
  #decimals;

  // Use parse, fromThousandths or zero, which check the value.
  constructor(thousandths, unit, decimals) {
    checkUnit(unit, decimals);
    if (!Number.isSafeInteger(thousandths) || thousandths < 0 || !fitsDecimals(thousandths, decimals)) {
      throw new Error(`Not a valid quantity in thousandths for ${unit}: ${thousandths}`);
    }
    this.#thousandths = thousandths;
    this.#unit = unit;
    this.#decimals = decimals;
  }

  // Text typed by a person or sent by the browser. Zero is refused unless the
  // field may be zero, for example "rejected" on a goods receipt.
  static parse(text, { unit, decimals = UNIT_DECIMALS[unit], field, allowZero = false }) {
    checkUnit(unit, decimals);
    const refuse = (message) => new InputError(message, field);
    if (typeof text !== 'string') throw refuse('Send the quantity as text.');
    if (text.startsWith('-')) throw refuse('The quantity cannot be negative.');
    const match = text.length <= 30 ? PLAIN_NUMBER.exec(text) : null;
    if (!match) throw refuse('Enter a number, for example 12 or 1.5.');

    const [, whole, fraction = ''] = match;
    // Zeros at the end change nothing: "5.000" bags is 5 bags.
    const used = fraction.replace(/0+$/, '');
    if (used.length > decimals) {
      throw refuse(decimals === 0 ? `${unit} must be a whole number.` : `Use at most ${decimals} decimals.`);
    }
    const thousandths = BigInt(whole) * 1000n + BigInt(used.padEnd(3, '0'));
    if (thousandths > MAX_ENTRY_THOUSANDTHS) throw refuse('The quantity is too large.');
    if (thousandths === 0n && !allowZero) throw refuse('The quantity must be more than zero.');
    return new Quantity(Number(thousandths), unit, decimals);
  }

  // A number already saved in the database.
  static fromThousandths(thousandths, { unit, decimals = UNIT_DECIMALS[unit] }) {
    return new Quantity(thousandths, unit, decimals);
  }

  static zero({ unit, decimals = UNIT_DECIMALS[unit] }) {
    return new Quantity(0, unit, decimals);
  }

  get thousandths() {
    return this.#thousandths;
  }

  get unit() {
    return this.#unit;
  }

  isZero() {
    return this.#thousandths === 0;
  }

  #sameUnit(other) {
    // A mistake in the program, not in what a person typed.
    if (!(other instanceof Quantity) || other.unit !== this.#unit) {
      throw new Error('Quantities of different units cannot be added or compared.');
    }
  }

  #with(thousandths, other) {
    if (!Number.isSafeInteger(thousandths)) throw new InputError('The quantity is too large.');
    return new Quantity(thousandths, this.#unit, Math.max(this.#decimals, other.#decimals));
  }

  add(other) {
    this.#sameUnit(other);
    return this.#with(this.#thousandths + other.thousandths, other);
  }

  // A result below zero is refused: check with compare first and give a clear message.
  subtract(other) {
    this.#sameUnit(other);
    return this.#with(this.#thousandths - other.thousandths, other);
  }

  // Below 0: smaller than other. 0: equal. Above 0: larger.
  compare(other) {
    this.#sameUnit(other);
    return Math.sign(this.#thousandths - other.thousandths);
  }

  // "5" for bags, "1.500" for a unit with three decimals.
  toText() {
    const digits = String(this.#thousandths).padStart(4, '0');
    const whole = digits.slice(0, -3);
    return this.#decimals === 0 ? whole : `${whole}.${digits.slice(-3, digits.length - 3 + this.#decimals)}`;
  }
}
