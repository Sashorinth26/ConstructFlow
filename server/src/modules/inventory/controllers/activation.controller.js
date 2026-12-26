// Deactivate and activate, for materials and warehouses. Owner: M2.
import { answer } from '../../../common/http/answer.js';

// check: what must be true for this request, for example the user's places.
export function activationController(actions, check = async () => {}) {
  return {
    async deactivate(req, res) {
      await check(req);
      answer(req, res, await actions.deactivate(req.actor, req.valid.params.id, req.valid.body.reason, req.id));
    },
    async activate(req, res) {
      await check(req);
      answer(req, res, await actions.activate(req.actor, req.valid.params.id, req.id));
    },
  };
}
