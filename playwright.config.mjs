import { defineConfig } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests',
  timeout: 45000,
  expect: { timeout: 6000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE,
    serviceWorkers: 'allow',
    screenshot: 'only-on-failure',
    trace: 'off',
  },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    port: 4173,
    reuseExistingServer: true,
    timeout: 30000,
  },
  projects: [
    { name: '390x844', use: { viewport: { width: 390, height: 844 } } },
    { name: '844x390', use: { viewport: { width: 844, height: 390 } } },
    { name: '667x375', use: { viewport: { width: 667, height: 375 } } },
    { name: '360x800', use: { viewport: { width: 360, height: 800 } } },
  ],
});
