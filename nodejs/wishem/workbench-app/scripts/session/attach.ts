import type { Port } from '@thrashplay/wishem-hub'
import type { SessionLog } from '@thrashplay/wishem-host-nodejs/session-log'
import { classifyInput, type SourceRoles } from './classify.ts'

/**
 * Subscribes to `applied` events of the port and appends the actions of each input to the log.
 * A classifier throw prints one line and skips that input. Gives the function that unsubscribes.
 */
export const attachSessionLog = (
  port: Port,
  log: SessionLog,
  roles: SourceRoles,
  print: (line: string) => void = console.error,
): (() => void) => {
  let before = port.read()
  return port.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const after = port.read()
    const earlier = before
    before = after
    try {
      for (const action of classifyInput(event.input, earlier, after, log.actions(), roles)) {
        log.append(action)
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      print(`wishem: the session log skipped the input ${String(event.input.seq)} (${reason})`)
    }
  })
}
