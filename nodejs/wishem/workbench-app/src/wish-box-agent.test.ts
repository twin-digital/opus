// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AdapterEvent, WishRequest } from '@thrashplay/wishem-agent'
import { createWishBoxAdapter, type WishBoxScripts } from '../tests/wish-box-agent.js'
import type { CallResult } from '../scripts/call-tools.js'

const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'wish-box', 'scripts.json')
const scripts = JSON.parse(readFileSync(FIXTURE, 'utf8')) as WishBoxScripts

const request = (text: string): WishRequest => ({
  wish: 'wish-1',
  text,
  place: { kind: 'wish-box' },
  selection: ['product:e_1'],
  turns: [],
  tools: { url: 'http://127.0.0.1:1/mcp', token: 'secret-token' },
  systemPromptFile: '/none',
})

/**
 * A tool server that gives the results of `results` by the number of the call.
 */
const fakeServer = (results: Record<number, unknown> = {}) => {
  const calls: { tool: string; args: Record<string, unknown> }[] = []
  let closed = 0
  let firstCalled: () => void = () => undefined
  const firstCall = new Promise<void>((resolve) => {
    firstCalled = resolve
  })
  const connect = () =>
    Promise.resolve({
      call: (tool: string, args: Record<string, unknown>): Promise<CallResult> => {
        calls.push({ tool, args })
        firstCalled()
        return Promise.resolve({ isError: false, text: '', structured: results[calls.length] })
      },
      close: () => {
        closed += 1
        return Promise.resolve()
      },
    })
  return { calls, connect, firstCall, closed: () => closed }
}

const run = (adapter: ReturnType<typeof createWishBoxAdapter>, text: string, signal = new AbortController().signal) => {
  const events: AdapterEvent[] = []
  return adapter
    .run(request(text), { signal, onEvent: (event) => events.push(event) })
    .then((result) => ({ result, events }))
}

describe('createWishBoxAdapter', () => {
  it('resolves $2.hash and $3.asset from the results of calls 2 and 3', async () => {
    const server = fakeServer({
      2: { hash: 'sha256-ring' },
      3: { asset: 'a_ring', components: ['c_ring'] },
      9: { hash: 'sha256-svg' },
    })
    const { result, events } = await run(
      createWishBoxAdapter(scripts, { connect: server.connect }),
      'make me an iron ring sprite',
    )
    expect(result).toMatchObject({ ok: true, reply: 'The iron ring sprite is on the stage.' })
    const [, , addAsset, addEntity] = server.calls
    expect(JSON.stringify(addAsset.args)).toContain('"sha256-ring"')
    expect(JSON.stringify(addEntity.args)).toContain('"a_ring"')
    expect(JSON.stringify(server.calls)).not.toContain('$2.hash')
    expect(events.flatMap((event) => (event.type === 'tool' ? [event.name] : [])).slice(0, 4)).toEqual([
      'guide',
      'putImage',
      'addAsset',
      'addEntity',
    ])
    expect(server.closed()).toBe(1)
  })

  it('ends with the problem code failed and no call for a reference that does not resolve', async () => {
    const server = fakeServer()
    const adapter = createWishBoxAdapter(
      { bad: { calls: [{ tool: 'setField', arguments: { value: '$2.hash' } }], reply: 'x' } },
      { connect: server.connect },
    )
    const { result, events } = await run(adapter, 'bad')
    expect(result).toMatchObject({ ok: false, problem: { code: 'failed' } })
    expect(JSON.stringify(result)).toContain('$2.hash')
    expect(server.calls).toEqual([])
    expect(events).toEqual([])
    expect(server.closed()).toBe(1)
  })

  it('gives a reply and no call for a text that has no script', async () => {
    const server = fakeServer()
    const { result } = await run(createWishBoxAdapter(scripts, { connect: server.connect }), 'unknown wish')
    expect(result).toEqual({ ok: true, reply: 'No script for this wish.' })
    expect(server.calls).toEqual([])
  })

  it('keeps each request with no tools field', async () => {
    const seen: unknown[] = []
    const server = fakeServer()
    const adapter = createWishBoxAdapter(scripts, {
      connect: server.connect,
      onRequest: (kept) => seen.push(kept),
    })
    await run(adapter, 'unknown wish')
    expect(seen).toEqual([
      {
        wish: 'wish-1',
        text: 'unknown wish',
        place: { kind: 'wish-box' },
        selection: ['product:e_1'],
        turns: [],
        systemPromptFile: '/none',
      },
    ])
    expect(JSON.stringify(seen)).not.toContain('secret-token')
  })

  it('waits for the abort after waitAfter calls and ends stopped', async () => {
    const server = fakeServer()
    const abort = new AbortController()
    const running = run(createWishBoxAdapter(scripts, { connect: server.connect }), 'wait', abort.signal)
    // The call of `wait` is one write. The adapter holds after it until the abort.
    await server.firstCall
    abort.abort()
    const { result } = await running
    expect(server.calls).toHaveLength(1)
    expect(result).toEqual({ ok: false, stopped: true })
    expect(server.closed()).toBe(1)
  })
})
