/**
 * The entry of a product construct process. The launcher `childProcessLauncher` forks this file.
 * The messages on the IPC channel are in `launchers.ts`.
 */
import { Worker } from 'node:worker_threads'
import { serveHub } from '@thrashplay/wishem-host-nodejs'
import type { HubServer } from '@thrashplay/wishem-host-nodejs'
import { serveLink } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import type { Model } from '@thrashplay/wishem-core'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { checkBehaviors } from '@thrashplay/wishem-update'
import type { NativeBehavior } from '@thrashplay/wishem-update'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { attachScriptsWithLines, createProductHub, startProductClock } from './product-construct.js'

interface StartMessage {
  t: 'start'
  id: string
  model: Model
  running: boolean
  stepMs?: number
  productCode?: string
  productScripts?: string
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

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

let hub: Hub | undefined
let server: HubServer | undefined
let clock: { stop(): void } | undefined
let stepMs: number | undefined
let ending = false

const end = async (code: number): Promise<void> => {
  if (ending) {
    return
  }
  ending = true
  try {
    clock?.stop()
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

const loadBehaviors = async (productCode: string | undefined): Promise<readonly NativeBehavior[]> => {
  if (productCode === undefined) {
    return []
  }
  const loaded = (await import(productCode)) as { behaviors?: unknown }
  return checkBehaviors(loaded.behaviors)
}

const loadProductScripts = async (folder: string | undefined): Promise<readonly LoadedScript[] | undefined> =>
  folder === undefined ? undefined : loadScripts(folder)

const onStart = async (message: StartMessage): Promise<void> => {
  try {
    const behaviors = await loadBehaviors(message.productCode)
    const scripts = await loadProductScripts(message.productScripts)
    stepMs = message.stepMs
    hub = createProductHub({
      model: message.model,
      behaviors,
      ...(scripts === undefined ? {} : { scripts }),
      running: message.running,
      ...(stepMs === undefined ? {} : { stepMs }),
      onError: (error) => {
        console.error(messageOf(error))
      },
    })
    hub.start()
    if (scripts !== undefined) {
      attachScriptsWithLines(hub, (line) => {
        console.error(line)
      })
    }
    serveLink(hub, ipcChannel(process as unknown as IpcEndpoint))
    await send({ t: 'ready' })
  } catch (error) {
    await fail(error)
  }
}

const check = async (productCode: string): Promise<object> => {
  let loaded: { behaviors?: unknown }
  try {
    loaded = (await import(productCode)) as { behaviors?: unknown }
  } catch (error) {
    return { t: 'refused', reason: 'load', message: messageOf(error) }
  }
  try {
    return { t: 'checked', count: checkBehaviors(loaded.behaviors).length }
  } catch (error) {
    return { t: 'refused', reason: 'behaviors', message: messageOf(error) }
  }
}

const onCheck = async (productCode: string): Promise<void> => {
  await send(await check(productCode))
  process.exit(0)
}

const checkScripts = async (folder: string): Promise<object> => {
  try {
    return { t: 'checked', count: (await loadScripts(folder)).length }
  } catch (error) {
    return { t: 'refused', reason: 'scripts', message: messageOf(error) }
  }
}

const onCheckScripts = async (folder: string): Promise<void> => {
  await send(await checkScripts(folder))
  process.exit(0)
}

const onServe = async (): Promise<void> => {
  try {
    if (hub === undefined) {
      throw new Error('The construct has not started.')
    }
    server = await serveHub(hub, { port: 0 })
    clock = startProductClock(hub, stepMs === undefined ? {} : { stepMs })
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

/** Runs in a worker thread, so it also runs while the main thread is blocked. */
const WATCHDOG_CODE = `
const { workerData } = require('node:worker_threads')
setInterval(() => {
  let parentAlive = process.ppid === workerData.parentPid
  if (parentAlive) {
    try {
      process.kill(workerData.parentPid, 0)
    } catch {
      parentAlive = false
    }
  }
  if (!parentAlive) {
    process.kill(process.pid, 'SIGKILL')
  }
}, workerData.intervalMs)
`

// The watchdog ends the child at most 0.5 seconds after the parent ends, also for a blocked main thread.
new Worker(WATCHDOG_CODE, { eval: true, workerData: { parentPid: process.ppid, intervalMs: 500 } }).unref()

process.on('disconnect', () => {
  void end(0)
})

process.on('message', (message: unknown) => {
  const { t } = (typeof message === 'object' && message !== null ? message : {}) as { t?: unknown }
  if (t === 'start') {
    void onStart(message as StartMessage)
  } else if (t === 'serve') {
    void onServe()
  } else if (t === 'ping') {
    void send({ t: 'pong' })
  } else if (t === 'check') {
    void onCheck(String((message as { productCode?: unknown }).productCode))
  } else if (t === 'check-scripts') {
    void onCheckScripts(String((message as { folder?: unknown }).folder))
  } else if (t === 'stop') {
    void end(0)
  }
})
