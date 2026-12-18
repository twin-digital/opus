import { defineConfig, devices } from '@playwright/test'
import { runPorts } from '@thrashplay/wishem-browser-server/run-ports'
import { visualRunOptions } from '@thrashplay/wishem-browser-server/visual-runs'
import { E2E_SERVERS, e2eUrl, type E2eServer } from './tests/e2e-urls.ts'
import { hasListOption, listArgs, listedProjects, listOutput, serverNames } from './scripts/e2e-server-selection.ts'

const wsEndpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
if (!wsEndpoint) {
  throw new Error('WISHEM_BROWSER_WS_ENDPOINT is not set. Run the tests with the "test:ui" script.')
}

// `scripts/e2e-server.ts` serves the pages of the workbench, on ports of this run.
await runPorts(E2E_SERVERS)

// Each e2e server stops when this process ends. A worker keeps the value of the test runner.
process.env.WISHEM_E2E_RUNNER_PID ??= String(process.pid)

const server = (name: E2eServer, timeout?: number, extra = '') => {
  const url = e2eUrl(name)
  const mode = name === 'workbench' ? '' : ` --${name}`
  return {
    name,
    command: `node scripts/e2e-server.ts${mode} --port ${new URL(url).port}${extra}`,
    url,
    reuseExistingServer: false,
    // The output of each server goes to the log of the run, with the name of the server as prefix.
    stdout: 'pipe' as const,
    stderr: 'pipe' as const,
    ...(timeout === undefined ? {} : { timeout }),
    gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 10_000 },
  }
}

// The workbenches run on the computer of the test runner, from the real start script.
const servers = [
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
  server('type-edit'),
  server('code-edit'),
  server('new-code'),
  server('input-map'),
  server('run-keys'),
  server('stage-keys'),
  server('stage-select'),
  server('packages'),
  server('agent-packages'),
  server('session-errors'),
  server('secrets'),
  server('project-views'),
  server('view-problems'),
  server('run-problems'),
  server('code-check', undefined, ' --hold-code-check'),
  server('problems'),
  server('bad-model'),
  server('problem-selection'),
  server('problem-filters'),
  server('tool-tabs'),
]

// The servers that a project uses in addition to the server of its `baseURL`.
const MORE_SERVERS: Record<string, string[]> = {
  run: ['workbench'],
  'project-views': ['workbench'],
  'view-problems': ['workbench'],
  'run-problems': ['workbench'],
  'code-check': ['workbench'],
}

const config = defineConfig({
  // A run with no `CI` compares no screenshot and skips each `: screenshot` test.
  ...visualRunOptions(process.env),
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
      // Files run in name order: `scope-stage-styles` must sort after `layout` and `position`, before `stage-fit`.
      testMatch: [
        'scope-stage-styles.guide.spec.ts',
        'stage-fit.guide.spec.ts',
        'layout.guide.spec.ts',
        'position.guide.spec.ts',
      ],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-fit'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'type-edit',
      testMatch: 'type-edit.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('type-edit'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'code-edit',
      testMatch: 'code-edit.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('code-edit'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'new-code',
      testMatch: 'new-code.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('new-code'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'input-map',
      testMatch: 'input-map.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('input-map'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      // Runs on the server of `input-map` after its project, with the input map that the project left.
      name: 'input-map-gamepad',
      testMatch: 'gamepad.guide.spec.ts',
      dependencies: ['input-map'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('input-map'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'run-keys',
      testMatch: 'run-keys.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run-keys'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-keys',
      testMatch: 'stage-keys.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-keys'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-select',
      testMatch: 'stage-select.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-select'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'undo-keys',
      testMatch: 'undo-keys.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('stage-select'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'problems',
      testMatch: 'problems.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('problems'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'bad-model',
      testMatch: 'bad-model.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('bad-model'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'problem-selection',
      testMatch: 'problem-selection.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('problem-selection'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'problem-filters',
      testMatch: 'problem-filters.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('problem-filters'),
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
      testMatch: ['asset-list.guide.spec.ts', 'asset-list.limit.guide.spec.ts', 'assets-section.limit.guide.spec.ts'],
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
      name: 'session-errors',
      testMatch: 'session-errors.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('session-errors'),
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
      name: 'view-problems',
      testMatch: 'view-problems.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('view-problems'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'code-check',
      testMatch: 'code-check.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('code-check'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'run-problems',
      testMatch: 'run-problems.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run-problems'),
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
      name: 'tasks',
      testMatch: 'tasks.*.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Each test starts its own server, on its own port (`baseURL` of `tests/tasks-support.ts`).
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'run-assets',
      testMatch: 'run-assets.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Each test starts its own server, on its own port (`baseURL` of `tests/tasks-support.ts`).
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'trial-game',
      testMatch: 'trial-game.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Each test starts its own server, on its own port (`baseURL` of `tests/tasks-support.ts`).
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'task-wish',
      testMatch: 'task-wish.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The test starts its own server, on its own port (`baseURL` of `tests/tasks-support.ts`).
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'names',
      testMatch: 'names.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('names'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-build',
      testMatch: 'project-build.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('project-build'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'guide-walk',
      testMatch: 'guide-walk.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server, of the mode `--guide-walk`, on this port.
        baseURL: e2eUrl('guide-walk'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'project-export',
      testMatch: 'project-export.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server, of the mode `--project-build`, on this port.
        baseURL: e2eUrl('project-export'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'import-types',
      testMatch: 'import-image-types.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own servers, one at a time, on this port.
        baseURL: e2eUrl('import-types'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'stage-restart',
      testMatch: 'stage-restart.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('stage-restart'),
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
      name: 'live-values',
      testMatch: 'live-values.guide.spec.ts',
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
      name: 'script-problems',
      testMatch: 'script-problems.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'script-waits',
      testMatch: 'script-waits.guide.spec.ts',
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
    {
      name: 'structure',
      testMatch: 'structure.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'duplicate',
      testMatch: 'duplicate.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('run'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'asset-select',
      testMatch: 'asset-select.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('asset-select'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'asset-actions',
      testMatch: 'asset-actions.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('asset-actions'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'pixel-view',
      testMatch: 'pixel-view.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('pixel-view'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'list-filter',
      testMatch: 'list-filter.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('list-filter'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'type-list',
      testMatch: 'type-list.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('type-list'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'generate',
      testMatch: 'generate.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('generate'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'image-history',
      testMatch: 'image-history.guide.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // The spec starts its own server on this port.
        baseURL: e2eUrl('image-history'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
    {
      name: 'tool-tabs',
      testMatch: ['tabs.guide.spec.ts', 'image-tab.guide.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: e2eUrl('tool-tabs'),
        connectOptions: { wsEndpoint, exposeNetwork: '<loopback>' },
      },
    },
  ],
})

const LIST_LIMIT_MS = 30_000

// The projects of the tests of this command, or `undefined` when Playwright cannot list them.
const listProjects = () => {
  // A list starts no server.
  if (hasListOption(process.argv)) {
    return []
  }
  const output = listOutput(
    listArgs(process.argv.slice(1)),
    { ...process.env, WISHEM_E2E_SERVERS: 'none' },
    LIST_LIMIT_MS,
  )
  return output === undefined ? undefined : listedProjects(output)
}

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
  listProjects,
)

export default {
  ...config,
  webServer: servers.filter((entry) => names === undefined || names.includes(entry.name)),
}
