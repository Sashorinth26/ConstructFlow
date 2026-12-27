// Is this record in a place assigned to this user? (design/03, D76) Owner: M1.
// Each role is checked on its own, with its own places. A record is seen when at least
// one role that gives the permission sees ALL places of the record.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';

import { NotFoundError } from '../errors/errors.js';

export const PLACE_KINDS = Object.freeze(['project', 'site', 'warehouse']);

// The kinds of place each role is limited to. A role not listed here sees every place.
const LIMITED = Object.freeze({
  SK: ['warehouse'],
  WM: ['warehouse'],
  SE: ['site', 'project'], // their sites, and only the projects of those sites (D92)
  PJ: ['project', 'site'], // their projects, and every site of those projects
});

// May this role see only some places of this kind?
export const isLimited = (role, kind) => LIMITED[role]?.includes(kind) ?? false;

const toIds = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean).map(String);

export class ScopeService {
  #sitesOfProjects;
  #projectsOfSites;

  // M3 owns sites and provides both (F039, D92). Without them, a project manager sees no
  // record of a site, and a site engineer no record of a project.
  constructor({ sitesOfProjects = async () => [], projectsOfSites = async () => [] } = {}) {
    this.#sitesOfProjects = sitesOfProjects;
    this.#projectsOfSites = projectsOfSites;
  }

  // The places one role may see. null: every place. [] in a kind: none of that kind.
  // Returns undefined when the role needs places and has none: it sees nothing.
  async #allowed(user, role) {
    const kinds = LIMITED[role];
    if (!kinds) return { project: null, site: null, warehouse: null };
    const assigned = {
      SK: user.warehouseIds,
      WM: user.warehouseIds,
      SE: user.siteIds,
      PJ: user.projectIds,
    }[role];
    if (!assigned?.length) return undefined;

    const allowed = { project: null, site: null, warehouse: null };
    if (role === 'PJ') {
      allowed.project = assigned.map(String);
      allowed.site = (await this.#sitesOfProjects(allowed.project)).map(String);
    } else if (role === 'SE') {
      allowed.site = assigned.map(String);
      allowed.project = (await this.#projectsOfSites(allowed.site)).map(String);
    } else {
      allowed[kinds[0]] = assigned.map(String);
    }
    return allowed;
  }

  // The roles of the route's permission, never all roles of the user.
  #roles(user) {
    if (!user?.actingRoles) throw new Error('ScopeService needs the user of a route with a permission.');
    return user.actingRoles;
  }

  // places: { project, site, warehouse }, each an id or a list of ids.
  // Throws NotFoundError, so that a record outside the scope is not revealed.
  async require(user, places) {
    const wanted = Object.entries(places);
    if (wanted.length === 0 || wanted.some(([kind, v]) => !PLACE_KINDS.includes(kind) || v === undefined)) {
      throw new Error('ScopeService.require needs the places of the record.');
    }
    for (const role of this.#roles(user)) {
      const allowed = await this.#allowed(user, role);
      if (!allowed) continue;
      const sees = wanted.every(([kind, value]) => {
        if (!allowed[kind]) return true;
        const ids = toIds(value);
        return ids.length > 0 && ids.every((id) => allowed[kind].includes(id));
      });
      if (sees) return;
    }
    throw new NotFoundError();
  }

  // The user with only the roles that give this permission; maybe none, and then they
  // see nothing.
  holding(user, permission, permissions = PERMISSIONS) {
    return { ...user, actingRoles: user.roles.filter((role) => permissions[permission].includes(role)) };
  }

  // For a part of an answer that needs a permission of its own, such as a cost (F078):
  // true only when a role that gives THAT permission also has the record in its scope.
  // The route's permission does not count, and neither does a role on another place.
  async allows(user, permission, places, permissions = PERMISSIONS) {
    try {
      await this.require(this.holding(user, permission, permissions), places);
      return true;
    } catch (error) {
      if (error instanceof NotFoundError) return false;
      throw error;
    }
  }

  requireProject(user, id) {
    return this.require(user, { project: id });
  }

  requireSite(user, id) {
    return this.require(user, { site: id });
  }

  requireWarehouse(user, id) {
    return this.require(user, { warehouse: id });
  }

  // The same rule as a database filter, for lists. fields: the field (or fields) of each
  // kind, for example { warehouse: ['fromWarehouseId', 'toWarehouseId'], site: 'siteId' }.
  async filter(user, fields) {
    const branches = [];
    for (const role of this.#roles(user)) {
      const allowed = await this.#allowed(user, role);
      if (!allowed) continue;
      const conditions = Object.entries(fields)
        .filter(([kind]) => allowed[kind])
        .flatMap(([kind, names]) => [names].flat().map((name) => ({ [name]: { $in: allowed[kind] } })));
      if (conditions.length === 0) return {}; // this role sees everything
      branches.push({ $and: conditions });
    }
    return branches.length > 0 ? { $or: branches } : { _id: { $in: [] } };
  }

  // What a route gets as req.scope: it accepts exactly the kinds the route named.
  forRoute(user, kinds) {
    const exactly = (given) => {
      const names = Object.keys(given).sort().join();
      if (names !== [...kinds].sort().join()) {
        throw new Error(`This route names the places "${kinds.join()}", but "${names}" were given.`);
      }
    };
    return Object.freeze({
      require: async (places) => {
        exactly(places);
        await this.require(user, places);
      },
      filter: async (fields) => {
        exactly(fields);
        return this.filter(user, fields);
      },
    });
  }
}
