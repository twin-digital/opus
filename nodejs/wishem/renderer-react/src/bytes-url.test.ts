import { createStore } from '@thrashplay/wishem-core'
import { createChannelPair, createHub, openLink, serveLink } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { bytesUrlOf } from './bytes-url.js'
import type { PortReader } from './Renderer.js'

const H1 = `sha256-${'a'.repeat(64)}`
const UPPER = `sha256-${'A'.repeat(64)}`

const portWith = (bytesUrl?: (hash: string) => unknown) => {
  const calls: string[] = []
  const port = {
    read: () => ({}),
    subscribe: () => () => undefined,
    ...(bytesUrl && {
      bytesUrl: (hash: string) => {
        calls.push(hash)
        return bytesUrl(hash)
      },
    }),
  } as unknown as PortReader
  return { port, calls }
}

const startHub = () => {
  const hub = createHub({ subsystems: [createStore({ model: { assets: [], definitions: [], entities: [] } })] })
  hub.start()
  return hub
}

describe('bytesUrlOf', () => {
  it('gives the URL of a remote port of a link with an address', async () => {
    const [client, server] = createChannelPair()
    serveLink(startHub(), server)
    const link = await openLink(client, [{ id: 'screen', kind: 'output' }], { url: 'ws://127.0.0.1:4747/link' })
    try {
      expect(bytesUrlOf(link.ports.screen)(H1)).toBe(`http://127.0.0.1:4747/bytes/${H1}`)
    } finally {
      link.close()
    }
  })

  it('calls bytesUrl as a method of the port', () => {
    const port = {
      read: () => ({}),
      subscribe: () => () => undefined,
      prefix: 'http://p/',
      bytesUrl(this: { prefix: string }, hash: string) {
        return this.prefix + hash
      },
    } as unknown as PortReader
    expect(bytesUrlOf(port)(H1)).toBe(`http://p/${H1}`)
  })

  it('gives no value and makes no call for a value that is not a hash', () => {
    const { port, calls } = portWith((hash) => `http://x/${hash}`)
    const url = bytesUrlOf(port)
    for (const value of [
      undefined,
      null,
      5,
      ['x'],
      [H1],
      {},
      'javascript:alert(1)',
      '../state.json',
      '//example.com/x',
      UPPER,
      `${H1}0`,
      '',
    ]) {
      expect(url(value as never)).toBeUndefined()
    }
    expect(calls).toEqual([])
  })

  it('gives no value for a port with no function, without an error', () => {
    const { port } = portWith()
    expect(bytesUrlOf(port)(H1)).toBeUndefined()
  })

  it('gives no value for a direct port of a hub in the same process', () => {
    expect(bytesUrlOf(startHub().attach({ id: 'screen', kind: 'output' }))(H1)).toBeUndefined()
  })

  it('gives no value for a remote port of a link with no address', async () => {
    const [client, server] = createChannelPair()
    serveLink(startHub(), server)
    const link = await openLink(client, [{ id: 'screen', kind: 'output' }])
    try {
      expect(bytesUrlOf(link.ports.screen)(H1)).toBeUndefined()
    } finally {
      link.close()
    }
  })

  it('gives no value when the port throws', () => {
    const { port, calls } = portWith(() => {
      throw new Error('boom')
    })
    expect(bytesUrlOf(port)(H1)).toBeUndefined()
    expect(calls).toEqual([H1])
  })

  it('gives no value when the result is not a string', () => {
    for (const result of [5, undefined, null, {}, ['http://x']]) {
      const { port } = portWith(() => result)
      expect(bytesUrlOf(port)(H1)).toBeUndefined()
    }
  })

  it('calls the port for each call', () => {
    const { port, calls } = portWith((hash) => `http://x/${hash}`)
    const url = bytesUrlOf(port)
    expect(url(H1)).toBe(`http://x/${H1}`)
    expect(url(H1)).toBe(`http://x/${H1}`)
    expect(calls).toEqual([H1, H1])
  })

  it('gives a different function for each port', () => {
    const a = portWith((hash) => `http://a/${hash}`).port
    const b = portWith((hash) => `http://b/${hash}`).port
    expect(bytesUrlOf(a)).not.toBe(bytesUrlOf(b))
    expect(bytesUrlOf(b)(H1)).toBe(`http://b/${H1}`)
  })
})
