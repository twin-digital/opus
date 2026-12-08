import { defineConfig, devices } from '@playwright/test'
import { serverNames } from './scripts/e2e-server-selection.ts'

const wsEndpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
if (!wsEndpoint) {
  throw new Error('WISHEM_BROWSER_WS_ENDPOINT is not set. Run the tests with the "test:ui" script.')
}

// The pages of the workbench. `scripts/e2e-server.ts` serves them on the computer of the test runner.
const WORKBENCH_URL = 'http://127.0.0.1:4180'
// The workbench with the sample product mounted (`--product`).
const PRODUCT_URL = 'http://127.0.0.1:4184'
// The workbench with the sample product, its code, and its views (`--run`).
const RUN_URL = 'http://127.0.0.1:4186'
// The workbench with the fixture product of a deck (`--list`).
const LIST_URL = 'http://127.0.0.1:4188'
// The workbench with the scripts of the base workbench (`--scripts`).
const SCRIPTS_URL = 'http://127.0.0.1:4189'
// The workbench with the sample product and the fixture files of the stage send (`--stage-send`).
const STAGE_SEND_URL = 'http://127.0.0.1:4191'

// The workbench with the fixture of component fields (`--refs`).
const REFS_URL = 'http://127.0.0.1:4192'

// The workbench with the fixture of writes through a reference (`--refs-write`).
const REFS_WRITE_URL = 'http://127.0.0.1:4193'

// The workbench with the fixture product of images (`--bytes`).
const BYTES_URL = 'http://127.0.0.1:4194'

// The workbench with the fixture product of imports (`--import`).
const IMPORT_URL = 'http://127.0.0.1:4195'

// The workbench with the fixture product of the asset tools (`--agent-ring`).
const AGENT_RING_URL = 'http://127.0.0.1:4196'

// The workbench with the sample product and the writes of the code tools (`--write-tools`).
const WRITE_TOOLS_URL = 'http://127.0.0.1:4197'

// The workbench with the sample product and the wish box adapter (`--wish-box`).
const WISH_BOX_URL = 'http://127.0.0.1:4198'

// The workbench with the sample product and the fake install of the packages (`--packages`).
const PACKAGES_URL = 'http://127.0.0.1:4199'

// The workbench with the sample product, the entity with a Sprite component, and the wish box adapter (`--type-panel`).
const TYPE_PANEL_URL = 'http://127.0.0.1:4200'

// The workbench with the fixture of a list of assets (`--asset-list`).
const ASSET_LIST_URL = 'http://127.0.0.1:4202'

// The workbench with the fixture of a list of images (`--image-list`).
const IMAGE_LIST_URL = 'http://127.0.0.1:4205'
// The workbench with the sample product and the wish box adapter, for the test of the stage fit (`--stage-fit`).
const STAGE_FIT_URL = 'http://127.0.0.1:4201'

// The workbench with the sample product, the fake install, the fake registry, and the wish box adapter (`--agent-packages`).
const AGENT_PACKAGES_URL = 'http://127.0.0.1:4204'

// The workbench with the fixture of a script that declares a secret, and its own secret store (`--secrets`).
const SECRETS_URL = 'http://127.0.0.1:4206'

// The workbench with the fixture of project views (`--project-views`).
const PROJECT_VIEWS_URL = 'http://127.0.0.1:4207'

// The workbench with the fixture of the status of a task (`--tasks`). Each spec of the project starts its own server.
const TASKS_URL = 'http://127.0.0.1:4208'

const server = (command: string, url: string, timeout?: number) => ({
  name: command.replace(/^node scripts\/e2e-server\.ts\s*(--)?/, '') || 'workbench',
  command,
  url,
  reuseExistingServer: false,
  // The output of each server goes to the log of the run, with the name of the server as prefix.
  stdout: 'pipe' as const,
  stderr: 'pipe' as const,
  ...(timeout === undefined ? {} : { timeout }),
  gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 10_000 },
})

// The workbenches run on the computer of the test runner, from the real start script.
const servers = [
  server('node scripts/e2e-server.ts', WORKBENCH_URL),
  server('node scripts/e2e-server.ts --product', PRODUCT_URL),
  server('node scripts/e2e-server.ts --run', RUN_URL),
  server('node scripts/e2e-server.ts --list', LIST_URL),
  server('node scripts/e2e-server.ts --scripts', SCRIPTS_URL),
  server('node scripts/e2e-server.ts --stage-send', STAGE_SEND_URL),
  server('node scripts/e2e-server.ts --refs', REFS_URL),
  server('node scripts/e2e-server.ts --refs-write', REFS_WRITE_URL, 20_000),
  server('node scripts/e2e-server.ts --bytes', BYTES_URL),
  server('node scripts/e2e-server.ts --import', IMPORT_URL),
  server('node scripts/e2e-server.ts --agent-ring', AGENT_RING_URL),
  server('node scripts/e2e-server.ts --write-tools', WRITE_TOOLS_URL),
  server('node scripts/e2e-server.ts --wish-box', WISH_BOX_URL),
  server('node scripts/e2e-server.ts --type-panel', TYPE_PANEL_URL),
  server('node scripts/e2e-server.ts --asset-list', ASSET_LIST_URL),
  server('node scripts/e2e-server.ts --image-list', IMAGE_LIST_URL),
  server('node scripts/e2e-server.ts --stage-fit', STAGE_FIT_URL),
  server('node scripts/e2e-server.ts --packages', PACKAGES_URL),
  server('node scripts/e2e-server.ts --agent-packages', AGENT_PACKAGES_URL),
  server('node scripts/e2e-server.ts --secrets', SECRETS_URL),
  server('node scripts/e2e-server.ts --project-views', PROJECT_VIEWS_URL),
]

// The servers that a project uses in addition to the server of its `baseURL`.
const MORE_SERVERS: Record<string, string[]> = {
  run: ['workbench'],
  'project-views': ['workbench'],
}

const config = defineConfig({
  // The Vitest unit tests are in src/.
  testDir: './tests',
  // One baseline for each name: the pinned image is the only browser and platform.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  // One worker: parallel pages in the shared browser make screenshots of tall sections unstable.
  workers: 1,
  // In CI, the run stops before the limit of the job (30 minutes), so the job keeps the report.
  globalTimeout: process.env.CI ? 20 * 60_000 : 0,
  // A test.only that stays in a file fails the job.
  forbidOnly: !!process.env.CI,
  // A failed test keeps a screenshot and a trace of the console and the page errors in `test-results/`.
  use: {
    screenshot: 'only-on-failure',
    trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: false },
  },
  // The job uploads the HTML report when a test fails or the job is cancelled.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  webServer: servers,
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
        baseURL: WORKBENCH_URL,
        // The browser sends its requests to loopback addresses through this connection to the test runner.
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'workbench-scripts',
      testMatch: ['workbench-scripts.spec.ts', 'workbench-scripts.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: SCRIPTS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-send',
      testMatch: 'stage-send.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: STAGE_SEND_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'product',
      testMatch: 'product.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: PRODUCT_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'list',
      testMatch: 'product-list.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: LIST_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs',
      testMatch: 'refs.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: REFS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-write',
      testMatch: 'refs-write.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: REFS_WRITE_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-play',
      testMatch: 'refs-play.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: REFS_WRITE_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'refs-fault',
      testMatch: 'refs-fault.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: REFS_WRITE_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'bytes',
      testMatch: ['bytes.guide.spec.ts', 'images.guide.spec.ts', 'assets.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: BYTES_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'import',
      testMatch: ['import-files.guide.spec.ts', 'import.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: IMPORT_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'agent-ring',
      testMatch: 'agent-ring.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: AGENT_RING_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'write-tools',
      testMatch: 'write-tools.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: WRITE_TOOLS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'wish-box',
      testMatch: 'wish-box.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: WISH_BOX_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-fit',
      testMatch: 'stage-fit.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: STAGE_FIT_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'type-panel',
      testMatch: 'type-panel.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: TYPE_PANEL_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'asset-list',
      testMatch: ['asset-list.guide.spec.ts', 'asset-list.limit.guide.spec.ts', 'assets-section.limit.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: ASSET_LIST_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'image-list',
      testMatch: ['image-list.guide.spec.ts', 'image-list.limit.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: IMAGE_LIST_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'packages',
      testMatch: 'packages.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: PACKAGES_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'secrets',
      testMatch: ['secrets.guide.spec.ts', 'link-retry.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: SECRETS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'agent-packages',
      testMatch: 'agent-packages.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: AGENT_PACKAGES_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-views',
      testMatch: 'project-views.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: PROJECT_VIEWS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-views-files',
      testMatch: 'project-views-files.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: PROJECT_VIEWS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'tasks',
      testMatch: 'tasks.*.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: TASKS_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'run',
      testMatch: 'run.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'scripts',
      testMatch: 'scripts.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'reload',
      testMatch: 'reload.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'reload-faults',
      testMatch: 'reload-faults.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'code',
      testMatch: 'code.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'order',
      testMatch: 'order-enabled.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: RUN_URL,
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
  ],
})

// A run starts only the servers that it needs. See scripts/e2e-server-selection.ts.
const names = serverNames(
  process.argv,
  process.env,
  (config.projects ?? []).map((project) => ({
    name: project.name ?? '',
    servers: [
      ...servers.filter((entry) => entry.url === project.use?.baseURL).map((entry) => entry.name),
      ...(MORE_SERVERS[project.name ?? ''] ?? []),
    ],
  })),
)

export default {
  ...config,
  webServer: servers.filter((entry) => names === undefined || names.includes(entry.name)),
}
