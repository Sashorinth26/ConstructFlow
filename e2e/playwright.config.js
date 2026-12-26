// Browser tests, in browsers that are already installed. Nothing is downloaded. Owner: M3.
// Needs Docker: globalSetup.js starts a throw-away database, the server and the website.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  globalSetup: './globalSetup.js',
  outputDir: '../test-results',
  workers: 1,
  // A test marked "only" would silently leave the others out.
  forbidOnly: true,
  timeout: 90_000,
  reporter: [['list']],
  // "channel": the Google Chrome and Microsoft Edge of this computer.
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'msedge', use: { channel: 'msedge' } },
  ],
});
