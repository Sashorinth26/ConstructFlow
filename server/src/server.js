// The program that is started: node src/server.js. Owner: M4.
import { readEnv, SettingsError } from './config/env.js';
import { StartError, startServer } from './startServer.js';

const STOP_LIMIT_MS = 10_000;

async function main() {
  const settings = readEnv();
  const { stop } = await startServer(settings);
  console.log(`ConstructFlow server is listening on ${settings.host}:${settings.port}`);

  let stopping = false;
  async function shutDown() {
    if (stopping) return;
    stopping = true;
    console.log('Stopping...');
    // If something hangs, end anyway.
    setTimeout(() => process.exit(1), STOP_LIMIT_MS).unref();
    await stop();
    console.log('Stopped.');
    process.exit(0);
  }
  process.on('SIGINT', shutDown); // Ctrl+C
  process.on('SIGTERM', shutDown); // the hosting service or Docker
}

main().catch((error) => {
  const safe = error instanceof SettingsError || error instanceof StartError;
  console.error(`The server did not start. ${safe ? error.message : `Unexpected ${error.name}.`}`);
  process.exit(1);
});
