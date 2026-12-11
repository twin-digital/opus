import { EventEmitter } from 'node:events'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it, vi } from 'vitest'

class FakeChild extends EventEmitter {
  pid = 4242
  connected = true
  send = vi.fn()
  kill = vi.fn()
  stdout = null
  stderr = null
}

const hoisted = vi.hoisted(() => ({
  data: {},
  fork: vi.fn(),
}))

vi.mock('node:worker_threads', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:worker_threads')>()),
  workerData: hoisted.data,
}))
vi.mock('node:child_process', () => ({ fork: hoisted.fork }))
vi.mock('../reaper.js', () => ({ startReaper: vi.fn() }))

const pause = (ms = 20): Promise<void> =>
  // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing more is sent
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

describe('the bridge worker', () => {
  const channels: MessageChannel[] = []

  afterEach(() => {
    vi.useRealTimers()
    for (const channel of channels.splice(0)) {
      channel.port1.close()
      channel.port2.close()
    }
  })

  // Loads the worker module with a fake child and collects its messages.
  const load = async () => {
    const child = new FakeChild()
    hoisted.fork.mockReset()
    hoisted.fork.mockReturnValue(child)
    const channel = new MessageChannel()
    channels.push(channel)
    const flag = new Int32Array(new SharedArrayBuffer(4))
    Object.assign(hoisted.data, {
      port: channel.port2,
      flag,
      modulePath: '/child.js',
      execArgv: ['--flag'],
      env: { A: '1' },
    })
    const sent: unknown[] = []
    channel.port1.on('message', (message: unknown) => sent.push(message))
    vi.resetModules()
    await import('./worker.js')
    return { child, flag, sent, port: channel.port1 }
  }

  it('forks the module with its options, the console of the parent, and a JSON channel', async () => {
    await load()
    expect(hoisted.fork).toHaveBeenCalledWith('/child.js', [], {
      execArgv: ['--flag'],
      env: { A: '1' },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      serialization: 'json',
    })
  })

  it('changes the flag for each message that it sends', async () => {
    const { child, flag } = await load()
    child.emit('message', { type: 'line', text: 'a' })
    expect(Atomics.load(flag, 0)).toBe(1)
    child.emit('message', { type: 'line', text: 'b' })
    expect(Atomics.load(flag, 0)).toBe(2)
  })

  it('sends the answer of a pending call once, and drops an answer with an unknown id', async () => {
    const { child, sent, port } = await load()
    port.postMessage({ kind: 'call', id: 5, request: { id: 5 } })
    await vi.waitFor(() => {
      expect(child.send).toHaveBeenCalled()
    })
    child.emit('message', { id: 9, value: 'unknown' })
    child.emit('message', { id: 5, value: 'first' })
    child.emit('message', { id: 5, value: 'second' })
    await pause()
    expect(sent).toEqual([{ kind: 'reply', reply: { id: 5, value: 'first' } }])
  })

  it('sends no message to a child that ended, also when its channel is still connected', async () => {
    const { child, port } = await load()
    port.postMessage({ kind: 'post', message: { n: 1 } })
    await vi.waitFor(() => {
      expect(child.send).toHaveBeenCalledTimes(1)
    })
    child.emit('close', 0, null)
    port.postMessage({ kind: 'post', message: { n: 2 } })
    await pause()
    expect(child.send).toHaveBeenCalledTimes(1)
  })

  it('ends a child that does not end after the close message with SIGKILL after 5 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { child, port } = await load()
    port.postMessage({ kind: 'close' })
    await vi.advanceTimersByTimeAsync(0)
    await new Promise((resolve) => setImmediate(resolve))
    await vi.advanceTimersByTimeAsync(5000)
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
  })

  it('does not send SIGKILL to a child that ended after the close message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { child, port } = await load()
    port.postMessage({ kind: 'close' })
    await new Promise((resolve) => setImmediate(resolve))
    child.emit('close', 0, null)
    await vi.advanceTimersByTimeAsync(5000)
    expect(child.kill).not.toHaveBeenCalled()
  })

  it('sends ended and closes the port when the child exits with no close event', async () => {
    const { child, sent, port } = await load()
    let portClosed = false
    port.on('close', () => {
      portClosed = true
    })
    port.postMessage({ kind: 'close' })
    await new Promise((resolve) => setImmediate(resolve))
    child.emit('exit', null, 'SIGKILL')
    await vi.waitFor(
      () => {
        expect(sent).toContainEqual({ kind: 'ended', code: null, signal: 'SIGKILL' })
      },
      { timeout: 2000 },
    )
    await vi.waitFor(
      () => {
        expect(portClosed).toBe(true)
      },
      { timeout: 2000 },
    )
  })
})
