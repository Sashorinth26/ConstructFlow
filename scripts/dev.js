// "npm run dev": starts the server and the website together. Owner: M1.
// Open the address in APP_ORIGIN. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const viteBin = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

// The two programs, each started directly, so that stopping it really stops it.
export function startServerAndWebsite({ env = process.env, stdio = 'inherit' } = {}) {
  const start = (args) => spawn(process.execPath, args, { cwd: root, env, stdio });
  return [
    start(['server/src/server.js']),
    start([viteBin, '--config', 'client/vite.config.js']),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.APP_ORIGIN) {
    console.error('APP_ORIGIN is missing. Copy .env.example to .env first.');
    process.exit(1);
  }
  const children = startServerAndWebsite();
  // If one ends, for example with a wrong setting, the other is stopped too.
  for (const child of children) {
    child.on('exit', (code) => {
      for (const other of children) other.kill();
      process.exitCode ||= code ?? 0;
    });
  }
  process.on('SIGINT', () => {});
  process.on('SIGTERM', () => children.forEach((child) => child.kill('SIGTERM')));
}
