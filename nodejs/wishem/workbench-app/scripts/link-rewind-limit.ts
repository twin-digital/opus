const DEFAULT_LIMIT_MS = 10_000

/**
 * The limit of each wait of `link-rewind.ts` in milliseconds. `WISHEM_LINK_REWIND_LIMIT_MS` sets it for the tests.
 */
export const limitFrom = (env: NodeJS.ProcessEnv): number => Number(env.WISHEM_LINK_REWIND_LIMIT_MS ?? DEFAULT_LIMIT_MS)
