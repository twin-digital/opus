import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import type { Hub, HubEvent, SubmitResult } from '@thrashplay/wishem-hub'
import type { ScriptFault, UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_START } from './update.js'

export const SCRIPTS_ID = 'scripts'

export interface ScriptsPort {
  /** Calls the listener for each fault with a new `seq`. Returns a function that removes the listener. */
  onFault(listener: (fault: ScriptFault) => void): () => void
  close(): void
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export interface AttachScriptsOptions {
  /** Listens from before `update/start`, so it sees a fault of the start. */
  onFault?: (fault: ScriptFault) => void
}

const ignore = (): void => undefined

/**
 * Attaches the input subsystem `scripts` to a running hub and sends `update/start`.
 * While the part `update` holds a fault, it pauses the time. Throws when the hub is not running or has no update subsystem.
 * The option `onFault` is a listener that exists before `update/start`.
 */
export const attachScripts = (hub: Hub, options: AttachScriptsOptions = {}): ScriptsPort => {
  if (hub.status !== 'running') {
    throw new Error('The hub is not running.')
  }
  if (!(UPDATE_ID in hub.read())) {
    throw new Error(`The hub has no subsystem "${UPDATE_ID}".`)
  }
  const port = hub.attach({ id: SCRIPTS_ID, kind: 'input' })
  const listeners = new Set<(fault: ScriptFault) => void>()
  if (options.onFault !== undefined) {
    listeners.add(options.onFault)
  }
  const seen = new Set<number>()
  let pausing = false
  let starting = false

  const notify = (fault: ScriptFault) => {
    for (const listener of [...listeners]) {
      try {
        listener(fault)
      } catch {
        // A listener must not stop the port.
      }
    }
  }

  const refused = (result: Extract<SubmitResult, { ok: false }>): ScriptFault => ({
    script: UPDATE_ID,
    event: UPDATE_START,
    entity: '',
    component: '',
    message: result.problems.map((problem) => problem.message).join('; ') || result.reason,
    seq: hub.seq,
  })

  const start = () => {
    starting = true
    port
      .submit({ type: UPDATE_START })
      .then((result) => {
        if (!result.ok) {
          notify(refused(result))
        }
      }, ignore)
      .finally(() => {
        starting = false
      })
  }

  const pause = () => {
    pausing = true
    port
      .submit(timeInputs.setRunning(false))
      .then(ignore, ignore)
      .finally(() => {
        pausing = false
      })
  }

  const check = (event: HubEvent) => {
    const state = port.read()
    const part = state[UPDATE_ID] as UpdatePart | undefined
    if (part === undefined) {
      return
    }
    const { fault } = part
    if (fault !== null && !seen.has(fault.seq)) {
      seen.add(fault.seq)
      notify(fault)
    }
    const time = state[TIME_ID]
    if (fault !== null && isRecord(time) && time.running === true && !pausing) {
      pause()
    }
    if (
      event.type === 'applied' &&
      event.input.type === 'time/set-running' &&
      isRecord(event.input.payload) &&
      event.input.payload.running === true &&
      !part.begun &&
      !starting
    ) {
      start()
    }
  }

  const initial = (hub.read()[UPDATE_ID] as UpdatePart).fault
  if (initial !== null) {
    seen.add(initial.seq)
  }
  const unsubscribe = port.subscribe((event) => {
    if (event.type === 'applied') {
      check(event)
    }
  })
  start()
  return {
    onFault: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    close: () => {
      unsubscribe()
      port.close()
    },
  }
}
