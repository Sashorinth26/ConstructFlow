// Who may call a route. Owner: M1.
// Every route must say it. app.js refuses to start with a route that does not.
import { ForbiddenError, NotLoggedInError } from '../errors/errors.js';
import { isChange } from '../security/origin.js';

export const PUBLIC = Object.freeze({ kind: 'public' });
export const LOGGED_IN = Object.freeze({ kind: 'loggedIn' });

const isAccess = (access) => access === PUBLIC || access === LOGGED_IN;

export function checkRoute(route) {
  if (!isAccess(route.access)) {
    throw new Error(`Route ${route.method} ${route.path} does not say who may call it.`);
  }
}

// The middleware that runs before a route's own code.
export function guard(route, { sessions, audit }) {
  if (route.access === PUBLIC) return (req, res, next) => next();
  if (!sessions) throw new Error(`Route ${route.path} needs logins, but there are no sessions.`);

  return async function requireAccess(req, res, next) {
    if (!req.actor) throw new NotLoggedInError();

    const refuse = async (message, code) => {
      await audit.writeRefused({
        userId: req.actor.id,
        action: `${route.method.toUpperCase()} ${route.path}`,
        reason: code,
        requestId: req.id,
      });
      throw new ForbiddenError(message, code);
    };

    if (isChange(req) && !sessions.csrfMatches(req.auth.session, req.get('x-csrf-token'))) {
      await refuse('Load the page again and repeat the action.', 'CSRF_FAILED');
    }
    if (req.actor.mustChangePassword && !route.beforePasswordChange) {
      await refuse('Change your temporary password first.', 'PASSWORD_CHANGE_REQUIRED');
    }
    next();
  };
}
