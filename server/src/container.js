// Creates the real services and connects them. Owner: M4.
import { AuditService } from './common/audit/AuditService.js';
import { AuthActions } from './common/auth/AuthActions.js';
import { authRoutes } from './common/auth/auth.routes.js';
import { SessionService } from './common/auth/SessionService.js';
import { UserActions } from './common/auth/UserActions.js';
import { AddressLimiter } from './common/security/AddressLimiter.js';
import { TransactionRunner } from './common/transactions/TransactionRunner.js';

// now: the clock. Tests move it to check the time limits.
export function createContainer(connection, { now = () => new Date() } = {}) {
  const transactions = new TransactionRunner(connection);
  const audit = new AuditService(connection);
  const sessions = new SessionService(connection, { now });
  const limiter = new AddressLimiter({ now });
  const userActions = new UserActions({ connection, sessions, audit, transactions });
  const authActions = new AuthActions({ connection, sessions, audit, transactions, limiter, now });
  const services = { transactions, audit, sessions, userActions, authActions };

  return {
    ...services,
    routes: authRoutes(services),
    // Collections and indexes exist before the first request.
    async prepare() {
      await Promise.all([audit.prepare(), sessions.prepare(), userActions.prepare()]);
    },
  };
}
