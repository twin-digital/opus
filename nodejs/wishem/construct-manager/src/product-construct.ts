import type { IncomingMessage, ServerResponse } from 'node:http'
import { createTime, startClock } from '@thrashplay/wishem-clock'
import type { Clock, ClockTimer } from '@thrashplay/wishem-clock'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { serveHub } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { attachScripts, createUpdate } from '@thrashplay/wishem-update'
import type { NativeBehavior, ScriptFault, ScriptsPort } from '@thrashplay/wishem-update'
import { CONSTRUCT_MANAGER_ID } from './ids.js'

const DEFAULT_STEP_MS = 50

export interface ProductConstructOptions {
  /** The ID in the construct list. */
  id: string
  model: Model
  /** The native behaviors of the product, run in each tick. Default: none. */
  behaviors?: readonly NativeBehavior[]
  /** The scripts of the product. With this option, `update/start` is the first input. Default: none. */
  scripts?: readonly LoadedScript[]
  /** For tests: the start waits for this promise before `update/start`. */
  holdScriptsStart?: Promise<void>
  /** Gets each fault line. Default: `console.error`. */
  onFaultLine?: (line: string) => void
  /** The first `running` value of the part `time`. */
  running: boolean
  /** The port of the link. Default 0: the system selects a free port. */
  port?: number
  /**
   * Gives the server of the link each request that does not open a WebSocket. Default: status 404.
   * A handler that throws or rejects gives status 500.
   */
  handleRequest?: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
  /** Default 50. */
  stepMs?: number
  /** For tests. Default: `setInterval` and `Date.now`. */
  timer?: ClockTimer
  now?: () => number
  onError?: (error: unknown) => void
}

export interface ProductConstruct {
  readonly id: string
  /** For example `ws://127.0.0.1:41377/link`. */
  readonly linkUrl: string
  /** For example `http://127.0.0.1:41377`. */
  readonly url: string
  readonly hub: Hub
  /** Stops the clock, and stops the hub through the server, which closes each link and releases the port. Gives the same promise on each call. */
  close(): Promise<void>
}

export interface ProductHubOptions {
  model: Model
  scripts?: readonly LoadedScript[]
  behaviors?: readonly NativeBehavior[]
  running: boolean
  stepMs?: number
  onError?: (error: unknown) => void
}

export interface ProductClockOptions {
  stepMs?: number
  timer?: ClockTimer
  now?: () => number
}

/** Makes a hub, not started, with the parts `time`, `update`, and `store`. Only the source `construct-manager` can rewind it. */
export const createProductHub = (options: ProductHubOptions): Hub => {
  const stepMs = options.stepMs ?? DEFAULT_STEP_MS
  const update = createUpdate({
    store: createStore({ model: options.model }),
    ...(options.scripts === undefined ? {} : { scripts: options.scripts }),
    behaviors: options.behaviors ?? [],
  })
  return createHub({
    subsystems: [createTime({ running: options.running, stepMs }), ...update],
    rewindSources: [CONSTRUCT_MANAGER_ID],
    ...(options.onError === undefined ? {} : { onError: options.onError }),
  })
}

/** The line of a fault, for example `the script Count failed at the event time/advance: boom`. */
export const faultLine = (fault: ScriptFault): string =>
  `the script ${fault.script} failed at the event ${fault.event}: ${fault.message}`

/** Sends `update/start`, and gives each fault to `onLine`. Pauses the time while a fault is held. */
export const attachScriptsWithLines = (hub: Hub, onLine: (line: string) => void): ScriptsPort => {
  const port = attachScripts(hub)
  port.onFault((fault) => {
    onLine(faultLine(fault))
  })
  return port
}

/** Starts a clock on a running hub. Throws when the clock cannot start, and then holds no port and no timer. */
export const startProductClock = (hub: Hub, options: ProductClockOptions = {}): { stop(): void } => {
  const clockPort = hub.attach({ id: 'clock', kind: 'input' })
  let clock: Clock
  try {
    clock = startClock(clockPort, {
      stepMs: options.stepMs ?? DEFAULT_STEP_MS,
      ...(options.timer === undefined ? {} : { timer: options.timer }),
      ...(options.now === undefined ? {} : { now: options.now }),
    })
  } catch (error) {
    clockPort.close()
    throw error
  }
  return {
    stop: () => {
      clock.stop()
      clockPort.close()
    },
  }
}

/**
 * Starts a hub with the parts `time`, `update`, and `store`. The update subsystem runs the scripts and the behaviors.
 * With `scripts`, `update/start` is the first input, and a fault gives one line to `onFaultLine` and pauses the time.
 * Serves the link on the port `port` (default: a port that the system selects), and starts a clock.
 * Only the source `construct-manager` can rewind the hub.
 * Rejects with the error of a step, and then holds no port and no timer.
 */
export const startProductConstruct = async (options: ProductConstructOptions): Promise<ProductConstruct> => {
  const hub = createProductHub(options)
  const server = await serveHub(hub, {
    port: options.port ?? 0,
    ...(options.handleRequest === undefined ? {} : { handleRequest: options.handleRequest }),
  })

  let clock: { stop(): void } | undefined
  let scriptsPort: ScriptsPort | undefined
  const onFaultLine =
    options.onFaultLine ??
    ((line: string) => {
      console.error(line)
    })
  const startScripts = () => {
    if (options.scripts !== undefined) {
      scriptsPort = attachScriptsWithLines(hub, onFaultLine)
    }
    clock = startProductClock(hub, options)
  }
  let held: Promise<void> | undefined

  try {
    hub.start()
    if (options.holdScriptsStart === undefined) {
      startScripts()
    } else {
      held = options.holdScriptsStart.then(startScripts)
      held.catch((error: unknown) => {
        options.onError?.(error)
      })
    }
  } catch (error) {
    scriptsPort?.close()
    await server.close()
    throw error
  }

  let closing: Promise<void> | undefined

  return {
    id: options.id,
    linkUrl: server.linkUrl,
    url: server.url,
    hub,
    close: () => {
      closing ??= (async () => {
        try {
          await held?.catch(() => undefined)
          scriptsPort?.close()
          clock?.stop()
        } finally {
          await server.close()
        }
      })()
      return closing
    },
  }
}
