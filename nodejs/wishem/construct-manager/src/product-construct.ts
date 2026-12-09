import type { IncomingMessage, ServerResponse } from 'node:http'
import { createTime, startClock } from '@thrashplay/wishem-clock'
import type { Clock, ClockTimer } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, TASKS_RESTORE } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { withBytes } from '@thrashplay/wishem-host-nodejs/bytes-handler'
import { serveHub } from '@thrashplay/wishem-host-nodejs/serve-hub'
import { createHub } from '@thrashplay/wishem-hub'
import type { Checkpoint, Hub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { inLoadedScript } from '@thrashplay/wishem-scripts/script-errors'
import {
  attachScripts,
  attachTaskRunner,
  createTasks,
  createUpdate,
  UPDATE_ID,
  UPDATE_START,
} from '@thrashplay/wishem-update'
import type {
  ScriptFault,
  ScriptLibrary,
  ScriptsPort,
  TaskExecutor,
  TaskRunner,
  UpdatePart,
  WaitingScript,
} from '@thrashplay/wishem-update'
import { CONSTRUCT_MANAGER_ID } from './ids.js'

const DEFAULT_STEP_MS = 50

/**
 * Reads the bytes of a hash of the product. Gives `undefined` for no bytes.
 */
export type ReadBytes = (hash: string) => Promise<Uint8Array | undefined>

export interface ProductConstructOptions {
  /**
   * The ID in the construct list.
   */
  id: string
  model: Model
  /**
   * The scripts of the product. With this option, `update/start` is the first input. Default: none.
   */
  scripts?: readonly LoadedScript[]
  /**
   * The sets of scripts of the process, with the same effect as `scripts`. Not with `scripts`.
   */
  library?: ScriptLibrary
  /**
   * Starts the watch of the scripts. Called one time right after `attachScripts` (after the hold of the start).
   * `close()` of the construct closes the watch. Default: no watch.
   */
  startWatch?: (port: ScriptsPort) => Promise<{ close(): void }>
  /**
   * For tests: the start waits for this promise before `update/start`.
   */
  holdScriptsStart?: Promise<void>
  /**
   * Gets each fault line and each wait line. Default: `console.error`.
   */
  onFaultLine?: (line: string) => void
  /**
   * The first `running` value of the part `time`.
   */
  running: boolean
  /**
   * Gets the IDs of the subsystems that the clients of the link hold, after each attach and each detach.
   * The clock and the scripts do not count. Default: none.
   */
  onLinkSubsystems?: (ids: readonly string[]) => void
  /**
   * Runs the code of each task. With it, the construct attaches the task runner before `update/start`, and a task
   * can add byte entries with `ProductConstruct.tasks.addBytes`. Default: no task runner.
   */
  execute?: TaskExecutor
  /**
   * The entries of the byte index. With it, the construct has the part `bytes`, and its store checks each hash. Default: no byte index.
   */
  bytes?: ByteIndexPart
  /**
   * Reads the bytes of a hash. With it, `/bytes/<hash>` on the port of the link answers each hash of the part `bytes`. Default: no bytes.
   */
  readBytes?: ReadBytes
  /**
   * The port of the link. Default 0: the system selects a free port.
   */
  port?: number
  /**
   * Gives the server of the link each request that does not open a WebSocket. Default: status 404.
   * A handler that throws or rejects gives status 500.
   */
  handleRequest?: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
  /**
   * Default 50.
   */
  stepMs?: number
  /**
   * Default `true`. With `false`, no clock starts.
   */
  clock?: boolean
  /**
   * For tests. Default: `setInterval` and `Date.now`.
   */
  timer?: ClockTimer
  now?: () => number
  onError?: (error: unknown) => void
}

export interface ProductConstruct {
  readonly id: string
  /**
   * For example `ws://127.0.0.1:41377/link`.
   */
  readonly linkUrl: string
  /**
   * For example `http://127.0.0.1:41377`.
   */
  readonly url: string
  readonly hub: Hub
  /**
   * The task runner. Set with the option `execute`.
   */
  readonly tasks?: TaskRunner
  /**
   * Stops the clock, and stops the hub through the server, which closes each link and releases the port. Gives the same promise on each call.
   */
  close(): Promise<void>
}

export interface ProductHubOptions {
  model: Model
  scripts?: readonly LoadedScript[]
  library?: ScriptLibrary
  running: boolean
  /**
   * The entries of the part `bytes`. Default: no byte index.
   */
  bytes?: ByteIndexPart
  stepMs?: number
  onError?: (error: unknown) => void
  /**
   * The hub starts with this state and sequence number, and replays nothing.
   * The state has one key for each part. The record starts here.
   */
  from?: Checkpoint
}

export interface ProductClockOptions {
  stepMs?: number
  timer?: ClockTimer
  now?: () => number
}

/**
 * Makes a hub, not started, with the parts `time`, `update`, `store`, and `tasks`, and with `bytes` after `time` when `bytes` is set. Only the source `construct-manager` can rewind it.
 */
export const createProductHub = (options: ProductHubOptions): Hub => {
  const stepMs = options.stepMs ?? DEFAULT_STEP_MS
  const byteIndex = options.bytes === undefined ? undefined : 'bytes'
  const update = createUpdate({
    store: createStore({ model: options.model, ...(byteIndex === undefined ? {} : { byteIndex }) }),
    ...(byteIndex === undefined ? {} : { byteIndex }),
    ...(options.scripts === undefined ? {} : { scripts: options.scripts }),
    ...(options.library === undefined ? {} : { library: options.library }),
    inScript: inLoadedScript,
  })
  return createHub({
    subsystems: [
      createTime({ running: options.running, stepMs }),
      ...(options.bytes === undefined ? [] : [createByteIndex({ id: 'bytes', entries: options.bytes })]),
      ...update,
      createTasks({ inputs: update[0].inputs }),
    ],
    rewindSources: [CONSTRUCT_MANAGER_ID],
    ...(options.from === undefined ? {} : { record: { start: options.from, inputs: [] } }),
    ...(options.onError === undefined ? {} : { onError: options.onError }),
  })
}

/**
 * The line of a fault, for example `the script Count failed at the event time/advance: boom`.
 */
export const faultLine = (fault: ScriptFault): string =>
  `the script ${fault.script} failed at the event ${fault.event}: ${fault.message}`

/**
 * The line of a wait, for example `the script Color waits for the field fld_1 of the prop "phase"`.
 */
export const waitLine = (item: WaitingScript): string =>
  `the script ${item.script} waits for ${item.missing
    .map(({ prop, field }) => `the field ${field} of the prop "${prop}"`)
    .join(', ')}`

/**
 * Gives a hub whose ports do not send `update/start` to a part `update` that has begun.
 */
const withoutSecondStart = (hub: Hub): Hub => {
  const wrapped = Object.create(hub) as Hub
  wrapped.attach = (subsystem) => {
    const port = hub.attach(subsystem)
    const submit = port.submit.bind(port)
    port.submit = (input) =>
      input.type === UPDATE_START && (hub.read()[UPDATE_ID] as UpdatePart).begun ?
        Promise.resolve({ ok: true, seq: hub.seq })
      : submit(input)
    return port
  }
  return wrapped
}

/**
 * Sends `update/start`, and gives each fault and each new wait to `onLine`. Pauses the time while a fault is held.
 * With `resumed`, a part `update` that has begun gets no `update/start`.
 */
export const attachScriptsWithLines = (
  hub: Hub,
  onLine: (line: string) => void,
  library?: ScriptLibrary,
  options: { resumed?: boolean } = {},
): ScriptsPort => {
  return attachScripts(options.resumed === true ? withoutSecondStart(hub) : hub, {
    onFault: (fault) => {
      onLine(faultLine(fault))
    },
    onWait: (item) => {
      onLine(waitLine(item))
    },
    ...(library === undefined ? {} : { library }),
  })
}

/**
 * Starts a clock on a running hub. Throws when the clock cannot start, and then holds no port and no timer.
 */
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
 * Gives a hub that forwards each member of `hub`, and reports the IDs that `attach` holds.
 */
const trackAttaches = (hub: Hub, onChange: (ids: readonly string[]) => void): Hub => {
  const ids = new Set<string>()
  const tracked = Object.create(hub) as Hub
  tracked.attach = (subsystem) => {
    const port = hub.attach(subsystem)
    const close = port.close.bind(port)
    ids.add(subsystem.id)
    onChange([...ids])
    port.close = () => {
      close()
      if (ids.delete(subsystem.id)) {
        onChange([...ids])
      }
    }
    return port
  }
  return tracked
}

const closeWatch = async (watch: Promise<{ close(): void }> | undefined): Promise<void> => {
  try {
    ;(await watch)?.close()
  } catch {
    // The start of the watch failed. `onError` got the error.
  }
}

/**
 * Starts a hub with the parts `time`, `update`, `store`, and `tasks`, and `bytes` after `time` with the option `bytes`. The update subsystem runs the scripts.
 * With `scripts`, `update/start` is the first input, and a fault gives one line to `onFaultLine` and pauses the time.
 * A new wait of a script gives one line to `onFaultLine` and does not pause the time.
 * Serves the link on the port `port` (default: a port that the system selects), and starts a clock unless `clock` is `false`.
 * Only the source `construct-manager` can rewind the hub.
 * Rejects with the error of a step, and then holds no port and no timer.
 */
export const startProductConstruct = async (options: ProductConstructOptions): Promise<ProductConstruct> => {
  const hub = createProductHub(options)
  const { readBytes, handleRequest } = options
  const { onLinkSubsystems } = options
  const server = await serveHub(onLinkSubsystems === undefined ? hub : trackAttaches(hub, onLinkSubsystems), {
    port: options.port ?? 0,
    refusedInputs: [TASKS_RESTORE],
    ...(readBytes === undefined ?
      handleRequest === undefined ?
        {}
      : { handleRequest }
    : {
        handleRequest: withBytes(
          [{ entries: () => hub.read().bytes as ByteIndexPart | undefined, read: readBytes }],
          handleRequest,
        ),
      }),
  })

  let clock: { stop(): void } | undefined
  let scriptsPort: ScriptsPort | undefined
  let runner: TaskRunner | undefined
  let watch: Promise<{ close(): void }> | undefined
  const onFaultLine =
    options.onFaultLine ??
    ((line: string) => {
      console.error(line)
    })
  const startScripts = () => {
    // The runner attaches to the raw hub, before `update/start`, so a task on `start` runs one time.
    if (options.execute !== undefined) {
      runner = attachTaskRunner(hub, { execute: options.execute, onLine: onFaultLine })
    }
    if (options.scripts !== undefined || options.library !== undefined) {
      scriptsPort = attachScriptsWithLines(hub, onFaultLine, options.library)
      if (options.startWatch !== undefined) {
        watch = options.startWatch(scriptsPort)
        watch.catch((error: unknown) => {
          options.onError?.(error)
        })
      }
    }
    if (options.clock !== false) {
      clock = startProductClock(hub, options)
    }
  }
  let held: Promise<void> | undefined

  try {
    // Same continuation as the listen of `serveHub`: no client sends an input before `update/start`.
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
    await closeWatch(watch)
    scriptsPort?.close()
    runner?.close()
    await server.close()
    throw error
  }

  let closing: Promise<void> | undefined

  return {
    id: options.id,
    linkUrl: server.linkUrl,
    url: server.url,
    hub,
    get tasks() {
      return runner
    },
    close: () => {
      closing ??= (async () => {
        try {
          await held?.catch(() => undefined)
          await closeWatch(watch)
          scriptsPort?.close()
          runner?.close()
          clock?.stop()
        } finally {
          await server.close()
        }
      })()
      return closing
    },
  }
}
