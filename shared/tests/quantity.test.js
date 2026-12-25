// F6: whole thousandths inside, text outside.
import { describe, expect, it } from 'vitest';

import { InputError } from '../src/inputError.js';
import { Quantity, UNIT_DECIMALS } from '../src/quantity.js';

const bags = { unit: 'BAG' };
const sand = { unit: 'M3' };
const parse = (text, options = sand) => Quantity.parse(text, options);

describe('Quantity.parse', () => {
  it.each([
    ['1.5', sand, 1500, '1.500'],
    ['0.001', sand, 1, '0.001'],
    ['12', bags, 12_000, '12'],
    ['5.000', bags, 5000, '5'],
    ['007', bags, 7000, '7'],
    ['2.25', { unit: 'KG', decimals: 2 }, 2250, '2.25'],
    ['1000000', sand, 1_000_000_000, '1000000.000'],
  ])('accepts %s', (text, options, thousandths, shown) => {
    const quantity = parse(text, options);
    expect(quantity.thousandths).toBe(thousandths);
    expect(quantity.toText()).toBe(shown);
  });

  it.each([
    ['1.5', bags, /whole number/],
    ['1.5', { unit: 'NOS' }, /whole number/],
    ['1.2345', sand, /at most 3/],
    ['1.234', { unit: 'KG', decimals: 2 }, /at most 2/],
    ['0', sand, /more than zero/],
    ['0.000', sand, /more than zero/],
    ['-1', sand, /negative/],
    ['-0', sand, /negative/],
    ['1000000.001', sand, /too large/],
    ['99999999999999999999', sand, /too large/],
    ['9'.repeat(10_000), sand, /Enter a number/],
    ['abc', sand, /Enter a number/],
    ['', sand, /Enter a number/],
    [' 1', sand, /Enter a number/],
    ['1,5', sand, /Enter a number/],
    ['1.', sand, /Enter a number/],
    ['.5', sand, /Enter a number/],
    ['1e3', sand, /Enter a number/],
    ['0x10', sand, /Enter a number/],
    ['NaN', sand, /Enter a number/],
    ['Infinity', sand, /Enter a number/],
    [1.5, sand, /as text/],
    [5, bags, /as text/],
    [undefined, sand, /as text/],
  ])('T-N05: refuses %j', (text, options, message) => {
    expect(() => parse(text, options)).toThrow(InputError);
    expect(() => parse(text, options)).toThrow(message);
  });

  it('names the field, and allows zero only when asked', () => {
    expect(() => parse('x', { unit: 'BAG', field: 'lines.0.accepted' })).toThrow(
      expect.objectContaining({ field: 'lines.0.accepted' }),
    );
    expect(parse('0', { unit: 'BAG', allowZero: true }).isZero()).toBe(true);
  });

  it.each([
    [{ unit: 'TRUCK' }],
    [{ unit: 'toString' }],
    [{ unit: 'BAG', decimals: 1 }],
    [{ unit: 'M3', decimals: 4 }],
    [{ unit: 'M3', decimals: -1 }],
    [{ unit: 'M3', decimals: 1.5 }],
  ])('refuses the unit settings %j', (options) => {
    expect(() => Quantity.parse('1', options)).toThrow(InputError);
  });

  it('has the units of D71', () => {
    expect(UNIT_DECIMALS).toEqual({ BAG: 0, NOS: 0, KG: 3, M: 3, M2: 3, M3: 3, L: 3 });
  });
});

describe('Quantity calculations', () => {
  it('adds and subtracts exactly', () => {
    expect(parse('0.1').add(parse('0.2')).toText()).toBe('0.300');
    expect(parse('5').subtract(parse('0.001')).toText()).toBe('4.999');
    expect(parse('2').compare(parse('1'))).toBe(1);
    expect(parse('1').compare(parse('1.000'))).toBe(0);
    expect(parse('1').compare(parse('2'))).toBe(-1);
  });

  it('never adds, subtracts or compares different units', () => {
    const one = parse('1', bags);
    for (const method of ['add', 'subtract', 'compare']) {
      expect(() => one[method](parse('1'))).toThrow(/different units/);
      expect(() => one[method](1000)).toThrow(/different units/);
    }
  });

  it('never goes below zero', () => {
    expect(() => parse('1').subtract(parse('1.001'))).toThrow(/Not a valid quantity/);
  });

  it('lets totals pass the limit of one entry, but not the exact range', () => {
    const most = parse('1000000');
    expect(most.add(most).toText()).toBe('2000000.000');
    const huge = Quantity.fromThousandths(Number.MAX_SAFE_INTEGER, sand);
    expect(() => huge.add(parse('1'))).toThrow(/too large/);
  });

  it.each([1.5, -1, Number.NaN, '1000', 2 ** 53])('refuses %j from the database', (value) => {
    expect(() => Quantity.fromThousandths(value, sand)).toThrow(/Not a valid quantity/);
  });

  it('refuses a saved half bag', () => {
    expect(() => Quantity.fromThousandths(1500, bags)).toThrow(/Not a valid quantity/);
    expect(Quantity.zero(bags).toText()).toBe('0');
  });
});
