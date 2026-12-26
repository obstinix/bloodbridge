import { defineConfig } from '@playwright/test';

const python = process.env.PYTHON ?? 'python';
export default defineConfig({
  testDir: 'e2e', workers: 1, reporter: [['list']], timeout: 40_000,
  use: { baseURL: 'http://localhost:4180/bloodbridge/', channel: process.env.PW_CHANNEL, reducedMotion: 'reduce' } as object,
  webServer: [
    { command: `"${python}" e2e/server.py`, url: 'http://localhost:5055/api/health', stdout: 'ignore', stderr: 'ignore' },
    { command: 'npm run build && npx vite preview --port 4180 --strictPort', url: 'http://localhost:4180/bloodbridge/', env: { VITE_API_URL: 'http://localhost:5055', BASE_PATH: '/bloodbridge/' } },
  ],
});
