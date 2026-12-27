// Reads the Idempotency-Key of a route with "key: true", after validation. Owner: M4.
import { actorNow } from '../auth/access.js';
import { ValidationError } from '../errors/errors.js';
import { requestHash } from './IdempotencyService.js';

// A random UUID fits, for example.
const KEY = /^[A-Za-z0-9_-]{8,100}$/;

export function idempotencyKey(route, { sessions, permissions }) {
  return function readKey(req, res, next) {
    const key = req.get('idempotency-key');
    if (!KEY.test(key ?? '')) {
      const message = 'Send an Idempotency-Key of 8 to 100 letters, digits, "-" or "_".';
      throw new ValidationError(message, [{ field: 'Idempotency-Key', message }]);
    }
    // The address the key belongs to, written the same way however it was typed.
    const path = route.path.replace(/:(\w+)/g, (match, name) => req.params[name]);
    req.repeat = {
      userId: req.actor.id,
      action: `${route.method.toUpperCase()} ${path}`,
      key,
      requestHash: requestHash({ body: req.valid?.body ?? req.body ?? {}, query: req.valid?.query ?? req.query }),
      used: false,
      actorNow: actorNow(route, sessions, req.auth.session._id, permissions),
    };
    next();
  };
}
