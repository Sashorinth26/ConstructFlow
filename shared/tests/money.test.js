// F7: whole cents inside, text outside. T-N01 to T-N06, as far as the helper goes.
// Storing values, balances and cost events belongs to the costing module (M4, later).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { InputError } from '../src/inputError.js';
import { MAX_AMOUNT_CENTS, Money, valueStillToAdd } from '../src/money.js';
import { MAX_ENTRY_QUANTITY, Quantity } from '../src/quantity.js';

const kg = (text) => Quantity.parse(text, { unit: 'KG', allowZero: true });
const price = (text) => Money.parseUnitPrice(text);

// Records the parts one after the other and gives back the total recorded value.
function recordInParts(unitPrice, parts) {
  let quantity = Quantity.zero({ unit: 'KG' });
  let recorded = Money.zero();
  for (const part of parts) {
    quantity = quantity.add(kg(part));
    recorded = recorded.add(valueStillToAdd(unitPrice, quantity, recorded));
  }
  return recorded;
}

describe('Money text and cents', () => {
  it.each([
    ['1920', 192_000, '1920.00'],
    ['1920.5', 192_050, '1920.50'],
    ['0.05', 5, '0.05'],
    ['007.10', 710, '7.10'],
    ['1000000000000.00', MAX_AMOUNT_CENTS, '1000000000000.00'],
  ])('reads %s', (text, cents, shown) => {
    expect(Money.parse(text).cents).toBe(cents);
    expect(Money.parse(text).toText()).toBe(shown);
  });

  it.each([
    ['1.005', /Enter an amount/],
    ['1.500', /Enter an amount/],
    ['-5', /negative/],
    ['0', /more than zero/],
    ['1,920.00', /Enter an amount/],
    ['1e5', /Enter an amount/],
    ['abc', /Enter an amount/],
    ['', /Enter an amount/],
    ['9'.repeat(10_000), /Enter an amount/],
    ['1000000000000.01', /too large/],
    [19.2, /as text/],
  ])('refuses %j', (text, message) => {
    expect(() => Money.parse(text, { field: 'amount' })).toThrow(message);
    expect(() => Money.parse(text, { field: 'amount' })).toThrow(expect.objectContaining({ field: 'amount' }));
  });

  it('allows zero only when asked, and limits a unit price', () => {
    expect(Money.parse('0', { allowZero: true }).isZero()).toBe(true);
    expect(price('10000000.00').cents).toBe(1_000_000_000);
    expect(() => price('10000000.01')).toThrow(/too large/);
    expect(() => price('0')).toThrow(/more than zero/);
  });

  it('adds, subtracts and compares, and never goes below zero', () => {
    const a = Money.parse('0.10');
    const b = Money.parse('0.20');
    expect(a.add(b).toText()).toBe('0.30');
    expect(b.subtract(a).toText()).toBe('0.10');
    expect(a.compare(b)).toBe(-1);
    expect(() => a.subtract(b)).toThrow(/Not a valid amount/);
    expect(() => a.add(20)).toThrow(/Expected a Money/);
    expect(() => a.times(2)).toThrow(/Expected a Quantity/);
    expect(() => Money.fromCents(1.5)).toThrow(/Not a valid amount/);
    expect(() => Money.fromCents(MAX_AMOUNT_CENTS).add(Money.fromCents(1))).toThrow(InputError);
  });
});

describe('rounding', () => {
  it('rounds half a cent up', () => {
    const oneCent = Money.fromCents(1);
    expect(oneCent.times(kg('0.499')).cents).toBe(0);
    expect(oneCent.times(kg('0.500')).cents).toBe(1);
    expect(oneCent.times(kg('1.500')).cents).toBe(2);
  });

  it('T-N01: 8 receipts of 0.125 at 100.03 give 100.03, not 100.00', () => {
    const unitPrice = price('100.03');
    expect(recordInParts(unitPrice, Array(8).fill('0.125')).toText()).toBe('100.03');
    // Rounding each delivery by itself is what goes wrong.
    expect(unitPrice.times(kg('0.125')).cents * 8).toBe(10_000);
  });

  it('T-N02: billing in other parts gives the same total as receiving', () => {
    const unitPrice = price('33.33');
    const received = recordInParts(unitPrice, ['0.001', '1.234', '2.5', '0.265']);
    const billed = recordInParts(unitPrice, ['3.999', '0.001']);
    expect(billed.cents).toBe(received.cents);
    expect(received.cents).toBe(unitPrice.times(kg('4')).cents);
  });

  it('T-N03: stock emptied by many issues is worth exactly nothing', () => {
    let quantity = kg('10');
    let value = Money.parse('100.00');
    for (const taken of ['3', '0.001', '3.333', '1.111', '2.555']) {
      const out = value.portion(kg(taken), quantity);
      value = value.subtract(out);
      quantity = quantity.subtract(kg(taken));
    }
    expect(quantity.isZero()).toBe(true);
    expect(value.cents).toBe(0);
  });

  it('T-N04: the accepted and the lost part add up to what was sent', () => {
    for (const lost of ['0', '0.001', '1', '2.999', '3']) {
      const sent = Money.parse('100.00');
      const lostValue = sent.portion(kg(lost), kg('3'));
      const acceptedValue = sent.subtract(lostValue);
      expect(acceptedValue.add(lostValue).cents).toBe(10_000);
    }
  });

  it('refuses a share of nothing, or more than the whole', () => {
    const value = Money.parse('1');
    expect(() => value.portion(kg('0'), kg('0'))).toThrow(/inside a whole/);
    expect(() => value.portion(kg('2'), kg('1'))).toThrow(/inside a whole/);
  });

  it('T-N06: the largest quantity times price is exact, or refused by the limit', () => {
    const most = kg(String(MAX_ENTRY_QUANTITY));
    // LKR 1,000,000.00 x 1,000,000 is exactly the largest amount.
    expect(price('1000000.00').times(most).cents).toBe(MAX_AMOUNT_CENTS);
    expect(() => price('1000000.01').times(most)).toThrow(InputError);
    expect(() => price('10000000.00').times(most)).toThrow(/too large/);
    // Here ordinary JavaScript numbers lose a cent: price x thousandths is above 2^53.
    expect(Math.round((999_999_997 * 70_000_500) / 1000)).toBe(70_000_499_789_998);
    expect(price('9999999.97').times(kg('70000.500')).cents).toBe(70_000_499_789_999);
  });
});

describe('the shared folder', () => {
  it('can run in a browser: it imports only its own files and zod (F045)', () => {
    const folder = new URL('../src/', import.meta.url);
    for (const file of readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.js'))) {
      const code = readFileSync(new URL(file.replaceAll('\\', '/'), folder), 'utf8');
      for (const [, from] of code.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        expect(from, file).toMatch(/^(\.\.?\/|zod$)/);
      }
    }
  });
});

describe('the price of one unit, for showing an average', () => {
  it.each([
    [1000, '4', '2.50'],
    [3302, '0.33', '100.06'],
    [100, '3', '0.33'],
  ])('%i cents for %s is %s each', (cents, quantity, each) => {
    const amount = Quantity.parse(quantity, { unit: 'KG', field: 'quantity' });
    expect(Money.fromCents(cents).perUnit(amount).toText()).toBe(each);
  });
});

describe('Money less a discount', () => {
  const less = (text, hundredths) => price(text).lessPercent(hundredths).toText();

  it('takes off a percentage given in hundredths, rounded half up to a cent', () => {
    expect(less('1000', 1000)).toBe('900.00');
    expect(less('200.01', 1250)).toBe('175.01');
    expect(less('0.01', 5000)).toBe('0.01');
    expect(less('0.01', 5001)).toBe('0.00');
    expect(less('1920', 0)).toBe('1920.00');
    expect(less('10000000', 9999)).toBe('1000.00');
  });

  it('refuses 100 percent or more, a negative and a fraction', () => {
    for (const bad of [10_000, -1, 12.5, '10']) expect(() => price('1').lessPercent(bad)).toThrow(/discount/);
  });
});
