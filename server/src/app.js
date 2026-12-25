// Builds the Express application: middleware, routes, then errors. Owner: M3.
// It does not listen and does not connect to a database (see startServer.js).
import express from 'express';

import { createErrorHandler } from './common/errors/errorHandler.js';
import { NotFoundError } from './common/errors/errors.js';
import { requestId } from './common/http/requestId.js';

// A document has at most 20 lines (D19), so 100 kB is plenty.
export const BODY_LIMIT = '100kb';

const consoleLogger = { error: (entry) => console.error(JSON.stringify(entry)) };

// routers: the module routers, mounted under /api/v1. There are none yet.
export function createApp({ routers = [], logger = consoleLogger } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(express.json({ limit: BODY_LIMIT }));

  for (const router of routers) app.use('/api/v1', router);

  app.use(() => {
    throw new NotFoundError('There is nothing at this address.');
  });
  app.use(createErrorHandler({ logger }));
  return app;
}
