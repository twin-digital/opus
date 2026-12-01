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
  /** True from the submit of a pause until the hub applies or refuses it. */
  let pausing = false
  /** True from the submit of `update/start` until the hub applies or refuses it. */
  let starting = false
  /** True when a rewind or a resume needed `update/start` while `starting` was true. */
  let restart = false
  /** The count of the rewinds that the hub applied. */
  let rewinds = 0
  const { library } = options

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

  const current = () => port.read()[UPDATE_ID] as UpdatePart

  /** The hub applies `update/start` or refuses it in the turn of the submit. A refusal settles after that turn. */
  const start = () => {
    starting = true
    restart = false
    port.submit({ type: UPDATE_START }).then(
      (result) => {
        if (result.ok) {
          return
        }
        starting = false
        notify(refused(result))
        const part = current()
        if (restart && !part.begun && part.fault === null) {
          start()
        }
      },
      () => {
        starting = false
      },
    )
  }

  interface Code {
    readonly load: { readonly version: number; readonly digest: string } | undefined
    /** The message of the last load, when it failed. */
    readonly failure: string | null
  }

  /** The code of the last load that the hub accepted. */
  let accepted: Code = { load: undefined, failure: null }
  /** The code of a load in flight. The port restores it until the hub refuses it. */
  let attempt: Code | undefined
  const code = () => attempt ?? accepted

  const sendReload = (version: number, digest: string) =>
    port.submit({ type: UPDATE_RELOAD, payload: { version, digest } })

  /** The last load of the port, or the last version of the library. */
  const latestLoad = (): Code['load'] =>
    code().load ??
    (library === undefined ? undefined : (
      { version: library.latest, digest: (library.get(library.latest) as ScriptSet).digest }
    ))

  /** After a rewind: sends the code of the last load again. */
  const restore = (part: UpdatePart) => {
    const latest = latestLoad()
    const { failure } = code()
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

  /**
   * Sends a load. The port restores its code until the hub refuses it. After a refusal, the port restores the code
   * that the hub accepted, and sends it again when a rewind applied meanwhile.
   */
  const load = async <T extends SubmitResult>(next: Code, send: () => Promise<T>): Promise<T> => {
    const mark = rewinds
    attempt = next
    const settle = (ok: boolean) => {
      if (ok) {
        accepted = next
      }
      if (attempt !== next) {
        return
      }
      attempt = undefined
      if (!ok && rewinds !== mark) {
        restore(current())
      }
    }
    try {
      const result = await send()
      settle(result.ok)
      return result
    } catch (error) {
      settle(false)
      throw error
    }
  }

  /** The hub applies the pause in the turn of the submit. The hub never refuses it while it runs. */
  const pause = () => {
    pausing = true
    const release = () => {
      pausing = false
    }
    port.submit(timeInputs.setRunning(false)).then((result) => {
      if (!result.ok) {
        release()
      }
    }, release)
  }

  const check = (event: HubEvent) => {
    const state = port.read()
    const part = state[UPDATE_ID] as UpdatePart | undefined
    if (part === undefined) {
      return
    }
    if (event.type !== 'applied') {
      return
    }
    const { input } = event
    const paused = input.type === 'time/set-running' && isRecord(input.payload) && input.payload.running === false
    if (input.source === SCRIPTS_ID && input.type === UPDATE_START) {
      starting = false
      restart = false
    }
    if (input.source === SCRIPTS_ID && paused) {
      pausing = false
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
    const rewound = input.type === 'hub/rewind'
    const resumed =
      input.type === UPDATE_RESUME ||
      (input.type === 'time/set-running' && isRecord(input.payload) && input.payload.running === true)
    if (rewound) {
      rewinds++
      restore(part)
    }
    if ((rewound || resumed) && !part.begun && fault === null) {
      if (starting) {
        restart = true
      } else {
        start()
      }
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
    const result = await load({ load: { version, digest }, failure: null }, () => sendReload(version, digest))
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
    reloadFailed: (message) =>
      load({ load: code().load, failure: message }, () =>
        port.submit({ type: UPDATE_RELOAD_FAILED, payload: { message } }),
      ),
    close: () => {
      unsubscribe()
      port.close()
    },
  }
}
