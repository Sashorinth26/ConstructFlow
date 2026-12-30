// What other code may ask about projects and sites (05_API_CONTRACT.md, section 5).
// Owner: M3. Read only, except the two "lock" methods, which only mark that it was used.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { projectModel } from '../models/project.model.js';
import { siteModel } from '../models/site.model.js';

const wrongStatus = (message) => new ConflictError('WRONG_STATUS', message);

export class ProjectRecords {
  #projects;
  #sites;

  constructor({ connection }) {
    this.#projects = projectModel(connection);
    this.#sites = siteModel(connection);
  }

  async #read(model, id) {
    const record = isObjectIdOrHexString(id) && (await model.findById(id).lean());
    if (!record) throw new NotFoundError();
    return record;
  }

  // In: project, { allowOnHold } (for an expense that already happened, D62).
  // Out: { projectId, code, name }.
  // Errors: NOT_FOUND, WRONG_STATUS (not ACTIVE, or ON_HOLD without allowOnHold).
  async requireActiveProject(projectId, { allowOnHold = false } = {}) {
    const project = await this.#read(this.#projects, projectId);
    if (!(project.status === 'ACTIVE' || (allowOnHold && project.status === 'ON_HOLD'))) {
      throw wrongStatus('This project is not active.');
    }
    return { projectId: String(project._id), code: project.code, name: project.name };
  }

  // In: site, { allowCorrection, allowOnHold } (section 5 says who may use them).
  // Out: { siteId, projectId, siteName, projectName }.
  // Errors: NOT_FOUND, WRONG_STATUS (site or project not open for this).
  async requireActiveSite(siteId, { allowCorrection = false, allowOnHold = false } = {}) {
    const site = await this.#read(this.#sites, siteId);
    if (!(site.status === 'ACTIVE' || (allowCorrection && site.status === 'UNDER_CORRECTION'))) {
      throw wrongStatus('This site is not active.');
    }
    const project = await this.requireActiveProject(site.projectId, { allowOnHold });
    return { siteId: String(site._id), projectId: project.projectId, siteName: site.name, projectName: project.name };
  }

  // In: project. Out: { projectId, code, name }, for giving it to a user (D94).
  // Errors: NOT_FOUND, WRONG_STATUS (completed).
  async requireAssignableProject(projectId) {
    const project = await this.#read(this.#projects, projectId);
    if (project.status === 'COMPLETED') throw wrongStatus('This project is completed.');
    return { projectId: String(project._id), code: project.code, name: project.name };
  }

  // In: project. Out: { projectId, code, name, status }. Read only. Errors: NOT_FOUND.
  async get(projectId, session) {
    const project =
      isObjectIdOrHexString(projectId) && (await this.#projects.findById(projectId).session(session ?? null).lean());
    if (!project) throw new NotFoundError();
    return { projectId: String(project._id), code: project.code, name: project.name, status: project.status };
  }

  // Call inside a transaction that adds to the plans or money of a project: it conflicts
  // with a completion at the same moment. Errors: NOT_FOUND, WRONG_STATUS (completed).
  async lockOpenProject(projectId, session) {
    if (!session?.inTransaction()) throw new Error('lockOpenProject needs the session of an open transaction.');
    const result = await this.#projects.updateOne(
      { _id: projectId, status: { $ne: 'COMPLETED' } },
      { $inc: { financeActivity: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) {
      await this.#read(this.#projects, projectId);
      throw wrongStatus('This project is completed.');
    }
  }

  // In: site. Out: { siteId, projectId, siteCode, siteName, status, projectCode,
  // projectName, phases: [{ phaseId, name }] }. Read only. Errors: NOT_FOUND.
  async getSite(siteId, session) {
    const site = isObjectIdOrHexString(siteId) && (await this.#sites.findById(siteId).session(session ?? null).lean());
    if (!site) throw new NotFoundError();
    const project = await this.#projects.findById(site.projectId).session(session ?? null).lean();
    return {
      siteId: String(site._id),
      projectId: String(site.projectId),
      siteCode: site.code,
      siteName: site.name,
      status: site.status,
      projectCode: project.code,
      projectName: project.name,
      phases: site.phases.map((phase) => ({ phaseId: String(phase._id), name: phase.name })),
    };
  }

  // Call inside a transaction that adds or submits work for a site: it conflicts with a
  // closing of the site and a change of the project at the same moment (F059). Out: as
  // getSite. allowPlanned: a plan may be made for a planned project (D119). allowOnHold:
  // only for a dispatch that corrects a reversed one (D62).
  // Errors: NOT_FOUND, WRONG_STATUS (site not active, or project not open for new work).
  async lockActiveSite(siteId, session, { allowPlanned = false, allowOnHold = false } = {}) {
    if (!session?.inTransaction()) throw new Error('lockActiveSite needs the session of an open transaction.');
    const site = await this.getSite(siteId, session);
    const result = await this.#projects.updateOne(
      { _id: site.projectId, status: { $in: ['ACTIVE', ...(allowPlanned ? ['PLANNED'] : []), ...(allowOnHold ? ['ON_HOLD'] : [])] } },
      { $inc: { activityVersion: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw wrongStatus('This project is not active.');
    if (site.status !== 'ACTIVE') throw wrongStatus('This site is not active.');
    return site;
  }

  // For finishing and correcting what is on the way to a site: confirming a delivery,
  // deciding about missing goods, and reversing them. The project may be on hold; the site
  // may be open for correction (D59). It conflicts with closing the site at the same moment.
  // Errors: NOT_FOUND, WRONG_STATUS (site closed, or project completed).
  async lockOpenSite(siteId, session) {
    if (!session?.inTransaction()) throw new Error('lockOpenSite needs the session of an open transaction.');
    const site = await this.getSite(siteId, session);
    const result = await this.#projects.updateOne(
      { _id: site.projectId, status: { $in: ['ACTIVE', 'ON_HOLD'] } },
      { $inc: { activityVersion: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw wrongStatus('This project is not open.');
    if (!['ACTIVE', 'UNDER_CORRECTION'].includes(site.status)) throw wrongStatus('This site is closed.');
    return site;
  }

  // In: site. Out: { siteId, projectId, name }, for giving it to a user (D94).
  // Errors: NOT_FOUND, WRONG_STATUS (closed).
  async requireAssignableSite(siteId) {
    const site = await this.#read(this.#sites, siteId);
    if (site.status === 'CLOSED') throw wrongStatus('This site is closed.');
    return { siteId: String(site._id), projectId: String(site.projectId), name: site.name };
  }

  // For ScopeService (F039): the sites of these projects.
  async sitesOfProjects(projectIds) {
    const sites = await this.#sites.find({ projectId: { $in: projectIds } }).select('_id').lean();
    return sites.map((site) => String(site._id));
  }

  // For ScopeService (D92): the projects of these sites.
  async projectsOfSites(siteIds) {
    const sites = await this.#sites.find({ _id: { $in: siteIds } }).select('projectId').lean();
    return [...new Set(sites.map((site) => String(site.projectId)))];
  }
}
