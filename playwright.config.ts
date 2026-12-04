import { defineConfig, devices } from '@playwright/test';

const PORTA = 8091;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // usa o build de produção (npm run build antes)
    command: 'node dist/server.cjs',
    url: `http://localhost:${PORTA}/healthz`,
    env: { PORT: String(PORTA) },
    reuseExistingServer: false,
  },
});
