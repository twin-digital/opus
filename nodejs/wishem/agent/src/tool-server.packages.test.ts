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
})
