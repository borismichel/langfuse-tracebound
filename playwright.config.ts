// Seam 3: the built file. `npm test` builds first; this suite only opens dist/ over file://.
import { defineConfig, devices } from '@playwright/test';

const ui = /build\.spec\.ts$/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  projects: [
    // Checks on the file itself (name, one-file output, stripped fields, build refusal). No browser.
    { name: 'file', testMatch: ui },
    { name: 'chromium', testIgnore: ui, use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testIgnore: ui, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: ui, use: { ...devices['Desktop Safari'] } },
  ],
});
