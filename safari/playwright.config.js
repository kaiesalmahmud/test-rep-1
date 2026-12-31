// Runs the app in WebKit, the engine of Safari, at the size of two iPhones. It is
// not Safari itself: the README says what these tests cannot catch.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  timeout: 15000,
  // Each test starts afresh, so GitHub can split them evenly over its machines.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // One more try, so that a slow computer does not look like a problem in the app.
  // A test that needed it is listed as flaky, and fails the check of a branch, so that
  // somebody looks at it before the merge. It does not hold back what is merged.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: Boolean(process.env.CI) && process.env.GITHUB_REF !== 'refs/heads/main',
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'en-US',
    timezoneId: 'America/Chicago',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'iPhone 15', use: devices['iPhone 15'] },
    // The narrowest screen that an iPhone has had.
    { name: 'iPhone SE', use: devices['iPhone SE'] },
  ],
  webServer: { command: `node server.js ${PORT}`, port: PORT },
});
