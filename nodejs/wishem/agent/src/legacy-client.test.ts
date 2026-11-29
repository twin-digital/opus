import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startFixture } from './test-support.js'
import type { Fixture } from './test-support.js'
import type { WishSession } from './tool-server.js'
import { newWishId } from './wish-id.js'

let fixture: Fixture
let session: WishSession

beforeEach(async () => {
  fixture = await startFixture()
  session = fixture.server.openSession(newWishId())
})

afterEach(async () => {
  await fixture.stop()
})

const post = async (body: unknown, headers: Record<string, string> = {}) => {
  const response = await fetch(session.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  // The answer is JSON or one server-sent event.
  const data =
    text.startsWith('{') ? text : (
      (text
        .split('\n')
        .find((line) => line.startsWith('data:'))
        ?.slice('data:'.length) ?? '')
    )
  return { status: response.status, body: JSON.parse(data) as { result?: Record<string, unknown>; error?: unknown } }
}

describe('a client of a 2025 revision', () => {
  it('gets the result of initialize and the result of guide, each from its own POST', async () => {
    const initialize = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'legacy-test', version: '0.0.0' },
      },
    })
    expect(initialize.status).toBe(200)
    expect(initialize.body.error).toBeUndefined()
    expect(initialize.body.result).toMatchObject({
      protocolVersion: '2025-06-18',
      capabilities: { tools: expect.any(Object) },
    })

    const call = await post(
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'guide', arguments: {} } },
      { 'MCP-Protocol-Version': '2025-06-18' },
    )
    expect(call.status).toBe(200)
    expect(call.body.error).toBeUndefined()
    expect(call.body.result).toMatchObject({
      structuredContent: { topics: [{ name: 'model-contract', title: 'Model contract' }] },
    })
  })

  it('gets the result of query from its own POST', async () => {
    const call = await post(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'query', arguments: { target: 'workbench' } } },
      { 'MCP-Protocol-Version': '2025-06-18' },
    )
    expect(call.status).toBe(200)
    expect(call.body.error).toBeUndefined()
    expect(call.body.result).toMatchObject({
      structuredContent: { target: 'workbench', componentTypes: [{ label: 'AppBar' }], entities: [] },
    })
  })
})
