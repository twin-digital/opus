import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'

/**
 * An endpoint that records the sent messages, and that the test can feed.
 */
const makeEndpoint = () => {
  const emitter = new EventEmitter()
  const sent: object[] = []
  const failure: { error?: Error } = {}
  const endpoint = {
    send: (message: object, callback?: (error: Error | null) => void) => {
      sent.push(message)
      callback?.(failure.error ?? null)
      return true
    },
    on: (event: string, listener: unknown) => {
      emitter.on(event, listener as (...args: unknown[]) => void)
    },
    off: (event: string, listener: unknown) => {
      emitter.off(event, listener as (...args: unknown[]) => void)
    },
  } as IpcEndpoint
  return { endpoint, sent, emitter, failure }
}

describe('ipcChannel', () => {
  it('closes and runs onClose once when a send fails, and sends nothing after', async () => {
    const { endpoint, sent, failure } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const onClose = vi.fn()
    channel.onClose(onClose)
    failure.error = new Error('channel closed')
    channel.send('a')
    await Promise.resolve()
    expect(onClose).toHaveBeenCalledTimes(1)
    channel.send('b')
    await Promise.resolve()
    expect(sent).toEqual([{ t: 'link', texts: ['a'] }])
  })

  it('sends the texts of one turn as one link message, in order', async () => {
    const { endpoint, sent } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    channel.send('a')
    channel.send('b')
    expect(sent).toEqual([])
    await Promise.resolve()
    channel.send('c')
    await Promise.resolve()
    expect(sent).toEqual([
      { t: 'link', texts: ['a', 'b'] },
      { t: 'link', texts: ['c'] },
    ])
  })

  it('gives the texts of one link message to the listener in one turn, in order', async () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const seen: string[] = []
    channel.onMessage((text) => {
      seen.push(text)
    })
    setTimeout(() => {
      seen.push('timer')
    }, 0)
    emitter.emit('message', { t: 'link', texts: ['a', 'b', 'c'] })
    expect(seen).toEqual(['a', 'b', 'c'])
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(seen).toEqual(['a', 'b', 'c', 'timer'])
  })

  it('holds a message until the listener exists', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    emitter.emit('message', { t: 'link', texts: ['a'] })
    const listener = vi.fn()
    channel.onMessage(listener)
    expect(listener).toHaveBeenCalledWith('a')
  })

  it('does not give a message that is not link to the listener', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const listener = vi.fn()
    channel.onMessage(listener)
    emitter.emit('message', { t: 'serve' })
    emitter.emit('message', { t: 'link', texts: 'a' })
    emitter.emit('message', 'link')
    emitter.emit('message', null)
    emitter.emit('message', { t: 'link', texts: [1] })
    expect(listener).not.toHaveBeenCalled()
  })

  it('runs the close listener one time on disconnect', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const onClose = vi.fn()
    channel.onClose(onClose)
    emitter.emit('disconnect')
    emitter.emit('disconnect')
    channel.close()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('runs the close listener one time on close, and sends nothing after it', async () => {
    const { endpoint, sent, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const onClose = vi.fn()
    const listener = vi.fn()
    channel.onClose(onClose)
    channel.onMessage(listener)
    channel.close()
    channel.close()
    channel.send('a')
    await Promise.resolve()
    emitter.emit('message', { t: 'link', texts: ['b'] })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(sent).toEqual([])
    expect(listener).not.toHaveBeenCalled()
  })

  it('drops a text that waits for the send when the channel closes', async () => {
    const { endpoint, sent } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    channel.send('a')
    channel.close()
    await Promise.resolve()
    expect(sent).toEqual([])
  })

  it('runs the close listener that is set after a disconnect', async () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    emitter.emit('disconnect')
    const onClose = vi.fn()
    channel.onClose(onClose)
    await Promise.resolve()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('does not give a message of a type that is not link to the listener, also with texts', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const listener = vi.fn()
    channel.onMessage(listener)
    emitter.emit('message', { t: 'serve', texts: ['a'] })
    expect(listener).not.toHaveBeenCalled()
  })

  it('does not give a message after a disconnect to the listener', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    const listener = vi.fn()
    channel.onMessage(listener)
    emitter.emit('disconnect')
    emitter.emit('message', { t: 'link', texts: ['a'] })
    expect(listener).not.toHaveBeenCalled()
  })

  it('gives the held texts of two messages to the listener in the order of arrival', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    emitter.emit('message', { t: 'link', texts: ['a', 'b'] })
    emitter.emit('message', { t: 'link', texts: ['c'] })
    const seen: string[] = []
    channel.onMessage((text) => seen.push(text))
    expect(seen).toEqual(['a', 'b', 'c'])
  })

  it('gives a held text one time when the listener is set again', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    emitter.emit('message', { t: 'link', texts: ['a'] })
    const first = vi.fn()
    const second = vi.fn()
    channel.onMessage(first)
    channel.onMessage(second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
  })

  it('removes both listeners from the endpoint on close', () => {
    const { endpoint, emitter } = makeEndpoint()
    const channel = ipcChannel(endpoint)
    expect(emitter.listenerCount('message')).toBe(1)
    expect(emitter.listenerCount('disconnect')).toBe(1)
    channel.close()
    expect(emitter.listenerCount('message')).toBe(0)
    expect(emitter.listenerCount('disconnect')).toBe(0)
  })
})
