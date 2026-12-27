import { defineConfig } from '@playwright/test';

const python = process.env.PYTHON ?? 'python';
export default defineConfig({
  testDir: 'e2e', reporter: [['list']], timeout: 40_000, fullyParallel: true, workers: process.env.CI ? 2 : 8,
  use: { baseURL: 'http://localhost:4180/bloodbridge/', channel: process.env.PW_CHANNEL, reducedMotion: 'reduce', serviceWorkers: 'block' } as object,
  webServer: [
    { command: `"${python}" e2e/server.py`, url: 'http://localhost:5055/api/health', stdout: 'ignore', stderr: 'ignore', reuseExistingServer: !process.env.CI },
    { command: 'npm run build && node e2e/static.mjs', url: 'http://localhost:4180/bloodbridge/', timeout: 180_000, reuseExistingServer: !process.env.CI, env: { NEXT_PUBLIC_API_URL: 'http://localhost:5055', BASE_PATH: '/bloodbridge' } },
  ],
});
