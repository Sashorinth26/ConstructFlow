// Builds the Express application: middleware, routes, then errors. Owner: M3.
// It does not listen and does not connect to a database (see startServer.js).
import express from 'express';

import { checkRoute, guard } from './common/auth/access.js';
import { sessionMiddleware } from './common/auth/session.middleware.js';
import { createErrorHandler } from './common/errors/errorHandler.js';
import { NotFoundError } from './common/errors/errors.js';
import { requestId } from './common/http/requestId.js';
import { securityHeaders } from './common/security/headers.js';
import { originCheck } from './common/security/origin.js';

// A document has at most 20 lines (D19), so 100 kB is plenty.
export const BODY_LIMIT = '100kb';

const consoleLogger = { error: (entry) => console.error(JSON.stringify(entry)) };

// routes: a list of { method, path, access, middleware, handler }, served under /api/v1.
// appOrigin: the address of the website. Changes from anywhere else are refused.
export function createApp({ routes = [], sessions, audit, appOrigin, logger = consoleLogger } = {}) {
  const app = express();
  app.disable('x-powered-by');

  // The order of design/10, section 7.
  app.use(requestId);
  app.use(securityHeaders());
  app.use(express.json({ limit: BODY_LIMIT }));
  if (sessions) app.use(sessionMiddleware(sessions));
  app.use(originCheck({ appOrigin, audit }));

  for (const route of routes) {
    checkRoute(route);
    app[route.method](
      `/api/v1${route.path}`,
      guard(route, { sessions, audit }),
      ...(route.middleware ?? []),
      route.handler,
    );
  }

  app.use(() => {
    throw new NotFoundError('There is nothing at this address.');
  });
  app.use(createErrorHandler({ logger }));
  return app;
}
