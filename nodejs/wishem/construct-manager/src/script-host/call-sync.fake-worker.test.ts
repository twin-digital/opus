import { EventEmitter } from 'node:events'
import type { MessagePort } from 'node:worker_threads'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FromWorker } from './call-sync.js'
import { startBridge } from './call-sync.js'

interface Channel {
  port1: MessagePort
  port2: MessagePort
}

const hoisted = vi.hoisted(() => ({
  workers: [] as unknown[],
  channels: [] as unknown[],
}))

vi.mock('node:worker_threads', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:worker_threads')>()
  const { EventEmitter: Emitter } = await import('node:events')
  class FakeWorker extends Emitter {
    port: MessagePort
    flag: Int32Array
    terminate = vi.fn(() => Promise.resolve(0))
    constructor(_file: unknown, options: { workerData: { port: MessagePort; flag: Int32Array } }) {
      super()
      this.port = options.workerData.port
      this.flag = options.workerData.flag
      hoisted.workers.push(this)
    }
  }
  const channel = function () {
    const made = new real.MessageChannel()
    hoisted.channels.push(made)
    return made
  }
  return { ...real, Worker: FakeWorker, MessageChannel: channel }
})

interface FakeWorkerLike extends EventEmitter {
  port: MessagePort
  flag: Int32Array
  terminate: ReturnType<typeof vi.fn>
}

const pause = (ms = 20): Promise<void> =>
  // eslint-disable-next-line wishem/no-fixed-wait -- lets the port deliver a message that has no event
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

describe('the synchronous call with a fake worker thread', () => {
  afterEach(() => {
    vi.useRealTimers()
    for (const channel of hoisted.channels.splice(0) as Channel[]) {
      channel.port1.close()
      channel.port2.close()
    }
    hoisted.workers.splice(0)
  })

  const start = () => {
    const bridge = startBridge<{ id: number }, unknown>({ modulePath: '/child.js', execArgv: [], env: {} })
    const worker = hoisted.workers.at(-1) as FakeWorkerLike
    const channel = hoisted.channels.at(-1) as Channel
    // Sends a message as the worker thread does.
    const fromWorker = (message: FromWorker): void => {
      worker.port.postMessage(message)
      Atomics.add(worker.flag, 0, 1)
      Atomics.notify(worker.flag, 0)
    }
    return { bridge, worker, channel, fromWorker }
  }

  it('does not post a call after the worker reported the end of the child', async () => {
    const { bridge, worker, fromWorker } = start()
    const seen: unknown[] = []
    worker.port.on('message', (message: unknown) => seen.push(message))
    fromWorker({ kind: 'ended', code: 1, signal: null })
    await pause()
    expect(bridge.callSync({ id: 1 }, 100)).toEqual({ kind: 'ended', code: 1, signal: null })
    await pause()
    expect(seen).toEqual([])
  })

  it('keeps the first answer of a call', () => {
    const { bridge, fromWorker } = start()
    fromWorker({ kind: 'reply', reply: { id: 1, value: 'first' } })
    fromWorker({ kind: 'reply', reply: { id: 1, value: 'second' } })
    expect(bridge.callSync({ id: 1 }, 1000)).toEqual({ kind: 'reply', reply: { id: 1, value: 'first' } })
  })

  it('tells the end listeners once, with the first end', async () => {
    const { bridge, fromWorker } = start()
    const ended: unknown[] = []
    bridge.onEnded((value) => ended.push(value))
    fromWorker({ kind: 'ended', code: 1, signal: null })
    fromWorker({ kind: 'ended', code: 2, signal: null })
    await pause()
    expect(ended).toEqual([{ code: 1, signal: null }])
  })

  it('gives ended for a call after an error of the worker thread', () => {
    const { bridge, worker } = start()
    worker.emit('error', new Error('worker failed'))
    expect(bridge.callSync({ id: 1 }, 100)).toEqual({ kind: 'ended', code: null, signal: null })
  })

  it('gives ended for a call after the exit of the worker thread', () => {
    const { bridge, worker } = start()
    worker.emit('exit', 1)
    expect(bridge.callSync({ id: 1 }, 100)).toEqual({ kind: 'ended', code: null, signal: null })
  })

  it('keeps a message in the backlog until a listener exists, and gives it to the first listener', async () => {
    const { bridge, fromWorker } = start()
    fromWorker({ kind: 'message', message: 'a' })
    await pause()
    const got: unknown[] = []
    bridge.onMessage((message) => got.push(message))
    await vi.waitFor(() => {
      expect(got).toEqual(['a'])
    })
  })

  it('gives no message to a listener after its unsubscribe', async () => {
    const { bridge, fromWorker } = start()
    const got: unknown[] = []
    const off = bridge.onMessage((message) => got.push(message))
    off()
    fromWorker({ kind: 'message', message: 'a' })
    await pause()
    expect(got).toEqual([])
  })

  it('gives no end to a listener after its unsubscribe', async () => {
    const { bridge, fromWorker } = start()
    const got: unknown[] = []
    const off = bridge.onEnded((value) => got.push(value))
    off()
    fromWorker({ kind: 'ended', code: 1, signal: null })
    await pause()
    expect(got).toEqual([])
  })

  it('does not keep the parent alive with its port', () => {
    const { channel } = start()
    expect(channel.port1.hasRef()).toBe(false)
  })

  it('does not end the worker thread with terminate when the worker exits in time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { bridge, worker } = start()
    const closing = bridge.close()
    worker.emit('exit', 0)
    await closing
    vi.advanceTimersByTime(7000)
    expect(worker.terminate).not.toHaveBeenCalled()
  })

  it('closes its port at the end of close', async () => {
    const { bridge, worker } = start()
    let closed = false
    worker.port.on('message', () => undefined)
    worker.port.once('close', () => {
      closed = true
    })
    const closing = bridge.close()
    worker.emit('exit', 0)
    await closing
    await vi.waitFor(() => {
      expect(closed).toBe(true)
    })
  })

  // Each test emits the exit before the event loop can deliver the queued messages.
  it('gives the messages and the end that wait in the port when the worker exits during close', async () => {
    const { bridge, worker, fromWorker } = start()
    const got: unknown[] = []
    const ended: unknown[] = []
    bridge.onMessage((message) => got.push(message))
    bridge.onEnded((value) => ended.push(value))
    const closing = bridge.close()
    fromWorker({ kind: 'message', message: 'closing' })
    fromWorker({ kind: 'ended', code: 0, signal: null })
    worker.emit('exit', 0)
    await closing
    expect(got).toEqual(['closing'])
    expect(ended).toEqual([{ code: 0, signal: null }])
  })

  it('tells the end listeners once when the worker exits with no end of the child', () => {
    const { bridge, worker } = start()
    const ended: unknown[] = []
    bridge.onEnded((value) => ended.push(value))
    worker.emit('exit', 1)
    expect(ended).toEqual([{ code: null, signal: null }])
  })

  it('takes the end of the child from the port after an error of the worker thread', () => {
    const { bridge, worker, fromWorker } = start()
    const ended: unknown[] = []
    bridge.onEnded((value) => ended.push(value))
    fromWorker({ kind: 'ended', code: 3, signal: null })
    worker.emit('error', new Error('worker failed'))
    worker.emit('exit', 1)
    expect(ended).toEqual([{ code: 3, signal: null }])
  })
})
