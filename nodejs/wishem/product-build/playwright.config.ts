import { defineConfig, devices } from '@playwright/test'

const wsEndpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
if (!wsEndpoint) {
  throw new Error('WISHEM_BROWSER_WS_ENDPOINT is not set. Run the tests with the "test:ui" script.')
}

export default defineConfig({
  testDir: './tests',
  // Only the page test uses the browser. The other files of tests/ run with node --test.
  testMatch: [
    'page.ui.test.ts',
    'images.page.ui.test.ts',
    'start.page.ui.test.ts',
    'input-map.page.ui.test.ts',
    'motion.page.ui.test.ts',
    'gamepad.page.ui.test.ts',
    'position.page.ui.test.ts',
  ],
  // One worker and no retry: the test starts the product process on its own port.
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  projects: [
    {
      name: 'product-page',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        // The browser sends its requests to loopback addresses through this connection to the test runner.
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
  ],
})
