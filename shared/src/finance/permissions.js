// The finance permissions built so far (design/03_PERMISSIONS.md). Owner: M4.
// Whoever has not "finance.cost.read" gets no cost and no value from the server (D103).
export const FINANCE_PERMISSIONS = Object.freeze({
  'finance.cost.read': Object.freeze(['PJ', 'FO', 'FM', 'AU']),
  'finance.budget.read': Object.freeze(['PM', 'PJ', 'FO', 'FM', 'AU']),
  'finance.budget.prepare': Object.freeze(['FO']),
  'finance.budget.approve': Object.freeze(['FM']),
});
