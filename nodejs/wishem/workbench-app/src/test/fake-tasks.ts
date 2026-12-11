import type { ModelSubsystem } from '@thrashplay/wishem-hub'

/**
 * The input type of `fakeTasks`: the payload replaces the whole part.
 */
export const SET_TASKS = 'tasks/test-set'

/**
 * A stand-in for the subsystem `tasks` of the update package.
 */
export const fakeTasks = (): ModelSubsystem<Record<string, unknown>> => ({
  id: 'tasks',
  inputs: [SET_TASKS],
  initial: {},
  apply: (_part, input) => input.payload as Record<string, unknown>,
})
