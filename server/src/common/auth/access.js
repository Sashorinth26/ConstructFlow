// Who may call a route, and which places its records belong to. Owner: M1.
// Every route says both. app.js refuses to start with a route that does not.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';

import { ForbiddenError, NotLoggedInError } from '../errors/errors.js';
import { isChange } from '../security/origin.js';
import { PLACE_KINDS } from './ScopeService.js';
import { actorOf } from './session.middleware.js';

export const PUBLIC = Object.freeze({ kind: 'public' });
export const LOGGED_IN = Object.freeze({ kind: 'loggedIn' });
export const permission = (name) => Object.freeze({ kind: 'permission', name });

// For a route whose records belong to no project, site or warehouse. The reason is required.
export const noPlace = (reason) => Object.freeze({ none: reason });

const isAccess = (access, permissions) =>
  access === PUBLIC ||
  access === LOGGED_IN ||
  (access?.kind === 'permission' && Object.hasOwn(permissions, access.name));

function arePlaces(places) {
  if (Array.isArray(places)) {
    const known = places.every((kind) => PLACE_KINDS.includes(kind));
    return places.length > 0 && known && new Set(places).size === places.length;
  }
  return typeof places?.none === 'string' && places.none.trim().length > 0;
}

export function checkRoute(route, permissions = PERMISSIONS) {
  const name = `${route.method} ${route.path}`;
  if (!isAccess(route.access, permissions)) {
    throw new Error(`Route ${name} does not say who may call it (or names an unknown permission).`);
  }
  // A key belongs to a user, and only a change can be repeated by accident.
  if (route.key && (route.access === PUBLIC || route.method === 'get')) {
    throw new Error(`Route ${name} cannot have a key: it needs a login and must change something.`);
  }
  if (!arePlaces(route.places)) {
    throw new Error(`Route ${name} does not name the places of its records.`);
  }
}

// The user with only the roles that give this permission, or null when none does.
function acting(actor, name, permissions) {
  const actingRoles = actor.roles.filter((role) => permissions[name].includes(role));
  return actingRoles.length > 0 ? Object.freeze({ ...actor, actingRoles }) : null;
}

// For a saved answer (F046): may this request's user still do this, read again now?
// Throws as the same request would without access. The scope is the action's to check.
export function actorNow(route, sessions, sessionId, permissions = PERMISSIONS) {
  return async () => {
    const user = await sessions.current(sessionId);
    if (!user) throw new NotLoggedInError();
    const actor = route.access.kind === 'permission' ? acting(actorOf(user), route.access.name, permissions) : actorOf(user);
    if (!actor) throw new ForbiddenError('Your role does not allow this.', 'NOT_ALLOWED');
    return actor;
  };
}

// The middleware that runs before a route's own code.
export function guard(route, { sessions, audit, scope, permissions = PERMISSIONS }) {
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
    if (route.access.kind === 'permission') {
      // Only the roles that give THIS permission count, also for the scope check.
      const actor = acting(req.actor, route.access.name, permissions);
      if (!actor) await refuse('Your role does not allow this.', 'NOT_ALLOWED');
      req.actor = actor;
      if (Array.isArray(route.places)) req.scope = scope.forRoute(req.actor, route.places);
    }
    next();
  };
}
