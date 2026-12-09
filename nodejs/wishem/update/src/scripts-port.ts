import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import { isEqual } from '@thrashplay/wishem-core'
import type { Hub, HubEvent, SubmitResult } from '@thrashplay/wishem-hub'
import { changedScripts, type ScriptSet } from '@thrashplay/wishem-scripts'
import type { ScriptLibrary } from './library.js'
import type { ScriptFault, UpdatePart, WaitingScript } from './part.js'
import { UPDATE_ID, UPDATE_RELOAD, UPDATE_RELOAD_FAILED, UPDATE_RESUME, UPDATE_START } from './update.js'

export const SCRIPTS_ID = 'scripts'

export type ReloadResult =
  { ok: true; version: number; changed: readonly string[] } | Extract<SubmitResult, { ok: false }>

export interface ScriptsPort {
  /**
   * Calls the listener for each fault with a new `seq`. Returns a function that removes the listener.
   */
  onFault(listener: (fault: ScriptFault) => void): () => void
  /**
   * Calls the listener for each new item of `waiting`: a script that starts to wait, or that waits for other fields.
   * The listener can miss a wait of `update/start`. The option `onWait` of `attachScripts` gets that wait.
   * Returns a function that removes the listener.
   */
  onWait(listener: (item: WaitingScript) => void): () => void
  /**
   * Adds the set to the library and sends `update/reload`. It comes after `update/start` in the record.
   */
  reload(set: ScriptSet): Promise<ReloadResult>
  /**
   * Sends `update/reload-failed`. It comes after `update/start` in the record.
   */
  reloadFailed(message: string): Promise<SubmitResult>
  /**
   * Sends `update/reload` for a version that a host added to its own library. It comes after `update/start` in the record.
   * The port keeps the version and the digest as the last load. After a rewind, the port sends the accepted load and then
   * the last load, also for a port with no library.
   * When `runs` gives `false` after the load, the process of the load does not run, and the earlier last load stays.
   */
  reloaded(version: number, digest: string, changed: readonly string[], runs?: () => boolean): Promise<ReloadResult>
  close(): void
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export interface AttachScriptsOptions {
  /**
   * Listens from before `update/start`, so it sees a fault of the start.
   */
  onFault?: (fault: ScriptFault) => void
  /**
   * Listens from before `update/start`, so it sees a wait of the start.
   */
  onWait?: (item: WaitingScript) => void
  /**
   * The library of `createUpdate`. Default: none, so `reload` is refused.
   */
  library?: ScriptLibrary
  /**
   * The digest of the scripts of the code of the state, read after each `applied` event. Default: none.
   * A rewind that restores that code, or that changes the digest, sends no handler of the undone code.
   */
  codeDigest?: () => string | undefined
}

const ignore = (): void => undefined

/**
 * The code that the part `update` shows: its version, and the message of its `reloadError`.
 */
interface Shown {
  readonly version: number
  readonly error: string | null
}

/**
 * A load of the port: its version and digest, and the message when the load failed.
 */
interface Code {
  readonly load: { readonly version: number; readonly digest: string } | undefined
  readonly failure: string | null
}

/**
 * Attaches the input subsystem `scripts` to a running hub and sends `update/start`.
 * While the part `update` holds a fault, it pauses a running part `time`. When a rewind removes the fault before
 * that pause applies, it resumes the part `time`. After a rewind or a resume that leaves
 * `begun` `false` and no fault, it sends `update/start` again. When the hub refuses or rejects `update/start`, and a
 * rewind or a resume applied before the port saw that result, it sends `update/start` again after that result.
 * Throws when the hub is not running or has no update subsystem.
 * The options `onFault` and `onWait` are listeners that exist before `update/start`.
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
  const waitListeners = new Set<(item: WaitingScript) => void>()
  if (options.onWait !== undefined) {
    waitListeners.add(options.onWait)
  }
  const seen = new Set<number>()
  let closed = false
  /**
   * True from the submit of a pause until the hub applies, refuses, or rejects it.
   */
  let pausing = false
  /**
   * The value of `running` of the part `time` after the last `applied` event.
   */
  let wasRunning = false
  /**
   * True from the submit of `update/start` until the hub applies, refuses, or rejects it.
   */
  let starting = false
  /**
   * True when a rewind or a resume needed `update/start` while `starting` was true.
   */
  let restart = false
  const { library, codeDigest } = options
  /**
   * The value of `codeDigest` at the last `applied` event.
   */
  let digestValue = codeDigest?.()
  /**
   * Each value of `codeDigest` of this run.
   */
  const history = new Set<string>(digestValue === undefined ? [] : [digestValue])
  /**
   * The values that a rewind undid, except the value now.
   */
  const undone = new Set<string>()

  const tell = <T>(targets: ReadonlySet<(value: T) => void>, value: T) => {
    for (const listener of [...targets]) {
      try {
        listener(value)
      } catch {
        // A listener must not stop the port.
      }
    }
  }
  const notify = (fault: ScriptFault) => {
    tell(listeners, fault)
  }

  /**
   * The `waiting` of the last part that the port saw.
   */
  let waiting = (hub.read()[UPDATE_ID] as UpdatePart).waiting
  const notifyWaits = (items: UpdatePart['waiting']) => {
    const before = waiting
    waiting = items
    for (const item of items) {
      if (!before.some((old) => old.script === item.script && isEqual(old.missing, item.missing))) {
        tell(waitListeners, item)
      }
    }
  }

  const refused = (message: string): ScriptFault => ({
    script: UPDATE_ID,
    event: UPDATE_START,
    entity: '',
    component: '',
    message,
    seq: hub.seq,
  })

  const current = () => port.read()[UPDATE_ID] as UpdatePart

  /**
   * Sends `update/start`. A refusal or a rejection goes to the listeners, and then the start settles.
   */
  const start = () => {
    starting = true
    restart = false
    const settle = () => {
      starting = false
      if (restart && !closed && hub.status === 'running') {
        const part = current()
        if (!part.begun && part.fault === null) {
          start()
        }
      }
    }
    port.submit({ type: UPDATE_START }).then(
      (result) => {
        if (result.ok) {
          return
        }
        notify(refused(result.problems.map((problem) => problem.message).join('; ') || result.reason))
        settle()
      },
      (error: unknown) => {
        notify(refused(error instanceof Error ? error.message : String(error)))
        settle()
      },
    )
  }

  const none: Code = { load: undefined, failure: null }
  /**
   * The last load that the port sent, also when the hub refused or rejected it.
   */
  let loaded = none
  /**
   * The last load that the hub applied.
   */
  let accepted = none

  const sendReload = (version: number, digest: string) =>
    port.submit({ type: UPDATE_RELOAD, payload: { version, digest } })

  /**
   * The load of the code, or the last version of the library.
   */
  const loadOf = (code: Code): Code['load'] =>
    code.load ??
    (library === undefined ? undefined : (
      { version: library.latest, digest: (library.get(library.latest) as ScriptSet).digest }
    ))

  /**
   * Sends the inputs that bring the shown code to the code. Gives the code that the part shows after them.
   */
  const bring = (shown: Shown, code: Code): Shown => {
    const load = loadOf(code)
    let { version, error } = shown
    if (load !== undefined && (version !== load.version || (code.failure === null && error !== null))) {
      void sendReload(load.version, load.digest).then(ignore, ignore)
      version = load.version
      error = null
    }
    if (code.failure !== null && error !== code.failure) {
      void port.submit({ type: UPDATE_RELOAD_FAILED, payload: { message: code.failure } }).then(ignore, ignore)
      error = code.failure
    }
    return { version, error }
  }

  /**
   * After a rewind: sends the accepted code, and then the last loaded code.
   */
  const restore = (part: UpdatePart, now: string | undefined, moved: boolean) => {
    const own = { version: part.version, digest: part.digest }
    const agrees = now !== undefined && (moved || now === part.digest)
    const prepared = (code: Code): Code =>
      agrees || (code.load !== undefined && undone.has(code.load.digest)) ? { load: own, failure: code.failure } : code
    bring(
      bring({ version: part.version, error: part.reloadError?.message ?? null }, prepared(accepted)),
      prepared(loaded),
    )
  }

  /**
   * The hub applies the pause in the turn of the submit, or refuses or rejects it.
   */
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

  const check = ({ input }: Extract<HubEvent, { type: 'applied' }>) => {
    const state = port.read()
    const part = state[UPDATE_ID] as UpdatePart | undefined
    if (part === undefined) {
      return
    }
    if (input.source === SCRIPTS_ID && input.type === UPDATE_START) {
      starting = false
    }
    if (input.source === SCRIPTS_ID && input.type === UPDATE_RELOAD) {
      accepted = { load: { version: part.version, digest: part.digest }, failure: null }
    }
    if (input.source === SCRIPTS_ID && input.type === UPDATE_RELOAD_FAILED) {
      accepted = { load: accepted.load, failure: part.reloadError?.message ?? null }
    }
    const paused = input.type === 'time/set-running' && isRecord(input.payload) && input.payload.running === false
    const { fault } = part
    const time = state[TIME_ID]
    const running = isRecord(time) && time.running === true
    if (input.source === SCRIPTS_ID && paused) {
      pausing = false
      // A rewind applied before this pause and removed the fault: undo the pause.
      if (fault === null && wasRunning && !running) {
        void port.submit(timeInputs.setRunning(true)).then(ignore, ignore)
      }
    }
    wasRunning = running
    if (fault !== null && !seen.has(fault.seq)) {
      seen.add(fault.seq)
      notify(fault)
    }
    notifyWaits(part.waiting)
    if (fault !== null && running && !pausing) {
      pause()
    }
    const rewound = input.type === 'hub/rewind'
    const before = digestValue
    const now = codeDigest?.()
    digestValue = now
    const moved = now !== undefined && now !== before
    if (now !== undefined) {
      history.add(now)
      undone.delete(now)
    }
    if (rewound && moved) {
      history.forEach((value) => {
        if (value !== now) {
          undone.add(value)
        }
      })
    }
    const resumed =
      input.type === UPDATE_RESUME ||
      (input.type === 'time/set-running' && isRecord(input.payload) && input.payload.running === true)
    if (rewound) {
      restore(part, now, moved)
    } else if (moved && loaded.load?.digest === now && now !== part.digest) {
      bring({ version: part.version, error: part.reloadError?.message ?? null }, loaded)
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
  const reloaded: ScriptsPort['reloaded'] = async (version, digest, changed, runs) => {
    const earlier = loaded
    const next: Code = { load: { version, digest }, failure: null }
    loaded = next
    const settle = () => {
      if (runs?.() === false && loaded === next) {
        loaded = earlier
      }
    }
    if (undone.has(digest) && codeDigest?.() !== digest) {
      settle()
      return { ok: true, version, changed }
    }
    const result = await sendReload(version, digest).finally(settle)
    return result.ok ? { ok: true, version, changed } : result
  }
  return {
    onFault: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    onWait: (listener) => {
      waitListeners.add(listener)
      return () => {
        waitListeners.delete(listener)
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
      loaded = { load: loaded.load, failure: message }
      return port.submit({ type: UPDATE_RELOAD_FAILED, payload: { message } })
    },
    close: () => {
      closed = true
      unsubscribe()
      port.close()
    },
  }
}
