// Fake of ProjectRecords (05_API_CONTRACT.md, section 5). Owner: M3. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find } from '../fake.js';

export class FakeProjectRecords {
  // projects: { projectId, code, name, status }, sites: { siteId, projectId, name, status }
  constructor({ projects, sites } = {}) {
    this.projects = copy(projects);
    this.sites = copy(sites);
  }

  // In: project, { allowOnHold } (for an expense that already happened, D62).
  // Out: { projectId, code, name }. Read only.
  // Errors: NOT_FOUND, WRONG_STATUS (not ACTIVE, or ON_HOLD without allowOnHold).
  async requireActiveProject(projectId, { allowOnHold = false } = {}) {
    const { status, ...project } = find(this.projects, 'projectId', projectId);
    if (!(status === 'ACTIVE' || (allowOnHold && status === 'ON_HOLD'))) {
      throw new ConflictError('WRONG_STATUS', 'This project is not active.');
    }
    return project;
  }

  // In: site, { allowCorrection, allowOnHold } (see section 5 for who may use them).
  // Out: { siteId, projectId, siteName, projectName }.
  // Errors: NOT_FOUND, WRONG_STATUS (site or project not open for this).
  async requireActiveSite(siteId, { allowCorrection = false, allowOnHold = false } = {}) {
    const site = find(this.sites, 'siteId', siteId);
    if (!(site.status === 'ACTIVE' || (allowCorrection && site.status === 'UNDER_CORRECTION'))) {
      throw new ConflictError('WRONG_STATUS', 'This site is not active.');
    }
    const project = await this.requireActiveProject(site.projectId, { allowOnHold });
    return { siteId, projectId: site.projectId, siteName: site.name, projectName: project.name };
  }
}
