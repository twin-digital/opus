import { defineConfig, devices } from '@playwright/test'
import { runPorts } from '@thrashplay/wishem-browser-server/run-ports'
import { E2E_SERVERS, e2eUrl, type E2eServer } from './tests/e2e-urls.ts'

const wsEndpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
if (!wsEndpoint) {
  throw new Error('WISHEM_BROWSER_WS_ENDPOINT is not set. Run the tests with the "test:ui" script.')
}

// The pages of the workbench. `scripts/e2e-server.ts` serves them on the computer of the test runner.
// Each run gets its own ports.
await runPorts(E2E_SERVERS)

const server = (name: E2eServer, timeout?: number) => {
  const url = e2eUrl(name)
  const mode = name === 'workbench' ? '' : ` --${name}`
  return {
    name,
    command: `node scripts/e2e-server.ts${mode} --port ${new URL(url).port}`,
    url,
    reuseExistingServer: false,
    // The output of each server goes to the log of the run, with the name of the server as prefix.
    stdout: 'pipe' as const,
    stderr: 'pipe' as const,
    ...(timeout === undefined ? {} : { timeout }),
    gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 10_000 },
  }
}

/** The names of the servers of a run: `WISHEM_E2E_SERVERS` (names separated by commas), or each server. */
const wanted = (process.env.WISHEM_E2E_SERVERS ?? '')
  .split(',')
  .map((name) => name.trim())
  .filter((name) => name !== '')

export default defineConfig({
  // The Vitest unit tests are in src/.
  testDir: './tests',
  // One baseline for each name: the pinned image is the only browser and platform.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  // One worker: parallel pages in the shared browser make screenshots of tall sections unstable.
  workers: 1,
  // A test.only that stays in a file fails the job.
  forbidOnly: !!process.env.CI,
  // A failed test keeps a screenshot and a trace of the console and the page errors in `test-results/`.
  use: {
    screenshot: 'only-on-failure',
    trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: false },
  },
  // The job uploads the HTML report when a test fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // The workbenches run on the computer of the test runner, from the real start script.
  webServer: [
    server('workbench'),
    server('product'),
    server('run'),
    server('list'),
    server('scripts'),
    server('stage-send'),
    server('refs'),
    server('refs-write', 20_000),
    server('bytes'),
    server('import'),
    server('agent-ring'),
    server('write-tools'),
    server('wish-box'),
    server('type-panel'),
    server('asset-list'),
    server('image-list'),
    server('stage-fit'),
    server('packages'),
    server('agent-packages'),
    server('secrets'),
    server('project-views'),
  ].filter((entry) => wanted.length === 0 || wanted.includes(entry.name)),
  expect: {
    // The default of Playwright, stated because the design requires it.
    toHaveScreenshot: { animations: 'disabled' },
  },
  // Chromium only, with a viewport of 1280 by 720 pixels.
  projects: [
    {
      name: 'style-guide',
      testMatch: 'style-guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The static server runs in the browser container, on the port that browser-server.ts sets.
        baseURL: 'http://127.0.0.1:4173',
        // The browser runs in the container. No local browser starts.
        connectOptions: { wsEndpoint },
      },
    },
    {
      name: 'workbench',
      testMatch: 'workbench.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('workbench'),
        // The browser sends its requests to loopback addresses through this connection to the test runner.
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'workbench-scripts',
      testMatch: ['workbench-scripts.spec.ts', 'workbench-scripts.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('scripts'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-send',
      testMatch: 'stage-send.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-send'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'product',
      testMatch: 'product.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('product'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'list',
      testMatch: 'product-list.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('list'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs',
      testMatch: 'refs.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('refs'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-write',
      testMatch: 'refs-write.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('refs-write'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-play',
      testMatch: 'refs-play.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('refs-write'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-fault',
      testMatch: 'refs-fault.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('refs-write'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'bytes',
      testMatch: ['bytes.guide.spec.ts', 'images.guide.spec.ts', 'assets.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('bytes'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'import',
      testMatch: ['import-files.guide.spec.ts', 'import.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('import'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'agent-ring',
      testMatch: 'agent-ring.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('agent-ring'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'write-tools',
      testMatch: 'write-tools.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('write-tools'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'wish-box',
      testMatch: 'wish-box.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('wish-box'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-fit',
      testMatch: 'stage-fit.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-fit'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'type-panel',
      testMatch: 'type-panel.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('type-panel'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'asset-list',
      testMatch: ['asset-list.guide.spec.ts', 'asset-list.limit.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('asset-list'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'image-list',
      testMatch: ['image-list.guide.spec.ts', 'image-list.limit.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('image-list'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'packages',
      testMatch: 'packages.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('packages'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'secrets',
      testMatch: ['secrets.guide.spec.ts', 'link-retry.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('secrets'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'agent-packages',
      testMatch: 'agent-packages.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('agent-packages'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-views',
      testMatch: 'project-views.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('project-views'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-views-files',
      testMatch: 'project-views-files.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('project-views'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'run',
      testMatch: 'run.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'scripts',
      testMatch: 'scripts.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'reload',
      testMatch: 'reload.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'reload-faults',
      testMatch: 'reload-faults.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'code',
      testMatch: 'code.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'order',
      testMatch: 'order-enabled.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
  ],
})
