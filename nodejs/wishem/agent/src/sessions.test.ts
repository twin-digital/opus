import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHub } from '@thrashplay/wishem-hub'
import { MAX_CALL_ROWS, createSessionRegistry } from './sessions.js'
import {
  addTryType,
  connect,
  sampleProductModel,
  SET_COUNT,
  startFixture,
  TRY_VIEW,
  wishemPath,
  within,
} from './test-support.js'
import type { Fixture } from './test-support.js'
import { WishSessionError } from './tool-server.js'
import { isWishId, newWishId } from './wish-id.js'

let fixture: Fixture

const post = (url: string, token: string) =>
  fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  })

beforeEach(async () => {
  fixture = await startFixture()
})

afterEach(async () => {
  await fixture.stop()
})

describe('wish IDs', () => {
  it('makes an ID of the form wish- and a UUID in lowercase', () => {
    const id = newWishId()
    expect(id).toMatch(/^wish-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(isWishId(id)).toBe(true)
    expect(newWishId()).not.toBe(id)
  })

  it('refuses a value that has a different form', () => {
    for (const value of [
      'wish-1',
      '',
      'wish-3B9F1D2E-6A4C-4E7B-8D05-2F1A9C6E4B73',
      'x-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73',
    ]) {
      expect(isWishId(value)).toBe(false)
    }
  })
})

describe('openSession', () => {
  it('throws WishSessionError that names the form of a wish ID for the wish ID wish-1', () => {
    expect(() => fixture.server.openSession('wish-1')).toThrow(WishSessionError)
    expect(() => fixture.server.openSession('wish-1')).toThrow(/wish-<UUID in lowercase>/)
  })

  it('throws for a wish ID that is in use and keeps the first session open', async () => {
    const wish = newWishId()
    const first = fixture.server.openSession(wish)
    expect(() => fixture.server.openSession(wish)).toThrow(WishSessionError)
    const connection = await connect(first)
    expect((await connection.client.listTools()).tools.length).toBeGreaterThan(0)
    await connection.close()
  })

  it('gives each session its own token of 43 characters', () => {
    const first = fixture.server.openSession(newWishId())
    const second = fixture.server.openSession(newWishId())
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(second.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(first.token).not.toBe(second.token)
    expect(first.url).toBe(fixture.server.url)
    expect(first.wish).not.toBe(second.wish)
  })

  it('refuses the token of a closed session and keeps the token of another session', async () => {
    const closed = fixture.server.openSession(newWishId())
    const open = fixture.server.openSession(newWishId())
    expect((await post(closed.url, closed.token)).status).toBe(200)
    await closed.close()
    expect((await post(closed.url, closed.token)).status).toBe(401)
    expect((await post(open.url, open.token)).status).toBe(200)
  })

  it('gives the same promise on each call of close, and lets the wish ID be used again', async () => {
    const wish = newWishId()
    const session = fixture.server.openSession(wish)
    expect(session.close()).toBe(session.close())
    await session.close()
    const again = fixture.server.openSession(wish)
    expect(again.token).not.toBe(session.token)
  })

  it('closes the input port of the session, so the hub has no port with its wish ID', async () => {
    const session = fixture.server.openSession(newWishId())
    await session.close()
    expect(() => {
      fixture.hub.attach({ id: session.wish, kind: 'input' }).close()
    }).not.toThrow()
  })
})

describe('the rows of the calls', () => {
  const registry = () => {
    const hub = createHub({ subsystems: [] })
    hub.start()
    return createSessionRegistry(hub, () => 'http://127.0.0.1:1/mcp', {
      stores: { workbench: 'store', product: 'product' },
      codeParts: { workbench: 'code', product: 'product-code' },
      folders: {},
    })
  }
  const row = (n: number) => ({ tool: 'readScript', start: n, ms: 1, checkMs: 0, ok: true })

  it('keeps the first 2000 rows and counts 3 dropped rows for 2003 calls', () => {
    const wish = newWishId()
    const reg = registry()
    const session = reg.open(wish)
    const open = reg.get(wish)
    for (let n = 0; n < MAX_CALL_ROWS + 3; n += 1) {
      open?.addCall(row(n))
    }
    const { rows, dropped } = session.calls()
    expect(rows).toHaveLength(2000)
    expect(rows[0]?.start).toBe(0)
    expect(rows.at(-1)?.start).toBe(1999)
    expect(dropped).toBe(3)
  })

  it('drops a row after the close of the session with no count', async () => {
    const wish = newWishId()
    const reg = registry()
    const session = reg.open(wish)
    const open = reg.get(wish)
    open?.addCall(row(0))
    await session.close()
    open?.addCall(row(1))
    expect(session.calls()).toEqual({ rows: [row(0)], dropped: 0 })
  })
})

describe('the kept answer of a wish with a try view', () => {
  const CALL_MS = 30_000
  const TRY_TEST_MS = 120_000

  it(
    'stays with one change of the product',
    async () => {
      await fixture.stop()
      fixture = await startFixture({
        product: await sampleProductModel(),
        folders: { workbench: { views: wishemPath('workbench-app/src/views') } },
      })
      await addTryType(fixture.hub.attach({ id: 'page', kind: 'input' }))
      const session = fixture.server.openSession(newWishId())
      const connection = await connect(session)
      const answer = {
        text: 'The count is 5.',
        changes: [{ target: 'product', text: 'The count is 5.' }],
        assumptions: [],
      }
      try {
        for (const [name, args] of [
          ['writeView', TRY_VIEW],
          ['removeView', { target: 'workbench', name: 'TryCompare' }],
          ['setField', SET_COUNT.arguments],
          ['reply', answer],
        ] as const) {
          const result = await within(connection.client.callTool({ name, arguments: args }), CALL_MS)
          expect(result.isError, `${name}: ${JSON.stringify(result.content)}`).toBeFalsy()
        }
        expect(session.answer()).toEqual(answer)
      } finally {
        await within(connection.close(), CALL_MS)
      }
    },
    TRY_TEST_MS,
  )
})
