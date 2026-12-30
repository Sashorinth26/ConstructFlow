// Projects, sites and phases (M3.1). Owner: M3.
//
// Every change of a site first raises "activityVersion" of its project, in the same
// transaction. So the database lets only one of two such changes through at a time: for
// example, a project cannot be completed while a site is being added to it.
import { PROJECT_CHANGES } from '@constructflow/shared/src/site/statuses.js';
import mongoose from 'mongoose';

import { statusChange } from '../../../common/auth/statusChange.js';
import { SAME_NAME } from '../../../common/database/uniqueName.js';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { projectModel } from '../models/project.model.js';
import { siteModel } from '../models/site.model.js';
import { siteBalanceModel } from '../models/siteBalance.model.js';
import { siteRequestModel } from '../models/siteRequest.model.js';
import { onTheWay } from '../records/RequestRecords.js';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const asDay = (date) => (date ? date.toISOString().slice(0, 10) : null);
const siteCode = (number) => `SITE-${String(number).padStart(2, '0')}`;
// Which action leads to each project status.
const PROJECT_ACTION = { ACTIVE: 'activate', ON_HOLD: 'hold', COMPLETED: 'complete' };
// Refusals that are a repeated click, or already logged where they are made.
const NOT_LOGGED = ['WRONG_STATUS', 'OLD_VERSION', 'NOT_ALLOWED', 'SAME_PERSON', 'NOT_FOUND'];

const projectView = (project) => ({
  id: String(project._id),
  code: project.code,
  name: project.name,
  clientName: project.clientName,
  location: project.location,
  startDate: asDay(project.startDate),
  endDate: asDay(project.endDate),
  status: project.status,
  version: project.version,
});

const siteView = (site) => ({
  id: String(site._id),
  projectId: String(site.projectId),
  code: site.code,
  name: site.name,
  address: site.address,
  status: site.status,
  phases: site.phases.map((phase) => ({
    id: String(phase._id),
    name: phase.name,
    status: phase.status,
    progress: phase.progress,
  })),
  version: site.version,
});

const fieldError = (field, message) => new ValidationError(message, [{ field, message }]);

function checkDates({ startDate, endDate }) {
  if (endDate && new Date(endDate) < new Date(startDate)) {
    throw fieldError('endDate', 'The end date cannot be before the start date.');
  }
}

// Planned is 0 percent and completed is 100 (D93). Names differ within a site, and a phase
// that exists is never left out.
function checkPhases(phases, existing) {
  const names = phases.map((phase) => phase.name.toLocaleLowerCase('en'));
  if (new Set(names).size !== names.length) throw fieldError('phases', 'Two phases of a site cannot have the same name.');
  const known = existing.map((phase) => String(phase._id));
  const sent = phases.filter((phase) => phase.id).map((phase) => phase.id);
  if (sent.some((id) => !known.includes(id)) || new Set(sent).size !== sent.length) {
    throw fieldError('phases', 'One of the phases does not belong to this site.');
  }
  if (known.some((id) => !sent.includes(id))) throw fieldError('phases', 'A phase cannot be removed.');
  const fixed = { PLANNED: 0, COMPLETED: 100 };
  return phases.map(({ id, name, status, progress }) => ({
    ...(id ? { _id: id } : {}),
    name,
    status,
    progress: fixed[status] ?? progress,
  }));
}

export class ProjectActions {
  #projects;
  #sites;
  #requests;
  #balances;
  #transactions;
  #audit;
  #numbers;
  #history;
  #scope;
  #projectStatus;
  #siteStatus;

  constructor({ connection, transactions, audit, numbers, history, scope }) {
    this.#projects = projectModel(connection);
    this.#sites = siteModel(connection);
    this.#requests = siteRequestModel(connection);
    this.#balances = siteBalanceModel(connection);
    this.#transactions = transactions;
    this.#audit = audit;
    this.#numbers = numbers;
    this.#history = history;
    this.#scope = scope;

    // Built at the start: a missing permission or place rule stops the server (T-S06).
    const change = (from, to) => ({ permission: 'site.project.manage', from, to, reason: true });
    this.#projectStatus = statusChange(
      { audit, scope },
      {
        recordType: 'project',
        scope: { places: ['project'], of: (project) => ({ project: project._id }) },
        actions: {
          activate: change(['PLANNED', 'ON_HOLD', 'COMPLETED'], 'ACTIVE'),
          hold: change(['ACTIVE'], 'ON_HOLD'),
          complete: change(['ACTIVE'], 'COMPLETED'),
        },
      },
    );
    this.#siteStatus = statusChange(
      { audit, scope },
      {
        recordType: 'site',
        scope: { places: ['project', 'site'], of: (site) => ({ project: site.projectId, site: site._id }) },
        actions: {
          close: change(['ACTIVE', 'UNDER_CORRECTION'], 'CLOSED'),
          openForCorrection: change(['CLOSED'], 'UNDER_CORRECTION'),
        },
      },
    );
  }

  async prepare() {
    await Promise.all([this.#projects.init(), this.#sites.init()]);
  }

  // For the start: names that the unique indexes would refuse. Read only.
  async duplicateNames() {
    const find = async (model, group, what) => {
      const groups = await model
        .aggregate([
          { $sort: { code: 1 } },
          { $group: { _id: group, name: { $first: '$name' }, codes: { $push: '$code' } } },
          { $match: { 'codes.1': { $exists: true } } },
        ])
        .collation(SAME_NAME);
      return groups.map(({ name, codes }) => `${what} with the same name: "${name.trim()}" (${codes.join(', ')})`);
    };
    const name = { $trim: { input: '$name' } };
    return [
      ...(await find(this.#projects, name, 'projects')),
      ...(await find(this.#sites, { projectId: '$projectId', name }, 'sites of one project')),
    ];
  }

  // The sites of one project that this user may see (D92).
  async #visibleSites(actor, projectId) {
    const places = await this.#scope.filter(actor, { project: 'projectId', site: '_id' });
    const sites = await this.#sites.find({ $and: [places, { projectId }] }).sort('code').lean();
    return sites.map(siteView);
  }

  async list(actor, { page = 1, pageSize = 25, search, status, sort = 'name' }) {
    const wanted = [await this.#scope.filter(actor, { project: '_id' })];
    if (status) wanted.push({ status });
    if (search) {
      const pattern = new RegExp(escape(search), 'i');
      wanted.push({ $or: [{ name: pattern }, { code: pattern }, { clientName: pattern }] });
    }
    const filter = { $and: wanted };
    const [projects, total] = await Promise.all([
      this.#projects.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#projects.countDocuments(filter),
    ]);
    const places = await this.#scope.filter(actor, { project: 'projectId', site: '_id' });
    const sites = await this.#sites
      .find({ $and: [places, { projectId: { $in: projects.map((project) => project._id) } }] })
      .sort('code')
      .lean();
    const items = projects.map((project) => ({
      ...projectView(project),
      sites: sites
        .filter((site) => String(site.projectId) === String(project._id))
        .map((site) => ({ id: String(site._id), code: site.code, name: site.name, status: site.status })),
    }));
    return { items, total, page, pageSize };
  }

  async #readProject(id, session) {
    const project = await this.#projects.findById(id).session(session ?? null).lean();
    if (!project) throw new NotFoundError();
    return project;
  }

  // The project, the sites the user may see, and the history of both, newest first.
  async get(actor, id) {
    await this.#scope.requireProject(actor, id);
    const project = await this.#readProject(id);
    const sites = await this.#visibleSites(actor, project._id);
    const histories = await Promise.all([
      this.#history.of('project', project._id),
      ...sites.map(async (site) =>
        (await this.#history.of('site', site.id)).map((entry) => ({ ...entry, on: `${site.code} ${site.name}` })),
      ),
    ]);
    const history = histories.flat().sort((a, b) => b.time - a.time);
    return { ...projectView(project), sites, history };
  }

  async listSites(actor, projectId) {
    await this.#scope.requireProject(actor, projectId);
    await this.#readProject(projectId);
    return this.#visibleSites(actor, new mongoose.Types.ObjectId(projectId));
  }

  // What the database refused, in words. Only a refused NAME is reported at a name field.
  async #explain(error, names) {
    if (error.code !== 11000) return error;
    if (!error.keyPattern?.name) {
      return new ConflictError('DUPLICATE_NUMBER', 'This code is already used. Try again.');
    }
    const onSite = Boolean(error.keyPattern.projectId);
    const { model, what, name, field, filter } = onSite
      ? {
          model: this.#sites,
          what: 'site of this project',
          name: names.site,
          field: names.siteField,
          filter: { projectId: names.projectId },
        }
      : { model: this.#projects, what: 'project', name: names.project, field: 'name', filter: {} };
    const other = await model.findOne({ ...filter, name: name.trim() }).collation(SAME_NAME).lean();
    return fieldError(field, `Another ${what} already has this name${other ? ` (${other.code})` : ''}.`);
  }

  // One transaction. A refusal is logged, except a repeated click.
  async #change(action, actor, record, requestId, names, work) {
    try {
      return await this.#transactions.run(work);
    } catch (caught) {
      const error = await this.#explain(caught, names);
      if (error instanceof AppError && !NOT_LOGGED.includes(error.code)) {
        await this.#audit.writeRefused({
          userId: actor.id,
          action,
          recordType: record.type,
          recordId: record.id,
          reason: error.message,
          requestId,
        });
      }
      throw error;
    }
  }

  async #record(action, actor, recordType, before, after, view, requestId, session) {
    await this.#audit.write(
      {
        userId: actor.id,
        action: `${recordType}.${action}`,
        recordType,
        recordId: after._id,
        requestId,
        changes: { before: before && view(before), after: view(after) },
      },
      session,
    );
  }

  // Raises the project's activity number: see the top of this file. Gives back the project.
  async #touch(projectId, session, more = {}) {
    const project = await this.#projects
      .findOneAndUpdate({ _id: projectId }, { $inc: { activityVersion: 1, ...more } }, { returnDocument: 'after', session })
      .lean();
    if (!project) throw new NotFoundError();
    return project;
  }

  #requireNotCompleted(project) {
    if (project.status === 'COMPLETED') {
      throw new ConflictError('WRONG_STATUS', 'This project is completed. Set it to active again first.');
    }
  }

  // A project is created together with its first site, both or neither.
  async create(actor, { site, endDate, ...input }, requestId) {
    checkDates({ ...input, endDate });
    // Taken before the transaction (design/04). A refused create leaves a gap.
    const code = await this.#numbers.nextCode('project');
    const id = new mongoose.Types.ObjectId();
    const names = { project: input.name, site: site.name, siteField: 'site.name', projectId: id };
    return this.#change('project.create', actor, { type: 'project', id }, requestId, names, async (session) => {
      const [project] = await this.#projects.create(
        [{ ...input, _id: id, code, endDate: endDate ?? undefined, siteCounter: 1, createdBy: actor.id }],
        { session },
      );
      const [first] = await this.#sites.create(
        [{ ...site, projectId: id, code: siteCode(1), createdBy: actor.id }],
        { session },
      );
      await this.#record('create', actor, 'project', null, project, projectView, requestId, session);
      await this.#record('create', actor, 'site', null, first, siteView, requestId, session);
      return projectView(project);
    });
  }

  // Saves only if the version is still the one that was read.
  async #save(model, before, update, actor, session, what) {
    const after = await model
      .findOneAndUpdate(
        { _id: before._id, version: before.version },
        { ...update, $set: { ...update.$set, updatedBy: actor.id }, $inc: { version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!after) throw new ConflictError('OLD_VERSION', `Somebody else changed this ${what}. Load it again.`);
    return after;
  }

  #requireVersion(record, version, what) {
    if (record.version !== version) {
      throw new ConflictError('OLD_VERSION', `Somebody else changed this ${what}. Load it again.`);
    }
  }

  // input: the changed fields and the version that was read.
  async update(actor, id, { version, ...changes }, requestId) {
    await this.#scope.requireProject(actor, id);
    const names = { project: changes.name };
    return this.#change('project.update', actor, { type: 'project', id }, requestId, names, async (session) => {
      const before = await this.#readProject(id, session);
      this.#requireNotCompleted(before);
      this.#requireVersion(before, version, 'project');
      checkDates({ ...before, ...changes });
      const { endDate, ...set } = changes;
      const update = endDate === null ? { $set: set, $unset: { endDate: 1 } } : { $set: changes };
      const after = await this.#save(this.#projects, before, update, actor, session, 'project');
      await this.#record('update', actor, 'project', before, after, projectView, requestId, session);
      return projectView(after);
    });
  }

  async changeStatus(actor, id, { status, reason }, requestId) {
    await this.#scope.requireProject(actor, id);
    const action = PROJECT_ACTION[status];
    return this.#change('project.changeStatus', actor, { type: 'project', id }, requestId, {}, async (session) => {
      const before = await this.#readProject(id, session);
      if (!action || !PROJECT_CHANGES[before.status].includes(status)) {
        throw new ConflictError('WRONG_STATUS', 'The project cannot change to this status from the one it has.');
      }
      await this.#projectStatus.apply({
        action,
        actor,
        record: before,
        reason,
        requestId,
        session,
        save: async (set) => {
          await this.#touch(before._id, session);
          if (status === 'COMPLETED') await this.#requireAllClosed(before._id, session);
          await this.#projects.updateOne({ _id: before._id }, set, { session });
        },
      });
      return projectView(await this.#readProject(id, session));
    });
  }

  // A project is completed only when all its sites are closed (D58).
  async #requireAllClosed(projectId, session) {
    const open = await this.#sites
      .find({ projectId, status: { $ne: 'CLOSED' } })
      .sort('code')
      .session(session)
      .lean();
    if (open.length > 0) {
      const names = open.map((site) => `${site.code} ${site.name}`).join(', ');
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `Close these sites first: ${names}.`);
    }
  }

  async addSite(actor, projectId, input, requestId) {
    await this.#scope.requireProject(actor, projectId);
    const id = new mongoose.Types.ObjectId();
    const names = { site: input.name, siteField: 'name', projectId };
    return this.#change('site.create', actor, { type: 'site', id }, requestId, names, async (session) => {
      // The code is counted inside the transaction: two adds never get the same one.
      const project = await this.#touch(projectId, session, { siteCounter: 1 });
      this.#requireNotCompleted(project);
      const [site] = await this.#sites.create(
        [{ ...input, _id: id, projectId, code: siteCode(project.siteCounter), createdBy: actor.id }],
        { session },
      );
      await this.#record('create', actor, 'site', null, site, siteView, requestId, session);
      return siteView(site);
    });
  }

  // A site outside the user's places is "not found".
  async #readSite(actor, id, session) {
    const site = await this.#sites.findById(id).session(session ?? null).lean();
    if (!site) throw new NotFoundError();
    await this.#scope.require(actor, { project: site.projectId, site: site._id });
    return site;
  }

  async updateSite(actor, id, { version, phases, ...changes }, requestId) {
    const found = await this.#readSite(actor, id);
    const names = { site: changes.name, siteField: 'name', projectId: found.projectId };
    return this.#change('site.update', actor, { type: 'site', id }, requestId, names, async (session) => {
      const project = await this.#touch(found.projectId, session);
      this.#requireNotCompleted(project);
      const before = await this.#readSite(actor, id, session);
      if (before.status !== 'ACTIVE') {
        throw new ConflictError('WRONG_STATUS', 'A closed site, also under correction, cannot be edited.');
      }
      this.#requireVersion(before, version, 'site');
      const set = { ...changes, ...(phases ? { phases: checkPhases(phases, before.phases) } : {}) };
      const after = await this.#save(this.#sites, before, { $set: set }, actor, session, 'site');
      await this.#record('update', actor, 'site', before, after, siteView, requestId, session);
      return siteView(after);
    });
  }

  async #changeSite(action, actor, id, reason, requestId) {
    const found = await this.#readSite(actor, id);
    return this.#change(`site.${action}`, actor, { type: 'site', id }, requestId, {}, async (session) => {
      const project = await this.#touch(found.projectId, session);
      // D59: a completed project is set back to active before a site is opened.
      if (action === 'openForCorrection') this.#requireNotCompleted(project);
      const site = await this.#readSite(actor, id, session);
      // A submit or a new request at the same moment conflicts with the #touch above.
      if (action === 'close') {
        await this.#requireNoOpenRequests(site._id, session);
        await this.#requireNothingOnTheWay(site._id, session);
      }
      if (action === 'close') await this.#requireNoMaterial(site._id, session);
      // NOT CHECKED YET (D97, F062): returns on the way. Built with site returns.
      await this.#siteStatus.apply({
        action,
        actor,
        record: site,
        reason,
        requestId,
        session,
        save: (set) => this.#sites.updateOne({ _id: site._id }, set, { session }),
      });
      return siteView(await this.#sites.findById(id).session(session).lean());
    });
  }

  // Nothing may be on its way to the site (D58, F060). A closed request can still have
  // goods on the way: they were sent before it was closed.
  async #requireNothingOnTheWay(siteId, session) {
    const requests = await this.#requests.find({ siteId }).sort('number').session(session).lean();
    const numbers = requests.filter((request) => request.lines.some((line) => onTheWay(line) > 0)).map((request) => request.number);
    if (numbers.length > 0) {
      const message = `A delivery is still on the way, or missing without a decision, for these requests: ${numbers.join(', ')}.`;
      throw new ConflictError('HAS_DEPENDENT_RECORDS', message);
    }
  }

  // A site that holds material stays open (D58, F058).
  async #requireNoMaterial(siteId, session) {
    const held = await this.#balances.find({ siteId, onHandQuantity: { $gt: 0 } }).sort({ _id: 1 }).session(session).lean();
    if (held.length > 0) {
      const names = held.map((balance) => balance.material?.name ?? 'material').join(', ');
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `The site still holds material: ${names}.`);
    }
  }

  // Every request of the site must be finished (D58, F059).
  async #requireNoOpenRequests(siteId, session) {
    const open = await this.#requests
      .find({ siteId, status: { $nin: ['DELIVERED', 'CLOSED', 'CANCELLED'] } })
      .sort('number')
      .session(session)
      .lean();
    if (open.length > 0) {
      const numbers = open.map((request) => request.number).join(', ');
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `Finish, close or cancel these requests first: ${numbers}.`);
    }
  }

  closeSite(actor, id, reason, requestId) {
    return this.#changeSite('close', actor, id, reason, requestId);
  }

  openSiteForCorrection(actor, id, reason, requestId) {
    return this.#changeSite('openForCorrection', actor, id, reason, requestId);
  }
}
