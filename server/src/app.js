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
import { idempotencyKey } from './common/transactions/idempotencyKey.js';
import { budgetRoutes } from './modules/finance/routes/budget.routes.js';
import { financeReportRoutes } from './modules/finance/routes/report.routes.js';
import { discrepancyRoutes } from './modules/inventory/routes/discrepancy.routes.js';
import { issueRoutes } from './modules/inventory/routes/issue.routes.js';
import { materialRoutes } from './modules/inventory/routes/material.routes.js';
import { receiptRoutes } from './modules/inventory/routes/receipt.routes.js';
import { stockRoutes } from './modules/inventory/routes/stock.routes.js';
import { warehouseRoutes } from './modules/inventory/routes/warehouse.routes.js';
import { orderRoutes } from './modules/procurement/routes/order.routes.js';
import { requisitionRoutes } from './modules/procurement/routes/requisition.routes.js';
import { quotationRoutes } from './modules/procurement/routes/quotation.routes.js';
import { rfqRoutes } from './modules/procurement/routes/rfq.routes.js';
import { supplierRoutes } from './modules/procurement/routes/supplier.routes.js';
import { projectRoutes } from './modules/site/routes/project.routes.js';
import { planRoutes } from './modules/site/routes/plan.routes.js';
import { requestRoutes } from './modules/site/routes/request.routes.js';
import { siteReceiptRoutes } from './modules/site/routes/siteReceipt.routes.js';

// A document has at most 20 lines (D19), so 100 kB is plenty.
export const BODY_LIMIT = '100kb';

const consoleLogger = { error: (entry) => console.error(JSON.stringify(entry)) };

// The addresses of the modules, for the action services that were given.
export function moduleRoutes(services) {
  return [
    ...(services.materialActions ? materialRoutes(services) : []),
    ...(services.warehouseActions ? warehouseRoutes(services) : []),
    ...(services.projectActions ? projectRoutes(services) : []),
    ...(services.supplierActions ? supplierRoutes(services) : []),
    ...(services.requisitionActions ? requisitionRoutes(services) : []),
    ...(services.rfqActions ? rfqRoutes(services) : []),
    ...(services.quotationActions ? quotationRoutes(services) : []),
    ...(services.orderActions ? orderRoutes(services) : []),
    ...(services.stockActions ? stockRoutes(services) : []),
    ...(services.receiptActions ? receiptRoutes(services) : []),
    ...(services.issueActions ? issueRoutes(services) : []),
    ...(services.discrepancyActions ? discrepancyRoutes(services) : []),
    ...(services.siteReceiptActions ? siteReceiptRoutes(services) : []),
    ...(services.stockValueReport ? financeReportRoutes(services) : []),
    ...(services.budgetActions ? budgetRoutes(services) : []),
    ...(services.materialPlanActions ? planRoutes(services) : []),
    ...(services.siteRequestActions ? requestRoutes(services) : []),
  ];
}

// routes: a list of { method, path, access, places, middleware, handler }, served under
// /api/v1. See common/auth/access.js for access and places.
// appOrigin: the address of the website. Changes from anywhere else are refused.
export function createApp(options = {}) {
  const { routes = [], sessions, audit, scope, permissions, appOrigin, logger = consoleLogger } = options;
  const app = express();
  app.disable('x-powered-by');

  // The order of design/10, section 7.
  app.use(requestId);
  app.use(securityHeaders());
  app.use(express.json({ limit: BODY_LIMIT }));
  if (sessions) app.use(sessionMiddleware(sessions));
  app.use(originCheck({ appOrigin, audit }));

  for (const route of [...routes, ...moduleRoutes(options)]) {
    checkRoute(route, permissions);
    app[route.method](
      `/api/v1${route.path}`,
      guard(route, { sessions, audit, scope, permissions }),
      ...(route.middleware ?? []),
      ...(route.key ? [idempotencyKey(route, { sessions, permissions })] : []),
      route.handler,
    );
  }

  app.use(() => {
    throw new NotFoundError('There is nothing at this address.');
  });
  app.use(createErrorHandler({ logger }));
  return app;
}
