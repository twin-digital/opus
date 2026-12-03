import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { connect, startFixture } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { createScriptedAdapter } from './scripted.js'
import type { AdapterEvent, WishRequest } from './types.js'

let fixture: Fixture

beforeEach(async () => {
  fixture = await startFixture()
})

afterEach(async () => {
  await fixture.stop()
})

const requestOf = (wish: string, tools: { url: string; token: string }): WishRequest => ({
  wish,
  text: 'wish',
  place: { kind: 'wish-box' },
  selection: [],
  turns: [],
  tools,
  systemPromptFile: '/prompt/system.md',
})

const ADD = { tool: 'addEntity', arguments: { target: 'workbench' } }

describe('createScriptedAdapter', () => {
  it('has the name scripted', () => {
    expect(createScriptedAdapter({ calls: [], reply: '' }).name).toBe('scripted')
  })

  it('calls each tool through the tool server with the token, reports a tool event for each call, and gives the reply', async () => {
    const wish = newWishId()
    const session = fixture.server.openSession(wish)
    const events: AdapterEvent[] = []
    const adapter = createScriptedAdapter({
      calls: [{ tool: 'query', arguments: { target: 'workbench' } }, ADD, ADD],
      reply: 'Two entities.',
    })
    const result = await adapter.run(requestOf(wish, session), {
      signal: new AbortController().signal,
      onEvent: (event) => events.push(event),
    })
    expect(result).toEqual({ ok: true, reply: 'Two entities.' })
    expect(events).toEqual([
      { type: 'tool', name: 'query' },
      { type: 'tool', name: 'addEntity' },
      { type: 'tool', name: 'addEntity' },
    ])
    const inputs = fixture.hub.record()
    expect(inputs.map((input) => [input.source, input.type])).toEqual([
      [wish, 'store/add-entity'],
      [wish, 'store/add-entity'],
    ])
  })

  it('gives a problem when the token is not valid', async () => {
    const wish = newWishId()
    const session = fixture.server.openSession(wish)
    const adapter = createScriptedAdapter({ calls: [ADD], reply: 'x' })
    const result = await adapter.run(requestOf(wish, { url: session.url, token: 'wrong' }), {
      signal: new AbortController().signal,
      onEvent: () => undefined,
    })
    expect(result).toMatchObject({ ok: false, problem: { code: 'failed' } })
    expect(fixture.hub.record()).toHaveLength(0)
  })

  it('waits after the call that waitAfter names until the abort, and then resolves with no reply', async () => {
    const wish = newWishId()
    const session = fixture.server.openSession(wish)
    const events: AdapterEvent[] = []
    const controller = new AbortController()
    const adapter = createScriptedAdapter({ calls: [ADD, ADD], reply: 'never', waitAfter: 1 })
    let settled = false
    let first: () => void = () => undefined
    const run = adapter
      .run(requestOf(wish, session), {
        signal: controller.signal,
        onEvent: (event) => {
          events.push(event)
          first()
        },
      })
      .then((result) => {
        settled = true
        return result
      })
    await new Promise<void>((resolve) => {
      first = resolve
    })
    // A later call through the same server: the adapter would have sent its second call before this one.
    const probe = await connect(session)
    await probe.client.callTool({ name: 'query', arguments: { target: 'workbench' } })
    await probe.close()
    expect(settled).toBe(false)
    expect(fixture.hub.record()).toHaveLength(1)
    controller.abort()
    expect(await run).toEqual({ ok: false, stopped: true })
    expect(events).toHaveLength(1)
  })

  it('resolves at once with stopped for a signal that is aborted before the run', async () => {
    const wish = newWishId()
    const session = fixture.server.openSession(wish)
    const controller = new AbortController()
    controller.abort()
    const result = await createScriptedAdapter({ calls: [ADD], reply: 'x' }).run(requestOf(wish, session), {
      signal: controller.signal,
      onEvent: () => undefined,
    })
    expect(result).toEqual({ ok: false, stopped: true })
    expect(fixture.hub.record()).toHaveLength(0)
  })
})
