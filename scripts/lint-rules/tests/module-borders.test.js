// T-A03: the import border (D67).
import { describe, expect, it } from 'vitest';

import { findBorderProblem } from '../module-borders.js';
import { findings } from './lint.js';

const lint = (file, code) => findings('borders/modules', file, code);

const ACTION = 'server/src/modules/inventory/actions/GoodsReceiptActions.js';
const APP = 'server/src/app.js';
const CONTAINERS = ['server/src/container.js', 'server/dev/container.dev.js'];
const SITE = '../../site';

describe('every way of importing', () => {
  const target = `${SITE}/models/site.model.js`;
  it.each([
    ['import', `import x from '${target}';\nexport default x;`],
    ['import for effect only', `import '${target}';`],
    ['export ... from', `export { x } from '${target}';`],
    ['export * from', `export * from '${target}';`],
    ['import()', `export const x = () => import('${target}');`],
    ['import() with backticks', `export const x = () => import(\`${target}\`);`],
    ['require', `export const x = require('${target}');`],
  ])('reports %s', async (_name, code) => {
    expect(await lint(ACTION, code)).toEqual(['internalFile']);
  });
});

describe('a server module', () => {
  it.each([
    'models/site.model.js',
    'records/SiteStockRecords.js',
    'repositories/SiteUsageRepository.js',
    'actions/SiteReceiptActions.js',
    'routes/siteReceipt.routes.js',
    'index.js/../models/site.model.js',
  ])("may not import another module's %s", async (file) => {
    expect(await lint(ACTION, `import '${SITE}/${file}';`)).toEqual(['internalFile']);
  });

  it.each([
    ["another module's index.js", `${SITE}/index.js`],
    ["another module's folder", SITE],
    ['its own model', '../models/goodsReceipt.model.js'],
    ['its own records', '../records/StockRecords.js'],
    ['shared/ by path', '../../../../../shared/src/quantity.js'],
    ['shared/ by name', '@constructflow/shared/src/quantity.js'],
    ['the common folder', '../../../common/errors/index.js'],
    ['a downloaded package', 'mongoose'],
  ])('may import %s', async (_name, specifier) => {
    expect(await lint(ACTION, `import '${specifier}';`)).toEqual([]);
  });

  it('cannot go around through the package name', async () => {
    const code = "import '@constructflow/server/src/modules/site/models/site.model.js';";
    expect(await lint(ACTION, code)).toEqual(['internalFile']);
  });

  it("keeps the rule in its own tests/ folder", async () => {
    const file = 'server/src/modules/inventory/tests/unit/stock.test.js';
    expect(await lint(file, "import '../../records/StockRecords.js';")).toEqual([]);
    expect(await lint(file, "import '../../../site/models/site.model.js';")).toEqual([
      'internalFile',
    ]);
  });

  it('gives common/ only the index.js', async () => {
    const file = 'server/src/common/auth/ApprovalList.js';
    expect(await lint(file, "import '../../modules/site/index.js';")).toEqual([]);
    expect(await lint(file, "import '../../modules/site/records/X.js';")).toEqual([
      'internalFile',
    ]);
  });
});

describe('app.js', () => {
  it('may import routes/', async () => {
    expect(await lint(APP, "import './modules/site/routes/project.routes.js';")).toEqual([]);
  });

  it.each(['index.js', 'records/X.js', 'actions/X.js', 'models/x.model.js', 'controllers/x.js'])(
    'may not import %s',
    async (file) => {
      expect(await lint(APP, `import './modules/site/${file}';`)).toEqual(['appFile']);
    },
  );
});

describe.each(CONTAINERS)('%s', (container) => {
  const from = container.includes('/dev/') ? '../src/modules/site' : './modules/site';

  it.each(['actions/X.js', 'records/X.js', 'reports/X.js', 'repositories/X.js', 'index.js'])(
    'may import %s',
    async (file) => {
      expect(await lint(container, `import '${from}/${file}';`)).toEqual([]);
    },
  );

  it.each(['models/x.model.js', 'controllers/x.js', 'routes/x.js', 'domain/variance.js'])(
    'may not import %s',
    async (file) => {
      expect(await lint(container, `import '${from}/${file}';`)).toEqual(['containerFile']);
    },
  );
});

describe('tests outside the modules', () => {
  it('may import what they test', async () => {
    const code = "import '../../src/modules/site/models/site.model.js';";
    expect(await lint('server/tests/contracts/site.test.js', code)).toEqual([]);
  });
});

describe('the website', () => {
  const page = 'client/src/modules/inventory/pages/StockBalancesPage.jsx';

  it.each(['index.js', 'pages/SiteDashboardPage.jsx', 'api/siteApi.js', 'menu.js'])(
    "forbids a module importing another module's %s",
    async (file) => {
      expect(await lint(page, `import '../../site/${file}';`)).toEqual(['clientModule']);
    },
  );

  it('allows own files, shared parts and shared rules', async () => {
    const code = [
      "import '../components/StockTable.jsx';",
      "import '../../../shared/ui/DataTable.jsx';",
      "import '@constructflow/shared/src/quantity.js';",
    ].join('\n');
    expect(await lint(page, code)).toEqual([]);
  });

  it('lets app/ join the modules', async () => {
    const code = "import '../modules/site/routes.jsx';";
    expect(await lint('client/src/app/router.jsx', code)).toEqual([]);
  });
});

describe('Windows and Linux paths', () => {
  const roots = ['D:\\ConstructFlow\\', '/home/runner/work/ConstructFlow/ConstructFlow/'];

  it.each(roots)('gives the same answers under %s', (root) => {
    const separator = root.includes('\\') ? '\\' : '/';
    const file = root + ACTION.replaceAll('/', separator);
    const check = (specifier) => findBorderProblem(file, specifier, root);
    expect(check('../../site/models/site.model.js')).toBe('internalFile');
    expect(check('..\\..\\site\\models\\site.model.js')).toBe('internalFile');
    expect(check('../../Site/Models/site.model.js')).toBe('internalFile');
    expect(check('../../site/index.js')).toBeNull();
    expect(check('../records/StockRecords.js')).toBeNull();
    expect(check('../../../../../client/src/app/menu.js')).toBe('otherSide');
  });
});

describe('comments cannot switch the rule off', () => {
  const bad = `import '${SITE}/models/site.model.js';`;
  it.each([
    ['eslint-disable', `/* eslint-disable */\n${bad}`],
    ['eslint-disable-next-line', `// eslint-disable-next-line borders/modules\n${bad}`],
    ['eslint-disable-line', `${bad} // eslint-disable-line`],
    ['eslint rule comment', `/* eslint borders/modules: "off" */\n${bad}`],
  ])('%s', async (_name, code) => {
    expect(await lint(ACTION, code)).toEqual(['internalFile']);
  });
});

describe("a server module's index.js", () => {
  const index = 'server/src/modules/site/index.js';

  it('may import and export its own records/', async () => {
    const code = [
      "import { ProjectRecords } from './records/ProjectRecords.js';",
      "export * from './records/RequestRecords.js';",
      'export { ProjectRecords };',
    ].join('\n');
    expect(await lint(index, code)).toEqual([]);
  });

  it.each([
    './models/site.model.js',
    './controllers/project.controller.js',
    './actions/ProjectActions.js',
    './routes/project.routes.js',
    './repositories/SiteUsageRepository.js',
    './records/../models/site.model.js',
    '../inventory/index.js',
    '@constructflow/shared/src/quantity.js',
    'mongoose',
  ])('may not pass on %s', async (specifier) => {
    expect(await lint(index, `export * from '${specifier}';`)).toEqual(['indexFile']);
    expect(await lint(index, `import x from '${specifier}';\nexport default x;`)).toEqual([
      'indexFile',
    ]);
  });
});

describe('T-A04: server/src never imports a fake or other test code', () => {
  it.each([
    ['server/src/container.js', '../tests/fakes/site/FakeProjectRecords.js'],
    ['server/src/app.js', '../tests/fakes/site/FakeProjectRecords.js'],
    ['server/src/common/auth/UserActions.js', '../../../tests/setup/authApp.js'],
    ['server/src/modules/site/records/ProjectRecords.js', '../../../../tests/fakes/site/FakeProjectRecords.js'],
    ['server/src/server.js', '@constructflow/server/tests/fakes/x.js'],
  ])('%s may not import %s', async (file, specifier) => {
    expect(await lint(file, `import '${specifier}';`)).toEqual(['testCode']);
  });

  it.each([
    ['server/dev/container.dev.js', '../tests/fakes/site/FakeProjectRecords.js'],
    ['server/src/modules/site/tests/unit/x.test.js', '../../../../../tests/fakes/site/FakeProjectRecords.js'],
    ['server/tests/contracts/x.test.js', '../fakes/site/FakeProjectRecords.js'],
  ])('%s may import %s', async (file, specifier) => {
    expect(await lint(file, `import '${specifier}';`)).toEqual([]);
  });
});

describe('server/ and client/', () => {
  const page = 'client/src/modules/site/pages/ProjectListPage.jsx';

  it.each([
    [ACTION, '../../../../../client/src/app/menu.js'],
    [ACTION, '@constructflow/client'],
    ['server/tests/flows/flow.test.js', '../../../client/src/app/menu.js'],
    [page, '../../../../../server/src/modules/site/index.js'],
    [page, '../../../../../server/src/common/errors/index.js'],
    ['client/src/app/router.jsx', '@constructflow/server/src/app.js'],
  ])('%s may not import %s', async (file, specifier) => {
    expect(await lint(file, `import '${specifier}';`)).toEqual(['otherSide']);
  });
});

describe('seeds/ has no exception (D67)', () => {
  const seed = 'server/seeds/site.seed.js';

  it('uses container.js', async () => {
    expect(await lint(seed, "import '../src/container.js';")).toEqual([]);
  });

  it.each(['models/site.model.js', 'records/ProjectRecords.js', 'actions/ProjectActions.js'])(
    "may not import a module's %s",
    async (file) => {
      const code = `import '../src/modules/site/${file}';`;
      expect(await lint(seed, code)).toEqual(['internalFile']);
    },
  );
});

describe('shared/', () => {
  const file = 'shared/src/site/schemas.js';

  it.each([
    '../quantity.js',
    './statuses.js',
    '@constructflow/shared/src/money.js',
    'zod',
  ])('may import %s', async (specifier) => {
    expect(await lint(file, `import '${specifier}';`)).toEqual([]);
  });

  it.each([
    '../../../server/src/modules/site/index.js',
    '../../../server/src/common/errors/index.js',
    '../../../client/src/app/menu.js',
    '@constructflow/server/src/app.js',
    '@constructflow/client',
    '../../../scripts/lint-rules/static-string.js',
  ])('may not import %s', async (specifier) => {
    expect(await lint(file, `import '${specifier}';`)).toEqual(['sharedFile']);
  });

  it('cannot pass server code on to the website', async () => {
    const code = "export * from '../../server/src/modules/site/records/ProjectRecords.js';";
    expect(await lint('shared/src/leak.js', code)).toEqual(['sharedFile']);
  });
});
