// Import border (T-A03, D67). Owner: M1.
// A module uses another module only through its index.js. Website modules never
// import each other. Design: docs/design/10_REPOSITORY_STRUCTURE.md, section 7.
import path from 'node:path';

import { staticString } from './static-string.js';

const MODULE_PATH = /\/(server|client)\/src\/modules\/([^/]+)(?:\/(.*))?$/;
const PUBLIC_ENTRY = ['', 'index', 'index.js'];
const CONTAINER_FOLDERS = /^(actions|records|reports|repositories)\//;

// Windows writes paths with "\" and Linux with "/". Windows also ignores letter
// case, so both are made the same before comparing.
function normalize(filePath) {
  return filePath.replaceAll('\\', '/').toLowerCase();
}

// The full path that an import points to, or null for a downloaded package.
function resolveImport(importer, specifier) {
  const target = normalize(specifier).replace(/^file:\/\//, '');
  if (target.startsWith('.')) {
    return path.posix.join(path.posix.dirname(importer), target);
  }
  if (target.startsWith('@constructflow/')) {
    return path.posix.normalize(target.replace('@constructflow', ''));
  }
  if (target.startsWith('/') || /^[a-z]:\//.test(target)) {
    return path.posix.normalize(target);
  }
  return null;
}

// Returns the name of the broken rule, or null when the import is allowed.
export function findBorderProblem(importerPath, specifier) {
  const importer = normalize(importerPath);
  const resolved = resolveImport(importer, specifier);
  const target = resolved?.match(MODULE_PATH);
  if (!target) return null; // shared/, common/, packages and so on

  const [, side, moduleName, rest = ''] = target;
  const from = importer.match(MODULE_PATH);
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
