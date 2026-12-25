// Gives every request its own number, to find it again in the log. Owner: M3.
import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  // Always made here. A number sent by the browser is not trusted.
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}
