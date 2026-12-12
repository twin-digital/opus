import { readFile } from 'node:fs/promises'
import { codeInputs, byteIndexInputs, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import type { AgentScript } from '../adapters/scripted.js'
import type { AgentAdapter } from '../adapters/types.js'
import {
  COUNTER_COMPONENT,
  COUNT_FIELD,
  EDIT_COUNT,
  SET_COUNT,
  SPRITE_TYPE,
  WRITE_COUNT,
  WRITE_HOLD,
  startAgentFixture,
  waitFor,
  wishemPath,
} from '../test-support.js'
import type { AgentFixture, AgentFixtureOptions } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'
import { copyNotes } from '../wishes/undo-notes.js'
import { LOST_START, itemsOf, laterChanges, planUndo, refusalText } from './undo.js'
import type { UndoEntry } from '../wishes/wish-list.js'

const TEST_TIMEOUT = 120_000
const COPY = ' A copy of each code file stays in .wishem/replaced/.'
const NO_COPY = ' The model changes get no copy.'

let fixture: AgentFixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

/**
 * An adapter that runs the next script at each wish.
 */
const sequence = (scripts: AgentScript[]): AgentAdapter => {
  let index = 0
  return {
    name: 'sequence',
    run: (request, options) =>
      createScriptedAdapter(scripts[index++] ?? { calls: [], reply: '' }).run(request, options),
  }
}

const start = async (scripts: AgentScript[], extra: Partial<AgentFixtureOptions> = {}) => {
  fixture = await startAgentFixture({ adapter: sequence(scripts), ...extra })
  return fixture
}

const productCode = (f: AgentFixture) => f.hub.read()['product-code'] as Record<string, string>
const productCount = (f: AgentFixture): unknown => {
  const model = f.hub.read().product as Model
  const component = model.entities.flatMap((entity) => entity.components).find((item) => item.id === COUNTER_COMPONENT)
  return component?.fields[COUNT_FIELD]
}

const original = (path: string) => readFile(wishemPath(`sample-product/${path}`), 'utf8')

/**
 * Sends `agent/undo` and gives the undo entry after the subsystem reported it.
 */
const undo = async (f: AgentFixture, includeLater: number[] = []): Promise<UndoEntry> => {
  const before = f.hub.seq
  const result = await f.page.submit(agentInputs.undo({ includeLater }))
  expect(result.ok).toBe(true)
  return waitFor(f.page, () => {
    const entry = f.part().undo
    return entry !== undefined && entry.status !== 'pending' && entry.seq > before ? entry : undefined
  })
}

const handEdit = async (f: AgentFixture, part: 'code' | 'product-code', path = 'scripts/Count.ts') => {
  const result = await f.person.submit(codeInputs(part).setFiles({ [path]: `// hand edit ${String(f.hub.seq)}\n` }))
  if (!result.ok) {
    throw new Error(JSON.stringify(result.problems))
  }
  return result.seq
}

const rewinds = (f: AgentFixture) => f.hub.record().filter((input) => input.type === 'hub/rewind')

describe('an undo of a wish', () => {
  it(
    'restores the script, removes the added script, restores the field, and keeps the end state of the entry',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT, WRITE_HOLD, SET_COUNT], reply: 'Three changes.' }])
      const wish = await f.wish()
      const ended = await f.ended(wish)
      expect(productCode(f)['scripts/Count.ts']).not.toBe(await original('scripts/Count.ts'))
      expect(productCode(f)['scripts/Hold.ts']).toBeDefined()
      expect(productCount(f)).toBe(5)
      const result = await undo(f)
      expect(result).toMatchObject({ status: 'done', wish })
      expect(result.problem).toBeUndefined()
      expect(result.later).toBeUndefined()
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
      expect(productCode(f)['scripts/Hold.ts']).toBeUndefined()
      expect(productCode(f)['scripts/Hold.script.json']).toBeUndefined()
      expect(productCount(f)).toBe(0)
      expect(f.entry(wish)).toEqual({ ...ended, undone: result.rewind })
      expect(f.entry(wish)).toMatchObject({ status: 'done', reply: 'Three changes.', changes: 3 })
    },
    TEST_TIMEOUT,
  )

  it(
    'the undo of a wish with an editScript call restores the code, and keeps a hand edit made before the wish',
    async () => {
      const f = await start([{ calls: [EDIT_COUNT], reply: 'Count adds 5.' }])
      const handCode = `// hand edit\n${await original('scripts/Count.ts')}`
      const handResult = await f.person.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': handCode }))
      expect(handResult.ok).toBe(true)
      const wish = await f.wish()
      await f.ended(wish)
      expect(productCode(f)['scripts/Count.ts']).toBe(handCode.replace('count + 1', 'count + 5'))
      expect(f.entry(wish)).toMatchObject({ status: 'done', tools: ['editScript'], changes: 1 })
      const result = await undo(f)
      expect(result).toMatchObject({ status: 'done', wish })
      expect(result.later).toBeUndefined()
      expect(productCode(f)['scripts/Count.ts']).toBe(handCode)
    },
    TEST_TIMEOUT,
  )

  it(
    'removes the write of a stopped wish',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'never', waitAfter: 1 }])
      const wish = await f.wish()
      await waitFor(f.page, () => (f.hub.record().some((input) => input.source === wish) ? true : undefined))
      await f.page.submit(agentInputs.stop(wish))
      await f.ended(wish)
      expect((await undo(f)).status).toBe('done')
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
      expect(f.entry(wish)).toMatchObject({ status: 'stopped', changes: 1 })
    },
    TEST_TIMEOUT,
  )

  it(
    'sends one rewind to the seq before the first input of the wish',
    async () => {
      const f = await start([{ calls: [SET_COUNT, WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const first = f.hub.record().find((input) => input.source === wish)
      const result = await undo(f)
      expect(rewinds(f)).toHaveLength(1)
      expect(rewinds(f)[0]).toMatchObject({ source: 'agent-runner', payload: { seq: (first?.seq ?? 0) - 1 } })
      expect(result.rewind).toBe(rewinds(f)[0].seq)
    },
    TEST_TIMEOUT,
  )

  it(
    'removes two wishes with two undos in a row and no refusal',
    async () => {
      const f = await start([
        { calls: [WRITE_COUNT], reply: 'first' },
        { calls: [WRITE_HOLD], reply: 'second' },
      ])
      const first = await f.wish()
      await f.ended(first)
      const second = await f.wish('second')
      await f.ended(second)
      const one = await undo(f)
      expect(one).toMatchObject({ status: 'done', wish: second })
      expect(productCode(f)['scripts/Hold.ts']).toBeUndefined()
      expect(productCode(f)['scripts/Count.ts']).not.toBe(await original('scripts/Count.ts'))
      const two = await undo(f)
      expect(two).toMatchObject({ status: 'done', wish: first })
      expect(two.problem).toBeUndefined()
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
      expect(f.entry(first)?.undone).toBe(two.rewind)
      expect(f.entry(second)?.undone).toBe(two.rewind)
    },
    TEST_TIMEOUT,
  )

  it(
    'does not list a hand edit that a page rewind removed',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const write = f.hub.record().find((input) => input.source === wish)
      await handEdit(f, 'product-code')
      expect((await f.page.submit(hubInputs.rewind(write?.seq ?? 0))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(wish)?.status === 'done' ? true : undefined))
      const result = await undo(f)
      expect(result.status).toBe('done')
      expect(result.later).toBeUndefined()
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
    },
    TEST_TIMEOUT,
  )

  it(
    'does not list a hand edit that an earlier undo removed with includeLater',
    async () => {
      const f = await start([
        { calls: [WRITE_COUNT], reply: 'first' },
        { calls: [WRITE_HOLD], reply: 'second' },
      ])
      const first = await f.wish()
      await f.ended(first)
      const second = await f.wish('second')
      await f.ended(second)
      const edit = await handEdit(f, 'product-code', 'scripts/Other.ts')
      const refused = await undo(f)
      expect(refused).toMatchObject({ status: 'refused', laterSeqs: [edit] })
      expect(await undo(f, [edit])).toMatchObject({ status: 'done', wish: second })
      const result = await undo(f)
      expect(result).toMatchObject({ status: 'done', wish: first })
      expect(result.problem).toBeUndefined()
      expect(result.later).toBeUndefined()
      expect(result.laterSeqs).toBeUndefined()
    },
    TEST_TIMEOUT,
  )
})

const HIT_TYPE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const WISH_TEXT = 'The sprite checks an overlap with rules.ts.'
const BOX = 'export interface Box {\n  x: number\n  y: number\n  w: number\n  h: number\n}\n'
const OVERLAPS =
  'const overlaps = (a: Box, b: Box): boolean =>\n  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h\n'
const scriptWith = (name: string, head: string, body: string): string =>
  `import type { Handlers } from './${name}.script.gen.js'\n${head}\n${body}\nexport default {\n  'time/advance': () => {\n    void overlaps\n    return undefined\n  },\n} satisfies Handlers\n`
const MOVE = scriptWith('Move', BOX.replace('export ', ''), OVERLAPS)
const HIT = scriptWith('Hit', BOX.replace('export ', ''), OVERLAPS)
const RULES = `${BOX}export const overlaps = (a: Box, b: Box): boolean =>\n  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h\n`
const importing = (name: string): string =>
  `import type { Handlers } from './${name}.script.gen.js'\nimport { overlaps } from './rules.ts'\n\nexport default {\n  'time/advance': () => {\n    void overlaps\n    return undefined\n  },\n} satisfies Handlers\n`

describe('a scripted wish with a helper file', () => {
  it(
    'moves overlaps into rules.ts, lists the three files, and restores them with one undo',
    async () => {
      const target = 'product'
      const calls = [
        { tool: 'readScript', arguments: { target, name: 'Move' } },
        { tool: 'readScript', arguments: { target, name: 'Hit' } },
        { tool: 'writeHelper', arguments: { target, folder: 'scripts', file: 'rules.ts', code: RULES } },
        { tool: 'writeScript', arguments: { target, name: 'Move', code: importing('Move'), wish: WISH_TEXT } },
        { tool: 'writeScript', arguments: { target, name: 'Hit', code: importing('Hit'), wish: WISH_TEXT } },
      ]
      const f = await start([{ calls, reply: 'overlaps is in rules.ts.' }])
      const sidecar = (componentType: string) => `${JSON.stringify({ componentType, props: {} })}\n`
      const seeded = await f.person.submit(
        codeInputs('product-code').setFiles({
          'scripts/Move.ts': MOVE,
          'scripts/Move.script.json': sidecar(SPRITE_TYPE),
          'scripts/Hit.ts': HIT,
          'scripts/Hit.script.json': sidecar(HIT_TYPE),
        }),
      )
      expect(seeded.ok).toBe(true)
      const wish = await f.wish()
      await f.ended(wish)
      expect(f.entry(wish)).toMatchObject({ status: 'done', tools: expect.arrayContaining(['writeHelper']) })
      const list = f.hub
        .record()
        .filter((input) => input.source === wish)
        .flatMap(itemsOf)
      expect(list).toEqual(
        expect.arrayContaining(['product: scripts/rules.ts', 'product: scripts/Move.ts', 'product: scripts/Hit.ts']),
      )
      expect(productCode(f)['scripts/rules.ts']).toBe(RULES)
      expect(productCode(f)['scripts/Move.ts']).toBe(importing('Move'))
      expect(productCode(f)['scripts/Move.ts']).not.toContain('a.x < b.x + b.w')
      expect(productCode(f)['scripts/Hit.ts']).not.toContain('a.x < b.x + b.w')
      const result = await undo(f)
      expect(result).toMatchObject({ status: 'done', wish })
      expect(result.later).toBeUndefined()
      expect(productCode(f)['scripts/rules.ts']).toBeUndefined()
      expect(productCode(f)['scripts/Move.ts']).toBe(MOVE)
      expect(productCode(f)['scripts/Hit.ts']).toBe(HIT)
    },
    TEST_TIMEOUT,
  )
})

describe('a page rewind over an undo', () => {
  it(
    'gives the entry no undone and the part no undo for a rewind to before the undo',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const result = await undo(f)
      expect((await f.page.submit(hubInputs.rewind(result.seq - 1))).ok).toBe(true)
      await f.ended(await f.wish('next'))
      expect(f.entry(wish)).toMatchObject({ status: 'done', reply: 'ok', changes: 1 })
      expect(f.entry(wish)?.undone).toBeUndefined()
      expect(f.part().undo).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the pending undo for a rewind to the input of the undo',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const result = await undo(f)
      expect((await f.page.submit(hubInputs.rewind(result.seq))).ok).toBe(true)
      await waitFor(f.page, () => (f.part().undo?.status === 'pending' ? undefined : true))
      expect(f.entry(wish)?.undone).toBeUndefined()
      const next = await f.wish('next')
      expect((await f.ended(next)).status).toBe('done')
    },
    TEST_TIMEOUT,
  )
})

describe('a page rewind between the start of a wish and its first change', () => {
  it(
    'counts the live changes again, so an undo takes the wish before',
    async () => {
      const f = await start([
        { calls: [WRITE_COUNT], reply: 'first' },
        { calls: [WRITE_HOLD], reply: 'second' },
      ])
      const first = await f.wish()
      await f.ended(first)
      const second = await f.wish('second')
      await f.ended(second)
      expect((await f.page.submit(hubInputs.rewind(f.entry(second)?.seq ?? 0))).ok).toBe(true)
      await waitFor(f.page, () => (f.entry(second)?.status === 'done' ? true : undefined))
      expect(f.entry(second)?.changes).toBe(0)
      expect(await undo(f)).toMatchObject({ status: 'done', wish: first })
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
    },
    TEST_TIMEOUT,
  )
})

describe('an undo with later changes', () => {
  it(
    'is refused for a hand edit of a script of the workbench, and changes no file',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const edit = await handEdit(f, 'code')
      const before = productCode(f)['scripts/Count.ts']
      const result = await undo(f)
      expect(result).toMatchObject({
        status: 'refused',
        problem: `The undo also removes 1 later change that the wish did not make: workbench: scripts/Count.ts. Send the undo with includeLater to remove it.${COPY}`,
        later: ['workbench: scripts/Count.ts'],
        laterSeqs: [edit],
      })
      expect(rewinds(f)).toHaveLength(0)
      expect(productCode(f)['scripts/Count.ts']).toBe(before)
      expect(f.entry(wish)?.undone).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it(
    'names a script of the product, and the model of the product and the asset bytes with the sentence about copies',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const edit = await handEdit(f, 'product-code')
      const model = (await f.person.submit(
        storeInputs('product').setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 9 }),
      )) as { seq: number }
      const result = await undo(f)
      expect(result).toMatchObject({
        status: 'refused',
        problem: `The undo also removes 2 later changes that the wish did not make: product: scripts/Count.ts, the model of the product. Send the undo with includeLater to remove them.${COPY}${NO_COPY}`,
        later: ['product: scripts/Count.ts', 'the model of the product'],
        laterSeqs: [edit, model.seq],
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the refusal for a model change with the sentence that the model changes get no copy',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      await f.person.submit(
        storeInputs('product').setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 9 }),
      )
      const result = await undo(f)
      expect(result.status).toBe('refused')
      expect(result.problem).toBe(
        `The undo also removes 1 later change that the wish did not make: the model of the product. Send the undo with includeLater to remove it.${NO_COPY}`,
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'counts the later changes as inputs: one change of two files is 1 later change',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const result = await f.person.submit(codeInputs('code').setFiles({ 'scripts/A.ts': 'a', 'scripts/B.ts': 'b' }))
      expect(result.ok).toBe(true)
      const undone = await undo(f)
      expect(undone).toMatchObject({
        status: 'refused',
        problem: `The undo also removes 1 later change that the wish did not make: workbench: scripts/A.ts, workbench: scripts/B.ts. Send the undo with includeLater to remove it.${COPY}`,
        later: ['workbench: scripts/A.ts', 'workbench: scripts/B.ts'],
      })
      expect(undone.laterSeqs).toHaveLength(1)
    },
    TEST_TIMEOUT,
  )

  it(
    'counts the later changes as inputs: two model changes of one target are 2 later changes',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      for (const id of ['e_11111111-1111-4111-8111-111111111111', 'e_22222222-2222-4222-8222-222222222222']) {
        expect((await f.person.submit(storeInputs('store').addEntity({ id, enabled: true, components: [] }))).ok).toBe(
          true,
        )
      }
      const undone = await undo(f)
      expect(undone).toMatchObject({
        status: 'refused',
        problem: `The undo also removes 2 later changes that the wish did not make: the model of the workbench. Send the undo with includeLater to remove them.${NO_COPY}`,
        later: ['the model of the workbench'],
      })
      expect(undone.laterSeqs).toHaveLength(2)
    },
    TEST_TIMEOUT,
  )

  it(
    'lists the targets of each type of later change once for a target that is not a path',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const hash = `sha256-${'a'.repeat(64)}`
      const seqs: number[] = []
      for (const input of [
        storeInputs('store').addEntity({ id: 'e_11111111-1111-4111-8111-111111111111', enabled: true, components: [] }),
        storeInputs('store').addEntity({ id: 'e_22222222-2222-4222-8222-222222222222', enabled: true, components: [] }),
        byteIndexInputs('bytes').add({ hash, mediaType: 'image/png', size: 3 }),
        { type: 'constructs/start', payload: {} },
        codeInputs('code').setFiles({ 'scripts/A.ts': 'a', 'scripts/B.ts': 'b' }),
      ]) {
        const result = await f.person.submit(input)
        if (!result.ok) {
          throw new Error(JSON.stringify(result.problems))
        }
        seqs.push(result.seq)
      }
      const result = await undo(f)
      expect(result.later).toEqual([
        'the model of the workbench',
        'the asset bytes',
        'the product constructs',
        'workbench: scripts/A.ts',
        'workbench: scripts/B.ts',
      ])
      expect(result.laterSeqs).toEqual(seqs)
    },
    TEST_TIMEOUT,
  )

  it(
    'goes on with includeLater equal to the seqs, names the items, and removes the hand edit',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      const wish = await f.wish()
      await f.ended(wish)
      const edit = await handEdit(f, 'product-code')
      expect((await undo(f)).status).toBe('refused')
      const result = await undo(f, [edit])
      expect(result).toMatchObject({
        status: 'done',
        includeLater: [edit],
        later: ['product: scripts/Count.ts'],
        laterSeqs: [edit],
      })
      expect(productCode(f)['scripts/Count.ts']).toBe(await original('scripts/Count.ts'))
      expect(f.entry(wish)?.undone).toBe(result.rewind)
    },
    TEST_TIMEOUT,
  )

  it(
    'accepts the seqs of the list in any order',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const one = await handEdit(f, 'product-code')
      const two = await handEdit(f, 'product-code', 'scripts/Other.ts')
      expect((await undo(f, [two, one])).status).toBe('done')
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses again with the new list for a second hand edit between the refusal and the confirmation',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const one = await handEdit(f, 'product-code')
      await undo(f)
      const two = await handEdit(f, 'product-code', 'scripts/Other.ts')
      const before = productCode(f)['scripts/Count.ts']
      const result = await undo(f, [one])
      expect(result).toMatchObject({
        status: 'refused',
        problem:
          'The later changes are not the changes of your list: product: scripts/Count.ts, product: scripts/Other.ts. Send the undo again with includeLater of the new list.',
        later: ['product: scripts/Count.ts', 'product: scripts/Other.ts'],
        laterSeqs: [one, two],
      })
      expect(rewinds(f)).toHaveLength(0)
      expect(productCode(f)['scripts/Count.ts']).toBe(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a list with a seq that is not a later change',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }])
      await f.ended(await f.wish())
      const edit = await handEdit(f, 'product-code')
      const result = await undo(f, [edit + 100])
      expect(result.status).toBe('refused')
      expect(result.laterSeqs).toEqual([edit])
    },
    TEST_TIMEOUT,
  )
})

describe('an undo that the record cannot do', () => {
  it(
    'is refused when the start of the record is at or after the agent/wish of the wish, and sends no rewind',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }], { checkpointInterval: 5, recordLimit: 20 })
      const wish = await f.wish()
      const ended = await f.ended(wish)
      for (let index = 0; index < 30; index += 1) {
        await handEdit(f, 'product-code', 'scripts/Other.ts')
      }
      expect(f.hub.recordStart().seq).toBeGreaterThanOrEqual(ended.seq)
      const result = await undo(f)
      expect(result).toMatchObject({
        status: 'refused',
        problem: 'The record no longer holds the start of the wish, so the wish cannot be undone.',
      })
      expect(rewinds(f)).toHaveLength(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'is refused with the problems of the hub when the hub rejects the rewind',
    async () => {
      const f = await start([{ calls: [WRITE_COUNT], reply: 'ok' }], { rewindSources: ['page'] })
      const wish = await f.wish()
      await f.ended(wish)
      const result = await undo(f)
      expect(result).toMatchObject({ status: 'refused', problem: 'not-permitted' })
      expect(productCode(f)['scripts/Count.ts']).not.toBe(await original('scripts/Count.ts'))
      expect(f.entry(wish)?.undone).toBeUndefined()
    },
    TEST_TIMEOUT,
  )
})

describe('refusalText', () => {
  it.each([
    [['product: scripts/Count.ts']],
    [['the model of the product']],
    [['workbench: scripts/A.ts', 'the model of the workbench']],
    [['the product constructs']],
  ])('ends with the notes of copyNotes for %j', (items) => {
    const notes = copyNotes(items)
    const text = refusalText(2, items)
    expect(text.endsWith('to remove them.' + notes.map((note) => ` ${note}`).join(''))).toBe(true)
  })
})

describe('laterChanges of the package inputs', () => {
  const at = (seq: number, type: string, payload: unknown = null, source = 'person'): RecordedInput => ({
    seq,
    source,
    type,
    payload,
  })

  it('names the packages of the side for add and remove, once', () => {
    const live = [
      at(5, 'packages/add', { name: 'noise', range: '^1', side: 'product' }),
      at(6, 'packages/remove', { name: 'x', side: 'product' }),
      at(7, 'packages/add', { name: 'y', range: '^1', side: 'workbench' }),
    ]
    expect(laterChanges(live, 'w1', 1)).toEqual({
      items: ['the packages of the product', 'the packages of the workbench'],
      seqs: [5, 6, 7],
    })
  })

  it('names each file of set-files, and shows a package file each time', () => {
    const live = [
      at(5, 'packages/set-files', { files: { 'workbench/package.json': '{}', 'pnpm-lock.yaml': 'a' } }),
      at(6, 'packages/set-files', { files: { 'workbench/package.json': '{}' } }),
    ]
    expect(laterChanges(live, 'w1', 1).items).toEqual([
      'workbench/package.json',
      'pnpm-lock.yaml',
      'workbench/package.json',
    ])
  })

  it('names the path of a kept play-test as a path of the product code', () => {
    const live = [
      at(5, 'product-code/set-files', { files: { 'tests/count-adds-one.playtest.json': '{}' } }),
      at(6, 'code/set-files', { files: { 'scripts/AppBar.ts': 'x' } }),
    ]
    expect(laterChanges(live, 'w1', 1)).toEqual({
      items: ['product: tests/count-adds-one.playtest.json', 'workbench: scripts/AppBar.ts'],
      seqs: [5, 6],
    })
    expect(laterChanges(live, 'w1', 5).items).toEqual(['workbench: scripts/AppBar.ts'])
  })

  it('does not count lock, report, install, or an input of the wish', () => {
    const live = [
      at(5, 'packages/lock', { lockfile: 'a', basis: {} }),
      at(6, 'packages/report', { install: {}, installed: {} }),
      at(7, 'packages/install', {}),
      at(8, 'packages/add', { name: 'n', range: '^1', side: 'product' }, 'w1'),
    ]
    expect(laterChanges(live, 'w1', 1)).toEqual({ items: [], seqs: [] })
  })

  it('gives the notes in order for a package file with a model change', () => {
    const text = refusalText(2, ['product/package.json', 'the model of the product'])
    expect(
      text.endsWith(' A copy of each package file stays in .wishem/replaced/. The model changes get no copy.'),
    ).toBe(true)
    expect(refusalText(1, ['the packages of the product']).endsWith('to remove it.')).toBe(true)
  })
})

describe('planUndo', () => {
  const input = (seq: number, source: string, type = 'product-code/set-files'): RecordedInput => ({
    seq,
    source,
    type,
    payload: { files: { 'scripts/A.ts': 'a' } },
  })

  it('refuses a wish that the start of the record covers, although the inputs of the wish are live', () => {
    const plan = planUndo({
      inputs: [input(5, 'wish-1'), input(6, 'wish-1')],
      startSeq: 5,
      wishSeq: 5,
      wish: 'wish-1',
      includeLater: [],
    })
    expect(plan).toEqual({ ok: false, problem: LOST_START })
  })

  it('refuses a wish with no live input of its own after the start of the record', () => {
    const plan = planUndo({
      inputs: [input(6, 'person')],
      startSeq: 2,
      wishSeq: 4,
      wish: 'wish-1',
      includeLater: [],
    })
    expect(plan).toEqual({ ok: false, problem: LOST_START })
  })

  it('gives the rewind before the first input of the wish', () => {
    const plan = planUndo({
      inputs: [input(6, 'wish-1')],
      startSeq: 2,
      wishSeq: 4,
      wish: 'wish-1',
      includeLater: [],
    })
    expect(plan).toEqual({ ok: true, rewind: 5 })
  })
})
