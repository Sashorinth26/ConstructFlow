// "npm run docs:check": does what the guides say about finished code exist? Owner: M1.
//
// It reads the sections marked Implemented or Tested (design/12, section 9) and checks
// every file, method, line number and address named between `backticks`. It cannot
// check that an explanation is correct: that is the reviewer's job.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report', 'handover']);
// Files that are real but never in the repository, and the modules' folder, which Git
// does not keep while it is empty.
const NOT_LISTED = ['.env', 'CLAUDE.local.md', '.claude/settings.local.json', 'server/src/modules/'];
// "index.js" or "records/" alone names a kind of file in every module, not one file.
const CONVENTION = /^(index\.js|[\w-]+\/)$/;
const FILE = /^[\w.@/-]*\.(js|jsx|mjs|json|yml|yaml|css|md|html|png|webp|example)$|^\.env(\.\w+)?$|^[\w./-]+\/$|^\.githooks\/[\w-]+$/;
const CALL = /^(?:[A-Za-z_]\w*\.)?(#?[A-Za-z_]\w*)\(.*\)$/;
const MEMBER = /^[A-Za-z_]\w*\.(#?[a-z]\w*)$/;
const NAME = /^(?:[A-Za-z_]\w*\.)?(#?[A-Za-z_]\w*)(?:\(.*\))?$/;
const ADDRESS = /^(?:(GET|POST|PATCH|DELETE) )?(\/[\w:/.-]*)$/;
const DONE = /\b(Implemented|Tested)\b/i;
const NOT_DONE = /\bPLANNED\b/;

function listFiles(root, folder = '') {
  return readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return [];
    const name = folder ? `${folder}/${entry.name}` : entry.name;
    return entry.isDirectory() ? [`${name}/`, ...listFiles(root, name)] : [name];
  });
}

// The parts of a guide to check: a whole section whose "State:" says it is done, and
// every "What exists now" paragraph.
export function doneParts(text) {
  const parts = [];
  let section = [];
  let fenced = false;
  const close = () => {
    const state = section.find(({ line }) => line.startsWith('**State'));
    if (state && DONE.test(state.line) && !NOT_DONE.test(state.line)) parts.push(section);
    else for (const entry of section) if (entry.line.startsWith('**What exists now')) parts.push([entry]);
    section = [];
  };
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.startsWith('```')) fenced = !fenced;
    else if (!fenced) {
      if (/^#{1,6} /.test(line)) close();
      section.push({ line, number: index + 1 });
    }
  });
  close();
  return parts;
}

// addresses: [{ method, path }] of the server and the website.
export function checkDocs(root, addresses) {
  const files = listFiles(root);
  const matching = (name) => {
    const plain = name.replace(/^\.\//, '');
    return files.filter((file) => file === plain || file.endsWith(`/${plain}`));
  };
  const cache = new Map();
  const linesOf = (file) => {
    if (!cache.has(file)) cache.set(file, readFileSync(path.join(root, file), 'utf8').split(/\r?\n/));
    return cache.get(file);
  };
  // Words used anywhere in the code, to see that a named method exists.
  const words = new Set(
    files
      .filter((file) => /\.(js|jsx)$/.test(file) && !file.startsWith('docs/'))
      .flatMap((file) => linesOf(file).join('\n').match(/#?\b[A-Za-z_]\w*/g) ?? []),
  );
  const exists = (word) => words.has(word) || words.has(word.replace(/^#/, ''));
  const knownAddress = (method, address) => {
    const asked = address.replace(/^\/api\/v1(?=\/|$)/, '') || '/';
    return (
      address === '/api/v1' ||
      address === '/api' ||
      addresses.some((known) => {
        const pattern = new RegExp(`^${known.path.replace(/:\w+/g, '[^/]+')}$`);
        return (!method || known.method.toUpperCase() === method) && (known.path === asked || pattern.test(asked));
      })
    );
  };

  const problems = [];
  for (const guide of files.filter((file) => /^docs\/guides\/.*\.md$/.test(file))) {
    for (const part of doneParts(readFileSync(path.join(root, guide), 'utf8'))) {
      // The file the text is talking about, for "line 12" without a file of its own.
      let lastFiles = [];
      for (const { line, number } of part) {
        const problem = (text) => problems.push(`${guide}:${number}: ${text}`);
        // A backticked piece, or a line number written as "line 12" or "(12)".
        const tokens = [...line.matchAll(/`([^`]+)`|\blines? (\d+)|(?<=` )\((\d+)\)/g)];
        let name = null;
        for (const [, code, afterWord, inBrackets] of tokens) {
          if (code === undefined) {
            checkLine(Number(afterWord ?? inBrackets), lastFiles, name, problem);
            name = null;
            continue;
          }
          const [, filePart, lineNumber] = /^(.*?)(?::(\d+))?$/.exec(code);
          const address = ADDRESS.exec(code);
          if (address && !filePart.endsWith('/') && !FILE.test(filePart)) {
            if (!knownAddress(address[1], address[2])) problem(`no such address: ${code}`);
          } else if (FILE.test(filePart) && !/\.\.\.|<|\*/.test(filePart)) {
            if (NOT_LISTED.includes(filePart) || CONVENTION.test(filePart)) continue;
            const found = matching(filePart);
            if (found.length === 0) problem(`no such file: ${filePart}`);
            else if (!filePart.endsWith('/')) {
              lastFiles = found;
              if (lineNumber) checkLine(Number(lineNumber), found, name, problem);
            }
            name = null;
          } else {
            const method = CALL.exec(code)?.[1] ?? MEMBER.exec(code)?.[1];
            if (method && !exists(method)) problem(`no such method in the code: ${code}`);
            // An error code such as TRY_AGAIN is not the name of what a line number points to.
            name = /^[A-Z0-9_]+$/.test(code) ? null : (NAME.exec(code)?.[1] ?? null);
          }
        }
      }
    }
  }
  return problems;

  // The line must exist, and hold the name that was written beside it.
  function checkLine(number, candidates, name, problem) {
    if (candidates.length === 0) return;
    const holds = candidates.some((file) => {
      const text = linesOf(file)[number - 1];
      return text !== undefined && (!name || text.includes(name.replace(/^#/, '')));
    });
    if (!holds) problem(`line ${number} of ${candidates[0]} ${name ? `does not hold "${name}"` : 'does not exist'}`);
  }
}

const PLAN = 'docs/MANUAL_ACCEPTANCE_TEST_PLAN.md';
const STATUSES = ['Not Tested', 'Passed', 'Failed', 'Blocked'];

// The manual test plan: each test ID once, a known status, and a summary that matches.
export function checkManualPlan(text) {
  const problems = [];
  const counts = new Map(); // component -> number of tests with each status
  const seen = new Set();
  for (const part of text.split(/^(?=##)/m).filter((entry) => entry.startsWith('### MT-'))) {
    const id = /^### (MT-[\w-]+):/.exec(part)?.[1];
    const component = /^- Component: (\w+)/m.exec(part)?.[1];
    const status = /^- Status: (.+?)\s*$/m.exec(part)?.[1];
    if (!id || !component) problems.push(`A test has no ID or component: ${part.split('\n')[0]}`);
    else if (seen.has(id)) problems.push(`${id} is used twice.`);
    seen.add(id);
    if (!STATUSES.includes(status)) problems.push(`${id}: the status must be one of ${STATUSES.join(', ')}.`);
    for (const name of [component, 'All']) {
      const row = counts.get(name) ?? STATUSES.map(() => 0);
      if (STATUSES.includes(status)) row[STATUSES.indexOf(status)] += 1;
      counts.set(name, row);
    }
  }
  const rows = new Map(
    [...text.matchAll(/^\| (M\d|Shared|All) \|(.+)\|\s*$/gm)].map(([, name, cells]) => [
      name,
      cells.split('|').map((cell) => Number(cell.trim())),
    ]),
  );
  for (const name of new Set([...counts.keys(), ...rows.keys()])) {
    const found = counts.get(name) ?? STATUSES.map(() => 0);
    const right = [...found, found.reduce((sum, number) => sum + number, 0)];
    if (rows.get(name)?.join() !== right.join()) problems.push(`The summary row "${name}" must be ${right.join(', ')}.`);
  }
  return problems;
}

// The addresses that really exist, taken from the program itself.
export async function realAddresses() {
  const { default: mongoose } = await import('mongoose');
  const { createContainer } = await import('../server/src/container.js');
  const { moduleRoutes } = await import('../server/src/app.js');
  const { routes: pages } = await import('./website-addresses.js');
  const services = createContainer(mongoose.createConnection());
  return [...services.routes, ...moduleRoutes(services), ...pages];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const problems = [
    ...checkDocs(root, await realAddresses()),
    ...checkManualPlan(readFileSync(path.join(root, PLAN), 'utf8')).map((text) => `${PLAN}: ${text}`),
  ];
  for (const problem of problems) console.log(problem);
  console.log(problems.length === 0 ? 'docs:check passed.' : `docs:check found ${problems.length} problems.`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
