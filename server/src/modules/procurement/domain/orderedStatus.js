// The status of an approved requisition from what is ordered (design/02). A released line is
// not waited for any more (D153). Owner: M1.
export function orderedStatus(lines) {
  if (!lines.some((line) => line.orderedQuantity > 0)) return 'APPROVED';
  const rest = lines.filter((line) => !line.releasedAt);
  return rest.every((line) => line.orderedQuantity >= line.quantity) ? 'ORDERED' : 'PARTLY_ORDERED';
}
