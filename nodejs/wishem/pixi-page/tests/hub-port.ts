// `playwright.config.ts` sets the variable before it loads a spec file.
const { hub } = JSON.parse(process.env.WISHEM_E2E_PORTS ?? '{}') as { hub?: number }
if (hub === undefined) {
  throw new Error('no port for the construct. Run the tests with the "test:ui" script.')
}

/**
 * The port of the construct of this run.
 */
export const HUB_PORT = hub
