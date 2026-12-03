import { createConnection, createServer } from 'node:net'
import type { Socket } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOOL_NAMES } from './mcp.js'
import { connect, portOf, startFixture } from './test-support.js'
import type { Fixture } from './test-support.js'
import { WishSessionError } from './tool-server.js'
import { newWishId } from './wish-id.js'

let fixture: Fixture

beforeEach(async () => {
  fixture = await startFixture()
})

afterEach(async () => {
  await fixture.stop()
})

const tryConnect = (host: string, port: number): Promise<'connected' | 'refused'> =>
  new Promise((resolve) => {
    const socket: Socket = createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      resolve('connected')
    })
    socket.once('error', () => {
      socket.destroy()
      resolve('refused')
    })
  })

describe('the address', () => {
  it('has the form http://127.0.0.1:<port>/mcp with a port that the system selected', () => {
    expect(fixture.server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
    expect(portOf(fixture.server.url)).toBeGreaterThan(0)
  })

  it('listens on 127.0.0.1 only', async () => {
    const port = portOf(fixture.server.url)
    expect(await tryConnect('127.0.0.1', port)).toBe('connected')
    expect(await tryConnect('127.0.0.2', port)).toBe('refused')
    expect(await tryConnect('::1', port)).toBe('refused')
  })
})

describe('tools/list', () => {
  it('names the twenty tools, with their annotations', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      const names = [
        'guide',
        'query',
        'readScript',
        'readView',
        'checkScript',
        'checkView',
        'addComponentType',
        'removeComponentType',
        'addField',
        'removeField',
        'addEntity',
        'removeEntity',
        'addComponent',
        'removeComponent',
        'setField',
        'clearField',
        'setEnabled',
        'putImage',
        'addAsset',
        'removeAsset',
      ]
      expect(tools.map((tool) => tool.name)).toEqual(names)
      expect(TOOL_NAMES).toEqual(names)
      for (const tool of tools) {
        const reads = names.indexOf(tool.name) < 6
        const removes = tool.name.startsWith('remove')
        expect(tool.annotations?.readOnlyHint === true).toBe(reads)
        expect(tool.annotations?.destructiveHint).toBe(reads ? undefined : removes)
        expect(tool.annotations?.idempotentHint === true).toBe(
          ['setField', 'clearField', 'setEnabled', 'putImage'].includes(tool.name),
        )
      }
    } finally {
      await connection.close()
    }
  })
})

describe('putImage through the transport', () => {
  it('calls the byte storage of the option, and sends no input of the wish', async () => {
    await fixture.stop()
    const puts: string[] = []
    const entry = { mediaType: 'image/png', size: 1, width: 2, height: 2 }
    fixture = await startFixture({
      product: { assets: [], definitions: [], entities: [] },
      bytes: {
        product: {
          put: (_data, options) => {
            puts.push(options?.name ?? '')
            return Promise.resolve({ ok: true, hash: `sha256-${'0'.repeat(64)}`, entry })
          },
        },
      },
    })
    const before = fixture.hub.record().length
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const pixels = { palette: { a: '#fff' }, rows: ['a'] }
      const ok = await connection.client.callTool({
        name: 'putImage',
        arguments: { target: 'product', name: 'dot', pixels },
      })
      expect(ok.isError).not.toBe(true)
      expect(ok.structuredContent).toEqual({
        ok: true,
        hash: `sha256-${'0'.repeat(64)}`,
        mediaType: 'image/png',
        size: 1,
        width: 2,
        height: 2,
      })
      const none = await connection.client.callTool({ name: 'putImage', arguments: { target: 'workbench', pixels } })
      expect(none.isError).toBe(true)
      expect(JSON.stringify(none.content)).toContain('The workbench has no byte storage.')
      expect(puts).toEqual(['dot'])
      expect(fixture.hub.record()).toHaveLength(before)
    } finally {
      await connection.close()
    }
  })
})

describe('the tool guide through the transport', () => {
  it('gives the list of topics and the text of a topic', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const list = await connection.client.callTool({ name: 'guide', arguments: {} })
      expect(list.isError).not.toBe(true)
      expect(list.structuredContent).toEqual({
        topics: [{ name: 'model-contract', title: 'Model contract', summary: 'The model has entities.' }],
      })
      const topic = await connection.client.callTool({ name: 'guide', arguments: { topic: 'model-contract' } })
      expect(topic.content).toEqual([{ type: 'text', text: '# Model contract\n\nThe model has entities.\n' }])
      expect(topic.structuredContent).toEqual({
        topic: 'model-contract',
        text: '# Model contract\n\nThe model has entities.\n',
      })
      const missing = await connection.client.callTool({ name: 'guide', arguments: { topic: 'physics' } })
      expect(missing.isError).toBe(true)
      expect(JSON.stringify(missing.content)).toContain(
        'No guide topic has the name \\"physics\\". The topics are: model-contract.',
      )
    } finally {
      await connection.close()
    }
  })
})

describe('close', () => {
  it('ends with no wait for a client that holds a connection open, and then refuses connections', async () => {
    const session = fixture.server.openSession(newWishId())
    const port = portOf(fixture.server.url)

    // A POST whose body never ends, and an open event stream.
    const hanging = createConnection({ host: '127.0.0.1', port })
    await new Promise<void>((resolve) => hanging.once('connect', resolve))
    hanging.write(
      [
        'POST /mcp HTTP/1.1',
        'Host: 127.0.0.1',
        `Authorization: Bearer ${session.token}`,
        'Content-Type: application/json',
        'Accept: application/json, text/event-stream',
        'Content-Length: 1000',
        '',
        '{"jsonrpc":',
      ].join('\r\n'),
    )
    const stream = createConnection({ host: '127.0.0.1', port })
    await new Promise<void>((resolve) => stream.once('connect', resolve))
    stream.write(
      [
        'GET /mcp HTTP/1.1',
        'Host: 127.0.0.1',
        `Authorization: Bearer ${session.token}`,
        'Accept: text/event-stream',
        '',
        '',
      ].join('\r\n'),
    )
    stream.on('error', () => undefined)
    hanging.on('error', () => undefined)

    const closed = await Promise.race([
      fixture.server.close().then(() => 'closed'),
      new Promise<string>((resolve) =>
        setTimeout(() => {
          resolve('waited')
        }, 5000),
      ),
    ])
    hanging.destroy()
    stream.destroy()
    expect(closed).toBe('closed')
    expect(await tryConnect('127.0.0.1', port)).toBe('refused')
  }, 15_000)

  it('gives the same promise on each call', () => {
    expect(fixture.server.close()).toBe(fixture.server.close())
  })

  it('throws WishSessionError for openSession after the close', async () => {
    await fixture.server.close()
    expect(() => fixture.server.openSession(newWishId())).toThrow(WishSessionError)
    expect(() => fixture.server.openSession(newWishId())).toThrow('The tool server is closed.')
  })

  it('leaves the port free', async () => {
    const port = portOf(fixture.server.url)
    await fixture.server.close()
    await new Promise<void>((resolve, reject) => {
      const probe = createServer()
      probe.once('error', reject)
      probe.listen(port, '127.0.0.1', () => {
        probe.close(() => {
          resolve()
        })
      })
    })
  })
})

describe('the token is not in the terminal', () => {
  it('prints no token on a call of each tool, in console.log or in console.error', async () => {
    const lines: string[] = []
    const record = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '))
    }
    const log = vi.spyOn(console, 'log').mockImplementation(record)
    const error = vi.spyOn(console, 'error').mockImplementation(record)
    const warn = vi.spyOn(console, 'warn').mockImplementation(record)
    try {
      const session = fixture.server.openSession(newWishId())
      const connection = await connect(session)
      await connection.client.listTools()
      await connection.client.callTool({ name: 'guide', arguments: {} })
      await connection.client.callTool({ name: 'guide', arguments: { topic: 'physics' } })
      await connection.close()
      await fetch(session.url, { method: 'POST', headers: { Authorization: 'Bearer wrong' }, body: '{}' })
      await session.close()
      expect(lines.filter((line) => line.includes(session.token))).toEqual([])
    } finally {
      log.mockRestore()
      error.mockRestore()
      warn.mockRestore()
    }
  })
})
