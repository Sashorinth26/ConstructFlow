// Import border (T-A03, D67). Owner: M1.
// A module uses another module only through its index.js. Website modules never
// import each other. Design: docs/design/10_REPOSITORY_STRUCTURE.md, section 7.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { staticString } from './static-string.js';

const MODULE_PATH = /\/(server|client)\/src\/modules\/([^/]+)(?:\/(.*))?$/;
const PUBLIC_ENTRY = ['', 'index', 'index.js'];
const CONTAINER_FOLDERS = /^(actions|records|reports|repositories)\//;
// The repository's main folder, found from where this file is.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// Windows writes paths with "\" and Linux with "/". Windows also ignores letter
// case, so both are made the same before comparing.
function normalize(filePath) {
  return filePath.replaceAll('\\', '/').toLowerCase();
}

// "server", "client", "shared" and so on: the top folder that a full path is in.
function topFolder(filePath, root) {
  return filePath?.startsWith(root) ? filePath.slice(root.length).split('/')[0] : null;
}

// The full path that an import points to, or null for a downloaded package.
function resolveImport(importer, specifier, root) {
  const target = normalize(specifier).replace(/^file:\/\//, '');
  if (target.startsWith('.')) {
    return path.posix.join(path.posix.dirname(importer), target);
  }
  if (target.startsWith('@constructflow/')) {
    return path.posix.join(root, target.slice('@constructflow/'.length));
  }
  if (target.startsWith('/') || /^[a-z]:\//.test(target)) {
    return path.posix.normalize(target);
  }
  return null;
}

// Returns the name of the broken rule, or null when the import is allowed.
export function findBorderProblem(importerPath, specifier, rootPath = ROOT) {
  const root = normalize(rootPath).replace(/\/?$/, '/');
  const importer = normalize(importerPath);
  const resolved = resolveImport(importer, specifier, root);
  const from = importer.match(MODULE_PATH);

  // shared/ is used by both sides, so it depends on neither. resolved is null
  // for a downloaded package.
  if (topFolder(importer, root) === 'shared') {
    return resolved === null || topFolder(resolved, root) === 'shared' ? null : 'sharedFile';
  }

  // A module's index.js passes on its own record services and nothing else.
  if (from?.[1] === 'server' && from[3] === 'index.js') {
    const own = importer.slice(0, -'index.js'.length) + 'records/';
    return resolved?.startsWith(own) ? null : 'indexFile';
  }

  // Fakes and other test code never reach the running system (T-A04, design/10 section 8).
  // A module's own tests/ folder may use them.
  if (/\/server\/src\/(?!modules\/[^/]+\/tests\/)/.test(importer) && resolved?.includes('/server/tests/')) {
    return 'testCode';
  }

  // The server and the website share code only through shared/.
  const sides = [topFolder(importer, root), topFolder(resolved, root)];
  if (sides.includes('server') && sides.includes('client')) return 'otherSide';

  const target = resolved?.match(MODULE_PATH);
  if (!target) return null; // shared/, common/, packages and so on

  const [, side, moduleName, rest = ''] = target;
  if (from && from[1] === side && from[2] === moduleName) return null; // own files

  if (side === 'client') {
    // The website's app/ folder joins the modules. Modules do not join each other.
    return from?.[1] === 'client' ? 'clientModule' : null;
  }

  // Tests outside the modules (D67). A module's own tests/ folder is part of
  // that module, so it follows the module's rules.
  if (!from && /\/(server\/tests|e2e)\//.test(importer)) return null;

  if (importer.endsWith('/server/src/app.js')) {
    return rest.startsWith('routes/') ? null : 'appFile';
  }
  if (/\/server\/(src\/container|dev\/container\.dev)\.js$/.test(importer)) {
    return PUBLIC_ENTRY.includes(rest) || CONTAINER_FOLDERS.test(rest) ? null : 'containerFile';
  }
  return PUBLIC_ENTRY.includes(rest) ? null : 'internalFile';
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      internalFile: "'{{specifier}}' is inside another module. Import only its index.js.",
      sharedFile: "'{{specifier}}': shared/ may import only from shared/ and from packages.",
      testCode: "'{{specifier}}': server/src never imports test code or fakes (T-A04).",
      indexFile: "'{{specifier}}': index.js may pass on only its own records/.",
      otherSide: "'{{specifier}}': server/ and client/ never import each other. Use shared/.",
      appFile: "'{{specifier}}': app.js may import only a module's routes/ (D67).",
      containerFile:
        "'{{specifier}}': a container may import only actions/, records/, reports/, repositories/ and index.js (D67).",
      clientModule: "'{{specifier}}': website modules never import each other. Link to the page.",
    },
  },
  create(context) {
    function check(sourceNode) {
      const specifier = staticString(sourceNode);
      if (specifier === null) return;
      const messageId = findBorderProblem(context.filename, specifier);
      if (messageId) context.report({ node: sourceNode, messageId, data: { specifier } });
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => node.source && check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
          check(node.arguments[0]);
        }
      },
    };
  },
};
