import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import {
  connect,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  sampleProductModel,
  startFixture,
  wishemPath,
  within,
} from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { RUN_PLAY_TESTS_LIMIT_MS } from './kept-play-tests.js'
import { newWishId } from '../wish-id.js'

const TEST_MS = 60_000
const WAIT_MS = 4000
const CALL_MS = 15_000
const HOOK_MS = 15_000
const SCRIPTS = wishemPath('sample-product/scripts')

const advance = (ticks: number) => ({ advance: { ticks } })
const expectCount = (step: number, value: number) => ({
  step,
  component: COUNTER_COMPONENT,
  field: COUNT_FIELD,
  value,
})
const fileOf = (rule: string, steps: unknown[], expected: unknown[]) =>
  `${JSON.stringify({ rule, steps, expect: expected }, null, 2)}\n`

const PASSES = fileOf('three ticks add 3', [advance(3)], [expectCount(1, 3)])
const FAILS = fileOf('three ticks add 4', [advance(3)], [expectCount(1, 4)])

let fixture: Fixture | undefined
let connection: Connection | undefined
let tests: string | undefined

afterEach(async () => {
  vi.restoreAllMocks()
  try {
    if (connection !== undefined) {
      await within(connection.close(), WAIT_MS).catch(() => undefined)
    }
    await within(fixture?.stop() ?? Promise.resolve(), WAIT_MS)
  } finally {
    connection = undefined
    fixture = undefined
    await rm(tests ?? '', { recursive: true, force: true })
    tests = undefined
  }
}, HOOK_MS)

interface Item {
  name: string
  pass: boolean
  failures: string[]
}

const open = async (files: Record<string, string>, runAllLimitMs?: number) => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-run-play-tests-'))
  tests = folder
  for (const [file, text] of Object.entries(files)) {
    await writeFile(join(folder, file), text)
  }
  fixture = await within(
    startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts: SCRIPTS, tests: folder } },
      playTest: {
        launch: inProcessLauncher({ productScripts: SCRIPTS }),
        ...(runAllLimitMs === undefined ? {} : { runAllLimitMs }),
      },
    }),
    WAIT_MS,
  )
  connection = await within(connect(fixture.server.openSession(newWishId())), WAIT_MS)
  const { client } = connection
  return async (args: Record<string, unknown> = {}) => {
    const result = await within(client.callTool({ name: 'runPlayTests', arguments: args }), CALL_MS)
    return {
      isError: result.isError === true,
      text: (result.content as { text: string }[])[0]?.text ?? '',
      results: (result.structuredContent as { results?: Item[] } | undefined)?.results,
      notRun: (result.structuredContent as { notRun?: string[] } | undefined)?.notRun,
    }
  }
}

describe('runPlayTests', () => {
  it(
    'gives one item for each kept play-test, in the order of the names',
    async () => {
      const run = await open({ 'b-fails.playtest.json': FAILS, 'a-passes.playtest.json': PASSES })
      const result = await run()
      expect(result.isError).toBe(false)
      expect(result.results).toHaveLength(2)
      expect(result.notRun).toEqual([])
      expect(result.results?.[0]).toEqual({ name: 'a-passes', pass: true, failures: [] })
      expect(result.results?.[1]?.name).toBe('b-fails')
      expect(result.results?.[1]?.pass).toBe(false)
      expect(result.results?.[1]?.failures).toHaveLength(1)
      expect(result.results?.[1]?.failures[0]).toContain('step 1:')
      expect(result.results?.[1]?.failures[0]).toContain('expected 4, got 3')
    },
    TEST_MS,
  )

  it(
    'runs only the named play-tests, and fails a name that is not kept',
    async () => {
      const run = await open({ 'b-fails.playtest.json': FAILS, 'a-passes.playtest.json': PASSES })
      const one = await run({ names: ['b-fails'] })
      expect(one.results?.map((item) => [item.name, item.pass])).toEqual([['b-fails', false]])
      expect(one.notRun).toEqual([])
      const missing = await run({ names: ['a-passes', 'nope'] })
      expect(missing.results).toEqual([
        { name: 'a-passes', pass: true, failures: [] },
        { name: 'nope', pass: false, failures: ['No kept play-test has this name.'] },
      ])
      expect(missing.notRun).toEqual([])
    },
    TEST_MS,
  )

  it(
    'gives the problem of a file that is not correct, and runs the others',
    async () => {
      const run = await open({
        'a-broken.playtest.json': '{ "rule": 1 }',
        'b-passes.playtest.json': PASSES,
      })
      const result = await run()
      expect(result.results?.[0]?.name).toBe('a-broken')
      expect(result.results?.[0]?.pass).toBe(false)
      expect(result.results?.[0]?.failures[0]).toContain('rule')
      expect(result.results?.[1]).toEqual({ name: 'b-passes', pass: true, failures: [] })
      expect(result.notRun).toEqual([])
    },
    TEST_MS,
  )

  it(
    'gives an empty list when no play-test is kept, and writes nothing',
    async () => {
      const run = await open({})
      const before = fixture?.hub.seq
      const result = await run()
      expect(result.results).toEqual([])
      expect(result.notRun).toEqual([])
      expect(fixture?.hub.seq).toBe(before)
    },
    TEST_MS,
  )

  it('stops at the time limit, and a call with the names of notRun runs the rest', async () => {
    const run = await open(
      {
        'a-passes.playtest.json': PASSES,
        'b-passes.playtest.json': PASSES,
        'c-passes.playtest.json': PASSES,
      },
      0,
    )
    const calls: { names: string[]; notRun: string[] | undefined }[] = []
    let args: Record<string, unknown> = {}
    for (let call = 0; call < 3; call += 1) {
      const result = await run(args)
      calls.push({
        names: (result.results ?? []).map((item) => `${item.name}:${String(item.pass)}`),
        notRun: result.notRun,
      })
      if (result.notRun === undefined || result.notRun.length === 0) {
        break
      }
      args = { names: result.notRun }
    }
    expect(calls).toEqual([
      { names: ['a-passes:true'], notRun: ['b-passes', 'c-passes'] },
      { names: ['b-passes:true'], notRun: ['c-passes'] },
      { names: ['c-passes:true'], notRun: [] },
    ])
  }, 60_000)

  it(
    'stops when the time used equals the limit, and not before the default limit',
    async () => {
      const files = {
        'a-passes.playtest.json': PASSES,
        'b-passes.playtest.json': PASSES,
      }
      const names = (result: { results?: Item[] }) => (result.results ?? []).map((item) => item.name)
      const equal = await open(files, 0)
      vi.spyOn(performance, 'now').mockReturnValue(5000)
      const stopped = await equal()
      expect(names(stopped)).toEqual(['a-passes'])
      expect(stopped.notRun).toEqual(['b-passes'])
      vi.restoreAllMocks()
      await connection?.close()
      await fixture?.stop()
      await rm(tests ?? '', { recursive: true, force: true })

      const slow = await open(files)
      const real = performance.now.bind(performance)
      const clockOf = (extraMs: number) => {
        let calls = 0
        return () => {
          if (!(new Error().stack ?? '').includes('kept-play-tests')) {
            return real()
          }
          calls += 1
          return real() + (calls === 1 ? 0 : extraMs)
        }
      }
      expect(RUN_PLAY_TESTS_LIMIT_MS).toBe(240_000)
      vi.spyOn(performance, 'now').mockImplementation(clockOf(RUN_PLAY_TESTS_LIMIT_MS - 5000))
      const inside = await slow()
      expect(names(inside)).toEqual(['a-passes', 'b-passes'])
      expect(inside.notRun).toEqual([])
      vi.restoreAllMocks()
      vi.spyOn(performance, 'now').mockImplementation(clockOf(RUN_PLAY_TESTS_LIMIT_MS))
      const outside = await slow()
      expect(names(outside)).toEqual(['a-passes'])
      expect(outside.notRun).toEqual(['b-passes'])
    },
    TEST_MS,
  )
})
