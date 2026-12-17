import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import { RUN_HELD_MESSAGE } from '@thrashplay/wishem-construct-manager'
import { createModelLoad, PRODUCT_LOADER_ID } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  connect,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  sampleProductModel,
  startAgentFixture,
  startFixture,
  waitFor,
  wishemPath,
  within,
} from '../test-support.js'
import type { AgentFixture, Connection, Fixture } from '../test-support.js'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentScript } from '../adapters/scripted.js'
import type { AgentAdapter } from '../adapters/types.js'
import { agentInputs } from '../wishes/wish-list.js'
import { newWishId } from '../wish-id.js'
import type { PlayTestOptions } from './types.js'

const TEST_MS = 60_000
const WAIT_MS = 4000
const HOOK_MS = 15_000
const UNDO_MS = 120_000
const SCRIPTS = wishemPath('sample-product/scripts')
const PATH = 'tests/count-adds-three.playtest.json'
const NO_FOLDER = 'This workbench has no folder of kept play-tests.'
const BUSY = 'A play-test runs. Call playTest again after it ends.'

const advance = (ticks: number) => ({ advance: { ticks } })
const expectCount = (step: number, value: number) => ({
  step,
  component: COUNTER_COMPONENT,
  field: COUNT_FIELD,
  value,
})
const KEEP = {
  name: 'count-adds-three',
  rule: '3 ticks add 3 to count',
  steps: [advance(3)],
  expect: [expectCount(1, 3)],
}

let tests: string
let fixture: Fixture | undefined
let connection: Connection | undefined
let agent: AgentFixture | undefined

beforeEach(async () => {
  tests = await mkdtemp(join(tmpdir(), 'wishem-kept-tests-'))
})

afterEach(async () => {
  try {
    if (connection !== undefined) {
      await within(connection.close(), WAIT_MS).catch(() => undefined)
    }
    await within(fixture?.stop() ?? Promise.resolve(), WAIT_MS)
    await within(agent?.stop() ?? Promise.resolve(), WAIT_MS)
  } finally {
    connection = undefined
    fixture = undefined
    agent = undefined
    await rm(tests, { recursive: true, force: true })
  }
}, HOOK_MS)

const open = async (
  options: { playTest?: Partial<PlayTestOptions>; code?: CodePart; noFolder?: boolean; held?: boolean } = {},
) => {
  const inner = inProcessLauncher({ productScripts: SCRIPTS })
  fixture = await within(
    startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts: SCRIPTS, ...(options.noFolder === true ? {} : { tests }) } },
      ...(options.code === undefined ? {} : { code: { 'product-code': options.code } }),
      playTest: { launch: inner, ...options.playTest },
      ...(options.held === true ?
        { subsystems: [createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: false })] }
      : {}),
    }),
    WAIT_MS,
  )
  const session = fixture.server.openSession(newWishId())
  connection = await within(connect(session), WAIT_MS)
  const { client } = connection
  const code = () => fixture?.hub.read()['product-code'] as CodePart
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await within(client.callTool({ name, arguments: args }), WAIT_MS)
    return {
      isError: result.isError === true,
      text: (result.content as { text: string }[])[0]?.text ?? '',
      value: result.structuredContent as Record<string, unknown> | undefined,
    }
  }
  return { call, code, hub: fixture.hub }
}

const codeKeys = (part: CodePart) => Object.keys(part).filter((path) => path.startsWith('tests/'))

const fileOf = (rule: string, steps: unknown[], expect: unknown[]) =>
  `${JSON.stringify({ rule, steps, expect }, null, 2)}\n`

describe('the play-test tools with a product model that is not loaded', () => {
  it(
    'give the held message and launch no construct, and keepPlayTest keeps no file',
    async () => {
      let launched = 0
      const inner = inProcessLauncher({ productScripts: SCRIPTS })
      const launch: typeof inner = (start, hooks) => {
        launched += 1
        return inner(start, hooks)
      }
      const { call, code } = await open({ held: true, playTest: { launch } })
      const before = codeKeys(code())

      for (const [name, args] of [
        ['keepPlayTest', KEEP],
        ['runPlayTests', {}],
        ['playTest', { steps: [advance(1)], read: [] }],
      ] as const) {
        expect(await call(name, args)).toMatchObject({ isError: true, text: RUN_HELD_MESSAGE })
      }
      expect(launched).toBe(0)
      expect(codeKeys(code())).toEqual(before)
    },
    TEST_MS,
  )
})

describe('keepPlayTest', () => {
  it(
    'keeps a play-test that passes, and gives replaced true for a second keep',
    async () => {
      const { call, code, hub } = await open()
      const first = await call('keepPlayTest', KEEP)
      expect(first.isError).toBe(false)
      expect(first.value).toMatchObject({ name: 'count-adds-three', path: PATH, replaced: false })
      expect(JSON.parse(code()[PATH])).toEqual({ rule: KEEP.rule, steps: KEEP.steps, expect: KEEP.expect })
      expect(code()[PATH].endsWith('\n')).toBe(true)
      const input = hub.record().find((entry) => entry.type === 'product-code/set-files')
      expect(input?.source).toMatch(/^wish-/)
      const second = await call('keepPlayTest', { ...KEEP, rule: 'three ticks' })
      expect(second.value).toMatchObject({ path: PATH, replaced: true })
      expect(JSON.parse(code()[PATH])).toMatchObject({ rule: 'three ticks' })
    },
    TEST_MS,
  )

  it(
    'keeps nothing and gives each failure when the run does not pass',
    async () => {
      const { call, code, hub } = await open()
      const before = hub.seq
      const failed = await call('keepPlayTest', {
        ...KEEP,
        steps: [advance(3), advance(1)],
        expect: [expectCount(1, 4), expectCount(2, 5)],
      })
      expect(failed.isError).toBe(true)
      const lines = failed.text.split('\n').filter((line) => line.startsWith('- '))
      expect(lines).toHaveLength(2)
      expect(lines[0]).toContain('step 1:')
      expect(lines[0]).toContain('expected 4, got 3')
      expect(lines[1]).toContain('step 2:')
      expect(lines[1]).toContain('expected 5, got 4')
      expect(codeKeys(code())).toEqual([])
      expect(hub.seq).toBe(before)
    },
    TEST_MS,
  )

  it(
    'refuses a name that breaks the rule, and a component that the product has not',
    async () => {
      const { call, code } = await open()
      const name = await call('keepPlayTest', { ...KEEP, name: 'Count Adds' })
      expect(name.isError).toBe(true)
      expect(name.text).toContain('1 to 64 characters')
      const component = await call('keepPlayTest', {
        ...KEEP,
        expect: [{ ...expectCount(1, 3), component: 'c_00000000-0000-0000-0000-000000000000' }],
      })
      expect(component.isError).toBe(true)
      expect(component.text).toContain('The product has no component c_00000000')
      expect(codeKeys(code())).toEqual([])
    },
    TEST_MS,
  )

  it(
    'gives the busy error while a play-test runs',
    async () => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      const inner = inProcessLauncher({ productScripts: SCRIPTS })
      const { call } = await open({
        playTest: {
          launch: async (start, hooks) => {
            await gate
            return inner(start, hooks)
          },
        },
      })
      const running = call('keepPlayTest', KEEP)
      running.catch(() => undefined)
      try {
        const busy = await call('keepPlayTest', { ...KEEP, name: 'other' })
        expect(busy).toMatchObject({ isError: true, text: BUSY })
      } finally {
        release()
      }
      expect((await running).isError).toBe(false)
    },
    TEST_MS,
  )

  it(
    'gives an error when the product has no tests folder',
    async () => {
      const { call, code } = await open({ noFolder: true })
      expect(await call('keepPlayTest', KEEP)).toMatchObject({ isError: true, text: NO_FOLDER })
      expect(await call('removePlayTest', { name: 'a-rule' })).toMatchObject({ isError: true, text: NO_FOLDER })
      expect(codeKeys(code())).toEqual([])
    },
    TEST_MS,
  )
})

describe('listPlayTests, readPlayTest, and removePlayTest', () => {
  const a = fileOf('rule a', [advance(1)], [expectCount(1, 1)])
  const b = fileOf('rule b', [advance(2)], [expectCount(1, 2)])
  const seeded = (): CodePart => ({
    'tests/b-rule.playtest.json': b,
    'tests/broken.playtest.json': '{ "rule": 1 }',
    'tests/a-rule.playtest.json': a,
  })

  it(
    'lists in the order of the names, with a problem for a file that is not correct',
    async () => {
      const { call } = await open({ code: seeded() })
      const listed = await call('listPlayTests')
      expect(listed.isError).toBe(false)
      const { tests: found } = listed.value as { tests: { name: string; rule?: string; problem?: string }[] }
      expect(found.map((item) => item.name)).toEqual(['a-rule', 'b-rule', 'broken'])
      expect(found[0]).toEqual({ name: 'a-rule', rule: 'rule a' })
      expect(found[1]).toEqual({ name: 'b-rule', rule: 'rule b' })
      expect(found[2].problem).toEqual(expect.any(String))
      expect(found[2]).not.toHaveProperty('rule')
    },
    TEST_MS,
  )

  it(
    'reads one play-test, and gives the problems of a file that is not correct',
    async () => {
      const { call } = await open({ code: seeded() })
      const read = await call('readPlayTest', { name: 'a-rule' })
      expect(read.value).toEqual({ name: 'a-rule', rule: 'rule a', steps: [advance(1)], expect: [expectCount(1, 1)] })
      const broken = await call('readPlayTest', { name: 'broken' })
      expect(broken.isError).toBe(true)
      expect(broken.text).toContain('rule')
      const missing = await call('readPlayTest', { name: 'nope' })
      expect(missing).toMatchObject({ isError: true })
      expect(missing.text).toContain('nope')
    },
    TEST_MS,
  )

  it(
    'removes a kept play-test, and names a name that is not kept',
    async () => {
      const { call, code } = await open({ code: seeded() })
      await call('removePlayTest', { name: 'a-rule' })
      const removed = await call('removePlayTest', { name: 'a-rule' })
      expect(removed.isError).toBe(true)
      expect(removed.text).toContain('a-rule')
      const first = await call('listPlayTests')
      expect((first.value as { tests: { name: string }[] }).tests.map((item) => item.name)).toEqual([
        'b-rule',
        'broken',
      ])
      expect(code()['tests/a-rule.playtest.json']).toBeUndefined()
    },
    TEST_MS,
  )

  it(
    'gives the removed name, and sends a set-files input with null',
    async () => {
      const { call, hub } = await open({ code: seeded() })
      const result = await call('removePlayTest', { name: 'b-rule' })
      expect(result.value).toMatchObject({ name: 'b-rule', removed: true })
      const input = hub.record().find((entry) => entry.type === 'product-code/set-files')
      expect(input?.payload).toEqual({ files: { 'tests/b-rule.playtest.json': null } })
    },
    TEST_MS,
  )
})

describe('one undo of the wish', () => {
  const sequence = (scripts: AgentScript[]): AgentAdapter => {
    let index = 0
    return {
      name: 'sequence',
      run: (request, options) =>
        createScriptedAdapter(scripts[index++] ?? { calls: [], reply: '' }).run(request, options),
    }
  }

  it(
    'restores the kept play-tests that the wish changed',
    async () => {
      const inner = inProcessLauncher({ productScripts: SCRIPTS })
      const one = { ...KEEP, rule: 'R1' }
      const bRule = { name: 'b-rule', rule: 'rule b', steps: [advance(1)], expect: [expectCount(1, 1)] }
      const two = { ...KEEP, rule: 'R2', steps: [advance(1), advance(2)], expect: [expectCount(2, 3)] }
      agent = await startAgentFixture({
        adapter: sequence([
          {
            calls: [
              { tool: 'keepPlayTest', arguments: one },
              { tool: 'keepPlayTest', arguments: bRule },
            ],
            reply: 'first',
          },
          {
            calls: [
              { tool: 'keepPlayTest', arguments: two },
              { tool: 'removePlayTest', arguments: { name: 'b-rule' } },
            ],
            reply: 'second',
          },
        ]),
        productTests: tests,
        playTest: { launch: inner },
      })
      const f = agent
      const part = () => f.hub.read()['product-code'] as CodePart
      const undo = async () => {
        const before = f.hub.seq
        expect((await f.page.submit(agentInputs.undo({ includeLater: [] }))).ok).toBe(true)
        await waitFor(f.page, () => {
          const entry = f.part().undo
          return entry?.status === 'done' && entry.seq > before ? entry : undefined
        })
      }
      await f.ended(await f.wish('first'))
      const text1 = part()[PATH]
      expect(JSON.parse(text1)).toMatchObject({ rule: 'R1', steps: [advance(3)] })
      await f.ended(await f.wish('second'))
      const text2 = part()[PATH]
      expect(JSON.parse(text2)).toMatchObject({ rule: 'R2', steps: [advance(1), advance(2)] })
      expect(text2).not.toBe(text1)
      expect(part()['tests/b-rule.playtest.json']).toBeUndefined()

      await undo()
      expect(part()[PATH]).toBe(text1)
      expect(part()['tests/b-rule.playtest.json']).toBeDefined()
      await undo()
      expect(codeKeys(part())).toEqual([])
    },
    UNDO_MS,
  )
})
