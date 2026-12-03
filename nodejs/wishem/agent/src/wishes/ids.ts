const WISH_ID = /^wish-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The ID of the model subsystem `agent`.
 */
export const AGENT_ID = 'agent'

/**
 * The source of the inputs `agent/report`.
 */
export const AGENT_RUNNER_ID = 'agent-runner'

/**
 * True for `wish-` and a UUID in lowercase.
 */
export const isWishId = (value: string): boolean => WISH_ID.test(value)
