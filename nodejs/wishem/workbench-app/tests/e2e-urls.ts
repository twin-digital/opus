/**
 * The servers of the browser tests. A name is the mode of `scripts/e2e-server.ts`, or `workbench` for no mode.
 */
export const E2E_SERVERS = [
  'workbench',
  'product',
  'run',
  'list',
  'scripts',
  'stage-send',
  'refs',
  'refs-write',
  'bytes',
  'import',
  'agent-ring',
  'write-tools',
  'wish-box',
  'type-panel',
  'asset-list',
  'image-list',
  'stage-fit',
  'type-edit',
  'code-edit',
  'new-code',
  'input-map',
  'run-keys',
  'stage-keys',
  'stage-select',
  'packages',
  'agent-packages',
  'session-errors',
  'secrets',
  'project-views',
  'view-problems',
  'run-problems',
  'code-check',
  'names',
  'project-build',
  'guide-walk',
  'project-export',
  'problems',
  'bad-model',
  'problem-selection',
  'problem-filters',
  'stage-restart',
  'import-types',
  'asset-select',
  'list-filter',
  'type-list',
  'pixel-view',
  'tool-tabs',
  'image-tab',
  'generate',
  'image-history',
  'asset-actions',
] as const

export type E2eServer = (typeof E2E_SERVERS)[number]

const port = (name: E2eServer) => {
  // `playwright.config.ts` sets the variable before it loads a spec file.
  const ports = JSON.parse(process.env.WISHEM_E2E_PORTS ?? '{}') as Partial<Record<E2eServer, number>>
  const found = ports[name]
  if (found === undefined) {
    throw new Error(`no port for the server "${name}". Run the tests with the "test:ui" script.`)
  }
  return String(found)
}

/**
 * The address of the page of a server, with no final `/`.
 */
export const e2eUrl = (name: E2eServer) => `http://127.0.0.1:${port(name)}`

/**
 * The address of the link of a server.
 */
export const e2eLink = (name: E2eServer) => `ws://127.0.0.1:${port(name)}/link`
