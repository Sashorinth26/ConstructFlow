// One test database server, with transactions, for the whole test run. Owner: M4.
// Vitest runs this once before the server tests. The function it gets back removes the
// server afterwards, also when tests have failed.
import { startTestDatabase } from './testDatabase.js';

export default async function setup(project) {
  const server = await startTestDatabase({ replicaSet: true });
  project.provide('testServerUri', server.uri);
  return server.stop;
}
