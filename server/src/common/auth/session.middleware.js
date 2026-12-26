// Finds out who is calling, from the session cookie. Owner: M1.
// It refuses nothing: the route's access rule does that.
import { readSessionToken } from '../security/cookies.js';

// The user of a request, from the record read in the database just now.
export const actorOf = (user) =>
  Object.freeze({
    id: String(user._id),
    roles: user.roles,
    projectIds: user.projectIds.map(String),
    siteIds: user.siteIds.map(String),
    warehouseIds: user.warehouseIds.map(String),
    mustChangePassword: user.mustChangePassword,
  });

export function sessionMiddleware(sessions) {
  return async function loadSession(req, res, next) {
    const token = readSessionToken(req);
    const loaded = token ? await sessions.load(token) : null;
    if (loaded) {
      const { session, user } = loaded;
      req.auth = { session, token };
      // Read from the database just now, never from the browser.
      req.actor = actorOf(user);
    }
    next();
  };
}
