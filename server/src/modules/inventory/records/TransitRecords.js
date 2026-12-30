// What other modules may ask and tell about dispatches on the way (05_API_CONTRACT.md,
// section 5). Owner: M2. The only place outside IssueActions that changes an issue.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { materialIssueModel } from '../models/materialIssue.model.js';
import { transitDiscrepancyModel } from '../models/transitDiscrepancy.model.js';
import { DECIDED_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';

function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('TransitRecords needs the session of an open transaction.');
}

export class TransitRecords {
  #issues;
  #discrepancies;
  #numbers;

  constructor({ connection, numbers }) {
    this.#issues = materialIssueModel(connection);
    this.#discrepancies = transitDiscrepancyModel(connection);
    this.#numbers = numbers;
  }

  async prepare() {
    await this.#discrepancies.init();
  }

  async #issue(issueId, session) {
    const issue =
      isObjectIdOrHexString(issueId) && (await this.#issues.findById(issueId).session(session ?? null).lean());
    if (!issue) throw new NotFoundError();
    return issue;
  }

  // In: issue. Out: what the site needs to confirm it. Read only. Errors: NOT_FOUND.
  async getIssue(issueId, session) {
    const issue = await this.#issue(issueId, session);
    return {
      issueId: String(issue._id),
      number: issue.number,
      status: issue.status,
      siteRequestId: String(issue.siteRequestId),
      siteId: String(issue.siteId),
      projectId: String(issue.projectId),
      warehouseId: String(issue.warehouseId),
      dispatchedBy: issue.postedBy && String(issue.postedBy),
      dispatchedAt: issue.postedAt,
      lines: issue.lines.map((line) => ({
        issueLineId: String(line._id),
        requestLineId: String(line.requestLineId),
        materialId: String(line.materialId),
        material: line.material,
        dispatchedQuantity: line.dispatchedQuantity,
      })),
    };
  }

  // The missing deliveries that a site receipt reported. Read only.
  async getReported(siteReceiptId) {
    const records = await this.#discrepancies.find({ siteReceiptId }).sort({ number: 1 }).lean();
    return records.map((record) => ({
      id: String(record._id),
      number: record.number,
      issueLineId: String(record.sourceLineId),
      status: record.status,
    }));
  }

  // The site confirms a delivery. In: issue, and one entry for EVERY line of the issue:
  // { issueLineId, acceptedQuantity, missingQuantity, missingReason }. Accepted plus missing
  // is the dispatched quantity (design/09). options: { userId, siteReceiptId }. Out:
  // { discrepancies: [{ issueLineId, materialId, missingQuantity }] }, one for each line with
  // something missing.
  // Errors: NOT_FOUND, WRONG_STATUS (not dispatched), EXCEEDS_REQUEST (more than sent),
  // INVALID_INPUT (a line left out, less than sent, or no reason for missing goods).
  async confirmIssue(issueId, lines, session, { userId, siteReceiptId } = {}) {
    requireSession(session);
    const issue = await this.#issue(issueId, session);
    if (issue.status !== 'DISPATCHED') throw new ConflictError('WRONG_STATUS', 'This delivery is not on the way.');
    const sentIds = issue.lines.map((line) => String(line._id));
    if (lines.some((line) => !sentIds.includes(String(line.issueLineId)))) throw new NotFoundError();
    const missing = [];
    for (const sent of issue.lines) {
      const [line, again] = lines.filter((entry) => String(entry.issueLineId) === String(sent._id));
      const total = line && line.acceptedQuantity + line.missingQuantity;
      if (total > sent.dispatchedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than was sent.');
      if (again || total !== sent.dispatchedQuantity || (line.missingQuantity > 0 && !line.missingReason)) {
        throw new ValidationError('Every line needs its accepted and missing quantity, and a reason.');
      }
      sent.receivedQuantity = line.acceptedQuantity;
      sent.missingQuantity = line.missingQuantity;
      if (line.missingQuantity > 0) missing.push({ sent, note: line.missingReason });
    }
    const result = await this.#issues.updateOne(
      { _id: issue._id, version: issue.version, status: 'DISPATCHED' },
      { $set: { status: 'CONFIRMED', lines: issue.lines }, $inc: { version: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('TRY_AGAIN', 'The issue changed at the same time. Try again.');
    for (const { sent, note } of missing) {
      await this.#discrepancies.create(
        [
          {
            number: await this.#numbers.nextInside('transitDiscrepancies'),
            materialIssueId: issue._id,
            issueNumber: issue.number,
            sourceLineId: sent._id,
            requestLineId: sent.requestLineId,
            materialId: sent.materialId,
            material: sent.material,
            siteRequestId: issue.siteRequestId,
            siteId: issue.siteId,
            projectId: issue.projectId,
            warehouseId: issue.warehouseId,
            siteReceiptId,
            missingQuantity: sent.missingQuantity,
            note,
            dispatchedBy: issue.postedBy,
            reportedBy: userId,
          },
        ],
        { session },
      );
    }
    return {
      discrepancies: missing.map(({ sent }) => ({
        issueLineId: String(sent._id),
        materialId: String(sent.materialId),
        missingQuantity: sent.missingQuantity,
      })),
    };
  }

  // The site receipt is reversed: the dispatch is on the way again, and what it reported
  // missing is cancelled (D162, D163). options: { userId, reason }.
  // Errors: NOT_FOUND, WRONG_STATUS (not confirmed), HAS_DEPENDENT_RECORDS (decided).
  async undoConfirm(issueId, session, { userId, reason } = {}) {
    requireSession(session);
    const issue = await this.#issue(issueId, session);
    if (issue.status !== 'CONFIRMED') throw new ConflictError('WRONG_STATUS', 'This delivery is not confirmed.');
    const records = await this.#discrepancies
      .find({ materialIssueId: issue._id, active: true })
      .session(session)
      .lean();
    const decided = records.filter((record) => DECIDED_STATUSES.includes(record.status)).map((record) => record.number);
    if (decided.length > 0) {
      const message = `The missing goods already have a decision: ${decided.join(', ')}.`;
      throw new ConflictError('HAS_DEPENDENT_RECORDS', message);
    }
    for (const record of records) {
      const result = await this.#discrepancies.updateOne(
        { _id: record._id, version: record.version },
        { $set: { status: 'CANCELLED', active: false, cancelledReason: reason, updatedBy: userId }, $inc: { version: 1 } },
        { session },
      );
      if (result.matchedCount !== 1) throw new ConflictError('TRY_AGAIN', 'The record changed at the same time. Try again.');
    }
    const lines = issue.lines.map((line) => ({ ...line, receivedQuantity: 0, missingQuantity: 0 }));
    const result = await this.#issues.updateOne(
      { _id: issue._id, version: issue.version, status: 'CONFIRMED' },
      { $set: { status: 'DISPATCHED', lines }, $inc: { version: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('TRY_AGAIN', 'The issue changed at the same time. Try again.');
  }

  // Read only, for reconciliation. Out: { onTheWay: [{ materialId, quantity }] }: dispatched
  // and not yet confirmed, plus missing without a decision.
  async getCheckFigures() {
    const issues = await this.#issues.find({ status: 'DISPATCHED' }).lean();
    const missing = await this.#discrepancies.find({ status: { $in: ['OPEN', 'FOUND'] } }).lean();
    const total = new Map();
    const add = (materialId, quantity) =>
      total.set(String(materialId), (total.get(String(materialId)) ?? 0) + quantity);
    for (const line of issues.flatMap((issue) => issue.lines)) add(line.materialId, line.dispatchedQuantity);
    for (const record of missing) add(record.materialId, record.missingQuantity);
    return { onTheWay: [...total].map(([materialId, quantity]) => ({ materialId, quantity })) };
  }
}
