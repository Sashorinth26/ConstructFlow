// Refuses a change that does not come from our own website. Owner: M1.
// A browser always says in "Origin" which website sent a change, and no page can fake it.
import { ForbiddenError } from '../errors/errors.js';

const READING = new Set(['GET', 'HEAD', 'OPTIONS']);
export const isChange = (req) => !READING.has(req.method);

export function originCheck({ appOrigin, audit }) {
  return async function checkOrigin(req, res, next) {
    if (isChange(req) && req.get('origin') !== appOrigin) {
      await audit?.writeRefused({ action: 'request.origin', reason: 'Wrong origin', requestId: req.id });
      throw new ForbiddenError('This request did not come from the application.', 'CSRF_FAILED');
    }
    next();
  };
}
