// Reads each request and calls one action. Owner: M3.
import { answer, answerList } from '../../../common/http/answer.js';
import { onlySent } from '../../../common/http/onlySent.js';

export function projectController(actions) {
  const id = (req) => req.valid.params.id;
  return {
    async list(req, res) {
      answerList(req, res, await actions.list(req.actor, req.valid.query));
    },
    async get(req, res) {
      answer(req, res, await actions.get(req.actor, id(req)));
    },
    async create(req, res) {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    },
    async update(req, res) {
      const input = onlySent(req.valid.body, req.body);
      answer(req, res, await actions.update(req.actor, id(req), input, req.id));
    },
    async changeStatus(req, res) {
      answer(req, res, await actions.changeStatus(req.actor, id(req), req.valid.body, req.id));
    },
    async listSites(req, res) {
      answer(req, res, await actions.listSites(req.actor, id(req)));
    },
    async addSite(req, res) {
      answer(req, res, await actions.addSite(req.actor, id(req), req.valid.body, req.id), 201);
    },
    async updateSite(req, res) {
      const input = onlySent(req.valid.body, req.body);
      answer(req, res, await actions.updateSite(req.actor, id(req), input, req.id));
    },
    async closeSite(req, res) {
      answer(req, res, await actions.closeSite(req.actor, id(req), req.valid.body.reason, req.id));
    },
    async openForCorrection(req, res) {
      answer(req, res, await actions.openSiteForCorrection(req.actor, id(req), req.valid.body.reason, req.id));
    },
  };
}
