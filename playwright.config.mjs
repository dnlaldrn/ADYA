import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  testIgnore: ['production-fixtures.spec.mjs','batangas-release.spec.mjs','offline.spec.mjs'],
  timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:5173', channel: 'chrome', headless: true, viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'npm run dev -- --mode demo --host 127.0.0.1', url: 'http://127.0.0.1:5173', reuseExistingServer: false,
    // Process env beats .env in Vite, so tests never use the owner's real EmailJS IDs.
    env: { VITE_EMAILJS_SERVICE_ID: 'service_test', VITE_EMAILJS_TEMPLATE_ID: 'template_test', VITE_EMAILJS_PUBLIC_KEY: 'public_test' },
  },
  reporter: 'list',
});
