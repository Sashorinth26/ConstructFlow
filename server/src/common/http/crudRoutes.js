// The list, details, create, edit and delete addresses of a simple record (D55 S7). Owner: M3.
//
// This helper does the door only: login, permission, scope and input checks. The work is
// done by the module's own action service, given in `actions`. Status rules, transactions,
// audit entries and every business rule stay there.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';
import { z } from 'zod';

import { noPlace, permission } from '../auth/access.js';
import { isLimited } from '../auth/ScopeService.js';
import { answer, answerList } from './answer.js';
import { onlySent } from './onlySent.js';
import { validate } from './validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const idParams = z.strictObject({ id });
const version = z.int().positive();

// scope: noPlace('why'), or
//   { places: ['warehouse'],                        the kinds of place a record belongs to
//     of: (record) => ({ warehouse: record.warehouseId }),
//     fields: { warehouse: 'warehouseId' } }        the same, for filtering a list
// isPlace: true when the record IS the place (a warehouse). A new one is in no place
// yet, so only roles that are not limited to that kind of place may have "write".
function checkScope(path, scope) {
  if (typeof scope?.none === 'string' && scope.none.trim()) return noPlace(scope.none);
  const kinds = scope?.places;
  const complete =
    Array.isArray(kinds) &&
    kinds.length > 0 &&
    typeof scope.of === 'function' &&
    Object.keys(scope.fields ?? {}).sort().join() === [...kinds].sort().join();
  if (!complete) {
    throw new Error(`crudRoutes ${path}: give a scope rule: noPlace('why'), or places, of and fields.`);
  }
  return kinds;
}

// permissions: { read, write }, two names from shared/src/roles.js.
// actions, each optional; only those given get an address:
//   list(actor, query, filter)            -> { items, total, page, pageSize }
//   get(actor, id)                        -> the record, or NotFoundError
//   create(actor, input, requestId)       -> the new record
//   update(actor, id, input, requestId)   -> the record. input holds the version read
//   remove(actor, id, { version }, requestId)
// schemas: create and update are z.strictObject; filters and sort are optional.
// An edit and a delete must be refused by the action service unless the record allows it
// (for example, a record that was ever submitted is never deleted).
export function crudRoutes({ path, permissions, scope, actions, schemas = {}, table = PERMISSIONS }) {
  const places = checkScope(path, scope);
  const scoped = Array.isArray(places);

  const need = (name) => {
    if (!Object.hasOwn(table, permissions?.[name] ?? '')) {
      throw new Error(`crudRoutes ${path}: give a known permission to ${name}.`);
    }
    return permission(permissions[name]);
  };
  for (const operation of ['create', 'update']) {
    if (actions[operation] && !schemas[operation]) {
      throw new Error(`crudRoutes ${path}: ${operation} needs an input schema.`);
    }
  }
  if (scoped && scope.isPlace && actions.create) {
    const limited = (table[permissions.write] ?? []).filter((role) => places.some((kind) => isLimited(role, kind)));
    if (limited.length > 0) {
      throw new Error(`crudRoutes ${path}: ${limited.join()} see only their own places and cannot add one.`);
    }
  }
  // The place of a record is read before it is shown or changed.
  if (scoped && (actions.update || actions.remove) && !actions.get) {
    throw new Error(`crudRoutes ${path}: edit and delete need "get", to check the place of the record.`);
  }

  // Outside the user's places a record is "not found" (design/03).
  const check = async (req, record) => {
    if (scoped) await req.scope.require(scope.of(record));
  };
  const current = async (req) => {
    if (!scoped) return null;
    const record = await actions.get(req.actor, req.valid.params.id);
    await check(req, record);
    return record;
  };

  const route = (method, address, operation, input, handler) => ({
    method,
    path: address,
    access: need(operation),
    places,
    middleware: [validate(input)],
    handler,
  });
  const routes = [];

  if (actions.list) {
    const query = z.strictObject({
      page: z.coerce.number().int().positive().max(100_000).optional(),
      pageSize: z.coerce.number().int().positive().max(100).optional(),
      search: z.string().max(100).optional(),
      ...(schemas.sort ? { sort: z.enum(schemas.sort).optional() } : {}),
      ...schemas.filters,
    });
    routes.push(
      route('get', path, 'read', { query }, async (req, res) => {
        const filter = scoped ? await req.scope.filter(scope.fields) : {};
        answerList(req, res, await actions.list(req.actor, req.valid.query, filter));
      }),
    );
  }
  if (actions.get) {
    routes.push(
      route('get', `${path}/:id`, 'read', { params: idParams }, async (req, res) => {
        const record = await actions.get(req.actor, req.valid.params.id);
        await check(req, record);
        answer(req, res, record);
      }),
    );
  }
  if (actions.create) {
    routes.push(
      route('post', path, 'write', { body: schemas.create }, async (req, res) => {
        if (!(scoped && scope.isPlace)) await check(req, req.valid.body);
        answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
      }),
    );
  }
  if (actions.update) {
    // strict: a field the schema does not name refuses the whole edit.
    const body = schemas.update.partial().extend({ version }).strict();
    routes.push(
      route('patch', `${path}/:id`, 'write', { params: idParams, body }, async (req, res) => {
        req.valid.body = onlySent(req.valid.body, req.body);
        const record = await current(req);
        // Both places count: nobody moves a record into a place that is not theirs.
        if (record) await check(req, { ...record, ...req.valid.body });
        answer(req, res, await actions.update(req.actor, req.valid.params.id, req.valid.body, req.id));
      }),
    );
  }
  if (actions.remove) {
    const body = z.strictObject({ version });
    routes.push(
      route('delete', `${path}/:id`, 'write', { params: idParams, body }, async (req, res) => {
        await current(req);
        await actions.remove(req.actor, req.valid.params.id, req.valid.body, req.id);
        answer(req, res, {});
      }),
    );
  }
  return routes;
}
