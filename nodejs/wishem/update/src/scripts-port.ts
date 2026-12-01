import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import type { Hub, HubEvent, SubmitResult } from '@thrashplay/wishem-hub'
import { changedScripts, type ScriptSet } from '@thrashplay/wishem-scripts'
import type { ScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_RELOAD, UPDATE_RELOAD_FAILED, UPDATE_RESUME, UPDATE_START } from './update.js'

export const SCRIPTS_ID = 'scripts'

export type ReloadResult =
  { ok: true; version: number; changed: readonly string[] } | Extract<SubmitResult, { ok: false }>

export interface ScriptsPort {
  /** Calls the listener for each fault with a new `seq`. Returns a function that removes the listener. */
  onFault(listener: (fault: ScriptFault) => void): () => void
  /** Adds the set to the library and sends `update/reload`. It comes after `update/start` in the record. */
  reload(set: ScriptSet): Promise<ReloadResult>
  /** Sends `update/reload-failed`. It comes after `update/start` in the record. */
  reloadFailed(message: string): Promise<SubmitResult>
  /**
   * Sends `update/reload` for a version that a host added to its own library. It comes after `update/start` in the record.
   * The port keeps the version and the digest as the last load. After a rewind, a port with no library uses that load.
   */
  reloaded(version: number, digest: string, changed: readonly string[]): Promise<ReloadResult>
  close(): void
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export interface AttachScriptsOptions {
  /** Listens from before `update/start`, so it sees a fault of the start. */
  onFault?: (fault: ScriptFault) => void
  /** The library of `createUpdate`. Default: none, so `reload` is refused. */
  library?: ScriptLibrary
}

const ignore = (): void => undefined

/**
 * Attaches the input subsystem `scripts` to a running hub and sends `update/start`.
 * While the part `update` holds a fault, it pauses a running part `time`. After a rewind or a resume that leaves
 * `begun` `false` and no fault, it sends `update/start` again. Throws when the hub is not running or has no update subsystem.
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
  /** The count of `update/start` inputs of the port that the hub has not applied or refused. */
  let pendingStarts = 0
  const { library } = options
  /** The message of the last load, when it failed. */
  let failure: string | null = null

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
    pendingStarts++
    port.submit({ type: UPDATE_START }).then(
      (result) => {
        if (!result.ok) {
          pendingStarts = Math.max(0, pendingStarts - 1)
          notify(refused(result))
        }
      },
      () => {
        pendingStarts = Math.max(0, pendingStarts - 1)
      },
    )
  }

  /** The last version and digest that `reloaded` sent. */
  let lastLoad: { readonly version: number; readonly digest: string } | undefined

  const sendReload = (version: number, digest: string) =>
    port.submit({ type: UPDATE_RELOAD, payload: { version, digest } })

  /** The last load that `reloaded` kept, or the last version of the library. */
  const latestLoad = (): { readonly version: number; readonly digest: string } | undefined =>
    lastLoad ??
    (library === undefined ? undefined : (
      { version: library.latest, digest: (library.get(library.latest) as ScriptSet).digest }
    ))

  /** After a rewind: sends the code of the last load again. */
  const restore = (part: UpdatePart) => {
    const latest = latestLoad()
    if (latest === undefined && failure === null) {
      return
    }
    const differs = latest !== undefined && part.version !== latest.version
    if (failure === null) {
      if (latest !== undefined && (differs || part.reloadError !== null)) {
        void sendReload(latest.version, latest.digest).then(ignore, ignore)
      }
      return
    }
    if (latest !== undefined && differs) {
      void sendReload(latest.version, latest.digest).then(ignore, ignore)
    }
    if (differs || part.reloadError?.message !== failure) {
      void port.submit({ type: UPDATE_RELOAD_FAILED, payload: { message: failure } }).then(ignore, ignore)
    }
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
    if (event.type !== 'applied') {
      return
    }
    const { input } = event
    if (input.type === UPDATE_START && input.source === SCRIPTS_ID && pendingStarts > 0) {
      pendingStarts--
    }
    const rewound = input.type === 'hub/rewind'
    const resumed =
      input.type === UPDATE_RESUME ||
      (input.type === 'time/set-running' && isRecord(input.payload) && input.payload.running === true)
    if (rewound) {
      restore(part)
    }
    if ((rewound || resumed) && !part.begun && fault === null && pendingStarts === 0) {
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
  const reloaded = async (version: number, digest: string, changed: readonly string[]): Promise<ReloadResult> => {
    lastLoad = { version, digest }
    failure = null
    const result = await sendReload(version, digest)
    return result.ok ? { ok: true, version, changed } : result
  }
  return {
    onFault: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    reload: async (set) => {
      if (library === undefined) {
        return {
          ok: false,
          reason: 'invalid',
          problems: [{ message: 'The scripts port has no library.' }],
        }
      }
      const changed = changedScripts(library.get(library.latest) as ScriptSet, set)
      const version = changed.length === 0 ? library.latest : library.add(set)
      return reloaded(version, (library.get(version) as ScriptSet).digest, changed)
    },
    reloaded,
    reloadFailed: (message) => {
      failure = message
      return port.submit({ type: UPDATE_RELOAD_FAILED, payload: { message } })
    },
    close: () => {
      unsubscribe()
      port.close()
    },
  }
}
