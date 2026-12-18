import { fileURLToPath } from 'node:url'
import type { InputProblem, ModelSubsystem, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { ScriptError } from '@thrashplay/wishem-scripts'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import {
  linkedVersions,
  outsideLinks,
  packagesForNewProcess,
  recordLinkedVersions,
  scriptPackages,
} from '@thrashplay/wishem-scripts/node'
import type { PackageLink, SideReadPaths } from '@thrashplay/wishem-scripts/node'
import type { ReloadResult, ScriptDigests, UpdatePart } from '@thrashplay/wishem-update'
import { realLimitTimer } from '../limit-timer.js'
import type { LimitTimer } from '../limit-timer.js'
import { projectLinks, scriptProcessOptions } from '../script-process.js'
import { startTaskProcess } from '../task-process.js'
import type { SecretReader, TaskModelHost, TaskProcess } from '../task-process.js'
import { startBridge } from './call-sync.js'
import type { Bridge } from './call-sync.js'
import { changedDigests } from './digests.js'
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
   * The absolute path of a second scripts folder, which the script process and the task process load with `folder`.
   * The watch does not watch it.
   */
  builtInScripts?: string | undefined
  /**
   * Default 5000.
   */
  callTimeoutMs?: number
  /**
   * Default 20000.
   */
  startTimeoutMs?: number
  /**
   * For tests: starts the timer of the start limit. Default: `setTimeout` and `clearTimeout`.
   */
  limitTimer?: LimitTimer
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
   * For tests: the `killAfterMs` of the bridge of each script process.
   */
  closeKillMs?: number
  /**
   * The ID of the byte index of the hub. With it, a script reads `context.bytes(hash)`, and the store checks each hash.
   */
  byteIndex?: string
  /**
   * The IDs of the other stores that a workbench script can name, for example `['product']`. Default: none.
   */
  targets?: readonly string[]
  /**
   * The option `isPerson` of the update subsystem. The host calls it, and the script process gets the result with
   * each input. Default: none, so each input starts the tasks.
   */
  isPerson?: (source: string) => boolean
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
   * The model service of the tasks. Default: none, so an ask of a task fails with `This host has no model service.`
   */
  model?: TaskModelHost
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

/**
 * The version, the digest, and the changed script names of an `update/reload`.
 */
export interface HostReload {
  version: number
  digest: string
  changed: readonly string[]
}

/**
 * A new script process that waits for its reload. Submit the reload, then call `commit` or `abort`.
 * Each of the two keeps the process that the update proxy calls, and closes the other one.
 */
export interface HostRestart extends HostReload {
  /**
   * Call it after the apply of the reload.
   */
  commit(): void
  /**
   * Call it when the reload was refused or not submitted.
   */
  abort(): void
}

export interface ScriptHost {
  /**
   * The PID of the current script process.
   */
  readonly pid: number
  /**
   * The proxy: a model subsystem with the ID `update`.
   */
  readonly update: ModelSubsystem<UpdatePart>
  /**
   * The task process of the host. It starts at the first task and runs each workbench task.
   * After a restart, a new task runs in a new process, and the earlier process closes after its last task.
   */
  readonly tasks: TaskProcess
  /**
   * The names of the packages of the side that need a new process: the current process does not read the slot,
   * or the installed version changed after the start of the process.
   */
  missingPackages(): string[]
  /**
   * True when the scan `scan` comes from the current script process.
   */
  isCurrentScan(scan: number): boolean
  /**
   * Starts a new script process and sends the next `update/reload` of the proxy to it.
   * `from` is the version of the part `update`: `changed` compares with it.
   * Rejects with the message of the failure.
   */
  restart(from: number): Promise<HostRestart>
  /**
   * The reload of the set of the current process from a version that it holds only by digests, else `undefined`.
   */
  reloadFromDigests(version: number): HostReload | undefined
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

type StartReply = Extract<HostReply, { type: 'ready' | 'start-failed' }>

/**
 * The installed version of each package of the side of a scripts folder.
 */
const sideVersions = (folder: string): Readonly<Record<string, string>> => {
  const packages = scriptPackages(folder)
  return packages === undefined ? {} : linkedVersions(packages)
}

/**
 * One script process that the host forked.
 */
interface ScriptChild {
  bridge: Bridge<HostRequest, HostReply>
  readPaths: SideReadPaths | undefined
  /**
   * The result of `sideVersions` at the fork.
   */
  versions: Readonly<Record<string, string>>
  ready: Promise<StartReply>
  /**
   * Resolves `ready` with `start-failed`. Has no effect after the answer of the process.
   */
  fail: (message: string) => void
}

/**
 * Rejects with a `ScriptError` (a load that failed), or with an `Error` for a start that did not end in the limit.
 */
export const startScriptHost = async (options: ScriptHostOptions): Promise<ScriptHost> => {
  const callTimeoutMs = options.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS
  const startTimeoutMs = options.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS
  const limitTimer = options.limitTimer ?? realLimitTimer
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

  const builtIn = options.builtInScripts === undefined ? {} : { builtInScripts: options.builtInScripts }

  const scanListeners = new Set<(scan: HostScanMessage) => void>()
  const watchListeners = new Set<(line: string) => void>()
  const scanBacklog: HostScanMessage[] = []
  const bridges = new Set<Bridge<HostRequest, HostReply>>()
  /**
   * The current script process. Only its scans and watch lines go to the listeners.
   */
  let current: {
    bridge: Bridge<HostRequest, HostReply>
    readPaths: SideReadPaths | undefined
    versions: Readonly<Record<string, string>>
    pid: number
    /**
     * The version of the loaded set.
     */
    version: number
    /**
     * The versions that the process holds only by their digests.
     */
    byDigests: ReadonlySet<number>
  }
  // The scan numbers of the host stay unique: each process counts its scans from 1.
  let scanBase = 0
  let lastScan = 0

  /**
   * Sets the base version of each new package of the current process at a scan. An error records nothing.
   */
  const recordVersions = (): void => {
    try {
      const packages = scriptPackages(options.folder)
      if (packages !== undefined && current.readPaths !== undefined && outsideLinks(packages.root).length === 0) {
        recordLinkedVersions(packages, current.versions)
      }
    } catch {
      // The next scan or `missingPackages()` records.
    }
  }

  const route = (bridge: Bridge<HostRequest, HostReply>, message: HostReply): void => {
    if (message.type === 'line') {
      onLine(message.text)
      return
    }
    if (bridge !== current.bridge) {
      return
    }
    if (message.type === 'watch-line') {
      if (watchListeners.size === 0) {
        onLine(message.text)
      }
      for (const listener of [...watchListeners]) {
        listener(message.text)
      }
    } else if (message.type === 'scan') {
      const { type: _type, ...rest } = message
      const scan = { ...rest, scan: scanBase + rest.scan }
      lastScan = Math.max(lastScan, scan.scan)
      current.version = scan.version ?? current.version
      recordVersions()
      if (scanListeners.size === 0) {
        scanBacklog.push(scan)
      }
      for (const listener of [...scanListeners]) {
        listener(scan)
      }
    }
  }

  const launch = (links: readonly PackageLink[] | undefined): ScriptChild => {
    const { execArgv, env, readPaths } = scriptProcessOptions(options.folder, {
      link: false,
      slots: true,
      ...builtIn,
      ...(options.nodeVersion === undefined ? {} : { nodeVersion: options.nodeVersion }),
      ...(options.platform === undefined ? {} : { platform: options.platform }),
      ...(links === undefined ? {} : { links }),
      ...(options.readPathsLimit === undefined ? {} : { readPathsLimit: options.readPathsLimit }),
    })
    const versions = sideVersions(options.folder)
    const bridge = startBridge<HostRequest, HostReply>({
      modulePath: PROCESS_FILE,
      execArgv,
      env,
      ...(options.closeKillMs === undefined ? {} : { killAfterMs: options.closeKillMs }),
    })
    bridges.add(bridge)
    if (readPaths?.warning !== undefined) {
      onWarning(readPaths.warning)
    }
    let answer: (reply: StartReply) => void = () => undefined
    const ready = new Promise<StartReply>((resolve) => {
      answer = resolve
    })
    bridge.onMessage((message) => {
      if (message.type === 'ready' || message.type === 'start-failed') {
        answer(message)
      } else {
        route(bridge, message)
      }
    })
    return {
      bridge,
      readPaths,
      versions,
      ready,
      fail: (message) => {
        answer({ type: 'start-failed', message })
      },
    }
  }

  const post = (child: ScriptChild, restart?: { earlier: [number, ScriptDigests][]; from: number }): void => {
    child.bridge.post({
      type: 'start',
      folder: options.folder,
      ...builtIn,
      targets: options.targets ?? [],
      ...(options.byteIndex === undefined ? {} : { byteIndex: options.byteIndex }),
      ...(options.isPerson === undefined ? {} : { gated: true }),
      ...(options.quietMs === undefined ? {} : { quietMs: options.quietMs }),
      ...(options.warnEvery === undefined ? {} : { warnEvery: options.warnEvery }),
      ...restart,
    })
  }

  /**
   * The answer of the process to `start`, in the limit of the start.
   */
  const answerOf = async (child: ScriptChild): Promise<StartReply> => {
    let cancel: (() => void) | undefined
    try {
      await options.holdStart
      const limit = new Promise<never>((_resolve, reject) => {
        cancel = limitTimer.set(() => {
          reject(new Error(`the script process did not start in ${startTimeoutMs / 1000} seconds`))
        }, startTimeoutMs)
      })
      return await Promise.race([child.ready, limit])
    } finally {
      cancel?.()
    }
  }

  const retire = async (bridge: Bridge<HostRequest, HostReply>): Promise<void> => {
    await bridge.close()
    bridges.delete(bridge)
  }

  const initialChild = launch(options.links)
  current = {
    bridge: initialChild.bridge,
    readPaths: initialChild.readPaths,
    versions: initialChild.versions,
    pid: 0,
    version: 1,
    byDigests: new Set(),
  }
  post(initialChild)
  let first: StartReply
  try {
    first = await answerOf(initialChild)
  } catch (error) {
    void initialChild.bridge.close()
    throw error
  }
  if (first.type === 'start-failed') {
    void initialChild.bridge.close()
    throw new ScriptError(first.message)
  }
  current.pid = first.pid

  let closed = false
  let closing: Promise<void> | undefined
  const makeTasks = (links: readonly PackageLink[] | undefined): TaskProcess =>
    startTaskProcess({
      folder: options.folder,
      ...builtIn,
      slots: true,
      ...(links === undefined ? {} : { links }),
      targets: options.targets ?? [],
      bytes: options.taskBytes ?? (() => Promise.reject(new Error(NO_TASK_BYTES))),
      onLine,
      ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
      ...(options.model === undefined ? {} : { model: options.model }),
    })
  let taskProcess = makeTasks(options.links)
  const taskProcesses = new Set([taskProcess])
  const eachTasks = async (end: (tasks: TaskProcess) => Promise<void>): Promise<void> => {
    await Promise.all([...taskProcesses].map(end))
  }
  const tasks: TaskProcess = {
    execute: (request, signal, progress) => taskProcess.execute(request, signal, progress),
    get running() {
      return [...taskProcesses].reduce((sum, each) => sum + each.running, 0)
    },
    close: () => eachTasks((each) => each.close()),
    closeWhenIdle: () => eachTasks((each) => each.closeWhenIdle()),
  }

  const downListeners = new Set<(message: string) => void>()
  const refusedListeners = new Set<(input: RecordedInput, problems: readonly InputProblem[]) => void>()
  const proxy = createUpdateProxy({
    initial: first.initial,
    inputs: first.inputs,
    call: (request, limitMs) => initialChild.bridge.callSync(request, limitMs),
    callTimeoutMs,
    ...(options.byteIndex === undefined ? {} : { byteIndex: options.byteIndex }),
    ...(options.isPerson === undefined ? {} : { isPerson: options.isPerson }),
    ...(options.targets === undefined ? {} : { targets: options.targets }),
    onRefused: (input, problems) => {
      for (const listener of [...refusedListeners]) {
        listener(input, problems)
      }
    },
    onDown: (message) => {
      kill(current.pid)
      for (const listener of [...downListeners]) {
        listener(message)
      }
    },
  })

  const watchEnd = (bridge: Bridge<HostRequest, HostReply>): void => {
    bridge.onEnded(({ code, signal }) => {
      if (!closed && bridge === current.bridge) {
        proxy.ended(code, signal)
      }
    })
  }
  watchEnd(initialChild.bridge)

  let versionsId = 0
  const versionsOf = (bridge: Bridge<HostRequest, HostReply>): [number, ScriptDigests][] | undefined => {
    // The IDs of the apply calls are positive.
    const result = bridge.callSync({ id: --versionsId, type: 'versions' }, callTimeoutMs)
    return result.kind === 'reply' && result.reply.type === 'versions' ? result.reply.versions : undefined
  }

  const assertRunning = (): void => {
    if (closed) {
      throw new Error('The script host is closed.')
    }
    if (proxy.state === 'down') {
      throw new Error('The workbench script process is not running. Restart the workbench.')
    }
  }

  let restarting = false
  const restart = async (from: number): Promise<HostRestart> => {
    assertRunning()
    if (restarting) {
      throw new Error('A restart of the workbench script process runs.')
    }
    restarting = true
    let child: ScriptChild | undefined
    try {
      const previous = current.bridge
      const earlier = versionsOf(previous)
      if (earlier === undefined) {
        throw new Error('The workbench script process did not give its versions.')
      }
      const links = projectLinks(options.folder)
      const next = launch(links)
      child = next
      watchEnd(next.bridge)
      next.bridge.onEnded(() => {
        next.fail('the script process ended before it started')
      })
      post(next, { earlier, from })
      const reply = await answerOf(next)
      assertRunning()
      if (reply.type === 'start-failed') {
        throw new ScriptError(reply.message)
      }
      let switched = false
      const cancel = proxy.switchAt(
        (request, limitMs) => next.bridge.callSync(request, limitMs),
        () => {
          switched = true
          scanBase = lastScan
          current = {
            bridge: next.bridge,
            readPaths: next.readPaths,
            versions: next.versions,
            pid: reply.pid,
            version: reply.version,
            byDigests: new Set(earlier.map(([version]) => version).filter((version) => version !== reply.version)),
          }
          const retired = taskProcess
          taskProcess = makeTasks(links)
          taskProcesses.add(taskProcess)
          void retired.closeWhenIdle().then(() => taskProcesses.delete(retired))
        },
      )
      let over = false
      const finish = (): void => {
        if (over) {
          return
        }
        over = true
        restarting = false
        if (switched) {
          void retire(previous)
          next.bridge.post({ type: 'watch' })
        } else {
          cancel()
          void retire(next.bridge)
        }
      }
      return { version: reply.version, digest: reply.digest, changed: reply.changed, commit: finish, abort: finish }
    } catch (error) {
      restarting = false
      if (child !== undefined) {
        await retire(child.bridge)
      }
      throw error
    }
  }

  const isCurrentScan = (scan: number): boolean => scan > scanBase

  return {
    get pid() {
      return current.pid
    },
    update: proxy.update,
    tasks,
    missingPackages: () => {
      const packages = scriptPackages(options.folder)
      if (packages === undefined || current.readPaths === undefined || outsideLinks(packages.root).length > 0) {
        return []
      }
      return packagesForNewProcess(packages, current.readPaths, current.versions)
    },
    isCurrentScan,
    restart,
    reloadFromDigests: (version) => {
      if (closed || proxy.state === 'down' || !current.byDigests.has(version)) {
        return undefined
      }
      const versions = new Map(versionsOf(current.bridge))
      const from = versions.get(version)
      const to = versions.get(current.version)
      return from === undefined || to === undefined ?
          undefined
        : { version: current.version, digest: to.digest, changed: changedDigests(from, to) }
    },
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
      // The scan of an earlier process gets no answer.
      if (isCurrentScan(scan)) {
        current.bridge.post({ type: 'scanned', scan: scan - scanBase, result })
      }
    },
    close: () => {
      closed = true
      closing ??= Promise.all([...[...bridges].map((bridge) => bridge.close()), tasks.close()]).then(() => undefined)
      return closing
    },
  }
}
