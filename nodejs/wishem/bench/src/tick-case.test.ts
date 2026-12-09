// @vitest-environment node
import { loadavg } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { startBenchConstruct } from './construct.ts'
import { resultFileName } from './results.ts'
import { runTickCase } from './tick-case.ts'

const link = vi.hoisted(() => ({ silent: false, close: vi.fn() }))

vi.mock(import('@thrashplay/wishem-hub'), async (importOriginal) => {
  const hub = await importOriginal()
  return {
    ...hub,
    // A silent link opens, but its client does not report `welcome`.
    connectLink: (options) => {
      const client = hub.connectLink(link.silent ? { ...options, onLink: () => undefined } : options)
      return {
        close: () => {
          link.close()
          client.close()
        },
      }
    },
  }
})
vi.mock(import('node:os'), async (importOriginal) => {
  const os = await importOriginal()
  return { ...os, loadavg: vi.fn(() => [1.5, 2.5, 3.5]) }
})
vi.mock(import('./construct.ts'), async (importOriginal) => {
  const construct = await importOriginal()
  return { startBenchConstruct: vi.fn(construct.startBenchConstruct) }
})

const WAIT_LIMIT_MS = 30_000
const CLOSE_LIMIT_MS = 10_000
const SMALL_WAIT_MS = 500
const TICKS = 20
const DISCARD = 5
const APPLIED = TICKS + DISCARD

const run = () => runTickCase({ stepMs: 50, ticks: TICKS, discard: DISCARD, waitMs: WAIT_LIMIT_MS })

const openSockets = () => process.getActiveResourcesInfo().filter((kind) => kind.startsWith('TCP'))

describe('The tick case', () => {
  it(
    'measures each tick of a product construct with one link client and with no client',
    async () => {
      const { result, linked, alone } = await run()

      expect(result.samples.main).toHaveLength(TICKS)
      expect(result.samples.second).toHaveLength(TICKS)
      for (const sample of [...result.samples.main, ...result.samples.second]) {
        expect(sample).toBeGreaterThan(0)
      }
      for (const construct of [linked, alone]) {
        expect(construct.fields).toEqual(Array.from({ length: APPLIED }, () => 18))
        expect(construct.inputs).toEqual(['update/start', ...Array.from({ length: APPLIED }, () => 'time/advance')])
      }
      // The sequence number 1 is `update/start`: the client got `welcome` before each tick.
      expect(linked.welcomeSeq).toBe(1)
      expect(linked.clientTicks).toBe(APPLIED)
      expect(result).toMatchObject({ kind: 'tick', mode: 'node', stepMs: 50, notValid: 0 })
      expect(resultFileName(result)).toBe('tick-node-50.json')
      expect(result.motion).toEqual([])
      // The load average is from before the first construct.
      expect(result.loadAverage).toEqual([1.5, 2.5, 3.5])
      expect(vi.mocked(loadavg).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(startBenchConstruct).mock.invocationCallOrder[0],
      )
      expect(Object.keys(result.environment).sort()).toEqual(['cores', 'cpu', 'node'])
      expect(result.commit).toMatch(/^[0-9a-f]{7,}$/)
      expect(result.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      await expect.poll(openSockets, { timeout: CLOSE_LIMIT_MS }).toEqual([])
    },
    3 * (WAIT_LIMIT_MS + CLOSE_LIMIT_MS),
  )

  it(
    'closes the link client and the construct when a wait reaches its limit',
    async () => {
      link.silent = true
      link.close.mockClear()
      try {
        await expect(
          runTickCase({ stepMs: 50, ticks: TICKS, discard: DISCARD, waitMs: SMALL_WAIT_MS }),
        ).rejects.toThrow(`The link client got no welcome in ${String(SMALL_WAIT_MS)} ms.`)
      } finally {
        link.silent = false
      }

      expect(link.close).toHaveBeenCalledTimes(1)
      await expect.poll(openSockets, { timeout: CLOSE_LIMIT_MS }).toEqual([])
    },
    3 * (SMALL_WAIT_MS + CLOSE_LIMIT_MS),
  )

  it(
    'gives the same counts for two runs',
    async () => {
      const first = await run()
      const second = await run()

      expect(first.result.counts).toEqual({ entities: 95, tiles: 6570, moved: 9 })
      expect(second.result.counts).toEqual(first.result.counts)
    },
    3 * WAIT_LIMIT_MS,
  )
})
