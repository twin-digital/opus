import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import type { ClockTimer } from '@thrashplay/wishem-clock'
import { isBytesHash } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { openLink } from '@thrashplay/wishem-hub'
import type { Hub, Port, RemoteLink, SubmitResult } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import type { PackageLink } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary } from '@thrashplay/wishem-update'
import type { ScriptsPort } from '@thrashplay/wishem-update'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID } from './ids.js'
import { relayTasks } from './launcher-tasks.js'
import type { TaskRelay } from './launcher-tasks.js'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { startProductConstruct } from './product-construct.js'
import type { ReadBytes } from './product-construct.js'
import { startReaper } from './reaper.js'
import { scriptProcessOptions } from './script-process.js'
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
}

export interface LaunchHooks {
  /**
   * Each line of the standard output and the standard error of the construct.
   */
  onLine?: (line: string) => void
  /**
   * Called one time when the process exists, before the link opens.
   */
  onProcess?: (pid: number) => void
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
   * For tests: the `readPathsLimit` of `scriptProcessOptions` for the product construct process.
   */
  readPathsLimit?: number
}

export type ProductScriptsCheck =
  { ok: true; count: number } | { ok: false; reason: 'load' | 'scripts'; message: string; packageFolder?: string }

export interface CheckProductScriptsOptions {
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
const serveBytes = (child: ChildProcess, readBytes: ReadBytes, answerMs: number): (() => void) => {
  const queue: { request: number; hash: string }[] = []
  const timers = new Set<NodeJS.Timeout>()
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
      clearTimeout(timer)
      timers.delete(timer)
      answer(request, body, () => {
        active -= 1
        pump()
      })
    }
    const timer = setTimeout(() => {
      finish({ error: true })
    }, answerMs)
    timers.add(timer)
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
    for (const timer of timers) {
      clearTimeout(timer)
    }
    timers.clear()
  }
}

const objectOf = (message: unknown): Record<string, unknown> =>
  (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>

/**
 * Waits for a control message of the child. Rejects with the message of `failed`, or when the child ends.
 */
const waitFor = (child: ChildProcess, ended: Promise<string>, type: string): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    const onMessage = (message: unknown) => {
      const item = (typeof message === 'object' && message !== null ? message : {}) as Record<string, unknown>
      if (item.t === type) {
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
 * Starts each product construct in a product construct process. Rejects with the reason of a failed start, and then no process stays.
 */
export const childProcessLauncher =
  (options: ChildProcessLauncherOptions = {}): ProductConstructLauncher =>
  async (start, hooks = {}) => {
    const { execArgv, env, readPaths } = scriptProcessOptions(options.productScripts, {
      link: true,
      slots: true,
      ...(options.links === undefined ? {} : { links: options.links }),
      ...(options.readPathsLimit === undefined ? {} : { readPathsLimit: options.readPathsLimit }),
    })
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
    let closeCalled = false
    let finished = false
    let endReason: string | undefined
    const closed = new Promise<string>((resolve) => {
      child.once('close', (code, signal) => {
        finished = true
        resolve(endReason ?? exitText(code, signal))
      })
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
      reportError(`The process of the construct had an error: ${messageOf(error)}`)
      try {
        child.kill('SIGKILL')
      } catch {
        // The process is gone.
      }
    }
    child.on('error', fail)
    const sendToChild = (message: object) => {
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
        child.kill('SIGKILL')
      }
    }
    const answerMs = options.answerMs ?? DEFAULT_ANSWER_MS
    const relay: TaskRelay | undefined =
      options.productScripts === undefined || start.playTest !== undefined ?
        undefined
      : relayTasks(child, {
          folder: options.productScripts,
          ...(options.links === undefined ? {} : { links: options.links }),
          ...(options.writeBytes === undefined ? {} : { writeBytes: options.writeBytes }),
          ...(options.readBytes === undefined ? {} : { readBytes: options.readBytes }),
          ...(options.readSecrets === undefined ? {} : { readSecrets: options.readSecrets }),
          answerMs,
          ...(hooks.onLine === undefined ? {} : { onLine: hooks.onLine }),
        })
    void closed.then(() => relay?.close())
    const answerText = `The construct did not answer in ${secondsText(answerMs)}.`
    const processStartMs = options.processStartMs ?? DEFAULT_PROCESS_START_MS
    const startMs = options.startMs ?? DEFAULT_START_MS
    if (options.readBytes !== undefined) {
      const drop = serveBytes(child, options.readBytes, answerMs)
      void closed.then(drop)
    }
    let startTimer = setTimeout(() => {
      killFor(`The process of the construct did not start in ${secondsText(processStartMs)}.`)
    }, processStartMs)
    const onStarting = (message: unknown) => {
      if (objectOf(message).t === 'starting') {
        // A script can send messages, so the limit starts one time.
        child.off('message', onStarting)
        clearTimeout(startTimer)
        startTimer = setTimeout(() => {
          killFor(`The construct did not start in ${secondsText(startMs)}.`)
        }, startMs)
      }
    }
    child.on('message', onStarting)
    const endStartLimit = () => {
      child.off('message', onStarting)
      clearTimeout(startTimer)
    }

    const kill = async (): Promise<void> => {
      if (!finished) {
        child.kill('SIGKILL')
      }
      await closed
      await relay?.close()
    }

    const inputId = start.playTest?.input ?? CONSTRUCT_MANAGER_ID
    let link: RemoteLink | undefined
    let linkUrl: string
    try {
      if (child.pid === undefined) {
        throw new Error('The process of the construct did not start.')
      }
      hooks.onProcess?.(child.pid)
      const ready = waitFor(child, stopped, 'ready')
      sendToChild({
        t: 'start',
        id: start.id,
        model: start.model,
        running: start.running,
        ...(start.bytes === undefined ? {} : { bytes: start.bytes }),
        ...(options.stepMs === undefined ? {} : { stepMs: options.stepMs }),
        ...(options.productScripts === undefined ? {} : { productScripts: options.productScripts }),
        ...(options.readBytes === undefined ? {} : { readsBytes: true, answerMs }),
        ...(relay === undefined ? {} : { tasks: true }),
        ...(start.playTest === undefined ? {} : { playTest: true }),
      })
      await ready
      link = await Promise.race([
        openLink(ipcChannel(child as unknown as IpcEndpoint), [
          { id: inputId, kind: 'input' },
          { id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' },
        ]),
        stopped.then((text): never => {
          throw new Error(text)
        }),
      ])
      const serving = waitFor(child, stopped, 'serving')
      sendToChild({ t: 'serve' })
      linkUrl = String((await serving).linkUrl)
      endStartLimit()
    } catch (error) {
      endStartLimit()
      link?.close()
      await kill()
      throw new Error(messageOf(error), { cause: error })
    }

    const { pid } = child
    const linkInput = link.ports[inputId]
    const reader = link.ports[CONSTRUCT_MANAGER_READER_ID]
    // Each submit has a limit. A construct that does not answer gets killed.
    const input: Port = {
      ...linkInput,
      submit: (item) =>
        new Promise<SubmitResult>((resolve, reject) => {
          const timer = setTimeout(() => {
            killFor(answerText)
            reject(new Error(answerText))
          }, answerMs)
          linkInput.submit(item).then(
            (result) => {
              clearTimeout(timer)
              resolve(result)
            },
            (error: unknown) => {
              clearTimeout(timer)
              reject(error instanceof Error ? error : new Error(String(error)))
            },
          )
        }),
    }

    // The ping finds a child whose event loop does not run.
    let answerTimer: NodeJS.Timeout | undefined
    const onPong = (message: unknown) => {
      if (objectOf(message).t === 'pong') {
        clearTimeout(answerTimer)
        answerTimer = undefined
      }
    }
    child.on('message', onPong)
    const pinger = setInterval(() => {
      if (answerTimer === undefined && !finished) {
        answerTimer = setTimeout(() => {
          killFor(answerText)
        }, answerMs)
        sendToChild({ t: 'ping' })
      }
    }, options.pingMs ?? DEFAULT_PING_MS)
    const stopPinging = () => {
      clearInterval(pinger)
      clearTimeout(answerTimer)
      child.off('message', onPong)
    }
    void stopped.then(stopPinging)
    const stopMs = options.stopMs ?? DEFAULT_STOP_MS
    const openedLink = link
    let closing: Promise<void> | undefined

    return {
      id: start.id,
      linkUrl,
      pid,
      input,
      reader,
      ended: stopped.then((text) => (closeCalled ? new Promise<string>(() => undefined) : text)),
      close: () => {
        closing ??= (async () => {
          closeCalled = true
          stopPinging()
          input.close()
          reader.close()
          openedLink.close()
          if (finished) {
            await relay?.close()
            return
          }
          try {
            child.send({ t: 'stop' }, () => undefined)
          } catch {
            // The IPC channel is closed. The process ends on the disconnect.
          }
          const timer = setTimeout(() => {
            child.kill('SIGKILL')
          }, stopMs)
          try {
            await closed
            await relay?.close()
          } finally {
            clearTimeout(timer)
          }
        })()
        return closing
      },
    }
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
  const startMs = options.startMs ?? DEFAULT_PROCESS_START_MS
  const answerMs = options.answerMs ?? DEFAULT_ANSWER_MS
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
  const closed = new Promise<string>((resolve) => {
    child.once('close', (code, signal) => {
      resolve(exitText(code, signal))
    })
  })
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
  let timer: NodeJS.Timeout | undefined
  let onChecking: ((message: unknown) => void) | undefined
  const timeout = new Promise<ProductScriptsCheck>((resolve) => {
    const limit = (ms: number, verb: 'start' | 'end') =>
      setTimeout(() => {
        resolve({ ok: false, reason: 'load', message: `The check did not ${verb} in ${secondsText(ms)}.` })
      }, ms)
    timer = limit(startMs, 'start')
    const listener = (message: unknown) => {
      if (objectOf(message).t === 'checking') {
        // A script can send messages, so the limit starts one time.
        child.off('message', listener)
        clearTimeout(timer)
        timer = limit(answerMs, 'end')
      }
    }
    onChecking = listener
    child.on('message', listener)
  })
  try {
    child.send({ t: 'check-scripts', folder }, () => undefined)
    return await Promise.race([result, timeout])
  } finally {
    if (onChecking) {
      child.off('message', onChecking)
    }
    clearTimeout(timer)
    child.kill('SIGKILL')
    await closed
  }
}
