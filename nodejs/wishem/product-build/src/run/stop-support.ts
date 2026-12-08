import { COUNT_FIELD } from './run-build.js'
import { connectWithInput, constructPid, linkOf, pidAlive, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

export const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
export const TRIGGER = 99
export const WAIT_MS = 4_000
/**
 * The limit of the wait for the exit of `run.mjs` when the construct process must be killed (5 seconds).
 */
export const KILL_WAIT_MS = 15_000

/**
 * A script of `Count` that runs `body` when the count changes to the trigger value.
 */
export const onTrigger = (body: string) =>
  `export default { changed: ({ count }) => { if (count === ${String(TRIGGER)}) { ${body} } } }\n`

/**
 * Waits for the link line, then gives the process ID of the construct process.
 */
export const linkedConstruct = async (started: RunningProduct): Promise<number> => {
  await until(
    () => linkOf(started.output()) !== undefined,
    () => started.output(),
  )
  const pid = constructPid(started)
  if (pid === undefined) {
    throw new Error(`no construct process:\n${started.output()}`)
  }
  return pid
}

/**
 * Gives the process ID of the construct process as soon as it exists.
 */
export const earlyConstruct = async (started: RunningProduct): Promise<number> => {
  let pid: number | undefined
  await until(
    () => (pid = constructPid(started)) !== undefined,
    () => started.output(),
  )
  return pid ?? 0
}

/**
 * Sets the count of the sample component to the trigger value through the link. Does not wait for the result.
 */
export const trigger = async (started: RunningProduct) => {
  const link = await connectWithInput(linkOf(started.output()) ?? '')
  void link.ports.input
    .submit({ type: 'store/set-field', payload: { component: COUNTER, field: COUNT_FIELD, value: TRIGGER } })
    .catch(() => undefined)
}

export const waitEnded = (pid: number, started: RunningProduct) =>
  until(
    () => !pidAlive(pid),
    () => `the construct process ${String(pid)} stays:\n${started.output()}`,
    WAIT_MS,
  )
