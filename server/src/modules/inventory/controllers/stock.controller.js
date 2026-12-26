// Reads each request and calls one action. Owner: M2.
import { answer, answerList } from '../../../common/http/answer.js';

export function stockController(actions) {
  return {
    async list(req, res) {
      answerList(req, res, await actions.list(req.actor, req.valid.query));
    },
    async get(req, res) {
      answer(req, res, await actions.get(req.actor, req.valid.params.id));
    },
    async movements(req, res) {
      answerList(req, res, await actions.movements(req.actor, req.valid.query));
    },
    async levels(req, res) {
      answer(req, res, await actions.setLevels(req.actor, req.valid.body, req.id));
    },
    async opening(req, res) {
      answer(req, res, await actions.postOpening(req.actor, req.valid.body, req.id, req.repeat), 201);
    },
    async reverseOpening(req, res) {
      const { id } = req.valid.params;
      answer(req, res, await actions.reverseOpening(req.actor, id, req.valid.body.reason, req.id, req.repeat));
    },
  };
}
