import { readFile } from 'node:fs/promises'
import { createStore } from '@thrashplay/wishem-core'
import { createHub, hubInputs, REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentScript } from '../adapters/scripted.js'
import type { AdapterResult, AgentAdapter, WishRequest } from '../adapters/types.js'
import {
  EDIT_COUNT,
  SET_COUNT,
  WRITE_COUNT,
  WRITE_HOLD,
  startAgentFixture,
  waitFor,
  wishemPath,
  within,
} from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { SYSTEM_PROMPT_FILE } from '../system-prompt.js'
import type { ToolServer } from '../tool-server.js'
import { attachAgent, WISH_TIME_LIMIT_MS } from './attach.js'
import type { AgentRunner } from './attach.js'
import type { WishTimes } from './times.js'
import { newWishId } from '../wish-id.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { AgentPart, WishReport } from '../wishes/wish-list.js'

const TEST_TIMEOUT = 90_000
const TIME_PROBLEM = 'The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.'
const REWOUND = 'The wish stopped because the workbench went back to an earlier point.'
const NOT_INSTALLED =
  'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.'
const REPLY = {
  tool: 'reply',
  arguments: {
    text: 'Count adds 10.',
    changes: [{ target: 'product', text: 'Count adds 10.' }],
    assumptions: ['Each tick.'],
  },
}
const ANSWER = {
  text: 'Count adds 10.',
  changes: [{ target: 'product', text: 'Count adds 10.' }],
  assumptions: ['Each tick.'],
}
const QUERY = { tool: 'query', arguments: { target: 'workbench' } }

let fixture: AgentFixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

interface Spy {
  adapter: AgentAdapter
  requests: WishRequest[]
  finished: () => number
  /**
   * Resolves when the adapter received a request.
   */
  started: Promise<WishRequest>
  /**
   * Resolves when the first run of the adapter ended.
   */
  ended: Promise<void>
}

/**
 * Records the requests and the ends of the runs of an adapter.
 */
const spy = (inner: AgentAdapter): Spy => {
  const requests: WishRequest[] = []
  let finished = 0
  let markStarted: (request: WishRequest) => void = () => undefined
  let markEnded: () => void = () => undefined
  const started = new Promise<WishRequest>((resolve) => {
    markStarted = resolve
  })
  const ended = new Promise<void>((resolve) => {
    markEnded = resolve
  })
  return {
    requests,
    started,
    ended,
    finished: () => finished,
    adapter: {
      name: inner.name,
      run: async (request, options) => {
        requests.push(request)
        markStarted(request)
        try {
          return await inner.run(request, options)
        } finally {
          finished += 1
          markEnded()
        }
      },
    },
  }
}

const start = async (script: AgentScript, timeoutMs?: number) => {
  const recorder = spy(createScriptedAdapter(script))
  fixture = await startAgentFixture({ adapter: recorder.adapter, ...(timeoutMs === undefined ? {} : { timeoutMs }) })
  return { f: fixture, ...recorder }
}

const startWith = async (adapter: AgentAdapter, extra: { timeoutMs?: number } = {}) => {
  const recorder = spy(adapter)
  fixture = await startAgentFixture({ adapter: recorder.adapter, ...extra })
  return { f: fixture, ...recorder }
}

const statusOfToken = async (request: WishRequest): Promise<number> =>
  (
    await fetch(request.tools.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${request.tools.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    })
  ).status

const wishInputs = (f: AgentFixture, wish: string) => f.hub.record().filter((input) => input.source === wish)

const codeFile = (f: AgentFixture, path: string): string | undefined =>
  (f.hub.read()['product-code'] as Record<string, string>)[path]

/**
 * Waits until the wish has made `count` inputs.
 */
const untilChanges = (f: AgentFixture, wish: string, count: number) =>
  waitFor(f.page, () => (wishInputs(f, wish).length >= count ? true : undefined))

const reportsAfter = (f: AgentFixture, seq: number) =>
  f.hub.record().filter((input) => input.seq > seq && input.type === 'agent/report')

/**
 * An adapter that waits for `release`, ignores the signal, and gives `result`.
 */
const manual = () => {
  let release: () => void = () => undefined
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  const adapter: AgentAdapter = {
    name: 'manual',
    run: async () => {
      await released
      return { ok: true, reply: 'The count is fast.' } satisfies AdapterResult
    },
  }
  return { adapter, release }
}

describe('a wish with changes', () => {
  it(
    'makes three inputs of the wish, and the entry has the tools in order, 3 changes, and the reply',
    async () => {
      const { f, requests } = await start({
        calls: [QUERY, SET_COUNT, WRITE_COUNT, WRITE_HOLD],
        reply: 'The color flickers.',
      })
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({
        status: 'done',
        tools: ['query', 'setField', 'writeScript', 'writeScript'],
        changes: 3,
        reply: 'The color flickers.',
      })
      expect(entry.problem).toBeUndefined()
      expect(wishInputs(f, wish).map((input) => input.type)).toEqual([
        'product/set-field',
        'product-code/set-files',
        'product-code/set-files',
      ])
      expect(f.logs).toEqual([
        `wishem: agent: wish ${wish} started`,
        `wishem: agent: wish ${wish} done, 3 changes`,
        expect.stringMatching(new RegExp(`^wishem: agent: wish ${wish} times: total `)),
      ])
      expect(await statusOfToken(requests[0])).toBe(401)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the adapter the text, the place, the selection, the turns, the address and the token, and the prompt file',
    async () => {
      const { f, requests } = await start({ calls: [], reply: 'ok' })
      const wish = await f.wish('make the count faster', {
        place: { kind: 'component-type', target: 'product', componentType: 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d' },
        selection: ['e_1'],
        turns: [{ wish: 'before', reply: 'after' }],
      })
      await f.ended(wish)
      expect(requests).toHaveLength(1)
      expect(requests[0]).toMatchObject({
        wish,
        text: 'make the count faster',
        place: { kind: 'component-type', target: 'product', componentType: 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d' },
        selection: ['e_1'],
        turns: [{ wish: 'before', reply: 'after' }],
        tools: { url: f.server.url },
        systemPromptFile: SYSTEM_PROMPT_FILE,
      })
      expect(requests[0].tools.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the wish box and empty lists for a wish with no place, no selection, and no turns',
    async () => {
      const { f, requests } = await start({ calls: [], reply: 'ok' })
      await f.ended(await f.wish())
      expect(requests[0]).toMatchObject({ place: { kind: 'wish-box' }, selection: [], turns: [] })
    },
    TEST_TIMEOUT,
  )

  it(
    'reports each tool call while the wish runs',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, WRITE_HOLD], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 1 ? true : undefined))
      expect(f.entry(wish)).toMatchObject({ status: 'running', tools: ['writeScript'], changes: 1 })
      await f.page.submit(agentInputs.stop(wish))
      await f.ended(wish)
    },
    TEST_TIMEOUT,
  )

  it(
    'a wish with one editScript call has the tool editScript and one change',
    async () => {
      const { f } = await start({ calls: [EDIT_COUNT], reply: 'Count adds 5.' })
      const wish = await f.wish()
      await f.ended(wish)
      expect(f.entry(wish)).toMatchObject({
        status: 'done',
        tools: ['editScript'],
        changes: 1,
        reply: 'Count adds 5.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'runs a second wish after the first',
    async () => {
      const { f } = await start({ calls: [QUERY], reply: 'ok' })
      const first = await f.ended(await f.wish())
      const second = await f.ended(await f.wish('again'))
      expect([first.status, second.status]).toEqual(['done', 'done'])
      expect(f.part().wishes).toHaveLength(2)
    },
    TEST_TIMEOUT,
  )
})

describe('the problems of the adapter', () => {
  it(
    'reports failed with the code and the exact text, keeps the changes, and writes the terminal line',
    async () => {
      const inner = createScriptedAdapter({ calls: [SET_COUNT], reply: 'x' })
      const adapter: AgentAdapter = {
        name: 'broken',
        run: async (request, options) => {
          await inner.run(request, options)
          return { ok: false, problem: { code: 'not-installed', message: NOT_INSTALLED } }
        },
      }
      const { f } = await startWith(adapter)
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({
        status: 'failed',
        changes: 1,
        problem: { code: 'not-installed', message: NOT_INSTALLED },
      })
      expect(entry.reply).toBeUndefined()
      expect(f.logs.at(-2)).toBe(`wishem: agent: wish ${wish} failed: ${NOT_INSTALLED}`)
    },
    TEST_TIMEOUT,
  )

  it(
    'reports failed for an adapter that throws',
    async () => {
      const { f } = await startWith({
        name: 'throws',
        run: () => Promise.reject(new Error('The adapter broke.')),
      })
      const entry = await f.ended(await f.wish())
      expect(entry).toMatchObject({ status: 'failed', problem: { code: 'failed', message: 'The adapter broke.' } })
    },
    TEST_TIMEOUT,
  )
})

describe('the events of an adapter', () => {
  it(
    'keeps only the tool events in the tools of the entry, and ignores the turn and usage events',
    async () => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      const adapter: AgentAdapter = {
        name: 'turns',
        run: async (_request, { onEvent }) => {
          onEvent({ type: 'turn', id: 'msg_1' })
          onEvent({ type: 'usage', apiMs: 10, turns: 1, outputTokens: 5 })
          onEvent({ type: 'tool', name: 'query' })
          onEvent({ type: 'turn', id: 'msg_2', outputTokens: 5 })
          await gate
          return { ok: true, reply: 'ok' } satisfies AdapterResult
        },
      }
      const { f } = await startWith(adapter)
      const wish = await f.wish()
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 1 ? true : undefined))
      expect(f.entry(wish)).toMatchObject({ status: 'running', tools: ['query'] })
      release()
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'done', tools: ['query'] })
    },
    TEST_TIMEOUT,
  )
})

describe('the time record', () => {
  const startTimes = async (
    script: AgentScript | AgentAdapter,
    onTimes?: (times: WishTimes) => void | Promise<void>,
  ) => {
    const adapter = 'run' in script ? script : createScriptedAdapter(script)
    fixture = await startAgentFixture({ adapter, ...(onTimes === undefined ? {} : { onTimes }) })
    return fixture
  }
  it(
    'gives the entry the totals, onTimes the record one time, and the terminal the line after the end line',
    async () => {
      const records: WishTimes[] = []
      const f = await startTimes({ calls: [QUERY, SET_COUNT, WRITE_COUNT], reply: 'ok' }, (times) => {
        records.push(times)
      })
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect(records).toHaveLength(1)
      const [record] = records
      expect(record).toMatchObject({ version: 1, wish, droppedCalls: 0 })
      expect(record.calls.map((call) => call.tool)).toEqual(['query', 'setField', 'writeScript'])
      expect(record.turns).toEqual([])
      expect(Number.isNaN(Date.parse(record.startedAt))).toBe(false)
      const { totals } = record
      expect(entry.times).toEqual(totals)
      expect(totals.calls).toBe(3)
      expect(totals.turns).toBe(0)
      expect(totals.toolMs).toBe(record.calls.reduce((sum, call) => sum + call.ms, 0))
      expect(totals.checkMs).toBe(record.calls.reduce((sum, call) => sum + call.checkMs, 0))
      expect(totals.checkMs).toBeGreaterThan(0)
      expect(totals.modelMs).toBe(Math.max(0, totals.totalMs - totals.toolMs))
      const seconds = (ms: number): string => (ms / 1000).toFixed(1)
      const line = `wishem: agent: wish ${wish} times: total ${seconds(totals.totalMs)} s, model ${seconds(totals.modelMs)} s, tools ${seconds(totals.toolMs)} s, checks ${seconds(totals.checkMs)} s, 3 calls, 0 turns`
      expect(f.logs.slice(-2)).toEqual([`wishem: agent: wish ${wish} done, 2 changes`, line])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives a running report no totals',
    async () => {
      const f = await startTimes({ calls: [QUERY], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 1 ? true : undefined))
      expect(f.entry(wish)?.status).toBe('running')
      expect(f.entry(wish)?.times).toBeUndefined()
      await f.page.submit(agentInputs.stop(wish))
      await f.ended(wish)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the line of onTimes that throws, and keeps the status',
    async () => {
      const f = await startTimes({ calls: [QUERY], reply: 'ok' }, () => {
        throw new Error('disk full')
      })
      const wish = await f.wish()
      const entry = await f.ended(wish)
      await waitFor(f.page, () =>
        f.logs.includes(`wishem: agent: the time record of wish ${wish} was not kept: disk full`) ? true : undefined,
      )
      expect(entry.status).toBe('done')
      expect(f.entry(wish)?.status).toBe('done')
    },
    TEST_TIMEOUT,
  )

  it(
    'writes the line of onTimes that rejects',
    async () => {
      const f = await startTimes({ calls: [], reply: 'ok' }, () => Promise.reject(new Error('no room')))
      const wish = await f.wish()
      await f.ended(wish)
      await waitFor(f.page, () =>
        f.logs.includes(`wishem: agent: the time record of wish ${wish} was not kept: no room`) ? true : undefined,
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'makes a record for a stop with the calls so far',
    async () => {
      const records: WishTimes[] = []
      const f = await startTimes({ calls: [QUERY, QUERY, QUERY], reply: 'never', waitAfter: 2 }, (times) => {
        records.push(times)
      })
      const wish = await f.wish()
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 2 ? true : undefined))
      await f.page.submit(agentInputs.stop(wish))
      const entry = await f.ended(wish)
      expect(entry.status).toBe('stopped')
      expect(records).toHaveLength(1)
      expect(records[0].calls).toHaveLength(2)
      expect(entry.times?.calls).toBe(2)
    },
    TEST_TIMEOUT,
  )

  it(
    'makes a record for a failed adapter',
    async () => {
      const records: WishTimes[] = []
      const f = await startTimes(
        { name: 'bad', run: () => Promise.resolve({ ok: false, problem: { code: 'failed', message: 'x' } }) },
        (times) => {
          records.push(times)
        },
      )
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect(entry.status).toBe('failed')
      expect(records).toHaveLength(1)
      expect(entry.times).toEqual(records[0].totals)
    },
    TEST_TIMEOUT,
  )

  it(
    'makes no record and no totals for a wish ID that is in use',
    async () => {
      const { f } = await start({ calls: [SET_COUNT], reply: 'ok' })
      const wish = await f.wish()
      const first = await f.ended(wish)
      expect(first.times).toBeDefined()
      await f.page.submit(hubInputs.rewind(first.seq - 1))
      await f.page.submit(agentInputs.wish({ wish, text: 'again' }))
      const entry = await f.ended(wish)
      expect(entry.status).toBe('failed')
      expect(entry.times).toBeUndefined()
      expect(f.logs.filter((line) => line.includes(' times: '))).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'holds the turn rows apart from the tools, and takes the turns and the usage into the totals',
    async () => {
      const records: WishTimes[] = []
      const adapter: AgentAdapter = {
        name: 'turns',
        run: () => {
          throw new Error('replaced')
        },
      }
      adapter.run = (_request, { onEvent }) => {
        onEvent({ type: 'turn', id: 'msg_1', outputTokens: 4 })
        onEvent({ type: 'turn', id: 'msg_1', outputTokens: 99 })
        onEvent({ type: 'tool', name: 'query' })
        onEvent({ type: 'turn', id: 'msg_2' })
        onEvent({ type: 'turn', id: 'msg_2', outputTokens: 120 })
        onEvent({ type: 'usage', apiMs: 10 })
        onEvent({ type: 'usage', apiMs: 12.4, turns: 5, outputTokens: 40 })
        return Promise.resolve({ ok: true, reply: 'ok' })
      }
      const f = await startTimes(adapter, (times) => {
        records.push(times)
      })
      const entry = await f.ended(await f.wish())
      expect(entry.tools).toEqual(['query'])
      expect(records[0].turns.map((turn) => turn.id)).toEqual(['msg_1', 'msg_2'])
      expect(records[0].turns[0]).toMatchObject({ outputTokens: 99 })
      expect(records[0].turns[1]).toMatchObject({ id: 'msg_2', outputTokens: 120 })
      expect(entry.times).toMatchObject({ turns: 5, apiMs: 12, outputTokens: 40 })
    },
    TEST_TIMEOUT,
  )

  it(
    'caps the turn rows at 2000',
    async () => {
      const records: WishTimes[] = []
      const adapter: AgentAdapter = {
        name: 'many',
        run: (_request, { onEvent }) => {
          for (let index = 0; index < 2003; index += 1) {
            onEvent({ type: 'turn', id: `m${String(index)}` })
          }
          return Promise.resolve({ ok: true, reply: 'ok' })
        },
      }
      const f = await startTimes(adapter, (times) => {
        records.push(times)
      })
      await f.ended(await f.wish())
      expect(records[0].turns).toHaveLength(2000)
      expect(records[0].totals.turns).toBe(2000)
    },
    TEST_TIMEOUT,
  )
})

describe('a wish ID of the record', () => {
  it(
    'opens no session and reports failed for a wish ID that a rewind removed',
    async () => {
      const { f, requests } = await start({ calls: [SET_COUNT], reply: 'ok' })
      const wish = await f.wish()
      const first = await f.ended(wish)
      expect(requests).toHaveLength(1)
      await f.page.submit(hubInputs.rewind(first.seq - 1))
      expect(f.entry(wish)).toBeUndefined()
      const result = await f.page.submit(agentInputs.wish({ wish, text: 'again' }))
      expect(result.ok).toBe(true)
      const entry = await f.ended(wish)
      const text = `The wish ID "${wish}" is in use.`
      expect(entry).toMatchObject({
        status: 'failed',
        tools: [],
        changes: 0,
        problem: { code: 'failed', message: text },
      })
      expect(requests).toHaveLength(1)
      expect(f.logs.at(-1)).toBe(`wishem: agent: wish ${wish} failed: ${text}`)
    },
    TEST_TIMEOUT,
  )
})

describe('the stop', () => {
  it(
    'closes the session, keeps the write, and reports stopped with 1 change',
    async () => {
      const { f, requests, finished } = await start({ calls: [WRITE_COUNT], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      await untilChanges(f, wish, 1)
      expect((await f.page.submit(agentInputs.stop(wish))).ok).toBe(true)
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'stopped', changes: 1 })
      expect(entry.problem).toBeUndefined()
      expect(entry.reply).toBeUndefined()
      expect(codeFile(f, 'scripts/Count.ts')).toContain('count + 10')
      expect(await statusOfToken(requests[0])).toBe(401)
      expect(finished()).toBe(1)
      expect(f.logs.at(-2)).toBe(`wishem: agent: wish ${wish} stopped, 1 change`)
    },
    TEST_TIMEOUT,
  )

  it(
    'writes no input of the wish after the stop',
    async () => {
      const { f, ended } = await start({ calls: [WRITE_COUNT, WRITE_HOLD, SET_COUNT], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      await untilChanges(f, wish, 1)
      await f.page.submit(agentInputs.stop(wish))
      await f.ended(wish)
      await within(ended)
      expect(wishInputs(f, wish)).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'ends a wish at the start for an agent/stop that the hub applied before the start',
    async () => {
      const { f, requests, finished } = await start({ calls: [WRITE_COUNT], reply: 'never' })
      const wish = newWishId()
      const sent = f.page.submit(agentInputs.wish({ wish, text: 'make the count faster' }))
      const stop = f.page.submit(agentInputs.stop(wish))
      expect((await sent).ok).toBe(true)
      expect((await stop).ok).toBe(true)
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'stopped', changes: 0, tools: [] })
      expect(entry.problem).toBeUndefined()
      expect(requests).toHaveLength(0)
      expect(finished()).toBe(0)
      expect(wishInputs(f, wish)).toHaveLength(0)
      expect(f.logs.at(-1)).toBe(`wishem: agent: wish ${wish} stopped, 0 changes`)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the reply of a wish that ended before it saw the stop (stopping to done)',
    async () => {
      const { adapter, release } = manual()
      const { f, requests, started } = await startWith(adapter)
      const wish = await f.wish()
      await within(started)
      await f.page.submit(agentInputs.stop(wish))
      await waitFor(f.page, () => (f.entry(wish)?.status === 'stopping' ? true : undefined))
      expect(await statusOfToken(requests[0])).toBe(401)
      release()
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'done', reply: 'The count is fast.' })
      expect(f.logs.at(-2)).toBe(`wishem: agent: wish ${wish} done, 0 changes`)
    },
    TEST_TIMEOUT,
  )
})

describe('the time limit', () => {
  it(
    'is 15 minutes, and the subsystem arms the timer of a wish with it by default',
    async () => {
      expect(WISH_TIME_LIMIT_MS).toBe(15 * 60 * 1000)
      const delays: unknown[] = []
      const real = globalThis.setTimeout
      const spyTimer = vi.spyOn(globalThis, 'setTimeout').mockImplementation((handler: () => void, delay?: number) => {
        delays.push(delay)
        return real(handler, delay)
      })
      try {
        const { f, started } = await start({ calls: [QUERY], reply: 'never', waitAfter: 1 })
        const wish = await f.wish()
        await within(started)
        expect(delays).toContain(WISH_TIME_LIMIT_MS)
        await f.page.submit(agentInputs.stop(wish))
        await f.ended(wish)
      } finally {
        spyTimer.mockRestore()
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'stops a wish that does not end, with the problem of the time limit',
    async () => {
      const { f, requests } = await start({ calls: [QUERY], reply: 'never', waitAfter: 1 }, 200)
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'stopped', problem: { code: 'time', message: TIME_PROBLEM } })
      expect(await statusOfToken(requests[0])).toBe(401)
      expect(f.logs.at(-2)).toBe(`wishem: agent: wish ${wish} stopped, 0 changes`)
    },
    TEST_TIMEOUT,
  )
})

describe('a rewind', () => {
  it(
    'stops the running wish with the problem that the workbench went back, and the session closes',
    async () => {
      const { f, requests } = await start({ calls: [WRITE_COUNT], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      const seq = f.entry(wish)?.seq ?? 0
      await untilChanges(f, wish, 1)
      expect((await f.page.submit(hubInputs.rewind(seq))).ok).toBe(true)
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'stopped', changes: 0, problem: { code: 'rewound', message: REWOUND } })
      expect(await statusOfToken(requests[0])).toBe(401)
      const original = await readFile(wishemPath('sample-product/scripts/Count.ts'), 'utf8')
      expect(codeFile(f, 'scripts/Count.ts')).toBe(original)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the entry its end state again after a rewind to a position while the wish ran',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, WRITE_HOLD], reply: 'Both written.' })
      const wish = await f.wish()
      const first = await f.ended(wish)
      const write = wishInputs(f, wish)[0]
      expect((await f.page.submit(hubInputs.rewind(write.seq))).ok).toBe(true)
      await waitFor(f.page, () =>
        f.entry(wish)?.status === 'done' && f.entry(wish)?.tools.length === 2 ? true : undefined,
      )
      expect(f.entry(wish)).toMatchObject({ status: 'done', reply: 'Both written.', tools: first.tools })
    },
    TEST_TIMEOUT,
  )

  it(
    'reports nothing for a wish that a rewind to before its agent/wish removed, and runs a new wish',
    async () => {
      const { f } = await start({ calls: [SET_COUNT], reply: 'ok' })
      const wish = await f.wish()
      const entry = await f.ended(wish)
      expect((await f.page.submit(hubInputs.rewind(entry.seq - 1))).ok).toBe(true)
      const rewind = f.hub.seq
      const nextWish = await f.wish('next')
      const next = await f.ended(nextWish)
      expect(f.entry(wish)).toBeUndefined()
      expect(
        reportsAfter(f, rewind).filter((input) => (input.payload as { wish?: string }).wish === wish),
      ).toHaveLength(0)
      expect(next.status).toBe('done')
      expect(f.part().wishes.map((item) => item.wish)).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )
})

describe('the answer', () => {
  it(
    'gives the entry the answer of the call of reply',
    async () => {
      const { f } = await start({ calls: [SET_COUNT, REPLY], reply: 'Done.' })
      const entry = await f.ended(await f.wish())
      expect(entry).toMatchObject({ status: 'done', reply: 'Done.', answer: ANSWER })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives a wish that did not call reply no answer',
    async () => {
      const { f } = await start({ calls: [SET_COUNT], reply: 'Done.' })
      const entry = await f.ended(await f.wish())
      expect(entry.status).toBe('done')
      expect(entry).not.toHaveProperty('answer')
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the answer of a wish that the designer stops after the reply',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, REPLY], reply: 'never', waitAfter: 2 })
      const wish = await f.wish()
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 2 ? true : undefined))
      await f.page.submit(agentInputs.stop(wish))
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({ status: 'stopped', answer: ANSWER })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the answer of a wish that fails after the reply',
    async () => {
      const inner = createScriptedAdapter({ calls: [SET_COUNT, REPLY], reply: 'x' })
      const { f } = await startWith({
        name: 'broken',
        run: async (request, options) => {
          await inner.run(request, options)
          return { ok: false, problem: { code: 'not-installed', message: NOT_INSTALLED } }
        },
      })
      const entry = await f.ended(await f.wish())
      expect(entry).toMatchObject({ status: 'failed', answer: ANSWER })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives no answer for a reply that a later change of the wish made wrong',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, REPLY, SET_COUNT], reply: 'Done.' })
      const entry = await f.ended(await f.wish())
      expect(entry.status).toBe('done')
      expect(entry).not.toHaveProperty('answer')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the entry its answer again after a rewind to a position while the wish ran',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, REPLY], reply: 'Both written.' })
      const wish = await f.wish()
      await f.ended(wish)
      const write = wishInputs(f, wish)[0]
      expect((await f.page.submit(hubInputs.rewind(write.seq))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.answer === undefined ? undefined : true))
      expect(f.entry(wish)).toMatchObject({ status: 'done', reply: 'Both written.', answer: ANSWER })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the answer in the entry of an undone wish',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT, REPLY], reply: 'Done.' })
      const wish = await f.wish()
      await f.ended(wish)
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true))
      expect(f.entry(wish)).toMatchObject({ status: 'done', answer: ANSWER })
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the times in the entry of an undone wish',
    async () => {
      const { f } = await start({ calls: [WRITE_COUNT], reply: 'Done.' })
      const wish = await f.wish()
      const ended = await f.ended(wish)
      expect(ended.times?.calls).toBe(1)
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true))
      expect(f.entry(wish)?.times).toEqual(ended.times)
    },
    TEST_TIMEOUT,
  )
})

describe('an undo with a later wish', () => {
  const twoWishes = (secondCalls: AgentScript['calls'] = []): AgentAdapter => {
    const first = createScriptedAdapter({ calls: [WRITE_COUNT], reply: 'Done.' })
    const second = createScriptedAdapter({ calls: secondCalls, reply: 'Only a reply.' })
    let count = 0
    return {
      name: 'two',
      run: (request, options) => {
        count += 1
        return (count === 1 ? first : second).run(request, options)
      },
    }
  }

  it(
    'keeps the entry of a later wish with no change, and only the undone wish shows undone',
    async () => {
      const { f } = await startWith(twoWishes())
      const one = await f.wish('first')
      await f.ended(one)
      const two = await f.wish('second')
      await f.ended(two)
      expect((await f.page.submit(agentInputs.undo({ wish: one }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(one)?.undone === undefined ? undefined : true))
      await waitFor(f.page, () => (f.part().undo?.status === 'done' ? true : undefined))
      expect(f.part().wishes.map((item) => item.wish)).toEqual([one, two])
      expect(f.entry(two)).toMatchObject({ status: 'done', text: 'second', changes: 0, reply: 'Only a reply.' })
      expect(f.entry(two)?.undone).toBeUndefined()
      expect(f.part().used).toContain(two)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps an undone later wish as undone when the wish before it is undone',
    async () => {
      const { f } = await startWith(twoWishes([WRITE_HOLD]))
      const one = await f.wish('first')
      await f.ended(one)
      const two = await f.wish('second')
      await f.ended(two)
      expect((await f.page.submit(agentInputs.undo({ wish: two }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(two)?.undone === undefined ? undefined : true))
      expect((await f.page.submit(agentInputs.undo({ wish: one }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(one)?.undone === undefined ? undefined : true))
      expect(f.part().wishes.map((item) => item.wish)).toEqual([one, two])
      expect(f.entry(two)?.undone).toBe(f.part().undo?.rewind)
    },
    TEST_TIMEOUT,
  )
})

describe('close', () => {
  it(
    'ends the adapter, sends no input, and resolves during a wish',
    async () => {
      const { f, finished } = await start({ calls: [WRITE_COUNT], reply: 'never', waitAfter: 1 })
      const wish = await f.wish()
      await untilChanges(f, wish, 1)
      await f.runner.close()
      expect(finished()).toBe(1)
      const seq = f.hub.seq
      const later = await f.person.submit({ type: 'constructs/start', payload: {} })
      expect(later).toMatchObject({ ok: true, seq: seq + 1 })
      expect(f.hub.seq).toBe(seq + 1)
      expect(f.entry(wish)?.status).toBe('running')
      expect(f.logs).toEqual([`wishem: agent: wish ${wish} started`])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the same promise on each call',
    async () => {
      const { f } = await start({ calls: [], reply: 'ok' })
      expect(f.runner.close()).toBe(f.runner.close())
    },
    TEST_TIMEOUT,
  )
})

describe('who reports', () => {
  it(
    'rejects a report from a page',
    async () => {
      const { f } = await start({ calls: [], reply: 'ok' })
      const wish = await f.wish()
      await f.ended(wish)
      const report: WishReport = { kind: 'wish', wish, status: 'failed', tools: [], changes: 0 }
      const result = await f.page.submit(agentInputs.report(report))
      expect(result).toMatchObject({
        ok: false,
        problems: [{ message: 'Only the agent subsystem can report a wish.' }],
      })
      expect(f.entry(wish)?.status).toBe('done')
    },
    TEST_TIMEOUT,
  )
})

describe('a wish from the panel of a component type', () => {
  const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
  const SPRITE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
  const SIDECAR = 'scripts/Color.script.json'
  const NEW_TEXT = 'Flicker between cold colors, one time a second.'
  const place = (componentType: string) => ({ kind: 'component-type', target: 'product', componentType }) as const
  const colorCode = () => readFile(wishemPath('sample-product/scripts/Color.ts'), 'utf8')
  const sidecarOf = (f: AgentFixture) => JSON.parse(codeFile(f, SIDECAR) ?? '{}') as Record<string, unknown>
  const writeColor = async (suffix = '') => ({
    tool: 'writeScript',
    arguments: { target: 'product', name: 'Color', code: `${await colorCode()}${suffix}` },
  })
  const tagged = {
    tool: 'reply',
    arguments: { text: 'Done.', changes: [{ target: 'product', text: 'Colors.' }], assumptions: [] },
  }
  const untagged = { tool: 'reply', arguments: { text: 'Done.', changes: [], assumptions: [] } }

  /**
   * Starts the fixture with an adapter that records the inputs of the record at its start, and then runs the script.
   */
  const startRecording = async (script: AgentScript) => {
    const inner = createScriptedAdapter(script)
    const starts: { type: string; payload: unknown }[][] = []
    const bound: { hub?: AgentFixture['hub'] } = {}
    const adapter: AgentAdapter = {
      name: 'recording',
      run: (request, options) => {
        starts.push((bound.hub?.record() ?? []).map(({ type, payload }) => ({ type, payload })))
        return inner.run(request, options)
      },
    }
    const rig = await startWith(adapter)
    bound.hub = rig.f.hub
    return { ...rig, starts }
  }

  const codeInputsOf = (inputs: { type: string; payload: unknown }[]) =>
    inputs.filter((input) => input.type === 'product-code/set-files')

  it(
    'fails for a type that the product does not have, with the text, and the adapter gets no request',
    async () => {
      const id = 'ct_00000000-0000-4000-8000-000000000000'
      const { f, requests } = await start({ calls: [], reply: 'ok' })
      const wish = await f.wish('Hold still.', { place: place(id) })
      const entry = await f.ended(wish)
      expect(entry).toMatchObject({
        status: 'failed',
        problem: { code: 'failed', message: `The component type ${id} is not in the product.` },
      })
      expect(requests).toHaveLength(0)
      expect(wishInputs(f, wish)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'writes only the sidecar with the new stored wish before the first tool call',
    async () => {
      const { f, starts } = await startRecording({ calls: [], reply: 'ok' })
      const before = codeFile(f, 'scripts/Color.ts')
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      await f.ended(wish)
      const atStart = codeInputsOf(starts[0])
      expect(atStart).toHaveLength(1)
      expect(Object.keys((atStart[0].payload as { files: object }).files)).toEqual([SIDECAR])
      expect(wishInputs(f, wish).map((input) => input.type)).toEqual(['product-code/set-files'])
      expect(sidecarOf(f).wish).toEqual({ text: NEW_TEXT, by: 'designer' })
      expect(codeFile(f, 'scripts/Color.ts')).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no input for the same stored wish of the designer',
    async () => {
      const { f, starts } = await startRecording({ calls: [], reply: 'ok' })
      const same = (sidecarOf(f).wish as { text: string }).text
      const wish = await f.wish(same, { place: place(COLOR) })
      await f.ended(wish)
      expect(codeInputsOf(starts[0])).toEqual([])
      expect(wishInputs(f, wish)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no input for a type with no script, and the adapter gets the request',
    async () => {
      const { f, starts, requests } = await startRecording({ calls: [], reply: 'ok' })
      const wish = await f.wish('Hold still.', { place: place(SPRITE) })
      await f.ended(wish)
      expect(requests).toHaveLength(1)
      expect(codeInputsOf(starts[0])).toEqual([])
      expect(wishInputs(f, wish)).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'restores the earlier sidecar and code with one undo',
    async () => {
      const { f } = await startRecording({ calls: [await writeColor('// warm\n')], reply: 'ok' })
      const code = codeFile(f, 'scripts/Color.ts')
      const sidecar = codeFile(f, SIDECAR)
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      await f.ended(wish)
      expect(codeFile(f, 'scripts/Color.ts')).not.toBe(code)
      expect(codeFile(f, SIDECAR)).not.toBe(sidecar)
      expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
      await waitFor(f.page, () => (f.part().undo?.status === 'done' ? true : undefined))
      expect(codeFile(f, SIDECAR)).toBe(sidecar)
      expect(codeFile(f, 'scripts/Color.ts')).toBe(code)
    },
    TEST_TIMEOUT,
  )

  it(
    'marks the rewind of the undo, and a redo rewind gives the wish back and allows a second undo',
    async () => {
      const { f } = await startRecording({ calls: [await writeColor('// warm\n')], reply: 'ok' })
      const before = codeFile(f, 'scripts/Color.ts')
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      await f.ended(wish)
      const written = codeFile(f, 'scripts/Color.ts')
      expect(written).not.toBe(before)
      const first = wishInputs(f, wish)[0].seq
      const undone = await f.page.submit(agentInputs.undo({ wish }))
      expect(undone.ok).toBe(true)
      await waitFor(f.page, () => (f.part().undo?.status === 'done' ? true : undefined))
      const rewind = f.hub.record().find((input) => input.type === REWIND_INPUT_TYPE)
      expect(rewind?.payload).toEqual({ seq: first - 1, step: 'undo', redo: (undone.ok ? undone.seq : 0) - 1 })
      expect(codeFile(f, 'scripts/Color.ts')).toBe(before)
      expect(f.entry(wish)?.undone).toBeDefined()

      expect((await f.page.submit(hubInputs.rewind((undone.ok ? undone.seq : 0) - 1, { step: 'redo' }))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? true : undefined))
      expect(codeFile(f, 'scripts/Color.ts')).toBe(written)

      const again = await f.page.submit(agentInputs.undo({ wish }))
      expect(again.ok).toBe(true)
      await waitFor(f.page, () =>
        f.part().undo?.status === 'done' && f.entry(wish)?.undone !== undefined ? true : undefined,
      )
      expect(codeFile(f, 'scripts/Color.ts')).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'keeps the earlier wishCode after a stop that follows the start',
    async () => {
      const { f } = await startRecording({ calls: [QUERY], reply: 'never', waitAfter: 1 })
      const earlier = sidecarOf(f).wishCode
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      await waitFor(f.page, () => (f.entry(wish)?.tools.length === 1 ? true : undefined))
      await f.page.submit(agentInputs.stop(wish))
      await f.ended(wish)
      expect(sidecarOf(f)).toMatchObject({ wish: { text: NEW_TEXT, by: 'designer' }, wishCode: earlier })
    },
    TEST_TIMEOUT,
  )

  it(
    'accepts a reply with the tag after a writeScript with the same code',
    async () => {
      const { f } = await startRecording({ calls: [await writeColor(), tagged], reply: 'ok' })
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      expect((await f.ended(wish)).answer).toBeDefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'accepts a reply with the tag after no writeScript',
    async () => {
      const { f } = await startRecording({ calls: [tagged], reply: 'ok' })
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      expect((await f.ended(wish)).answer).toBeDefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a reply with no tag after a changed stored wish',
    async () => {
      const { f } = await startRecording({ calls: [await writeColor(), untagged], reply: 'ok' })
      const wish = await f.wish(NEW_TEXT, { place: place(COLOR) })
      expect((await f.ended(wish)).answer).toBeUndefined()
    },
    TEST_TIMEOUT,
  )
})

describe('a package request of a wish', () => {
  interface Stub {
    hub: Hub
    page: Port
    runner: AgentRunner
    part: () => AgentPart
  }

  const ASK = {
    name: 'noise',
    range: '^1.0.0',
    side: 'product',
    version: '1.0.0',
    size: 120,
    dependencies: 0,
    installScript: false,
  } as const

  let stub: Stub | undefined

  afterEach(async () => {
    await stub?.runner.close()
    stub?.hub.stop()
    stub = undefined
  })

  /**
   * A hub with a wish list and a package part that accepts each input. The adapter acts as the wish: it asks, the page
   * answers, and the wish adds the package when `answer` is `allow`.
   */
  const startStub = (answer: 'allow' | 'deny'): Stub => {
    const hub = createHub({
      subsystems: [
        createStore(),
        createWishList(),
        { id: 'packages', inputs: ['packages/add'], initial: {}, apply: (part: unknown) => part },
      ],
    })
    hub.start()
    const page = hub.attach({ id: 'page', kind: 'input' })
    const adapter: AgentAdapter = {
      name: 'asking',
      run: async (request) => {
        const wish = hub.attach({ id: request.wish, kind: 'input' })
        const asked = await wish.submit(agentInputs.ask({ wish: request.wish, ...ASK }))
        if (!asked.ok) {
          throw new Error('The ask was refused.')
        }
        await page.submit(agentInputs.approve({ wish: request.wish, seq: asked.seq, answer }))
        if (answer === 'allow') {
          await wish.submit({ type: 'packages/add', payload: { name: 'noise', range: '^1.0.0', side: 'product' } })
        }
        wish.close()
        return { ok: true, reply: 'Done.' }
      },
    }
    const tools = {
      url: 'http://127.0.0.1:1/mcp',
      openSession: (wish: string) => ({
        wish,
        url: 'http://127.0.0.1:1/mcp',
        token: 'token',
        answer: () => undefined,
        calls: () => ({ rows: [], dropped: 0 }),
        storeWish: () => Promise.resolve({ ok: false, text: 'No store.' }),
        close: () => Promise.resolve(),
      }),
      close: () => Promise.resolve(),
    } as unknown as ToolServer
    const runner = attachAgent({ hub, tools, adapter, log: () => undefined })
    const part = () => hub.read().agent as AgentPart
    stub = { hub, page, runner, part }
    return stub
  }

  const sendWish = async (s: Stub): Promise<string> => {
    const wish = newWishId()
    await s.page.submit(agentInputs.wish({ wish, text: 'add noise' }))
    await waitFor(s.page, () => {
      const status = s.part().wishes.find((entry) => entry.wish === wish)?.status
      return status === 'running' || status === 'stopping' || status === undefined ? undefined : true
    })
    return wish
  }

  it(
    'counts no change for a request and a denial, and the wish is not the target of an undo',
    async () => {
      const s = startStub('deny')
      const wish = await sendWish(s)
      const entry = s.part().wishes.find((item) => item.wish === wish)
      expect(entry).toMatchObject({ status: 'done', changes: 0 })
      expect(entry?.requests?.map((request) => request.status)).toEqual(['denied'])
      const result = await s.page.submit(agentInputs.undo())
      expect(result.ok).toBe(false)
      expect(result.ok ? [] : result.problems).toEqual([{ message: 'No wish of this run has a change to undo.' }])
    },
    TEST_TIMEOUT,
  )

  it(
    'counts the package of an allowed request as one change, and an undo leaves the entry with no request',
    async () => {
      const s = startStub('allow')
      const wish = await sendWish(s)
      expect(s.part().wishes.find((item) => item.wish === wish)).toMatchObject({ status: 'done', changes: 1 })
      expect((await s.page.submit(agentInputs.undo())).ok).toBe(true)
      await waitFor(s.page, () => (s.part().undo?.status === 'done' ? true : undefined))
      const entry = s.part().wishes.find((item) => item.wish === wish)
      expect(entry?.undone).toBeDefined()
      expect(entry?.status).toBe('done')
      expect(entry?.requests ?? []).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('a stop during the store of a wish', () => {
  it(
    'ends the wish as stopped before the adapter starts',
    async () => {
      const hub = createHub({ subsystems: [createStore(), createWishList()] })
      hub.start()
      const page = hub.attach({ id: 'page', kind: 'input' })
      const part = () => hub.read().agent as AgentPart
      let release: () => void = () => undefined
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      let entered: () => void = () => undefined
      const inStore = new Promise<void>((resolve) => {
        entered = resolve
      })
      const runs: string[] = []
      const adapter: AgentAdapter = {
        name: 'counting',
        run: (request) => {
          runs.push(request.wish)
          return Promise.resolve({ ok: true, reply: 'Done.' })
        },
      }
      const tools = {
        url: 'http://127.0.0.1:1/mcp',
        openSession: (wish: string) => ({
          wish,
          url: 'http://127.0.0.1:1/mcp',
          token: 'token',
          answer: () => undefined,
          calls: () => ({ rows: [], dropped: 0 }),
          storeWish: async () => {
            entered()
            await hold
            return { ok: true }
          },
          close: () => Promise.resolve(),
        }),
        close: () => Promise.resolve(),
      } as unknown as ToolServer
      const runner = attachAgent({ hub, tools, adapter, log: () => undefined })
      try {
        const wish = newWishId()
        const place = { kind: 'component-type', target: 'product', componentType: 'ct_x' } as const
        await page.submit(agentInputs.wish({ wish, text: 'slower', place }))
        await inStore
        await page.submit(agentInputs.stop(wish))
        release()
        await waitFor(page, () => {
          const status = part().wishes.find((item) => item.wish === wish)?.status
          return status === 'running' || status === 'stopping' || status === undefined ? undefined : true
        })
        expect(part().wishes.find((item) => item.wish === wish)?.status).toBe('stopped')
        expect(runs).toEqual([])
      } finally {
        await runner.close()
        hub.stop()
      }
    },
    TEST_TIMEOUT,
  )
})
