import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'testes',
  testMatch: '*.e2e.ts',
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm run preview', port: 4173, reuseExistingServer: true },
});
