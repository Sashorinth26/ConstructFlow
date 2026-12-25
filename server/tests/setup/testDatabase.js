// Starts a throw-away MongoDB in Docker for tests. Owner: M4.
// It is never the development database: its own container, its own free port,
// its data kept in memory only, and it is removed afterwards.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);

// The same version as for development, read from docker-compose.yml.
const compose = readFileSync(new URL('../../../docker-compose.yml', import.meta.url), 'utf8');
const IMAGE = compose.match(/^\s*image:\s*(\S+)/m)[1];

const docker = async (...args) => (await run('docker', args)).stdout.trim();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitFor(name, script) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await docker('exec', name, 'mongosh', '--quiet', '--eval', script)).endsWith('true')) return;
    } catch {
      // Not ready yet.
    }
    await wait(1000);
  }
  throw new Error(`The test database ${name} did not become ready`);
}

// replicaSet: false gives a database without transactions, for T-A01.
export async function startTestDatabase({ replicaSet }) {
  const name = `constructflow-test-${replicaSet ? 'replica' : 'single'}-${randomBytes(4).toString('hex')}`;
  const stop = () => docker('rm', '--force', '--volumes', name);
  await docker(
    'run', '--detach', '--name', name,
    '--tmpfs', '/data/db', '--tmpfs', '/data/configdb',
    '--publish', '127.0.0.1::27017',
    IMAGE,
    ...(replicaSet ? ['--replSet', 'rs0', '--bind_ip_all'] : []),
  );
  try {
    await waitFor(name, 'db.adminCommand({ ping: 1 }).ok === 1');
    if (replicaSet) {
      await docker('exec', name, 'mongosh', '--quiet', '--eval',
        "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27017' }] })");
      await waitFor(name, 'db.hello().isWritablePrimary');
    }
    const address = await docker('port', name, '27017/tcp');
    const port = address.split('\n')[0].split(':').pop();
    // directConnection: the member calls itself by the port inside the container.
    return { uri: `mongodb://127.0.0.1:${port}/constructflow_test?directConnection=true`, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
