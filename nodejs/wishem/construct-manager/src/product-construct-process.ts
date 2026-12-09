/**
 * The entry of a product construct process. The launcher `childProcessLauncher` forks this file.
 * The messages on the IPC channel are in `launchers.ts`.
 */
import { withBytes } from '@thrashplay/wishem-host-nodejs/bytes-handler'
import { serveHub } from '@thrashplay/wishem-host-nodejs/serve-hub'
import type { HubServer } from '@thrashplay/wishem-host-nodejs/serve-hub'
import { serveLink } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { TASKS_RESTORE } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { loadScripts, loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { taskWarnings } from '@thrashplay/wishem-scripts'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { handleScriptErrors } from '@thrashplay/wishem-scripts/script-errors'
import type { ScriptsWatch } from '@thrashplay/wishem-scripts/node'
import { attachTaskRunner, createScriptLibrary } from '@thrashplay/wishem-update'
import type { BytesAddPayload, TaskRunner } from '@thrashplay/wishem-update'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { createBytesRequests, createTaskCalls } from './process-bytes.js'
import type { BytesRequests, TaskCalls } from './process-bytes.js'
import { attachScriptsWithLines, createProductHub, startProductClock } from './product-construct.js'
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
let clock: { stop(): void } | undefined
let watch: ScriptsWatch | undefined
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

const onStart = async (message: StartMessage): Promise<void> => {
  try {
    await send({ t: 'starting' })
    const folder = message.productScripts
    const set = folder === undefined ? undefined : await loadScriptSet(folder)
    const library = set === undefined ? undefined : createScriptLibrary(set)
    stepMs = message.stepMs
    playTest = message.playTest === true
    if (message.readsBytes === true) {
      bytesRequests = createBytesRequests({ send, answerMs: message.answerMs ?? 5000 })
    }
    hub = createProductHub({
      model: message.model,
      ...(library === undefined ? {} : { library }),
      running: message.running,
      ...(message.bytes === undefined ? {} : { bytes: message.bytes }),
      ...(stepMs === undefined ? {} : { stepMs }),
      onError: (error) => {
        console.error(messageOf(error))
      },
    })
    hub.start()
    if (message.tasks === true) {
      taskCalls = createTaskCalls({ send })
      runner = attachTaskRunner(hub, {
        execute: taskCalls.execute,
        onLine: (line) => {
          console.error(line)
        },
      })
    }
    if (folder !== undefined && set !== undefined) {
      printTaskWarnings(set)
      const port = attachScriptsWithLines(
        hub,
        (line) => {
          console.error(line)
        },
        library,
      )
      if (!playTest) {
        const reload = port.reload.bind(port)
        watch = await watchProductScripts(
          folder,
          {
            ...port,
            reload: (next) => {
              printTaskWarnings(next)
              return reload(next)
            },
          },
          set,
        )
      }
    }
    serveLink(hub, ipcChannel(process as unknown as IpcEndpoint))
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
    return { t: 'checked', count: (await loadScripts(folder)).length }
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

const onServe = async (): Promise<void> => {
  try {
    if (hub === undefined) {
      throw new Error('The construct has not started.')
    }
    const requests = bytesRequests
    const liveHub = hub
    server = await serveHub(hub, {
      port: 0,
      refusedInputs: [TASKS_RESTORE],
      ...(requests === undefined ?
        {}
      : {
          handleRequest: withBytes([
            { entries: () => liveHub.read().bytes as ByteIndexPart | undefined, read: (hash) => requests.read(hash) },
          ]),
        }),
    })
    if (!playTest) {
      clock = startProductClock(hub, stepMs === undefined ? {} : { stepMs })
    }
    await send({ t: 'serving', linkUrl: server.linkUrl })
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
    void onServe()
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
