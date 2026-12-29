// The rules of the lines of a goods receipt (design/09; D18). Pure: no database. Owner: M2.
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError } from '../../../common/errors/errors.js';
import { fieldError, text } from '../../../common/records/documentParts.js';

// Upper and lower case and extra spaces do not make another delivery note.
export const noteKey = (number) => number.trim().replace(/\s+/g, ' ').toLowerCase();

// In: what was typed [{ orderLineId, delivered, accepted, rejected, reason? }] and the
// lines of the order. Out: the lines to save, in thousandths.
// Errors: INVALID_INPUT, EXCEEDS_ORDER (more accepted than is outstanding).
export function receiptLines(input, orderLines) {
  const seen = new Set();
  return input.map((typed, index) => {
    const at = (name) => `lines.${index}.${name}`;
    const found = orderLines.find((entry) => entry.orderLineId === typed.orderLineId);
    if (!found || seen.has(typed.orderLineId)) throw fieldError(at('orderLineId'), 'Choose each line of the order once.');
    seen.add(typed.orderLineId);
    const read = (name) => Quantity.parse(typed[name], { ...found.material, field: at(name), allowZero: true }).thousandths;
    const [delivered, accepted, rejected] = ['delivered', 'accepted', 'rejected'].map(read);
    if (delivered === 0) throw fieldError(at('delivered'), 'Enter what was delivered, or remove the line.');
    if (delivered !== accepted + rejected) {
      throw fieldError(at('delivered'), 'Delivered must be accepted plus rejected.');
    }
    const reason = typed.reason?.trim();
    if (rejected > 0 && !reason) throw fieldError(at('reason'), 'Say why it was rejected.');
    if (accepted > found.outstandingQuantity) {
      const left = text(found.outstandingQuantity, found.material);
      throw new ConflictError(
        'EXCEEDS_ORDER',
        `${found.material.name}: only ${left} ${found.material.unit} is outstanding. Record the rest as rejected.`,
      );
    }
    return {
      orderLineId: found.orderLineId,
      siteRequestLineId: found.siteRequestLineId ?? undefined,
      materialId: found.materialId,
      material: found.material,
      deliveredQuantity: delivered,
      acceptedQuantity: accepted,
      rejectedQuantity: rejected,
      rejectReason: rejected > 0 ? reason : undefined,
    };
  });
}
