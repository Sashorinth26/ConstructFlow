// The login addresses (05_API_CONTRACT.md). Owner: M1.
import { z } from 'zod';

import { answer } from '../http/answer.js';
import { validate } from '../http/validate.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from '../security/cookies.js';
import { LOGGED_IN, noPlace, PUBLIC } from './access.js';
import { emailField } from './emailField.js';
import { csrfTokenFor } from './SessionService.js';

// Login rules are not checked here: the answer must not say what a password looks like.
const password = z.string().min(1).max(128);
const loginBody = z.strictObject({ email: emailField, password });
const changeBody = z.strictObject({ currentPassword: password, newPassword: z.string().max(1000) });
const idParams = z.strictObject({ id: z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.') });

const device = (req) => req.get('user-agent');

export function authRoutes({ authActions, userActions }) {
  const places = noPlace('A login and its sessions belong to no project, site or warehouse.');

  return [
    {
      places,
      method: 'post',
      path: '/auth/login',
      access: PUBLIC,
      middleware: [validate({ body: loginBody })],
      async handler(req, res) {
        const result = await authActions.login(req.valid.body, {
          address: req.ip,
          device: device(req),
          oldToken: readSessionToken(req),
          requestId: req.id,
        });
        setSessionCookie(res, result.token);
        answer(req, res, { user: result.user, csrfToken: result.csrfToken });
      },
    },
    {
      places,
      method: 'post',
      path: '/auth/logout',
      access: LOGGED_IN,
      beforePasswordChange: true,
      async handler(req, res) {
        await authActions.logout(req.actor, req.auth.token, req.id);
        clearSessionCookie(res);
        answer(req, res, {});
      },
    },
    {
      places,
      method: 'get',
      path: '/auth/me',
      access: LOGGED_IN,
      beforePasswordChange: true,
      async handler(req, res) {
        const user = await userActions.get(req.actor.id);
        answer(req, res, { user, csrfToken: csrfTokenFor(req.auth.token) });
      },
    },
    {
      places,
      method: 'post',
      path: '/auth/change-password',
      access: LOGGED_IN,
      beforePasswordChange: true,
      middleware: [validate({ body: changeBody })],
      async handler(req, res) {
        const result = await authActions.changePassword(req.actor, req.valid.body, {
          device: device(req),
          requestId: req.id,
        });
        setSessionCookie(res, result.token);
        answer(req, res, { csrfToken: result.csrfToken });
      },
    },
    {
      places,
      method: 'get',
      path: '/auth/sessions',
      access: LOGGED_IN,
      async handler(req, res) {
        answer(req, res, await authActions.listSessions(req.actor, req.auth.session._id));
      },
    },
    {
      places,
      method: 'delete',
      path: '/auth/sessions/:id',
      access: LOGGED_IN,
      middleware: [validate({ params: idParams })],
      async handler(req, res) {
        await authActions.endSession(req.actor, req.valid.params.id, req.id);
        answer(req, res, {});
      },
    },
  ];
}
