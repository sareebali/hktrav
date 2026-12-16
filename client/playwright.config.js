import { defineConfig, devices } from '@playwright/test'

// Runs against the local stack with real imported data, in the installed Chrome.
export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  // Live times come from the operators, which can take a few seconds.
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    geolocation: { latitude: 22.2988, longitude: 114.1722 },
    permissions: ['geolocation'],
  },
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'phone', use: devices['Pixel 7'] },
    { name: 'desktop', use: devices['Desktop Chrome'] },
  ],
})
