// Contract of ProjectRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeProjectRecords } from '../fakes/site/FakeProjectRecords.js';
import { asFake } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeProjectRecords(records))]];

describe.each(implementations)('ProjectRecords (%s)', (_name, make) => {
  const given = (project = 'ACTIVE', site = 'ACTIVE') =>
    make({
      projects: [{ projectId: 'p1', code: 'PRJ-1', name: 'Harbour', status: project }],
      sites: [{ siteId: 's1', projectId: 'p1', name: 'Main tower', status: site }],
    }).service;

  it('requireActiveProject and requireActiveSite give the names', async () => {
    expect(await given().requireActiveProject('p1')).toEqual({ projectId: 'p1', code: 'PRJ-1', name: 'Harbour' });
    expect(await given().requireActiveSite('s1')).toEqual({
      siteId: 's1', projectId: 'p1', siteName: 'Main tower', projectName: 'Harbour',
    });
    await expect(given().requireActiveSite('s9')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(given().requireActiveProject('p9')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    ['ON_HOLD', 'ACTIVE', {}, false],
    ['ON_HOLD', 'ACTIVE', { allowOnHold: true }, true],
    ['COMPLETED', 'ACTIVE', { allowOnHold: true }, false],
    ['ACTIVE', 'CLOSED', { allowCorrection: true }, false],
    ['ACTIVE', 'UNDER_CORRECTION', {}, false],
    ['ACTIVE', 'UNDER_CORRECTION', { allowCorrection: true }, true],
  ])('project %s, site %s, options %j: allowed %s', async (project, site, options, allowed) => {
    const asked = given(project, site).requireActiveSite('s1', options);
    if (allowed) await expect(asked).resolves.toMatchObject({ siteId: 's1' });
    else await expect(asked).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });
});
