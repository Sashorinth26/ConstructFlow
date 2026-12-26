// /projects and /sites (05_API_CONTRACT.md, M3.1). Owner: M3.
import {
  changeStatusSchema,
  projectCreateSchema,
  projectUpdateSchema,
  siteSchema,
  siteUpdateSchema,
} from '@constructflow/shared/src/site/schemas.js';
import { PROJECT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { z } from 'zod';

import { noPlace, permission } from '../../../common/auth/access.js';
import { validate } from '../../../common/http/validate.js';
import { projectController } from '../controllers/project.controller.js';

const params = z.strictObject({ id: z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.') });
const reason = z.strictObject({ reason: z.string().trim().min(1, 'Give a reason.').max(500) });
const listQuery = z.strictObject({
  page: z.coerce.number().int().positive().max(100_000).optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().max(100).optional(),
  sort: z.enum(['name', '-name', 'code', '-code']).optional(),
  status: z.enum(Object.keys(PROJECT_STATUSES)).optional(),
});

export function projectRoutes({ projectActions }) {
  const controller = projectController(projectActions);
  const PROJECT = ['project'];
  // A site belongs to a project and is a place itself: both are checked (D76).
  const SITE = ['project', 'site'];
  const route = (method, path, name, places, handler, input) => ({
    method,
    path,
    access: permission(`site.project.${name}`),
    places,
    middleware: [validate(input)],
    handler: controller[handler],
  });
  const withId = (body) => ({ params, body });

  return [
    route('get', '/projects', 'read', PROJECT, 'list', { query: listQuery }),
    route('get', '/projects/:id', 'read', PROJECT, 'get', { params }),
    route(
      'post',
      '/projects',
      'create',
      noPlace('A new project is in no place yet; only the administrator adds one.'),
      'create',
      { body: projectCreateSchema },
    ),
    route('patch', '/projects/:id', 'manage', PROJECT, 'update', withId(projectUpdateSchema)),
    route('post', '/projects/:id/change-status', 'manage', PROJECT, 'changeStatus', withId(changeStatusSchema)),
    route('get', '/projects/:id/sites', 'read', PROJECT, 'listSites', { params }),
    route('post', '/projects/:id/sites', 'manage', PROJECT, 'addSite', withId(siteSchema)),
    route('patch', '/sites/:id', 'manage', SITE, 'updateSite', withId(siteUpdateSchema)),
    route('post', '/sites/:id/close', 'manage', SITE, 'closeSite', withId(reason)),
    route('post', '/sites/:id/open-for-correction', 'manage', SITE, 'openForCorrection', withId(reason)),
  ];
}
