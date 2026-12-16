import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx tsx server/src/db/push.ts && node server/dist/index.js',
    url: 'http://127.0.0.1:4173/api/health',
    env: {
      PORT: '4173',
      FORCE_PGLITE: 'true',
      PGLITE_PORT: '54349',
      PGLITE_DATA_DIR: 'server/data/pgdata-e2e',
      SKIP_ROOM_RECOVERY: 'true',
      NODE_ENV: 'production',
    },
    reuseExistingServer: false,
    timeout: 90_000,
  },
});
