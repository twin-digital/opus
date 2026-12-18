import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import type { ClockTimer } from '@thrashplay/wishem-clock'
import { isBytesHash } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { openLink } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Port, RemoteLink, SubmitResult } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import {
  linkedVersions,
  loadScriptSet,
  outsideLinks,
  packagesForNewProcess,
  scriptPackages,
} from '@thrashplay/wishem-scripts/node'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary } from '@thrashplay/wishem-update'
import type { ScriptsPort, TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID } from './ids.js'
import { relayTasks } from './launcher-tasks.js'
import type { TaskRelay } from './launcher-tasks.js'
import { childEnded } from './child-ended.js'
import { ipcChannel } from './ipc-channel.js'
import { realLimitTimer } from './limit-timer.js'
import type { LimitTimer } from './limit-timer.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { startProductConstruct } from './product-construct.js'
import type { ReadBytes } from './product-construct.js'
import { startReaper } from './reaper.js'
import { projectLinks, scriptProcessOptions } from './script-process.js'
import type { SecretReader } from './task-process.js'
import { watchProductScripts } from './watch-product-scripts.js'
import type { ScriptsScan } from './watch-product-scripts.js'

export interface ProductConstructStart {
  /**
   * The ID in the construct list.
   */
  id: string
  model: Model
  /**
   * The first `running` value of the part `time`.
   */
  running: boolean
  /**
   * The entries of the part `bytes`. Default: the construct has no byte index.
   */
  bytes?: ByteIndexPart
  /**
   * A play-test launch: no clock, no watch, no task runner, and the input port has the ID `input`.
   */
  playTest?: { input: string }
}

export interface LaunchedConstruct {
  readonly id: string
  /**
   * For example `ws://127.0.0.1:41377/link`.
   */
  readonly linkUrl: string
  /**
   * The process ID of the product construct process, or of this process for `inProcessLauncher`.
   */
  readonly pid: number
  /**
   * The input port on the hub of the product construct. Its ID is `construct-manager`, or `playTest.input`.
   */
  readonly input: Port
  /**
   * The output port `construct-manager-reader` on the hub of the product construct.
   */
  readonly reader: Port
  /**
   * Resolves with a message when the construct ended with no call of `close()`. Never rejects.
   */
  readonly ended: Promise<string>
  /**
   * Closes the ports and ends the construct. Gives the same promise on each call.
   */
  close(): Promise<void>
  /**
   * Starts the construct again in a new process, with the same state and `linkUrl`. Never rejects.
   * Only `childProcessLauncher` gives it, and not for a play-test launch.
   */
  restart?(): Promise<RestartResult>
}

/**
 * With `waiting`, a task ran or a fault was held. With `message`, the restart failed.
 * With `ended`, the earlier process also ended before or during the restart.
 *
 * `subscribe` adds a listener to `construct.reader`. The listener first gets each event that the new process
 * gave before the call. Call it one time.
 */
export type RestartResult =
  | { ok: true; construct: LaunchedConstruct; subscribe: Port['subscribe'] }
  | { ok: false; waiting: true }
  | { ok: false; message: string; ended?: true }

export interface LaunchHooks {
  /**
   * Each line of the standard output and the standard error of the construct.
   */
  onLine?: (line: string) => void
  /**
   * Called one time when the process exists, before the link opens.
   */
  onProcess?: (pid: number) => void
  /**
   * Called when a restart can load the packages `names`: no task runs and no fault is held. Not for a play-test launch.
   */
  onRestartWanted?: (names: readonly string[]) => void
  /**
   * Called after a load of the scripts that needs no restart, when no task runs and no fault is held.
   * For the last load before the launch or the restart resolves, the call comes after that. Not for a play-test launch.
   */
  onLoaded?: () => void
}

export type ProductConstructLauncher = (start: ProductConstructStart, hooks?: LaunchHooks) => Promise<LaunchedConstruct>

export interface ChildProcessLauncherOptions {
  /**
   * The absolute path of the folder of the product scripts. Default: no script.
   */
  productScripts?: string
  /**
   * The result of `projectLinks(productScripts)` of the start. Default: each launch walks the folders.
   */
  links?: readonly PackageLink[]
  /**
   * Default 50.
   */
  stepMs?: number
  /**
   * Default 2000.
   */
  stopMs?: number
  /**
   * The limit of the start of the process in milliseconds. Default 20000.
   */
  processStartMs?: number
  /**
   * The limit of the start of the construct in milliseconds, from the time the process starts it. Default 10000.
   */
  startMs?: number
  /**
   * The limit of the thaw of the earlier process in milliseconds, after a restart that fails. Default: `startMs`.
   */
  thawMs?: number
  /**
   * The time between two pings in milliseconds. Default 1000.
   */
  pingMs?: number
  /**
   * The limit of the answer to a ping, to a submit, or to a read of bytes in milliseconds. Default 5000.
   */
  answerMs?: number
  /**
   * Reads the bytes of a hash of the product for the child. Default: the construct serves no bytes.
   */
  readBytes?: ReadBytes
  /**
   * Writes the bytes of a put of a task to the hidden store of the product model folder, and gives the hash.
   * With `productScripts`, the launcher runs the tasks of each construct in one task process.
   * Default: a put of a task rejects.
   */
  writeBytes?: (data: Uint8Array) => Promise<string>
  /**
   * Reads the values of the declared secrets of a task of a product script. Only the task process gets a value.
   * Default: a task that declares a secret fails as missing.
   */
  readSecrets?: SecretReader
  /**
   * For tests: starts the timers of the time limits. Default: `setTimeout` and `clearTimeout`.
   */
  limitTimer?: LimitTimer
  /**
   * For tests: the `readPathsLimit` of `scriptProcessOptions` for the product construct process.
   */
  readPathsLimit?: number
  /**
   * For tests: holds each `freeze` of a construct process until the promise resolves.
   */
  holdFreeze?: () => Promise<void>
  /**
   * For tests: a restart waits for the promise before `serve`, before `thaw`, and before a `waiting` result.
   * A `close()` during a restart also waits for it, at `close`, between the restart and the stop of the process.
   * The second argument is the child process of the earlier process.
   */
  holdRestart?: (point: 'serve' | 'thaw' | 'waiting' | 'close', earlier: ChildProcess) => Promise<void>
  /**
   * For tests: a launch and a restart wait for the promise after `serving`, before the construct calls a hook.
   * A restart waits before the stop of the earlier process.
   */
  holdServing?: (construct: LaunchedConstruct) => Promise<void>
}

export type ProductScriptsCheck =
  { ok: true; count: number } | { ok: false; reason: 'load' | 'scripts'; message: string; packageFolder?: string }

export interface CheckProductScriptsOptions {
  /**
   * For tests: starts the timers of the time limits. Default: `setTimeout` and `clearTimeout`.
   */
  limitTimer?: LimitTimer
  /**
   * Gets each line of the standard output and the standard error of the child process.
   */
  onLine?: (line: string) => void
  /**
   * The limit of the start of the child process in milliseconds. Default 20000.
   */
  startMs?: number
  /**
   * The limit of the load of the scripts in milliseconds, from the time the child process starts it. Default 5000.
   */
  answerMs?: number
  /**
   * The result of `projectLinks(folder)` of the start. Default: the check walks the folders.
   */
  links?: readonly PackageLink[]
  /**
   * Ends the child process at once. The result is then `{ ok: false, reason: 'load', message: 'The check was stopped.' }`.
   * A signal that aborted before the call starts no child process.
   */
  signal?: AbortSignal
}

export interface InProcessLauncherOptions {
  /**
   * Reads the bytes of a hash of the product. Default: the construct serves no bytes.
   */
  readBytes?: ReadBytes
  /**
   * Default: no script. The fault lines and the wait lines of a construct go to `onLine` of the hooks of the launch.
   */
  scripts?: readonly LoadedScript[]
  /**
   * For tests: loads and watches this folder in the test process. Not with `scripts`.
   */
  productScripts?: string
  /**
   * For tests: the `onScan` of the watch.
   */
  onScriptsScan?: (scan: ScriptsScan) => void
  stepMs?: number
  timer?: ClockTimer
  now?: () => number
}

export interface InProcessConstruct extends LaunchedConstruct {
  readonly hub: Hub
}

const DEFAULT_STOP_MS = 2000
const DEFAULT_START_MS = 10000
const DEFAULT_PING_MS = 1000
const DEFAULT_ANSWER_MS = 5000
const DEFAULT_PROCESS_START_MS = 20_000
const MAX_ACTIVE_READS = 4
const MAX_QUEUED_READS = 256

const CLOSED = 'The construct is closed.'

const PROCESS_FILE = fileURLToPath(new URL('../dist/product-construct-process.js', import.meta.url))

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const exitText = (code: number | null, signal: NodeJS.Signals | null): string =>
  signal === null ?
    `The process of the construct ended with the exit code ${code ?? 'unknown'}.`
  : `The process of the construct ended with the signal ${signal}.`

const secondsText = (ms: number): string => {
  const seconds = ms / 1000
  return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`
}

interface BytesAnswer {
  base64?: string
  error?: true
}

/**
 * Answers the requests `bytes` of a child with `readBytes`: at most 4 reads at a time, at most 256 in a queue.
 * Gives a function that drops the queue and the timers.
 */
const serveBytes = (
  child: ChildProcess,
  readBytes: ReadBytes,
  answerMs: number,
  limitTimer: LimitTimer,
): (() => void) => {
  const queue: { request: number; hash: string }[] = []
  const timers = new Set<() => void>()
  let active = 0
  let dropped = false

  const answer = (request: number, body: BytesAnswer, done: () => void) => {
    try {
      child.send({ t: 'bytes-answer', request, ...body }, () => {
        done()
      })
    } catch {
      // A message that cannot be serialized gets the error answer
      if (body.error === true) {
        done()
      } else {
        answer(request, { error: true }, done)
      }
    }
  }

  const pump = () => {
    while (!dropped && active < MAX_ACTIVE_READS) {
      const next = queue.shift()
      if (next === undefined) {
        return
      }
      run(next)
    }
  }

  const run = ({ request, hash }: { request: number; hash: string }) => {
    active += 1
    let settled = false
    const finish = (body: BytesAnswer) => {
      if (settled) {
        return
      }
      settled = true
      cancel()
      timers.delete(cancel)
      answer(request, body, () => {
        active -= 1
        pump()
      })
    }
    const cancel = limitTimer.set(() => {
      finish({ error: true })
    }, answerMs)
    timers.add(cancel)
    let read: Promise<Uint8Array | undefined>
    try {
      read = readBytes(hash)
    } catch (error) {
      read = Promise.reject(error instanceof Error ? error : new Error(String(error)))
    }
    read
      .then((bytes) => (bytes === undefined ? {} : { base64: Buffer.from(bytes).toString('base64') }))
      .then(finish)
      .catch(() => {
        finish({ error: true })
      })
  }

  child.on('message', (message: unknown) => {
    const item = objectOf(message)
    if (dropped || item.t !== 'bytes' || typeof item.request !== 'number' || !isBytesHash(item.hash)) {
      return
    }
    const entry = { request: item.request, hash: item.hash }
    if (active >= MAX_ACTIVE_READS && queue.length >= MAX_QUEUED_READS) {
      answer(entry.request, { error: true }, () => undefined)
      return
    }
    queue.push(entry)
    pump()
  })

  return () => {
    dropped = true
    queue.length = 0
    for (const cancel of timers) {
      cancel()
    }
    timers.clear()
  }
}

const objectOf = (message: unknown): Record<string, unknown> =>
  (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>

/**
 * Waits for a control message of the child. Rejects with the message of `failed`, or when `ended` resolves.
 */
const waitFor = (child: ChildProcess, ended: Promise<string>, ...types: string[]): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    const onMessage = (message: unknown) => {
      const item = (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>
      if (types.includes(String(item.t))) {
        cleanup()
        resolve(item)
      } else if (item.t === 'failed') {
        cleanup()
        reject(new Error(String(item.message)))
      }
    }
    const cleanup = () => {
      child.off('message', onMessage)
    }
    child.on('message', onMessage)
    void ended.then((text) => {
      cleanup()
      reject(new Error(text))
    })
  })

/**
 * Forks one product construct process, with its task relay, its byte service, and its start limits.
 */
const forkConstruct = (
  options: ChildProcessLauncherOptions,
  start: ProductConstructStart,
  hooks: LaunchHooks,
  links: readonly PackageLink[] | undefined,
  onTaskDone: () => void,
) => {
  const folder = options.productScripts
  const { execArgv, env, readPaths } = scriptProcessOptions(folder, {
    link: true,
    slots: true,
    ...(links === undefined ? {} : { links }),
    ...(options.readPathsLimit === undefined ? {} : { readPathsLimit: options.readPathsLimit }),
  })
  const packages = folder === undefined ? undefined : scriptPackages(folder)
  const versions = packages === undefined ? {} : linkedVersions(packages)
  if (readPaths?.warning !== undefined) {
    hooks.onLine?.(readPaths.warning)
  }
  const child = fork(PROCESS_FILE, [], {
    execArgv,
    env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    serialization: 'json',
  })
  startReaper(child.pid)
  let finished = false
  let failedSend = false
  let killed = false
  let endReason: string | undefined
  const closed = childEnded(child).then(({ code, signal }) => {
    finished = true
    return endReason ?? exitText(code, signal)
  })
  for (const stream of [child.stdout, child.stderr]) {
    if (stream) {
      createInterface({ input: stream }).on('line', (line) => {
        hooks.onLine?.(line)
      })
    }
  }

  // An error of the child process or of a send ends the construct.
  let reportError: (text: string) => void = () => undefined
  const errored = new Promise<string>((resolve) => {
    reportError = resolve
  })
  const stopped = Promise.race([closed, errored])
  const fail = (error: unknown) => {
    failedSend = true
    reportError(`The process of the construct had an error: ${messageOf(error)}`)
    try {
      child.kill('SIGKILL')
    } catch {
      // The process is gone.
    }
  }
  child.on('error', fail)
  const send = (message: object) => {
    child.send(message, (error) => {
      if (error) {
        fail(error)
      }
    })
  }

  // Kills the child, and `ended` gives the reason when the process is gone.
  const killFor = (reason: string) => {
    endReason ??= reason
    if (!finished) {
      killed = true
      child.kill('SIGKILL')
    }
  }
  const answerMs = options.answerMs ?? DEFAULT_ANSWER_MS
  const relay: TaskRelay | undefined =
    folder === undefined || start.playTest !== undefined ?
      undefined
    : relayTasks(child, {
        folder,
        ...(links === undefined ? {} : { links }),
        ...(options.writeBytes === undefined ? {} : { writeBytes: options.writeBytes }),
        ...(options.readBytes === undefined ? {} : { readBytes: options.readBytes }),
        ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
        answerMs,
        ...(hooks.onLine === undefined ? {} : { onLine: hooks.onLine }),
        onDone: onTaskDone,
      })
  void closed.then(() => relay?.close())
  const processStartMs = options.processStartMs ?? DEFAULT_PROCESS_START_MS
  const startMs = options.startMs ?? DEFAULT_START_MS
  const limitTimer = options.limitTimer ?? realLimitTimer
  if (options.readBytes !== undefined) {
    const drop = serveBytes(child, options.readBytes, answerMs, limitTimer)
    void closed.then(drop)
  }
  let cancelStart = limitTimer.set(() => {
    killFor(`The process of the construct did not start in ${secondsText(processStartMs)}.`)
  }, processStartMs)
  const onStarting = (message: unknown) => {
    if (objectOf(message).t === 'starting') {
      // A script can send messages, so the limit starts one time.
      child.off('message', onStarting)
      cancelStart()
      cancelStart = limitTimer.set(() => {
        killFor(`The construct did not start in ${secondsText(startMs)}.`)
      }, startMs)
    }
  }
  child.on('message', onStarting)
  const endStartLimit = () => {
    child.off('message', onStarting)
    cancelStart()
  }

  const { holdFreeze } = options
  if (holdFreeze !== undefined) {
    child.on('message', (message: unknown) => {
      if (objectOf(message).t === 'freeze-held') {
        void holdFreeze().then(() => {
          if (child.connected) {
            send({ t: 'freeze-release' })
          }
        })
      }
    })
  }

  const inputId = start.playTest?.input ?? CONSTRUCT_MANAGER_ID
  let link: RemoteLink | undefined

  return {
    child,
    readPaths,
    versions,
    relay,
    closed,
    stopped,
    send,
    killFor,
    endStartLimit,
    answerMs,
    startMs,
    limitTimer,
    inputId,
    get finished() {
      return finished
    },
    // True from the end of the process, and from a kill.
    get ended() {
      return finished || failedSend || killed
    },
    startMessage: (extra: { restart?: true } = {}) => ({
      t: 'start',
      id: start.id,
      model: start.model,
      running: start.running,
      ...(start.bytes === undefined ? {} : { bytes: start.bytes }),
      ...(options.stepMs === undefined ? {} : { stepMs: options.stepMs }),
      ...(folder === undefined ? {} : { productScripts: folder }),
      ...(options.readBytes === undefined ? {} : { readsBytes: true, answerMs }),
      ...(relay === undefined ? {} : { tasks: true }),
      ...(start.playTest === undefined ? {} : { playTest: true }),
      ...(holdFreeze === undefined ? {} : { holdFreeze: true }),
      ...extra,
    }),
    openLink: async (): Promise<RemoteLink> => {
      link = await Promise.race([
        openLink(ipcChannel(child as unknown as IpcEndpoint), [
          { id: inputId, kind: 'input' },
          { id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' },
        ]),
        stopped.then((text): never => {
          throw new Error(text)
        }),
      ])
      return link
    },
    kill: async (): Promise<void> => {
      endStartLimit()
      link?.close()
      if (!finished) {
        child.kill('SIGKILL')
      }
      await closed
      await relay?.close()
    },
  }
}

type ConstructProcess = ReturnType<typeof forkConstruct>

/**
 * Keeps each event of the port from now. The `subscribe` that it gives first gives these events to its listener.
 */
const keepEvents = (port: Port): Port['subscribe'] => {
  const kept: HubEvent[] = []
  const drop = port.subscribe((event) => kept.push(event))
  return (listener) => {
    drop()
    const unsubscribe = port.subscribe(listener)
    kept.splice(0).forEach(listener)
    return unsubscribe
  }
}

/**
 * Keeps the packages that only a new process loads, for one construct process.
 */
const createRestartWatch = (options: ChildProcessLauncherOptions, start: ProductConstructStart) => {
  let check: () => void = () => undefined
  let loaded: (() => void) | undefined
  // True when the last `scanned` came before `activate` and can call `loaded`.
  let early = false
  const watch = {
    pending: [] as readonly string[],
    // The digest of the scripts of the last scan. Not set when the scan gave none.
    digest: undefined as string | undefined,
    check: () => {
      check()
    },
    activate: (nextCheck: () => void, nextLoaded: () => void) => {
      check = nextCheck
      loaded = nextLoaded
    },
    reportEarly: () => {
      if (early) {
        early = false
        loaded?.()
      }
    },
    /**
     * Reads the packages at each `scanned` of the process.
     */
    listen: ({ child, readPaths, versions }: ConstructProcess) => {
      const folder = options.productScripts
      if (folder === undefined || readPaths === undefined || start.playTest !== undefined) {
        return
      }
      child.on('message', (message: unknown) => {
        const scan = objectOf(message)
        if (scan.t !== 'scanned') {
          return
        }
        early = false
        const packages = scriptPackages(folder)
        // A link out of the project stops the workbench, so it starts no restart.
        if (packages === undefined || outsideLinks(packages.root).length > 0) {
          return
        }
        const names = packagesForNewProcess(packages, readPaths, versions)
        watch.digest = typeof scan.digest === 'string' ? scan.digest : undefined
        watch.pending = names
        if (names.length > 0) {
          check()
        } else if (scan.loaded === true) {
          if (loaded === undefined) {
            early = true
          } else {
            loaded()
          }
        }
      })
    },
  }
  return watch
}

type RestartWatch = ReturnType<typeof createRestartWatch>

/**
 * A construct whose process serves its link. `activate` lets it call `onRestartWanted`.
 */
interface ServingConstruct {
  construct: LaunchedConstruct
  activate: () => void
}

const servingConstruct = (
  options: ChildProcessLauncherOptions,
  start: ProductConstructStart,
  hooks: LaunchHooks,
  proc: ConstructProcess,
  link: RemoteLink,
  linkUrl: string,
  scans: RestartWatch,
): ServingConstruct => {
  const { child, stopped, relay, send, killFor, closed, answerMs, startMs, limitTimer } = proc
  const answerText = `The construct did not answer in ${secondsText(answerMs)}.`
  const linkInput = link.ports[proc.inputId]
  const reader = link.ports[CONSTRUCT_MANAGER_READER_ID]
  // Each submit has a limit. A construct that does not answer gets killed.
  const input: Port = {
    ...linkInput,
    submit: (item) =>
      new Promise<SubmitResult>((resolve, reject) => {
        const cancel = limitTimer.set(() => {
          killFor(answerText)
          reject(new Error(answerText))
        }, answerMs)
        linkInput.submit(item).then(
          (result) => {
            cancel()
            resolve(result)
          },
          (error: unknown) => {
            cancel()
            reject(error instanceof Error ? error : new Error(String(error)))
          },
        )
      }),
  }

  // The ping finds a child whose event loop does not run.
  let answerTimer: (() => void) | undefined
  const onPong = (message: unknown) => {
    if (objectOf(message).t === 'pong') {
      answerTimer?.()
      answerTimer = undefined
    }
  }
  child.on('message', onPong)
  const pinger = setInterval(() => {
    if (answerTimer === undefined && !proc.finished) {
      answerTimer = limitTimer.set(() => {
        killFor(answerText)
      }, answerMs)
      send({ t: 'ping' })
    }
  }, options.pingMs ?? DEFAULT_PING_MS)
  const stopPinging = () => {
    clearInterval(pinger)
    answerTimer?.()
    child.off('message', onPong)
  }
  void stopped.then(stopPinging)

  const stopMs = options.stopMs ?? DEFAULT_STOP_MS
  let closeCalled = false
  let stopping: Promise<void> | undefined
  const stop = (): Promise<void> => {
    stopping ??= (async () => {
      closeCalled = true
      stopPinging()
      input.close()
      reader.close()
      link.close()
      if (proc.finished) {
        await relay?.close()
        return
      }
      try {
        child.send({ t: 'stop' }, () => undefined)
      } catch {
        // The IPC channel is closed. The process ends on the disconnect.
      }
      const cancel = limitTimer.set(() => {
        child.kill('SIGKILL')
      }, stopMs)
      try {
        await closed
        await relay?.close()
      } finally {
        cancel()
      }
    })()
    return stopping
  }

  let closing: Promise<void> | undefined
  let requestClose: () => void = () => undefined
  const closeRequested = new Promise<string>((resolve) => {
    requestClose = () => {
      resolve(CLOSED)
    }
  })
  const isClosing = (): boolean => closing !== undefined

  let active = false
  let asked = false
  let restarting: Promise<RestartResult> | undefined

  const conditionsHold = (): boolean => {
    const state = reader.read()
    return (
      (relay?.running ?? 0) === 0 &&
      !Object.values((state.tasks ?? {}) as TasksPart).some((entry) => entry.status === 'working') &&
      ((state.update as UpdatePart | undefined)?.fault ?? null) === null
    )
  }

  /**
   * Asks for a restart when packages wait for one, one time until `restart()` ends.
   */
  const check = () => {
    const idle = active && !asked && restarting === undefined && !closeCalled && !proc.finished
    if (idle && scans.pending.length > 0 && conditionsHold()) {
      asked = true
      hooks.onRestartWanted?.(scans.pending)
    }
  }

  const reportLoaded = () => {
    if (!closeCalled && !proc.finished && conditionsHold()) {
      hooks.onLoaded?.()
    }
  }

  const thawMs = options.thawMs ?? startMs

  /**
   * Sends `thaw`, and kills a process that does not serve again in the thaw limit.
   */
  const thaw = async (): Promise<void> => {
    const cancel = limitTimer.set(() => {
      killFor(`The construct did not start again in ${secondsText(thawMs)}.`)
    }, thawMs)
    try {
      const serving = waitFor(child, stopped, 'serving')
      send({ t: 'thaw' })
      await Promise.race([serving, closeRequested])
    } catch (error) {
      killFor(messageOf(error))
    } finally {
      cancel()
    }
  }

  /**
   * Moves the state of this process, the earlier one, to a new process.
   */
  const move = async (): Promise<RestartResult> => {
    // Rejects when this process ends or closes, so no step waits after that.
    const aborted = Promise.race([stopped, closeRequested]).then((text): never => {
      throw new Error(text)
    })
    aborted.catch(() => undefined)
    const step = <T>(promise: Promise<T>): Promise<T> => Promise.race([aborted, promise])
    const hold = (point: 'serve' | 'thaw' | 'waiting') => step(options.holdRestart?.(point, child) ?? Promise.resolve())

    let next: ConstructProcess | undefined
    let freezeSent = false
    try {
      const nextScans = createRestartWatch(options, start)
      const forked = forkConstruct(options, start, hooks, projectLinks(options.productScripts), nextScans.check)
      next = forked
      if (forked.child.pid === undefined) {
        throw new Error('The process of the construct did not start.')
      }
      nextScans.listen(forked)
      const giveWay = async (): Promise<RestartResult> => {
        await forked.kill()
        await hold('waiting')
        return { ok: false, waiting: true }
      }

      const loaded = waitFor(forked.child, forked.stopped, 'loaded')
      forked.send(forked.startMessage({ restart: true }))
      await step(loaded)
      if (!conditionsHold()) {
        return await giveWay()
      }

      // The start limit of the new process also ends the wait for the earlier one.
      const answer = waitFor(child, forked.stopped, 'frozen', 'busy')
      freezeSent = true
      send({ t: 'freeze' })
      const frozen = await step(answer)
      if (frozen.t === 'busy') {
        freezeSent = false
        return await giveWay()
      }

      const ready = waitFor(forked.child, forked.stopped, 'ready')
      forked.send({ t: 'resume', from: { seq: frozen.seq, state: frozen.state }, earlier: frozen.versions })
      await step(ready)
      const nextLink = await step(forked.openLink())
      // The clock and the clients of the new process start at `serve`.
      const subscribe = keepEvents(nextLink.ports[CONSTRUCT_MANAGER_READER_ID])
      await hold('serve')
      const serving = waitFor(forked.child, forked.stopped, 'serving')
      forked.send({ t: 'serve', port: Number(new URL(linkUrl).port) })
      const nextUrl = String((await step(serving)).linkUrl)
      forked.endStartLimit()
      const moved = servingConstruct(options, start, hooks, forked, nextLink, nextUrl, nextScans)
      await options.holdServing?.(moved.construct)

      await stop()
      if (isClosing()) {
        await moved.construct.close()
        return { ok: false, message: CLOSED }
      }
      moved.activate()
      return { ok: true, construct: moved.construct, subscribe }
    } catch (error) {
      await next?.kill()
      if (freezeSent && !isClosing() && !proc.finished) {
        await hold('thaw').then(thaw, () => undefined)
      }
      const message = messageOf(error)
      return proc.ended && !isClosing() ? { ok: false, message, ended: true } : { ok: false, message }
    }
  }

  const restart = (): Promise<RestartResult> => {
    if (restarting !== undefined) {
      return restarting
    }
    if (closeCalled || proc.finished) {
      return Promise.resolve(closeCalled ? { ok: false, message: CLOSED } : { ok: false, message: CLOSED, ended: true })
    }
    const before = scans.pending
    const beforeDigest = scans.digest
    restarting = move().then((result) => {
      restarting = undefined
      asked = false
      if (!result.ok) {
        // A scan of the same scripts is not a load during the restart. An unknown digest is a load.
        const same =
          scans.pending === before ||
          (scans.digest !== undefined &&
            scans.digest === beforeDigest &&
            scans.pending.length === before.length &&
            scans.pending.every((name, index) => name === before[index]))
        if (!('waiting' in result) && same) {
          scans.pending = []
        }
        // A task, a fault, or a load that ended during the restart gives no later event.
        setImmediate(check)
      }
      return result
    })
    return restarting
  }

  let seen = reader.read()
  reader.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const state = reader.read()
    const changed = state.tasks !== seen.tasks || state.update !== seen.update
    seen = state
    if (changed) {
      check()
    }
  })

  return {
    construct: {
      id: start.id,
      linkUrl,
      pid: child.pid as number,
      input,
      reader,
      ended: stopped.then((text) => (closeCalled || isClosing() ? new Promise<string>(() => undefined) : text)),
      close: () => {
        if (closing === undefined) {
          requestClose()
          closing =
            restarting === undefined ? stop() : (
              restarting.then(async () => {
                await options.holdRestart?.('close', child)
                await stop()
              })
            )
        }
        return closing
      },
      ...(start.playTest === undefined ? { restart } : {}),
    },
    activate: () => {
      active = true
      scans.activate(check, reportLoaded)
      // The caller gets the construct before the first call of a hook.
      setImmediate(() => {
        check()
        scans.reportEarly()
      })
    },
  }
}

/**
 * Starts each product construct in a product construct process. Rejects with the reason of a failed start, and then no process stays.
 */
export const childProcessLauncher =
  (options: ChildProcessLauncherOptions = {}): ProductConstructLauncher =>
  async (start, hooks = {}) => {
    const scans = createRestartWatch(options, start)
    const proc = forkConstruct(options, start, hooks, options.links, scans.check)
    let serving: ServingConstruct
    try {
      if (proc.child.pid === undefined) {
        throw new Error('The process of the construct did not start.')
      }
      scans.listen(proc)
      hooks.onProcess?.(proc.child.pid)
      const ready = waitFor(proc.child, proc.stopped, 'ready')
      proc.send(proc.startMessage())
      await ready
      const link = await proc.openLink()
      const served = waitFor(proc.child, proc.stopped, 'serving')
      proc.send({ t: 'serve' })
      const linkUrl = String((await served).linkUrl)
      proc.endStartLimit()
      serving = servingConstruct(options, start, hooks, proc, link, linkUrl, scans)
      await options.holdServing?.(serving.construct)
    } catch (error) {
      await proc.kill()
      throw new Error(messageOf(error), { cause: error })
    }
    serving.activate()
    return serving.construct
  }

/**
 * Starts each product construct in this process with `startProductConstruct`. For tests. `ended` never resolves.
 */
export const inProcessLauncher =
  (options: InProcessLauncherOptions = {}): ProductConstructLauncher =>
  async (start, hooks = {}) => {
    hooks.onProcess?.(process.pid)
    const { productScripts } = options
    const set = productScripts === undefined ? undefined : await loadScriptSet(productScripts)
    const construct = await startProductConstruct({
      id: start.id,
      model: start.model,
      running: start.running,
      ...(start.bytes === undefined ? {} : { bytes: start.bytes }),
      ...(options.readBytes === undefined ? {} : { readBytes: options.readBytes }),
      ...(options.scripts === undefined ? {} : { scripts: options.scripts }),
      ...(productScripts === undefined || set === undefined ?
        {}
      : {
          library: createScriptLibrary(set),
          ...(start.playTest === undefined ?
            {
              startWatch: (port: ScriptsPort) =>
                watchProductScripts(productScripts, port, set, {
                  onLine: (line) => {
                    hooks.onLine?.(line)
                  },
                  ...(options.onScriptsScan === undefined ? {} : { onScan: options.onScriptsScan }),
                }),
            }
          : {}),
        }),
      ...(start.playTest === undefined ? {} : { clock: false }),
      ...(options.stepMs === undefined ? {} : { stepMs: options.stepMs }),
      ...(options.timer === undefined ? {} : { timer: options.timer }),
      ...(options.now === undefined ? {} : { now: options.now }),
      onError: (error) => {
        hooks.onLine?.(messageOf(error))
      },
      onFaultLine: (line) => {
        hooks.onLine?.(line)
      },
    })
    let input: Port
    let reader: Port
    try {
      input = construct.hub.attach({ id: start.playTest?.input ?? CONSTRUCT_MANAGER_ID, kind: 'input' })
      reader = construct.hub.attach({ id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' })
    } catch (error) {
      await construct.close()
      throw error
    }
    let closing: Promise<void> | undefined
    const launched: InProcessConstruct = {
      id: start.id,
      linkUrl: construct.linkUrl,
      pid: process.pid,
      input,
      reader,
      hub: construct.hub,
      ended: new Promise<string>(() => undefined),
      close: () => {
        closing ??= (async () => {
          input.close()
          reader.close()
          await construct.close()
        })()
        return closing
      },
    }
    return launched
  }

/**
 * Loads the product scripts of `folder` in a short child process, and gives each output line of the child to `onLine`.
 * Never rejects. The reason `scripts` is an error of the loader. It has `packageFolder` when the loader names the package of the failed code. The reason `load` is a check that did not end, or a child that failed.
 */
export const checkProductScripts = async (
  folder: string,
  options: CheckProductScriptsOptions = {},
): Promise<ProductScriptsCheck> => {
  const { signal } = options
  const stoppedResult: ProductScriptsCheck = { ok: false, reason: 'load', message: 'The check was stopped.' }
  if (signal?.aborted) {
    return stoppedResult
  }
  const startMs = options.startMs ?? DEFAULT_PROCESS_START_MS
  const answerMs = options.answerMs ?? DEFAULT_ANSWER_MS
  const limitTimer = options.limitTimer ?? realLimitTimer
  const { execArgv, env } = scriptProcessOptions(folder, {
    link: false,
    slots: true,
    ...(options.links === undefined ? {} : { links: options.links }),
  })
  const child = fork(PROCESS_FILE, [], {
    execArgv,
    env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    serialization: 'json',
  })
  startReaper(child.pid)
  const closed = childEnded(child).then(({ code, signal }) => exitText(code, signal))
  for (const stream of [child.stdout, child.stderr]) {
    if (stream) {
      createInterface({ input: stream }).on('line', (line) => {
        options.onLine?.(line)
      })
    }
  }
  const result = new Promise<ProductScriptsCheck>((resolve) => {
    child.on('error', (error) => {
      resolve({ ok: false, reason: 'load', message: messageOf(error) })
    })
    child.on('message', (message: unknown) => {
      const item = objectOf(message)
      if (item.t === 'checked') {
        resolve({ ok: true, count: Number(item.count) })
      } else if (item.t === 'refused') {
        resolve({
          ok: false,
          reason: 'scripts',
          message: String(item.message),
          ...(typeof item.packageFolder === 'string' ? { packageFolder: item.packageFolder } : {}),
        })
      }
    })
    void closed.then((text) => {
      resolve({ ok: false, reason: 'load', message: text })
    })
  })
  let cancelTimer: (() => void) | undefined
  let onChecking: ((message: unknown) => void) | undefined
  const timeout = new Promise<ProductScriptsCheck>((resolve) => {
    const limit = (ms: number, verb: 'start' | 'end') =>
      limitTimer.set(() => {
        resolve({ ok: false, reason: 'load', message: `The check did not ${verb} in ${secondsText(ms)}.` })
      }, ms)
    cancelTimer = limit(startMs, 'start')
    const listener = (message: unknown) => {
      if (objectOf(message).t === 'checking') {
        // A script can send messages, so the limit starts one time.
        child.off('message', listener)
        cancelTimer?.()
        cancelTimer = limit(answerMs, 'end')
      }
    }
    onChecking = listener
    child.on('message', listener)
  })
  let onAbort: (() => void) | undefined
  const stopped = new Promise<ProductScriptsCheck>((resolve) => {
    onAbort = () => {
      resolve(stoppedResult)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
  try {
    child.send({ t: 'check-scripts', folder }, () => undefined)
    return await Promise.race([result, timeout, stopped])
  } finally {
    if (onAbort) {
      signal?.removeEventListener('abort', onAbort)
    }
    if (onChecking) {
      child.off('message', onChecking)
    }
    cancelTimer?.()
    child.kill('SIGKILL')
    await closed
  }
}
