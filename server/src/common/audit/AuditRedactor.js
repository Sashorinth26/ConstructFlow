// Removes amounts from audit entries the reader may not see (D113). Owner: M1.
// Only the answer is changed; the saved entry stays as it is.
//
// A rule for each kind of record that holds amounts:
//   { recordType, permission,
//     keep: ['status'],          the fields of "changes" and "submittedContent" that stay
//     kinds: ['project'],        the kinds of place its records belong to
//     places: async (entry) => ({ project }) or null when it cannot be told,
//     or: a second permission that also lets the reader see it, for the places above,
//     hideReason: true when a typed reason of a successful action may quote an amount.
//     The reader then gets reasonHidden: true in its place }
// Everything not in "keep" is removed, so a new field of a record is hidden until named.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';

export class AuditRedactor {
  #scope;
  #rules;
  #permissions;

  constructor({ scope, rules, permissions = PERMISSIONS }) {
    this.#scope = scope;
    this.#rules = new Map(rules.map((rule) => [rule.recordType, rule]));
    this.#permissions = permissions;
  }

  // The same check as every other figure: ScopeService.allows.
  async #maySee(user, rule, entry) {
    const places = await rule.places(entry);
    if (places) {
      return (
        (await this.#scope.allows(user, rule.permission, places, this.#permissions)) ||
        (rule.or !== undefined && this.#scope.allows(user, rule.or, places, this.#permissions))
      );
    }
    // The place is unknown: only somebody who sees every place.
    const reader = this.#scope.holding(user, rule.permission, this.#permissions);
    const every = await this.#scope.filter(reader, Object.fromEntries(rule.kinds.map((kind) => [kind, kind])));
    return Object.keys(every).length === 0;
  }

  async #read(user, entry) {
    const rule = this.#rules.get(entry.recordType);
    if (!rule || (!entry.changes && !entry.submittedContent) || (await this.#maySee(user, rule, entry))) {
      return entry;
    }
    let hidden = false;
    const kept = (values) => {
      if (!values) return values;
      const all = Object.entries(values);
      const stay = all.filter(([name]) => rule.keep.includes(name));
      hidden ||= stay.length < all.length;
      return Object.fromEntries(stay);
    };
    const { changes, submittedContent, ...rest } = entry;
    const answer = {
      ...rest,
      changes: changes && { before: kept(changes.before), after: kept(changes.after) },
      submittedContent: kept(submittedContent),
    };
    if (rule.hideReason && entry.result === 'SUCCESS' && answer.reason) {
      delete answer.reason;
      answer.reasonHidden = true;
      hidden = true;
    }
    return hidden ? { ...answer, amountsHidden: true } : answer;
  }

  // user: the logged-in user. entries: plain audit entries.
  forReader(user, entries) {
    return Promise.all(entries.map((entry) => this.#read(user, entry)));
  }
}
