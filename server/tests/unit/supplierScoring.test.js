// The comparison of quotations as a pure calculation (D25, D26; design/09, section 8).
import { describe, expect, it } from 'vitest';

import { rankOffers } from '../../src/modules/procurement/domain/supplierScoring.js';

const DEFAULT = { price: 50, delivery: 30, quality: 20 };
// 120 bags, so totals in cents.
const offer = (id, totalCents, deliveryDays, ratingHundredths, supplierId = id) => ({
  id, supplierId, totalCents, deliveryDays, ratingHundredths,
});
const example = [offer('a', 23_400_000, 5, 450), offer('b', 22_800_000, 7, 400), offer('c', 23_040_000, 3, 480)];
const result = (offers, weights = DEFAULT) =>
  rankOffers(offers, weights).map((found) => [found.id, found.rank, found.score.toFixed(1)]);

describe('ranking offers', () => {
  it('gives 98.7 / 84.7 / 78.9 for the example (D08)', () => {
    expect(result(example)).toEqual([['c', 1, '98.7'], ['a', 2, '84.7'], ['b', 3, '78.9']]);
  });

  it('gives the parts of each score', () => {
    const [best] = rankOffers(example, DEFAULT);
    expect([best.parts.price.toFixed(2), best.parts.delivery, best.parts.quality]).toEqual(['49.48', 30, 19.2]);
  });

  it('follows other weights', () => {
    expect(result(example, { price: 100, delivery: 0, quality: 0 }).map(([id]) => id)).toEqual(['b', 'c', 'a']);
    expect(result(example, { price: 0, delivery: 0, quality: 100 }).map(([id]) => id)).toEqual(['c', 'a', 'b']);
  });

  it('gives a single offer the full price and delivery parts', () => {
    expect(result([offer('a', 100, 9, 300)])).toEqual([['a', 1, '92.0']]);
    expect(rankOffers([], DEFAULT)).toEqual([]);
  });

  it('breaks an exact tie by the lower total, then by the supplier ID', () => {
    // Equal scores: x is cheaper and slower by exactly as much as it gains.
    const weights = { price: 50, delivery: 50, quality: 0 };
    // The supplier ID alone would put the dearer one first.
    const tie = [offer('dear', 200, 1, 300, 'a'), offer('cheap', 100, 2, 300, 'b')];
    expect(result(tie, weights).map(([id]) => id)).toEqual(['cheap', 'dear']);
    const same = [offer('second', 100, 2, 300, 'b'.repeat(24)), offer('first', 100, 2, 300, 'a'.repeat(24))];
    expect(result(same, weights).map(([id]) => id)).toEqual(['first', 'second']);
  });

  it('keeps equal scores equal where decimal arithmetic would not', () => {
    // Both are exactly 77 1/3: 50 + 23 1/3 + 4 and 33 1/3 + 30 + 14. As floating point
    // the second comes out a little higher and would win; the cheaper one is first.
    const offers = [offer('dear', 150, 7, 350, 'a'), offer('cheap', 100, 9, 100, 'b')];
    expect(result(offers).map(([id]) => id)).toEqual(['cheap', 'dear']);
  });

  it('does not round before ranking', () => {
    // The scores differ only far after the decimal point; the better one is still first.
    const offers = [offer('worse', 100_000_001, 3, 300, '1'), offer('better', 100_000_000, 3, 300, '2')];
    expect(result(offers)).toEqual([['better', 1, '92.0'], ['worse', 2, '92.0']]);
  });
});
