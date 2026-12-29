// The weighted comparison of quotations (D25, D26; design/09, section 8). Owner: M1.
// Pure calculation: it reads and saves nothing.
//
//   score = price weight    x lowest total / total
//         + delivery weight x fewest days  / days
//         + quality weight  x rating / 5
//
// Offers are ranked by the EXACT score, as a fraction of whole numbers, so two offers are
// never separated (or joined) by rounding. A tie goes to the lower total, then to the
// supplier ID.

const least = (values) => values.reduce((a, b) => (b < a ? b : a));

// offers: [{ id, supplierId, totalCents, deliveryDays, ratingHundredths }]
// weights: { price, delivery, quality }, whole numbers that total 100.
// Out, best first: [{ id, rank, score, parts: { price, delivery, quality } }]
export function rankOffers(offers, weights) {
  if (offers.length === 0) return [];
  const lowest = least(offers.map((offer) => offer.totalCents));
  const fastest = least(offers.map((offer) => offer.deliveryDays));

  const scored = offers.map((offer) => {
    const total = BigInt(offer.totalCents);
    const days = BigInt(offer.deliveryDays);
    const rating = BigInt(offer.ratingHundredths);
    // All three parts over one denominator: total x days x 500.
    const numerator =
      BigInt(weights.price) * BigInt(lowest) * days * 500n +
      BigInt(weights.delivery) * BigInt(fastest) * total * 500n +
      BigInt(weights.quality) * rating * total * days;
    const parts = {
      price: (weights.price * lowest) / offer.totalCents,
      delivery: (weights.delivery * fastest) / offer.deliveryDays,
      quality: (weights.quality * offer.ratingHundredths) / 500,
    };
    return { offer, numerator, denominator: total * days * 500n, parts };
  });

  scored.sort((a, b) => {
    const difference = b.numerator * a.denominator - a.numerator * b.denominator;
    if (difference !== 0n) return difference > 0n ? 1 : -1;
    return (
      a.offer.totalCents - b.offer.totalCents ||
      String(a.offer.supplierId).localeCompare(String(b.offer.supplierId))
    );
  });

  return scored.map(({ offer, numerator, denominator, parts }, index) => ({
    id: offer.id,
    rank: index + 1,
    // For showing only; the order above never uses it.
    score: Number((numerator * 1_000_000n) / denominator) / 1_000_000,
    parts,
  }));
}
