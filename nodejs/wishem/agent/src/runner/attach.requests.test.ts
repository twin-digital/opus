import { createStore } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdapterResult, AgentAdapter } from '../adapters/types.js'
import type { ToolServer } from '../tool-server.js'
import { waitFor, within } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { AgentPart, PackageRequest } from '../wishes/wish-list.js'
import { APPROVAL_LIMIT_MS, attachAgent } from './attach.js'
import type { AgentRunner } from './attach.js'

const TEST_TIMEOUT = 30_000
const WAIT = 3_000
const TIME_PROBLEM = 'The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.'
const ASK = {
  name: 'noise',
  range: '^1.0.0',
  side: 'product',
  version: '1.0.0',
  size: 120,
  dependencies: 0,
  installScript: false,
} as const

type After = (wish: string, signal: AbortSignal) => Promise<AdapterResult | { ok: false; stopped: true }>

interface Held {
  hub: Hub
  page: Port
  runner: AgentRunner
  part: () => AgentPart
  /**
   * Sends a wish, and gives its ID and the `seq` of its request when the request waits.
   */
  wishWithRequest: () => Promise<{ wish: string; seq: number }>
  requests: (wish: string) => readonly PackageRequest[]
  /**
   * Each `agent/approve` that the runner tries to send, also when the hub refuses it.
   */
  attempts: Input[]
  statusOf: (wish: string) => string | undefined
}

let held: Held | undefined

afterEach(async () => {
  await held?.runner.close()
  held?.hub.stop()
  held = undefined
})

/**
 * Resolves after `ms`. Only for a window in which no event must happen.
 */
const quiet = (ms: number): Promise<void> =>
  // eslint-disable-next-line wishem/no-fixed-wait -- for quiet windows only, which have no event
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolve = (): void => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const untilAbort = (signal: AbortSignal): Promise<{ ok: false; stopped: true }> =>
  new Promise((resolve) => {
    signal.addEventListener('abort', () => {
      resolve({ ok: false, stopped: true })
    })
  })

/**
 * A hub with a wish list and the agent subsystem. The adapter acts as the wish: it asks for a package and then
 * runs `after` (default: it waits for the abort).
 */
const start = (
  options: { timeoutMs?: number; approvalLimitMs?: number },
  after?: After,
  gateAsk?: Promise<void>,
  closeSession: () => Promise<void> = () => Promise.resolve(),
): Held => {
  const hub = createHub({ subsystems: [createStore(), createWishList()] })
  hub.start()
  const attempts: Input[] = []
  const spied: Hub = Object.assign(Object.create(hub) as Hub, {
    attach: (...args: Parameters<Hub['attach']>) => {
      const port = hub.attach(...args)
      if (args[0].id !== 'agent-runner') {
        return port
      }
      return Object.assign(Object.create(port) as Port, {
        submit: (input: Input) => {
          if (input.type === 'agent/approve') {
            attempts.push(input)
          }
          return port.submit(input)
        },
      })
    },
  })
  const page = hub.attach({ id: 'page', kind: 'input' })
  const adapter: AgentAdapter = {
    name: 'asking',
    run: async (request, { signal }) => {
      const port = hub.attach({ id: request.wish, kind: 'input' })
      try {
        await gateAsk
        const asked = await port.submit(agentInputs.ask({ wish: request.wish, ...ASK }))
        if (!asked.ok) {
          throw new Error('The ask was refused.')
        }
        return await (after === undefined ? untilAbort(signal) : after(request.wish, signal))
      } finally {
        port.close()
      }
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
      close: closeSession,
    }),
    close: () => Promise.resolve(),
  } as unknown as ToolServer
  const runner = attachAgent({ hub: spied, tools, adapter, log: () => undefined, ...options })
  const part = () => hub.read().agent as AgentPart
  const requests = (wish: string) => part().wishes.find((entry) => entry.wish === wish)?.requests ?? []
  held = {
    hub,
    page,
    runner,
    part,
    requests,
    attempts,
    statusOf: (wish) => part().wishes.find((entry) => entry.wish === wish)?.status,
    wishWithRequest: async () => {
      const wish = newWishId()
      const sent = await page.submit(agentInputs.wish({ wish, text: 'add noise' }))
      expect(sent.ok).toBe(true)
      const request = await within(
        waitFor(page, () => requests(wish).find((item) => item.status === 'waiting')),
        WAIT,
      )
      return { wish, seq: request.seq }
    },
  }
  return held
}

const approves = (h: Held) => h.hub.record().filter((input) => input.type === 'agent/approve')

const allowed = async (h: Held, wish: string): Promise<void> => {
  await waitFor(h.page, () => (h.requests(wish)[0]?.status === 'allowed' ? true : undefined), WAIT)
}

const ended = (h: Held, wish: string) =>
  within(
    waitFor(h.page, () => {
      const status = h.statusOf(wish)
      return status === 'running' || status === 'stopping' ? undefined : status
    }),
    WAIT,
  )

describe('the limit of a package request', () => {
  it(
    'sends expired after approvalLimitMs while the adapter holds the wish',
    async () => {
      const h = start({ approvalLimitMs: 300 })
      const { wish, seq } = await h.wishWithRequest()
      await within(
        waitFor(h.page, () => (h.requests(wish)[0]?.status === 'expired' ? true : undefined)),
        WAIT,
      )
      expect(approves(h).map((input) => [input.source, input.payload])).toEqual([
        ['agent-runner', { wish, seq, answer: 'expired' }],
      ])
      expect(h.statusOf(wish)).toBe('running')
    },
    TEST_TIMEOUT,
  )

  it(
    'does not count the wait for the time limit of the wish',
    async () => {
      const h = start({ timeoutMs: 600, approvalLimitMs: 5_000 }, async (wish, signal) => {
        await allowed(h, wish)
        return signal.aborted ? { ok: false, stopped: true } : { ok: true, reply: 'Done.' }
      })
      const { wish, seq } = await h.wishWithRequest()
      await quiet(1_000)
      expect(h.statusOf(wish)).toBe('running')
      expect((await h.page.submit(agentInputs.approve({ wish, seq, answer: 'allow' }))).ok).toBe(true)
      expect(await ended(h, wish)).toBe('done')
    },
    TEST_TIMEOUT,
  )

  it(
    'starts the time limit of the wish again with the time that is left after an answer',
    async () => {
      const gate = deferred()
      const h = start({ timeoutMs: 6_000, approvalLimitMs: 5_000 }, undefined, gate.promise)
      const sent = await h.page.submit(agentInputs.wish({ wish: newWishId(), text: 'add noise' }))
      expect(sent.ok).toBe(true)
      await quiet(4_000)
      gate.resolve()
      const wish = (h.part().wishes.at(-1) as { wish: string }).wish
      const request = await within(
        waitFor(h.page, () => h.requests(wish).find((item) => item.status === 'waiting')),
        WAIT,
      )
      const answered = Date.now()
      expect((await h.page.submit(agentInputs.approve({ wish, seq: request.seq, answer: 'allow' }))).ok).toBe(true)
      expect(await ended(h, wish)).toBe('stopped')
      const elapsed = Date.now() - answered
      expect(h.part().wishes.find((entry) => entry.wish === wish)?.problem).toEqual({
        code: 'time',
        message: TIME_PROBLEM,
      })
      // The wish used 4000 ms of 6000 ms: about 2000 ms are left. A timer that starts again with 6000 ms ends later.
      expect(elapsed).toBeLessThan(4_500)
    },
    TEST_TIMEOUT,
  )

  it(
    'sends no expired after an answer',
    async () => {
      const h = start({ approvalLimitMs: 300 }, async (wish, signal) => {
        await allowed(h, wish)
        return untilAbort(signal)
      })
      const { wish, seq } = await h.wishWithRequest()
      expect((await h.page.submit(agentInputs.approve({ wish, seq, answer: 'allow' }))).ok).toBe(true)
      await quiet(1_000)
      expect(h.attempts).toEqual([])
      expect(h.requests(wish)[0]?.status).toBe('allowed')
    },
    TEST_TIMEOUT,
  )

  it(
    'tries no expired after a stop, also when the adapter ends late',
    async () => {
      const release = deferred()
      const h = start({ approvalLimitMs: 300 }, async (_wish, signal) => {
        await untilAbort(signal)
        await release.promise
        return { ok: false, stopped: true }
      })
      const { wish } = await h.wishWithRequest()
      expect((await h.page.submit(agentInputs.stop(wish))).ok).toBe(true)
      await quiet(1_000)
      expect(h.attempts).toEqual([])
      release.resolve()
      expect(await ended(h, wish)).toBe('stopped')
    },
    TEST_TIMEOUT,
  )

  it(
    'tries no expired after a rewind, also when the adapter ends late',
    async () => {
      const release = deferred()
      const h = start({ approvalLimitMs: 300 }, async (_wish, signal) => {
        await untilAbort(signal)
        await release.promise
        return { ok: false, stopped: true }
      })
      const { wish } = await h.wishWithRequest()
      const entrySeq = h.part().wishes.find((entry) => entry.wish === wish)?.seq ?? 0
      expect((await h.page.submit(hubInputs.rewind(entrySeq))).ok).toBe(true)
      await quiet(1_000)
      expect(h.attempts).toEqual([])
      release.resolve()
      expect(await ended(h, wish)).toBe('stopped')
    },
    TEST_TIMEOUT,
  )

  it(
    'tries no expired after the wish ends while its request waits',
    async () => {
      const end = deferred()
      const h = start({ approvalLimitMs: 300 }, async () => {
        await end.promise
        return { ok: true, reply: 'Done.' }
      })
      const { wish } = await h.wishWithRequest()
      end.resolve()
      expect(await ended(h, wish)).toBe('done')
      await quiet(1_000)
      expect(h.attempts).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'tries no expired for an ask that arrives while the wish ends',
    async () => {
      const closing = deferred()
      const release = deferred()
      const h = start(
        { approvalLimitMs: 300 },
        async (wish) => {
          await allowed(h, wish)
          return { ok: true, reply: 'Done.' }
        },
        undefined,
        () => {
          closing.resolve()
          return release.promise
        },
      )
      const { wish, seq } = await h.wishWithRequest()
      expect((await h.page.submit(agentInputs.approve({ wish, seq, answer: 'allow' }))).ok).toBe(true)
      await within(closing.promise, WAIT)
      const port = h.hub.attach({ id: wish, kind: 'input' })
      expect((await port.submit(agentInputs.ask({ wish, ...ASK, name: 'png' }))).ok).toBe(true)
      release.resolve()
      expect(await ended(h, wish)).toBe('done')
      await quiet(1_000)
      expect(h.attempts).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'sets the delay of the request timer to approvalLimitMs, default 10 minutes',
    async () => {
      expect(APPROVAL_LIMIT_MS).toBe(10 * 60 * 1000)
      const spy = vi.spyOn(globalThis, 'setTimeout')
      try {
        const defaulted = start({})
        await defaulted.wishWithRequest()
        expect(spy.mock.calls.map((call) => call[1])).toContain(10 * 60 * 1000)
        await held?.runner.close()
        held?.hub.stop()
        spy.mockClear()
        const custom = start({ approvalLimitMs: 7_777 })
        await custom.wishWithRequest()
        expect(spy.mock.calls.map((call) => call[1])).toContain(7_777)
      } finally {
        spy.mockRestore()
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'shows a request that a rewind restores as waiting as stopped',
    async () => {
      const h = start({ approvalLimitMs: 5_000 }, async (wish) => {
        await allowed(h, wish)
        return { ok: true, reply: 'Done.' }
      })
      const { wish, seq } = await h.wishWithRequest()
      expect((await h.page.submit(agentInputs.approve({ wish, seq, answer: 'allow' }))).ok).toBe(true)
      expect(await ended(h, wish)).toBe('done')
      expect((await h.page.submit(hubInputs.rewind(seq))).ok).toBe(true)
      await within(
        waitFor(h.page, () => (h.requests(wish)[0]?.status === 'stopped' ? true : undefined)),
        WAIT,
      )
      expect(h.statusOf(wish)).toBe('done')
    },
    TEST_TIMEOUT,
  )
})
