import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const origin = 'http://127.0.0.1:4796';
export default defineConfig({
  testDir: 'e2e', testMatch: 'player-insights.spec.js', outputDir: '../browser-results',
  workers: 1, reporter: 'list', timeout: 45000,
  use: { baseURL: origin, serviceWorkers: 'block' },
  webServer: { command: `"${process.execPath}" "${fileURLToPath(new URL('bin/vite.js', import.meta.resolve('vite/package.json')))}" --host 127.0.0.1 --port 4796 --strictPort`,
    url: origin, reuseExistingServer: false, env: { VITE_APP_ENV: 'local', VITE_API_ORIGIN: origin, VITE_SOCKET_ORIGIN: origin } },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 1000 } } },
    { name: 'phone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'narrow-phone', use: { browserName: 'chromium', viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true } },
  ],
});
