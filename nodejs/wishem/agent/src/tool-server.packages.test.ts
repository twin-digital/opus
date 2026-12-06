import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ToolContext } from './tools/types.js'

const contexts = vi.hoisted((): { list: unknown[] } => ({ list: [] }))

vi.mock('./mcp.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./mcp.js')>()
  return {
    ...actual,
    createMcpServer: (context: ToolContext) => {
      contexts.list.push(context)
      return actual.createMcpServer(context)
    },
  }
})

const { connect, startFixture } = await import('./test-support.js')
const { newWishId } = await import('./wish-id.js')

let stop: (() => Promise<void>) | undefined

afterEach(async () => {
  contexts.list.length = 0
  await stop?.().catch(() => undefined)
  stop = undefined
})

const open = async (options: Parameters<typeof startFixture>[0]) => {
  const fixture = await startFixture(options)
  stop = fixture.stop
  const connection = await connect(fixture.server.openSession(newWishId()))
  await connection.client.listTools()
  await connection.close()
  return contexts.list.at(-1) as ToolContext
}

describe('the option packages of the tool server', () => {
  it('reaches the tool context with the root and the view', async () => {
    const view = vi.fn(() => Promise.resolve({ ok: false as const, reason: 'fake' }))
    const context = await open({ packages: { root: '/project', view } })
    expect(context.packages).toEqual({ root: '/project', view })
  })

  it('leaves the tool context with no packages when the option is not set', async () => {
    const context = await open({})
    expect(context).not.toHaveProperty('packages')
  })

  it('gives the tool context the part packages, a state of the session that stays, and the limits', async () => {
    const fixture = await startFixture({
      packages: { root: '/project', view: vi.fn() },
      installLimitMs: 300,
      callLimitMs: 400,
    })
    stop = fixture.stop
    const connection = await connect(fixture.server.openSession(newWishId()))
    await connection.client.listTools()
    await connection.client.listTools()
    await connection.close()
    const [first, second] = contexts.list as ToolContext[]
    expect(first.packagesPart).toBe('packages')
    expect(first.installLimitMs).toBe(300)
    expect(first.callLimitMs).toBe(400)
    expect(first.session).toBe(second.session)
    expect(first.whenClosed).toBe(second.whenClosed)
  })

  it('resolves whenClosed when the session closes', async () => {
    const fixture = await startFixture({})
    stop = fixture.stop
    const session = fixture.server.openSession(newWishId())
    const connection = await connect(session)
    await connection.client.listTools()
    await connection.close()
    const context = contexts.list.at(-1) as ToolContext
    const closed = vi.fn()
    void context.whenClosed.then(closed)
    await Promise.resolve()
    expect(closed).not.toHaveBeenCalled()
    await session.close()
    await context.whenClosed
    expect(closed).toHaveBeenCalled()
  })

  it('sets no limits in the tool context when the options are not set', async () => {
    const context = await open({})
    expect(context).not.toHaveProperty('installLimitMs')
    expect(context).not.toHaveProperty('callLimitMs')
  })
})
