// F15: every method the checkpoint IC2 needs has a fake with a comment above it
// (05_API_CONTRACT.md, section 5, "Methods IC2 needs").
import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

const NEEDED = {
  'procurement/FakeOrderRecords': ['getLine', 'addAccepted', 'addBilled', 'addBilledDelivery', 'getUnbilledDelivery', 'getCheckFigures'],
  'procurement/FakeRequisitionRecords': ['getCheckFigures'],
  'procurement/FakeSupplierRecords': ['requireActive'],
  'inventory/FakeMaterialRecords': ['requireActive', 'get'],
  'inventory/FakeStockRecords': ['requireActiveWarehouse', 'reserve', 'receive', 'dispatch', 'getCheckFigures'],
  'inventory/FakeTransitRecords': ['confirmIssue', 'getCheckFigures'],
  'site/FakeProjectRecords': ['requireActiveSite', 'requireActiveProject'],
  'site/FakeRequestRecords': ['getLine', 'addRequisitioned', 'removeRequisitioned', 'addReserved', 'removeReserved', 'addDispatched', 'addReceived', 'setExpectedPrice', 'getCommitted', 'getCheckFigures'],
  'site/FakeSiteStockRecords': ['receive', 'getCheckFigures'],
  'finance/FakeCostingService': ['record', 'getExpectedPrice', 'getProjectFigures'],
  'finance/FakeBudgetRecords': ['checkAndHold'],
};

it('has 35 methods in 11 fakes, each with its comment', () => {
  expect(Object.values(NEEDED).flat()).toHaveLength(35);
  for (const [file, methods] of Object.entries(NEEDED)) {
    const lines = readFileSync(new URL(`../fakes/${file}.js`, import.meta.url), 'utf8').split(/\r?\n/);
    for (const method of methods) {
      const at = lines.findIndex((line) => new RegExp(`^  (async )?${method}\\(`).test(line));
      expect(at, `${file}.${method}`).toBeGreaterThan(0);
      expect(lines[at - 1].trim(), `${file}.${method} needs a comment`).toMatch(/^\/\//);
    }
  }
});
