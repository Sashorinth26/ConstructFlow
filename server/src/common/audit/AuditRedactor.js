// Removes amounts from audit entries the reader may not see (D113). Owner: M1.
// Only the answer is changed; the saved entry stays as it is.
//
// A rule for each kind of record that holds amounts:
//   { recordType, permission,
//     keep: ['status'],          the fields of "changes" and "submittedContent" that stay
//     kinds: ['project'],        the kinds of place its records belong to
//     places: async (entry) => ({ project }) or null when it cannot be told }
// Everything not in "keep" is removed, so a new field of a record is hidden until named.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';

import { NotFoundError } from '../errors/errors.js';

export class AuditRedactor {
  #scope;
  #rules;
  #permissions;

  constructor({ scope, rules, permissions = PERMISSIONS }) {
    this.#scope = scope;
    this.#rules = new Map(rules.map((rule) => [rule.recordType, rule]));
    this.#permissions = permissions;
  }

  // The scope rules of ScopeService, with only the roles that give the permission. With no
  // such role, ScopeService refuses by itself.
  async #maySee(user, rule, entry) {
    const actingRoles = user.roles.filter((role) => this.#permissions[rule.permission].includes(role));
    const reader = { ...user, actingRoles };
    const places = await rule.places(entry);
    if (!places) {
      // The place is unknown: only somebody who sees every place.
      const every = await this.#scope.filter(reader, Object.fromEntries(rule.kinds.map((kind) => [kind, kind])));
      return Object.keys(every).length === 0;
    }
    try {
      await this.#scope.require(reader, places);
      return true;
    } catch (error) {
      if (error instanceof NotFoundError) return false;
      throw error;
    }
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
    return hidden ? { ...answer, amountsHidden: true } : answer;
  }

  // user: the logged-in user. entries: plain audit entries.
  forReader(user, entries) {
    return Promise.all(entries.map((entry) => this.#read(user, entry)));
  }
}
