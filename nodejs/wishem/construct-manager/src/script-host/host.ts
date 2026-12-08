import { fileURLToPath } from 'node:url'
import type { InputProblem, ModelSubsystem, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { ScriptError } from '@thrashplay/wishem-scripts'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import type { ReloadResult, UpdatePart } from '@thrashplay/wishem-update'
import { scriptProcessOptions } from '../script-process.js'
import { startTaskProcess } from '../task-process.js'
import type { SecretReader, TaskProcess } from '../task-process.js'
import { startBridge } from './call-sync.js'
import type { HostReply, HostRequest, HostScan } from './protocol.js'
import { createUpdateProxy } from './proxy.js'

export type { HostScan } from './protocol.js'

const PROCESS_FILE = fileURLToPath(new URL('../../dist/script-host/process.js', import.meta.url))
const DEFAULT_CALL_TIMEOUT_MS = 5000
const DEFAULT_START_TIMEOUT_MS = 20_000

export interface ScriptHostOptions {
  /**
   * The absolute path of the scripts folder.
   */
  folder: string
  /**
   * Default 5000.
   */
  callTimeoutMs?: number
  /**
   * Default 20000.
   */
  startTimeoutMs?: number
  /**
   * Gets the text of each `line` message of the script process. Default: `console.log`.
   */
  onLine?: (line: string) => void
  /**
   * Gets each warning of the host, a complete line of the terminal. Default: `console.log`.
   */
  onWarning?: (line: string) => void
  /**
   * For tests: the start waits for this promise after the fork and before `ready`.
   */
  holdStart?: Promise<void>
  /**
   * The ID of the byte index of the hub. With it, a script reads `context.bytes(hash)`, and the store checks each hash.
   */
  byteIndex?: string
  /**
   * The IDs of the other stores that a workbench script can name, for example `['product']`. Default: none.
   */
  targets?: readonly string[]
  /**
   * The byte services of the tasks. A task process calls it at each put and get, so it can resolve after the start
   * of the host. Default: a put or a get of a task rejects.
   */
  taskBytes?: () => Promise<TaskBytes>
  /**
   * Reads the values of the declared secrets of a task. Default: a task that declares a secret fails as missing.
   */
  readSecrets?: SecretReader
  /**
   * The options of `watchProductScripts`.
   */
  quietMs?: number
  warnEvery?: number
  /**
   * The inputs of `scriptProcessOptions(folder, { link: false, slots: true, nodeVersion, platform, links })`.
   */
  nodeVersion?: string
  platform?: NodeJS.Platform
  /**
   * The result of `projectLinks(folder)` of the start. Default: the start walks the folders.
   */
  links?: readonly PackageLink[]
  /**
   * For tests: the `readPathsLimit` of `scriptProcessOptions`.
   */
  readPathsLimit?: number
}

/**
 * A scan of the scripts folder. `scan` is the number that `scanned` answers.
 */
export type HostScanMessage = HostScan & { scan: number }

export interface ScriptHost {
  readonly pid: number
  /**
   * The proxy: a model subsystem with the ID `update`.
   */
  readonly update: ModelSubsystem<UpdatePart>
  /**
   * The task process of the host. It starts at the first task and runs each workbench task.
   */
  readonly tasks: TaskProcess
  readonly state: 'running' | 'down'
  /**
   * The message of the failure, when `state` is `down`.
   */
  readonly failure: string | undefined
  onScan(listener: (scan: HostScanMessage) => void): () => void
  /**
   * Gets each line of the watch of the script process. With no listener, the lines go to `onLine`.
   */
  onWatchLine(listener: (line: string) => void): () => void
  onDown(listener: (message: string) => void): () => void
  /**
   * Gets each input that the script process refuses, with its problems.
   */
  onRefused(listener: (input: RecordedInput, problems: readonly InputProblem[]) => void): () => void
  /**
   * Gives the script process the result of the submit of the scan `scan`.
   */
  scanned(scan: number, result: ReloadResult | SubmitResult): void
  /**
   * Sends `close`, then `SIGKILL` after 5 seconds, and ends the worker thread. Gives the same promise on each call.
   */
  close(): Promise<void>
}

const NO_TASK_BYTES = 'The workbench gives no byte services to a task.'

const kill = (pid: number): void => {
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // The process is gone.
  }
}

/**
 * Rejects with a `ScriptError` (a load that failed), or with an `Error` for a start that did not end in the limit.
 */
export const startScriptHost = async (options: ScriptHostOptions): Promise<ScriptHost> => {
  const { execArgv, env, readPaths } = scriptProcessOptions(options.folder, {
    link: false,
    slots: true,
    ...(options.nodeVersion === undefined ? {} : { nodeVersion: options.nodeVersion }),
    ...(options.platform === undefined ? {} : { platform: options.platform }),
    ...(options.links === undefined ? {} : { links: options.links }),
    ...(options.readPathsLimit === undefined ? {} : { readPathsLimit: options.readPathsLimit }),
  })
  const bridge = startBridge<HostRequest, HostReply>({ modulePath: PROCESS_FILE, execArgv, env })
  const callTimeoutMs = options.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS
  const startTimeoutMs = options.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS
  const onLine =
    options.onLine ??
    ((line: string) => {
      console.log(line)
    })
  const onWarning =
    options.onWarning ??
    ((line: string) => {
      console.log(line)
    })
  if (readPaths?.warning !== undefined) {
    onWarning(readPaths.warning)
  }

  const scanListeners = new Set<(scan: HostScanMessage) => void>()
  const watchListeners = new Set<(line: string) => void>()
  const scanBacklog: HostScanMessage[] = []
  let onReady: ((message: Extract<HostReply, { type: 'ready' | 'start-failed' }>) => void) | undefined

  bridge.onMessage((message) => {
    switch (message.type) {
      case 'ready':
      case 'start-failed':
        onReady?.(message)
        break
      case 'line':
        onLine(message.text)
        break
      case 'watch-line':
        if (watchListeners.size === 0) {
          onLine(message.text)
        }
        for (const listener of [...watchListeners]) {
          listener(message.text)
        }
        break
      case 'scan': {
        const { type: _type, ...scan } = message
        if (scanListeners.size === 0) {
          scanBacklog.push(scan)
        }
        for (const listener of [...scanListeners]) {
          listener(scan)
        }
        break
      }
    }
  })

  const ready = new Promise<Extract<HostReply, { type: 'ready' | 'start-failed' }>>((resolve) => {
    onReady = resolve
  })
  bridge.post({
    type: 'start',
    folder: options.folder,
    targets: options.targets ?? [],
    ...(options.byteIndex === undefined ? {} : { byteIndex: options.byteIndex }),
    ...(options.quietMs === undefined ? {} : { quietMs: options.quietMs }),
    ...(options.warnEvery === undefined ? {} : { warnEvery: options.warnEvery }),
  })

  let timer: NodeJS.Timeout | undefined
  let first: Extract<HostReply, { type: 'ready' | 'start-failed' }>
  try {
    await options.holdStart
    const limit = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`the script process did not start in ${startTimeoutMs / 1000} seconds`))
      }, startTimeoutMs)
    })
    first = await Promise.race([ready, limit])
  } catch (error) {
    void bridge.close()
    throw error
  } finally {
    clearTimeout(timer)
  }
  if (first.type === 'start-failed') {
    void bridge.close()
    throw new ScriptError(first.message)
  }

  const { pid } = first
  let closed = false
  let closing: Promise<void> | undefined
  const tasks = startTaskProcess({
    folder: options.folder,
    slots: true,
    ...(options.links === undefined ? {} : { links: options.links }),
    targets: options.targets ?? [],
    bytes: options.taskBytes ?? (() => Promise.reject(new Error(NO_TASK_BYTES))),
    onLine,
    ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
  })
  const downListeners = new Set<(message: string) => void>()
  const refusedListeners = new Set<(input: RecordedInput, problems: readonly InputProblem[]) => void>()
  const proxy = createUpdateProxy({
    initial: first.initial,
    inputs: first.inputs,
    call: (request, limitMs) => bridge.callSync(request, limitMs),
    callTimeoutMs,
    ...(options.byteIndex === undefined ? {} : { byteIndex: options.byteIndex }),
    ...(options.targets === undefined ? {} : { targets: options.targets }),
    onRefused: (input, problems) => {
      for (const listener of [...refusedListeners]) {
        listener(input, problems)
      }
    },
    onDown: (message) => {
      kill(pid)
      for (const listener of [...downListeners]) {
        listener(message)
      }
    },
  })

  bridge.onEnded(({ code, signal }) => {
    if (!closed) {
      proxy.ended(code, signal)
    }
  })

  return {
    pid,
    update: proxy.update,
    tasks,
    get state() {
      return proxy.state
    },
    get failure() {
      return proxy.failure
    },
    onScan: (listener) => {
      scanListeners.add(listener)
      for (const scan of scanBacklog.splice(0)) {
        listener(scan)
      }
      return () => {
        scanListeners.delete(listener)
      }
    },
    onWatchLine: (listener) => {
      watchListeners.add(listener)
      return () => {
        watchListeners.delete(listener)
      }
    },
    onDown: (listener) => {
      downListeners.add(listener)
      return () => {
        downListeners.delete(listener)
      }
    },
    onRefused: (listener) => {
      refusedListeners.add(listener)
      return () => {
        refusedListeners.delete(listener)
      }
    },
    scanned: (scan, result) => {
      bridge.post({ type: 'scanned', scan, result })
    },
    close: () => {
      closed = true
      closing ??= Promise.all([bridge.close(), tasks.close()]).then(() => undefined)
      return closing
    },
  }
}
