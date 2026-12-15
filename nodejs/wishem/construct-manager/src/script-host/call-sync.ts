import { MessageChannel, Worker, receiveMessageOnPort } from 'node:worker_threads'
import type { MessagePort } from 'node:worker_threads'

const WORKER_FILE = new URL('../../dist/script-host/worker.js', import.meta.url)
const CLOSE_LIMIT_MS = 7000

export type CallResult<Reply> =
  | { readonly kind: 'reply'; readonly reply: Reply }
  | { readonly kind: 'timed-out' }
  /**
   * The bridge is closed or closing.
   */
  | { readonly kind: 'closed' }
  | { readonly kind: 'ended'; readonly code: number | null; readonly signal: string | null }

/**
 * What the bridge worker sends to the thread that starts the bridge.
 */
export type FromWorker =
  | { kind: 'reply'; reply: unknown }
  | { kind: 'message'; message: unknown }
  | { kind: 'ended'; code: number | null; signal: string | null }

/**
 * What the thread that starts the bridge sends to the bridge worker.
 */
export type ToWorker =
  { kind: 'call'; id: number; request: unknown } | { kind: 'post'; message: unknown } | { kind: 'close' }

/**
 * The data that the bridge worker gets at its start.
 */
export interface WorkerInput {
  port: MessagePort
  flag: Int32Array
  modulePath: string
  execArgv: readonly string[]
  env: NodeJS.ProcessEnv
  killAfterMs?: number
}

export interface Bridge<Request, Reply> {
  /**
   * Posts the request to the worker, waits with `Atomics.wait` for at most `limitMs`, and reads the answer with
   * `receiveMessageOnPort`. Each `id` is unique: an answer that comes after its call timed out is never the answer of a
   * later call. After `close`, the call gives `closed` at once.
   */
  callSync: (request: Request & { id: number }, limitMs: number) => CallResult<Reply>
  /**
   * Gets each message of the child that is not the answer of a call. Messages wait in a backlog until a listener exists.
   */
  onMessage: (listener: (message: Reply) => void) => () => void
  /**
   * Gets the end of the child, once. The code and the signal are `null` when the worker ends and reports no end.
   */
  onEnded: (listener: (ended: { code: number | null; signal: string | null }) => void) => () => void
  /**
   * Sends a message to the child that is not a call.
   */
  post: (message: Request) => void
  /**
   * Sends a `close` message to the child, then `SIGKILL` after `killAfterMs`, then ends the worker thread. The bridge
   * handles each message that the worker posted before the promise resolves. Gives the same promise on each call.
   */
  close: () => Promise<void>
}

export interface BridgeOptions {
  modulePath: string
  execArgv: readonly string[]
  env: NodeJS.ProcessEnv
  /**
   * The time between the `close` message and `SIGKILL` in milliseconds. Default 5000.
   */
  killAfterMs?: number
}

/**
 * Starts the bridge worker thread, which forks `modulePath` with `execArgv` and `env`, and calls `startReaper` for the child.
 */
export const startBridge = <Request, Reply>(options: BridgeOptions): Bridge<Request, Reply> => {
  const { port1, port2 } = new MessageChannel()
  const flag = new Int32Array(new SharedArrayBuffer(4))
  const input: WorkerInput = {
    port: port2,
    flag,
    modulePath: options.modulePath,
    execArgv: options.execArgv,
    env: options.env,
    ...(options.killAfterMs === undefined ? {} : { killAfterMs: options.killAfterMs }),
  }
  const worker = new Worker(WORKER_FILE, { workerData: input, transferList: [port2], execArgv: [] })
  let ended: { code: number | null; signal: string | null } | undefined
  let endTold = false
  let current: { id: number; reply?: Reply } | undefined
  const listeners = new Set<(message: Reply) => void>()
  const endListeners = new Set<(ended: { code: number | null; signal: string | null }) => void>()
  const backlog: Reply[] = []
  let flushing = false

  const flush = (): void => {
    if (flushing || listeners.size === 0) {
      return
    }
    flushing = true
    queueMicrotask(() => {
      flushing = false
      for (let next = backlog.shift(); next !== undefined; next = backlog.shift()) {
        for (const listener of [...listeners]) {
          listener(next)
        }
      }
    })
  }

  const tellEnd = (value: { code: number | null; signal: string | null }): void => {
    ended = value
    if (!endTold) {
      endTold = true
      for (const listener of [...endListeners]) {
        listener(value)
      }
    }
  }

  /**
   * Handles one message of the worker.
   */
  const handle = (message: FromWorker): void => {
    switch (message.kind) {
      case 'reply': {
        const id = (message.reply as { id?: unknown }).id
        if (current !== undefined && current.id === id && current.reply === undefined) {
          current.reply = message.reply as Reply
        }
        break
      }
      case 'message':
        backlog.push(message.message as Reply)
        flush()
        break
      case 'ended':
        tellEnd({ code: message.code, signal: message.signal })
        break
    }
  }

  /**
   * Handles each message that waits in the port.
   */
  const drain = (): void => {
    for (let next = receiveMessageOnPort(port1); next !== undefined; next = receiveMessageOnPort(port1)) {
      handle(next.message as FromWorker)
    }
  }

  port1.on('message', handle)
  port1.unref()
  worker.on('error', () => {
    ended ??= { code: null, signal: null }
  })
  const workerExit = new Promise<void>((resolve) => {
    worker.once('exit', () => {
      // The exit can come before the last messages of the worker.
      drain()
      tellEnd(ended ?? { code: null, signal: null })
      resolve()
    })
  })

  const endedState = (): typeof ended => ended

  const send = (message: ToWorker): void => {
    port1.postMessage(message)
  }

  let closing: Promise<void> | undefined

  const callSync = (request: Request & { id: number }, limitMs: number): CallResult<Reply> => {
    if (closing !== undefined) {
      return { kind: 'closed' }
    }
    const early = endedState()
    if (early !== undefined) {
      return { kind: 'ended', ...early }
    }
    const call: { id: number; reply?: Reply } = { id: request.id }
    current = call
    send({ kind: 'call', id: request.id, request })
    const deadline = performance.now() + limitMs
    try {
      for (;;) {
        const seen = Atomics.load(flag, 0)
        drain()
        if (call.reply !== undefined) {
          return { kind: 'reply', reply: call.reply }
        }
        const after = endedState()
        if (after !== undefined) {
          return { kind: 'ended', ...after }
        }
        const remaining = deadline - performance.now()
        if (remaining <= 0) {
          return { kind: 'timed-out' }
        }
        Atomics.wait(flag, 0, seen, remaining)
      }
    } finally {
      current = undefined
    }
  }

  const close = (): Promise<void> => {
    closing ??= (async () => {
      send({ kind: 'close' })
      const timer = setTimeout(() => {
        void worker.terminate()
      }, CLOSE_LIMIT_MS)
      await workerExit
      clearTimeout(timer)
      port1.close()
    })()
    return closing
  }

  return {
    callSync,
    onMessage: (listener) => {
      listeners.add(listener)
      flush()
      return () => {
        listeners.delete(listener)
      }
    },
    onEnded: (listener) => {
      endListeners.add(listener)
      return () => {
        endListeners.delete(listener)
      }
    },
    post: (message) => {
      send({ kind: 'post', message })
    },
    close,
  }
}
