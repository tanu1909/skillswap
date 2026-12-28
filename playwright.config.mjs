import { defineConfig } from '@playwright/test';
const baseURL = 'http://127.0.0.1:4173';
const backend = 'http://127.0.0.1:5101';
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: {
    launchOptions: {
      args: [
        '--disable-gpu',
        '--disable-features=RunVideoCaptureServiceInBrowserProcess',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    },
    baseURL,
    channel: process.env.CHROME_CHANNEL || undefined,
  },
  webServer: [
    { command: 'node backend/e2e-server.mjs', url: backend + '/health', timeout: 180000 },
    {
      command: 'npm run dev -w frontend -- --host 127.0.0.1 --port 4173 --strictPort',
      url: baseURL,
      env: { VITE_API_URL: backend, VITE_SOCKET_URL: backend },
      timeout: 90000,
    },
  ],
});
