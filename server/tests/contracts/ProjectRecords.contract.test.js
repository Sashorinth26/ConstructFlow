// Contract of ProjectRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { ProjectRecords } from '../../src/modules/site/index.js';
import { FakeProjectRecords } from '../fakes/site/FakeProjectRecords.js';
import { contractDatabase } from './database.js';
import { asFake } from './harness.js';

const [P1, S1, P9, S9] = ['1', '2', '3', '4'].map((digit) => digit.repeat(24));
const database = contractDatabase();

const implementations = [
  ['fake', async (records) => asFake(new FakeProjectRecords(records)).service],
  [
    'real',
    async ({ projects, sites }) => {
      await database.save('projects', 'projectId', projects);
      await database.save('sites', 'siteId', sites);
      return new ProjectRecords({ connection: database.connection });
    },
  ],
];

describe.each(implementations)('ProjectRecords (%s)', (_name, make) => {
  const given = (project = 'ACTIVE', site = 'ACTIVE') =>
    make({
      projects: [{ projectId: P1, code: 'PRJ-1', name: 'Harbour', status: project }],
      sites: [{ siteId: S1, projectId: P1, code: 'SITE-01', name: 'Main tower', status: site }],
    });

  it('requireActiveProject and requireActiveSite give the names', async () => {
    const service = await given();
    expect(await service.requireActiveProject(P1)).toEqual({ projectId: P1, code: 'PRJ-1', name: 'Harbour' });
    expect(await service.requireActiveSite(S1)).toMatchObject({
      siteId: S1, siteName: 'Main tower', projectName: 'Harbour',
    });
    await expect(service.requireActiveSite(S9)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.requireActiveProject(P9)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    ['ON_HOLD', 'ACTIVE', {}, false],
    ['ON_HOLD', 'ACTIVE', { allowOnHold: true }, true],
    ['COMPLETED', 'ACTIVE', { allowOnHold: true }, false],
    ['ACTIVE', 'CLOSED', { allowCorrection: true }, false],
    ['ACTIVE', 'UNDER_CORRECTION', {}, false],
    ['ACTIVE', 'UNDER_CORRECTION', { allowCorrection: true }, true],
  ])('project %s, site %s, options %j: allowed %s', async (project, site, options, allowed) => {
    const asked = (await given(project, site)).requireActiveSite(S1, options);
    if (allowed) await expect(asked).resolves.toMatchObject({ siteId: S1 });
    else await expect(asked).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });
});
