// Creates the real services and connects them. Owner: M4.
import { AuditRedactor } from './common/audit/AuditRedactor.js';
import { AuditService } from './common/audit/AuditService.js';
import { HistoryService } from './common/audit/HistoryService.js';
import { StartError } from './common/errors/StartError.js';
import { AuthActions } from './common/auth/AuthActions.js';
import { authRoutes } from './common/auth/auth.routes.js';
import { ScopeService } from './common/auth/ScopeService.js';
import { SessionService } from './common/auth/SessionService.js';
import { userRoutes } from './common/auth/user.routes.js';
import { UserActions } from './common/auth/UserActions.js';
import { NumberService } from './common/numbering/NumberService.js';
import { AddressLimiter } from './common/security/AddressLimiter.js';
import { IdempotencyService } from './common/transactions/IdempotencyService.js';
import { TransactionRunner } from './common/transactions/TransactionRunner.js';
import { BudgetActions } from './modules/finance/actions/BudgetActions.js';
import { BudgetRecords, CostingService } from './modules/finance/index.js';
import { budgetAuditRule } from './modules/finance/reports/budgetAuditRule.js';
import { StockValueReport } from './modules/finance/reports/StockValueReport.js';
import { GoodsReceiptActions } from './modules/inventory/actions/GoodsReceiptActions.js';
import { IssueActions } from './modules/inventory/actions/IssueActions.js';
import { MaterialActions } from './modules/inventory/actions/MaterialActions.js';
import { DiscrepancyActions } from './modules/inventory/actions/DiscrepancyActions.js';
import { ReservationActions } from './modules/inventory/actions/ReservationActions.js';
import { StockActions } from './modules/inventory/actions/StockActions.js';
import { WarehouseActions } from './modules/inventory/actions/WarehouseActions.js';
import { MaterialRecords, StockRecords, TransitRecords } from './modules/inventory/index.js';
import { OrderActions } from './modules/procurement/actions/OrderActions.js';
import { orderAuditRule } from './modules/procurement/reports/orderAuditRule.js';
import { QuotationActions } from './modules/procurement/actions/QuotationActions.js';
import { quotationAuditRule } from './modules/procurement/reports/quotationAuditRule.js';
import { RequisitionActions } from './modules/procurement/actions/RequisitionActions.js';
import { RfqActions } from './modules/procurement/actions/RfqActions.js';
import { SupplierActions } from './modules/procurement/actions/SupplierActions.js';
import { OrderRecords, RequisitionRecords, SupplierRecords } from './modules/procurement/index.js';
import { MaterialPlanActions } from './modules/site/actions/MaterialPlanActions.js';
import { ProjectActions } from './modules/site/actions/ProjectActions.js';
import { SiteReceiptActions } from './modules/site/actions/SiteReceiptActions.js';
import { SiteRequestActions } from './modules/site/actions/SiteRequestActions.js';
import { ProjectRecords, RequestRecords, SiteStockRecords } from './modules/site/index.js';

// now: the clock. Tests move it to check the time limits.
export function createContainer(connection, { now = () => new Date(), sitesOfProjects } = {}) {
  const projectRecords = new ProjectRecords({ connection });
  const transactions = new TransactionRunner(connection);
  const audit = new AuditService(connection);
  const sessions = new SessionService(connection, { now });
  const limiter = new AddressLimiter({ now });
  const materialRecords = new MaterialRecords({ connection });
  const stockRecords = new StockRecords({ connection });
  const userActions = new UserActions({
    connection,
    sessions,
    audit,
    transactions,
    warehouses: stockRecords,
    projects: projectRecords,
  });
  const authActions = new AuthActions({ connection, sessions, audit, transactions, limiter, now });
  const scope = new ScopeService({
    sitesOfProjects: sitesOfProjects ?? ((ids) => projectRecords.sitesOfProjects(ids)),
    projectsOfSites: (ids) => projectRecords.projectsOfSites(ids),
  });
  const numbers = new NumberService(connection, { now });
  const repeats = new IdempotencyService({ connection, transactions, now });
  const history = new HistoryService(connection);
  const master = { connection, transactions, audit, numbers, history };
  const materialActions = new MaterialActions(master);
  const warehouseActions = new WarehouseActions(master);
  const projectActions = new ProjectActions({ ...master, scope });
  const supplierRecords = new SupplierRecords({ connection });
  const supplierActions = new SupplierActions(master);
  const orderRecords = new OrderRecords({ connection });
  const costing = new CostingService({ connection, numbers, orderRecords });
  const stockActions = new StockActions({
    ...master,
    repeats,
    scope,
    materialRecords,
    stockRecords,
    costing,
  });
  const stockValueReport = new StockValueReport({ costing, stockRecords, materialRecords, scope });
  const requestRecords = new RequestRecords({ connection });
  const budgetRecords = new BudgetRecords({ connection, costing, requestRecords, orderRecords });
  const budgetActions = new BudgetActions({ ...master, scope, projectRecords, budgetRecords });
  const materialPlanActions = new MaterialPlanActions({ ...master, scope, projectRecords, materialRecords });
  const requisitionRecords = new RequisitionRecords({ connection });
  const requisitionActions = new RequisitionActions({
    ...master,
    repeats,
    scope,
    requestRecords,
    projectRecords,
    materialRecords,
    stockRecords,
  });
  const rfqActions = new RfqActions({
    ...master,
    scope,
    now,
    supplierRecords,
    requestRecords,
    projectRecords,
    materialRecords,
    stockRecords,
  });
  const quotationActions = new QuotationActions({
    ...master,
    scope,
    now,
    supplierRecords,
    requestRecords,
    projectRecords,
    materialRecords,
    stockRecords,
  });
  const orderActions = new OrderActions({
    ...master,
    repeats,
    scope,
    now,
    supplierRecords,
    requestRecords,
    projectRecords,
    materialRecords,
    stockRecords,
    budgetRecords,
    orderRecords,
  });
  const siteRequestActions = new SiteRequestActions({
    ...master,
    repeats,
    scope,
    projectRecords,
    materialRecords,
    stockRecords,
    costing,
    budgetRecords,
    requisitionRecords,
  });
  const receiptActions = new GoodsReceiptActions({
    ...master,
    repeats,
    scope,
    now,
    orderRecords,
    requestRecords,
    stockRecords,
    costing,
  });
  const issueActions = new IssueActions({
    ...master,
    repeats,
    scope,
    now,
    projectRecords,
    requestRecords,
    stockRecords,
    costing,
  });
  const transitRecords = new TransitRecords({ connection, numbers });
  const siteStockRecords = new SiteStockRecords({ connection });
  const siteReceiptActions = new SiteReceiptActions({
    ...master,
    repeats,
    scope,
    now,
    projectRecords,
    requestRecords,
    siteStockRecords,
    stockRecords,
    transitRecords,
    costing,
  });
  const discrepancyActions = new DiscrepancyActions({
    ...master,
    repeats,
    scope,
    now,
    projectRecords,
    requestRecords,
    stockRecords,
    costing,
  });
  const reservationActions = new ReservationActions({ audit, repeats, scope, projectRecords, requestRecords, stockRecords });
  const auditRedactor = new AuditRedactor({ scope, rules: [budgetAuditRule(budgetRecords), quotationAuditRule(), orderAuditRule(orderRecords)] });
  const services = {
    auditRedactor,
    transactions, repeats, numbers, audit, history, sessions, scope, userActions, authActions,
    materialRecords, stockRecords, materialActions, warehouseActions, projectRecords, projectActions, supplierRecords, supplierActions, costing, stockActions, stockValueReport, budgetRecords, budgetActions,
    requestRecords, materialPlanActions, siteRequestActions, requisitionRecords, requisitionActions, rfqActions, quotationActions, orderRecords, orderActions, receiptActions, issueActions, reservationActions, transitRecords, siteStockRecords, siteReceiptActions, discrepancyActions,
  };

  return {
    ...services,
    // app.js adds the routes of the modules.
    routes: [...authRoutes(services), ...userRoutes(services)],
    // Collections and indexes exist before the first request.
    async prepare() {
      // Before any index is built: data that breaks a unique name is named, never repaired.
      const doubles = [
        ...(await materialActions.duplicateNames()),
        ...(await warehouseActions.duplicateNames()),
        ...(await projectActions.duplicateNames()),
        ...(await supplierActions.duplicateNames()),
      ];
      if (doubles.length > 0) {
        throw new StartError(
          `Some records have the same name. There are ${doubles.join('; ')}. ` +
            'Give each its own name in the database, then start again. Nothing was changed.',
        );
      }
      await Promise.all([audit.prepare(), sessions.prepare(), userActions.prepare(), numbers.prepare(), repeats.prepare(), materialActions.prepare(), warehouseActions.prepare(), projectActions.prepare(), supplierActions.prepare(), costing.prepare(), stockActions.prepare(), budgetActions.prepare(), stockRecords.prepare(), materialPlanActions.prepare(), siteRequestActions.prepare(), requisitionActions.prepare(), rfqActions.prepare(), quotationActions.prepare(), orderActions.prepare(), receiptActions.prepare(), issueActions.prepare(), transitRecords.prepare(), siteStockRecords.prepare(), siteReceiptActions.prepare()]);
    },
  };
}
