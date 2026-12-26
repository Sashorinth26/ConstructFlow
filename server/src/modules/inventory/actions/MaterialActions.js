// Materials (M2.1). Owner: M2.
import { UNIT_DECIMALS } from '@constructflow/shared/src/quantity.js';

import { ConflictError, ValidationError } from '../../../common/errors/errors.js';
import { materialModel } from '../models/material.model.js';
import { MasterDataActions } from '../../../common/actions/MasterDataActions.js';

export class MaterialActions extends MasterDataActions {
  constructor({ connection, ...services }) {
    super({
      ...services,
      model: materialModel(connection),
      kind: 'material',
      fields: ['name', 'category', 'unit', 'decimals'],
    });
  }

  // A unit allows only so many decimals (D71), and both are locked after first use (D14).
  check({ unit, decimals }, before) {
    if (before?.firstUsedAt && (unit !== before.unit || decimals !== before.decimals)) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'This material is in use: its unit and decimals cannot change.');
    }
    const most = UNIT_DECIMALS[unit];
    if (decimals > most) {
      const message = `${unit} allows ${most === 0 ? 'no decimals' : `at most ${most} decimals`}.`;
      throw new ValidationError(message, [{ field: 'decimals', message }]);
    }
  }
}
