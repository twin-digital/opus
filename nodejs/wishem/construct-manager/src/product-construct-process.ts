/**
 * The entry of a product construct process. The launcher `childProcessLauncher` forks this file.
 * The messages on the IPC channel are in `launchers.ts`.
 */
import { withBytes } from '@thrashplay/wishem-host-nodejs/bytes-handler'
import { serveHub } from '@thrashplay/wishem-host-nodejs/serve-hub'
import type { HubServer } from '@thrashplay/wishem-host-nodejs/serve-hub'
import { serveLink } from '@thrashplay/wishem-hub'
import type { Checkpoint, Hub } from '@thrashplay/wishem-hub'
import { TASKS_RESTORE } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { loadScripts, loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { taskWarnings } from '@thrashplay/wishem-scripts'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { handleScriptErrors } from '@thrashplay/wishem-scripts/script-errors'
import type { ScriptsWatch } from '@thrashplay/wishem-scripts/node'
import { attachTaskRunner, createRestartLibrary, createScriptLibrary } from '@thrashplay/wishem-update'
import type {
  BytesAddPayload,
  ScriptDigests,
  ScriptLibrary,
  ScriptsPort,
  TaskRunner,
  TasksPart,
  UpdatePart,
} from '@thrashplay/wishem-update'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { versionsOf } from './library-versions.js'
import { createBytesRequests, createTaskCalls } from './process-bytes.js'
import type { BytesRequests, TaskCalls } from './process-bytes.js'
import { attachScriptsWithLines, createProductHub, startProductClock } from './product-construct.js'
import { changedDigests } from './script-host/digests.js'
import { watchProductScripts } from './watch-product-scripts.js'

interface StartMessage {
  t: 'start'
  id: string
  model: Model
  running: boolean
  bytes?: ByteIndexPart
  stepMs?: number
  productScripts?: string
  readsBytes?: boolean
  /**
   * The parent runs the tasks of the construct.
   */
  tasks?: boolean
  answerMs?: number
  /**
   * No watch of the product scripts and no clock.
   */
  playTest?: boolean
  /**
   * The process only loads the scripts and answers `loaded`. `resume` makes the hub.
   */
  restart?: true
  /**
   * For tests: `freeze` answers `freeze-held` and waits for `freeze-release` before the check.
   */
  holdFreeze?: true
}

interface ResumeMessage {
  t: 'resume'
  from: Checkpoint
  earlier: [number, ScriptDigests][]
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * One line for each script that runs a task at each tick of `time/advance`.
 */
const printTaskWarnings = (set: ScriptSet): void => {
  for (const warning of taskWarnings(set.scripts)) {
    console.error(warning)
  }
}

const send = (message: object): Promise<void> =>
  new Promise((resolve) => {
    if (process.send === undefined || !process.connected) {
      resolve()
      return
    }
    process.send(message, () => {
      resolve()
    })
  })

handleScriptErrors((line) => {
  console.error(line)
})

let hub: Hub | undefined
let server: HubServer | undefined
/**
 * The port of the last server of the link.
 */
let servedPort = 0
let clock: { stop(): void } | undefined
let watch: ScriptsWatch | undefined
let folder: string | undefined
let library: ScriptLibrary | undefined
let scriptsPort: ScriptsPort | undefined
/**
 * The start of a process that waits for `resume`.
 */
let restart: { message: StartMessage; set: ScriptSet | undefined } | undefined
/**
 * True after `resume`: the watch starts at `serve`.
 */
let resumed = false
let holdFreeze = false
let releaseFreeze: (() => void) | undefined
/**
 * The last `freeze`. A `thaw` waits for its end.
 */
let freezing: Promise<void> = Promise.resolve()
let stepMs: number | undefined
let playTest = false
let bytesRequests: BytesRequests | undefined
let taskCalls: TaskCalls | undefined
let runner: TaskRunner | undefined
let ending = false

const end = async (code: number): Promise<void> => {
  if (ending) {
    return
  }
  ending = true
  try {
    clock?.stop()
    watch?.close()
    if (server === undefined) {
      hub?.stop()
    } else {
      await server.close()
    }
  } catch {
    // The process ends in any case.
  }
  process.exit(code)
}

const fail = async (error: unknown): Promise<void> => {
  await send({ t: 'failed', message: messageOf(error) })
  await end(1)
}

const printError = (line: string): void => {
  console.error(line)
}

/**
 * Makes and starts the hub, and attaches the task runner.
 */
const openHub = (message: StartMessage, from?: Checkpoint): Hub => {
  const opened = createProductHub({
    model: message.model,
    ...(library === undefined ? {} : { library }),
    running: message.running,
    ...(message.bytes === undefined ? {} : { bytes: message.bytes }),
    ...(stepMs === undefined ? {} : { stepMs }),
    ...(from === undefined ? {} : { from }),
    onError: (error) => {
      console.error(messageOf(error))
    },
  })
  hub = opened
  opened.start()
  if (message.tasks === true) {
    taskCalls = createTaskCalls({ send })
    runner = attachTaskRunner(opened, { execute: taskCalls.execute, onLine: printError })
  }
  return opened
}

/**
 * Watches the folder from the last set of the library. Each scan that loads sends `scanned` with the result `loaded`.
 * With `silentFirstScan`, the first scan sends none. A closed watch changes nothing.
 */
const startWatch = async (silentFirstScan: boolean): Promise<void> => {
  const port = scriptsPort
  if (folder === undefined || port === undefined || library === undefined || playTest) {
    return
  }
  let closed = false
  let silent = silentFirstScan
  // A scan that runs at the close gets no answer, so it ends here.
  const never = () => new Promise<never>(() => undefined)
  const started = await watchProductScripts(
    folder,
    {
      ...port,
      reload: (next) => {
        if (closed) {
          return never()
        }
        printTaskWarnings(next)
        return port.reload(next)
      },
      reloadFailed: (message) => (closed ? never() : port.reloadFailed(message)),
    },
    library.get(library.latest) as ScriptSet,
    {
      firstVersion: library.latest,
      onScan: ({ submitted, error, digest }) => {
        const skip = silent
        silent = false
        if (!skip && submitted !== undefined) {
          void submitted.then(
            (result) => send({ t: 'scanned', loaded: error === undefined && (result as { ok: boolean }).ok, digest }),
            () => undefined,
          )
        }
      },
    },
  )
  watch = {
    close: () => {
      closed = true
      started.close()
    },
  }
}

const onStart = async (message: StartMessage): Promise<void> => {
  try {
    await send({ t: 'starting' })
    folder = message.productScripts
    playTest = message.playTest === true
    const set =
      folder === undefined ? undefined : (
        await loadScriptSet(folder, { productProcess: playTest ? 'play-test' : 'play' })
      )
    stepMs = message.stepMs
    holdFreeze = message.holdFreeze === true
    if (message.readsBytes === true) {
      bytesRequests = createBytesRequests({ send, answerMs: message.answerMs ?? 5000 })
    }
    if (message.restart === true) {
      restart = { message, set }
      await send({ t: 'loaded', digest: set?.digest ?? '' })
      return
    }
    library = set === undefined ? undefined : createScriptLibrary(set)
    const opened = openHub(message)
    if (set !== undefined) {
      printTaskWarnings(set)
      scriptsPort = attachScriptsWithLines(opened, printError, library)
      await startWatch(false)
    }
    serveLink(opened, ipcChannel(process as unknown as IpcEndpoint))
    await send({ t: 'ready' })
  } catch (error) {
    await fail(error)
  }
}

/**
 * Reloads at the next version when the set differs from the version of the part, and prints the line of the load.
 * A part that holds a `reloadError` gets a reload at its own version when the set equals that version.
 */
const reloadSet = async (part: UpdatePart, earlier: ScriptDigests | undefined, set: ScriptSet): Promise<void> => {
  let { version } = part
  let changed: readonly string[] = []
  const differs = set.digest !== part.digest
  if ((differs || part.reloadError !== null) && library !== undefined && scriptsPort !== undefined) {
    if (differs) {
      // The restart library can hold the set at an earlier version.
      version = library.get(part.version + 1)?.digest === set.digest ? part.version + 1 : library.add(set)
      changed = changedDigests(earlier, set)
    }
    const result = await scriptsPort.reloaded(version, set.digest, changed)
    if (!result.ok) {
      throw new Error(result.problems.map((problem) => problem.message).join('; ') || result.reason)
    }
  }
  console.log(
    `the scripts are loaded again (version ${String(version)})${changed.length === 0 ? '' : `: ${changed.join(', ')}`}`,
  )
}

const onResume = async ({ from, earlier }: ResumeMessage): Promise<void> => {
  try {
    if (restart === undefined) {
      throw new Error('The construct does not wait for a state.')
    }
    const { message, set } = restart
    restart = undefined
    resumed = true
    const part = from.state.update as UpdatePart
    // A version after the version of the part is not in the new record.
    const versions = new Map(earlier.filter(([version]) => version <= part.version))
    library = set === undefined ? undefined : createRestartLibrary(versions, set)
    const opened = openHub(message, from)
    if (set !== undefined) {
      printTaskWarnings(set)
      scriptsPort = attachScriptsWithLines(opened, printError, library, { resumed: true })
      await reloadSet(part, versions.get(part.version), set)
    }
    serveLink(opened, ipcChannel(process as unknown as IpcEndpoint))
    await send({ t: 'ready' })
  } catch (error) {
    await fail(error)
  }
}

const onBytesAdd = async (message: { request?: unknown; payload?: unknown }): Promise<void> => {
  try {
    if (runner === undefined) {
      throw new Error('The construct runs no tasks.')
    }
    await runner.addBytes(message.payload as BytesAddPayload)
    await send({ t: 'task-bytes-answer', request: message.request })
  } catch (error) {
    await send({ t: 'task-bytes-answer', request: message.request, error: messageOf(error) })
  }
}

const checkScripts = async (folder: string): Promise<object> => {
  try {
    return { t: 'checked', count: (await loadScripts(folder, { productProcess: 'check' })).length }
  } catch (error) {
    const folderOfError = (error as { packageFolder?: unknown } | null)?.packageFolder
    const packageFolder = typeof folderOfError === 'string' ? folderOfError : undefined
    return {
      t: 'refused',
      reason: 'scripts',
      message: messageOf(error),
      ...(packageFolder === undefined ? {} : { packageFolder }),
    }
  }
}

const onCheckScripts = async (folder: string): Promise<void> => {
  await send({ t: 'checking' })
  await send(await checkScripts(folder))
  process.exit(0)
}

/**
 * Serves the link of the hub on the port, and starts the clock.
 */
const serve = async (liveHub: Hub, port: number): Promise<string> => {
  const requests = bytesRequests
  server = await serveHub(liveHub, {
    port,
    refusedInputs: [TASKS_RESTORE],
    ...(requests === undefined ?
      {}
    : {
        handleRequest: withBytes([
          { entries: () => liveHub.read().bytes as ByteIndexPart | undefined, read: (hash) => requests.read(hash) },
        ]),
      }),
  })
  servedPort = Number(new URL(server.url).port)
  startTicks(liveHub)
  return server.linkUrl
}

const startTicks = (liveHub: Hub): void => {
  if (!playTest) {
    clock = startProductClock(liveHub, stepMs === undefined ? {} : { stepMs })
  }
}

const onServe = async (port = 0): Promise<void> => {
  try {
    if (hub === undefined) {
      throw new Error('The construct has not started.')
    }
    const linkUrl = await serve(hub, port)
    if (resumed) {
      await startWatch(false)
    }
    await send({ t: 'serving', linkUrl })
  } catch (error) {
    await fail(error)
  }
}

/**
 * True when a task runs or a fault is held.
 */
const isBusy = (state: Readonly<Record<string, unknown>>): boolean =>
  Object.values(state.tasks as TasksPart).some((entry) => entry.status === 'working') ||
  (state.update as UpdatePart).fault !== null

/**
 * Stops the clock and the watch, and checks the state. Then releases the port and gives the state, with the hub running.
 */
const onFreeze = async (): Promise<void> => {
  try {
    if (hub === undefined || server === undefined) {
      throw new Error('The construct does not serve.')
    }
    clock?.stop()
    clock = undefined
    watch?.close()
    watch = undefined
    if (holdFreeze) {
      const released = new Promise<void>((resolve) => {
        releaseFreeze = resolve
      })
      await send({ t: 'freeze-held' })
      await released
    }
    if (isBusy(hub.read())) {
      startTicks(hub)
      await startWatch(true)
      await send({ t: 'busy' })
      return
    }
    await server.close({ keepHub: true })
    server = undefined
    await send({
      t: 'frozen',
      seq: hub.seq,
      state: hub.read(),
      versions: library === undefined ? [] : versionsOf(library),
    })
  } catch (error) {
    await fail(error)
  }
}

const onThaw = async (): Promise<void> => {
  try {
    releaseFreeze?.()
    await freezing
    if (hub === undefined) {
      throw new Error('The construct has not started.')
    }
    // A freeze that answered `busy` left the server.
    if (server !== undefined) {
      await send({ t: 'serving', linkUrl: server.linkUrl })
      return
    }
    const linkUrl = await serve(hub, servedPort)
    await startWatch(true)
    await send({ t: 'serving', linkUrl })
  } catch (error) {
    await fail(error)
  }
}

if (process.send === undefined) {
  console.error('This file runs as a child process with an IPC channel.')
  process.exit(1)
}

// A terminal sends SIGINT to the full process group. The child ends through `stop` or the disconnect.
process.on('SIGINT', () => undefined)

process.on('disconnect', () => {
  void end(0)
})

process.on('message', (message: unknown) => {
  const { t } = (typeof message === 'object' && message !== null ? message : {}) as { t?: unknown }
  if (t === 'start') {
    void onStart(message as StartMessage)
  } else if (t === 'serve') {
    void onServe((message as { port?: number }).port)
  } else if (t === 'resume') {
    void onResume(message as ResumeMessage)
  } else if (t === 'freeze') {
    freezing = onFreeze()
  } else if (t === 'freeze-release') {
    releaseFreeze?.()
  } else if (t === 'thaw') {
    void onThaw()
  } else if (t === 'bytes-answer') {
    bytesRequests?.answer(message)
  } else if (t === 'task-progress' || t === 'task-done') {
    taskCalls?.message(message)
  } else if (t === 'task-bytes-add') {
    void onBytesAdd(message as { request?: unknown; payload?: unknown })
  } else if (t === 'ping') {
    void send({ t: 'pong' })
  } else if (t === 'check-scripts') {
    void onCheckScripts(String((message as { folder?: unknown }).folder))
  } else if (t === 'stop') {
    void end(0)
  }
})
