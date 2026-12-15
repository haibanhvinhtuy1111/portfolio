import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:3099',
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  webServer: {
    command:
      'PORT=3099 GIFT_SOURCE=simulator SIM_AUTO_START=1 ADMIN_TOKEN=e2e-admin-token SQLITE_PATH=data/e2e-race.db node apps/server/dist/index.js',
    url: 'http://127.0.0.1:3099/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
