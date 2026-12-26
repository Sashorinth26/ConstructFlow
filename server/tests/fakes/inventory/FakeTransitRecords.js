// Fake of TransitRecords (05_API_CONTRACT.md, section 5). Owner: M2. Deleted at IC2.
import { ConflictError, NotFoundError, ValidationError } from '../../../src/common/errors/errors.js';
import { copy, find, requireSession } from '../fake.js';

export class FakeTransitRecords {
  // issues: { issueId, status, lines: [{ issueLineId, materialId, dispatchedQuantity }] }
  constructor({ issues } = {}) {
    this.issues = copy(issues);
    this.discrepancies = [];
  }

  // The site confirms a delivery. In: issue, and one entry for EVERY line of the issue:
  // { issueLineId, acceptedQuantity, missingQuantity, missingReason }. Accepted plus missing
  // is the dispatched quantity (design/09). Out: { discrepancies: [{ issueLineId,
  // materialId, missingQuantity }] }, one for each line with something missing.
  // Errors: NOT_FOUND, WRONG_STATUS (not dispatched), EXCEEDS_REQUEST (more than sent),
  // INVALID_INPUT (a line left out, less than sent, or no reason for missing goods).
  async confirmIssue(issueId, lines, session) {
    requireSession(session);
    const issue = find(this.issues, 'issueId', issueId);
    if (issue.status !== 'DISPATCHED') throw new ConflictError('WRONG_STATUS', 'This delivery is not on the way.');
    if (lines.some((line) => !issue.lines.some((sent) => sent.issueLineId === line.issueLineId))) {
      throw new NotFoundError();
    }
    const created = issue.lines.flatMap((sent) => {
      const line = lines.find((entry) => entry.issueLineId === sent.issueLineId);
      const total = line && line.acceptedQuantity + line.missingQuantity;
      if (total > sent.dispatchedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than was sent.');
      if (total !== sent.dispatchedQuantity || (line.missingQuantity > 0 && !line.missingReason)) {
        throw new ValidationError('Every line needs its accepted and missing quantity, and a reason.');
      }
      if (line.missingQuantity === 0) return [];
      const { issueLineId, missingQuantity } = line;
      return [{ issueLineId, materialId: sent.materialId, missingQuantity }];
    });
    issue.status = 'CONFIRMED';
    this.discrepancies.push(...created);
    return { discrepancies: copy(created) };
  }

  // Read only, for reconciliation. Out: { onTheWay: [{ materialId, quantity }] }: dispatched
  // and not yet confirmed, plus missing without a decision.
  async getCheckFigures() {
    const sent = this.issues
      .filter((issue) => issue.status === 'DISPATCHED')
      .flatMap((issue) => issue.lines.map((line) => [line.materialId, line.dispatchedQuantity]));
    const missing = this.discrepancies.map((d) => [d.materialId, d.missingQuantity]);
    const total = new Map();
    for (const [materialId, quantity] of [...sent, ...missing]) {
      total.set(materialId, (total.get(materialId) ?? 0) + quantity);
    }
    return { onTheWay: [...total].map(([materialId, quantity]) => ({ materialId, quantity })) };
  }
}
